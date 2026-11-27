require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const connectDB = require('./config/db');

const required = ['MONGO_URI', 'JWT_SECRET', 'ENCRYPTION_KEY', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URI'];
const missing = required.filter((k) => !process.env[k]);
if (missing.length) console.warn(`[config] Missing in .env: ${missing.join(', ')}`);

const app = express();
app.set('trust proxy', 1); 
app.use(helmet());
const origins = (process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((s) => s.trim()).filter(Boolean);
app.use(cors({ origin: origins }));
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 60, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Too many attempts. Try again in a few minutes.' } }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/accounts', require('./routes/accounts'));
app.use('/api/campaigns', require('./routes/campaigns'));

app.use((req, res) => res.status(404).json({ error: 'Not found' }));

async function main() {
  await connectDB();
  const port = process.env.PORT || 5000;
  app.listen(port, () => console.log(`[api] listening on http://localhost:${port}`));
  if (process.env.RUN_WORKER_IN_API !== 'false') {
    require('./workers/emailWorker').startEmailWorker();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
