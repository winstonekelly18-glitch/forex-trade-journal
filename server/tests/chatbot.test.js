// Assistant (chatbot) keyword rules. Uses the same data sets as the metrics tests.
const { answer } = require('../src/controllers/chatbot');

const day = (n) => new Date(Date.UTC(2026, 0, n));
const closed = (pnl, extra = {}) => ({ status: 'CLOSED', pnl, rMultiple: pnl / 100, closedAt: day(1), pair: 'EUR/USD', session: 'London', ...extra });

// Data set 1: six wins of +150, four losses of -100
const trades = [
  ...Array.from({ length: 6 }, () => closed(150, { rMultiple: 1.5 })),
  ...Array.from({ length: 4 }, () => closed(-100, { rMultiple: -1 }))
];

describe('chatbot answers', () => {
  test('win rate', () => expect(answer('What is my win rate?', trades, 10000)).toMatch(/60%/));
  test('net profit', () => expect(answer('how much profit did I make', trades, 10000)).toMatch(/\$500\.00/));
  test('profit factor is checked before profit', () => expect(answer('profit factor?', trades, 10000)).toMatch(/2\.25/));
  test('expectancy', () => expect(answer('expectancy', trades, 10000)).toMatch(/0\.5R/));
  test('questions are case-insensitive', () => expect(answer('WIN RATE', trades, 10000)).toMatch(/60%/));
});

describe('chatbot edge cases', () => {
  test('no closed trades: friendly message, no crash', () => {
    expect(answer('win rate', [], 10000)).toMatch(/no closed trades/i);
  });
  test('open trades are listed and not counted as results', () => {
    const open = { status: 'OPEN', pair: 'GBP/USD', direction: 'LONG' };
    expect(answer('any open trades?', [open], 10000)).toMatch(/GBP\/USD LONG/);
    expect(answer('win rate', [open], 10000)).toMatch(/no closed trades/i);
  });
  test('all winners: profit factor explains why it is N/A', () => {
    expect(answer('profit factor', [closed(100)], 10000)).toMatch(/No losing trades/);
  });
  test('unknown question falls back to the help text', () => {
    expect(answer('what is the weather', trades, 10000)).toMatch(/You can ask about/);
  });
});

describe('best and worst groups', () => {
  const mixed = [
    closed(200, { pair: 'EUR/USD', session: 'London' }),
    closed(-50, { pair: 'GBP/USD', session: 'Asian' }),
    closed(30, { pair: 'GBP/USD', session: 'Asian' })
  ];
  test('best pair', () => expect(answer('which pair is my best', mixed, 10000)).toMatch(/EUR\/USD/));
  test('worst session', () => expect(answer('my worst session', mixed, 10000)).toMatch(/Asian/));
  test('setup not recorded', () => expect(answer('best setup', mixed, 10000)).toMatch(/No.*setup/i));
});

describe('periods and streaks', () => {
  // Thursday 15 Jan 2026: this week started Monday 12 Jan
  const now = new Date(Date.UTC(2026, 0, 15, 10));
  const t = [closed(100, { closedAt: day(14) }), closed(-100, { closedAt: day(2) })];
  test('this week only counts trades closed this week', () => {
    expect(answer('win rate this week', t, 10000, now)).toMatch(/100%/);
  });
  test('this month includes both trades', () => {
    expect(answer('win rate this month', t, 10000, now)).toMatch(/50%/);
  });
  test('a period with no trades gives a clear message', () => {
    expect(answer('profit today', t, 10000, now)).toMatch(/no closed trades today/i);
  });
  test('longest winning and losing streaks', () => {
    const seq = [100, 100, 100, -50, -50, 100].map((pnl, i) => closed(pnl, { closedAt: day(i + 1) }));
    const r = answer('what is my longest losing streak', seq, 10000);
    expect(r).toMatch(/winning streak is 3/);
    expect(r).toMatch(/losing streak is 2/);
    expect(r).toMatch(/1-trade winning streak right now/);
  });
  test('a break-even trade ends a streak', () => {
    const seq = [100, 100, 0, 100].map((pnl, i) => closed(pnl, { closedAt: day(i + 1) }));
    expect(answer('winning streak', seq, 10000)).toMatch(/winning streak is 2/);
  });
});

describe('emotion', () => {
  const t = [
    closed(120, { emotion: 'Calm' }),
    closed(-80, { emotion: 'Revenge trade' }),
    closed(-40, { emotion: 'Revenge trade' })
  ];
  test('worst emotion', () => expect(answer('which emotion is my worst', t, 10000)).toMatch(/Revenge trade/));
  test('best emotion', () => expect(answer('my best emotion', t, 10000)).toMatch(/Calm/));
});

describe('rule discipline', () => {
  test('compares average P&L when rules were followed and broken', () => {
    const t = [closed(100, { ruleFollowed: true }), closed(-60, { ruleFollowed: false })];
    const r = answer('do I do better when I follow my rules', t, 10000);
    expect(r).toMatch(/\$100\.00/);
    expect(r).toMatch(/-\$60\.00/);
  });
});
