const FLAGS = {
  EUR: '🇪🇺',
  USD: '🇺🇸',
  GBP: '🇬🇧',
  JPY: '🇯🇵',
  AUD: '🇦🇺',
  NZD: '🇳🇿',
  CAD: '🇨🇦',
  CHF: '🇨🇭',
  XAU: '🪙'
};

export default function PairBadge({ pair, className = '', showFlags = true }) {
  if (!pair) return null;
  const clean = String(pair).toUpperCase().replace(/[^A-Z]/g, '');
  const base = clean.slice(0, 3);
  const quote = clean.slice(3, 6);
  const baseFlag = FLAGS[base] || '🌐';
  const quoteFlag = FLAGS[quote] || '🌐';

  return (
    <span className={`inline-flex items-center gap-1.5 font-medium ${className}`}>
      {showFlags && (
        <span className="flex -space-x-1 text-base leading-none select-none" title={`${base}/${quote}`}>
          <span className="relative z-10 drop-shadow-sm">{baseFlag}</span>
          <span className="relative z-0 drop-shadow-sm">{quoteFlag}</span>
        </span>
      )}
      <span className="tracking-wide">{base}/{quote}</span>
    </span>
  );
}
