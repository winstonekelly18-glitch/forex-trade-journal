import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { Button, ErrorBanner, Input } from '../components/ui.jsx';
import LiveTradingBackground from '../components/LiveTradingBackground.jsx';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [done, setDone] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const data = await api.post('/auth/forgot', { email });
      setDone(data.message);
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
        <h1 className="mb-1 font-display text-3xl font-semibold">Forgot your password?</h1>
        <p className="mb-6 text-sm text-ink/75">Enter your email and we will send you a link to choose a new one.</p>
        <form onSubmit={submit} className="space-y-4 rounded-2xl border border-rule/80 bg-surface/85 p-5 shadow-xl backdrop-blur-xl">
          <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)}
            error={error?.field === 'email' ? error.message : null} required />
          {error && !error.field && <ErrorBanner message={error.message} />}
          {done && <p role="status" className="rounded bg-profit/10 p-3 text-sm text-profit">{done}</p>}
          <Button type="submit" disabled={busy} className="w-full">{busy ? 'Please wait…' : 'Send reset link'}</Button>
        </form>
        <p className="mt-4 text-sm"><Link className="text-accent hover:underline font-medium" to="/login">Back to log in</Link></p>
      </div>
    </div>
  );
}
