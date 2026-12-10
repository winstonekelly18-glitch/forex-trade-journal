// All financial formulas live here (SDS 1.3): the API and the unit tests
// use the same functions, so a formula is written and tested once.
const { AppError } = require('./errors');

const round = (n, dp = 2) => {
  const f = 10 ** dp;
  return Math.round((n + Number.EPSILON) * f) / f;
};

function splitPair(pair) {
  const p = pair.toUpperCase().replace(/[^A-Z]/g, '');
  return { base: p.slice(0, 3), quote: p.slice(3, 6) };
}

// 0.01 for JPY-quoted pairs and Gold (XAU), 0.0001 otherwise
function pipSize(pair) {
  const { base, quote } = splitPair(pair);
  return quote === 'JPY' || base === 'XAU' ? 0.01 : 0.0001;
}

// Pip value per 1.00 standard lot (100,000 FX units; 100 oz for XAU) in USD.
// Works automatically for pairs with USD as base or quote on a USD account.
// Crosses (EUR/GBP...) need quoteToUsd: the USD value of 1 unit of the quote currency
// (EUR/GBP: 1 GBP = 1.27 USD). Without it they return null and the user must give the pip value.
function pipValuePerLot(pair, price, accountCurrency = 'USD', quoteToUsd) {
  if (accountCurrency !== 'USD') return null;
  const { base, quote } = splitPair(pair);
  const size = pipSize(pair);
  const unitsPerLot = base === 'XAU' ? 100 : 100000;
  if (quote === 'USD') return size * unitsPerLot; // EUR/USD -> 10, XAU/USD -> 1
  if (base === 'USD') return (size * unitsPerLot) / price; // USD/JPY @150 -> 6.67
  if (quoteToUsd > 0) return size * unitsPerLot * quoteToUsd; // EUR/GBP, 1 GBP = 1.25 USD -> 12.5
  return null;
}

// BR2: LONG needs SL < entry < TP, SHORT needs TP < entry < SL
function assertLevels(direction, entry, stopLoss, takeProfit) {
  if (direction === 'LONG') {
    if (!(stopLoss < entry)) throw new AppError('Enter a stop-loss price below the entry price for a LONG trade.', 400, 'stopLoss');
    if (!(takeProfit > entry)) throw new AppError('Enter a take-profit price above the entry price for a LONG trade.', 400, 'takeProfit');
  } else {
    if (!(stopLoss > entry)) throw new AppError('Enter a stop-loss price above the entry price for a SHORT trade.', 400, 'stopLoss');
    if (!(takeProfit < entry)) throw new AppError('Enter a take-profit price below the entry price for a SHORT trade.', 400, 'takeProfit');
  }
}

function pipsBetween(pair, a, b) {
  // rounded to 1 dp to remove floating-point noise (1.11 - 1.10 = 0.010000000000000009)
  return round(Math.abs(a - b) / pipSize(pair), 1);
}

function riskAmountFromBalance(balance, riskPercent) {
  return round((balance * riskPercent) / 100);
}

// Risk calculator (FR3). Direction is inferred from where the stop loss sits.
function calculateRisk({ balance, riskPercent, pair, entry, stopLoss, takeProfit, pipValue, quoteToUsd, accountCurrency = 'USD' }) {
  if (!(riskPercent > 0 && riskPercent <= 100)) {
    throw new AppError('Risk percentage must be above 0 and no more than 100.', 400, 'riskPercent');
  }
  if (entry === stopLoss) throw new AppError('Stop loss cannot equal the entry price.', 400, 'stopLoss');
  const direction = stopLoss < entry ? 'LONG' : 'SHORT';
  assertLevels(direction, entry, stopLoss, takeProfit);

  const pv = pipValue || pipValuePerLot(pair, entry, accountCurrency, quoteToUsd);
  if (!pv) {
    throw new AppError(
      `The pip value for this pair cannot be worked out automatically. Enter the USD value of 1 ${splitPair(pair).quote}, or the pip value per lot.`,
      400,
      'quoteToUsd'
    );
  }

  const riskAmount = riskAmountFromBalance(balance, riskPercent);
  const stopPips = pipsBetween(pair, entry, stopLoss);
  const rewardPips = pipsBetween(pair, takeProfit, entry);
  const rawLots = riskAmount / (stopPips * pv);
  const lotSize = Math.floor(rawLots * 100 + 1e-9) / 100; // round DOWN to 0.01 lot step
  return {
    direction,
    riskAmount,
    stopPips,
    rewardPips,
    rewardRiskRatio: round(rewardPips / stopPips, 2),
    pipSize: pipSize(pair),
    pipValuePerLot: round(pv, 4),
    suggestedLots: lotSize,
    actualRisk: round(lotSize * stopPips * pv),
    warning: riskPercent > 2 ? 'Risking more than 2% per trade is aggressive.' : null,
    assumptions: [
      `Pip size ${pipSize(pair)}; pip value ${round(pv, 4)} ${accountCurrency} per 1.00 lot.`,
      'Lot size is rounded down to the nearest 0.01 lot.',
      'Commissions, swaps and broker contract differences are not included.'
    ]
  };
}

function calculatePnl({ pair, direction, entry, exit, lots, pipValue }) {
  const move = direction === 'LONG' ? exit - entry : entry - exit;
  const pips = round(move / pipSize(pair), 1);
  return { pips, pnl: round(pips * pipValue * lots) };
}

function calculateRMultiple(pnl, riskAmount) {
  if (!(riskAmount > 0)) return null;
  return round(pnl / riskAmount, 2);
}

module.exports = {
  round, splitPair, pipSize, pipValuePerLot, assertLevels, pipsBetween,
  riskAmountFromBalance, calculateRisk, calculatePnl, calculateRMultiple
};
