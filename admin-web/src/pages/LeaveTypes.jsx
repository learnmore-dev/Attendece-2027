import { useEffect, useState } from 'react';
import { createLeaveType, deleteLeaveType, getLeaveTypes, updateLeaveType } from '../api';

const blank = {
  name: '',
  code: '',
  is_paid: true,
  is_active: true,
  is_mandatory: false,
  employee_can_apply: true,
  applicable_to_full_time: true,
  applicable_to_intern: true,
  monthly_allocation_full: '',
  monthly_allocation_intern: '',
  monthly_cap: '',
  description: '',
  sort_order: 0,
};

const BOOL_FIELDS = [
  'is_paid',
  'is_mandatory',
  'employee_can_apply',
  'applicable_to_full_time',
  'applicable_to_intern',
  'is_active',
];

const BOOL_LABELS = {
  is_paid: 'Paid leave',
  is_mandatory: 'Core / mandatory (shown as a named row on mobile)',
  employee_can_apply: 'Employees can apply (shows in mobile leave-type list)',
  applicable_to_full_time: 'Visible to full-time employees',
  applicable_to_intern: 'Visible to interns',
  is_active: 'Active',
};

function normalizeRow(r) {
  if (!r) return null;
  const out = { ...r };
  BOOL_FIELDS.forEach((k) => {
    out[k] = !!r[k];
  });
  return out;
}

function buildPayload(form) {
  const { id, ...rest } = form;
  return {
    name: rest.name?.trim(),
    code: rest.code?.trim(),
    is_paid: !!rest.is_paid,
    is_active: !!rest.is_active,
    is_mandatory: !!rest.is_mandatory,
    employee_can_apply: !!rest.employee_can_apply,
    applicable_to_full_time: !!rest.applicable_to_full_time,
    applicable_to_intern: !!rest.applicable_to_intern,
    monthly_allocation_full: rest.monthly_allocation_full === '' ? null : Number(rest.monthly_allocation_full),
    monthly_allocation_intern: rest.monthly_allocation_intern === '' ? null : Number(rest.monthly_allocation_intern),
    monthly_cap: rest.monthly_cap === '' ? null : Number(rest.monthly_cap),
    description: rest.description || '',
    sort_order: Number(rest.sort_order || 0),
  };
}

export default function LeaveTypes() {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');

  const load = () => getLeaveTypes().then(setRows).catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);

  const save = async () => {
    setError('');
    try {
      const payload = buildPayload(form);
      if (form.id) await updateLeaveType(form.id, payload);
      else await createLeaveType(payload);
      setForm(null);
      load();
    } catch (e) {
      setError(e.message);
    }
  };

  const setBool = (k, checked) => setForm((f) => ({ ...f, [k]: checked }));

  return (
    <div>
      <h1 className="page-title">Leave types</h1>
      <p className="muted">
        Mobile <strong>Leave</strong> tab uses types where <strong>Employees can apply</strong> is on and the
        employee&apos;s role (full-time / intern) matches <strong>Visible to…</strong>. Settings apply to{' '}
        <strong>all</strong> employees in that role — set each user&apos;s role under <strong>Employees</strong>.
      </p>
      {error && <p className="form-error">{error}</p>}
      <button type="button" className="btn" onClick={() => setForm({ ...blank })}>
        Add leave type
      </button>
      <table className="table" style={{ marginTop: 16 }}>
        <thead>
          <tr>
            <th>Code</th>
            <th>Name</th>
            <th>Full-time</th>
            <th>Intern</th>
            <th>Can apply</th>
            <th>Core</th>
            <th>Active</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{r.code}</td>
              <td>{r.name}</td>
              <td>{r.applicable_to_full_time ? 'Yes' : 'No'}</td>
              <td>{r.applicable_to_intern ? 'Yes' : 'No'}</td>
              <td>{r.employee_can_apply ? 'Yes' : 'No'}</td>
              <td>{r.is_mandatory ? 'Yes' : 'No'}</td>
              <td>{r.is_active ? 'Yes' : 'No'}</td>
              <td>
                <button type="button" className="btn ghost" onClick={() => setForm(normalizeRow(r))}>
                  Edit
                </button>
                <button
                  type="button"
                  className="btn danger"
                  style={{ marginLeft: 8 }}
                  onClick={() => deleteLeaveType(r.id).then(load).catch((e) => setError(e.message))}
                >
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {form ? (
        <div className="modal-backdrop" role="presentation" onClick={() => setForm(null)}>
          <div
            className="card modal leave-type-modal"
            role="dialog"
            aria-labelledby="leave-type-form-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="leave-type-form-title">{form.id ? 'Edit' : 'New'} leave type</h3>
            <div className="form-stack">
              <div>
                <label className="field-label" htmlFor="lt-name">
                  Name
                </label>
                <input
                  id="lt-name"
                  placeholder="e.g. Casual Leave"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div>
                <label className="field-label" htmlFor="lt-code">
                  Code
                </label>
                <input
                  id="lt-code"
                  placeholder="e.g. CL"
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                />
              </div>

              <fieldset className="checkbox-group">
                <legend className="field-label">Options</legend>
                {BOOL_FIELDS.map((k) => (
                  <label key={k} className="form-check">
                    <input type="checkbox" checked={!!form[k]} onChange={(e) => setBool(k, e.target.checked)} />
                    <span>{BOOL_LABELS[k]}</span>
                  </label>
                ))}
              </fieldset>

              <div>
                <label className="field-label" htmlFor="lt-alloc-ft">
                  Monthly allocation (full-time)
                </label>
                <input
                  id="lt-alloc-ft"
                  type="number"
                  step="0.5"
                  placeholder="Optional"
                  value={form.monthly_allocation_full ?? ''}
                  onChange={(e) => setForm({ ...form, monthly_allocation_full: e.target.value })}
                />
              </div>
              <div>
                <label className="field-label" htmlFor="lt-alloc-in">
                  Monthly allocation (intern)
                </label>
                <input
                  id="lt-alloc-in"
                  type="number"
                  step="0.5"
                  placeholder="Optional"
                  value={form.monthly_allocation_intern ?? ''}
                  onChange={(e) => setForm({ ...form, monthly_allocation_intern: e.target.value })}
                />
              </div>
              <div>
                <label className="field-label" htmlFor="lt-cap">
                  Monthly cap (max days / month)
                </label>
                <input
                  id="lt-cap"
                  type="number"
                  step="0.5"
                  placeholder="Optional"
                  value={form.monthly_cap ?? ''}
                  onChange={(e) => setForm({ ...form, monthly_cap: e.target.value })}
                />
              </div>
              <div>
                <label className="field-label" htmlFor="lt-desc">
                  Description
                </label>
                <textarea
                  id="lt-desc"
                  placeholder="Optional"
                  rows={3}
                  value={form.description || ''}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
              <div>
                <label className="field-label" htmlFor="lt-sort">
                  Sort order
                </label>
                <input
                  id="lt-sort"
                  type="number"
                  value={form.sort_order ?? 0}
                  onChange={(e) => setForm({ ...form, sort_order: e.target.value })}
                />
              </div>
            </div>
            <div style={{ marginTop: 12 }}>
              <button type="button" className="btn" onClick={save}>
                Save
              </button>
              <button type="button" className="btn ghost" style={{ marginLeft: 8 }} onClick={() => setForm(null)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}