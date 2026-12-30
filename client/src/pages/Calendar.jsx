import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { Button, ErrorBanner, Panel, money, pnlColor } from '../components/ui.jsx';
import ArtBanner from '../components/ArtBanner.jsx';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const pad = (n) => String(n).padStart(2, '0');

export default function Calendar() {
  const today = new Date();
  const [ym, setYm] = useState({ y: today.getFullYear(), m: today.getMonth() + 1 });
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const month = `${ym.y}-${pad(ym.m)}`;

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    setData(null);
    // tzOffset lets the server group trades by the day on the user's own clock
    api
      .get(`/analytics/calendar?month=${month}&tzOffset=${new Date().getTimezoneOffset()}`, { signal: controller.signal })
      .then(setData)
      .catch((err) => {
        if (err?.name !== 'AbortError') setError(err);
      });
    return () => controller.abort();
  }, [month]);

  const move = (delta) => {
    const d = new Date(ym.y, ym.m - 1 + delta, 1);
    setYm({ y: d.getFullYear(), m: d.getMonth() + 1 });
  };

  // Build the grid: weeks start on Monday
  const daysInMonth = new Date(ym.y, ym.m, 0).getDate();
  const lead = (new Date(ym.y, ym.m - 1, 1).getDay() + 6) % 7;
  const cells = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  const byDate = Object.fromEntries((data?.days || []).map((d) => [d.date, d]));
  const title = new Date(ym.y, ym.m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  return (
    <div className="space-y-4">
      <ArtBanner
        image="/images/sunrise-bull-bear.jpg"
        badge="Trading Calendar"
        title="Daily P&L Horizon"
        subtitle="Track winning and losing sessions day by day in your local timezone."
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-semibold">{title}</h2>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => move(-1)} aria-label="Previous month">Previous</Button>
          <Button variant="secondary" onClick={() => setYm({ y: today.getFullYear(), m: today.getMonth() + 1 })}>This month</Button>
          <Button variant="secondary" onClick={() => move(1)} aria-label="Next month">Next</Button>
        </div>
      </div>

      <ErrorBanner message={error?.message} />

      {data && (
        <p className="text-sm">
          Net P&amp;L <strong className={pnlColor(data.netPnl)}>{money(data.netPnl)}</strong> from {data.tradeCount} closed
          trade{data.tradeCount === 1 ? '' : 's'}: {data.winningDays} winning day{data.winningDays === 1 ? '' : 's'},{' '}
          {data.losingDays} losing day{data.losingDays === 1 ? '' : 's'}.
        </p>
      )}

      <Panel>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] table-fixed border-collapse text-sm">
            <caption className="sr-only">Profit and loss per day for {title}</caption>
            <thead>
              <tr>{DAYS.map((d) => <th key={d} className="pb-2 text-left font-medium text-ink/70">{d}</th>)}</tr>
            </thead>
            <tbody>
              {weeks.map((week, wi) => (
                <tr key={wi}>
                  {week.map((day, di) => {
                    const dateStr = day ? `${month}-${pad(day)}` : null;
                    const info = dateStr ? byDate[dateStr] : null;
                    const tone = info ? (info.pnl > 0 ? 'bg-profit/15' : info.pnl < 0 ? 'bg-loss/15' : '') : '';
                    return (
                      <td key={di} className={`h-20 border border-rule align-top p-1.5 ${tone}`}>
                        {day && (
                          <>
                            <span className="text-xs text-ink/60">{day}</span>
                            {info && (
                              <Link
                                to={`/trades?from=${dateStr}&to=${dateStr}`}
                                className="mt-1 block rounded hover:underline focus-visible:underline"
                                title={`View trades on ${dateStr}`}
                              >
                                <span className={`block font-semibold ${pnlColor(info.pnl)}`}>{money(info.pnl)}</span>
                                <span className="text-xs text-ink/60">{info.trades} trade{info.trades === 1 ? '' : 's'}</span>
                              </Link>
                            )}
                          </>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-ink/60">Each trade counts on the day it was closed, using your device's time zone.</p>
      </Panel>
    </div>
  );
}
