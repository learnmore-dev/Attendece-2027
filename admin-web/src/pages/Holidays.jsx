import { useEffect, useState } from 'react';
import { getHolidays, removeHoliday, saveHoliday } from '../api';

export default function Holidays() {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(null);

  const load = () => getHolidays().then((r) => setRows(r.data));
  useEffect(() => { load(); }, []);

  const submit = async () => {
    await saveHoliday(form, form.id);
    setForm(null);
    load();
  };

  return (
    <div>
      <h1>Holidays</h1>
      <button className="btn" onClick={() => setForm({ name: '', date: '', category: 'MANDATORY', description: '' })}>Add Holiday</button>
      <table className="table" style={{ marginTop: 12 }}>
        <thead><tr><th>Date</th><th>Name</th><th>Category</th><th /></tr></thead>
        <tbody>
          {rows.map((h) => (
            <tr key={h.id}>
              <td>{h.date}</td><td>{h.name}</td><td>{h.category_display || h.category}</td>
              <td>
                <button className="btn ghost" onClick={() => setForm(h)}>Edit</button>
                <button className="btn danger" style={{ marginLeft: 8 }} onClick={() => removeHoliday(h.id).then(load)}>Delete</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {form && (
        <div className="card" style={{ marginTop: 16, maxWidth: 420 }}>
          <input placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            <option value="MANDATORY">Mandatory</option>
            <option value="OPTIONAL">Optional</option>
          </select>
          <textarea placeholder="Description" value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <button className="btn" onClick={submit}>Save</button>
        </div>
      )}
    </div>
  );
}