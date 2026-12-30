// Dashboard maths (BR4-BR7). Pure functions: no database needed to test them.
const { round } = require('../utils/calc');

const sum = (arr) => arr.reduce((s, x) => s + x, 0);

function computeMetrics(trades, startingBalance = 0) {
  const closed = [...trades].sort((a, b) => new Date(a.closedAt) - new Date(b.closedAt));
  const wins = closed.filter((t) => t.pnl > 0);
  const losses = closed.filter((t) => t.pnl < 0);
  const breakeven = closed.filter((t) => t.pnl === 0);
  const decided = wins.length + losses.length; // BR4: break-even excluded

  const grossProfit = sum(wins.map((t) => t.pnl));
  const grossLoss = Math.abs(sum(losses.map((t) => t.pnl)));
  const rValues = closed.map((t) => t.rMultiple).filter((r) => Number.isFinite(r));
  const avgWinR = wins.length ? sum(wins.map((t) => t.rMultiple || 0)) / wins.length : 0;
  const avgLossR = losses.length ? sum(losses.map((t) => t.rMultiple || 0)) / losses.length : 0;
  const avgWin = wins.length ? grossProfit / wins.length : 0;
  const avgLoss = losses.length ? grossLoss / losses.length : 0;

  let winRate = null, expectancyR = null, expectancyMoney = null;
  if (decided > 0) {
    const pWin = wins.length / decided;
    const pLoss = losses.length / decided;
    winRate = round(pWin * 100, 2);
    expectancyR = round(pWin * avgWinR - pLoss * Math.abs(avgLossR), 2); // BR5
    expectancyMoney = round(pWin * avgWin - pLoss * avgLoss, 2);
  }

  // BR6: never divide by zero
  let profitFactor = null, profitFactorNote = null;
  if (grossLoss === 0) {
    if (grossProfit > 0) profitFactorNote = 'No losing trades';
  } else {
    profitFactor = round(grossProfit / grossLoss, 2);
  }

  // BR7: equity curve + maximum drawdown in chronological order
  let equity = startingBalance;
  let peak = startingBalance;
  let maxDrawdown = 0;
  // drawdown = how far (in %) equity is below its highest point so far
  const equityCurve = [{ trade: 0, label: 'Start', equity: round(equity), drawdown: 0 }];
  closed.forEach((t, i) => {
    equity += t.pnl;
    peak = Math.max(peak, equity);
    const dd = peak > 0 ? (peak - equity) / peak : 0;
    maxDrawdown = Math.max(maxDrawdown, dd);
    equityCurve.push({
      trade: i + 1,
      label: new Date(t.closedAt).toISOString().slice(0, 10),
      equity: round(equity),
      drawdown: round(dd * 100)
    });
  });

  // Chronological win/loss streaks (break-even resets the run)
  let longestWinStreak = 0, longestLossStreak = 0, run = 0, runType = null;
  closed.forEach((t) => {
    const type = t.pnl > 0 ? 'WIN' : t.pnl < 0 ? 'LOSS' : null;
    if (!type) { run = 0; runType = null; return; }
    run = type === runType ? run + 1 : 1;
    runType = type;
    if (type === 'WIN') longestWinStreak = Math.max(longestWinStreak, run);
    else longestLossStreak = Math.max(longestLossStreak, run);
  });
  const pnls = closed.map((t) => t.pnl);
  const bestTrade = pnls.length ? round(Math.max(...pnls)) : null;
  const worstTrade = pnls.length ? round(Math.min(...pnls)) : null;

  return {
    totalClosed: closed.length,
    wins: wins.length,
    losses: losses.length,
    breakeven: breakeven.length,
    winRate,
    expectancyR,
    expectancyMoney,
    profitFactor,
    profitFactorNote,
    averageR: rValues.length ? round(sum(rValues) / rValues.length, 2) : null,
    netPnl: round(sum(pnls)),
    grossProfit: round(grossProfit),
    grossLoss: round(grossLoss),
    maxDrawdown: closed.length ? round(maxDrawdown * 100, 2) : null,
    bestTrade,
    worstTrade,
    currentStreak: run ? { count: run, type: runType } : null,
    longestWinStreak,
    longestLossStreak,
    equityCurve
  };
}

// Group closed trades by pair / setupName / session
function groupBy(trades, key) {
  const groups = {};
  trades.forEach((t) => {
    const name = t[key] || 'Unspecified';
    (groups[name] = groups[name] || []).push(t);
  });
  return Object.entries(groups)
    .map(([name, list]) => {
      const wins = list.filter((t) => t.pnl > 0).length;
      const losses = list.filter((t) => t.pnl < 0).length;
      const rs = list.map((t) => t.rMultiple).filter((r) => Number.isFinite(r));
      return {
        name,
        trades: list.length,
        wins,
        losses,
        winRate: wins + losses ? round((wins / (wins + losses)) * 100, 2) : null,
        netPnl: round(sum(list.map((t) => t.pnl))),
        averageR: rs.length ? round(sum(rs) / rs.length, 2) : null
      };
    })
    .sort((a, b) => b.netPnl - a.netPnl);
}

module.exports = { computeMetrics, groupBy };
