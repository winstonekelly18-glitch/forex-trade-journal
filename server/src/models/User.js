const mongoose = require('mongoose');
const { CURRENCIES } = require('../utils/constants');

const userSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, trim: true, maxlength: 50 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    accountCurrency: { type: String, enum: CURRENCIES, default: 'USD' },
    initialBalance: { type: Number, default: 10000, min: [0.01, 'Initial balance must be above 0'] },
    // Optional risk limits (null = no limit). They only warn, they never block a trade.
    maxRiskPercent: { type: Number, default: null, min: [0.01, 'Maximum risk must be above 0'], max: [100, 'Maximum risk cannot be more than 100'] },
    dailyLossLimit: { type: Number, default: null, min: [0.01, 'Daily loss limit must be above 0'] },
    // Password reset: only a hash of the emailed token is stored
    resetTokenHash: String,
    resetTokenExpires: Date,
    passwordChangedAt: Date,
    // Incrementing tokenVersion immediately revokes all active JWT sessions
    tokenVersion: { type: Number, default: 0 },
    // Per-account brute-force protection
    failedLoginAttempts: { type: Number, default: 0 },
    lockUntil: Date,
    // Optional TOTP 2FA (secrets encrypted at rest with AES-256-GCM)
    twoFactorEnabled: { type: Boolean, default: false },
    twoFactorSecret: String,
    twoFactorTempSecret: String,
    lastTotpStep: { type: Number, default: -1 }
  },
  { timestamps: true }
);

// Never send secrets or internal security counters to the browser (SDS 7.1)
userSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.passwordHash;
    delete ret.resetTokenHash;
    delete ret.resetTokenExpires;
    delete ret.passwordChangedAt;
    delete ret.tokenVersion;
    delete ret.failedLoginAttempts;
    delete ret.lockUntil;
    delete ret.twoFactorSecret;
    delete ret.twoFactorTempSecret;
    delete ret.lastTotpStep;
    delete ret.__v;
    return ret;
  }
});

module.exports = mongoose.model('User', userSchema);
