import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { formatDate, formatRupees } from '../format.js';

const TYPE_COLORS = {
  Company: '#0F5C4D',
  Joint: '#4F9C86',
  Individual: '#A9D3C4',
};

export default function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    apiFetch('/api/dashboard')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to load dashboard');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <p className="text-sm text-muted">Loading dashboard...</p>;
  }

  if (error || !data) {
    return <p className="text-sm text-red-700">{error || 'Unable to load dashboard'}</p>;
  }

  const maxHolderAmount = Math.max(...data.byHolder.map((h) => Number(h.amount)), 1);
  const positiveHolders = data.byHolder.filter((h) => Number(h.amount) > 0);
  const zeroHolders = data.byHolder.filter((h) => Number(h.amount) === 0);

  return (
    <div className="max-w-6xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink">Dashboard</h1>
          <p className="text-sm text-muted mt-1">
            {user?.name} · active FDs as of {formatDate(data.asOfDate)}
          </p>
        </div>
        <Link
          to="/fds/new"
          className="inline-flex items-center min-h-[44px] px-4 bg-primary hover:bg-[#0B4A3E] text-white text-sm font-medium rounded-[var(--radius-control)] transition-colors"
        >
          + Add FD
        </Link>
      </div>

      {/* KPI cards */}
      <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 min-[900px]:grid-cols-4 gap-4">
        <div className="bg-card border border-border rounded-[var(--radius-card)] p-5">
          <p className="text-xs text-muted">Active FDs</p>
          <p className="font-display text-3xl font-bold text-ink mt-1">{data.activeCount}</p>
        </div>
        <div className="bg-card border border-border rounded-[var(--radius-card)] p-5">
          <p className="text-xs text-muted">Total principal</p>
          <p className="font-display text-3xl font-bold text-ink mt-1">
            {formatRupees(data.totalPrincipal)}
          </p>
        </div>
        <div className="bg-card border border-border rounded-[var(--radius-card)] p-5">
          <p className="text-xs text-muted">Expected interest</p>
          <p className="font-display text-3xl font-bold text-primary mt-1">
            {formatRupees(data.expectedInterest)}
          </p>
        </div>
        <div className="bg-card border border-border rounded-[var(--radius-card)] p-5">
          <p className="text-xs text-muted">Maturity value</p>
          <p className="font-display text-3xl font-bold text-ink mt-1">
            {formatRupees(data.maturityValue)}
          </p>
        </div>
      </div>

      {/* Breakdown row */}
      <div className="mt-5 grid grid-cols-1 min-[900px]:grid-cols-2 gap-4">
        {/* By ownership type */}
        <section className="bg-card border border-border rounded-[var(--radius-card)] p-5">
          <h2 className="text-sm font-semibold text-ink">By ownership type</h2>
          <p className="text-xs text-muted mt-0.5">
            Share of {formatRupees(data.totalPrincipal)} principal
          </p>

          <div className="mt-4 h-7 rounded-[6px] overflow-hidden flex bg-page gap-[2px]">
            {data.byOwnership.map((item) =>
              item.percent > 0 ? (
                <div
                  key={item.type}
                  style={{
                    width: `${item.percent}%`,
                    backgroundColor: TYPE_COLORS[item.type],
                  }}
                  title={`${item.type}: ${item.percent}%`}
                />
              ) : null
            )}
          </div>

          <div className="mt-4 space-y-2.5 text-sm">
            {data.byOwnership.map((item) => (
              <div key={item.type} className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                    style={{ backgroundColor: TYPE_COLORS[item.type] }}
                  />
                  <span className="text-ink">{item.type}</span>
                </div>
                <div className="flex items-center gap-4 tabular-nums">
                  <span className="font-medium text-ink">{formatRupees(item.amount)}</span>
                  <span className="text-xs text-muted w-10 text-right">{item.percent}%</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* By holder */}
        <section className="bg-card border border-border rounded-[var(--radius-card)] p-5">
          <h2 className="text-sm font-semibold text-ink">By holder</h2>
          <p className="text-xs text-muted mt-0.5">
            Each FD counted once: joint under primary holder, company under the company
          </p>

          <div className="mt-4 space-y-3.5">
            {positiveHolders.map((h) => {
              const pct = (Number(h.amount) / maxHolderAmount) * 100;
              const barColor = h.type === 'Company' ? '#0F5C4D' : '#4F9C86';
              return (
                <div key={`${h.type}-${h.id}`}>
                  <div className="flex items-baseline justify-between gap-2 text-sm mb-1">
                    <span className="font-medium text-ink truncate">
                      {h.name}
                      {h.type === 'Company' && (
                        <span className="text-xs font-normal text-muted ml-1.5">company</span>
                      )}
                    </span>
                    <span className="font-medium text-ink tabular-nums whitespace-nowrap">
                      {formatRupees(h.amount)}
                    </span>
                  </div>
                  <div className="h-2 bg-page rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${pct}%`, backgroundColor: barColor }}
                    />
                  </div>
                </div>
              );
            })}

            {positiveHolders.length === 0 && (
              <p className="text-sm text-muted">No active FDs yet.</p>
            )}

            {zeroHolders.length > 0 && (
              <div className="pt-2 border-t border-border flex items-baseline justify-between gap-2 text-xs text-muted">
                <span className="truncate">{zeroHolders.map((h) => h.name).join(', ')}</span>
                <span className="whitespace-nowrap">
                  ₹0{zeroHolders.some((h) => h.isNomineeOnly) ? ' · nominees only' : ''}
                </span>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Upcoming maturities */}
      <section className="mt-5 bg-card border border-border rounded-[var(--radius-card)] overflow-hidden">
        <div className="p-5 pb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">Upcoming maturities</h2>
          <span className="text-xs text-muted">
            {data.maturingInNext30Days === 0
              ? 'None in the next 30 days'
              : `${data.maturingInNext30Days} in the next 30 days`}
          </span>
        </div>

        {data.upcomingMaturities.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-muted">No active FDs to show.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-border text-xs text-muted">
                  <th className="py-3 px-5 font-medium">Matures</th>
                  <th className="py-3 px-5 font-medium">FD</th>
                  <th className="py-3 px-5 font-medium">Holder</th>
                  <th className="py-3 px-5 font-medium">Bank</th>
                  <th className="py-3 px-5 font-medium text-right">Maturity value</th>
                </tr>
              </thead>
              <tbody>
                {data.upcomingMaturities.map((item) => (
                  <tr key={item.id} className="border-b border-border last:border-b-0">
                    <td className="py-3.5 px-5 text-ink whitespace-nowrap">
                      {formatDate(item.maturityDate)}
                    </td>
                    <td className="py-3.5 px-5 text-ink whitespace-nowrap">
                      <Link
                        to={`/fds/${item.id}/edit`}
                        className="hover:text-primary hover:underline"
                      >
                        {item.label}
                      </Link>
                    </td>
                    <td className="py-3.5 px-5 text-ink">{item.holder}</td>
                    <td className="py-3.5 px-5 text-ink whitespace-nowrap">{item.bank}</td>
                    <td className="py-3.5 px-5 text-right font-medium text-ink whitespace-nowrap">
                      {formatRupees(item.maturityValue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
