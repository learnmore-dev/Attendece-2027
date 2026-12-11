import { useEffect, useState } from 'react';
import { createEmployee, deleteEmployee, getEmployees, updateEmployee } from '../api';

function payloadFromForm(form) {
  const body = {
    first_name: form.first_name?.trim(),
    last_name: form.last_name?.trim(),
    email: form.email?.trim(),
    employment_type: form.employment_type || 'FULL_TIME',
    mobile: form.mobile?.trim() || '',
    department: form.department?.trim() || '',
    designation: form.designation?.trim() || '',
  };
  if (form.joining_date?.trim()) body.joining_date = form.joining_date.trim();
  if (!form.id) body.password = form.password;
  else if (form.password?.trim()) body.password = form.password.trim();
  return body;
}

const BLANK = {
  first_name: '',
  last_name: '',
  email: '',
  password: '',
  mobile: '',
  department: '',
  designation: '',
  joining_date: '',
  employment_type: 'FULL_TIME',
};

function Field({ label, required, hint, children, className = '' }) {
  return (
    <div className={`form-stack ${className}`.trim()}>
      <span className="field-label">
        {label}
        {required ? <span className="field-required"> *</span> : null}
      </span>
      {children}
      {hint ? <span className="field-hint">{hint}</span> : null}
    </div>
  );
}

export default function Employees() {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = () => getEmployees().then((r) => setRows(r.data)).catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);

  const save = async (e) => {
    e?.preventDefault();
    setError('');
    if (!form.first_name?.trim() || !form.last_name?.trim() || !form.email?.trim()) {
      setError('First name, last name aur email zaroori hain.');
      return;
    }
    if (!form.id && (!form.password || form.password.length < 8)) {
      setError('Password kam se kam 8 characters ka hona chahiye (jaise Demo@12345).');
      return;
    }
    if (form.password && form.password.length > 0 && form.password.length < 8) {
      setError('Naya password kam se kam 8 characters ka hona chahiye.');
      return;
    }
    setSaving(true);
    try {
      const body = payloadFromForm(form);
      if (form.id) await updateEmployee(form.id, body);
      else await createEmployee(body);
      setForm(null);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const isEdit = Boolean(form?.id);

  return (
    <div className="page">
      <h1 className="page-title">Employees</h1>
      <div className="page-toolbar">
        <p className="muted page-toolbar-sub">
          Naya LMT ID auto generate hota hai. Employee mobile app se login karega.
        </p>
        <button type="button" className="btn" onClick={() => setForm({ ...BLANK })}>
          + Add employee
        </button>
      </div>

      {error && !form ? <p className="form-error">{error}</p> : null}

      <div className="card table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>LMT ID</th>
              <th>Name</th>
              <th>Email</th>
              <th>Type</th>
              <th>Department</th>
              <th>Active</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="table-empty">
                  Koi employee nahi. &quot;Add employee&quot; se pehla user banao.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <strong>{r.employee_id}</strong>
                  </td>
                  <td>{r.full_name}</td>
                  <td>{r.email}</td>
                  <td>{r.employment_type === 'INTERN' ? 'Intern' : 'Full time'}</td>
                  <td>{r.department || '—'}</td>
                  <td>{r.is_active ? 'Yes' : 'No'}</td>
                  <td className="table-actions">
                    <button
                      type="button"
                      className="btn ghost"
                      onClick={() => setForm({ ...r, password: '' })}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn danger"
                      onClick={() => {
                        if (window.confirm(`${r.full_name} deactivate karna hai?`)) {
                          deleteEmployee(r.id).then(load).catch((err) => setError(err.message));
                        }
                      }}
                    >
                      Deactivate
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {form ? (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={() => !saving && setForm(null)}
        >
          <form
            className="card modal employee-modal"
            onSubmit={save}
            onClick={(ev) => ev.stopPropagation()}
          >
            <h3 className="employee-modal-title">{isEdit ? 'Edit employee' : 'New employee'}</h3>
            <p className="muted employee-modal-sub">
              {isEdit
                ? 'Password khali chhoro agar change nahi karna.'
                : 'Login email aur password employee ko de dena.'}
            </p>

            {error && form ? <p className="form-error">{error}</p> : null}

            <div className="employee-form-grid">
              <p className="employee-form-section">Personal</p>

              <Field label="First name" required>
                <input
                  type="text"
                  autoComplete="given-name"
                  value={form.first_name || ''}
                  onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                  placeholder="Altaf"
                />
              </Field>

              <Field label="Last name" required>
                <input
                  type="text"
                  autoComplete="family-name"
                  value={form.last_name || ''}
                  onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                  placeholder="Mansoori"
                />
              </Field>

              <Field
                label="Email"
                required
                hint="App login — same email use hoga"
                className="employee-form-span-2"
              >
                <input
                  type="email"
                  autoComplete="email"
                  value={form.email || ''}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="name@company.com"
                />
              </Field>

              <Field label="Mobile">
                <input
                  type="tel"
                  autoComplete="tel"
                  value={form.mobile || ''}
                  onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                  placeholder="10-digit mobile"
                />
              </Field>

              <p className="employee-form-section">Work</p>

              <Field label="Department">
                <input
                  type="text"
                  value={form.department || ''}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  placeholder="Engineering"
                />
              </Field>

              <Field label="Designation">
                <input
                  type="text"
                  value={form.designation || ''}
                  onChange={(e) => setForm({ ...form, designation: e.target.value })}
                  placeholder="Developer"
                />
              </Field>

              <Field label="Employment type" required>
                <select
                  value={form.employment_type || 'FULL_TIME'}
                  onChange={(e) => setForm({ ...form, employment_type: e.target.value })}
                >
                  <option value="FULL_TIME">Full time</option>
                  <option value="INTERN">Intern</option>
                </select>
              </Field>

              <Field label="Joining date" hint="Optional">
                <input
                  type="date"
                  value={form.joining_date || ''}
                  onChange={(e) => setForm({ ...form, joining_date: e.target.value })}
                />
              </Field>

              <p className="employee-form-section">Account</p>

              <Field
                label={isEdit ? 'New password' : 'Password'}
                required={!isEdit}
                hint={isEdit ? 'Khali = purana password rahega' : 'Minimum 8 characters'}
                className="employee-form-span-2"
              >
                <input
                  type="password"
                  autoComplete="new-password"
                  value={form.password || ''}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder={isEdit ? '••••••••' : 'Demo@12345'}
                />
              </Field>
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="btn ghost"
                disabled={saving}
                onClick={() => setForm(null)}
              >
                Cancel
              </button>
              <button type="submit" className="btn" disabled={saving}>
                {saving ? 'Saving…' : isEdit ? 'Update employee' : 'Create employee'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}