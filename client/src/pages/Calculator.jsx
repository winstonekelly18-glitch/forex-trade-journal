import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { Button, ErrorBanner, Input, Panel, WarnBox, money } from '../components/ui.jsx';
import { crossQuote } from '../pairs.js';
import PairBadge from '../components/PairBadge.jsx';
import ArtBanner from '../components/ArtBanner.jsx';
import { sound } from '../utils/sound.js';

const QUICK_PAIRS = ['EUR/USD', 'GBP/USD', 'USD/JPY', 'AUD/USD', 'USD/CAD', 'USD/CHF', 'XAU/USD'];

export default function Calculator() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [f, setF] = useState({
    balance: user?.initialBalance ?? '', riskPercent: '1', pair: 'EUR/USD',
    entry: '', stopLoss: '', takeProfit: '', pipValue: '', quoteToUsd: ''
  });
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const err = (k) => (error?.field === k ? error.message : null);
  const quote = crossQuote(f.pair);

  const calculate = async (e) => {
    e.preventDefault();
    sound.click();
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const data = await api.post('/calculator/risk', f);
      setResult(data);
      sound.success();
    } catch (er) {
      sound.alert();
      setError(er);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <ArtBanner
        image="/images/blue-bull-bear.jpg"
        badge="Risk Precision"
        title="Position Sizing & Pip Risk Calculator"
        subtitle="Calculate exact lot sizes from your account balance and stop-loss distance before clicking buy or sell."
      />
      <div className="grid gap-6 md:grid-cols-2">
      <Panel title="🧮 Institutional Risk &amp; Lot Size Calculator">
        <form onSubmit={calculate} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-ink/70 uppercase tracking-wider">
              Select Currency Pair
            </label>
            <div className="flex flex-wrap gap-2">
              {QUICK_PAIRS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    sound.click();
                    setF({ ...f, pair: p });
                  }}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-all flex items-center gap-1 border ${
                    f.pair === p
                      ? 'border-accent bg-accent/20 text-accent font-semibold shadow-xs'
                      : 'border-rule/60 bg-surface/60 text-ink/75 hover:bg-ink/5'
                  }`}
                >
                  <PairBadge pair={p} showFlags={true} />
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input label="Account Balance ($)" type="number" step="any" value={f.balance} onChange={set('balance')} error={err('balance')} required />
            <Input label="Risk per Trade (%)" type="number" step="any" value={f.riskPercent} onChange={set('riskPercent')} error={err('riskPercent')} required />
          </div>

          <Input label="Currency Pair" value={f.pair} onChange={set('pair')} error={err('pair')} required />

          <div className="grid grid-cols-3 gap-3">
            <Input label="Entry Price" type="number" step="any" value={f.entry} onChange={set('entry')} error={err('entry')} required />
            <Input label="Stop Loss" type="number" step="any" value={f.stopLoss} onChange={set('stopLoss')} error={err('stopLoss')} required />
            <Input label="Take Profit" type="number" step="any" value={f.takeProfit} onChange={set('takeProfit')} error={err('takeProfit')} required />
          </div>

          {quote && (
            <Input
              label={`USD value of 1 ${quote}`}
              type="number"
              step="any"
              value={f.quoteToUsd}
              onChange={set('quoteToUsd')}
              error={err('quoteToUsd')}
              hint={`This pair has no USD in it. Type today's ${quote}/USD rate (e.g. 1.27) and the pip value is calculated automatically.`}
            />
          )}

          <Input
            label="Pip Value per Lot (optional)"
            type="number"
            step="any"
            value={f.pipValue}
            onChange={set('pipValue')}
            error={err('pipValue')}
            hint="Only if you wish to override the automatic market standard."
          />

          {error && !error.field && <ErrorBanner message={error.message} />}

          <Button type="submit" variant="primary" disabled={busy} className="w-full py-2.5">
            {busy ? 'Calculating...' : 'Calculate Position Size'}
          </Button>
        </form>
      </Panel>

      <Panel title="📊 Position Sizing Result">
        {!result ? (
          <div className="py-16 text-center text-ink/60">
            <span className="text-4xl mb-3 block">📐</span>
            <p className="font-semibold text-base">Awaiting Parameters</p>
            <p className="text-xs text-ink/60 mt-1 max-w-xs mx-auto">
              Enter your account balance and price levels, then click Calculate to get your exact position lot size.
            </p>
          </div>
        ) : (
          <div className="space-y-4 animate-fadeIn">
            <div className="rounded-2xl border border-rule/80 bg-paper/50 p-6 text-center">
              <span className="text-xs font-semibold text-ink/60 uppercase tracking-wider">Suggested Position Size</span>
              <p className="font-display text-4xl sm:text-5xl font-extrabold text-accent mt-1">
                {result.suggestedLots.toFixed(2)} <span className="text-xl font-sans font-medium text-ink/75">lots</span>
              </p>
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-accent/15 px-3 py-1 text-xs font-semibold text-accent">
                Direction: {result.direction}
              </div>
            </div>

            {/* Visual Reward:Risk meter */}
            <div className="rounded-xl border border-rule/60 bg-surface/80 p-4">
              <div className="flex items-center justify-between text-xs font-semibold mb-2">
                <span className="text-loss">Risk: {result.stopPips} pips ({money(result.actualRisk)})</span>
                <span className="text-profit">Reward: {result.rewardPips} pips</span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-loss/25 overflow-hidden flex">
                <div
                  className="h-full bg-loss transition-all"
                  style={{ width: `${Math.min(50, 100 / (1 + result.rewardRiskRatio))}%` }}
                />
                <div
                  className="h-full bg-profit transition-all"
                  style={{ width: `${Math.max(50, (result.rewardRiskRatio / (1 + result.rewardRiskRatio)) * 100)}%` }}
                />
              </div>
              <p className="text-right text-xs font-bold text-profit mt-1.5">
                Reward : Risk = 1 : {result.rewardRiskRatio}
              </p>
            </div>

            <dl className="grid grid-cols-2 gap-y-2 text-sm border-t border-rule/60 pt-3">
              <dt className="text-ink/70">Calculated Risk Capital</dt>
              <dd className="text-right font-medium">{money(result.riskAmount)}</dd>
              <dt className="text-ink/70">Risk at Suggested Lots</dt>
              <dd className="text-right font-medium">{money(result.actualRisk)}</dd>
              <dt className="text-ink/70">Pip Value per Lot</dt>
              <dd className="text-right font-medium">${result.pipValuePerLot}</dd>
            </dl>

            {result.warning && <WarnBox>{result.warning}</WarnBox>}

            <ul className="list-disc pl-5 text-xs text-ink/60 space-y-1">
              {result.assumptions.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>

            <Button
              type="button"
              variant="accent"
              className="w-full gap-2 py-2.5 shadow-md"
              onClick={() =>
                navigate('/trades/new', {
                  state: {
                    pair: f.pair,
                    direction: result.direction,
                    lotSize: String(result.suggestedLots),
                    entryPrice: f.entry,
                    stopLoss: f.stopLoss,
                    takeProfit: f.takeProfit,
                    pipValuePerLot: f.pipValue,
                    quoteToUsd: f.quoteToUsd
                  }
                })
              }
            >
              <span>⚡</span> Use These Levels in New Trade
            </Button>
          </div>
        )}
      </Panel>
      </div>
    </div>
  );
}
