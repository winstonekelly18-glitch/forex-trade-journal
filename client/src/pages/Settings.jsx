import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { Button, ErrorBanner, Input, Panel, PasswordStrength, Select } from '../components/ui.jsx';
import ArtBanner from '../components/ArtBanner.jsx';
import { sound } from '../utils/sound.js';

const EVENT_LABELS = {
  REGISTER: 'Account registered',
  LOGIN_SUCCESS: 'Successful sign-in',
  LOGIN_FAILED: 'Failed sign-in attempt',
  ACCOUNT_LOCKED: 'Account temporarily locked (5 failed attempts)',
  LOGOUT_ALL: 'Signed out of all devices',
  PASSWORD_CHANGED: 'Password changed',
  PASSWORD_RESET_REQUESTED: 'Password reset requested',
  PASSWORD_RESET_COMPLETED: 'Password reset completed',
  TWO_FACTOR_ENABLED: 'Two-factor authentication enabled',
  TWO_FACTOR_DISABLED: 'Two-factor authentication disabled'
};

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
  const [tfaSetup, setTfaSetup] = useState(null);
  const [tfaCode, setTfaCode] = useState('');
  const [tfaDisable, setTfaDisable] = useState({ password: '', code: '' });
  const [tfaMsg, setTfaMsg] = useState('');
  const [tfaBusy, setTfaBusy] = useState(false);
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const err = (k) => (error?.field === k ? error.message : null);

  const loadLogs = () => api.get('/users/me/security-log').then(setLogs).catch(() => {});
  useEffect(() => { loadLogs(); }, []);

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
      loadLogs();
    } catch (er) {
      sound.alert();
      setError(er);
    } finally {
      setPwBusy(false);
    }
  };

  const start2faSetup = async () => {
    sound.click();
    setError(null);
    setTfaMsg('');
    setTfaBusy(true);
    try {
      setTfaSetup(await api.post('/auth/2fa/setup'));
    } catch (er) {
      sound.alert();
      setError(er);
    } finally {
      setTfaBusy(false);
    }
  };

  const enable2fa = async (e) => {
    e.preventDefault();
    sound.click();
    setError(null);
    setTfaBusy(true);
    try {
      const { user: updated } = await api.post('/auth/2fa/enable', { code: tfaCode });
      setUser(updated);
      setTfaSetup(null);
      setTfaCode('');
      sound.success();
      setTfaMsg('Two-factor authentication is now enabled.');
      loadLogs();
    } catch (er) {
      sound.alert();
      setError(er);
    } finally {
      setTfaBusy(false);
    }
  };

  const disable2fa = async (e) => {
    e.preventDefault();
    sound.click();
    setError(null);
    setTfaBusy(true);
    try {
      const { user: updated } = await api.post('/auth/2fa/disable', tfaDisable);
      setUser(updated);
      setTfaDisable({ password: '', code: '' });
      sound.success();
      setTfaMsg('Two-factor authentication has been turned off.');
      loadLogs();
    } catch (er) {
      sound.alert();
      setError(er);
    } finally {
      setTfaBusy(false);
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
            <PasswordStrength password={pw.newPassword} />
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

        <Panel
          title="🛡️ Two-Factor Authentication (2FA)"
          headerAction={
            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${user?.twoFactorEnabled ? 'bg-profit/20 text-profit' : 'bg-rule/60 text-ink/70'}`}>
              {user?.twoFactorEnabled ? 'Enabled' : 'Off'}
            </span>
          }
        >
          {tfaMsg && (
            <p role="status" className="mb-3 rounded-lg bg-profit/15 border border-profit/30 p-3 text-sm text-profit font-medium animate-fadeIn">
              ✓ {tfaMsg}
            </p>
          )}
          {user?.twoFactorEnabled ? (
            <form onSubmit={disable2fa} className="space-y-3">
              <p className="text-xs text-ink/70">
                Your account requires a 6-digit authenticator code whenever you sign in.
              </p>
              <Input
                label="Current Password"
                type="password"
                value={tfaDisable.password}
                onChange={(e) => setTfaDisable({ ...tfaDisable, password: e.target.value })}
                error={err('twoFactorPassword')}
                required
              />
              <Input
                label="6-Digit Authenticator Code"
                inputMode="numeric"
                maxLength={6}
                placeholder="123456"
                value={tfaDisable.code}
                onChange={(e) => setTfaDisable({ ...tfaDisable, code: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                error={err('twoFactorCode')}
                required
              />
              <Button type="submit" variant="secondary" disabled={tfaBusy} className="w-full py-2">
                {tfaBusy ? 'Disabling…' : 'Disable 2FA'}
              </Button>
            </form>
          ) : tfaSetup ? (
            <form onSubmit={enable2fa} className="space-y-3">
              <p className="text-xs text-ink/75 leading-relaxed">
                Add this key in Google Authenticator, Authy, or 1Password (Time-based / 6 digits), then enter the generated code below:
              </p>
              <div className="flex items-center justify-between gap-2 rounded-lg border border-rule bg-paper/60 px-3 py-2">
                <code className="text-xs font-mono font-bold tracking-wider break-all select-all">{tfaSetup.secret}</code>
                <button
                  type="button"
                  onClick={() => navigator.clipboard?.writeText(tfaSetup.secret)}
                  className="shrink-0 rounded border border-rule px-2 py-1 text-[11px] font-medium hover:bg-ink/5"
                >
                  Copy
                </button>
              </div>
              <Input
                label="Verification Code"
                inputMode="numeric"
                maxLength={6}
                placeholder="123456"
                value={tfaCode}
                onChange={(e) => setTfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                error={err('code')}
                required
              />
              <div className="flex gap-2">
                <Button type="submit" variant="accent" disabled={tfaBusy || tfaCode.length !== 6} className="flex-1 py-2">
                  {tfaBusy ? 'Verifying…' : 'Verify & Enable 2FA'}
                </Button>
                <Button type="button" variant="secondary" onClick={() => { setTfaSetup(null); setTfaCode(''); }}>
                  Cancel
                </Button>
              </div>
            </form>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-ink/70 leading-relaxed">
                Protect your account against stolen passwords with a 6-digit code from an authenticator app.
              </p>
              <Button type="button" variant="accent" onClick={start2faSetup} disabled={tfaBusy} className="w-full py-2">
                {tfaBusy ? 'Preparing…' : 'Set Up Two-Factor Authentication'}
              </Button>
            </div>
          )}
        </Panel>

        <Panel title="📋 Recent Security Activity">
          {logs.length === 0 ? (
            <p className="text-xs text-ink/60">No security events recorded yet.</p>
          ) : (
            <ul className="divide-y divide-rule/50 text-xs max-h-56 overflow-y-auto pr-1">
              {logs.map((entry) => (
                <li key={entry._id} className="py-2 flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-ink">{EVENT_LABELS[entry.event] || entry.event}</p>
                    <p className="text-ink/55 truncate max-w-[16rem]">{entry.ip || 'local'} · {entry.userAgent || 'client'}</p>
                  </div>
                  <span className="shrink-0 text-ink/60">{new Date(entry.createdAt).toLocaleString()}</span>
                </li>
              ))}
            </ul>
          )}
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
