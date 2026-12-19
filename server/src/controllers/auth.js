const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Trade = require('../models/Trade');
const { cloudinary, isConfigured } = require('../config/cloudinary');
const { AppError, asyncHandler } = require('../utils/errors');
const { positive, oneOf, text, password: validPassword, optionalPositive } = require('../utils/validate');
const { CURRENCIES, COOKIE_NAME } = require('../utils/constants');
const { clientUrl } = require('../utils/config');
const { sendPasswordReset } = require('../utils/mailer');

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
const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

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
  if (await User.findOne({ email })) throw new AppError('An account with this email already exists.', 409, 'email');

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({ username, email, passwordHash });
  setAuthCookie(res, sign(user));
  res.status(201).json({ success: true, data: { user } });
});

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
    if (user && !isLocked) {
      user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
      if (user.failedLoginAttempts >= MAX_FAILED_LOGINS) {
        user.lockUntil = new Date(Date.now() + LOCKOUT_MS);
      }
      await user.save();
    }
    throw new AppError('Incorrect email or password.', 401);
  }

  if (user.failedLoginAttempts || user.lockUntil) {
    user.failedLoginAttempts = 0;
    user.lockUntil = undefined;
    await user.save();
  }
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

  user.passwordHash = await bcrypt.hash(password, 10);
  user.resetTokenHash = undefined; // a link works only once
  user.resetTokenExpires = undefined;
  user.passwordChangedAt = new Date(); // signs out older sessions
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  user.failedLoginAttempts = 0;
  user.lockUntil = undefined;
  await user.save();
  res.json({ success: true, data: { reset: true } });
});

exports.changePassword = asyncHandler(async (req, res) => {
  const currentPassword = typeof req.body.currentPassword === 'string' ? req.body.currentPassword : '';
  if (!currentPassword || !(await bcrypt.compare(currentPassword, req.user.passwordHash))) {
    throw new AppError('Current password is incorrect.', 401, 'currentPassword');
  }
  const newPassword = validPassword(req.body.newPassword, 'newPassword');
  if (currentPassword === newPassword) {
    throw new AppError('Choose a new password different from your current password.', 400, 'newPassword');
  }
  req.user.passwordHash = await bcrypt.hash(newPassword, 10);
  req.user.passwordChangedAt = new Date();
  req.user.tokenVersion = (req.user.tokenVersion || 0) + 1;
  await req.user.save();
  setAuthCookie(res, sign(req.user));
  res.json({ success: true, data: { changed: true } });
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
  await User.deleteOne({ _id: req.user._id });
  res.clearCookie(COOKIE_NAME, cookieOptions());
  res.json({ success: true, data: { deleted: true } });
});
