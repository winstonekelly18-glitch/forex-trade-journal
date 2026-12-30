import { lazy, Suspense, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext.jsx';
import LiveTradingBackground from './LiveTradingBackground.jsx';
import MarketTicker from './MarketTicker.jsx';
import { sound } from '../utils/sound.js';

const PatternGuide = lazy(() => import('./PatternGuide.jsx'));

// Prefetch lazy route chunks on hover/focus so tab transitions feel instantaneous
const PREFETCH = {
  '/': () => import('../pages/Dashboard.jsx'),
  '/trades/new': () => import('../pages/NewTrade.jsx'),
  '/trades': () => import('../pages/History.jsx'),
  '/calendar': () => import('../pages/Calendar.jsx'),
  '/calculator': () => import('../pages/Calculator.jsx'),
  '/assistant': () => import('../pages/Chatbot.jsx'),
  '/settings': () => import('../pages/Settings.jsx')
};
const prefetched = new Set();
function prefetchRoute(to) {
  if (prefetched.has(to) || !PREFETCH[to]) return;
  prefetched.add(to);
  PREFETCH[to]().catch(() => prefetched.delete(to));
}

const links = [
  ['/', '📊 Dashboard'],
  ['/trades/new', '⚡ New Trade'],
  ['/trades', '📜 History'],
  ['/calendar', '📅 Calendar'],
  ['/calculator', '🧮 Calculator'],
  ['/assistant', '🤖 Assistant'],
  ['/settings', '⚙️ Settings']
];

// Dark mode: follows the device unless the user chose one with the button (saved in this browser)
const isDark = () => {
  const chosen = document.documentElement.dataset.theme;
  return chosen ? chosen === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
};

function ThemeButton() {
  const [dark, setDark] = useState(isDark);
  const toggle = () => {
    sound.click();
    const next = dark ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem('fj_theme', next);
    } catch {}
    setDark(!dark);
  };
  return (
    <button
      className="flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-ink/80 hover:bg-ink/10 transition-colors"
      onClick={toggle}
      aria-pressed={dark}
      title="Toggle Light / Dark mode"
    >
      <span>{dark ? '☀️' : '🌙'}</span>
      <span>{dark ? 'Light' : 'Dark'}</span>
    </button>
  );
}

function SoundButton() {
  const [on, setOn] = useState(sound.isEnabled);
  const toggle = () => {
    const next = sound.toggle();
    setOn(next);
  };
  return (
    <button
      className="flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-ink/80 hover:bg-ink/10 transition-colors"
      onClick={toggle}
      title={on ? 'Mute sound effects' : 'Enable sound effects'}
    >
      <span>{on ? '🔊' : '🔇'}</span>
      <span className="hidden sm:inline">{on ? 'Sound' : 'Muted'}</span>
    </button>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [showPatternGuide, setShowPatternGuide] = useState(false);

  return (
    <div className="min-h-screen relative overflow-x-hidden text-ink">
      {/* 1. Alive Background */}
      <LiveTradingBackground />

      <a href="#main" className="skip-link">Skip to content</a>

      {/* 2. Top Live Forex Ticker Tape */}
      <MarketTicker />

      {/* 3. Main Navigation Header */}
      <header className="sticky top-0 z-30 border-b border-rule/70 bg-surface/85 backdrop-blur-md shadow-xs">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-2.5">
          <div className="flex items-center gap-3">
            <span className="font-display text-xl font-bold tracking-tight bg-gradient-to-r from-blue-500 via-indigo-400 to-emerald-400 bg-clip-text text-transparent">
              Trade Journal
            </span>
            <span className="hidden rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-semibold text-profit sm:inline-flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-profit animate-pulse" /> PRO
            </span>
          </div>

          <nav className="flex flex-1 flex-wrap items-center gap-1 sm:justify-center" aria-label="Main">
            {links.map(([to, label]) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/' || to === '/trades'}
                onMouseEnter={() => prefetchRoute(to)}
                onFocus={() => prefetchRoute(to)}
                onClick={() => sound.click()}
                className={({ isActive }) =>
                  `rounded-md px-3 py-1.5 text-xs font-medium transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm font-semibold'
                      : 'text-ink/75 hover:bg-ink/10 hover:text-ink'
                  }`
                }
              >
                {label}
              </NavLink>
            ))}

            {/* Forex Patterns Modal trigger */}
            <button
              onClick={() => {
                sound.click();
                setShowPatternGuide(true);
              }}
              className="rounded-md border border-accent/40 bg-accent/10 px-2.5 py-1.5 text-xs font-semibold text-accent hover:bg-accent/20 transition-all flex items-center gap-1"
            >
              <span>📈</span>
              <span>Patterns</span>
            </button>
          </nav>

          <div className="flex items-center gap-2">
            <span className="hidden text-xs font-medium text-ink/70 md:inline">
              👤 {user?.username}
            </span>
            <SoundButton />
            <ThemeButton />
            <button
              className="rounded-md border border-rule/60 px-2.5 py-1 text-xs font-medium text-loss hover:bg-loss/10 transition-colors"
              onClick={async () => {
                sound.click();
                await logout();
                navigate('/login');
              }}
            >
              Log out
            </button>
          </div>
        </div>
      </header>

      {/* 4. Main Page Content with smooth transition */}
      <main id="main" className="relative z-10 mx-auto max-w-6xl px-4 py-6">
        <Suspense fallback={<div className="p-8 text-center text-ink/60 animate-pulse">Loading trade analytics…</div>}>
          <Outlet />
        </Suspense>
      </main>

      {/* 5. Interactive Forex Pattern Gallery Modal (loaded only when opened) */}
      {showPatternGuide && (
        <Suspense fallback={null}>
          <PatternGuide isOpen={showPatternGuide} onClose={() => setShowPatternGuide(false)} />
        </Suspense>
      )}
    </div>
  );
}
