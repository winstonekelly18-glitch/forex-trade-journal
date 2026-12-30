import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext.jsx';
import { Button, ErrorBanner, Input, PasswordStrength } from '../components/ui.jsx';
import LiveTradingBackground from '../components/LiveTradingBackground.jsx';
import { sound } from '../utils/sound.js';

// Shared by Login and Register
export default function AuthForm({ mode }) {
  const isRegister = mode === 'register';
  const { login, verify2FA, register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: '', email: '', password: '' });
  const [challengeToken, setChallengeToken] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    sound.click();
    setBusy(true);
    setError(null);
    try {
      if (challengeToken) {
        await verify2FA(challengeToken, totpCode);
      } else if (isRegister) {
        await register(form.username, form.email, form.password);
      } else {
        const res = await login(form.email, form.password);
        if (res?.requires2FA) {
          setChallengeToken(res.challengeToken);
          setTotpCode('');
          return;
        }
      }
      sound.success();
      navigate('/');
    } catch (err) {
      sound.alert();
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  const fieldError = (f) => (error?.field === f ? error.message : null);

  return (
    <div className="relative min-h-screen flex items-center justify-center p-4">
      {/* Live alive background with Fire & Ice Bull vs Bear */}
      <LiveTradingBackground image="/images/fire-ice-bull-bear.jpg" />

      <div className="relative z-10 w-full max-w-md animate-fadeIn">
        {/* Forex Brand Badge */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-accent/40 bg-accent/10 px-3 py-1 text-xs font-semibold text-accent mb-3">
            <span>📊</span>
            <span>Institutional Forex Journal</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight bg-gradient-to-r from-blue-500 via-indigo-400 to-emerald-400 bg-clip-text text-transparent">
            Trade Journal
          </h1>
          <p className="mt-2 text-sm text-ink/75">
            {isRegister
              ? 'Create your trader profile to start logging positions & analytics.'
              : 'Sign in to access your risk calculator, calendar & trade history.'}
          </p>
        </div>

        {/* Auth Card */}
        <form
          onSubmit={submit}
          className="space-y-4 rounded-2xl border border-rule/80 bg-surface/85 p-6 sm:p-7 shadow-xl backdrop-blur-xl transition-all"
        >
          {challengeToken ? (
            <>
              <div className="rounded-lg border border-accent/30 bg-accent/10 p-3 text-xs text-ink/85">
                Two-factor authentication is enabled on this account. Enter the 6-digit code from your authenticator app.
              </div>
              <Input
                label="Authenticator Code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="123456"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                error={fieldError('code')}
                required
              />
              {error && !error.field && <ErrorBanner message={error.message} />}
              <Button type="submit" disabled={busy || totpCode.length !== 6} className="w-full py-2.5 text-base shadow-lg">
                {busy ? 'Verifying code…' : 'Verify & Sign In'}
              </Button>
              <button
                type="button"
                onClick={() => {
                  setChallengeToken('');
                  setTotpCode('');
                  setError(null);
                }}
                className="w-full text-center text-xs font-medium text-accent hover:underline"
              >
                ← Use another account
              </button>
            </>
          ) : (
            <>
              {isRegister && (
                <Input
                  label="Trader Username"
                  placeholder="e.g. kelly"
                  value={form.username}
                  onChange={set('username')}
                  error={fieldError('username')}
                  required
                />
              )}
              <Input
                label="Email Address"
                type="email"
                placeholder="trader@forex.com"
                value={form.email}
                onChange={set('email')}
                error={fieldError('email')}
                required
              />
              <Input
                label="Password"
                type="password"
                placeholder="••••••••"
                value={form.password}
                onChange={set('password')}
                error={fieldError('password')}
                hint={isRegister ? 'At least 8 characters with a letter and a number.' : undefined}
                required
              />
              {isRegister && <PasswordStrength password={form.password} />}

              {error && !error.field && <ErrorBanner message={error.message} />}

              {!isRegister && (
                <div className="flex justify-end">
                  <Link className="text-xs text-accent hover:underline font-medium" to="/forgot-password">
                    Forgot password?
                  </Link>
                </div>
              )}

              <Button type="submit" disabled={busy} className="w-full py-2.5 text-base shadow-lg">
                {busy ? 'Verifying credentials…' : isRegister ? 'Create Trading Account' : 'Sign In to Journal'}
              </Button>
            </>
          )}
        </form>

        <p className="mt-5 text-center text-sm text-ink/80">
          {isRegister ? (
            <>
              Already registered?{' '}
              <Link className="font-semibold text-accent hover:underline" to="/login">
                Log in here
              </Link>
            </>
          ) : (
            <>
              New to Trade Journal?{' '}
              <Link className="font-semibold text-accent hover:underline" to="/register">
                Create an account
              </Link>
            </>
          )}
        </p>

        {/* Forex pair ticker preview chips */}
        <div className="mt-8 flex justify-center gap-3 text-xs text-ink/60">
          <span className="flex items-center gap-1">🇪🇺/🇺🇸 EUR/USD</span>
          <span>•</span>
          <span className="flex items-center gap-1">🇬🇧/🇺🇸 GBP/USD</span>
          <span>•</span>
          <span className="flex items-center gap-1">🇺🇸/🇯🇵 USD/JPY</span>
        </div>
      </div>
    </div>
  );
}
