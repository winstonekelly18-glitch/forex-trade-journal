import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { Button, ErrorBanner, Field, Input, Panel, fmtDate, inputCls, money, pnlColor } from '../components/ui.jsx';

export default function TradeDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [trade, setTrade] = useState(null);
  const [error, setError] = useState(null);
  const [notes, setNotes] = useState('');
  const [close, setClose] = useState({ exitPrice: '', pnlOverride: '', commission: '', swap: '' });
  const [msg, setMsg] = useState('');

  const load = () => api.get(`/trades/${id}`).then((t) => { setTrade(t); setNotes(t.notes || ''); }).catch(setError);
  useEffect(() => { load(); }, [id]);

  const run = async (fn, okMsg) => {
    setError(null);
    setMsg('');
    try {
      await fn();
      if (okMsg) setMsg(okMsg);
    } catch (e) {
      setError(e);
    }
  };

  if (error && !trade) return <ErrorBanner message={error.message} />;
  if (!trade) return <p>Loading…</p>;
  const err = (k) => (error?.field === k ? error.message : null);
  const open = trade.status === 'OPEN';

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel title={`${trade.pair} ${trade.direction}`}>
        <dl className="grid grid-cols-2 gap-y-2 text-sm">
          <dt>Status</dt><dd className="text-right">{trade.status}</dd>
          <dt>Opened</dt><dd className="text-right">{fmtDate(trade.openedAt)}</dd>
          {trade.closedAt && (<><dt>Closed</dt><dd className="text-right">{fmtDate(trade.closedAt)}</dd></>)}
          <dt>Lot size</dt><dd className="text-right">{trade.lotSize}</dd>
          <dt>Entry</dt><dd className="text-right">{trade.entryPrice}</dd>
          <dt>Stop loss</dt><dd className="text-right">{trade.stopLoss}</dd>
          <dt>Take profit</dt><dd className="text-right">{trade.takeProfit}</dd>
          <dt>Money at risk</dt><dd className="text-right">{money(trade.riskAmount)}</dd>
          <dt>Session / setup</dt><dd className="text-right">{trade.session} / {trade.setupName || '—'}</dd>
          <dt>Emotion</dt><dd className="text-right">{trade.emotion || '—'}</dd>
          <dt>Followed plan</dt><dd className="text-right">{trade.ruleFollowed ? 'Yes' : 'No'}</dd>
          {!open && (
            <>
              <dt>Exit price</dt><dd className="text-right">{trade.exitPrice}</dd>
              {(trade.commission || trade.swap) ? (
                <>
                  <dt>Before costs</dt><dd className="text-right">{money(trade.grossPnl)}</dd>
                  <dt>Commission</dt><dd className="text-right">{money(trade.commission || 0)}</dd>
                  <dt>Swap</dt><dd className="text-right">{money(trade.swap || 0)}</dd>
                </>
              ) : null}
              <dt>P&amp;L{(trade.commission || trade.swap) ? ' (after costs)' : ''}</dt>
              <dd className={`text-right font-semibold ${pnlColor(trade.pnl)}`}>
                {money(trade.pnl)}{trade.pnlSource === 'BROKER_OVERRIDE' ? ' (broker figure)' : ''}
              </dd>
              <dt>R-multiple</dt><dd className="text-right">{trade.rMultiple != null ? `${trade.rMultiple}R` : 'N/A'}</dd>
            </>
          )}
        </dl>
        {trade.chartImageUrl && (
          <a href={trade.chartImageUrl} target="_blank" rel="noreferrer">
            <img src={trade.chartImageUrl} alt="Chart screenshot" className="mt-4 w-full rounded border border-rule" />
          </a>
        )}
      </Panel>

      <div className="space-y-6">
        {msg && <p role="status" className="rounded bg-profit/10 p-3 text-sm text-profit">{msg}</p>}
        <ErrorBanner message={error && !error.field ? error.message : null} />

        {open && (
          <Panel title="Close this trade">
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => { setTrade(await api.post(`/trades/${id}/close`, close)); }, 'Trade closed.');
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
              <Button type="submit">Close trade</Button>
            </form>
          </Panel>
        )}

        <Panel title="Review notes">
          <Field label="What did you learn?" error={err('notes')}>
            <textarea className={inputCls} rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          <Button className="mt-3" onClick={() => run(async () => setTrade(await api.patch(`/trades/${id}`, { notes })), 'Notes saved.')}>
            Save notes
          </Button>
        </Panel>

        <Panel title="Chart screenshot">
          <input
            type="file"
            accept="image/png,image/jpeg"
            onChange={(e) => {
              const file = e.target.files[0];
              if (!file) return;
              const form = new FormData();
              form.append('screenshot', file);
              run(async () => setTrade(await api.upload(`/trades/${id}/screenshot`, form)), 'Screenshot uploaded.');
            }}
          />
          {err('screenshot') && <p role="alert" className="mt-2 text-sm text-loss">{err('screenshot')}</p>}
        </Panel>

        <Button
          variant="danger"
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
  );
}
