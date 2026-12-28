const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Trade = require('../models/Trade');
const SecurityLog = require('../models/SecurityLog');
const { cloudinary, isConfigured } = require('../config/cloudinary');
const { AppError, asyncHandler } = require('../utils/errors');
const { positive, oneOf, text, password: validPassword, optionalPositive } = require('../utils/validate');
const { CURRENCIES, COOKIE_NAME } = require('../utils/constants');
const { clientUrl } = require('../utils/config');
const { sendPasswordReset } = require('../utils/mailer');
const totp = require('../utils/totp');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESET_TOKEN_RE = /^[a-f0-9]{64}$/i;
const MAX_FAILED_LOGINS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
// Precomputed valid bcrypt hash so login checks take consistent time even for unknown emails
const DUMMY_HASH = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';
const sign = (user) =>
  jwt.sign({ id: user._id, tv: user.tokenVersion ?? 0 }, process.env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: process.env.JWT_EXPIRES_IN || '1d'
  });
const signChallenge = (user) =>
  jwt.sign({ id: user._id, tv: user.tokenVersion ?? 0, purpose: '2fa' }, process.env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '5m'
  });
const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

async function recordEvent(userId, event, req) {
  try {
    const ip = String(req.ip || '').slice(0, 64);
    const userAgent = String(req.headers['user-agent'] || '').slice(0, 160);
    await SecurityLog.create({ userId, event, ip, userAgent });
  } catch {
    /* audit log write failure must never crash auth flows */
  }
}

function assertNotPersonalPassword(pw, email, username, field = 'password') {
  const lower = pw.toLowerCase();
  const local = String(email || '').split('@')[0].toLowerCase();
  const name = String(username || '').trim().toLowerCase();
  if ((local.length >= 4 && lower.includes(local)) || (name.length >= 4 && lower.includes(name))) {
    throw new AppError('Password cannot contain your username or email.', 400, field);
  }
}

// The token travels in an httpOnly cookie, so JavaScript on the page can never read it.
// Local development: SameSite=Lax. Production: SameSite=None + Secure (website and API on
// different domains), or set COOKIE_SAMESITE=lax when a proxy makes them the same site.
function cookieOptions() {
  const production = process.env.NODE_ENV === 'production';
  const wanted = (process.env.COOKIE_SAMESITE || '').toLowerCase();
  const sameSite = ['lax', 'strict', 'none'].includes(wanted) ? wanted : production ? 'none' : 'lax';
  return { httpOnly: true, secure: production || sameSite === 'none', sameSite, path: '/' };
}
function setAuthCookie(res, token) {
  const { exp } = jwt.decode(token);
  res.cookie(COOKIE_NAME, token, { ...cookieOptions(), maxAge: exp * 1000 - Date.now() });
}

exports.register = asyncHandler(async (req, res) => {
  const username = text(req.body.username, 'username', 50);
  const email = text(req.body.email, 'email', 120).toLowerCase();

  if (!username) throw new AppError('Enter a username.', 400, 'username');
  if (!EMAIL_RE.test(email)) throw new AppError('Enter a valid email address.', 400, 'email');
  const password = validPassword(req.body.password);
  assertNotPersonalPassword(password, email, username);
  if (await User.findOne({ email })) throw new AppError('An account with this email already exists.', 409, 'email');

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({ username, email, passwordHash });
  await recordEvent(user._id, 'REGISTER', req);
  setAuthCookie(res, sign(user));
  res.status(201).json({ success: true, data: { user } });
});

async function recordFailedLogin(user, req) {
  user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
  if (user.failedLoginAttempts >= MAX_FAILED_LOGINS) {
    user.lockUntil = new Date(Date.now() + LOCKOUT_MS);
    await recordEvent(user._id, 'ACCOUNT_LOCKED', req);
  } else {
    await recordEvent(user._id, 'LOGIN_FAILED', req);
  }
  await user.save();
}

exports.login = asyncHandler(async (req, res) => {
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = req.body.password;
  const user = email && typeof password === 'string' ? await User.findOne({ email }) : null;
  const isLocked = Boolean(user && user.lockUntil && user.lockUntil > new Date());
  const valid = await bcrypt.compare(
    typeof password === 'string' ? password : '',
    user && !isLocked ? user.passwordHash : DUMMY_HASH
  );

  // Same message for "no such user", "wrong password", and "locked" so account existence is never leaked
  if (!user || isLocked || !valid) {
    if (user && !isLocked) await recordFailedLogin(user, req);
    throw new AppError('Incorrect email or password.', 401);
  }

  if (user.twoFactorEnabled) {
    return res.json({ success: true, data: { requires2FA: true, challengeToken: signChallenge(user) } });
  }

  if (user.failedLoginAttempts || user.lockUntil) {
    user.failedLoginAttempts = 0;
    user.lockUntil = undefined;
    await user.save();
  }
  await recordEvent(user._id, 'LOGIN_SUCCESS', req);
  setAuthCookie(res, sign(user));
  res.json({ success: true, data: { user } });
});

exports.login2fa = asyncHandler(async (req, res) => {
  const challengeToken = typeof req.body.challengeToken === 'string' ? req.body.challengeToken : '';
  const code = typeof req.body.code === 'string' ? req.body.code : '';
  let payload;
  try {
    payload = jwt.verify(challengeToken, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    throw new AppError('Your 2FA session expired. Please sign in again.', 401);
  }
  if (payload.purpose !== '2fa') throw new AppError('Invalid verification challenge.', 401);

  const user = await User.findById(payload.id);
  const isLocked = Boolean(user && user.lockUntil && user.lockUntil > new Date());
  if (!user || !user.twoFactorEnabled || isLocked || (payload.tv ?? 0) !== (user.tokenVersion ?? 0)) {
    throw new AppError('Your 2FA session is no longer valid. Please sign in again.', 401);
  }

  const secret = totp.decryptSecret(user.twoFactorSecret);
  const step = secret ? totp.verifyTotp(secret, code, user.lastTotpStep ?? -1) : null;
  if (step === null) {
    await recordFailedLogin(user, req);
    throw new AppError('Invalid or already used 6-digit authenticator code.', 401, 'code');
  }

  user.failedLoginAttempts = 0;
  user.lockUntil = undefined;
  user.lastTotpStep = step;
  await user.save();
  await recordEvent(user._id, 'LOGIN_SUCCESS', req);
  setAuthCookie(res, sign(user));
  res.json({ success: true, data: { user } });
});

exports.logout = (_req, res) => {
  res.clearCookie(COOKIE_NAME, cookieOptions());
  res.json({ success: true, data: { loggedOut: true } });
};

exports.logoutAll = asyncHandler(async (req, res) => {
  req.user.tokenVersion = (req.user.tokenVersion || 0) + 1;
  await req.user.save();
  await recordEvent(req.user._id, 'LOGOUT_ALL', req);
  res.clearCookie(COOKIE_NAME, cookieOptions());
  res.json({ success: true, data: { loggedOutAll: true } });
});

// Always the same answer, so nobody can use this form to find out which emails have accounts
exports.forgotPassword = asyncHandler(async (req, res) => {
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!EMAIL_RE.test(email)) throw new AppError('Enter a valid email address.', 400, 'email');

  const user = await User.findOne({ email });
  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    user.resetTokenHash = sha256(token); // only the hash is stored
    user.resetTokenExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
    await user.save();
    await recordEvent(user._id, 'PASSWORD_RESET_REQUESTED', req);
    await sendPasswordReset(user.email, `${clientUrl()}/reset-password?token=${token}`).catch((e) =>
      console.error('Could not send the reset email:', e.message)
    );
  }
  res.json({
    success: true,
    data: { message: 'If that email has an account, a reset link has been sent. It works for 1 hour.' }
  });
});

exports.resetPassword = asyncHandler(async (req, res) => {
  const token = typeof req.body.token === 'string' ? req.body.token.trim() : '';
  const password = validPassword(req.body.password);
  const user = RESET_TOKEN_RE.test(token)
    ? await User.findOne({ resetTokenHash: sha256(token), resetTokenExpires: { $gt: new Date() } })
    : null;
  if (!user) throw new AppError('This reset link is invalid or has expired. Request a new one.', 400);
  assertNotPersonalPassword(password, user.email, user.username);

  user.passwordHash = await bcrypt.hash(password, 10);
  user.resetTokenHash = undefined; // a link works only once
  user.resetTokenExpires = undefined;
  user.passwordChangedAt = new Date(); // signs out older sessions
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  user.failedLoginAttempts = 0;
  user.lockUntil = undefined;
  await user.save();
  await recordEvent(user._id, 'PASSWORD_RESET_COMPLETED', req);
  res.json({ success: true, data: { reset: true } });
});

exports.changePassword = asyncHandler(async (req, res) => {
  const currentPassword = typeof req.body.currentPassword === 'string' ? req.body.currentPassword : '';
  if (!currentPassword || !(await bcrypt.compare(currentPassword, req.user.passwordHash))) {
    throw new AppError('Current password is incorrect.', 401, 'currentPassword');
  }
  const newPassword = validPassword(req.body.newPassword, 'newPassword');
  assertNotPersonalPassword(newPassword, req.user.email, req.user.username, 'newPassword');
  if (currentPassword === newPassword) {
    throw new AppError('Choose a new password different from your current password.', 400, 'newPassword');
  }
  req.user.passwordHash = await bcrypt.hash(newPassword, 10);
  req.user.passwordChangedAt = new Date();
  req.user.tokenVersion = (req.user.tokenVersion || 0) + 1;
  await req.user.save();
  await recordEvent(req.user._id, 'PASSWORD_CHANGED', req);
  setAuthCookie(res, sign(req.user));
  res.json({ success: true, data: { changed: true } });
});

exports.setup2fa = asyncHandler(async (req, res) => {
  if (req.user.twoFactorEnabled) {
    throw new AppError('Two-factor authentication is already enabled.', 400);
  }
  const secret = totp.generateSecret();
  req.user.twoFactorTempSecret = totp.encryptSecret(secret);
  await req.user.save();
  res.json({
    success: true,
    data: { secret, otpauthUrl: totp.otpauthUrl(req.user.email, secret) }
  });
});

exports.enable2fa = asyncHandler(async (req, res) => {
  const code = typeof req.body.code === 'string' ? req.body.code : '';
  if (!req.user.twoFactorTempSecret) {
    throw new AppError('Start 2FA setup first before verifying a code.', 400, 'code');
  }
  const secret = totp.decryptSecret(req.user.twoFactorTempSecret);
  const step = secret ? totp.verifyTotp(secret, code) : null;
  if (step === null) {
    throw new AppError('Enter a valid 6-digit code from your authenticator app.', 400, 'code');
  }
  req.user.twoFactorEnabled = true;
  req.user.twoFactorSecret = req.user.twoFactorTempSecret;
  req.user.twoFactorTempSecret = undefined;
  req.user.lastTotpStep = step;
  req.user.tokenVersion = (req.user.tokenVersion || 0) + 1;
  await req.user.save();
  await recordEvent(req.user._id, 'TWO_FACTOR_ENABLED', req);
  setAuthCookie(res, sign(req.user));
  res.json({ success: true, data: { user: req.user } });
});

exports.disable2fa = asyncHandler(async (req, res) => {
  if (!req.user.twoFactorEnabled) throw new AppError('Two-factor authentication is not enabled.', 400);
  const pw = typeof req.body.password === 'string' ? req.body.password : '';
  if (!pw || !(await bcrypt.compare(pw, req.user.passwordHash))) {
    throw new AppError('Current password is incorrect.', 401, 'twoFactorPassword');
  }
  const code = typeof req.body.code === 'string' ? req.body.code : '';
  const secret = totp.decryptSecret(req.user.twoFactorSecret);
  const step = secret ? totp.verifyTotp(secret, code, req.user.lastTotpStep ?? -1) : null;
  if (step === null) {
    throw new AppError('Enter a valid 6-digit code from your authenticator app.', 401, 'twoFactorCode');
  }
  req.user.twoFactorEnabled = false;
  req.user.twoFactorSecret = undefined;
  req.user.twoFactorTempSecret = undefined;
  req.user.lastTotpStep = -1;
  req.user.tokenVersion = (req.user.tokenVersion || 0) + 1;
  await req.user.save();
  await recordEvent(req.user._id, 'TWO_FACTOR_DISABLED', req);
  setAuthCookie(res, sign(req.user));
  res.json({ success: true, data: { user: req.user } });
});

exports.securityLog = asyncHandler(async (req, res) => {
  const logs = await SecurityLog.find({ userId: req.user._id })
    .sort({ createdAt: -1 })
    .limit(15)
    .select('event ip userAgent createdAt')
    .lean();
  res.json({ success: true, data: logs });
});

exports.me = (req, res) => res.json({ success: true, data: req.user });

exports.updateMe = asyncHandler(async (req, res) => {
  const { initialBalance, accountCurrency, username, maxRiskPercent, dailyLossLimit } = req.body;
  if (initialBalance !== undefined) req.user.initialBalance = positive(initialBalance, 'initialBalance', 'Initial balance');
  if (accountCurrency !== undefined) req.user.accountCurrency = oneOf(accountCurrency, CURRENCIES, 'accountCurrency', 'Account currency');
  if (username !== undefined) req.user.username = text(username, 'username', 50) || req.user.username;
  // Risk limits: empty clears the limit
  if (maxRiskPercent !== undefined) req.user.maxRiskPercent = optionalPositive(maxRiskPercent, 'maxRiskPercent', 'Maximum risk per trade', 100);
  if (dailyLossLimit !== undefined) req.user.dailyLossLimit = optionalPositive(dailyLossLimit, 'dailyLossLimit', 'Daily loss limit');
  await req.user.save();
  res.json({ success: true, data: req.user });
});

// A full copy of the user's own data (profile and every trade) as JSON
exports.backup = asyncHandler(async (req, res) => {
  const trades = await Trade.find({ userId: req.user._id }).sort({ createdAt: 1 }).lean();
  trades.forEach((t) => { delete t.__v; delete t.chartImagePublicId; });
  res.json({ success: true, data: { exportedAt: new Date().toISOString(), user: req.user, trades } });
});

// FR2 / BR10: delete trades, try to delete images, then the user
exports.deleteMe = asyncHandler(async (req, res) => {
  if (req.body.confirm !== 'DELETE') throw new AppError('Type DELETE to confirm account deletion.', 400, 'confirm');
  if (req.body.password !== undefined) {
    const pw = typeof req.body.password === 'string' ? req.body.password : '';
    if (!pw || !(await bcrypt.compare(pw, req.user.passwordHash))) {
      throw new AppError('Current password is incorrect.', 401, 'deletePassword');
    }
  }
  const trades = await Trade.find({ userId: req.user._id, chartImagePublicId: { $exists: true } });
  if (isConfigured()) {
    await Promise.allSettled(trades.map((t) => cloudinary.uploader.destroy(t.chartImagePublicId)));
  }
  await Trade.deleteMany({ userId: req.user._id });
  await SecurityLog.deleteMany({ userId: req.user._id });
  await User.deleteOne({ _id: req.user._id });
  res.clearCookie(COOKIE_NAME, cookieOptions());
  res.json({ success: true, data: { deleted: true } });
});
