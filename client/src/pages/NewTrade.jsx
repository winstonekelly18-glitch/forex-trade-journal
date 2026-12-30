import { lazy, Suspense, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { Button, ErrorBanner, Field, Input, Panel, Select, WarnBox, inputCls } from '../components/ui.jsx';
import { crossQuote } from '../pairs.js';
import PairBadge from '../components/PairBadge.jsx';
import ArtBanner from '../components/ArtBanner.jsx';
import { sound } from '../utils/sound.js';

const PatternGuide = lazy(() => import('../components/PatternGuide.jsx'));

const SESSIONS = ['London', 'New York', 'Asian'];
const EMOTIONS = ['Disciplined', 'Calm', 'Anxious', 'FOMO', 'Revenge trade', 'Overconfident'];
const POPULAR_PAIRS = ['EUR/USD', 'GBP/USD', 'USD/JPY', 'AUD/USD', 'USD/CAD', 'USD/CHF', 'XAU/USD'];
const COMMON_SETUPS = ['Order Block', 'Fair Value Gap (FVG)', 'Breakout & Retest', 'Liquidity Sweep', 'Pin Bar / Hammer'];

export default function NewTrade() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const [f, setF] = useState({
    pair: state?.pair || 'EUR/USD',
    direction: state?.direction || 'LONG',
    lotSize: state?.lotSize || '',
    entryPrice: state?.entryPrice || '',
    stopLoss: state?.stopLoss || '',
    takeProfit: state?.takeProfit || '',
    session: state?.session || 'London',
    setupName: state?.setupName || '',
    emotion: 'Disciplined',
    ruleFollowed: true,
    notes: '',
    pipValuePerLot: state?.pipValuePerLot || '',
    quoteToUsd: state?.quoteToUsd || ''
  });
  const [file, setFile] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [warnings, setWarnings] = useState(null);
  const [showPatternGuide, setShowPatternGuide] = useState(false);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const err = (k) => (error?.field === k ? error.message : null);
  const quote = crossQuote(f.pair);

  // Real-time pip & R:R preview
  const entry = parseFloat(f.entryPrice);
  const sl = parseFloat(f.stopLoss);
  const tp = parseFloat(f.takeProfit);
  const isJpy = f.pair.toUpperCase().includes('JPY');
  const isXau = f.pair.toUpperCase().includes('XAU');
  const pipScale = isJpy || isXau ? 100 : 10000;

  let liveStopPips = null;
  let liveRewardPips = null;
  let liveRR = null;

  if (entry > 0 && sl > 0) {
    liveStopPips = Math.abs(entry - sl) * pipScale;
    if (tp > 0) {
      liveRewardPips = Math.abs(tp - entry) * pipScale;
      if (liveStopPips > 0) {
        liveRR = (liveRewardPips / liveStopPips).toFixed(2);
      }
    }
  }

  const save = async (acceptWarnings) => {
    setBusy(true);
    setError(null);
    setWarnings(null);
    try {
      const trade = await api.post('/trades', { ...f, acceptWarnings });
      if (file) {
        try {
          const form = new FormData();
          form.append('screenshot', file);
          await api.upload(`/trades/${trade._id}/screenshot`, form);
        } catch { }
      }
      sound.success();
      navigate(`/trades/${trade._id}`);
    } catch (er) {
      sound.alert();
      if (er.status === 409 && er.warnings) setWarnings(er.warnings);
      else setError(er);
    } finally {
      setBusy(false);
    }
  };

  const submit = (e) => {
    e.preventDefault();
    save(false);
  };

  return (
    <div className="space-y-6">
      <ArtBanner
        image="/images/fire-ice-bull-bear.jpg"
        badge="Position Execution"
        title="Bulls vs Bears — Plan Your Entry"
        subtitle="Define your stop loss, take profit, and setup discipline before entering the market."
      />
      <Panel
        title="⚡ Log a New Forex Trade"
        headerAction={
          <button
            type="button"
            onClick={() => {
              sound.click();
              setShowPatternGuide(true);
            }}
            className="flex items-center gap-1.5 rounded-lg border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs font-semibold text-accent hover:bg-accent/20 transition-all"
          >
            <span>📈</span>
            <span>View Pattern Cheat Sheet</span>
          </button>
        }
      >
        <form onSubmit={submit} className="space-y-5">
          {/* Quick Pair Selector Chips */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-ink/70 uppercase tracking-wider">
              Popular Major Currency Pairs
            </label>
            <div className="flex flex-wrap gap-2">
              {POPULAR_PAIRS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    sound.click();
                    setF({ ...f, pair: p });
                  }}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-all flex items-center gap-1 border ${f.pair === p
                    ? 'border-accent bg-accent/20 text-accent font-semibold shadow-xs'
                    : 'border-rule/60 bg-surface/60 text-ink/75 hover:bg-ink/5 hover:border-rule'
                    }`}
                >
                  <PairBadge pair={p} showFlags={true} />
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="Currency Pair" value={f.pair} onChange={set('pair')} error={err('pair')} required />
            <Select label="Direction" value={f.direction} onChange={set('direction')} options={['LONG', 'SHORT']} />
            <Input label="Lot Size" type="number" step="0.01" value={f.lotSize} onChange={set('lotSize')} error={err('lotSize')} required />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="Entry Price" type="number" step="any" value={f.entryPrice} onChange={set('entryPrice')} error={err('entryPrice')} required />
            <Input label="Stop Loss" type="number" step="any" value={f.stopLoss} onChange={set('stopLoss')} error={err('stopLoss')} required />
            <Input label="Take Profit" type="number" step="any" value={f.takeProfit} onChange={set('takeProfit')} error={err('takeProfit')} required />
          </div>

          {/* Real-time Level Calculation Preview Bar */}
          {liveStopPips !== null && (
            <div className="rounded-xl border border-rule/70 bg-paper/50 p-3.5 backdrop-blur-md flex flex-wrap items-center justify-between gap-4 text-xs animate-fadeIn">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-ink/60 uppercase">Live Level Analysis:</span>
                <span className="rounded bg-loss/15 text-loss px-2 py-0.5 font-medium">
                  Stop: {liveStopPips.toFixed(1)} pips
                </span>
                {liveRewardPips !== null && (
                  <span className="rounded bg-profit/15 text-profit px-2 py-0.5 font-medium">
                    Target: {liveRewardPips.toFixed(1)} pips
                  </span>
                )}
              </div>
              {liveRR !== null && (
                <div className="flex items-center gap-1.5 font-semibold">
                  <span className="text-ink/70">Reward : Risk ratio =</span>
                  <span className={`px-2 py-0.5 rounded ${liveRR >= 2 ? 'bg-profit text-white' : 'bg-accent/20 text-accent'}`}>
                    1 : {liveRR}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Quick Setup Chips */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-ink/70 uppercase tracking-wider">
                Trading Strategy / Setup
              </label>
              <button
                type="button"
                onClick={() => setShowPatternGuide(true)}
                className="text-xs text-accent hover:underline font-medium"
              >
                Browse visual pattern setups ➔
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {COMMON_SETUPS.map((setup) => (
                <button
                  key={setup}
                  type="button"
                  onClick={() => {
                    sound.click();
                    setF({ ...f, setupName: setup });
                  }}
                  className={`rounded-md px-2 py-0.5 text-xs transition-colors border ${f.setupName === setup
                    ? 'border-accent bg-accent text-on-ink font-medium'
                    : 'border-rule/60 bg-surface text-ink/75 hover:bg-ink/5'
                    }`}
                >
                  {setup}
                </button>
              ))}
            </div>
            <Input placeholder="Type setup or select above" value={f.setupName} onChange={set('setupName')} error={err('setupName')} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Market Session" value={f.session} onChange={set('session')} options={SESSIONS} />
            <Select label="Emotional State" value={f.emotion} onChange={set('emotion')} options={EMOTIONS} />
          </div>

          {quote && (
            <Input
              label={`USD value of 1 ${quote}`}
              type="number"
              step="any"
              value={f.quoteToUsd}
              onChange={set('quoteToUsd')}
              error={err('quoteToUsd')}
              hint={`This pair has no USD in it. Type today's ${quote}/USD rate (for example 1.27) and the pip value is worked out for you.`}
            />
          )}

          <Input
            label="Pip Value per Lot (optional)"
            type="number"
            step="any"
            value={f.pipValuePerLot}
            onChange={set('pipValuePerLot')}
            error={err('pipValuePerLot')}
            hint="Leave empty to calculate automatically. Fill in if your broker uses custom contract specifications."
          />

          <label className="flex items-center gap-2.5 text-sm font-medium text-ink cursor-pointer">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-rule text-accent focus:ring-accent"
              checked={f.ruleFollowed}
              onChange={(e) => setF({ ...f, ruleFollowed: e.target.checked })}
            />
            <span>I followed my trading plan and execution rules</span>
          </label>

          <Field label="Trade Execution Notes &amp; Observations" error={err('notes')}>
            <textarea
              className={inputCls}
              rows={3}
              placeholder="What triggered this entry? Confluence factors, HTF market structure, news releases..."
              value={f.notes}
              onChange={set('notes')}
            />
          </Field>

          <Field label="Chart Screenshot (PNG or JPG, up to 5 MB)">
            <input
              type="file"
              accept="image/png,image/jpeg"
              onChange={(e) => setFile(e.target.files[0] || null)}
              className="text-sm file:mr-3 file:rounded-md file:border-0 file:bg-accent file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-on-ink hover:file:opacity-90"
            />
          </Field>

          {error && !error.field && <ErrorBanner message={error.message} />}

          {warnings && (
            <WarnBox>
              <p className="mb-1.5 font-bold text-loss">Risk Warning — Settings Threshold Exceeded:</p>
              <ul className="mb-3 list-disc pl-5 space-y-1">
                {warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
              <div className="flex gap-3">
                <Button type="button" variant="danger" disabled={busy} onClick={() => save(true)}>
                  Override &amp; Save Anyway
                </Button>
                <Button type="button" variant="secondary" onClick={() => setWarnings(null)}>
                  Adjust Parameters
                </Button>
              </div>
            </WarnBox>
          )}

          <div className="flex items-center gap-3 pt-2">
            <Button type="submit" variant="accent" disabled={busy} className="px-6 py-2.5 shadow-md">
              {busy ? 'Saving Position…' : '⚡ Save & Journal Trade'}
            </Button>
            <Button type="button" variant="secondary" onClick={() => navigate('/trades')}>
              Cancel
            </Button>
          </div>
        </form>
      </Panel>

      {showPatternGuide && (
        <Suspense fallback={null}>
          <PatternGuide
            isOpen={showPatternGuide}
            onClose={() => setShowPatternGuide(false)}
            onSelectSetup={(setup) => setF({ ...f, setupName: setup })}
          />
        </Suspense>
      )}
    </div>
  );
}
