const mongoose = require('mongoose');
const { DIRECTIONS, SESSIONS, STATUSES } = require('../utils/constants');

const tradeSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    pair: { type: String, required: true },
    direction: { type: String, enum: DIRECTIONS, required: true },
    lotSize: { type: Number, required: true, min: 0.01 },
    entryPrice: { type: Number, required: true },
    stopLoss: { type: Number, required: true },
    takeProfit: { type: Number, required: true },
    exitPrice: Number,
    pipValuePerLot: { type: Number, required: true },
    riskAmount: { type: Number, required: true },
    status: { type: String, enum: STATUSES, default: 'OPEN' },
    grossPnl: Number, // before commission and swap
    commission: { type: Number, default: 0 },
    swap: { type: Number, default: 0 },
    pnl: Number, // net: grossPnl + commission + swap
    pnlSource: { type: String, enum: ['CALCULATED', 'BROKER_OVERRIDE'] },
    rMultiple: Number,
    session: { type: String, enum: SESSIONS, required: true },
    setupName: { type: String, trim: true, maxlength: 80, default: '' },
    ruleFollowed: { type: Boolean, default: true },
    emotion: { type: String, trim: true, maxlength: 50, default: '' },
    notes: { type: String, maxlength: 2000, default: '' },
    chartImageUrl: String,
    chartImagePublicId: String,
    openedAt: { type: Date, default: Date.now },
    closedAt: Date
  },
  { timestamps: true }
);

// SDS 5.4
tradeSchema.index({ userId: 1, createdAt: -1 });
tradeSchema.index({ userId: 1, setupName: 1 });
tradeSchema.index({ userId: 1, pair: 1 });
tradeSchema.index({ userId: 1, session: 1 });
tradeSchema.index({ userId: 1, status: 1, openedAt: -1 }); // analytics: closed trades in a date range
tradeSchema.index({ userId: 1, status: 1, closedAt: -1 }); // calendar & daily loss limit queries

tradeSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    delete ret.chartImagePublicId;
    return ret;
  }
});

module.exports = mongoose.model('Trade', tradeSchema);
