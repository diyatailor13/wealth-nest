import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api.js';
import { formatRupees, getInitials } from '../format.js';

const COMPANY_TYPES = ['Private Limited', 'OPC Private Limited', 'LLP', 'Partnership', 'Other'];
const ROLES = ['Director', 'Shareholder', 'Partner', 'Other'];
const STATUSES = ['Active', 'Inactive'];

const createEmptyForm = (defaultMemberId = '') => ({
  name: '',
  type: 'Private Limited',
  pan: '',
  address: '',
  city: '',
  status: 'Active',
  members: [{ memberId: defaultMemberId, role: 'Director' }],
});

export default function CompaniesPage() {
  const [companies, setCompanies] = useState([]);
  const [familyMembers, setFamilyMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(createEmptyForm());
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const loadData = async () => {
    try {
      setLoadError('');
      const [coData, memData] = await Promise.all([
        apiFetch('/api/companies'),
        apiFetch('/api/members'),
      ]);
      const mems = memData.members || [];
      setCompanies(coData.companies || []);
      setFamilyMembers(mems);
      setForm((prev) => {
        if (prev.members.length === 1 && !prev.members[0].memberId && mems.length > 0) {
          return { ...prev, members: [{ memberId: mems[0].id, role: 'Director' }] };
        }
        return prev;
      });
    } catch (err) {
      setLoadError(err.message || 'Unable to load companies');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setForm(createEmptyForm(familyMembers[0]?.id || ''));
    setFormError('');
    setFieldErrors({});
  };

  const handleEdit = (company) => {
    setEditingId(company.id);
    setForm({
      name: company.name,
      type: company.type,
      pan: company.pan,
      address: company.address,
      city: company.city || '',
      status: company.status,
      members: company.members.map((m) => ({ memberId: m.memberId, role: m.role })),
    });
    setFormError('');
    setFieldErrors({});
  };

  const handleChange = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  const updateMemberRow = (idx, key, value) => {
    setForm((prev) => {
      const next = prev.members.map((row, i) => (i === idx ? { ...row, [key]: value } : row));
      return { ...prev, members: next };
    });
    if (fieldErrors.members) {
      setFieldErrors((prev) => ({ ...prev, members: undefined }));
    }
  };

  const addMemberRow = () => {
    setForm((prev) => ({
      ...prev,
      members: [...prev.members, { memberId: '', role: 'Director' }],
    }));
  };

  const removeMemberRow = (idx) => {
    setForm((prev) => ({
      ...prev,
      members: prev.members.filter((_, i) => i !== idx),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    setFieldErrors({});

    try {
      const payload = {
        ...form,
        pan: form.pan.toUpperCase().trim(),
      };
      if (editingId) {
        await apiFetch(`/api/companies/${editingId}`, { method: 'PUT', body: payload });
      } else {
        await apiFetch('/api/companies', { method: 'POST', body: payload });
      }
      resetForm();
      await loadData();
    } catch (err) {
      if (err.fields && Object.keys(err.fields).length > 0) {
        setFieldErrors(err.fields);
      } else {
        setFormError(err.message || 'Unable to save company');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-6xl">
      <h1 className="font-display text-3xl font-semibold text-ink">Companies</h1>
      <p className="text-sm text-muted mt-1">Companies that can hold an FD in their own name</p>

      <div className="mt-6 grid grid-cols-1 min-[900px]:grid-cols-[1fr_340px] gap-6 items-start">
        <div className="space-y-4">
          {loading ? (
            <div className="bg-card border border-border rounded-[var(--radius-card)] p-6 text-sm text-muted">
              Loading companies...
            </div>
          ) : loadError ? (
            <div className="bg-card border border-border rounded-[var(--radius-card)] p-6 text-sm text-red-700">
              {loadError}
            </div>
          ) : companies.length === 0 ? (
            <div className="bg-card border border-border rounded-[var(--radius-card)] p-6 text-sm text-muted">
              No companies yet. Add a company using the form.
            </div>
          ) : (
            companies.map((c) => (
              <div
                key={c.id}
                className="bg-card border border-border rounded-[var(--radius-card)] p-6"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="font-display text-xl font-semibold text-ink">{c.name}</h2>
                    {c.city && <p className="text-xs text-muted mt-0.5">{c.city}</p>}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={[
                        'inline-flex px-2.5 py-1 rounded-full text-xs font-medium',
                        c.status === 'Active' ? 'bg-[#E6F1ED] text-primary' : 'bg-page text-muted',
                      ].join(' ')}
                    >
                      {c.status}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleEdit(c)}
                      className="text-xs text-primary underline underline-offset-2 font-medium cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-xs text-muted">Type</p>
                    <p className="font-medium text-ink mt-0.5">{c.type}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted">PAN</p>
                    <p className="font-medium text-ink mt-0.5">{c.pan}</p>
                  </div>
                </div>

                <div className="mt-4 text-sm">
                  <p className="text-xs text-muted">Registered address</p>
                  <p className="text-ink mt-0.5">
                    {c.address}
                    {c.city ? `, ${c.city}` : ''}
                  </p>
                </div>

                <div className="mt-5">
                  <p className="text-xs text-muted mb-2">Linked family members</p>
                  <div className="space-y-2">
                    {c.members.map((m) => (
                      <div
                        key={m.memberId}
                        className="flex items-center justify-between bg-page rounded-[var(--radius-control)] px-3 py-2.5"
                      >
                        <div className="flex items-center gap-3">
                          <span className="w-8 h-8 rounded-full bg-primary text-white text-xs font-semibold flex items-center justify-center shrink-0">
                            {getInitials(m.name)}
                          </span>
                          <span className="text-sm font-medium text-ink">{m.name}</span>
                        </div>
                        <span className="text-xs text-muted">{m.role}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-border flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div>
                    <span className="text-muted">FDs in company&apos;s name </span>
                    <span className="font-semibold text-ink ml-2">
                      {c.fdCount} · {formatRupees(c.fdTotal)}
                    </span>
                  </div>
                  <Link
                    to={`/fds?companyId=${c.id}`}
                    className="text-primary font-medium underline underline-offset-2 text-xs"
                  >
                    View FDs →
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="bg-card border border-border rounded-[var(--radius-card)] p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-ink">
              {editingId ? 'Edit company' : 'Add company'}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs text-muted underline cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>

          <div>
            <label htmlFor="c-name" className="block text-xs font-medium text-muted mb-1.5">
              Company name
            </label>
            <input
              id="c-name"
              type="text"
              value={form.name}
              onChange={(e) => handleChange('name', e.target.value)}
              placeholder="Registered name"
              className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
            />
            {fieldErrors.name && <p className="mt-1 text-xs text-red-700">{fieldErrors.name}</p>}
          </div>

          <div>
            <label htmlFor="c-type" className="block text-xs font-medium text-muted mb-1.5">
              Type
            </label>
            <select
              id="c-type"
              value={form.type}
              onChange={(e) => handleChange('type', e.target.value)}
              className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
            >
              {COMPANY_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            {fieldErrors.type && <p className="mt-1 text-xs text-red-700">{fieldErrors.type}</p>}
          </div>

          <div>
            <label htmlFor="c-pan" className="block text-xs font-medium text-muted mb-1.5">
              PAN
            </label>
            <input
              id="c-pan"
              type="text"
              value={form.pan}
              onChange={(e) => handleChange('pan', e.target.value.toUpperCase())}
              placeholder="AAAAA9999A"
              className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink uppercase focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
            />
            {fieldErrors.pan && <p className="mt-1 text-xs text-red-700">{fieldErrors.pan}</p>}
          </div>

          <div>
            <label htmlFor="c-address" className="block text-xs font-medium text-muted mb-1.5">
              Registered address
            </label>
            <input
              id="c-address"
              type="text"
              value={form.address}
              onChange={(e) => handleChange('address', e.target.value)}
              placeholder="Street, area"
              className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
            />
            {fieldErrors.address && (
              <p className="mt-1 text-xs text-red-700">{fieldErrors.address}</p>
            )}
          </div>

          <div>
            <label htmlFor="c-city" className="block text-xs font-medium text-muted mb-1.5">
              City
            </label>
            <input
              id="c-city"
              type="text"
              value={form.city}
              onChange={(e) => handleChange('city', e.target.value)}
              placeholder="e.g. Mumbai"
              className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
            />
          </div>

          {editingId && (
            <div>
              <label htmlFor="c-status" className="block text-xs font-medium text-muted mb-1.5">
                Status
              </label>
              <select
                id="c-status"
                value={form.status}
                onChange={(e) => handleChange('status', e.target.value)}
                className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              {fieldErrors.status && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.status}</p>
              )}
            </div>
          )}

          <div>
            <p className="text-xs font-medium text-muted mb-1.5">Link family members</p>
            <div className="space-y-2">
              {form.members.map((row, idx) => (
                <div key={idx} className="flex gap-2 items-center">
                  <select
                    value={row.memberId}
                    onChange={(e) => updateMemberRow(idx, 'memberId', e.target.value)}
                    className="flex-1 min-w-0 min-h-[44px] px-2 bg-card border border-border rounded-[var(--radius-control)] text-xs text-ink"
                  >
                    <option value="">Select member</option>
                    {familyMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={row.role}
                    onChange={(e) => updateMemberRow(idx, 'role', e.target.value)}
                    className="w-28 min-h-[44px] px-2 bg-card border border-border rounded-[var(--radius-control)] text-xs text-ink"
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                  {form.members.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeMemberRow(idx)}
                      className="text-xs text-muted hover:text-red-700 px-1 cursor-pointer"
                      aria-label="Remove member"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={addMemberRow}
              className="mt-2 text-xs text-primary underline underline-offset-2 font-medium cursor-pointer"
            >
              + Link another member
            </button>
            {fieldErrors.members && (
              <p className="mt-1 text-xs text-red-700">{fieldErrors.members}</p>
            )}
          </div>

          {formError && (
            <div className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-[var(--radius-control)]">
              {formError}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[44px] bg-primary hover:bg-[#0B4A3E] text-white text-sm font-medium rounded-[var(--radius-control)] transition-colors disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Saving...' : editingId ? 'Update company' : 'Save company'}
          </button>
        </form>
      </div>
    </div>
  );
}
