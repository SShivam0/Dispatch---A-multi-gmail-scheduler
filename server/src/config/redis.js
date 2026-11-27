const IORedis = require('ioredis');

const url = process.env.REDIS_URL || 'redis://127.0.0.1:6379';

function createConnection() {
  return new IORedis(url, { maxRetriesPerRequest: null });
}

const redis = createConnection();
redis.on('connect', () => console.log('[redis] connected'));
redis.on('error', (e) => console.error('[redis] error:', e.message));

module.exports = { redis, createConnection };
