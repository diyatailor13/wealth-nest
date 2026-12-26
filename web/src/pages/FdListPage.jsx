import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../api.js';
import { formatDate, formatRupees } from '../format.js';

const OWNERSHIP_TYPES = ['Individual', 'Joint', 'Company'];
const STATUSES = ['Active', 'Matured', 'Closed', 'All'];

const CHIP_STYLES = {
  Individual: 'bg-[#A9D3C4] text-ink',
  Joint: 'bg-[#4F9C86] text-white',
  Company: 'bg-[#0F5C4D] text-white',
};

function renderHolderCell(fd) {
  if (fd.ownershipType === 'Individual') {
    const primary = fd.holders[0]?.name || '—';
    return (
      <div>
        <div className="font-medium text-ink">{primary}</div>
        {fd.nominee?.name && (
          <div className="text-xs text-muted mt-0.5">Nominee: {fd.nominee.name}</div>
        )}
      </div>
    );
  }

  if (fd.ownershipType === 'Joint') {
    const primary = fd.holders[0]?.name || '—';
    const others = fd.holders
      .slice(1)
      .map((h) => h.name)
      .join(', ');
    const subParts = [];
    if (others) subParts.push(`with ${others}`);
    if (fd.nominee?.name) subParts.push(`Nominee: ${fd.nominee.name}`);

    return (
      <div>
        <div>
          <span className="font-medium text-ink">{primary}</span>{' '}
          <span className="text-muted text-xs">(primary)</span>
        </div>
        {subParts.length > 0 && (
          <div className="text-xs text-muted mt-0.5">{subParts.join(' · ')}</div>
        )}
      </div>
    );
  }

  const coName = fd.company?.name || '—';
  const linked = (fd.company?.members || []).map((m) => `${m.name} (${m.role})`).join(', ');
  return (
    <div>
      <div className="font-medium text-ink">{coName}</div>
      {linked && <div className="text-xs text-muted mt-0.5">Linked: {linked}</div>}
    </div>
  );
}

export default function FdListPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [members, setMembers] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [banks, setBanks] = useState([]);
  const [fds, setFds] = useState([]);
  const [totals, setTotals] = useState({ amount: '0', maturityValue: '0' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const filters = {
    memberId: searchParams.get('memberId') || '',
    companyId: searchParams.get('companyId') || '',
    bank: searchParams.get('bank') || '',
    ownershipType: searchParams.get('ownershipType') || '',
    status: searchParams.get('status') || 'Active',
  };

  useEffect(() => {
    Promise.all([apiFetch('/api/members'), apiFetch('/api/companies')])
      .then(([m, c]) => {
        setMembers(m.members || []);
        setCompanies(c.companies || []);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    const params = new URLSearchParams();
    if (filters.memberId) params.set('memberId', filters.memberId);
    if (filters.companyId) params.set('companyId', filters.companyId);
    if (filters.bank) params.set('bank', filters.bank);
    if (filters.ownershipType) params.set('ownershipType', filters.ownershipType);
    if (filters.status) params.set('status', filters.status);

    apiFetch(`/api/fds?${params.toString()}`)
      .then((data) => {
        if (!active) return;
        setFds(data.fds || []);
        setTotals(data.totals || { amount: '0', maturityValue: '0' });
        setBanks(data.banks || []);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to load fixed deposits');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filters.memberId, filters.companyId, filters.bank, filters.ownershipType, filters.status]);

  const setFilter = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value && !(key === 'status' && value === 'Active')) {
      next.set(key, value);
    } else if (key === 'status' && value === 'Active') {
      next.delete(key);
    } else {
      next.delete(key);
    }
    setSearchParams(next, { replace: true });
  };

  const subtitle = `${fds.length} ${fds.length === 1 ? 'FD' : 'FDs'} · ${
    filters.ownershipType || 'all ownership types'
  }`;

  return (
    <div className="max-w-6xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink">Fixed Deposits</h1>
          <p className="text-sm text-muted mt-1">{subtitle}</p>
        </div>
        <Link
          to="/fds/new"
          className="inline-flex items-center min-h-[44px] px-4 bg-primary hover:bg-[#0B4A3E] text-white text-sm font-medium rounded-[var(--radius-control)] transition-colors"
        >
          + Add FD
        </Link>
      </div>

      {/* Filters */}
      <div className="mt-6 bg-card border border-border rounded-[var(--radius-card)] p-4 grid grid-cols-1 sm:grid-cols-2 min-[900px]:grid-cols-5 gap-3">
        <div>
          <label htmlFor="f-member" className="block text-xs text-muted mb-1">
            Member
          </label>
          <select
            id="f-member"
            value={filters.memberId}
            onChange={(e) => setFilter('memberId', e.target.value)}
            className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink"
          >
            <option value="">All members</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="f-company" className="block text-xs text-muted mb-1">
            Company
          </label>
          <select
            id="f-company"
            value={filters.companyId}
            onChange={(e) => setFilter('companyId', e.target.value)}
            className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink"
          >
            <option value="">All companies</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="f-bank" className="block text-xs text-muted mb-1">
            Bank
          </label>
          <select
            id="f-bank"
            value={filters.bank}
            onChange={(e) => setFilter('bank', e.target.value)}
            className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink"
          >
            <option value="">All banks</option>
            {banks.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="f-type" className="block text-xs text-muted mb-1">
            Ownership type
          </label>
          <select
            id="f-type"
            value={filters.ownershipType}
            onChange={(e) => setFilter('ownershipType', e.target.value)}
            className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink"
          >
            <option value="">All types</option>
            {OWNERSHIP_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="f-status" className="block text-xs text-muted mb-1">
            Status
          </label>
          <select
            id="f-status"
            value={filters.status}
            onChange={(e) => setFilter('status', e.target.value)}
            className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink"
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s === 'All' ? 'All statuses' : s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="mt-5 bg-card border border-border rounded-[var(--radius-card)] overflow-hidden">
        {loading ? (
          <p className="p-6 text-sm text-muted">Loading fixed deposits...</p>
        ) : error ? (
          <p className="p-6 text-sm text-red-700">{error}</p>
        ) : fds.length === 0 ? (
          <p className="p-6 text-sm text-muted">No fixed deposits match the selected filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-border text-xs text-muted">
                  <th className="py-3.5 px-4 font-medium">FD</th>
                  <th className="py-3.5 px-4 font-medium">Holder</th>
                  <th className="py-3.5 px-4 font-medium">Ownership</th>
                  <th className="py-3.5 px-4 font-medium">Bank</th>
                  <th className="py-3.5 px-4 font-medium text-right">Amount</th>
                  <th className="py-3.5 px-4 font-medium text-right">Rate</th>
                  <th className="py-3.5 px-4 font-medium">Matures</th>
                  <th className="py-3.5 px-4 font-medium text-right">Maturity value</th>
                  <th className="py-3.5 px-4 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {fds.map((fd) => (
                  <tr key={fd.id} className="border-b border-border">
                    <td className="py-4 px-4 whitespace-nowrap">
                      <Link
                        to={`/fds/${fd.id}/edit`}
                        className="text-primary underline underline-offset-2 font-medium"
                      >
                        {fd.label}
                      </Link>
                    </td>
                    <td className="py-4 px-4 min-w-[200px]">{renderHolderCell(fd)}</td>
                    <td className="py-4 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2.5 py-1 rounded-full text-xs font-medium ${
                          CHIP_STYLES[fd.ownershipType] || 'bg-page text-ink'
                        }`}
                      >
                        {fd.ownershipType}
                      </span>
                    </td>
                    <td className="py-4 px-4 text-ink whitespace-nowrap">{fd.bank}</td>
                    <td className="py-4 px-4 text-right font-medium text-ink whitespace-nowrap">
                      {formatRupees(fd.amount)}
                    </td>
                    <td className="py-4 px-4 text-right text-ink whitespace-nowrap">
                      {Number(fd.interestRate).toFixed(2)}%
                    </td>
                    <td className="py-4 px-4 text-ink whitespace-nowrap">
                      {formatDate(fd.maturityDate)}
                    </td>
                    <td className="py-4 px-4 text-right font-medium text-ink whitespace-nowrap">
                      {formatRupees(fd.maturityValue)}
                    </td>
                    <td className="py-4 px-4 text-ink whitespace-nowrap">{fd.status}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-page/50 font-semibold text-ink">
                  <td className="py-3.5 px-4" colSpan={4}>
                    Total
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    {formatRupees(totals.amount)}
                  </td>
                  <td colSpan={2} />
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    {formatRupees(totals.maturityValue)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      <p className="mt-3 text-xs text-muted">
        Each FD appears once. Joint FDs list the primary holder first; company FDs show linked
        members for reference only.
      </p>
    </div>
  );
}
