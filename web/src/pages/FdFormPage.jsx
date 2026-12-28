import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { apiFetch } from '../api.js';
import { formatDate, formatIndianInput, formatRupees } from '../format.js';

const OWNERSHIP_OPTIONS = [
  { value: 'Individual', title: 'Individual', desc: 'One member' },
  { value: 'Joint', title: 'Joint', desc: 'Two or more members' },
  { value: 'Company', title: 'Company', desc: 'Held by a company' },
];

const STATUS_OPTIONS = ['Active', 'Matured', 'Closed'];

const DEFAULT_FORM = {
  ownershipType: 'Individual',
  holders: [''],
  companyId: '',
  bank: '',
  fdNumber: '',
  amount: '',
  bookingDate: '',
  tenureYears: '1',
  tenureMonths: '0',
  interestRate: '',
  interestType: 'Cumulative',
  status: 'Active',
  remarks: '',
  nomineeName: '',
  nomineeRelationship: '',
};

export default function FdFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [members, setMembers] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(DEFAULT_FORM);

  const [calc, setCalc] = useState(null);
  const [calcError, setCalcError] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const requests = [apiFetch('/api/members'), apiFetch('/api/companies')];
        if (isEdit) requests.push(apiFetch(`/api/fds/${id}`));
        const [memData, coData, fdData] = await Promise.all(requests);
        if (!active) return;

        setMembers(memData.members || []);
        setCompanies(coData.companies || []);

        if (fdData?.fd) {
          const fd = fdData.fd;
          setForm({
            ownershipType: fd.ownershipType,
            holders: fd.ownershipType === 'Company' ? [] : fd.holders.map((h) => h.memberId),
            companyId: fd.companyId || '',
            bank: fd.bank,
            fdNumber: fd.fdNumber,
            amount: formatIndianInput(fd.amount),
            bookingDate: fd.bookingDate,
            tenureYears: String(fd.tenureYears),
            tenureMonths: String(fd.tenureMonths),
            interestRate: String(fd.interestRate),
            interestType: fd.interestType,
            status: fd.status,
            remarks: fd.remarks || '',
            nomineeName: fd.nominee?.name || '',
            nomineeRelationship: fd.nominee?.relationship || '',
          });
          setCalc({
            maturityDate: fd.maturityDate,
            expectedInterest: fd.expectedInterest,
            maturityValue: fd.maturityValue,
            formula:
              fd.interestType === 'Cumulative'
                ? 'Compounded quarterly: A = P(1 + r/400)^(4t).'
                : 'Simple interest: I = P × r ÷ 100 × t.',
          });
        }
      } catch (err) {
        if (active) setFormError(err.message || 'Unable to load form data');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id, isEdit]);

  // Debounced live calculation from the server
  useEffect(() => {
    const cleanAmount = form.amount.replace(/,/g, '').trim();
    if (!cleanAmount || !form.interestRate || !form.bookingDate) {
      setCalc(null);
      setCalcError('');
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch('/api/fds/calculate', {
          method: 'POST',
          body: {
            amount: cleanAmount,
            interestRate: form.interestRate,
            tenureYears: Number(form.tenureYears || 0),
            tenureMonths: Number(form.tenureMonths || 0),
            interestType: form.interestType,
            bookingDate: form.bookingDate,
          },
        });
        setCalc(res);
        setCalcError('');
      } catch (err) {
        setCalc(null);
        setCalcError(err.fields ? Object.values(err.fields)[0] : '');
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [
    form.amount,
    form.interestRate,
    form.tenureYears,
    form.tenureMonths,
    form.interestType,
    form.bookingDate,
  ]);

  const activeMembers = isEdit ? members : members.filter((m) => m.status === 'Active');
  const activeCompanies = isEdit ? companies : companies.filter((c) => c.status === 'Active');
  const selectedCompany = companies.find((c) => c.id === form.companyId);

  const handleField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  const handleOwnershipChange = (nextType) => {
    if (nextType === form.ownershipType) return;
    setForm((prev) => ({
      ...prev,
      ownershipType: nextType,
      holders: nextType === 'Individual' ? [''] : nextType === 'Joint' ? ['', ''] : [],
      companyId: '',
      nomineeName: '',
      nomineeRelationship: '',
    }));
    setFieldErrors((prev) => ({
      ...prev,
      holders: undefined,
      companyId: undefined,
      nominee: undefined,
    }));
  };

  const updateHolder = (idx, memberId) => {
    setForm((prev) => ({
      ...prev,
      holders: prev.holders.map((h, i) => (i === idx ? memberId : h)),
    }));
    if (fieldErrors.holders) {
      setFieldErrors((prev) => ({ ...prev, holders: undefined }));
    }
  };

  const addHolder = () => {
    setForm((prev) => ({ ...prev, holders: [...prev.holders, ''] }));
  };

  const removeHolder = (idx) => {
    setForm((prev) => ({
      ...prev,
      holders: prev.holders.filter((_, i) => i !== idx),
    }));
  };

  const moveHolder = (idx, dir) => {
    setForm((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.holders.length) return prev;
      const next = [...prev.holders];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, holders: next };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    setFieldErrors({});

    const payload = {
      ownershipType: form.ownershipType,
      holders:
        form.ownershipType === 'Company'
          ? []
          : form.holders.filter(Boolean).map((memberId) => ({ memberId })),
      companyId: form.ownershipType === 'Company' ? form.companyId : null,
      bank: form.bank,
      fdNumber: form.fdNumber,
      amount: form.amount.replace(/,/g, ''),
      bookingDate: form.bookingDate,
      tenureYears: Number(form.tenureYears || 0),
      tenureMonths: Number(form.tenureMonths || 0),
      interestRate: form.interestRate,
      interestType: form.interestType,
      status: form.status,
      remarks: form.remarks,
      nominee:
        form.ownershipType === 'Company' || (!form.nomineeName && !form.nomineeRelationship)
          ? null
          : { name: form.nomineeName, relationship: form.nomineeRelationship },
    };

    try {
      if (isEdit) {
        await apiFetch(`/api/fds/${id}`, { method: 'PUT', body: payload });
      } else {
        await apiFetch('/api/fds', { method: 'POST', body: payload });
      }
      navigate('/fds');
    } catch (err) {
      if (err.fields && Object.keys(err.fields).length > 0) {
        setFieldErrors(err.fields);
      } else {
        setFormError(err.message || 'Unable to save fixed deposit');
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <p className="text-sm text-muted">Loading...</p>;
  }

  return (
    <div className="max-w-6xl">
      <h1 className="font-display text-3xl font-semibold text-ink">
        {isEdit ? 'Edit Fixed Deposit' : 'Add Fixed Deposit'}
      </h1>
      <p className="text-sm text-muted mt-1">
        Pick the ownership type first; the holder section changes to match
      </p>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="mt-6 grid grid-cols-1 min-[900px]:grid-cols-[1fr_290px] gap-6 items-start"
      >
        <div className="space-y-5">
          {/* Ownership type */}
          <section className="bg-card border border-border rounded-[var(--radius-card)] p-5">
            <h2 className="text-sm font-semibold text-ink mb-3">Ownership type</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {OWNERSHIP_OPTIONS.map((opt) => {
                const selected = form.ownershipType === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleOwnershipChange(opt.value)}
                    className={[
                      'text-left p-3.5 rounded-[var(--radius-control)] border transition-colors cursor-pointer min-h-[64px]',
                      selected
                        ? 'bg-primary border-primary text-white'
                        : 'bg-card border-border text-ink hover:bg-page',
                    ].join(' ')}
                  >
                    <div className="text-sm font-semibold">{opt.title}</div>
                    <div className={selected ? 'text-xs text-white/80' : 'text-xs text-muted'}>
                      {opt.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Holder */}
          <section className="bg-card border border-border rounded-[var(--radius-card)] p-5">
            <h2 className="text-sm font-semibold text-ink mb-3">Holder</h2>

            {form.ownershipType === 'Individual' && (
              <div>
                <label htmlFor="ind-holder" className="block text-xs font-medium text-muted mb-1.5">
                  Family member
                </label>
                <select
                  id="ind-holder"
                  value={form.holders[0] || ''}
                  onChange={(e) => updateHolder(0, e.target.value)}
                  className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink"
                >
                  <option value="">Select a member</option>
                  {activeMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
                <p className="mt-2 text-xs text-muted">
                  Exactly one holder. Inactive members are not listed.
                </p>
              </div>
            )}

            {form.ownershipType === 'Joint' && (
              <div className="space-y-2.5">
                {form.holders.map((memberId, idx) => (
                  <div key={idx} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                    <select
                      value={memberId}
                      onChange={(e) => updateHolder(idx, e.target.value)}
                      className="flex-1 min-w-[160px] min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink"
                    >
                      <option value="">Select holder {idx + 1}</option>
                      {activeMembers.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                    {idx === 0 && (
                      <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-[#E6F1ED] text-primary whitespace-nowrap">
                        Primary holder
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => moveHolder(idx, -1)}
                      disabled={idx === 0}
                      className="min-h-[36px] px-2 border border-border rounded-[var(--radius-control)] text-xs disabled:opacity-40 cursor-pointer"
                      aria-label="Move up"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => moveHolder(idx, 1)}
                      disabled={idx === form.holders.length - 1}
                      className="min-h-[36px] px-2 border border-border rounded-[var(--radius-control)] text-xs disabled:opacity-40 cursor-pointer"
                      aria-label="Move down"
                    >
                      ↓
                    </button>
                    {form.holders.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeHolder(idx)}
                        className="text-xs text-muted hover:text-red-700 px-2 cursor-pointer"
                        aria-label="Remove holder"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  onClick={addHolder}
                  className="text-xs text-primary underline underline-offset-2 font-medium cursor-pointer"
                >
                  + Add holder
                </button>
              </div>
            )}

            {form.ownershipType === 'Company' && (
              <div>
                <label htmlFor="co-holder" className="block text-xs font-medium text-muted mb-1.5">
                  Company
                </label>
                <select
                  id="co-holder"
                  value={form.companyId}
                  onChange={(e) => handleField('companyId', e.target.value)}
                  className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink"
                >
                  <option value="">Select a company</option>
                  {activeCompanies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {selectedCompany && (
                  <div className="mt-3 p-3 bg-page border border-border rounded-[var(--radius-control)] text-xs">
                    <p className="font-medium text-muted mb-1.5">Linked members (reference only)</p>
                    <ul className="space-y-1 text-ink">
                      {selectedCompany.members.map((m) => (
                        <li key={m.memberId}>
                          {m.name} — <span className="text-muted">{m.role}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {fieldErrors.holders && (
              <p className="mt-2 text-xs text-red-700">{fieldErrors.holders}</p>
            )}
            {fieldErrors.companyId && (
              <p className="mt-2 text-xs text-red-700">{fieldErrors.companyId}</p>
            )}
          </section>

          {/* Deposit details */}
          <section className="bg-card border border-border rounded-[var(--radius-card)] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-ink">Deposit details</h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="fd-bank" className="block text-xs font-medium text-muted mb-1.5">
                  Bank
                </label>
                <input
                  id="fd-bank"
                  type="text"
                  value={form.bank}
                  onChange={(e) => handleField('bank', e.target.value)}
                  placeholder="SBI"
                  className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink"
                />
                {fieldErrors.bank && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.bank}</p>
                )}
              </div>

              <div>
                <label htmlFor="fd-num" className="block text-xs font-medium text-muted mb-1.5">
                  FD number
                </label>
                <input
                  id="fd-num"
                  type="text"
                  value={form.fdNumber}
                  onChange={(e) => handleField('fdNumber', e.target.value)}
                  placeholder="e.g. SBI-0001"
                  className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink"
                />
                {fieldErrors.fdNumber && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.fdNumber}</p>
                )}
              </div>

              <div>
                <label htmlFor="fd-amount" className="block text-xs font-medium text-muted mb-1.5">
                  Amount (₹)
                </label>
                <input
                  id="fd-amount"
                  type="text"
                  inputMode="decimal"
                  value={form.amount}
                  onChange={(e) => handleField('amount', formatIndianInput(e.target.value))}
                  placeholder="5,00,000"
                  className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink"
                />
                {fieldErrors.amount && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.amount}</p>
                )}
              </div>

              <div>
                <label htmlFor="fd-date" className="block text-xs font-medium text-muted mb-1.5">
                  Booking date
                </label>
                <input
                  id="fd-date"
                  type="date"
                  value={form.bookingDate}
                  onChange={(e) => handleField('bookingDate', e.target.value)}
                  className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink"
                />
                {fieldErrors.bookingDate && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.bookingDate}</p>
                )}
              </div>

              <div>
                <label htmlFor="fd-years" className="block text-xs font-medium text-muted mb-1.5">
                  Tenure – years
                </label>
                <input
                  id="fd-years"
                  type="number"
                  min="0"
                  step="1"
                  value={form.tenureYears}
                  onChange={(e) => handleField('tenureYears', e.target.value)}
                  className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink"
                />
                {fieldErrors.tenureYears && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.tenureYears}</p>
                )}
              </div>

              <div>
                <label htmlFor="fd-months" className="block text-xs font-medium text-muted mb-1.5">
                  Tenure – months
                </label>
                <input
                  id="fd-months"
                  type="number"
                  min="0"
                  max="11"
                  step="1"
                  value={form.tenureMonths}
                  onChange={(e) => handleField('tenureMonths', e.target.value)}
                  className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink"
                />
                {fieldErrors.tenureMonths && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.tenureMonths}</p>
                )}
              </div>

              <div>
                <label htmlFor="fd-rate" className="block text-xs font-medium text-muted mb-1.5">
                  Interest rate (% p.a.)
                </label>
                <input
                  id="fd-rate"
                  type="text"
                  inputMode="decimal"
                  value={form.interestRate}
                  onChange={(e) => handleField('interestRate', e.target.value)}
                  placeholder="7.00"
                  className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink"
                />
                {fieldErrors.interestRate && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.interestRate}</p>
                )}
              </div>

              <div>
                <label htmlFor="fd-itype" className="block text-xs font-medium text-muted mb-1.5">
                  Interest type
                </label>
                <select
                  id="fd-itype"
                  value={form.interestType}
                  onChange={(e) => handleField('interestType', e.target.value)}
                  className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink"
                >
                  <option value="Cumulative">Cumulative (quarterly)</option>
                  <option value="Non-cumulative">Non-cumulative</option>
                </select>
                {fieldErrors.interestType && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.interestType}</p>
                )}
              </div>

              <div>
                <label htmlFor="fd-status" className="block text-xs font-medium text-muted mb-1.5">
                  Status
                </label>
                <select
                  id="fd-status"
                  value={form.status}
                  onChange={(e) => handleField('status', e.target.value)}
                  className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink"
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                {fieldErrors.status && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.status}</p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="fd-remarks" className="block text-xs font-medium text-muted mb-1.5">
                Remarks
              </label>
              <input
                id="fd-remarks"
                type="text"
                maxLength={500}
                value={form.remarks}
                onChange={(e) => handleField('remarks', e.target.value)}
                placeholder="Optional"
                className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink"
              />
              {fieldErrors.remarks && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.remarks}</p>
              )}
            </div>
          </section>

          {/* Nominee */}
          <section className="bg-card border border-border rounded-[var(--radius-card)] p-5">
            <h2 className="text-sm font-semibold text-ink">
              Nominee <span className="font-normal text-muted text-xs">optional</span>
            </h2>
            {form.ownershipType === 'Company' ? (
              <p className="mt-2 text-xs text-muted">Not used for company FDs</p>
            ) : (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="nom-name" className="block text-xs font-medium text-muted mb-1.5">
                    Nominee name
                  </label>
                  <input
                    id="nom-name"
                    type="text"
                    value={form.nomineeName}
                    onChange={(e) => handleField('nomineeName', e.target.value)}
                    placeholder="e.g.Name Surname"
                    className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink"
                  />
                </div>
                <div>
                  <label htmlFor="nom-rel" className="block text-xs font-medium text-muted mb-1.5">
                    Relationship
                  </label>
                  <input
                    id="nom-rel"
                    type="text"
                    value={form.nomineeRelationship}
                    onChange={(e) => handleField('nomineeRelationship', e.target.value)}
                    placeholder="e.g. Son"
                    className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink"
                  />
                </div>
              </div>
            )}
            {fieldErrors.nominee && (
              <p className="mt-2 text-xs text-red-700">{fieldErrors.nominee}</p>
            )}
          </section>
        </div>

        {/* Calculated panel */}
        <aside className="bg-card border border-border rounded-[var(--radius-card)] p-5 min-[900px]:sticky min-[900px]:top-6">
          <h2 className="text-sm font-semibold text-ink">Calculated</h2>

          <div className="mt-4 space-y-4">
            <div>
              <p className="text-xs text-muted">Maturity date</p>
              <p className="font-display text-lg font-semibold text-ink mt-0.5">
                {calc ? formatDate(calc.maturityDate) : '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted">Expected interest</p>
              <p className="font-display text-2xl font-bold text-primary mt-0.5">
                {calc ? formatRupees(calc.expectedInterest) : '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted">Maturity value</p>
              <p className="font-display text-2xl font-bold text-ink mt-0.5">
                {calc ? formatRupees(calc.maturityValue) : '—'}
              </p>
            </div>
          </div>

          <p className="mt-4 pt-4 border-t border-border text-xs text-muted">
            {calc?.formula ||
              calcError ||
              'Enter amount, booking date, tenure, and rate to calculate.'}
          </p>

          {formError && (
            <div className="mt-3 p-2.5 text-xs text-red-800 bg-red-50 border border-red-200 rounded-[var(--radius-control)]">
              {formError}
            </div>
          )}

          <div className="mt-5 space-y-2.5">
            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[44px] bg-primary hover:bg-[#0B4A3E] text-white text-sm font-medium rounded-[var(--radius-control)] transition-colors disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save FD'}
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="w-full min-h-[44px] bg-card border border-border hover:bg-page text-ink text-sm font-medium rounded-[var(--radius-control)] transition-colors cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </aside>
      </form>
    </div>
  );
}
