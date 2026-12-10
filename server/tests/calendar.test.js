const { monthRange, dailyPnl } = require('../src/services/calendar');

describe('P&L calendar', () => {
  test('groups P&L by day and counts winning and losing days', () => {
    const r = dailyPnl([
      { pnl: 100, closedAt: '2026-11-03T08:00:00Z' },
      { pnl: -40, closedAt: '2026-11-03T15:00:00Z' },
      { pnl: -25, closedAt: '2026-11-05T10:00:00Z' }
    ]);
    expect(r.days).toEqual([
      { date: '2026-11-03', pnl: 60, trades: 2 },
      { date: '2026-11-05', pnl: -25, trades: 1 }
    ]);
    expect(r).toMatchObject({ netPnl: 35, tradeCount: 3, winningDays: 1, losingDays: 1 });
  });

  test('uses the browser time zone: 22:30 UTC is already the next day in Nairobi (UTC+3)', () => {
    const r = dailyPnl([{ pnl: 10, closedAt: '2026-11-03T22:30:00Z' }], -180);
    expect(r.days[0].date).toBe('2026-11-04');
  });

  test('month range follows the same offset', () => {
    const { start, end } = monthRange(2026, 11, -180);
    expect(start.toISOString()).toBe('2026-10-31T21:00:00.000Z');
    expect(end.toISOString()).toBe('2026-11-30T21:00:00.000Z');
  });

  test('empty month', () => {
    expect(dailyPnl([])).toEqual({ days: [], netPnl: 0, tradeCount: 0, winningDays: 0, losingDays: 0 });
  });
});
