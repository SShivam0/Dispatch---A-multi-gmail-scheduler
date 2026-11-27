# Dispatch: Gmail Scheduler

Schedule emails and send them from **multiple Gmail accounts**.
Stack: React (Vite) · Node/Express · MongoDB (Mongoose) · Redis + BullMQ · Gmail API with Google OAuth2.

## How it works

1. A user registers and logs in (JWT, bcrypt).
2. The user connects Gmail accounts through Google OAuth. Refresh tokens are stored **AES-256-GCM encrypted** in MongoDB.
3. The user creates a campaign: subject, message (supports `{{name}}` / `{{email}}`), recipients (typed or CSV), send time.
4. The API stores one `EmailLog` per recipient in MongoDB and adds one **delayed BullMQ job** per recipient in Redis.
5. When the time arrives, the worker picks the least-recently-used active Gmail account that is under its daily limit (counter kept in Redis), sends via the Gmail API, and updates the log.
6. Failures retry with exponential backoff (default 3 attempts). Revoked accounts are paused automatically.
7. The dashboard shows live status: scheduled, retrying, sent, failed, cancelled.

## Folder structure

```
gmail-scheduler/
├── docker-compose.yml        MongoDB + Redis for local use
├── server/
│   ├── .env.example          copy to .env and fill in
│   └── src/
│       ├── server.js         Express app entry (also starts the worker)
│       ├── worker.js         optional standalone worker entry
│       ├── config/           db.js, redis.js, google.js
│       ├── models/           User, SenderAccount, Campaign, EmailLog
│       ├── routes/           auth, accounts (OAuth), campaigns
│       ├── services/         mailer.js (Gmail API), accountRotator.js
│       ├── queues/           emailQueue.js (BullMQ queue)
│       ├── workers/          emailWorker.js (sends the mail)
│       ├── middleware/       auth.js (JWT)
│       └── utils/            crypto.js, template.js, wrap.js
└── client/                   React app (Login, Dashboard, Accounts, NewCampaign, CampaignDetail)
```

## 1. Prerequisites

- Node.js 18 or newer
- MongoDB and Redis (easiest: `docker compose up -d` in this folder), or your own instances
- A Google account to create the OAuth credentials

## 2. Create Google OAuth credentials

1. Go to https://console.cloud.google.com and create a project.
2. **APIs & Services → Library**: enable **Gmail API**.
3. **APIs & Services → OAuth consent screen**: choose *External*, fill in the app name and your email.
   Add the scope `https://www.googleapis.com/auth/gmail.send`.
   Under **Test users**, add **every Gmail address you want to connect** (up to 100 while the app is in Testing mode).
4. **APIs & Services → Credentials → Create credentials → OAuth client ID → Web application**.
   Add this under *Authorized redirect URIs* (must match `GOOGLE_REDIRECT_URI` exactly):
   `http://localhost:5000/api/accounts/oauth/callback`
5. Copy the **Client ID** and **Client secret**.

Note: in Testing mode Google expires refresh tokens after 7 days, so you will need to reconnect accounts weekly.
Publishing the app (verification) removes that limit.

## 3. Configure the server

```bash
cd server
cp .env.example .env      # Windows: copy .env.example .env
```

Edit `server/.env`. See the table below for what each value means.

| Variable | What to put |
|---|---|
| `MONGO_URI` | Your MongoDB connection string (local or Atlas) |
| `REDIS_URL` | Your Redis URL (local or cloud) |
| `JWT_SECRET` | Long random string |
| `ENCRYPTION_KEY` | Another long random string. **Never change it after connecting accounts**, or stored tokens become unreadable |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | From step 2 |
| `GOOGLE_REDIRECT_URI` | Same URL you added in Google Cloud |
| `CLIENT_URL` | Where the React app runs (default `http://localhost:5173`) |
| `DEFAULT_DAILY_LIMIT` | Per-account daily cap for new accounts (400 is safe for free Gmail) |
| `EMAILS_PER_MINUTE` | Global send throttle |

Generate secrets:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## 4. Run

Terminal 1 (API + worker):

```bash
cd server
npm install
npm run dev
```

Terminal 2 (website):

```bash
cd client
npm install
npm run dev
```

Open http://localhost:5173, register, go to **Sender accounts**, connect Gmail accounts, then create a campaign.

To run the worker as a separate process (like production), set `RUN_WORKER_IN_API=false` and run `npm run worker` in another terminal.

## 5. Quick test

1. Connect two Gmail accounts.
2. Create a campaign with 4 recipients (use your own addresses) scheduled 1 to 2 minutes ahead.
3. Open the campaign page: statuses change from *scheduled* to *sent*, and the "Sent from" column alternates between your accounts.
4. To see the daily-limit logic, set one account's daily limit to 1 and watch the other account take over.

## API summary

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login` | Sign up / log in |
| GET | `/api/auth/me` | Current user |
| GET | `/api/accounts/connect-url` | Google consent URL |
| GET | `/api/accounts/oauth/callback` | Google redirects here |
| GET/PATCH/DELETE | `/api/accounts[/:id]` | List, change limit/pause, remove |
| POST | `/api/campaigns` | Create + schedule |
| GET | `/api/campaigns`, `/api/campaigns/stats`, `/api/campaigns/:id` | Lists and details |
| POST | `/api/campaigns/:id/cancel` | Cancel unsent emails |

## Deploying (optional)

- Build the website: `cd client && npm run build` and host `client/dist` anywhere static. Set `VITE_API_URL=https://your-api.com/api` before building.
- Set `CLIENT_URL` on the server to the website's URL, and update the redirect URI in both `.env` and Google Cloud.

## Responsible use

Use this for newsletters, reminders and notifications to people who expect them. Sending unsolicited bulk mail
gets Gmail accounts suspended and may break the law.

## Ideas to extend for more marks

Email templates, recurring schedules, open tracking pixel, Bull Board queue monitor, unsubscribe links, Docker deployment.
