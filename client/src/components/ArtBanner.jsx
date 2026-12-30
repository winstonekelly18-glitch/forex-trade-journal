export default function ArtBanner({
  image,
  badge,
  title,
  subtitle,
  right = null,
  heightClass = 'min-h-[7.5rem]',
  objectPos = 'object-center',
  className = ''
}) {
  return (
    <div
      className={`group relative overflow-hidden rounded-2xl border border-rule/70 shadow-lg ${heightClass} ${className}`}
    >
      <img
        src={image}
        alt=""
        aria-hidden="true"
        decoding="async"
        className={`absolute inset-0 h-full w-full object-cover ${objectPos} transition-transform duration-700 group-hover:scale-[1.03]`}
      />
      <div className="absolute inset-0 bg-gradient-to-r from-[#0c101c]/90 via-[#0c101c]/65 to-[#0c101c]/35" />
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-6 sm:py-5 text-white">
        <div className="max-w-xl">
          {badge && (
            <span className="mb-1.5 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-emerald-300 backdrop-blur-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              {badge}
            </span>
          )}
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white drop-shadow-xs">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-1 text-xs sm:text-sm text-slate-200/90 leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>
        {right && <div className="relative z-10 flex flex-wrap items-center gap-2">{right}</div>}
      </div>
    </div>
  );
}
