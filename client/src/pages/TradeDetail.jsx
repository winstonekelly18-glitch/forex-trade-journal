import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { Button, ErrorBanner, Field, Input, Panel, Select, fmtDate, inputCls, money, pnlColor } from '../components/ui.jsx';
import PairBadge from '../components/PairBadge.jsx';
import { sound } from '../utils/sound.js';

const SESSIONS = ['London', 'New York', 'Asian'];
const EMOTIONS = ['Disciplined', 'Calm', 'Anxious', 'FOMO', 'Revenge trade', 'Overconfident'];

export default function TradeDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [trade, setTrade] = useState(null);
  const [error, setError] = useState(null);
  const [edit, setEdit] = useState({
    lotSize: '', stopLoss: '', takeProfit: '',
    session: 'London', setupName: '', emotion: 'Disciplined', ruleFollowed: true, notes: ''
  });
  const [close, setClose] = useState({ exitPrice: '', pnlOverride: '', commission: '', swap: '' });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const syncForm = (t) => {
    setTrade(t);
    setEdit({
      lotSize: String(t.lotSize ?? ''),
      stopLoss: String(t.stopLoss ?? ''),
      takeProfit: String(t.takeProfit ?? ''),
      session: t.session || 'London',
      setupName: t.setupName || '',
      emotion: t.emotion || 'Disciplined',
      ruleFollowed: t.ruleFollowed !== false,
      notes: t.notes || ''
    });
  };

  useEffect(() => {
    api.get(`/trades/${id}`).then(syncForm).catch(setError);
  }, [id]);

  const run = async (fn, okMsg) => {
    setError(null);
    setMsg('');
    setBusy(true);
    try {
      await fn();
      sound.success();
      if (okMsg) setMsg(okMsg);
    } catch (e) {
      sound.alert();
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  if (error && !trade) return <ErrorBanner message={error.message} />;
  if (!trade) return <p className="p-6 text-ink/60 animate-pulse">Loading trade…</p>;
  const err = (k) => (error?.field === k ? error.message : null);
  const open = trade.status === 'OPEN';

  const saveEdit = (e) => {
    e.preventDefault();
    const payload = {
      session: edit.session,
      setupName: edit.setupName,
      emotion: edit.emotion,
      ruleFollowed: edit.ruleFollowed,
      notes: edit.notes
    };
    if (open) {
      payload.lotSize = edit.lotSize;
      payload.stopLoss = edit.stopLoss;
      payload.takeProfit = edit.takeProfit;
    }
    run(async () => syncForm(await api.patch(`/trades/${id}`, payload)), 'Trade details updated.');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link to="/trades" className="text-sm font-medium text-accent hover:underline">
          ← Back to History
        </Link>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            className="py-1 px-3 text-xs"
            onClick={() =>
              navigate('/trades/new', {
                state: {
                  pair: trade.pair,
                  direction: trade.direction,
                  lotSize: String(trade.lotSize ?? ''),
                  session: trade.session,
                  setupName: trade.setupName || ''
                }
              })
            }
          >
            Duplicate Setup
          </Button>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${open ? 'bg-accent/20 text-accent' : 'bg-rule/50 text-ink/75'}`}>
            {trade.status}
          </span>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title={<span className="inline-flex items-center gap-2"><PairBadge pair={trade.pair} /> <span>{trade.direction}</span></span>}>
          <dl className="grid grid-cols-2 gap-y-2 text-sm">
            <dt className="text-ink/70">Status</dt><dd className="text-right font-medium">{trade.status}</dd>
            <dt className="text-ink/70">Opened</dt><dd className="text-right">{fmtDate(trade.openedAt)}</dd>
            {trade.closedAt && (<><dt className="text-ink/70">Closed</dt><dd className="text-right">{fmtDate(trade.closedAt)}</dd></>)}
            <dt className="text-ink/70">Lot size</dt><dd className="text-right">{trade.lotSize}</dd>
            <dt className="text-ink/70">Entry</dt><dd className="text-right">{trade.entryPrice}</dd>
            <dt className="text-ink/70">Stop loss</dt><dd className="text-right">{trade.stopLoss}</dd>
            <dt className="text-ink/70">Take profit</dt><dd className="text-right">{trade.takeProfit}</dd>
            <dt className="text-ink/70">Money at risk</dt><dd className="text-right">{money(trade.riskAmount)}</dd>
            <dt className="text-ink/70">Session / setup</dt><dd className="text-right">{trade.session} / {trade.setupName || '—'}</dd>
            <dt className="text-ink/70">Emotion</dt><dd className="text-right">{trade.emotion || '—'}</dd>
            <dt className="text-ink/70">Followed plan</dt><dd className="text-right">{trade.ruleFollowed ? 'Yes' : 'No'}</dd>
            {!open && (
              <>
                <dt className="text-ink/70">Exit price</dt><dd className="text-right">{trade.exitPrice}</dd>
                {(trade.commission || trade.swap) ? (
                  <>
                    <dt className="text-ink/70">Before costs</dt><dd className="text-right">{money(trade.grossPnl)}</dd>
                    <dt className="text-ink/70">Commission</dt><dd className="text-right">{money(trade.commission || 0)}</dd>
                    <dt className="text-ink/70">Swap</dt><dd className="text-right">{money(trade.swap || 0)}</dd>
                  </>
                ) : null}
                <dt className="text-ink/70">P&amp;L{(trade.commission || trade.swap) ? ' (after costs)' : ''}</dt>
                <dd className={`text-right font-semibold ${pnlColor(trade.pnl)}`}>
                  {money(trade.pnl)}{trade.pnlSource === 'BROKER_OVERRIDE' ? ' (broker figure)' : ''}
                </dd>
                <dt className="text-ink/70">R-multiple</dt><dd className="text-right font-mono">{trade.rMultiple != null ? `${trade.rMultiple}R` : 'N/A'}</dd>
              </>
            )}
          </dl>
          {trade.chartImageUrl && (
            <a href={trade.chartImageUrl} target="_blank" rel="noreferrer">
              <img src={trade.chartImageUrl} alt="Chart screenshot" className="mt-4 w-full rounded-lg border border-rule" />
            </a>
          )}
        </Panel>

        <div className="space-y-6">
          {msg && <p role="status" className="rounded-lg border border-profit/30 bg-profit/15 p-3 text-sm font-medium text-profit animate-fadeIn">✓ {msg}</p>}
          <ErrorBanner message={error && !error.field ? error.message : null} />

          {open && (
            <Panel title="Close this trade">
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(async () => { syncForm(await api.post(`/trades/${id}/close`, close)); }, 'Trade closed.');
                }}
              >
                <Input label="Exit price" type="number" step="any" value={close.exitPrice}
                  onChange={(e) => setClose({ ...close, exitPrice: e.target.value })} error={err('exitPrice')} required />
                <Input label="Broker P&L (optional)" type="number" step="any" value={close.pnlOverride}
                  onChange={(e) => setClose({ ...close, pnlOverride: e.target.value })} error={err('pnlOverride')}
                  hint="Before commission and swap. If filled in, it replaces the calculated P&L." />
                <div className="grid grid-cols-2 gap-3">
                  <Input label="Commission (optional)" type="number" step="any" value={close.commission}
                    onChange={(e) => setClose({ ...close, commission: e.target.value })} error={err('commission')}
                    hint="As your broker shows it: a cost is negative, e.g. -7.00" />
                  <Input label="Swap (optional)" type="number" step="any" value={close.swap}
                    onChange={(e) => setClose({ ...close, swap: e.target.value })} error={err('swap')}
                    hint="Negative if you paid, positive if you earned." />
                </div>
                <Button type="submit" variant="accent" disabled={busy}>Close trade</Button>
              </form>
            </Panel>
          )}

          <Panel title="Edit trade &amp; review notes">
            <form onSubmit={saveEdit} className="space-y-3">
              {open && (
                <div className="grid grid-cols-3 gap-3">
                  <Input label="Lot size" type="number" step="0.01" value={edit.lotSize}
                    onChange={(e) => setEdit({ ...edit, lotSize: e.target.value })} error={err('lotSize')} required />
                  <Input label="Stop loss" type="number" step="any" value={edit.stopLoss}
                    onChange={(e) => setEdit({ ...edit, stopLoss: e.target.value })} error={err('stopLoss')} required />
                  <Input label="Take profit" type="number" step="any" value={edit.takeProfit}
                    onChange={(e) => setEdit({ ...edit, takeProfit: e.target.value })} error={err('takeProfit')} required />
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Select label="Session" value={edit.session}
                  onChange={(e) => setEdit({ ...edit, session: e.target.value })} options={SESSIONS} />
                <Select label="Emotion" value={edit.emotion}
                  onChange={(e) => setEdit({ ...edit, emotion: e.target.value })} options={EMOTIONS} />
              </div>
              <Input label="Setup" value={edit.setupName}
                onChange={(e) => setEdit({ ...edit, setupName: e.target.value })} error={err('setupName')} />
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input type="checkbox" className="h-4 w-4 rounded border-rule text-accent"
                  checked={edit.ruleFollowed}
                  onChange={(e) => setEdit({ ...edit, ruleFollowed: e.target.checked })} />
                <span>Followed my trading plan</span>
              </label>
              <Field label="Review notes — what did you learn?" error={err('notes')}>
                <textarea className={inputCls} rows={4} value={edit.notes}
                  onChange={(e) => setEdit({ ...edit, notes: e.target.value })} />
              </Field>
              <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</Button>
            </form>
          </Panel>

          <Panel title="Chart screenshot">
            <input
              type="file"
              accept="image/png,image/jpeg"
              onChange={(e) => {
                const file = e.target.files[0];
                e.target.value = '';
                if (!file) return;
                const form = new FormData();
                form.append('screenshot', file);
                run(async () => syncForm(await api.upload(`/trades/${id}/screenshot`, form)), 'Screenshot uploaded.');
              }}
              className="text-sm file:mr-3 file:rounded-md file:border-0 file:bg-accent file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-on-ink hover:file:opacity-90"
            />
            {err('screenshot') && <p role="alert" className="mt-2 text-sm text-loss">{err('screenshot')}</p>}
          </Panel>

          <Button
            variant="danger"
            disabled={busy}
            onClick={() => {
              if (window.confirm('Delete this trade? This cannot be undone.')) {
                run(async () => { await api.del(`/trades/${id}`); navigate('/trades'); });
              }
            }}
          >
            Delete trade
          </Button>
        </div>
      </div>
    </div>
  );
}
