import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

/* ─── helpers ───────────────────────────────────────────── */
const fmt = (n) =>
  n == null
    ? ''
    : `$${Math.abs(n) >= 1000 ? (n / 1000).toFixed(1) + 'K' : n.toFixed(0)}`;

const fmtFull = (n) =>
  n == null
    ? 'N/A'
    : `$${Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const fmtDate = (d) => {
  if (!d) return '';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return String(d);
  return `${dt.toLocaleString('default', { month: 'short' })} ${dt.getDate()}`;
};

const PERIODS = [
  { label: '7 Days',  days: 7 },
  { label: '15 Days', days: 15 },
  { label: '30 Days', days: 30 },
  { label: 'All',     days: null },
];

/* ─── Custom tooltip ─────────────────────────────────────── */
function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const val = payload[0]?.value;
  return (
    <div className="rounded-xl border border-rule/70 bg-surface/95 px-3 py-2 shadow-xl backdrop-blur-md text-xs">
      <p className="font-semibold text-ink/70 mb-1">{label}</p>
      <p className="font-display text-base font-bold text-ink">{fmtFull(val)}</p>
    </div>
  );
}

/* ─── Custom reference line label ─────────────────────────── */
function RefLabel({ value, color, viewBox }) {
  const { x, y, width } = viewBox;
  return (
    <g>
      <rect
        x={x}
        y={y - 12}
        width={80}
        height={18}
        rx={4}
        fill={color}
      />
      <text
        x={x + 6}
        y={y + 2}
        fill="#ffffff"
        fontSize={10}
        fontWeight={700}
      >
        {value}
      </text>
      {/* Triangle pointer */}
      <polygon
        points={`${x + 80},${y - 3} ${x + 92},${y + 3} ${x + 80},${y + 9}`}
        fill={color}
      />
    </g>
  );
}

/* ─── Main component ─────────────────────────────────────── */
export default function AccountStatusChart({ equityCurve = [], initialBalance = 0 }) {
  const [period, setPeriod] = useState(PERIODS[1]); // default: 15 Days
  const [dropdownOpen, setDropdownOpen] = useState(false);

  /* Derive profit target (+8%) and max-loss floor (-8%) from initial balance */
  const profitTarget = useMemo(
    () => initialBalance > 0 ? initialBalance * 1.08 : null,
    [initialBalance]
  );
  const maxLoss = useMemo(
    () => initialBalance > 0 ? initialBalance * 0.92 : null,
    [initialBalance]
  );

  /* Filter equity curve by selected period */
  const chartData = useMemo(() => {
    if (!equityCurve?.length) return [];
    const sliced = period.days
      ? equityCurve.slice(-period.days)
      : equityCurve;
    return sliced.map((pt) => ({
      label: fmtDate(pt.date ?? pt.label),
      equity: pt.equity,
    }));
  }, [equityCurve, period]);

  /* Use deterministic preview data when there are no real trades yet */
  const displayData = useMemo(() => {
    if (chartData.length) return chartData;
    const count = period.days ?? 15;
    return Array.from({ length: count }, (_, i) => ({
      label: fmtDate(new Date(Date.now() - ((count - 1 - i) * 86400000))),
      equity: initialBalance > 0 ? Number((initialBalance + Math.sin(i * 0.6) * initialBalance * 0.008).toFixed(2)) : null,
    }));
  }, [chartData, period, initialBalance]);

  /* Y-axis domain: fit all reference lines inside the chart */
  const { yMin, yMax } = useMemo(() => {
    const vals = displayData.map((d) => d.equity).filter(Number.isFinite);
    if (!vals.length) return { yMin: 0, yMax: 0 };
    const dataMin = Math.min(...vals);
    const dataMax = Math.max(...vals);
    const lo = Math.min(dataMin, maxLoss ?? dataMin) * 0.99;
    const hi = Math.max(dataMax, profitTarget ?? dataMax) * 1.01;
    // Round to nearest 100
    return {
      yMin: Math.floor(lo / 100) * 100,
      yMax: Math.ceil(hi / 100) * 100,
    };
  }, [displayData, profitTarget, maxLoss]);

  /* "Now" display for the subtitle */
  const now = new Date();
  const subtitle = now.toLocaleString('en-US', {
    year: 'numeric', month: 'long', day: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
  });

  const currentEquity = chartData.at(-1)?.equity ?? initialBalance;
  const absChange = currentEquity - initialBalance;
  const pctChange = initialBalance > 0 ? ((absChange / initialBalance) * 100).toFixed(2) : '0.00';

  return (
    <div className="rounded-2xl border border-rule/70 bg-surface/80 p-5 sm:p-6 backdrop-blur-md shadow-md">
      {/* ── Header ── */}
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-ink">Account Status</h2>
          <p className="mt-0.5 text-xs text-ink/60">{subtitle}</p>

          {/* Live equity & change badge */}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="font-display text-2xl font-extrabold text-ink">
              {fmtFull(currentEquity)}
            </span>
            <span
              className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-bold ${
                absChange >= 0
                  ? 'bg-profit/15 text-profit border border-profit/30'
                  : 'bg-loss/15 text-loss border border-loss/30'
              }`}
            >
              {absChange >= 0 ? '▲' : '▼'} {absChange >= 0 ? '+' : ''}
              {fmtFull(absChange)} ({pctChange}%)
            </span>
          </div>
        </div>

        {/* Period selector */}
        <div className="relative">
          <button
            onClick={() => setDropdownOpen((v) => !v)}
            className="flex items-center gap-1.5 rounded-lg border border-rule/70 bg-surface px-3 py-1.5 text-sm font-medium text-ink hover:border-accent transition-colors shadow-xs"
          >
            {period.label}
            <svg className={`h-3.5 w-3.5 transition-transform ${dropdownOpen ? 'rotate-180' : ''}`} viewBox="0 0 12 12" fill="none">
              <path d="M2 4l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          {dropdownOpen && (
            <div className="absolute right-0 top-full z-20 mt-1 w-28 rounded-xl border border-rule/80 bg-surface shadow-xl animate-fadeIn overflow-hidden">
              {PERIODS.map((p) => (
                <button
                  key={p.label}
                  onClick={() => { setPeriod(p); setDropdownOpen(false); }}
                  className={`w-full px-4 py-2 text-left text-sm transition-colors hover:bg-ink/5 ${
                    p.label === period.label ? 'font-semibold text-accent' : 'text-ink'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Status pills ── */}
      {profitTarget && (
        <div className="mb-4 flex flex-wrap gap-3">
          <div className="flex items-center gap-2 rounded-lg border border-profit/30 bg-profit/10 px-3 py-1.5 text-xs">
            <span className="h-2 w-2 rounded-full bg-profit" />
            <span className="font-semibold text-ink/70">Profit Target</span>
            <span className="font-bold text-profit">{fmtFull(profitTarget)}</span>
            <span className={`rounded px-1 py-0.5 text-[10px] font-bold ${currentEquity >= profitTarget ? 'bg-profit text-white' : 'bg-rule/60 text-ink/60'}`}>
              {currentEquity >= profitTarget ? '✓ Reached' : 'In Progress'}
            </span>
          </div>
          {maxLoss && (
            <div className="flex items-center gap-2 rounded-lg border border-loss/30 bg-loss/10 px-3 py-1.5 text-xs">
              <span className="h-2 w-2 rounded-full bg-loss" />
              <span className="font-semibold text-ink/70">Max Loss Floor</span>
              <span className="font-bold text-loss">{fmtFull(maxLoss)}</span>
              <span className={`rounded px-1 py-0.5 text-[10px] font-bold ${currentEquity <= maxLoss ? 'bg-loss text-white' : 'bg-rule/60 text-ink/60'}`}>
                {currentEquity <= maxLoss ? '⚠ Breached' : 'Safe'}
              </span>
            </div>
          )}
        </div>
      )}

      {/* ── Chart ── */}
      <div className="h-72 sm:h-80">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={displayData} margin={{ top: 24, right: 20, left: 10, bottom: 0 }}>
            <defs>
              <linearGradient id="accountGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--color-profit)" stopOpacity={0.25} />
                <stop offset="95%" stopColor="var(--color-profit)" stopOpacity={0.02} />
              </linearGradient>
            </defs>

            <CartesianGrid
              stroke="var(--color-rule)"
              strokeDasharray="4 4"
              strokeOpacity={0.5}
              vertical={false}
            />

            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: 'var(--color-ink)', opacity: 0.6 }}
              axisLine={false}
              tickLine={false}
              dy={6}
            />

            <YAxis
              domain={[yMin, yMax]}
              tickFormatter={fmt}
              tick={{ fontSize: 11, fill: 'var(--color-ink)', opacity: 0.6 }}
              axisLine={false}
              tickLine={false}
              width={52}
            />

            <Tooltip content={<CustomTooltip />} />

            {/* Profit Target reference line */}
            {profitTarget && (
              <ReferenceLine
                y={profitTarget}
                stroke="var(--color-profit)"
                strokeWidth={2}
                strokeDasharray="0"
                label={
                  <RefLabel
                    value={`${fmtFull(profitTarget)} Profit Target`}
                    color="var(--color-profit)"
                  />
                }
              />
            )}

            {/* Max loss reference line */}
            {maxLoss && (
              <ReferenceLine
                y={maxLoss}
                stroke="var(--color-loss)"
                strokeWidth={2}
                strokeDasharray="0"
                label={
                  <RefLabel
                    value={`${fmtFull(maxLoss)} Max Loss`}
                    color="var(--color-loss)"
                  />
                }
              />
            )}

            {/* Equity area */}
            <Area
              type="monotone"
              dataKey="equity"
              stroke="var(--color-profit)"
              strokeWidth={2.5}
              fill="url(#accountGradient)"
              dot={false}
              activeDot={{
                r: 5,
                fill: 'var(--color-profit)',
                stroke: 'var(--color-surface)',
                strokeWidth: 2,
              }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
