// Hand-worked cases A-C and closing cases from the Test Plan (section C5)
const calc = require('../src/utils/calc');

describe('risk calculator', () => {
  test('Case A: EUR/USD long', () => {
    const r = calc.calculateRisk({ balance: 10000, riskPercent: 1, pair: 'EUR/USD', entry: 1.1, stopLoss: 1.095, takeProfit: 1.11 });
    expect(r.riskAmount).toBe(100);
    expect(r.stopPips).toBe(50);
    expect(r.suggestedLots).toBe(0.2);
    expect(r.rewardRiskRatio).toBe(2);
    expect(r.direction).toBe('LONG');
  });

  test('Case B: USD/JPY long uses pip size 0.01', () => {
    const r = calc.calculateRisk({ balance: 10000, riskPercent: 1, pair: 'USD/JPY', entry: 150, stopLoss: 149.5, takeProfit: 151 });
    expect(r.pipSize).toBe(0.01);
    expect(r.stopPips).toBe(50);
    expect(r.pipValuePerLot).toBeCloseTo(6.6667, 3);
    expect(r.suggestedLots).toBe(0.3);
    expect(r.rewardRiskRatio).toBe(2);
  });

  test('Case C: EUR/USD short', () => {
    const r = calc.calculateRisk({ balance: 5000, riskPercent: 2, pair: 'EUR/USD', entry: 1.08, stopLoss: 1.085, takeProfit: 1.07 });
    expect(r.riskAmount).toBe(100);
    expect(r.suggestedLots).toBe(0.2);
    expect(r.rewardRiskRatio).toBe(2);
    expect(r.direction).toBe('SHORT');
  });

  test('risk of 0 and 150 are rejected', () => {
    const base = { balance: 10000, pair: 'EUR/USD', entry: 1.1, stopLoss: 1.095, takeProfit: 1.11 };
    expect(() => calc.calculateRisk({ ...base, riskPercent: 0 })).toThrow();
    expect(() => calc.calculateRisk({ ...base, riskPercent: 150 })).toThrow();
  });

  test('risk of 5 is accepted with a warning', () => {
    const r = calc.calculateRisk({ balance: 10000, riskPercent: 5, pair: 'EUR/USD', entry: 1.1, stopLoss: 1.095, takeProfit: 1.11 });
    expect(r.warning).toBeTruthy();
  });

  test('XAU/USD uses 0.01 pip size and 100 oz standard lot ($1/pip)', () => {
    const r = calc.calculateRisk({ balance: 10000, riskPercent: 1, pair: 'XAU/USD', entry: 2650, stopLoss: 2640, takeProfit: 2670 });
    expect(r.pipSize).toBe(0.01);
    expect(r.pipValuePerLot).toBe(1);
    expect(r.stopPips).toBe(1000);
    expect(r.suggestedLots).toBe(0.1);
    expect(r.rewardRiskRatio).toBe(2);
  });

  test('cross pair needs a user-supplied pip value', () => {
    const args = { balance: 10000, riskPercent: 1, pair: 'EUR/GBP', entry: 0.86, stopLoss: 0.855, takeProfit: 0.87 };
    expect(() => calc.calculateRisk(args)).toThrow(/pip value/i);
    expect(calc.calculateRisk({ ...args, pipValue: 12.5 }).suggestedLots).toBeGreaterThan(0);
  });
});

describe('level validation (BR2)', () => {
  test('LONG with stop loss above entry fails on the stopLoss field', () => {
    try {
      calc.assertLevels('LONG', 1.1, 1.105, 1.12);
      throw new Error('should have thrown');
    } catch (e) {
      expect(e.field).toBe('stopLoss');
    }
  });
  test('valid SHORT passes', () => {
    expect(() => calc.assertLevels('SHORT', 1.08, 1.085, 1.07)).not.toThrow();
  });
});

describe('P&L and R-multiple', () => {
  const base = { pair: 'EUR/USD', direction: 'LONG', entry: 1.1, lots: 0.2, pipValue: 10 };
  test.each([
    [1.11, 100, 200, 2.0],
    [1.095, -50, -100, -1.0],
    [1.102, 20, 40, 0.4]
  ])('exit %p -> %p pips, P&L %p, %pR', (exit, pips, pnl, r) => {
    const res = calc.calculatePnl({ ...base, exit });
    expect(res.pips).toBe(pips);
    expect(res.pnl).toBe(pnl);
    expect(calc.calculateRMultiple(res.pnl, 100)).toBe(r);
  });
  test('manual P&L +185 gives 1.85R', () => {
    expect(calc.calculateRMultiple(185, 100)).toBe(1.85);
  });
  test('R-multiple is null when risk is missing', () => {
    expect(calc.calculateRMultiple(50, 0)).toBeNull();
  });
});

describe('cross pairs: USD value of the quote currency', () => {
  test('EUR/GBP with 1 GBP = 1.25 USD gives a pip value of 12.5', () => {
    expect(calc.pipValuePerLot('EUR/GBP', 0.86, 'USD', 1.25)).toBeCloseTo(12.5, 6);
  });
  test('EUR/JPY keeps pip size 0.01', () => {
    expect(calc.pipValuePerLot('EUR/JPY', 160, 'USD', 0.0067)).toBeCloseTo(6.7, 6);
  });
  test('USD pairs ignore the rate', () => {
    expect(calc.pipValuePerLot('EUR/USD', 1.1, 'USD', 2)).toBe(10);
  });
  test('without the rate a cross still returns null', () => {
    expect(calc.pipValuePerLot('EUR/GBP', 0.86, 'USD')).toBeNull();
  });
  test('risk calculator works for a cross when the rate is given', () => {
    const r = calc.calculateRisk({ balance: 10000, riskPercent: 1, pair: 'EUR/GBP', entry: 0.86, stopLoss: 0.855, takeProfit: 0.87, quoteToUsd: 1.25 });
    expect(r.pipValuePerLot).toBe(12.5);
    expect(r.suggestedLots).toBe(0.16);
  });
  test('the error names the quote currency and the missing field', () => {
    try {
      calc.calculateRisk({ balance: 10000, riskPercent: 1, pair: 'EUR/GBP', entry: 0.86, stopLoss: 0.855, takeProfit: 0.87 });
      throw new Error('should have thrown');
    } catch (e) {
      expect(e.field).toBe('quoteToUsd');
      expect(e.message).toMatch(/1 GBP/);
    }
  });
});
