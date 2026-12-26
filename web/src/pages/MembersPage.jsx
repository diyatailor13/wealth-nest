import { useEffect, useState } from 'react';
import { apiFetch } from '../api.js';
import { formatDate, formatRupees } from '../format.js';

const RELATIONSHIPS = ['Self', 'Spouse', 'Son', 'Daughter', 'Parent', 'Sibling', 'Other'];
const STATUSES = ['Active', 'Inactive'];

const EMPTY_FORM = {
  name: '',
  relationship: 'Son',
  dob: '',
  phone: '',
  email: '',
  status: 'Active',
};

function renderFdsHeld(member) {
  if (member.fdCount > 0) {
    return `${member.fdCount} · ${formatRupees(member.fdTotal)}`;
  }
  if (member.nomineeOn?.length > 0) {
    return `Nominee on ${member.nomineeOn.join(', ')}`;
  }
  return '0 · ₹0';
}

export default function MembersPage() {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const loadMembers = async () => {
    try {
      setLoadError('');
      const data = await apiFetch('/api/members');
      setMembers(data.members || []);
    } catch (err) {
      setLoadError(err.message || 'Unable to load family members');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMembers();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setFieldErrors({});
  };

  const handleEdit = (member) => {
    setEditingId(member.id);
    setForm({
      name: member.name,
      relationship: member.relationship,
      dob: member.dob,
      phone: member.phone || '',
      email: member.email || '',
      status: member.status,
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    setFieldErrors({});

    try {
      if (editingId) {
        await apiFetch(`/api/members/${editingId}`, { method: 'PUT', body: form });
      } else {
        await apiFetch('/api/members', { method: 'POST', body: form });
      }
      resetForm();
      await loadMembers();
    } catch (err) {
      if (err.fields && Object.keys(err.fields).length > 0) {
        setFieldErrors(err.fields);
      } else {
        setFormError(err.message || 'Unable to save member');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-6xl">
      <h1 className="font-display text-3xl font-semibold text-ink">Family members</h1>
      <p className="text-sm text-muted mt-1">People who can hold an FD or be a nominee</p>

      <div className="mt-6 grid grid-cols-1 min-[900px]:grid-cols-[1fr_320px] gap-6 items-start">
        <div className="bg-card border border-border rounded-[var(--radius-card)] overflow-hidden">
          {loading ? (
            <p className="p-6 text-sm text-muted">Loading family members...</p>
          ) : loadError ? (
            <p className="p-6 text-sm text-red-700">{loadError}</p>
          ) : members.length === 0 ? (
            <p className="p-6 text-sm text-muted">
              No family members yet. Add your first member using the form.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-border text-xs text-muted">
                    <th className="py-3.5 px-4 font-medium">Name</th>
                    <th className="py-3.5 px-4 font-medium">Relationship</th>
                    <th className="py-3.5 px-4 font-medium">Date of birth</th>
                    <th className="py-3.5 px-4 font-medium">FDs held</th>
                    <th className="py-3.5 px-4 font-medium">Status</th>
                    <th className="py-3.5 px-4 font-medium" aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {members.map((m) => (
                    <tr key={m.id} className="border-b border-border last:border-b-0">
                      <td className="py-4 px-4 font-medium text-ink whitespace-nowrap">{m.name}</td>
                      <td className="py-4 px-4 text-ink whitespace-nowrap">{m.relationship}</td>
                      <td className="py-4 px-4 text-muted whitespace-nowrap">
                        {formatDate(m.dob)}
                      </td>
                      <td className="py-4 px-4 text-ink whitespace-nowrap">{renderFdsHeld(m)}</td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <span
                          className={[
                            'inline-flex px-2.5 py-1 rounded-full text-xs font-medium',
                            m.status === 'Active'
                              ? 'bg-[#E6F1ED] text-primary'
                              : 'bg-page text-muted',
                          ].join(' ')}
                        >
                          {m.status}
                        </span>
                      </td>
                      <td className="py-4 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleEdit(m)}
                          className="text-primary underline underline-offset-2 text-xs font-medium cursor-pointer"
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="bg-card border border-border rounded-[var(--radius-card)] p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-ink">
              {editingId ? 'Edit family member' : 'Add family member'}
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
            <label htmlFor="m-name" className="block text-xs font-medium text-muted mb-1.5">
              Full name
            </label>
            <input
              id="m-name"
              type="text"
              value={form.name}
              onChange={(e) => handleChange('name', e.target.value)}
              placeholder="e.g. Manan Shah"
              className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
            />
            {fieldErrors.name && <p className="mt-1 text-xs text-red-700">{fieldErrors.name}</p>}
          </div>

          <div>
            <label htmlFor="m-rel" className="block text-xs font-medium text-muted mb-1.5">
              Relationship to you
            </label>
            <select
              id="m-rel"
              value={form.relationship}
              onChange={(e) => handleChange('relationship', e.target.value)}
              className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
            >
              {RELATIONSHIPS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            {fieldErrors.relationship && (
              <p className="mt-1 text-xs text-red-700">{fieldErrors.relationship}</p>
            )}
          </div>

          <div>
            <label htmlFor="m-dob" className="block text-xs font-medium text-muted mb-1.5">
              Date of birth
            </label>
            <input
              id="m-dob"
              type="date"
              value={form.dob}
              onChange={(e) => handleChange('dob', e.target.value)}
              className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
            />
            {fieldErrors.dob && <p className="mt-1 text-xs text-red-700">{fieldErrors.dob}</p>}
          </div>

          <div>
            <label htmlFor="m-phone" className="block text-xs font-medium text-muted mb-1.5">
              Phone (optional)
            </label>
            <input
              id="m-phone"
              type="text"
              inputMode="numeric"
              value={form.phone}
              onChange={(e) => handleChange('phone', e.target.value)}
              placeholder="10-digit mobile"
              className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
            />
            {fieldErrors.phone && <p className="mt-1 text-xs text-red-700">{fieldErrors.phone}</p>}
          </div>

          <div>
            <label htmlFor="m-email" className="block text-xs font-medium text-muted mb-1.5">
              Email (optional)
            </label>
            <input
              id="m-email"
              type="email"
              value={form.email}
              onChange={(e) => handleChange('email', e.target.value)}
              placeholder="name@example.com"
              className="w-full min-h-[44px] px-3 bg-card border border-border rounded-[var(--radius-control)] text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
            />
            {fieldErrors.email && <p className="mt-1 text-xs text-red-700">{fieldErrors.email}</p>}
          </div>

          <div>
            <label htmlFor="m-status" className="block text-xs font-medium text-muted mb-1.5">
              Status
            </label>
            <select
              id="m-status"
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
            {saving ? 'Saving...' : editingId ? 'Update member' : 'Save member'}
          </button>
        </form>
      </div>
    </div>
  );
}
