import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, qs } from '../api.js';
import { Button, ErrorBanner, Input, Panel, Select, fmtDate, money, pnlColor } from '../components/ui.jsx';
import PairBadge from '../components/PairBadge.jsx';
import ArtBanner from '../components/ArtBanner.jsx';
import { readyFilterParams } from '../pairs.js';
import { sound } from '../utils/sound.js';

const empty = { pair: '', setup: '', session: '', status: '', from: '', to: '' };

export default function History() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useState(() => ({
    pair: searchParams.get('pair') || '',
    setup: searchParams.get('setup') || '',
    session: searchParams.get('session') || '',
    status: searchParams.get('status') || '',
    from: searchParams.get('from') || '',
    to: searchParams.get('to') || ''
  }));
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [reload, setReload] = useState(0);
  const [importResult, setImportResult] = useState(null);
  const fileRef = useRef(null);
  const set = (k) => (e) => { setFilters({ ...filters, [k]: e.target.value }); setPage(1); };

  useEffect(() => {
    const controller = new AbortController();
    const id = setTimeout(() => {
      setError(null);
      api
        .get(`/trades?${qs(readyFilterParams(filters, { page, limit: 10 }))}`, { signal: controller.signal })
        .then(setData)
        .catch((err) => {
          if (err?.name !== 'AbortError') setError(err);
        });
    }, 250);
    return () => {
      clearTimeout(id);
      controller.abort();
    };
  }, [filters, page, reload]);

  const exportCsv = async () => {
    sound.click();
    try {
      const blob = await api.get(`/trades/export.csv?${qs(readyFilterParams(filters))}`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'trades.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e);
    }
  };

  // The browser reads the file; the server checks every row and replies with what it did
  const importCsv = async (e) => {
    const file = e.target.files[0];
    e.target.value = ''; // lets the same file be chosen again
    if (!file) return;
    setError(null);
    setImportResult(null);
    try {
      const res = await api.post('/trades/import', { csv: await file.text() });
      setImportResult(res);
      sound.success();
      setPage(1);
      setReload((n) => n + 1);
    } catch (er) {
      sound.alert();
      setError(er);
    }
  };

  return (
    <div className="space-y-5">
      <ArtBanner
        image="/images/gold-bull-bear.jpg"
        badge="Trade Ledger"
        title="Trade History & Statement Archive"
        subtitle="Review every closed and open position, audit R-multiples, or import MT4/MT5 history."
        heightClass="min-h-[8.5rem]"
      />
      <Panel
        title="Filter &amp; Search Journal"
        headerAction={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={exportCsv}>
              📥 Export CSV
            </Button>
            <Button variant="secondary" onClick={() => fileRef.current?.click()}>
              📤 Import MT4/MT5
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.txt,text/csv"
              className="hidden"
              onChange={importCsv}
              aria-label="Choose a CSV file to import"
            />
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
          <Input label="Currency Pair" placeholder="EUR/USD" value={filters.pair} onChange={set('pair')} />
          <Input label="Setup" placeholder="Order block..." value={filters.setup} onChange={set('setup')} />
          <Select
            label="Session"
            value={filters.session}
            onChange={set('session')}
            options={[{ value: '', label: 'All Sessions' }, 'London', 'New York', 'Asian']}
          />
          <Select
            label="Status"
            value={filters.status}
            onChange={set('status')}
            options={[{ value: '', label: 'All' }, 'OPEN', 'CLOSED']}
          />
          <Input label="From Date" type="date" value={filters.from} onChange={set('from')} />
          <Input label="To Date" type="date" value={filters.to} onChange={set('to')} />
        </div>
        <div className="mt-4 flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              sound.click();
              setFilters(empty);
              setSearchParams({});
              setPage(1);
            }}
            className="text-xs font-semibold text-accent hover:underline"
          >
            Clear all filters
          </button>
          <p className="text-xs text-ink/60">
            Supports MetaTrader MT4/MT5 history files and Trade Journal exports.
          </p>
        </div>
      </Panel>

      <ErrorBanner message={error?.message} />

      {importResult && (
        <div role="status" className="rounded-xl border border-profit/40 bg-profit/10 p-4 text-sm text-ink backdrop-blur-md animate-fadeIn">
          <p className="font-semibold text-profit">
            ✓ Successfully imported {importResult.imported} trade{importResult.imported === 1 ? '' : 's'}
            {importResult.skippedCount ? `, skipped ${importResult.skippedCount}` : ''}.
          </p>
          {importResult.skipped.length > 0 && (
            <ul className="mt-2 list-disc pl-5 text-xs text-ink/80 space-y-1">
              {importResult.skipped.slice(0, 6).map((s) => (
                <li key={s.row}>Row {s.row}: {s.reason}</li>
              ))}
              {importResult.skippedCount > 6 && <li>…and {importResult.skippedCount - 6} more rows.</li>}
            </ul>
          )}
        </div>
      )}

      <Panel>
        {!data ? (
          <p className="p-8 text-center text-ink/60 animate-pulse">Loading trade records…</p>
        ) : data.items.length === 0 ? (
          <div className="text-center py-12">
            <span className="text-4xl mb-3 block">📜</span>
            <p className="font-semibold text-base">No trades match your criteria.</p>
            <p className="text-xs text-ink/60 mt-1 mb-4">Log a new trade or adjust your search filters above.</p>
            <Link to="/trades/new">
              <Button variant="accent">⚡ Log a Trade</Button>
            </Link>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-rule/80 text-ink/70">
                    <th className="py-2.5 pr-3">Date</th>
                    <th className="pr-3">Pair</th>
                    <th className="pr-3">Side</th>
                    <th className="pr-3">Setup</th>
                    <th className="pr-3">Status</th>
                    <th className="pr-3 text-right">P&amp;L</th>
                    <th className="text-right">R-Multiple</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule/40">
                  {data.items.map((t) => (
                    <tr key={t._id} className="hover:bg-ink/5 transition-colors">
                      <td className="py-2.5 pr-3 text-ink/75">{fmtDate(t.openedAt)}</td>
                      <td className="pr-3 font-semibold">
                        <Link className="hover:text-accent hover:underline flex items-center gap-1.5" to={`/trades/${t._id}`}>
                          <PairBadge pair={t.pair} />
                        </Link>
                      </td>
                      <td className="pr-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${
                            t.direction === 'LONG'
                              ? 'bg-profit/15 text-profit'
                              : 'bg-loss/15 text-loss'
                          }`}
                        >
                          {t.direction}
                        </span>
                      </td>
                      <td className="pr-3 text-ink/80">{t.setupName || '—'}</td>
                      <td className="pr-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium ${
                            t.status === 'OPEN'
                              ? 'bg-accent/20 text-accent animate-pulse'
                              : 'bg-rule/50 text-ink/70'
                          }`}
                        >
                          {t.status}
                        </span>
                      </td>
                      <td className={`pr-3 text-right font-medium ${pnlColor(t.pnl)}`}>
                        {t.status === 'CLOSED' ? money(t.pnl) : '—'}
                      </td>
                      <td className="text-right font-mono font-medium">
                        {t.rMultiple != null ? `${t.rMultiple}R` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-5 flex items-center justify-between text-xs text-ink/70 pt-3 border-t border-rule/50">
              <span>
                Showing {data.items.length} of {data.total} trade{data.total === 1 ? '' : 's'} (Page {data.page} of{' '}
                {data.pages})
              </span>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  disabled={page <= 1}
                  onClick={() => {
                    sound.click();
                    setPage(page - 1);
                  }}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  disabled={page >= data.pages}
                  onClick={() => {
                    sound.click();
                    setPage(page + 1);
                  }}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </Panel>
    </div>
  );
}
