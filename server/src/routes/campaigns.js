const router = require('express').Router();
const mongoose = require('mongoose');
const Campaign = require('../models/Campaign');
const EmailLog = require('../models/EmailLog');
const SenderAccount = require('../models/SenderAccount');
const auth = require('../middleware/auth');
const wrap = require('../utils/wrap');
const { emailQueue, JOB_OPTS } = require('../queues/emailQueue');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_RECIPIENTS = 5000; // per request (all messages together)
const MAX_MESSAGES = 20;

router.use(auth);

const fail = (status, message) => Object.assign(new Error(message), { status });

function cleanRecipients(recipients) {
  const seen = new Set();
  const clean = [];
  for (const r of Array.isArray(recipients) ? recipients : []) {
    const email = String(r.email || '').trim().toLowerCase();
    if (EMAIL_RE.test(email) && !seen.has(email)) {
      seen.add(email);
      clean.push({ email, name: String(r.name || '').trim() });
    }
  }
  return clean;
}

function parseWhen(value, fallback) {
  const d = new Date(value);
  return isNaN(d.getTime()) ? fallback : d;
}

async function requireActiveAccount(userId) {
  const n = await SenderAccount.countDocuments({ userId, isActive: true });
  if (!n) throw fail(400, 'Connect at least one Gmail account first');
}

async function createCampaign({ userId, name, subject, body, when, recipients, batchId = '' }) {
  const campaign = await Campaign.create({
    userId, name, subject, body, sendAt: when, total: recipients.length, batchId,
  });
  const logs = await EmailLog.insertMany(
    recipients.map((r) => ({ campaignId: campaign._id, userId, to: r.email, name: r.name }))
  );
  const delay = Math.max(0, when.getTime() - Date.now());
  await emailQueue.addBulk(
    logs.map((l) => ({
      name: 'send',
      data: { emailLogId: l._id.toString() },
      opts: { ...JOB_OPTS, delay },
    }))
  );
  return campaign;
}

const sendError = (res, e) =>
  e.status ? res.status(e.status).json({ error: e.message }) : Promise.reject(e);

router.post('/', wrap(async (req, res) => {
  try {
    const { name, subject, body, sendAt, recipients } = req.body;
    if (!name || !subject || !body) throw fail(400, 'Name, subject and message are required');
    const clean = cleanRecipients(recipients);
    if (!clean.length) throw fail(400, 'Add at least one valid recipient');
    if (clean.length > MAX_RECIPIENTS) throw fail(400, `Maximum ${MAX_RECIPIENTS} recipients`);
    await requireActiveAccount(req.userId);

    const campaign = await createCampaign({
      userId: req.userId, name, subject, body,
      when: parseWhen(sendAt, new Date()), recipients: clean,
    });
    res.status(201).json(campaign);
  } catch (e) { return sendError(res, e); }
}));

router.post('/batch', wrap(async (req, res) => {
  try {
    const { name, sendAt, messages } = req.body;
    if (!name) throw fail(400, 'Give the batch a name');
    if (!Array.isArray(messages) || !messages.length) throw fail(400, 'Add at least one email');
    if (messages.length > MAX_MESSAGES) throw fail(400, `Maximum ${MAX_MESSAGES} emails per batch`);
    await requireActiveAccount(req.userId);

    const defaultWhen = parseWhen(sendAt, new Date());

    // Validate everything first so nothing is created if one message is wrong
    let total = 0;
    const prepared = messages.map((m, i) => {
      const label = String(m.label || `Email ${String.fromCharCode(65 + (i % 26))}`).trim();
      if (!m.subject || !m.body) throw fail(400, `${label}: subject and message are required`);
      const recipients = cleanRecipients(m.recipients);
      if (!recipients.length) throw fail(400, `${label}: add at least one valid recipient`);
      total += recipients.length;
      return {
        label,
        subject: m.subject,
        body: m.body,
        recipients,
        when: m.sendAt ? parseWhen(m.sendAt, defaultWhen) : defaultWhen,
      };
    });
    if (total > MAX_RECIPIENTS) throw fail(400, `Maximum ${MAX_RECIPIENTS} emails per batch (you have ${total})`);

    const batchId = new mongoose.Types.ObjectId().toString();
    const campaigns = [];
    for (const p of prepared) {
      campaigns.push(
        await createCampaign({
          userId: req.userId,
          name: `${name}: ${p.label}`,
          subject: p.subject,
          body: p.body,
          when: p.when,
          recipients: p.recipients,
          batchId,
        })
      );
    }
    res.status(201).json({ batchId, campaigns });
  } catch (e) { return sendError(res, e); }
}));

// Dashboard numbers
router.get('/stats', wrap(async (req, res) => {
  const userId = new mongoose.Types.ObjectId(req.userId);
  const byStatus = await EmailLog.aggregate([
    { $match: { userId } },
    { $group: { _id: '$status', n: { $sum: 1 } } },
  ]);
  const since = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000);
  since.setUTCHours(0, 0, 0, 0);
  const perDay = await EmailLog.aggregate([
    { $match: { userId, status: 'sent', sentAt: { $gte: since } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$sentAt' } }, n: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]);
  const counts = { scheduled: 0, retrying: 0, sent: 0, failed: 0, cancelled: 0 };
  byStatus.forEach((s) => (counts[s._id] = s.n));
  res.json({ counts, perDay });
}));

router.get('/', wrap(async (req, res) => {
  const campaigns = await Campaign.find({ userId: req.userId }).sort({ createdAt: -1 }).limit(100);
  const ids = campaigns.map((c) => c._id);
  const grouped = await EmailLog.aggregate([
    { $match: { campaignId: { $in: ids } } },
    { $group: { _id: { c: '$campaignId', s: '$status' }, n: { $sum: 1 } } },
  ]);
  const map = {};
  grouped.forEach((g) => {
    const id = g._id.c.toString();
    map[id] = map[id] || {};
    map[id][g._id.s] = g.n;
  });
  res.json(campaigns.map((c) => ({ ...c.toObject(), counts: map[c._id.toString()] || {} })));
}));

router.get('/:id', wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Campaign not found' });
  const campaign = await Campaign.findOne({ _id: req.params.id, userId: req.userId });
  if (!campaign) return res.status(404).json({ error: 'Campaign not found' });
  const logs = await EmailLog.find({ campaignId: campaign._id }).sort({ _id: 1 }).limit(2000);
  res.json({ campaign, logs });
}));

router.post('/:id/cancel', wrap(async (req, res) => {
  const campaign = await Campaign.findOneAndUpdate(
    { _id: req.params.id, userId: req.userId, status: 'scheduled' },
    { status: 'cancelled' },
    { new: true }
  );
  if (!campaign) return res.status(404).json({ error: 'Campaign not found or already finished' });
  await EmailLog.updateMany(
    { campaignId: campaign._id, status: { $in: ['scheduled', 'retrying'] } },
    { status: 'cancelled' }
  );
  res.json(campaign);
}));

module.exports = router;
