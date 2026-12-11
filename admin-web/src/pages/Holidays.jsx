import { useEffect, useState } from 'react';
import { getHolidays, getLeaveTypes, removeHoliday, saveHoliday } from '../api';

function typeSelectValue(form) {
  if (form.leave_type_id !== '' && form.leave_type_id != null) {
    return `lt:${form.leave_type_id}`;
  }
  return `cat:${form.category || 'MANDATORY'}`;
}

function applyTypeSelect(form, value) {
  if (value.startsWith('lt:')) {
    return { ...form, category: 'OPTIONAL', leave_type_id: Number(value.slice(3)) };
  }
  return { ...form, category: value.slice(4), leave_type_id: '' };
}

function typeLabel(row) {
  if (row.leave_type_name) return row.leave_type_name;
  if (row.category === 'MANDATORY') return 'Mandatory Holiday';
  if (row.category === 'OPTIONAL') return 'Optional Holiday';
  return row.category_display || row.category;
}

function audienceLabel(row) {
  if (row.applicable_to_intern && row.applicable_to_full_time) return 'All';
  if (row.applicable_to_intern) return 'Intern only';
  if (row.applicable_to_full_time) return 'Full-time only';
  return 'None';
}

const emptyForm = () => ({
  name: '',
  date: '',
  category: 'MANDATORY',
  leave_type_id: '',
  description: '',
  applicable_to_intern: true,
  applicable_to_full_time: true,
  is_active: true,
});

export default function Holidays() {
  const [rows, setRows] = useState([]);
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const [h, types] = await Promise.all([getHolidays(), getLeaveTypes()]);
      setRows(h.data);
      setLeaveTypes(Array.isArray(types) ? types.filter((t) => t.is_active) : []);
    } catch (e) {
      setError(e.message);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const submit = async () => {
    setError('');
    const payload = {
      ...form,
      leave_type_id: form.leave_type_id === '' ? null : Number(form.leave_type_id),
    };
    delete payload.leave_type_name;
    delete payload.category_display;
    try {
      await saveHoliday(payload, form.id);
      setForm(null);
      load();
    } catch (e) {
      setError(e.message);
    }
  };

  const openEdit = (h) => {
    setForm({
      ...h,
      leave_type_id: h.leave_type_id ?? '',
    });
  };

  const previewMobile = form
    ? form.category === 'MANDATORY'
      ? 'Mobile → Leave → "Mandatory leave" row (Week Off ke bagal)'
      : 'Mobile → Leave → Optional calendar + Select button'
    : '';

  return (
    <div className="page">
      <h1 className="page-title">Holidays</h1>
      <p className="muted holiday-admin-note">
        <strong>Mandatory Holiday</strong> → mobile par apply chips ke bagal <strong>Mandatory leave</strong> row mein
        dikhega (select nahi). <strong>Optional</strong> → employee app mein calendar + Select. Neeche checkboxes se
        <strong> Intern / Full-time</strong> control karo.
      </p>
      {error ? <p className="form-error">{error}</p> : null}
      <button type="button" className="btn" onClick={() => setForm(emptyForm())}>
        Add Holiday
      </button>
      <table className="table" style={{ marginTop: 12 }}>
        <thead>
          <tr>
            <th>Date</th>
            <th>Name</th>
            <th>Type</th>
            <th>Audience</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((h) => (
            <tr key={h.id}>
              <td>{h.date}</td>
              <td>{h.name}</td>
              <td>{typeLabel(h)}</td>
              <td>{audienceLabel(h)}</td>
              <td>
                <button type="button" className="btn ghost" onClick={() => openEdit(h)}>
                  Edit
                </button>
                <button
                  type="button"
                  className="btn danger"
                  style={{ marginLeft: 8 }}
                  onClick={() => removeHoliday(h.id).then(load)}
                >
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {form && (
        <div className="card" style={{ marginTop: 16, maxWidth: 480 }}>
          <input
            placeholder="Name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <input
            type="date"
            value={form.date}
            onChange={(e) => setForm({ ...form, date: e.target.value })}
          />
          <label>Type (mobile par kahan dikhega)</label>
          <select
            value={typeSelectValue(form)}
            onChange={(e) => setForm(applyTypeSelect(form, e.target.value))}
          >
            <option value="cat:MANDATORY">Mandatory Holiday → Mandatory leave row</option>
            <option value="cat:OPTIONAL">Optional Holiday → Select on app</option>
            {leaveTypes.map((t) => (
              <option key={t.id} value={`lt:${t.id}`}>
                Optional (debit {t.name} balance)
              </option>
            ))}
          </select>
          {previewMobile ? <p className="muted" style={{ fontSize: 13 }}>{previewMobile}</p> : null}
          <label>
            <input
              type="checkbox"
              checked={!!form.applicable_to_intern}
              onChange={(e) => setForm({ ...form, applicable_to_intern: e.target.checked })}
            />
            {' '}Dikhe — Intern
          </label>
          <label>
            <input
              type="checkbox"
              checked={!!form.applicable_to_full_time}
              onChange={(e) => setForm({ ...form, applicable_to_full_time: e.target.checked })}
            />
            {' '}Dikhe — Full-time
          </label>
          <textarea
            placeholder="Description"
            value={form.description || ''}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
          <button type="button" className="btn" onClick={submit}>
            Save
          </button>
          <button type="button" className="btn ghost" style={{ marginLeft: 8 }} onClick={() => setForm(null)}>
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}