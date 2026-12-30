const { computeMetrics, groupBy } = require('../src/services/metrics');
const { csvCell } = require('../src/controllers/trades');

const day = (n) => new Date(Date.UTC(2026, 0, n));

describe('metrics data set 1: six wins of +150, four losses of -100', () => {
  const trades = [
    ...Array.from({ length: 6 }, (_, i) => ({ pnl: 150, rMultiple: 1.5, closedAt: day(i + 1) })),
    ...Array.from({ length: 4 }, (_, i) => ({ pnl: -100, rMultiple: -1, closedAt: day(i + 10) }))
  ];
  const m = computeMetrics(trades, 10000);
  test('win rate 60%', () => expect(m.winRate).toBe(60));
  test('expectancy +50 per trade, +0.5R', () => {
    expect(m.expectancyMoney).toBe(50);
    expect(m.expectancyR).toBe(0.5);
  });
  test('profit factor 2.25', () => expect(m.profitFactor).toBe(2.25));
  test('net P&L +500', () => expect(m.netPnl).toBe(500));
  test('average R +0.5', () => expect(m.averageR).toBe(0.5));
  test('tracks best/worst trade and streaks', () => {
    expect(m.bestTrade).toBe(150);
    expect(m.worstTrade).toBe(-100);
    expect(m.longestWinStreak).toBe(6);
    expect(m.longestLossStreak).toBe(4);
    expect(m.currentStreak).toEqual({ count: 4, type: 'LOSS' });
  });
});

describe('drawdown data set 2', () => {
  test('equity 10000, 12000, 10800, 11500, 9600, 11000 -> 20%', () => {
    const pnls = [2000, -1200, 700, -1900, 1400];
    const trades = pnls.map((pnl, i) => ({ pnl, rMultiple: pnl / 100, closedAt: day(i + 1) }));
    expect(computeMetrics(trades, 10000).maxDrawdown).toBe(20);
  });
});

describe('drawdown series for the chart', () => {
  test('data set 2: percent below the highest equity after each trade', () => {
    const pnls = [2000, -1200, 700, -1900, 1400];
    const trades = pnls.map((pnl, i) => ({ pnl, rMultiple: pnl / 100, closedAt: day(i + 1) }));
    const { equityCurve } = computeMetrics(trades, 10000);
    expect(equityCurve.map((p) => p.drawdown)).toEqual([0, 0, 10, 4.17, 20, 8.33]);
  });
});

describe('edge cases', () => {
  test('no closed trades: no crash, N/A values', () => {
    const m = computeMetrics([], 10000);
    expect(m.winRate).toBeNull();
    expect(m.expectancyR).toBeNull();
    expect(m.profitFactor).toBeNull();
    expect(m.maxDrawdown).toBeNull();
    expect(m.netPnl).toBe(0);
  });
  test('all winners: profit factor is N/A with a note, not an error', () => {
    const m = computeMetrics([{ pnl: 100, rMultiple: 1, closedAt: day(1) }], 10000);
    expect(m.profitFactor).toBeNull();
    expect(m.profitFactorNote).toBe('No losing trades');
  });
  test('break-even trades are left out of the win rate', () => {
    const m = computeMetrics(
      [
        { pnl: 100, rMultiple: 1, closedAt: day(1) },
        { pnl: 0, rMultiple: 0, closedAt: day(2) },
        { pnl: -100, rMultiple: -1, closedAt: day(3) }
      ],
      10000
    );
    expect(m.winRate).toBe(50);
    expect(m.breakeven).toBe(1);
  });
  test('groupBy totals', () => {
    const g = groupBy(
      [
        { pair: 'EUR/USD', pnl: 100, rMultiple: 1 },
        { pair: 'EUR/USD', pnl: -50, rMultiple: -0.5 },
        { pair: 'GBP/USD', pnl: 30, rMultiple: 0.3 }
      ],
      'pair'
    );
    expect(g.find((x) => x.name === 'EUR/USD')).toMatchObject({ trades: 2, netPnl: 50, winRate: 50 });
  });
});

describe('CSV escaping', () => {
  test('commas, quotes and line breaks are quoted', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('line1\nline2')).toBe('"line1\nline2"');
  });
  test('formula-like text is neutralised, negative numbers are not', () => {
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvCell(-100)).toBe('-100');
  });
});
