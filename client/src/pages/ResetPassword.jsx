import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { Button, ErrorBanner, Input, PasswordStrength } from '../components/ui.jsx';
import LiveTradingBackground from '../components/LiveTradingBackground.jsx';

export default function ResetPassword() {
  const [params] = useSearchParams();
  const [token] = useState(() => params.get('token') || '');
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  // Remove the one-time reset token from the address bar so it isn't retained in browser history
  useEffect(() => {
    if (window.location.search.includes('token=')) {
      window.history.replaceState({}, '', '/reset-password');
    }
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.post('/auth/reset', { token, password });
      setDone(true);
    } catch (er) {
      setError(er);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center p-4">
      <LiveTradingBackground image="/images/fire-ice-bull-bear.jpg" />
      <div className="relative z-10 w-full max-w-sm animate-fadeIn">
        <h1 className="mb-1 font-display text-3xl font-semibold">Choose a new password</h1>
        {done ? (
          <p className="mt-4 rounded-xl border border-rule/80 bg-surface/85 p-5 text-sm backdrop-blur-xl">
            Your password has been changed. <Link className="font-semibold text-accent hover:underline" to="/login">Log in</Link> with the new one.
          </p>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4 rounded-2xl border border-rule/80 bg-surface/85 p-5 shadow-xl backdrop-blur-xl">
            {!token && <ErrorBanner message="This page needs the link from your email. Request a new link from the login page." />}
            <Input label="New password" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
              error={error?.field === 'password' ? error.message : null}
              hint="At least 8 characters, with a letter and a number." required />
            <PasswordStrength password={password} />
            {error && !error.field && <ErrorBanner message={error.message} />}
            <Button type="submit" disabled={busy || !token} className="w-full">{busy ? 'Please wait…' : 'Change password'}</Button>
          </form>
        )}
      </div>
    </div>
  );
}
