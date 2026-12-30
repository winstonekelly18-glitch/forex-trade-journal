// Small shared building blocks so every form looks and behaves the same.
import { useState } from 'react';
import { sound } from '../utils/sound.js';

export const inputCls =
  'w-full rounded border border-rule bg-surface/90 px-3 py-2 text-base text-ink focus:border-accent focus:ring-1 focus:ring-accent transition-all duration-150';

export function Field({ label, error, hint, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-ink">{label}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-ink/60">{hint}</span>}
      {error && <span role="alert" className="mt-1 block text-sm text-loss font-medium">{error}</span>}
    </label>
  );
}

export function Input({ label, error, hint, type = 'text', className = '', ...props }) {
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === 'password';
  const resolvedType = isPassword ? (showPassword ? 'text' : 'password') : type;

  return (
    <Field label={label} error={error} hint={hint}>
      <div className="relative">
        <input
          type={resolvedType}
          className={`${inputCls} ${isPassword ? 'pr-16' : ''} ${className}`}
          aria-invalid={Boolean(error)}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            aria-pressed={showPassword}
            className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-ink/70 hover:bg-ink/10 hover:text-ink transition-colors cursor-pointer"
          >
            <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {showPassword ? (
                <>
                  <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                  <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                  <line x1="1" y1="1" x2="23" y2="23" />
                </>
              ) : (
                <>
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                  <circle cx="12" cy="12" r="3" />
                </>
              )}
            </svg>
            <span>{showPassword ? 'Hide' : 'Show'}</span>
          </button>
        )}
      </div>
    </Field>
  );
}

export function PasswordStrength({ password = '' }) {
  if (!password) return null;
  const checks = [
    { ok: password.length >= 8, label: '8+ characters' },
    { ok: /[A-Za-z]/.test(password), label: 'Letter' },
    { ok: /[0-9]/.test(password), label: 'Number' },
    { ok: password.length >= 12 && /[^A-Za-z0-9]/.test(password), label: '12+ chars & symbol (bonus)' }
  ];
  const score = checks.filter((c) => c.ok).length;
  const barColor = score >= 4 ? 'bg-profit' : score >= 3 ? 'bg-accent' : 'bg-warn';
  const label = score >= 4 ? 'Strong' : score >= 3 ? 'Good' : 'Weak';

  return (
    <div className="space-y-1.5 pt-0.5 text-xs">
      <div className="flex items-center gap-2">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-rule/60">
          <div className={`h-full transition-all duration-200 ${barColor}`} style={{ width: `${(score / 4) * 100}%` }} />
        </div>
        <span className="font-semibold text-ink/75">{label}</span>
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
        {checks.slice(0, 3).map((c) => (
          <span key={c.label} className={c.ok ? 'text-profit font-medium' : 'text-ink/55'}>
            {c.ok ? '✓' : '○'} {c.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export function Select({ label, error, options, ...props }) {
  return (
    <Field label={label} error={error}>
      <select className={inputCls} {...props}>
        {options.map((o) => (
          <option key={o.value ?? o} value={o.value ?? o} className="bg-surface text-ink">
            {o.label ?? o}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function Button({ variant = 'primary', className = '', onClick, ...props }) {
  // Vibrant, high-contrast, clickable styles that look great in both dark and light modes
  const styles = {
    primary:
      'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md hover:from-blue-500 hover:to-indigo-500 hover:shadow-lg active:scale-[0.98]',
    secondary:
      'border border-rule bg-surface/80 text-ink shadow-xs hover:bg-ink/5 hover:border-accent active:scale-[0.98]',
    danger:
      'bg-gradient-to-r from-red-600 to-rose-600 text-white shadow-md hover:from-red-500 hover:to-rose-500 hover:shadow-lg active:scale-[0.98]',
    accent:
      'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md hover:from-emerald-500 hover:to-teal-500 hover:shadow-lg active:scale-[0.98]'
  };

  const handleClick = (e) => {
    sound.click();
    if (onClick) onClick(e);
  };

  return (
    <button
      className={`inline-flex items-center justify-center rounded px-4 py-2 text-sm font-medium transition-all duration-150 disabled:opacity-50 disabled:pointer-events-none cursor-pointer ${styles[variant] || styles.primary} ${className}`}
      onClick={handleClick}
      {...props}
    />
  );
}

export const Panel = ({ title, children, className = '', headerAction = null }) => (
  <section className={`rounded-xl border border-rule/70 bg-surface/75 p-4 sm:p-5 backdrop-blur-md shadow-sm transition-all hover:border-rule ${className}`}>
    {(title || headerAction) && (
      <div className="mb-3 flex items-center justify-between gap-2">
        {title && <h2 className="font-display text-lg font-semibold tracking-wide text-ink">{title}</h2>}
        {headerAction}
      </div>
    )}
    {children}
  </section>
);

export const ErrorBanner = ({ message }) =>
  message ? (
    <p role="alert" className="rounded-lg border border-loss/40 bg-loss/10 p-3 text-sm text-loss font-medium flex items-center gap-2 animate-fadeIn">
      <span>⚠️</span>
      <span>{message}</span>
    </p>
  ) : null;

export const WarnBox = ({ children }) => (
  <div role="alert" className="rounded-lg border border-warn/50 bg-warn/15 p-3 text-sm text-ink flex items-start gap-2 animate-fadeIn">
    <span className="text-base mt-0.5">⚡</span>
    <div className="flex-1">{children}</div>
  </div>
);

export const money = (n) =>
  n == null
    ? 'N/A'
    : `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const pnlColor = (n) => (n > 0 ? 'text-profit font-semibold' : n < 0 ? 'text-loss font-semibold' : '');
export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString() : '');
