const Trade = require('../models/Trade');
const { AppError, asyncHandler } = require('../utils/errors');
const { computeMetrics, groupBy } = require('../services/metrics');
const { monthRange, dailyPnl } = require('../services/calendar');
const { buildFilter } = require('./trades');
const { calculateRisk } = require('../utils/calc');
const { positive, normalisePair } = require('../utils/validate');

// Only CLOSED trades count towards realised metrics (BR11)
// .select() loads only the fields the maths needs (not notes, images, etc.)
const closedTrades = (req) =>
  Trade.find(buildFilter(req.user._id, req.query, 'CLOSED'))
    .select('pair session setupName emotion ruleFollowed pnl rMultiple closedAt')
    .lean();

exports.summary = asyncHandler(async (req, res) => {
  const { equityCurve, ...metrics } = computeMetrics(await closedTrades(req), req.user.initialBalance);
  res.json({ success: true, data: metrics });
});

exports.breakdown = asyncHandler(async (req, res) => {
  const trades = await closedTrades(req);
  const { equityCurve, ...summary } = computeMetrics(trades, req.user.initialBalance);
  const withPlan = trades.map((t) => ({ ...t, plan: t.ruleFollowed === false ? 'Broke my plan' : 'Followed my plan' }));
  res.json({
    success: true,
    data: {
      summary, // included so Dashboard can load metrics + charts in one DB query
      equityCurve, // each point also has `drawdown` (% below the highest equity so far)
      byPair: groupBy(trades, 'pair'),
      bySetup: groupBy(trades, 'setupName'),
      bySession: groupBy(trades, 'session'),
      byEmotion: groupBy(trades, 'emotion'),
      byPlan: groupBy(withPlan, 'plan')
    }
  });
});

// GET /analytics/calendar?month=2026-11&tzOffset=-180  (P&L per day, by closing date)
exports.calendar = asyncHandler(async (req, res) => {
  const now = new Date();
  const month =
    typeof req.query.month === 'string' && req.query.month
      ? req.query.month
      : `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
  if (!m) throw new AppError('Month must look like 2026-11.', 400, 'month');
  const offset = Math.max(-840, Math.min(840, parseInt(req.query.tzOffset, 10) || 0));
  const { start, end } = monthRange(Number(m[1]), Number(m[2]), offset);

  const trades = await Trade.find({ userId: req.user._id, status: 'CLOSED', closedAt: { $gte: start, $lt: end } })
    .select('pnl closedAt')
    .lean();
  res.json({ success: true, data: { month, ...dailyPnl(trades, offset) } });
});

// POST /calculator/risk (FR3): the calculator does not save anything
exports.riskCalculator = asyncHandler(async (req, res) => {
  const b = req.body;
  const result = calculateRisk({
    balance: positive(b.balance, 'balance', 'Balance'),
    riskPercent: positive(b.riskPercent, 'riskPercent', 'Risk percentage'),
    pair: normalisePair(b.pair),
    entry: positive(b.entry, 'entry', 'Entry price'),
    stopLoss: positive(b.stopLoss, 'stopLoss', 'Stop loss'),
    takeProfit: positive(b.takeProfit, 'takeProfit', 'Take profit'),
    pipValue: b.pipValue ? positive(b.pipValue, 'pipValue', 'Pip value per lot') : undefined,
    quoteToUsd: b.quoteToUsd ? positive(b.quoteToUsd, 'quoteToUsd', 'USD value of the quote currency') : undefined,
    accountCurrency: req.user.accountCurrency
  });
  res.json({ success: true, data: result });
});
