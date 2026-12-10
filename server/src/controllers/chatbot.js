// Rule-based Assistant (no AI service, no cost). It looks for keywords in the question
// and answers from the same metrics the dashboard uses, so the numbers always agree.
const Trade = require('../models/Trade');
const { asyncHandler, AppError } = require('../utils/errors');
const { text } = require('../utils/validate');
const { computeMetrics, groupBy } = require('../services/metrics');

const FIELDS = 'status pnl rMultiple closedAt pair session setupName emotion ruleFollowed direction';
const money = (n) => `${n < 0 ? '-' : ''}$${Math.abs(n).toFixed(2)}`;
const has = (msg, words) => words.some((w) => msg.includes(w));
const average = (list) => list.reduce((s, t) => s + t.pnl, 0) / list.length;

const HELP =
  'You can ask about: win rate, net profit, expectancy, profit factor, average R, ' +
  'max drawdown, winning or losing streaks, your best or worst pair, session, setup or emotion, ' +
  'whether you do better when you follow your rules, and how many trades are open. ' +
  'Add "today", "this week", "this month" or "last 30 days" to limit the period.';

// "this week" etc. -> start date (UTC). Weeks start on Monday.
function periodOf(msg, now) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (has(msg, ['today'])) return { start: d, label: 'today' };
  if (has(msg, ['this week'])) {
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return { start: d, label: 'this week' };
  }
  if (has(msg, ['this month'])) {
    d.setUTCDate(1);
    return { start: d, label: 'this month' };
  }
  if (has(msg, ['last 30 days', 'past 30 days'])) {
    d.setUTCDate(d.getUTCDate() - 30);
    return { start: d, label: 'in the last 30 days' };
  }
  return null;
}

// Longest winning / losing run, in closing order. A break-even trade ends a run.
function streaks(trades) {
  const sorted = [...trades].sort((a, b) => new Date(a.closedAt) - new Date(b.closedAt));
  let bestWin = 0, bestLoss = 0, run = 0, runType = 0;
  for (const t of sorted) {
    const type = t.pnl > 0 ? 1 : t.pnl < 0 ? -1 : 0;
    if (type === 0) { run = 0; runType = 0; continue; }
    run = type === runType ? run + 1 : 1;
    runType = type;
    if (type === 1) bestWin = Math.max(bestWin, run);
    else bestLoss = Math.max(bestLoss, run);
  }
  return { bestWin, bestLoss, current: run, currentType: runType };
}

// "best pair", "worst session"... groupBy already gives trades, net P&L and win rate
function bestOrWorst(closed, key, label, msg) {
  const groups = groupBy(closed, key).filter((g) => g.name !== 'Unspecified');
  if (!groups.length) return `None of these closed trades has a ${label} recorded.`;
  const worst = has(msg, ['worst', 'weakest', 'lowest']);
  const g = [...groups].sort((a, b) => (worst ? a.netPnl - b.netPnl : b.netPnl - a.netPnl))[0];
  const rate = g.winRate === null ? '' : `, win rate ${g.winRate}%`;
  return `Your ${worst ? 'worst' : 'best'} ${label} is ${g.name}: ${g.trades} trade(s), net ${money(g.netPnl)}${rate}.`;
}

// Pure function (no database) so the unit tests can call it directly
function answer(message, allTrades, startingBalance = 0, now = new Date()) {
  const msg = message.toLowerCase();
  const allClosed = allTrades.filter((t) => t.status === 'CLOSED' && Number.isFinite(t.pnl));
  const open = allTrades.filter((t) => t.status === 'OPEN');

  if (/^(hi|hello|hey)\b/.test(msg) || has(msg, ['help', 'what can you', 'what can i ask'])) return HELP;

  if (has(msg, ['open trade', 'open position', 'still open'])) {
    return open.length
      ? `You have ${open.length} open trade(s): ${open.map((t) => `${t.pair} ${t.direction}`).join(', ')}.`
      : 'You have no open trades.';
  }
  if (has(msg, ['how many trade', 'total trade', 'number of trade'])) {
    return `You have logged ${allTrades.length} trade(s): ${allClosed.length} closed and ${open.length} open.`;
  }

  // Everything below is about realised results, so it needs closed trades (BR11)
  if (!allClosed.length) {
    return 'You have no closed trades yet, so there is nothing to analyse. Close a trade and ask again.';
  }

  // Optional period ("this week"): drawdown and streaks always use the whole history
  const period = periodOf(msg, now);
  const closed = period ? allClosed.filter((t) => new Date(t.closedAt) >= period.start) : allClosed;
  const when = period ? ` ${period.label}` : '';
  if (!closed.length) return `You have no closed trades ${period.label}.`;
  const m = computeMetrics(closed, startingBalance);

  if (has(msg, ['win rate', 'winrate', 'how often do i win'])) {
    if (m.winRate === null) return `Your win rate${when} is not available yet: you only have break-even trades.`;
    const be = m.breakeven ? ` (${m.breakeven} break-even trade(s) are not counted)` : '';
    return `Your win rate${when} is ${m.winRate}%: ${m.wins} win(s) and ${m.losses} loss(es)${be}.`;
  }
  if (has(msg, ['profit factor'])) {
    return m.profitFactor === null
      ? `Profit factor${when} is not available yet. ${m.profitFactorNote || 'Not enough trades.'}.`
      : `Your profit factor${when} is ${m.profitFactor} (gross profit ${money(m.grossProfit)} divided by gross loss ${money(m.grossLoss)}).`;
  }
  if (has(msg, ['expectancy'])) {
    return m.expectancyR === null
      ? `Expectancy${when} is not available yet: you need at least one winning or losing trade.`
      : `Your expectancy${when} is ${m.expectancyR}R, about ${money(m.expectancyMoney)} per trade.`;
  }
  if (has(msg, ['drawdown'])) {
    return `Your maximum drawdown is ${computeMetrics(allClosed, startingBalance).maxDrawdown}% of your peak equity (all closed trades).`;
  }
  if (has(msg, ['streak'])) {
    const s = streaks(allClosed);
    const now_ = s.current ? ` You are on a ${s.current}-trade ${s.currentType === 1 ? 'winning' : 'losing'} streak right now.` : '';
    return `Your longest winning streak is ${s.bestWin} trade(s) and your longest losing streak is ${s.bestLoss}.${now_}`;
  }
  if (has(msg, ['average r', 'avg r', 'r-multiple', 'r multiple'])) {
    return m.averageR === null ? `Average R${when} is not available yet.` : `Your average R${when} is ${m.averageR}.`;
  }
  if (has(msg, ['profit', 'pnl', 'p&l', 'how much have i made', 'how much did i make', 'balance', 'how did i do'])) {
    return `Your net P&L${when} over ${m.totalClosed} closed trade(s) is ${money(m.netPnl)} (gross profit ${money(m.grossProfit)}, gross loss ${money(m.grossLoss)}).`;
  }
  if (has(msg, ['pair'])) return bestOrWorst(closed, 'pair', 'pair', msg);
  if (has(msg, ['session'])) return bestOrWorst(closed, 'session', 'session', msg);
  if (has(msg, ['setup', 'strategy'])) return bestOrWorst(closed, 'setupName', 'setup', msg);
  if (has(msg, ['emotion', 'feeling', 'mood'])) return bestOrWorst(closed, 'emotion', 'emotion', msg);

  if (has(msg, ['rule', 'discipline'])) {
    const kept = closed.filter((t) => t.ruleFollowed !== false);
    const broke = closed.filter((t) => t.ruleFollowed === false);
    if (!broke.length) return `You followed your rules on all ${kept.length} closed trade(s).`;
    if (!kept.length) return `You broke your rules on all ${broke.length} closed trade(s).`;
    return (
      `When you followed your rules (${kept.length} trades) you averaged ${money(average(kept))} per trade. ` +
      `When you did not (${broke.length} trades) you averaged ${money(average(broke))}.`
    );
  }

  return `Sorry, I can't answer that yet. ${HELP}`;
}

// POST /chatbot
exports.ask = asyncHandler(async (req, res) => {
  const message = text(req.body.message, 'message', 300);
  if (!message) throw new AppError('Type a question first.', 400, 'message');
  // BR1: only this user's trades, id taken from the verified token
  const trades = await Trade.find({ userId: req.user._id }).select(FIELDS).lean();
  res.json({ success: true, data: { reply: answer(message, trades, req.user.initialBalance) } });
});

exports.answer = answer;
