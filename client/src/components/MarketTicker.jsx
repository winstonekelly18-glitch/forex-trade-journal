import { useEffect, useRef, useState } from 'react';
import PairBadge from './PairBadge.jsx';

const INITIAL_PAIRS = [
  { pair: 'EURUSD', price: 1.0845, change: +0.24, dir: 'up' },
  { pair: 'GBPUSD', price: 1.2718, change: -0.15, dir: 'down' },
  { pair: 'USDJPY', price: 154.20, change: +0.42, dir: 'up' },
  { pair: 'AUDUSD', price: 0.6534, change: +0.08, dir: 'up' },
  { pair: 'USDCAD', price: 1.3890, change: -0.06, dir: 'down' },
  { pair: 'USDCHF', price: 0.8845, change: +0.11, dir: 'up' },
  { pair: 'XAUUSD', price: 2645.8, change: +0.78, dir: 'up' }
];

export default function MarketTicker() {
  const [rates, setRates] = useState(INITIAL_PAIRS);
  const ratesRef = useRef(INITIAL_PAIRS);
  const [activeSessionInfo, setActiveSessionInfo] = useState(null);
  const [tickPair, setTickPair] = useState(null);

  // Live price fluctuation animation
  useEffect(() => {
    const timer = setInterval(() => {
      const idx = Math.floor(Math.random() * ratesRef.current.length);
      const item = ratesRef.current[idx];
      const isUp = Math.random() > 0.48;
      const delta = (Math.random() * 0.0004 + 0.0001) * (item.pair === 'USDJPY' || item.pair === 'XAUUSD' ? 10 : 1);
      const newPrice = Number((isUp ? item.price + delta : item.price - delta).toFixed(item.pair === 'USDJPY' ? 2 : item.pair === 'XAUUSD' ? 1 : 4));
      const newChange = Number((item.change + (isUp ? 0.02 : -0.02)).toFixed(2));
      const next = ratesRef.current.map((p, i) => (
        i === idx ? { ...p, price: newPrice, change: newChange, dir: isUp ? 'up' : 'down' } : p
      ));
      ratesRef.current = next;
      setRates(next);
      setTickPair(item.pair);
    }, 2800);

    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!tickPair) return undefined;
    const timer = setTimeout(() => setTickPair(null), 800);
    return () => clearTimeout(timer);
  }, [tickPair]);

  // Determine market sessions (UTC)
  // London: 08:00 - 17:00 UTC
  // New York: 13:00 - 22:00 UTC
  // Tokyo / Asian: 00:00 - 09:00 UTC
  // Sydney: 22:00 - 07:00 UTC
  const now = new Date();
  const utcHours = now.getUTCHours();
  const sessions = [
    { name: 'London', open: utcHours >= 8 && utcHours < 17, hours: '08:00 - 17:00 UTC', vol: 'Highest volume, breakout setups' },
    { name: 'New York', open: utcHours >= 13 && utcHours < 22, hours: '13:00 - 22:00 UTC', vol: 'High volatility, US economic releases' },
    { name: 'Tokyo', open: (utcHours >= 0 && utcHours < 9) || utcHours >= 23, hours: '00:00 - 09:00 UTC', vol: 'Lower volatility, JPY and AUD pairs' },
    { name: 'Sydney', open: utcHours >= 22 || utcHours < 7, hours: '22:00 - 07:00 UTC', vol: 'Pacific session opening' }
  ];

  return (
    <div className="border-b border-rule/60 bg-surface/40 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-1.5 text-xs">
        {/* Ticker tape */}
        <div className="flex flex-1 items-center gap-4 overflow-x-auto py-0.5 no-scrollbar">
          <span className="flex items-center gap-1 font-semibold text-ink/60 uppercase tracking-wider text-[11px]">
            <span className="inline-block h-2 w-2 rounded-full bg-profit animate-ping" /> Live
          </span>
          <div className="flex items-center gap-4">
            {rates.map((r) => {
              const isTicking = tickPair === r.pair;
              return (
                <div
                  key={r.pair}
                  className={`flex items-center gap-1.5 whitespace-nowrap rounded px-1.5 py-0.5 transition-colors duration-300 ${isTicking
                    ? r.dir === 'up'
                      ? 'bg-profit/20 text-profit font-semibold'
                      : 'bg-loss/20 text-loss font-semibold'
                    : 'hover:bg-ink/5'
                    }`}
                >
                  <PairBadge pair={r.pair} showFlags={true} className="text-xs" />
                  <span className="font-mono">{r.price}</span>
                  <span
                    className={`text-[10px] ${r.change >= 0 ? 'text-profit' : 'text-loss'
                      }`}
                  >
                    {r.change >= 0 ? '▲ +' : '▼ '}
                    {r.change}%
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Live sessions */}
        <div className="flex items-center gap-2 text-ink/75">
          <span className="hidden sm:inline text-ink/50">Sessions:</span>
          {sessions.map((s) => (
            <button
              key={s.name}
              onClick={() => setActiveSessionInfo(activeSessionInfo?.name === s.name ? null : s)}
              className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium transition-all ${s.open
                ? 'bg-profit/15 text-profit border border-profit/30 shadow-xs'
                : 'bg-ink/5 text-ink/50 border border-transparent'
                }`}
              title={`${s.name} Market (${s.hours}). Click for info.`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${s.open ? 'bg-profit' : 'bg-ink/40'}`} />
              {s.name}
            </button>
          ))}
        </div>
      </div>

      {/* Session popover card if clicked */}
      {activeSessionInfo && (
        <div className="border-t border-rule/40 bg-surface/90 px-4 py-2 text-xs backdrop-blur-md animate-fadeIn">
          <div className="mx-auto flex max-w-6xl items-center justify-between">
            <p>
              <strong className="font-semibold text-ink">{activeSessionInfo.name} Session</strong>: {activeSessionInfo.hours} —{' '}
              <span className={activeSessionInfo.open ? 'text-profit font-medium' : 'text-ink/60'}>
                {activeSessionInfo.open ? 'Currently Open' : 'Currently Closed'}
              </span>
              . {activeSessionInfo.vol}.
            </p>
            <button
              onClick={() => setActiveSessionInfo(null)}
              className="text-ink/60 hover:text-ink font-bold px-1"
            >
              ✕
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
