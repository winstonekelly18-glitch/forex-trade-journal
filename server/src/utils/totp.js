// Zero-dependency RFC 6238 TOTP (Google Authenticator / Authy compatible)
// plus AES-256-GCM encryption at rest for stored TOTP secrets.
const crypto = require('crypto');

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_SECONDS = 30;

function base32Encode(buf) {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

function base32Decode(str) {
  const clean = String(str || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function generateSecret() {
  return base32Encode(crypto.randomBytes(20)); // 160-bit secret (RFC 4226 / 6238 recommended)
}

function hotp(secretBase32, counter) {
  const key = base32Decode(secretBase32);
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 1000000).padStart(6, '0');
}

// Verifies a 6-digit TOTP code across a +/-1 step window and returns the matched step (or null).
function verifyTotp(secretBase32, code, lastUsedStep = -1, nowMs = Date.now()) {
  const clean = String(code || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean)) return null;
  const currentStep = Math.floor(nowMs / 1000 / STEP_SECONDS);
  const givenBuf = Buffer.from(clean, 'utf8');

  for (const delta of [-1, 0, 1]) {
    const step = currentStep + delta;
    if (step <= lastUsedStep) continue; // block replay of a code within the same or older step
    const expected = Buffer.from(hotp(secretBase32, step), 'utf8');
    if (crypto.timingSafeEqual(givenBuf, expected)) {
      return step;
    }
  }
  return null;
}

function otpauthUrl(email, secretBase32, issuer = 'ForexTradeJournal') {
  const label = encodeURIComponent(`${issuer}:${email}`);
  const iss = encodeURIComponent(issuer);
  return `otpauth://totp/${label}?secret=${secretBase32}&issuer=${iss}&algorithm=SHA1&digits=6&period=${STEP_SECONDS}`;
}

function encryptionKey() {
  const raw = process.env.TWO_FACTOR_KEY || process.env.JWT_SECRET;
  return crypto.createHash('sha256').update(`2fa:${raw}`).digest();
}

function encryptSecret(secretBase32) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const enc = Buffer.concat([cipher.update(secretBase32, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}.${tag.toString('hex')}.${enc.toString('hex')}`;
}

function decryptSecret(payload) {
  const [ivHex, tagHex, dataHex] = String(payload || '').split('.');
  if (!ivHex || !tagHex || !dataHex) return null;
  const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const dec = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
  return dec.toString('utf8');
}

module.exports = { generateSecret, hotp, verifyTotp, otpauthUrl, encryptSecret, decryptSecret };
