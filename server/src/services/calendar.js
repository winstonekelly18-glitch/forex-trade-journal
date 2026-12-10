// P&L calendar maths. Pure functions, no database.
// offsetMin is what the browser reports from getTimezoneOffset(): minutes UTC is ahead of
// local time (Nairobi, UTC+3, gives -180). It lets "which day" follow the user's own clock.
const { round } = require('../utils/calc');

function monthRange(year, month, offsetMin = 0) {
  const start = new Date(Date.UTC(year, month - 1, 1) + offsetMin * 60000);
  const end = new Date(Date.UTC(year, month, 1) + offsetMin * 60000);
  return { start, end };
}

function dailyPnl(trades, offsetMin = 0) {
  const byDay = {};
  trades.forEach((t) => {
    const local = new Date(new Date(t.closedAt).getTime() - offsetMin * 60000);
    const key = local.toISOString().slice(0, 10);
    byDay[key] = byDay[key] || { date: key, pnl: 0, trades: 0 };
    byDay[key].pnl += t.pnl;
    byDay[key].trades += 1;
  });
  const days = Object.values(byDay)
    .map((d) => ({ ...d, pnl: round(d.pnl) }))
    .sort((a, b) => a.date.localeCompare(b.date));
  return {
    days,
    netPnl: round(days.reduce((s, d) => s + d.pnl, 0)),
    tradeCount: days.reduce((s, d) => s + d.trades, 0),
    winningDays: days.filter((d) => d.pnl > 0).length,
    losingDays: days.filter((d) => d.pnl < 0).length
  };
}

module.exports = { monthRange, dailyPnl };
