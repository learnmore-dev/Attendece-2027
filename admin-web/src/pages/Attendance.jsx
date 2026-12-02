import { useEffect, useState } from 'react';
import { getAttendance, getPending, patchAttendance, resolvePending } from '../api';

export default function Attendance() {
  const [tab, setTab] = useState('all');
  const [rows, setRows] = useState([]);
  const [edit, setEdit] = useState(null);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const res = tab === 'pending' ? await getPending() : await getAttendance();
      setRows(res.data);
    } catch (e) {
      setError(e.message);
    }
  };

  useEffect(() => { load(); }, [tab]);

  const save = async () => {
    try {
      if (tab === 'pending') await resolvePending(edit.id, edit);
      else await patchAttendance(edit.id, edit);
      setEdit(null);
      load();
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <div>
      <h1>Attendance</h1>
      {error && <p style={{ color: '#dc2626' }}>{error}</p>}
      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        <button className={`btn ${tab === 'all' ? '' : 'ghost'}`} onClick={() => setTab('all')}>All</button>
        <button className={`btn ${tab === 'pending' ? '' : 'ghost'}`} onClick={() => setTab('pending')}>Pending</button>
      </div>
      <table className="table">
        <thead>
          <tr>
            <th>Employee</th><th>Date</th><th>Status</th><th>In</th><th>Out</th><th />
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{r.employee_name}</td>
              <td>{r.date}</td>
              <td>{r.status_display || r.status}</td>
              <td>{r.check_in}</td>
              <td>{r.check_out || '—'}</td>
              <td><button className="btn ghost" onClick={() => setEdit({ id: r.id, check_out: '', reason: '' })}>Fix</button></td>
            </tr>
          ))}
        </tbody>
      </table>

      {edit && (
        <div className="card" style={{ marginTop: 16, maxWidth: 480 }}>
          <h3>Correct attendance</h3>
          <input placeholder="Check-out ISO datetime" onChange={(e) => setEdit({ ...edit, check_out: e.target.value })} />
          <textarea placeholder="Reason" onChange={(e) => setEdit({ ...edit, reason: e.target.value })} />
          <button className="btn" onClick={save}>Save</button>
        </div>
      )}
    </div>
  );
}