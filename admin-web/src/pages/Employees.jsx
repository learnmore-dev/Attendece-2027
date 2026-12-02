import { useEffect, useState } from 'react';
import { createEmployee, deleteEmployee, getEmployees, updateEmployee } from '../api';

export default function Employees() {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');

  const load = () => getEmployees().then((r) => setRows(r.data)).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const blank = {
    first_name: '', last_name: '', email: '', password: '', mobile: '',
    department: '', designation: '', joining_date: '',
  };

  const save = async () => {
    try {
      if (form.id) await updateEmployee(form.id, form);
      else await createEmployee(form);
      setForm(null);
      load();
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <div>
      <h1>Employees</h1>
      {error && <p style={{ color: '#dc2626' }}>{error}</p>}
      <button className="btn" onClick={() => setForm(blank)}>Add Employee</button>
      <table className="table" style={{ marginTop: 16 }}>
        <thead>
          <tr>
            <th>ID</th><th>Name</th><th>Email</th><th>Department</th><th>Active</th><th />
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{r.employee_id}</td>
              <td>{r.full_name}</td>
              <td>{r.email}</td>
              <td>{r.department}</td>
              <td>{r.is_active ? 'Yes' : 'No'}</td>
              <td>
                <button className="btn ghost" onClick={() => setForm({ ...r, password: '' })}>Edit</button>
                <button className="btn danger" style={{ marginLeft: 8 }} onClick={() => deleteEmployee(r.id).then(load)}>Deactivate</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {form && (
        <div className="card" style={{ marginTop: 20, maxWidth: 520 }}>
          <h3>{form.id ? 'Edit' : 'New'} Employee</h3>
          {['first_name', 'last_name', 'email', 'password', 'mobile', 'department', 'designation', 'joining_date'].map((k) => (
            <input key={k} placeholder={k} value={form[k] || ''} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
          ))}
          <div>
            <button className="btn" onClick={save}>Save</button>
            <button className="btn ghost" style={{ marginLeft: 8 }} onClick={() => setForm(null)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}