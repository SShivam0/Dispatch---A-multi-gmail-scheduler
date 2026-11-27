require('dotenv').config();
const connectDB = require('./config/db');
const { startEmailWorker } = require('./workers/emailWorker');

connectDB()
  .then(startEmailWorker)
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
