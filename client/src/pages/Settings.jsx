import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { Button, ErrorBanner, Input, Panel, Select } from '../components/ui.jsx';
import ArtBanner from '../components/ArtBanner.jsx';
import { sound } from '../utils/sound.js';

export default function Settings() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const [f, setF] = useState({
    initialBalance: user?.initialBalance ?? 10000,
    accountCurrency: user?.accountCurrency ?? 'USD',
    maxRiskPercent: user?.maxRiskPercent ?? '',
    dailyLossLimit: user?.dailyLossLimit ?? ''
  });
  const [confirm, setConfirm] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [pwMsg, setPwMsg] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [sessionMsg, setSessionMsg] = useState('');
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

  const changePassword = async (e) => {
    e.preventDefault();
    sound.click();
    setError(null);
    setPwMsg('');
    setPwBusy(true);
    try {
      await api.post('/auth/change-password', pw);
      setPw({ currentPassword: '', newPassword: '' });
      sound.success();
      setPwMsg('Password updated. Other devices have been signed out.');
    } catch (er) {
      sound.alert();
      setError(er);
    } finally {
      setPwBusy(false);
    }
  };

  const logoutAllDevices = async () => {
    sound.click();
    setError(null);
    setSessionMsg('');
    try {
      await api.post('/auth/logout-all');
      setUser(null);
      navigate('/login');
    } catch (er) {
      sound.alert();
      setError(er);
    }
  };

  const deleteAccount = async () => {
    sound.alert();
    setError(null);
    try {
      await api.del('/users/me', { confirm, password: deletePassword });
      setUser(null);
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
        <Panel title="🔐 Security &amp; Password">
          <form onSubmit={changePassword} className="space-y-3">
            <Input
              label="Current Password"
              type="password"
              value={pw.currentPassword}
              onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })}
              error={err('currentPassword')}
              required
            />
            <Input
              label="New Password"
              type="password"
              value={pw.newPassword}
              onChange={(e) => setPw({ ...pw, newPassword: e.target.value })}
              error={err('newPassword')}
              hint="At least 8 characters with a letter and a number."
              required
            />
            {pwMsg && (
              <p role="status" className="rounded-lg bg-profit/15 border border-profit/30 p-3 text-sm text-profit font-medium animate-fadeIn">
                ✓ {pwMsg}
              </p>
            )}
            <Button type="submit" variant="primary" disabled={pwBusy} className="w-full py-2.5">
              {pwBusy ? 'Updating…' : 'Update Password'}
            </Button>
          </form>

          <div className="mt-5 border-t border-rule/60 pt-4">
            <p className="mb-2.5 text-xs text-ink/70">
              Signs out every browser and device currently logged in to your account, including this one.
            </p>
            {sessionMsg && <p className="mb-2 text-xs text-profit">{sessionMsg}</p>}
            <Button type="button" variant="secondary" onClick={logoutAllDevices} className="w-full py-2">
              Sign Out All Devices
            </Button>
          </div>
        </Panel>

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
          <div className="space-y-3">
            <Input
              label="Current Password"
              type="password"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              error={err('deletePassword')}
            />
            <Input
              label="Type DELETE to confirm"
              placeholder="DELETE"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              error={err('confirm')}
            />
          </div>
          <ErrorBanner message={error && !error.field ? error.message : null} />
          <Button
            variant="danger"
            className="mt-3 w-full py-2.5 shadow-md"
            disabled={confirm !== 'DELETE' || !deletePassword}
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
