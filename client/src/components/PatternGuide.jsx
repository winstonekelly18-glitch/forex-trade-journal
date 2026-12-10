export const PATTERNS = [
  {
    id: 'order-block',
    name: 'Order Block & Liquidity Sweep',
    type: 'Smart Money Concepts',
    bias: 'Bullish / Bearish',
    description: 'Price sweeps a previous high/low to grab institutional liquidity, then reverses aggressively leaving an order block.',
    rules: 'Enter on the retest of the order block candle. Stop loss just past the liquidity sweep wick.',
    svg: (
      <svg viewBox="0 0 200 120" className="w-full h-28 bg-surface/50 rounded border border-rule/50 p-2">
        {/* Previous High Sweep line */}
        <line x1="20" y1="35" x2="180" y2="35" stroke="var(--color-warn)" strokeDasharray="3 3" strokeWidth="1" />
        <text x="25" y="30" fill="var(--color-warn)" fontSize="9">Liquidity Pool / Equal Highs</text>
        {/* Candle 1 (Green) */}
        <line x1="40" y1="45" x2="40" y2="90" stroke="var(--color-profit)" strokeWidth="1.5" />
        <rect x="35" y="55" width="10" height="25" fill="var(--color-profit)" />
        {/* Candle 2 (Green sweep) */}
        <line x1="70" y1="25" x2="70" y2="85" stroke="var(--color-profit)" strokeWidth="1.5" />
        <rect x="65" y="38" width="10" height="35" fill="var(--color-profit)" />
        {/* Candle 3 (Red reversal / Order Block) */}
        <line x1="100" y1="32" x2="100" y2="100" stroke="var(--color-loss)" strokeWidth="1.5" />
        <rect x="95" y="42" width="10" height="48" fill="var(--color-loss)" />
        {/* Retest Box */}
        <rect x="90" y="42" width="60" height="18" fill="var(--color-accent)" fillOpacity="0.2" stroke="var(--color-accent)" strokeDasharray="2 2" strokeWidth="1" />
        <text x="120" y="38" fill="var(--color-accent)" fontSize="8">OB Entry Zone</text>
        {/* Drop Candle */}
        <line x1="140" y1="46" x2="140" y2="110" stroke="var(--color-loss)" strokeWidth="1.5" />
        <rect x="135" y="52" width="10" height="50" fill="var(--color-loss)" />
      </svg>
    )
  },
  {
    id: 'fvg',
    name: 'Fair Value Gap (FVG)',
    type: 'Price Action Imbalance',
    bias: 'Bullish',
    description: 'A 3-candle sequence where Candle 1 high and Candle 3 low do not overlap, leaving an inefficient price gap that acts as a magnet.',
    rules: 'Place limit orders in the FVG zone. Stop loss below Candle 1 low.',
    svg: (
      <svg viewBox="0 0 200 120" className="w-full h-28 bg-surface/50 rounded border border-rule/50 p-2">
        {/* Candle 1 */}
        <line x1="45" y1="70" x2="45" y2="110" stroke="var(--color-profit)" strokeWidth="1.5" />
        <rect x="40" y="80" width="10" height="22" fill="var(--color-profit)" />
        {/* Candle 2 (Large Expansion) */}
        <line x1="85" y1="20" x2="85" y2="95" stroke="var(--color-profit)" strokeWidth="1.5" />
        <rect x="80" y="28" width="10" height="55" fill="var(--color-profit)" />
        {/* FVG Highlight Box between Candle 1 High and Candle 3 Low */}
        <rect x="55" y="48" width="80" height="22" fill="var(--color-profit)" fillOpacity="0.25" stroke="var(--color-profit)" strokeDasharray="3 2" strokeWidth="1" />
        <text x="98" y="62" fill="var(--color-profit)" fontSize="9" fontWeight="bold">FVG Gap</text>
        {/* Candle 3 */}
        <line x1="125" y1="15" x2="125" y2="52" stroke="var(--color-profit)" strokeWidth="1.5" />
        <rect x="120" y="20" width="10" height="25" fill="var(--color-profit)" />
        {/* Candle 4 (Retest into FVG) */}
        <line x1="165" y1="46" x2="165" y2="85" stroke="var(--color-accent)" strokeWidth="1.5" />
        <rect x="160" y="48" width="10" height="20" fill="var(--color-accent)" />
      </svg>
    )
  },
  {
    id: 'breakout-retest',
    name: 'Breakout & Retest',
    type: 'Classic Support/Resistance',
    bias: 'Bullish / Bearish',
    description: 'Price breaks through key horizontal resistance with strong volume, pulls back to test former resistance as new support, and resumes trend.',
    rules: 'Wait for the retest candle confirmation (e.g. pin bar or engulfing). Stop loss just below the retested support.',
    svg: (
      <svg viewBox="0 0 200 120" className="w-full h-28 bg-surface/50 rounded border border-rule/50 p-2">
        {/* Resistance line */}
        <line x1="15" y1="60" x2="185" y2="60" stroke="var(--color-accent)" strokeWidth="1.5" />
        <text x="20" y="54" fill="var(--color-accent)" fontSize="9">Broken Resistance ➔ New Support</text>
        {/* Approach wave */}
        <path d="M 25 90 Q 40 60 55 75 T 85 58 T 115 35 T 145 60 T 175 25" fill="none" stroke="var(--color-profit)" strokeWidth="2.5" />
        {/* Retest circle */}
        <circle cx="145" cy="60" r="7" fill="var(--color-profit)" fillOpacity="0.3" stroke="var(--color-profit)" strokeWidth="1.5" />
        <text x="135" y="80" fill="var(--color-ink)" fontSize="8">Entry on Retest</text>
      </svg>
    )
  },
  {
    id: 'pinbar',
    name: 'Pin Bar / Hammer',
    type: 'Reversal Price Action',
    bias: 'Bullish Reversal',
    description: 'A single candlestick with a long lower shadow (at least 2/3 of total candle length) showing massive rejection of lower prices.',
    rules: 'Look for pin bars at key daily/4H support levels. Enter on the open of the next candle.',
    svg: (
      <svg viewBox="0 0 200 120" className="w-full h-28 bg-surface/50 rounded border border-rule/50 p-2">
        {/* Support line */}
        <line x1="20" y1="95" x2="180" y2="95" stroke="var(--color-rule)" strokeWidth="1.5" />
        <text x="25" y="110" fill="var(--color-ink)" opacity="0.6" fontSize="8">Key Support Level</text>
        {/* Prior Red Candle */}
        <line x1="60" y1="40" x2="60" y2="85" stroke="var(--color-loss)" strokeWidth="1.5" />
        <rect x="55" y="45" width="10" height="35" fill="var(--color-loss)" />
        {/* Pin Bar Candle */}
        <line x1="100" y1="35" x2="100" y2="100" stroke="var(--color-profit)" strokeWidth="2" />
        <rect x="94" y="38" width="12" height="15" fill="var(--color-profit)" />
        <text x="115" y="45" fill="var(--color-profit)" fontSize="8">Small Body</text>
        <text x="115" y="80" fill="var(--color-profit)" fontSize="8">Long Rejection Wick</text>
        {/* Confirmation Candle */}
        <line x1="140" y1="20" x2="140" y2="60" stroke="var(--color-profit)" strokeWidth="1.5" />
        <rect x="135" y="25" width="10" height="30" fill="var(--color-profit)" />
      </svg>
    )
  }
];

export default function PatternGuide({ isOpen, onClose, onSelectSetup }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-3xl rounded-xl border border-rule bg-surface p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-4 border-b border-rule">
          <div>
            <h2 className="font-display text-2xl font-bold flex items-center gap-2">
              <span>📈</span> Forex Playbook &amp; Chart Patterns
            </h2>
            <p className="text-xs text-ink/70 mt-1">
              Visual cheat sheet of high-probability setups. Click any setup to use it for your trade.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-2 text-ink/60 hover:bg-ink/10 hover:text-ink text-lg"
          >
            ✕
          </button>
        </div>

        <div className="grid gap-4 mt-5 sm:grid-cols-2">
          {PATTERNS.map((p) => (
            <div
              key={p.id}
              className="group rounded-lg border border-rule/70 bg-paper/40 p-4 transition-all hover:border-accent hover:shadow-md flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <h3 className="font-display font-semibold text-base text-ink">{p.name}</h3>
                  <span className="rounded bg-accent/15 text-accent px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap">
                    {p.bias}
                  </span>
                </div>
                {p.svg}
                <p className="text-xs text-ink/80 mt-2.5 leading-relaxed">{p.description}</p>
                <p className="text-xs text-ink/60 mt-1.5 italic">
                  <strong>Rules:</strong> {p.rules}
                </p>
              </div>

              {onSelectSetup && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectSetup(p.name);
                    onClose();
                  }}
                  className="mt-4 w-full rounded bg-accent text-on-ink py-1.5 text-xs font-semibold hover:bg-accent/90 transition-colors"
                >
                  Apply Setup to Trade
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="mt-6 flex justify-end">
          <button
            onClick={onClose}
            className="rounded border border-rule px-4 py-2 text-sm font-medium hover:bg-ink/5"
          >
            Close Guide
          </button>
        </div>
      </div>
    </div>
  );
}
