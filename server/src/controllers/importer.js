// CSV import (MT4/MT5 style exports and this app's own CSV export).
// Only CLOSED trades on major currency pairs are imported. Each skipped row gets a reason.
const Trade = require('../models/Trade');
const { AppError, asyncHandler } = require('../utils/errors');
const { parseCsv } = require('../utils/csv');
const calc = require('../utils/calc');
const { FX_CODES, MAX_IMPORT_ROWS, SESSIONS } = require('../utils/constants');

// Header names (lower case, letters and numbers only) -> the field they fill.
// "price" and "time" appear twice in MT exports (open, then close): see mapHeaders().
const ALIASES = {
  pair: ['pair', 'symbol', 'instrument', 'item'],
  direction: ['direction', 'type', 'side', 'action'],
  lots: ['lots', 'lotsize', 'volume', 'size'],
  entry: ['entry', 'entryprice', 'openprice'],
  exit: ['exit', 'exitprice', 'closeprice'],
  sl: ['sl', 'stoploss'],
  tp: ['tp', 'takeprofit'],
  openedAt: ['openedat', 'opentime', 'opendate'],
  closedAt: ['closedat', 'closetime', 'closedate'],
  grossProfit: ['profit'], // MT "Profit" is before commission and swap
  netPnl: ['pnl', 'netpnl', 'netpl', 'pl', 'netprofit'], // already after costs
  commission: ['commission'],
  swap: ['swap'],
  setup: ['setup', 'setupname'],
  emotion: ['emotion'],
  notes: ['notes', 'comment'],
  status: ['status'],
  session: ['session']
};
const REQUIRED = ['pair', 'direction', 'lots', 'entry'];

const norm = (h) => String(h).toLowerCase().replace(/[^a-z0-9]/g, '');

function mapHeaders(headerRow) {
  const index = {};
  let price = 0;
  let time = 0;
  headerRow.forEach((h, i) => {
    const n = norm(h);
    if (n === 'price') { index[price === 0 ? 'entry' : 'exit'] = i; price += 1; return; }
    if (n === 'time') { time += 1; index[time === 1 ? 'openedAt' : 'closedAt'] = i; return; }
    for (const [field, names] of Object.entries(ALIASES)) {
      if (names.includes(n) && index[field] === undefined) { index[field] = i; return; }
    }
  });
  // one lone "Time" column is the closing time of the deal
  if (time === 1) { index.closedAt = index.openedAt; delete index.openedAt; }
  return index;
}

function toNumber(value, decimalComma) {
  if (value === undefined || value === null) return NaN;
  let s = String(value).trim().replace(/\s/g, '');
  if (s === '') return NaN;
  s = decimalComma ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  return Number(s);
}

// "2026.01.15 10:30:00" (MT), "2026-01-15 10:30" or ISO. Times are read as UTC.
function toDate(value) {
  if (!value || !String(value).trim()) return null;
  let s = String(value).trim().replace(/^(\d{4})\.(\d{2})\.(\d{2})/, '$1-$2-$3');
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) s += 'T00:00:00Z';
  else {
    s = s.replace(' ', 'T');
    if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(s)) s += 'Z';
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

function toPair(symbol) {
  const letters = String(symbol).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6); // EURUSD.m -> EURUSD
  if (letters.length !== 6) return null;
  const [base, quote] = [letters.slice(0, 3), letters.slice(3)];
  if (base === quote || !FX_CODES.includes(base) || !FX_CODES.includes(quote)) return null;
  return `${base}/${quote}`;
}

function toDirection(type) {
  const t = String(type).trim().toLowerCase();
  if (t === 'buy' || t === 'long') return 'LONG';
  if (t === 'sell' || t === 'short') return 'SHORT';
  return null;
}

// Approximate session from the opening hour (UTC)
function sessionFor(date) {
  const h = date.getUTCHours();
  if (h >= 22 || h < 7) return 'Asian';
  return h < 13 ? 'London' : 'New York';
}

// One CSV record -> a trade object, or { error }
function buildTrade(rec, decimalComma) {
  const pair = toPair(rec.pair);
  if (!pair) return { error: `"${rec.pair}" is not a supported major currency pair.` };
  const direction = toDirection(rec.direction);
  if (!direction) return { error: `"${rec.direction}" is not a buy or sell.` };
  const lots = toNumber(rec.lots, decimalComma);
  if (!(lots >= 0.01)) return { error: 'The lot size must be at least 0.01.' };
  const entry = toNumber(rec.entry, decimalComma);
  if (!(entry > 0)) return { error: 'The entry price is missing or not a number.' };

  const exit = toNumber(rec.exit, decimalComma);
  const closedAtRaw = toDate(rec.closedAt);
  const openedAt = toDate(rec.openedAt) || closedAtRaw;
  const closedAt = closedAtRaw || openedAt;
  if (!openedAt) return { error: 'The open time is missing or not a date.' };
  if (rec.status && String(rec.status).toUpperCase() === 'OPEN') return { error: 'Open trades are not imported.' };

  const sl = toNumber(rec.sl, decimalComma);
  const tp = toNumber(rec.tp, decimalComma);
  const commission = Number.isFinite(toNumber(rec.commission, decimalComma)) ? toNumber(rec.commission, decimalComma) : 0;
  const swap = Number.isFinite(toNumber(rec.swap, decimalComma)) ? toNumber(rec.swap, decimalComma) : 0;
  const netGiven = toNumber(rec.netPnl, decimalComma);
  const grossGiven = toNumber(rec.grossProfit, decimalComma);

  let gross;
  let net;
  let source = 'BROKER_OVERRIDE';
  if (Number.isFinite(netGiven)) {
    net = netGiven;
    gross = net - commission - swap;
  } else if (Number.isFinite(grossGiven)) {
    gross = grossGiven;
    net = gross + commission + swap;
  }

  // Pip value: automatic for USD pairs, otherwise worked back from the broker's own profit
  let pipValuePerLot = calc.pipValuePerLot(pair, entry);
  if (!pipValuePerLot) {
    const pips = Number.isFinite(exit) ? calc.calculatePnl({ pair, direction, entry, exit, lots, pipValue: 1 }).pips : 0;
    const derived = pips !== 0 && gross !== undefined ? gross / (pips * lots) : NaN;
    if (!(derived > 0)) return { error: `Cannot work out the pip value for ${pair} from this row.` };
    pipValuePerLot = calc.round(derived, 4);
  }

  if (gross === undefined) {
    if (!(exit > 0)) return { error: 'The row has neither a profit figure nor an exit price.' };
    gross = calc.calculatePnl({ pair, direction, entry, exit, lots, pipValue: pipValuePerLot }).pnl;
    net = calc.round(gross + commission + swap);
    source = 'CALCULATED';
  }

  const riskAmount = sl > 0 ? calc.round(calc.pipsBetween(pair, entry, sl) * pipValuePerLot * lots) : 0;
  const session = SESSIONS.includes(rec.session) ? rec.session : sessionFor(openedAt);
  net = calc.round(net);

  return {
    trade: {
      pair, direction, lotSize: lots, entryPrice: entry,
      stopLoss: sl > 0 ? sl : 0, takeProfit: tp > 0 ? tp : 0,
      exitPrice: exit > 0 ? exit : undefined,
      pipValuePerLot, riskAmount, status: 'CLOSED',
      grossPnl: calc.round(gross), commission, swap, pnl: net, pnlSource: source,
      rMultiple: calc.calculateRMultiple(net, riskAmount),
      session,
      setupName: String(rec.setup || '').trim().slice(0, 80),
      emotion: String(rec.emotion || '').trim().slice(0, 50),
      notes: String(rec.notes || '').trim().slice(0, 2000),
      openedAt, closedAt
    }
  };
}

// Pure function (no database): CSV text -> { trades, errors }
function rowsToTrades(csvText) {
  const { rows, delimiter } = parseCsv(csvText);
  if (rows.length < 2) throw new AppError('The file has no data rows.', 400, 'csv');
  if (rows.length - 1 > MAX_IMPORT_ROWS) throw new AppError(`Import up to ${MAX_IMPORT_ROWS} rows at a time.`, 400, 'csv');

  const index = mapHeaders(rows[0]);
  const missing = REQUIRED.filter((f) => index[f] === undefined);
  if (missing.length) {
    throw new AppError(
      `Could not find these columns: ${missing.join(', ')}. Check the first row of the file.`,
      400,
      'csv'
    );
  }

  const trades = [];
  const errors = [];
  rows.slice(1).forEach((cells, i) => {
    const rec = {};
    Object.entries(index).forEach(([field, col]) => { rec[field] = cells[col]; });
    const out = buildTrade(rec, delimiter === ';');
    if (out.error) errors.push({ row: i + 2, reason: out.error }); // +2: header is row 1
    else trades.push({ row: i + 2, ...out.trade });
  });
  return { trades, errors };
}

const keyOf = (t) => `${t.pair}|${new Date(t.openedAt).getTime()}|${t.entryPrice}|${t.lotSize}`;

// POST /trades/import  { csv: "..." }
exports.importCsv = asyncHandler(async (req, res) => {
  if (typeof req.body.csv !== 'string' || !req.body.csv.trim()) {
    throw new AppError('Choose a CSV file to import.', 400, 'csv');
  }
  const { trades, errors } = rowsToTrades(req.body.csv);

  // Skip rows already in this user's journal (same pair, open time, entry and lots)
  const existing = trades.length
    ? await Trade.find({ userId: req.user._id, openedAt: { $in: trades.map((t) => t.openedAt) } })
      .select('pair openedAt entryPrice lotSize')
      .lean()
    : [];
  const seen = new Set(existing.map(keyOf));

  const docs = [];
  trades.forEach(({ row, ...t }) => {
    const doc = new Trade({ ...t, userId: req.user._id }); // user id from the token (BR1)
    const invalid = doc.validateSync();
    if (seen.has(keyOf(t))) errors.push({ row, reason: 'Already in your journal.' });
    else if (invalid) errors.push({ row, reason: Object.values(invalid.errors)[0].message });
    else { seen.add(keyOf(t)); docs.push(doc); }
  });
  if (docs.length) await Trade.insertMany(docs);

  errors.sort((a, b) => a.row - b.row);
  res.json({ success: true, data: { imported: docs.length, skippedCount: errors.length, skipped: errors.slice(0, 50) } });
});

exports.rowsToTrades = rowsToTrades;
