const GMAIL_RE = /^[a-z0-9](?:[a-z0-9.]{2,28})[a-z0-9](?:\+[a-z0-9._-]+)?@(?:gmail|googlemail)\.com$/;

function isValidGmail(email) {
  const e = String(email || '').trim().toLowerCase();
  return GMAIL_RE.test(e) && !e.split('@')[0].includes('..');
}

function normalizeGmail(email) {
  const [local, domain] = String(email).trim().toLowerCase().split('@');
  if (!local || !/^(gmail|googlemail)\.com$/.test(domain || '')) return null;
  return `${local.split('+')[0].replace(/\./g, '')}@gmail.com`;
}

module.exports = { isValidGmail, normalizeGmail };
