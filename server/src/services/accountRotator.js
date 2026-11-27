const SenderAccount = require('../models/SenderAccount');
const { redis } = require('../config/redis');

const dayKey = () => new Date().toISOString().slice(0, 10); // UTC day
const counterKey = (accountId) => `sent:${accountId}:${dayKey()}`;

async function reserveAccount(userId) {
  const accounts = await SenderAccount.find({ userId, isActive: true }).sort({ lastUsedAt: 1 });
  for (const account of accounts) {
    const key = counterKey(account._id);
    const count = await redis.incr(key);
    if (count === 1) await redis.expire(key, 60 * 60 * 25);
    if (count <= account.dailyLimit) {
      await SenderAccount.updateOne({ _id: account._id }, { lastUsedAt: new Date() });
      return { account, key };
    }
    await redis.decr(key); // over limit, give the slot back and try the next account
  }
  return null;
}

async function releaseSlot(key) {
  await redis.decr(key);
}

async function getSentToday(accountIds) {
  if (!accountIds.length) return {};
  const values = await redis.mget(accountIds.map(counterKey));
  const out = {};
  accountIds.forEach((id, i) => (out[id] = Number(values[i] || 0)));
  return out;
}

module.exports = { reserveAccount, releaseSlot, getSentToday };
