import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { Button, ErrorBanner, Input, Panel, Select } from '../components/ui.jsx';
import ArtBanner from '../components/ArtBanner.jsx';
import { sound } from '../utils/sound.js';

export default function Settings() {
  const { user, setUser, logout } = useAuth();
  const navigate = useNavigate();
  const [f, setF] = useState({
    initialBalance: user?.initialBalance ?? 10000,
    accountCurrency: user?.accountCurrency ?? 'USD',
    maxRiskPercent: user?.maxRiskPercent ?? '',
    dailyLossLimit: user?.dailyLossLimit ?? ''
  });
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const err = (k) => (error?.field === k ? error.message : null);

  const save = async (e) => {
    e.preventDefault();
    sound.click();
    setError(null);
    setMsg('');
    setBusy(true);
    try {
      const updated = await api.patch('/users/me', f);
      setUser(updated);
      sound.success();
      setMsg('Settings successfully saved.');
    } catch (er) {
      sound.alert();
      setError(er);
    } finally {
      setBusy(false);
    }
  };

  const downloadBackup = async () => {
    sound.click();
    setError(null);
    try {
      const data = await api.get('/users/me/backup');
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `trade-journal-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (er) {
      sound.alert();
      setError(er);
    }
  };

  const deleteAccount = async () => {
    sound.alert();
    setError(null);
    try {
      await api.del('/users/me', { confirm });
      logout();
      navigate('/register');
    } catch (er) {
      setError(er);
    }
  };

  return (
    <div className="space-y-6">
      <ArtBanner
        image="/images/gold-bull-bear.jpg"
        badge="Risk Guardrails"
        title="Account Configuration & Protection"
        subtitle="Set your starting capital, per-trade risk ceiling, daily loss limits, and export data backups."
      />
      <div className="grid gap-6 md:grid-cols-2">
      <Panel title="⚙️ Risk Management &amp; Account Settings">
        <form onSubmit={save} className="space-y-4">
          <Input
            label="Starting Balance ($)"
            type="number"
            step="any"
            value={f.initialBalance}
            onChange={(e) => setF({ ...f, initialBalance: e.target.value })}
            error={err('initialBalance')}
          />
          <Select
            label="Base Account Currency"
            value={f.accountCurrency}
            onChange={(e) => setF({ ...f, accountCurrency: e.target.value })}
            options={['USD']}
          />
          <Input
            label="Max Risk per Trade (%)"
            type="number"
            step="any"
            value={f.maxRiskPercent}
            onChange={(e) => setF({ ...f, maxRiskPercent: e.target.value })}
            error={err('maxRiskPercent')}
            hint="Optional. You will receive an immediate warning if a position risks more than this percent."
          />
          <Input
            label="Daily Loss Limit ($)"
            type="number"
            step="any"
            value={f.dailyLossLimit}
            onChange={(e) => setF({ ...f, dailyLossLimit: e.target.value })}
            error={err('dailyLossLimit')}
            hint="Optional. Soft limit that alerts you when today's cumulative losses exceed this ceiling."
          />

          {msg && (
            <p role="status" className="rounded-lg bg-profit/15 border border-profit/30 p-3 text-sm text-profit font-medium flex items-center gap-2 animate-fadeIn">
              <span>✓</span>
              <span>{msg}</span>
            </p>
          )}

          {error && !error.field && <ErrorBanner message={error.message} />}

          <Button type="submit" variant="primary" disabled={busy} className="w-full py-2.5">
            {busy ? 'Saving…' : 'Save Risk Parameters'}
          </Button>
        </form>
      </Panel>

      <div className="space-y-6">
        <Panel title="💾 Institutional Data Backup">
          <p className="mb-4 text-sm text-ink/75 leading-relaxed">
            Export a full JSON snapshot of your trader profile, risk thresholds, and every executed trade.
            For spreadsheet analysis, use <strong>Export CSV</strong> on the History page.
          </p>
          <Button variant="secondary" onClick={downloadBackup} className="w-full gap-2 py-2.5">
            <span>📥</span> Download Full JSON Backup
          </Button>
        </Panel>

        <Panel title="⚠️ Danger Zone — Account Deletion">
          <p className="mb-3 text-sm text-ink/70">
            Permanently erases your trader account, trade logs, screenshots, and metrics. This action cannot be reversed.
          </p>
          <Input
            label="Type DELETE to confirm"
            placeholder="DELETE"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            error={err('confirm')}
          />
          <ErrorBanner message={error && !error.field ? error.message : null} />
          <Button
            variant="danger"
            className="mt-3 w-full py-2.5 shadow-md"
            disabled={confirm !== 'DELETE'}
            onClick={deleteAccount}
          >
            Permanently Delete My Account
          </Button>
        </Panel>
      </div>
      </div>
    </div>
  );
}
