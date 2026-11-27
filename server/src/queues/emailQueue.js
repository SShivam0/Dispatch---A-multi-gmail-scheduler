const { Queue } = require('bullmq');
const { createConnection } = require('../config/redis');

const QUEUE_NAME = 'emails';
const MAX_ATTEMPTS = Number(process.env.MAX_ATTEMPTS || 3);

const JOB_OPTS = {
  attempts: MAX_ATTEMPTS,
  backoff: { type: 'exponential', delay: 5000 },
  removeOnComplete: { count: 1000 },
  removeOnFail: { count: 5000 },
};

const emailQueue = new Queue(QUEUE_NAME, { connection: createConnection() });

module.exports = { emailQueue, QUEUE_NAME, JOB_OPTS, MAX_ATTEMPTS };
