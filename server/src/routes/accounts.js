const router = require('express').Router();
const jwt = require('jsonwebtoken');
const { google, newOAuthClient, SCOPES } = require('../config/google');
const SenderAccount = require('../models/SenderAccount');
const auth = require('../middleware/auth');
const wrap = require('../utils/wrap');
const { encrypt } = require('../utils/crypto');
const { getSentToday } = require('../services/accountRotator');

const clientUrl = () => process.env.CLIENT_URL || 'http://localhost:5173';

// Google redirects here (no JWT header is possible, so identity comes from the signed "state")
router.get('/oauth/callback', async (req, res) => {
  try {
    const { code, state, error } = req.query;
    if (error) return res.redirect(`${clientUrl()}/accounts?error=${encodeURIComponent(error)}`);
    const { userId } = jwt.verify(state, process.env.JWT_SECRET);

    const client = newOAuthClient();
    const { tokens } = await client.getToken(code);
    if (!tokens.refresh_token) {
      return res.redirect(
        `${clientUrl()}/accounts?error=${encodeURIComponent(
          'Google did not return a refresh token. Remove the app at myaccount.google.com/permissions and connect again.'
        )}`
      );
    }
    client.setCredentials(tokens);
    const info = await google.oauth2({ version: 'v2', auth: client }).userinfo.get();
    const gmailAddress = info.data.email.toLowerCase();

    await SenderAccount.findOneAndUpdate(
      { userId, gmailAddress },
      { encryptedRefreshToken: encrypt(tokens.refresh_token), isActive: true, lastError: '' },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    res.redirect(`${clientUrl()}/accounts?connected=${encodeURIComponent(gmailAddress)}`);
  } catch (e) {
    console.error(e);
    res.redirect(`${clientUrl()}/accounts?error=${encodeURIComponent(e.message)}`);
  }
});

router.use(auth);

router.get('/connect-url', wrap(async (req, res) => {
  const state = jwt.sign({ userId: req.userId }, process.env.JWT_SECRET, { expiresIn: '10m' });
  const url = newOAuthClient().generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent', // forces Google to return a refresh token every time
    scope: SCOPES,
    state,
  });
  res.json({ url });
}));

router.get('/', wrap(async (req, res) => {
  const accounts = await SenderAccount.find({ userId: req.userId })
    .select('-encryptedRefreshToken')
    .sort({ createdAt: 1 });
  const sent = await getSentToday(accounts.map((a) => a._id.toString()));
  res.json(accounts.map((a) => ({ ...a.toObject(), sentToday: sent[a._id.toString()] || 0 })));
}));

router.patch('/:id', wrap(async (req, res) => {
  const update = {};
  if (req.body.dailyLimit !== undefined) {
    const n = Number(req.body.dailyLimit);
    if (!Number.isInteger(n) || n < 1 || n > 2000) {
      return res.status(400).json({ error: 'Daily limit must be a whole number from 1 to 2000' });
    }
    update.dailyLimit = n;
  }
  if (req.body.isActive !== undefined) update.isActive = !!req.body.isActive;
  const account = await SenderAccount.findOneAndUpdate(
    { _id: req.params.id, userId: req.userId },
    update,
    { new: true }
  ).select('-encryptedRefreshToken');
  if (!account) return res.status(404).json({ error: 'Account not found' });
  res.json(account);
}));

router.delete('/:id', wrap(async (req, res) => {
  const result = await SenderAccount.deleteOne({ _id: req.params.id, userId: req.userId });
  if (!result.deletedCount) return res.status(404).json({ error: 'Account not found' });
  res.json({ ok: true });
}));

module.exports = router;
