const crypto = require('crypto');
const { sendMail } = require('./mailer');
const { escapeHtml } = require('../utils/template');

const CODE_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_S = 45;
const MAX_ATTEMPTS = 5;

const fail = (status, message) => Object.assign(new Error(message), { status });

const hashCode = (code, userId) =>
  crypto.createHmac('sha256', process.env.JWT_SECRET).update(`${code}:${userId}`).digest('hex');

async function sendCodeEmail(to, name, code) {
  const from = process.env.SYSTEM_GMAIL_ADDRESS;
  const refreshToken = process.env.SYSTEM_GMAIL_REFRESH_TOKEN;

  if (from && refreshToken) {
    const html = `
      <div style="font-family:Arial,sans-serif;max-width:420px">
        <p>Hi${name ? ` ${escapeHtml(name)}` : ''},</p>
        <p>Your Dispatch verification code is:</p>
        <p style="font-size:32px;font-weight:bold;letter-spacing:6px;margin:12px 0">${code}</p>
        <p>It expires in 10 minutes. If you did not sign up, ignore this email.</p>
      </div>`;
    await sendMail({
      refreshToken,
      from: `Dispatch <${from}>`,
      to,
      subject: `${code} is your Dispatch verification code`,
      html,
    });
    return;
  }

  if (process.env.ALLOW_CONSOLE_CODES === 'true') {
    console.log(`[verify] code for ${to}: ${code}`);
    return;
  }
  throw fail(500, 'Email verification is not set up on the server (SYSTEM_GMAIL_ADDRESS / SYSTEM_GMAIL_REFRESH_TOKEN are missing).');
}

async function issueCode(user) {
  if (user.verifyLastSentAt) {
    const wait = RESEND_COOLDOWN_S - Math.floor((Date.now() - user.verifyLastSentAt.getTime()) / 1000);
    if (wait > 0) throw fail(429, `Please wait ${wait} seconds before asking for another code.`);
  }
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  user.verifyCodeHash = hashCode(code, user._id.toString());
  user.verifyExpiresAt = new Date(Date.now() + CODE_TTL_MS);
  user.verifyAttempts = 0;
  user.verifyLastSentAt = new Date();
  await user.save();
  try {
    await sendCodeEmail(user.email, user.name, code);
  } catch (e) {
    if (e.status) throw e;
    console.error('[verify] send failed:', e.message);
    throw fail(502, 'We could not send the verification email. Check the address and try again.');
  }
}

function checkCode(user, code) {
  if (!user.verifyCodeHash || !user.verifyExpiresAt || user.verifyExpiresAt < new Date()) {
    throw fail(400, 'That code has expired. Ask for a new one.');
  }
  if (user.verifyAttempts >= MAX_ATTEMPTS) {
    throw fail(429, 'Too many wrong codes. Ask for a new one.');
  }
  const given = Buffer.from(hashCode(String(code || '').trim(), user._id.toString()));
  const real = Buffer.from(user.verifyCodeHash);
  return given.length === real.length && crypto.timingSafeEqual(given, real);
}

module.exports = { issueCode, checkCode, MAX_ATTEMPTS };
