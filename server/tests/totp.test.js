process.env.JWT_SECRET = 'test-secret-for-totp-encryption';
const totp = require('../src/utils/totp');

describe('TOTP 2FA & AES-256-GCM secret encryption', () => {
  test('generates base32 secret, valid 6-digit code, and blocks same-step replay', () => {
    const secret = totp.generateSecret();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);

    const nowMs = 1700000000000;
    const step = Math.floor(nowMs / 1000 / 30);
    const code = totp.hotp(secret, step);
    expect(code).toMatch(/^\d{6}$/);

    expect(totp.verifyTotp(secret, code, -1, nowMs)).toBe(step);
    expect(totp.verifyTotp(secret, code, step, nowMs)).toBeNull(); // replay blocked
    expect(totp.verifyTotp(secret, '000000', -1, nowMs)).toBeNull();
  });

  test('encrypts and decrypts secret at rest', () => {
    const secret = totp.generateSecret();
    const cipher = totp.encryptSecret(secret);
    expect(cipher).not.toContain(secret);
    expect(totp.decryptSecret(cipher)).toBe(secret);
    expect(totp.decryptSecret('invalid')).toBeNull();
  });
});
