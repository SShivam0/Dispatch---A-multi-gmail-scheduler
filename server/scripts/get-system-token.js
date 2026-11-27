require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const http = require('http');
const { google, newOAuthClient } = require('../src/config/google');

const redirect = new URL(process.env.GOOGLE_REDIRECT_URI || 'http://localhost:5000/api/accounts/oauth/callback');
if (!['localhost', '127.0.0.1'].includes(redirect.hostname)) {
  console.error('Run this with a local .env whose GOOGLE_REDIRECT_URI points to localhost.');
  process.exit(1);
}
const client = newOAuthClient();
const url = client.generateAuthUrl({
  access_type: 'offline',
  prompt: 'consent',
  scope: ['https://www.googleapis.com/auth/gmail.send', 'https://www.googleapis.com/auth/userinfo.email', 'openid'],
});

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, redirect.origin);
  if (u.pathname !== redirect.pathname) return res.end('Waiting for Google...');
  const code = u.searchParams.get('code');
  if (!code) return res.end('Google did not send a code: ' + (u.searchParams.get('error') || 'unknown error'));
  try {
    const { tokens } = await client.getToken(code);
    if (!tokens.refresh_token) throw new Error('No refresh token. Remove the app at myaccount.google.com/permissions and run again.');
    client.setCredentials(tokens);
    const info = await google.oauth2({ version: 'v2', auth: client }).userinfo.get();
    res.end('Done. You can close this tab and return to the terminal.');
    console.log('\nAdd these two lines to your server .env AND to your hosting environment variables:\n');
    console.log(`SYSTEM_GMAIL_ADDRESS=${info.data.email}`);
    console.log(`SYSTEM_GMAIL_REFRESH_TOKEN=${tokens.refresh_token}\n`);
  } catch (e) {
    res.end('Failed: ' + e.message);
    console.error(e.message);
  }
  server.close();
});
server.listen(redirect.port || 80, () => {
  console.log('\n1. Open this link in your browser and sign in with the sending Gmail account:\n');
  console.log(url + '\n');
  console.log('2. Approve access. This window will then print the values to copy.\n');
});
