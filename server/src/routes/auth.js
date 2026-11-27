const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const auth = require('../middleware/auth');
const wrap = require('../utils/wrap');
const { isValidGmail, normalizeGmail } = require('../utils/gmail');
const { issueCode, checkCode, MAX_ATTEMPTS } = require('../services/verification');

const sign = (user) => jwt.sign({ userId: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
const publicUser = (u) => ({ id: u._id, name: u.name, email: u.email });
const cleanEmail = (v) => String(v || '').trim().toLowerCase();
const fail = (status, message) => Object.assign(new Error(message), { status });
const sendError = (res, e) => (e.status ? res.status(e.status).json({ error: e.message }) : Promise.reject(e));

router.post('/register', wrap(async (req, res) => {
  try {
    const { name, password } = req.body;
    const email = cleanEmail(req.body.email);
    if (!isValidGmail(email)) throw fail(400, 'Use your Gmail address, for example yourname@gmail.com.');
    if (!password || password.length < 6) throw fail(400, 'Password must be at least 6 characters.');

    const normalized = normalizeGmail(email);
    let user = await User.findOne({ emailNormalized: normalized });
    if (user && user.isVerified) throw fail(409, 'An account with this Gmail address already exists. Log in instead.');

    const passwordHash = await bcrypt.hash(password, 10);
    if (!user) {
      user = await User.create({ name, email, emailNormalized: normalized, passwordHash, isVerified: false });
    } else {
      user.name = name;
      user.email = email;
      user.passwordHash = passwordHash;
      await user.save();
    }
    await issueCode(user);
    res.status(201).json({ needsVerification: true, email: user.email });
  } catch (e) { return sendError(res, e); }
}));

router.post('/verify', wrap(async (req, res) => {
  try {
    const email = cleanEmail(req.body.email);
    const user = isValidGmail(email) ? await User.findOne({ emailNormalized: normalizeGmail(email) }) : null;
    if (!user || user.isVerified) throw fail(400, 'This sign-up cannot be verified. Register again or log in.');

    if (!checkCode(user, req.body.code)) {
      user.verifyAttempts += 1;
      await user.save();
      const left = MAX_ATTEMPTS - user.verifyAttempts;
      throw fail(400, left > 0 ? `That code is not right. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'Too many wrong codes. Ask for a new one.');
    }
    user.isVerified = true;
    user.verifyCodeHash = '';
    user.verifyExpiresAt = null;
    user.verifyAttempts = 0;
    await user.save();
    res.json({ token: sign(user), user: publicUser(user) });
  } catch (e) { return sendError(res, e); }
}));

router.post('/resend', wrap(async (req, res) => {
  try {
    const email = cleanEmail(req.body.email);
    const user = isValidGmail(email) ? await User.findOne({ emailNormalized: normalizeGmail(email) }) : null;
    if (user && !user.isVerified) await issueCode(user);
    res.json({ ok: true }); // same answer either way, so nobody can probe which addresses exist
  } catch (e) { return sendError(res, e); }
}));

router.post('/login', wrap(async (req, res) => {
  const email = cleanEmail(req.body.email);
  const normalized = isValidGmail(email) ? normalizeGmail(email) : null;
  // The $or keeps accounts created before verification existed working
  const user = await User.findOne(normalized ? { $or: [{ emailNormalized: normalized }, { email }] } : { email });
  if (!user || !(await bcrypt.compare(req.body.password || '', user.passwordHash))) {
    return res.status(401).json({ error: 'Wrong email or password' });
  }
  if (!user.isVerified) {
    return res.status(403).json({
      error: 'This Gmail address is not verified yet. Enter the code we emailed you, or ask for a new one.',
      needsVerification: true,
      email: user.email,
    });
  }
  res.json({ token: sign(user), user: publicUser(user) });
}));

router.get('/me', auth, wrap(async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user || !user.isVerified) return res.status(401).json({ error: 'User not found' });
  res.json({ user: publicUser(user) });
}));

module.exports = router;
