const { rowsToTrades } = require('../src/controllers/importer');

const MT5_HEADER = 'Time\tPosition\tSymbol\tType\tVolume\tPrice\tS / L\tT / P\tTime\tPrice\tCommission\tSwap\tProfit';

describe('CSV import', () => {
  test('MT5 style (tab separated, two Time and two Price columns)', () => {
    const row = '2026.01.15 09:30:00\t123\tEURUSD\tbuy\t0.20\t1.1000\t1.0950\t1.1100\t2026.01.15 14:10:00\t1.1100\t-1.40\t0\t200.00';
    const { trades, errors } = rowsToTrades(`${MT5_HEADER}\n${row}`);
    expect(errors).toEqual([]);
    const t = trades[0];
    expect(t).toMatchObject({ pair: 'EUR/USD', direction: 'LONG', lotSize: 0.2, entryPrice: 1.1, exitPrice: 1.11, stopLoss: 1.095, takeProfit: 1.11 });
    expect(t.grossPnl).toBe(200);
    expect(t.commission).toBe(-1.4);
    expect(t.pnl).toBe(198.6); // MT "Profit" is before commission, so costs are added
    expect(t.riskAmount).toBe(100);
    expect(t.rMultiple).toBe(1.99);
    expect(t.session).toBe('London');
    expect(t.status).toBe('CLOSED');
  });

  test('semicolons with decimal commas, broker suffix on the symbol, SHORT', () => {
    const csv = 'Symbol;Type;Volume;Open Price;Close Price;S/L;T/P;Open Time;Close Time;Profit\n' +
      'USDJPY.m;sell;0,30;150,50;150,00;151,00;149,00;2026-01-16 08:00;2026-01-16 12:00;100,00';
    const { trades, errors } = rowsToTrades(csv);
    expect(errors).toEqual([]);
    expect(trades[0]).toMatchObject({ pair: 'USD/JPY', direction: 'SHORT', lotSize: 0.3, entryPrice: 150.5, exitPrice: 150, pnl: 100 });
    expect(trades[0].pipValuePerLot).toBeCloseTo(1000 / 150.5, 3);
  });

  test("this app's own export: pnl is already net, so costs are not added twice", () => {
    const csv = 'pair,direction,lotSize,entryPrice,stopLoss,takeProfit,exitPrice,status,grossPnl,commission,swap,pnl,openedAt,closedAt\n' +
      'EUR/USD,LONG,0.2,1.1,1.095,1.11,1.11,CLOSED,200,-7,-1,192,2026-01-10T09:00:00.000Z,2026-01-10T15:00:00.000Z';
    const { trades } = rowsToTrades(csv);
    expect(trades[0].pnl).toBe(192);
    expect(trades[0].grossPnl).toBe(200);
  });

  test('a cross pair gets its pip value from the broker profit', () => {
    const csv = 'Symbol,Type,Volume,Open Price,Close Price,Open Time,Close Time,Profit\n' +
      'EURGBP,buy,0.10,0.8600,0.8650,2026-01-12 10:00,2026-01-12 15:00,62.50';
    const { trades, errors } = rowsToTrades(csv);
    expect(errors).toEqual([]);
    expect(trades[0].pipValuePerLot).toBe(12.5);
  });

  test('rows that cannot be imported get a reason and the row number', () => {
    const csv = 'Symbol,Type,Volume,Open Price,Close Price,Open Time,Close Time,Profit\n' +
      'XAUUSD,buy,0.10,1900,1910,2026-01-12 10:00,2026-01-12 15:00,100\n' +
      ',balance,,,,2026-01-12 10:00,,1000\n' +
      'EURGBP,buy,0.10,0.86,,2026-01-12 10:00,,\n' +
      'EURUSD,hold,0.10,1.1,1.11,2026-01-12 10:00,2026-01-12 15:00,10';
    const { trades, errors } = rowsToTrades(csv);
    expect(trades).toEqual([]);
    expect(errors.map((e) => e.row)).toEqual([2, 3, 4, 5]);
    expect(errors[0].reason).toMatch(/not a supported/);
    expect(errors[3].reason).toMatch(/not a buy or sell/);
  });

  test('OPEN rows are skipped', () => {
    const csv = 'pair,direction,lotSize,entryPrice,status,openedAt\nEUR/USD,LONG,0.1,1.1,OPEN,2026-01-10T09:00:00Z';
    expect(rowsToTrades(csv).errors[0].reason).toMatch(/Open trades/);
  });

  test('missing columns are named', () => {
    try {
      rowsToTrades('foo,bar\n1,2');
      throw new Error('should have thrown');
    } catch (e) {
      expect(e.field).toBe('csv');
      expect(e.message).toMatch(/pair, direction, lots, entry/);
    }
  });

  test('a file with only a header is rejected', () => {
    expect(() => rowsToTrades('pair,direction,lots,entry')).toThrow(/no data rows/);
  });
});
