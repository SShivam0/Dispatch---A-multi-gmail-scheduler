const { Worker, UnrecoverableError } = require('bullmq');
const { createConnection } = require('../config/redis');
const { emailQueue, QUEUE_NAME, JOB_OPTS, MAX_ATTEMPTS } = require('../queues/emailQueue');
const EmailLog = require('../models/EmailLog');
const Campaign = require('../models/Campaign');
const SenderAccount = require('../models/SenderAccount');
const { reserveAccount, releaseSlot } = require('../services/accountRotator');
const { sendMail } = require('../services/mailer');
const { decrypt } = require('../utils/crypto');
const { render, toHtml } = require('../utils/template');

async function refreshCampaign(campaignId) {
  const pending = await EmailLog.countDocuments({
    campaignId,
    status: { $in: ['scheduled', 'retrying'] },
  });
  if (pending === 0) {
    await Campaign.updateOne({ _id: campaignId, status: 'scheduled' }, { status: 'completed' });
  }
}

async function processEmail(job) {
  const log = await EmailLog.findById(job.data.emailLogId);
  if (!log || ['sent', 'cancelled'].includes(log.status)) return;

  const campaign = await Campaign.findById(log.campaignId);
  if (!campaign || campaign.status === 'cancelled') {
    log.status = 'cancelled';
    await log.save();
    return;
  }

  const reservation = await reserveAccount(log.userId);
  if (!reservation) {
    log.status = 'scheduled';
    log.error = 'All sender accounts reached their daily limit. Will retry in 1 hour.';
    await log.save();
    await emailQueue.add('send', { emailLogId: log._id.toString() }, { ...JOB_OPTS, delay: 60 * 60 * 1000 });
    return;
  }
  const { account, key } = reservation;

  try {
    const vars = { name: log.name, email: log.to };
    const subject = render(campaign.subject, vars);
    const html = toHtml(render(campaign.body, vars, { escape: true }));
    const messageId = await sendMail({
      refreshToken: decrypt(account.encryptedRefreshToken),
      from: account.gmailAddress,
      to: log.to,
      subject,
      html,
    });

    log.status = 'sent';
    log.sentAt = new Date();
    log.senderAccountId = account._id;
    log.senderEmail = account.gmailAddress;
    log.messageId = messageId;
    log.error = '';
    log.attempts += 1;
    await log.save();
    await refreshCampaign(log.campaignId);
  } catch (err) {
    await releaseSlot(key);
    const message = err?.response?.data?.error_description || err.message || 'Unknown error';
    const revoked = /invalid_grant/i.test(message) || /invalid_grant/i.test(String(err?.response?.data?.error));

    log.attempts += 1;
    log.error = message;
    log.senderAccountId = account._id;
    log.senderEmail = account.gmailAddress;

    if (revoked) {
      await SenderAccount.updateOne(
        { _id: account._id },
        { isActive: false, lastError: 'Access revoked. Reconnect this account.' }
      );
      log.status = 'retrying';
      await log.save();
      await emailQueue.add('send', { emailLogId: log._id.toString() }, { ...JOB_OPTS, delay: 1000 });
      throw new UnrecoverableError(message);
    }

    if (log.attempts >= MAX_ATTEMPTS) {
      log.status = 'failed';
      await log.save();
      await refreshCampaign(log.campaignId);
    } else {
      log.status = 'retrying';
      await log.save();
    }
    throw err; 
  }
}

function startEmailWorker() {
  const worker = new Worker(QUEUE_NAME, processEmail, {
    connection: createConnection(),
    concurrency: 2,
    limiter: { max: Number(process.env.EMAILS_PER_MINUTE || 30), duration: 60 * 1000 },
  });
  worker.on('completed', (job) => console.log(`[worker] job ${job.id} done`));
  worker.on('failed', (job, err) => console.log(`[worker] job ${job?.id} failed: ${err.message}`));
  console.log('[worker] started');
  return worker;
}

module.exports = { startEmailWorker };
