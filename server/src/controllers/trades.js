const mongoose = require('mongoose');
const Trade = require('../models/Trade');
const { cloudinary, isConfigured } = require('../config/cloudinary');
const { AppError, asyncHandler } = require('../utils/errors');
const { positive, finite, oneOf, text, normalisePair, optionalNumber } = require('../utils/validate');
const { DIRECTIONS, SESSIONS, STATUSES } = require('../utils/constants');
const calc = require('../utils/calc');

// ---------- helpers ----------

// Every query starts with the authenticated userId (BR1), then adds only allow-listed filters.
function buildFilter(userId, query, forceStatus) {
  const filter = { userId };
  const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null); // blocks {"$ne": ...} injection

  if (str(query.pair)) filter.pair = normalisePair(query.pair);
  if (str(query.setup)) filter.setupName = str(query.setup);
  if (str(query.session)) filter.session = oneOf(str(query.session), SESSIONS, 'session', 'Session');
  if (forceStatus) filter.status = forceStatus;
  else if (str(query.status)) filter.status = oneOf(str(query.status), STATUSES, 'status', 'Status');

  const from = str(query.from), to = str(query.to);
  if (from || to) {
    filter.openedAt = {};
    if (from) {
      const d = new Date(from);
      if (isNaN(d)) throw new AppError('The "from" date is not valid.', 400, 'from');
      filter.openedAt.$gte = d;
    }
    if (to) {
      const d = new Date(to);
      if (isNaN(d)) throw new AppError('The "to" date is not valid.', 400, 'to');
      d.setUTCHours(23, 59, 59, 999); // include the whole end day
      filter.openedAt.$lte = d;
    }
    if (from && to && filter.openedAt.$gte > filter.openedAt.$lte) {
      throw new AppError('The "from" date must be before the "to" date.', 400, 'from');
    }
  }
  return filter;
}

async function findOwned(req) {
  // Both the trade id AND the logged-in user id must match (FR5)
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError('Trade not found.', 404);
  const trade = await Trade.findOne({ _id: req.params.id, userId: req.user._id });
  if (!trade) throw new AppError('Trade not found.', 404);
  return trade;
}

function resolvePipValue(body, pair, price, currency) {
  if (body.pipValuePerLot !== undefined && body.pipValuePerLot !== '') {
    return positive(body.pipValuePerLot, 'pipValuePerLot', 'Pip value per lot');
  }
  const hasRate = body.quoteToUsd !== undefined && body.quoteToUsd !== '';
  const quoteToUsd = hasRate ? positive(body.quoteToUsd, 'quoteToUsd', 'USD value of the quote currency') : undefined;
  const pv = calc.pipValuePerLot(pair, price, currency, quoteToUsd);
  if (!pv) {
    throw new AppError(
      `The pip value for this pair cannot be worked out automatically. Enter the USD value of 1 ${calc.splitPair(pair).quote}, or the pip value per lot.`,
      400,
      'quoteToUsd'
    );
  }
  return pv;
}

const usd = (n) => `$${n.toFixed(2)}`;

// Soft risk limits from Settings. They warn; the user can still save the trade.
// "Today" is the UTC day. Balance = starting balance + all closed P&L.
async function limitWarnings(user, riskAmount) {
  if (!user.maxRiskPercent && !user.dailyLossLimit) return [];
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);
  const [row] = await Trade.aggregate([
    { $match: { userId: user._id, status: 'CLOSED' } },
    { $group: { _id: null, total: { $sum: '$pnl' }, today: { $sum: { $cond: [{ $gte: ['$closedAt', startOfDay] }, '$pnl', 0] } } } }
  ]);
  const balance = user.initialBalance + (row ? row.total : 0);
  const lostToday = Math.max(0, -(row ? row.today : 0));
  const warnings = [];

  if (user.maxRiskPercent && balance > 0) {
    const pct = calc.round((riskAmount / balance) * 100);
    if (pct > user.maxRiskPercent) {
      warnings.push(`This trade risks ${pct}% of your balance (${usd(riskAmount)}), above your limit of ${user.maxRiskPercent}%.`);
    }
  }
  if (user.dailyLossLimit) {
    if (lostToday >= user.dailyLossLimit) {
      warnings.push(`You have already lost ${usd(lostToday)} today, which reaches your daily loss limit of ${usd(user.dailyLossLimit)}.`);
    } else if (lostToday + riskAmount > user.dailyLossLimit) {
      warnings.push(`If this trade hits its stop loss, your loss today would be ${usd(lostToday + riskAmount)}, above your daily limit of ${usd(user.dailyLossLimit)}.`);
    }
  }
  return warnings;
}

const riskFor = (pair, entry, sl, lots, pv) => calc.round(calc.pipsBetween(pair, entry, sl) * pv * lots);

// ---------- handlers ----------

exports.create = asyncHandler(async (req, res) => {
  const b = req.body;
  const pair = normalisePair(b.pair);
  const direction = oneOf(b.direction, DIRECTIONS, 'direction', 'Direction');
  const lotSize = positive(b.lotSize, 'lotSize', 'Lot size');
  const entryPrice = positive(b.entryPrice, 'entryPrice', 'Entry price');
  const stopLoss = positive(b.stopLoss, 'stopLoss', 'Stop loss');
  const takeProfit = positive(b.takeProfit, 'takeProfit', 'Take profit');
  const session = oneOf(b.session, SESSIONS, 'session', 'Session');
  calc.assertLevels(direction, entryPrice, stopLoss, takeProfit);

  const pipValuePerLot = resolvePipValue(b, pair, entryPrice, req.user.accountCurrency);
  const riskAmount = riskFor(pair, entryPrice, stopLoss, lotSize, pipValuePerLot); // BR3: captured at entry

  // Risk limits: answer 409 with the warnings until the user confirms with acceptWarnings
  const warnings = await limitWarnings(req.user, riskAmount);
  if (warnings.length && b.acceptWarnings !== true && b.acceptWarnings !== 'true') {
    const e = new AppError(warnings.join(' '), 409);
    e.warnings = warnings;
    throw e;
  }

  const trade = await Trade.create({
    userId: req.user._id, // from the token, not the body
    pair, direction, lotSize, entryPrice, stopLoss, takeProfit, session,
    pipValuePerLot,
    riskAmount,
    setupName: text(b.setupName, 'setupName', 80),
    emotion: text(b.emotion, 'emotion', 50),
    notes: text(b.notes, 'notes', 2000),
    ruleFollowed: b.ruleFollowed === undefined ? true : Boolean(b.ruleFollowed)
  });
  res.status(201).json({ success: true, data: trade });
});

// The history table and Dashboard open-position strip need these summary columns; detail loads the rest
const LIST_FIELDS = 'pair direction lotSize entryPrice stopLoss takeProfit riskAmount session setupName status pnl rMultiple openedAt createdAt';

exports.list = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
  const filter = buildFilter(req.user._id, req.query);
  const [items, total] = await Promise.all([
    Trade.find(filter).select(LIST_FIELDS).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Trade.countDocuments(filter)
  ]);
  res.json({ success: true, data: { items, page, limit, total, pages: Math.ceil(total / limit) } });
});

exports.getOne = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await findOwned(req) });
});

exports.update = asyncHandler(async (req, res) => {
  const trade = await findOwned(req);
  const b = req.body;

  // Notes and tags can always be edited
  if (b.notes !== undefined) trade.notes = text(b.notes, 'notes', 2000);
  if (b.emotion !== undefined) trade.emotion = text(b.emotion, 'emotion', 50);
  if (b.setupName !== undefined) trade.setupName = text(b.setupName, 'setupName', 80);
  if (b.session !== undefined) trade.session = oneOf(b.session, SESSIONS, 'session', 'Session');
  if (b.ruleFollowed !== undefined) trade.ruleFollowed = Boolean(b.ruleFollowed);

  // Plan levels only while the trade is OPEN (SDS 4.4)
  const touchesLevels = ['stopLoss', 'takeProfit', 'lotSize'].some((k) => b[k] !== undefined);
  if (touchesLevels) {
    if (trade.status !== 'OPEN') throw new AppError('Entry, stop loss, take profit and lot size cannot be changed on a closed trade.', 400);
    if (b.stopLoss !== undefined) trade.stopLoss = positive(b.stopLoss, 'stopLoss', 'Stop loss');
    if (b.takeProfit !== undefined) trade.takeProfit = positive(b.takeProfit, 'takeProfit', 'Take profit');
    if (b.lotSize !== undefined) trade.lotSize = positive(b.lotSize, 'lotSize', 'Lot size');
    calc.assertLevels(trade.direction, trade.entryPrice, trade.stopLoss, trade.takeProfit);
    trade.riskAmount = riskFor(trade.pair, trade.entryPrice, trade.stopLoss, trade.lotSize, trade.pipValuePerLot);
  }
  await trade.save();
  res.json({ success: true, data: trade });
});

exports.close = asyncHandler(async (req, res) => {
  const trade = await findOwned(req);
  if (trade.status !== 'OPEN') throw new AppError('This trade is already closed.', 400);
  const b = req.body;

  const exitPrice = positive(b.exitPrice, 'exitPrice', 'Exit price');
  // Costs as the broker shows them (negative = cost). Empty means 0.
  const commission = calc.round(optionalNumber(b.commission, 'commission', 'Commission'));
  const swap = calc.round(optionalNumber(b.swap, 'swap', 'Swap'));
  let gross, source;
  if (b.pnlOverride !== undefined && b.pnlOverride !== '' && b.pnlOverride !== null) {
    gross = calc.round(finite(b.pnlOverride, 'pnlOverride', 'Broker P&L')); // BR8
    source = 'BROKER_OVERRIDE';
  } else {
    gross = calc.calculatePnl({
      pair: trade.pair, direction: trade.direction, entry: trade.entryPrice,
      exit: exitPrice, lots: trade.lotSize, pipValue: trade.pipValuePerLot
    }).pnl;
    source = 'CALCULATED';
  }

  const pnl = calc.round(gross + commission + swap); // net P&L, used by every metric
  trade.exitPrice = exitPrice;
  trade.grossPnl = gross;
  trade.commission = commission;
  trade.swap = swap;
  trade.pnl = pnl;
  trade.pnlSource = source;
  trade.rMultiple = calc.calculateRMultiple(pnl, trade.riskAmount);
  trade.status = 'CLOSED';
  trade.closedAt = new Date();
  if (b.emotion !== undefined) trade.emotion = text(b.emotion, 'emotion', 50);
  if (b.ruleFollowed !== undefined) trade.ruleFollowed = Boolean(b.ruleFollowed);
  await trade.save();
  res.json({ success: true, data: trade });
});

exports.remove = asyncHandler(async (req, res) => {
  const trade = await findOwned(req);
  if (trade.chartImagePublicId && isConfigured()) {
    await cloudinary.uploader.destroy(trade.chartImagePublicId).catch(() => {}); // BR10: attempt, don't block
  }
  await trade.deleteOne();
  res.json({ success: true, data: { deleted: true } });
});

// ---------- screenshot (FR8) ----------

const isPng = (b) =>
  b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 &&
  b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a;
const isJpg = (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

exports.uploadScreenshot = asyncHandler(async (req, res) => {
  const trade = await findOwned(req); // ownership checked BEFORE anything is uploaded
  if (!req.file) throw new AppError('Choose a PNG or JPG image to upload.', 400, 'screenshot');
  if (!isPng(req.file.buffer) && !isJpg(req.file.buffer)) {
    throw new AppError('That file is not a real PNG or JPG image.', 400, 'screenshot');
  }
  if (!isConfigured()) {
    throw new AppError('Image storage is not set up on the server (missing Cloudinary keys).', 503, 'screenshot');
  }

  const result = await new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream({ folder: 'forex-journal', resource_type: 'image', allowed_formats: ['png', 'jpg', 'jpeg'] }, (err, r) => (err ? reject(err) : resolve(r)))
      .end(req.file.buffer);
  }).catch(() => {
    throw new AppError('The image could not be uploaded. Please try again.', 502, 'screenshot');
  });

  const oldId = trade.chartImagePublicId;
  try {
    trade.chartImageUrl = result.secure_url;
    trade.chartImagePublicId = result.public_id;
    await trade.save();
  } catch (e) {
    await cloudinary.uploader.destroy(result.public_id).catch(() => {}); // clean up, no false success
    throw e;
  }
  if (oldId) await cloudinary.uploader.destroy(oldId).catch(() => {});
  res.json({ success: true, data: trade });
});

// ---------- CSV export (FR12) ----------

const CSV_COLUMNS = [
  'pair', 'direction', 'lotSize', 'entryPrice', 'stopLoss', 'takeProfit', 'exitPrice', 'status',
  'grossPnl', 'commission', 'swap', 'pnl', 'pnlSource', 'rMultiple', 'session', 'setupName', 'ruleFollowed', 'emotion', 'notes',
  'openedAt', 'closedAt'
];

function csvCell(value) {
  if (value === undefined || value === null) return '';
  if (value instanceof Date) return value.toISOString();
  let s = String(value);
  // Stop spreadsheet formula injection on text fields (SDS 5.9)
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

exports.exportCsv = asyncHandler(async (req, res) => {
  const filter = buildFilter(req.user._id, req.query); // same filters as history; ALL matching rows
  const trades = await Trade.find(filter).sort({ createdAt: -1 }).lean();
  const rows = [CSV_COLUMNS.join(',')];
  trades.forEach((t) => rows.push(CSV_COLUMNS.map((c) => csvCell(t[c])).join(',')));
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="trades.csv"');
  res.send('\uFEFF' + rows.join('\r\n')); // BOM so Excel reads UTF-8 correctly
});

exports.buildFilter = buildFilter;
exports.csvCell = csvCell;
