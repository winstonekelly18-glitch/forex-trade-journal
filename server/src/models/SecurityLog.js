const mongoose = require('mongoose');

const securityLogSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    event: {
      type: String,
      required: true,
      enum: [
        'REGISTER',
        'LOGIN_SUCCESS',
        'LOGIN_FAILED',
        'ACCOUNT_LOCKED',
        'LOGOUT_ALL',
        'PASSWORD_CHANGED',
        'PASSWORD_RESET_REQUESTED',
        'PASSWORD_RESET_COMPLETED',
        'TWO_FACTOR_ENABLED',
        'TWO_FACTOR_DISABLED'
      ]
    },
    ip: { type: String, default: '' },
    userAgent: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now }
  },
  { versionKey: false }
);

securityLogSchema.index({ userId: 1, createdAt: -1 });
securityLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 }); // 90-day retention

module.exports = mongoose.model('SecurityLog', securityLogSchema);
