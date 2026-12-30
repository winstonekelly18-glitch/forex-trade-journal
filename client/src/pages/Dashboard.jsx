import { lazy, Suspense, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, qs } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { Button, ErrorBanner, Input, Panel, Select, money, pnlColor } from '../components/ui.jsx';
import PairBadge from '../components/PairBadge.jsx';
import AccountStatusChart from '../components/AccountStatusChart.jsx';
import ArtBanner from '../components/ArtBanner.jsx';
import { estimatePipValuePerLot, readyFilterParams } from '../pairs.js';
import { sound } from '../utils/sound.js';

const PatternGuide = lazy(() => import('../components/PatternGuide.jsx'));

// Chart colours come from the theme variables, so the charts follow dark mode too
const grid = 'var(--color-rule)';
const tick = { fontSize: 12, fill: 'var(--color-ink)' };
const tip = { contentStyle: { background: 'var(--color-surface)', border: '1px solid var(--color-rule)', color: 'var(--color-ink)', borderRadius: '0.5rem', backdropFilter: 'blur(8px)' } };

const show = (v, suffix = '') => (v == null ? 'N/A' : `${v}${suffix}`);

function Metric({ label, value, tone = '', icon = '📊' }) {
  return (
    <div className="group rounded-xl border border-rule/70 bg-surface/70 p-4 backdrop-blur-md shadow-xs transition-all hover:border-accent hover:shadow-md">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-ink/70 uppercase tracking-wider">{label}</p>
        <span className="text-sm opacity-80 group-hover:scale-110 transition-transform">{icon}</span>
      </div>
      <p className={`mt-2 font-display text-2xl font-bold tracking-tight ${tone}`}>{value}</p>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [filters, setFilters] = useState({ from: '', to: '', pair: '', setup: '', session: '' });
  const [summary, setSummary] = useState(null);
  const [breakdown, setBreakdown] = useState(null);
  const [openTrades, setOpenTrades] = useState([]);
  const [groupKey, setGroupKey] = useState('bySetup');
  const [error, setError] = useState(null);
  const [showPatternGuide, setShowPatternGuide] = useState(false);
  const set = (k) => (e) => setFilters({ ...filters, [k]: e.target.value });

  // Quick pip calculator in empty state
  const [calcPips, setCalcPips] = useState({ pair: 'EUR/USD', pips: 30, lots: 0.5 });
  const pipUsd = estimatePipValuePerLot(calcPips.pair);
  const quickProfit = (calcPips.pips * calcPips.lots * pipUsd).toFixed(2);

  useEffect(() => {
    const controller = new AbortController();
    const id = setTimeout(() => {
      setError(null);
      const q = qs(readyFilterParams(filters));
      Promise.all([
        api.get(`/analytics/breakdown?${q}`, { signal: controller.signal }),
        api.get('/trades?status=OPEN&limit=5', { signal: controller.signal })
      ])
        .then(([b, openRes]) => {
          setSummary(b.summary);
          setBreakdown(b);
          setOpenTrades(openRes?.items || []);
        })
        .catch((err) => {
          if (err?.name !== 'AbortError') setError(err);
        });
    }, 250);
    return () => {
      clearTimeout(id);
      controller.abort();
    };
  }, [filters]);

  return (
    <div className="space-y-6">
      <ArtBanner
        image="/images/neon-bull-bear.jpg"
        badge="Market Command Center"
        title="Forex Performance Analytics"
        subtitle="Monitor win rate, expectancy, equity drawdown, and setup edge across market sessions."
        right={
          <Link to="/trades/new">
            <Button variant="accent" className="gap-1.5 shadow-lg">
              <span>⚡</span> Log Trade
            </Button>
          </Link>
        }
      />

      {/* Filters Panel */}
      <Panel
        title="Analytics &amp; Trade Filters"
        headerAction={
          <button
            onClick={() => setFilters({ from: '', to: '', pair: '', setup: '', session: '' })}
            className="text-xs font-semibold text-accent hover:underline"
          >
            Reset Filters
          </button>
        }
      >
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <Input label="From Date" type="date" value={filters.from} onChange={set('from')} />
          <Input label="To Date" type="date" value={filters.to} onChange={set('to')} />
          <Input label="Currency Pair" placeholder="EUR/USD" value={filters.pair} onChange={set('pair')} />
          <Input label="Trading Setup" placeholder="e.g. Order Block" value={filters.setup} onChange={set('setup')} />
          <Select
            label="Trading Session"
            value={filters.session}
            onChange={set('session')}
            options={[{ value: '', label: 'All Sessions' }, 'London', 'New York', 'Asian']}
          />
        </div>
      </Panel>

      <ErrorBanner message={error?.message} />

      {openTrades.length > 0 && (
        <Panel
          title={`⚡ Active Open Positions (${openTrades.length})`}
          headerAction={
            <span className="text-xs font-medium text-ink/70">
              Total open risk: <strong className="text-ink">{money(openTrades.reduce((s, t) => s + (t.riskAmount || 0), 0))}</strong>
            </span>
          }
        >
          <div className="divide-y divide-rule/50">
            {openTrades.map((t) => (
              <div key={t._id} className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-sm">
                <div className="flex flex-wrap items-center gap-2.5">
                  <PairBadge pair={t.pair} />
                  <span className={`rounded px-2 py-0.5 text-[11px] font-bold ${t.direction === 'LONG' ? 'bg-profit/15 text-profit' : 'bg-loss/15 text-loss'}`}>
                    {t.direction}
                  </span>
                  <span className="text-xs text-ink/75">{t.lotSize} lots @ {t.entryPrice}</span>
                  {t.setupName && <span className="rounded bg-ink/5 px-2 py-0.5 text-xs text-ink/70">{t.setupName}</span>}
                </div>
                <div className="flex items-center gap-4">
                  <span className="text-xs text-ink/70">Risk: <strong className="text-ink">{money(t.riskAmount)}</strong></span>
                  <Link to={`/trades/${t._id}`} className="text-xs font-semibold text-accent hover:underline">
                    Manage / Close →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}

      {!summary ? (
        <div className="p-12 text-center text-ink/60 animate-pulse font-medium">
          Loading performance analytics…
        </div>
      ) : summary.totalClosed === 0 ? (
        /* Rich Interactive Empty State with Forex Graphics */
        <>
          <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 rounded-2xl border border-rule/80 bg-[#0c101c] p-6 sm:p-8 shadow-lg relative overflow-hidden text-white">
            {/* Neon Bull & Bear artwork background */}
            <img
              src="/images/neon-bull-bear.jpg"
              alt=""
              aria-hidden="true"
              className="absolute inset-0 h-full w-full object-cover object-center opacity-35 pointer-events-none"
            />
            <div className="absolute inset-0 bg-gradient-to-br from-[#0c101c]/90 via-[#0c101c]/75 to-[#0c101c]/90 pointer-events-none" />

            <div className="relative z-10">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-3 py-1 text-xs font-semibold text-emerald-300 mb-4">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" /> Live Trading Ready
              </div>

              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                Welcome to Your Forex Trade Command Center
              </h2>
              <p className="mt-2 text-sm text-slate-200/90 max-w-xl leading-relaxed">
                Log your live or backtested trades, size positions with mathematical risk precision, track your edge
                across market sessions, and master your psychology.
              </p>

              {/* Forex SVG graphic */}
              <div className="my-6 rounded-xl border border-white/15 bg-[#0c101c]/70 backdrop-blur-md p-4">
                <div className="flex items-center justify-between text-xs text-slate-300 mb-2">
                  <span className="font-semibold flex items-center gap-1">
                    <PairBadge pair="EURUSD" /> Price Action Simulation
                  </span>
                  <span className="text-emerald-400 font-mono">1.0845 ▲ +24 pips</span>
                </div>
                <svg viewBox="0 0 400 90" className="w-full h-24 overflow-visible">
                  <defs>
                    <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--color-profit)" stopOpacity="0.3" />
                      <stop offset="100%" stopColor="var(--color-profit)" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M 0 65 Q 40 70 80 50 T 160 30 T 240 45 T 320 20 T 400 10"
                    fill="none"
                    stroke="var(--color-profit)"
                    strokeWidth="3"
                  />
                  <path
                    d="M 0 65 Q 40 70 80 50 T 160 30 T 240 45 T 320 20 T 400 10 L 400 90 L 0 90 Z"
                    fill="url(#chartGrad)"
                  />
                  {/* Candlestick icons along path */}
                  <line x1="80" y1="38" x2="80" y2="62" stroke="var(--color-profit)" strokeWidth="1.5" />
                  <rect x="76" y="44" width="8" height="12" fill="var(--color-profit)" />
                  <line x1="240" y1="35" x2="240" y2="58" stroke="var(--color-loss)" strokeWidth="1.5" />
                  <rect x="236" y="40" width="8" height="12" fill="var(--color-loss)" />
                  <line x1="320" y1="10" x2="320" y2="35" stroke="var(--color-profit)" strokeWidth="1.5" />
                  <rect x="316" y="14" width="8" height="14" fill="var(--color-profit)" />
                </svg>
              </div>

              {/* Action buttons */}
              <div className="flex flex-wrap gap-3">
                <Link to="/trades/new">
                  <Button variant="accent" className="gap-2 shadow-lg">
                    <span>⚡</span> Log Your First Trade
                  </Button>
                </Link>
                <Link to="/calculator">
                  <Button variant="secondary" className="gap-2">
                    <span>🧮</span> Risk Calculator
                  </Button>
                </Link>
                <button
                  onClick={() => {
                    sound.click();
                    setShowPatternGuide(true);
                  }}
                  className="rounded-lg border border-accent/40 bg-accent/10 px-4 py-2 text-sm font-semibold text-accent hover:bg-accent/20 transition-all flex items-center gap-1.5"
                >
                  <span>📈</span> Setup Guide
                </button>
              </div>
            </div>
          </div>

          {/* Quick Interactive Pip Calculator Widget */}
          <div className="rounded-2xl border border-rule/80 bg-surface/75 p-6 backdrop-blur-xl shadow-lg flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-rule/60">
                <h3 className="font-display font-bold text-lg text-ink flex items-center gap-1.5">
                  <span>🧮</span> Quick Pip Estimator
                </h3>
                <span className="rounded bg-accent/15 px-2 py-0.5 text-[10px] font-semibold text-accent">Interactive</span>
              </div>

              <div className="space-y-4 mt-4">
                <Select
                  label="Pair"
                  value={calcPips.pair}
                  onChange={(e) => setCalcPips({ ...calcPips, pair: e.target.value })}
                  options={['EUR/USD', 'GBP/USD', 'USD/JPY', 'AUD/USD', 'USD/CAD', 'USD/CHF', 'XAU/USD']}
                />
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Pips"
                    type="number"
                    value={calcPips.pips}
                    onChange={(e) => setCalcPips({ ...calcPips, pips: Number(e.target.value) || 0 })}
                  />
                  <Input
                    label="Lot Size"
                    type="number"
                    step="0.01"
                    value={calcPips.lots}
                    onChange={(e) => setCalcPips({ ...calcPips, lots: Number(e.target.value) || 0 })}
                  />
                </div>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-rule/60 rounded-xl bg-paper/50 p-4 text-center">
              <p className="text-xs text-ink/60 uppercase tracking-wider font-semibold">Estimated Gross P&amp;L</p>
              <p className="font-display text-3xl font-extrabold text-profit mt-1">
                +${quickProfit}
              </p>
              <p className="text-[11px] text-ink/50 mt-1">Est. ~${pipUsd.toFixed(2)}/pip on 1.00 lot ({calcPips.pair})</p>
            </div>
          </div>
        </div>
        <AccountStatusChart equityCurve={[]} initialBalance={user?.initialBalance ?? 10000} />
        </>
      ) : (
        <>
          {/* Main 6 Metric Cards */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
            <Metric label="Win Rate" value={show(summary.winRate, '%')} icon="🎯" />
            <Metric label="Expectancy" value={show(summary.expectancyR, 'R')} tone={pnlColor(summary.expectancyR)} icon="⚖️" />
            <Metric label="Profit Factor" value={summary.profitFactor ?? summary.profitFactorNote ?? 'N/A'} icon="📈" />
            <Metric label="Average R" value={show(summary.averageR, 'R')} icon="📐" />
            <Metric label="Net P&L" value={money(summary.netPnl)} tone={pnlColor(summary.netPnl)} icon="💰" />
            <Metric label="Max Drawdown" value={show(summary.maxDrawdown, '%')} tone="text-loss" icon="🛡️" />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-rule/60 bg-surface/65 px-3.5 py-2.5 text-xs backdrop-blur-sm">
              <span className="text-ink/60">Current Streak</span>
              <p className={`mt-0.5 text-sm font-bold ${summary.currentStreak?.type === 'WIN' ? 'text-profit' : summary.currentStreak?.type === 'LOSS' ? 'text-loss' : 'text-ink'}`}>
                {summary.currentStreak
                  ? `${summary.currentStreak.count} ${summary.currentStreak.type === 'WIN' ? (summary.currentStreak.count === 1 ? 'Win' : 'Wins') : (summary.currentStreak.count === 1 ? 'Loss' : 'Losses')}`
                  : '—'}
              </p>
            </div>
            <div className="rounded-lg border border-rule/60 bg-surface/65 px-3.5 py-2.5 text-xs backdrop-blur-sm">
              <span className="text-ink/60">Best Trade</span>
              <p className={`mt-0.5 text-sm font-bold ${pnlColor(summary.bestTrade)}`}>{money(summary.bestTrade)}</p>
            </div>
            <div className="rounded-lg border border-rule/60 bg-surface/65 px-3.5 py-2.5 text-xs backdrop-blur-sm">
              <span className="text-ink/60">Worst Trade</span>
              <p className={`mt-0.5 text-sm font-bold ${pnlColor(summary.worstTrade)}`}>{money(summary.worstTrade)}</p>
            </div>
            <div className="rounded-lg border border-rule/60 bg-surface/65 px-3.5 py-2.5 text-xs backdrop-blur-sm">
              <span className="text-ink/60">Expectancy ($)</span>
              <p className={`mt-0.5 text-sm font-bold ${pnlColor(summary.expectancyMoney)}`}>{money(summary.expectancyMoney)} / trade</p>
            </div>
          </div>
          <p className="text-xs text-ink/60">
            {summary.totalClosed} closed trades ({summary.wins} wins, {summary.losses} losses, {summary.breakeven} break-even).
            Best win streak: {summary.longestWinStreak || 0} · Longest loss streak: {summary.longestLossStreak || 0}.
            Win rate excludes break-even trades.
          </p>
        </>
      )}

      {/* Analytics Charts & Breakdown */}
      {breakdown && summary?.totalClosed > 0 && (
        <>
          {/* ── Account Status Chart (like FundedNext) ── */}
          <AccountStatusChart
            equityCurve={breakdown.equityCurve}
            initialBalance={user?.initialBalance ?? 0}
          />

          <Panel title="Drawdown Profile">
            <p className="mb-2 text-sm text-ink/70">
              Percent below the peak account balance. 0% indicates an all-time high.
            </p>
            <div className="h-48">
              <ResponsiveContainer>
                <AreaChart data={breakdown.equityCurve}>
                  <CartesianGrid stroke={grid} strokeDasharray="3 3" />
                  <XAxis dataKey="label" tick={tick} />
                  <YAxis reversed tick={tick} width={50} unit="%" />
                  <Tooltip formatter={(v) => `${v}%`} {...tip} />
                  <Area
                    type="monotone"
                    dataKey="drawdown"
                    name="Drawdown"
                    stroke="var(--color-loss)"
                    fill="var(--color-loss)"
                    fillOpacity={0.25}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          <Panel title="Performance Breakdown by Category">
            <div className="mb-3 max-w-xs">
              <Select
                label="Group Analysis"
                value={groupKey}
                onChange={(e) => setGroupKey(e.target.value)}
                options={[
                  { value: 'bySetup', label: 'Setup' },
                  { value: 'byPair', label: 'Currency Pair' },
                  { value: 'bySession', label: 'Trading Session' },
                  { value: 'byEmotion', label: 'Emotional State' },
                  { value: 'byPlan', label: 'Rule Discipline' }
                ]}
              />
            </div>
            <div className="h-64">
              <ResponsiveContainer>
                <BarChart data={breakdown[groupKey]}>
                  <CartesianGrid stroke={grid} strokeDasharray="3 3" />
                  <XAxis dataKey="name" tick={tick} />
                  <YAxis tick={tick} width={70} />
                  <Tooltip formatter={(v) => money(v)} {...tip} />
                  <Bar dataKey="netPnl" name="Net P&L" fill="var(--color-accent)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-rule">
                    <th className="py-2">Category</th>
                    <th>Trades</th>
                    <th>Win Rate</th>
                    <th>Avg R</th>
                    <th className="text-right">Net P&amp;L</th>
                  </tr>
                </thead>
                <tbody>
                  {breakdown[groupKey].map((g) => (
                    <tr key={g.name} className="border-b border-rule/60 hover:bg-ink/5 transition-colors">
                      <td className="py-2.5 font-medium flex items-center gap-1.5">
                        {groupKey === 'byPair' ? <PairBadge pair={g.name} /> : g.name}
                      </td>
                      <td>{g.trades}</td>
                      <td>{show(g.winRate, '%')}</td>
                      <td>{show(g.averageR, 'R')}</td>
                      <td className={`text-right ${pnlColor(g.netPnl)}`}>{money(g.netPnl)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      )}

      {/* Pattern Guide Modal (loaded only when opened) */}
      {showPatternGuide && (
        <Suspense fallback={null}>
          <PatternGuide isOpen={showPatternGuide} onClose={() => setShowPatternGuide(false)} />
        </Suspense>
      )}
    </div>
  );
}
