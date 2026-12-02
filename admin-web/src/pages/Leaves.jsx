import { useEffect, useState } from 'react';
import { getLeaves, leaveAction } from '../api';

export default function Leaves() {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');

  const load = () => getLeaves().then((r) => setRows(r.data)).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const act = async (id, action) => {
    await leaveAction(id, action, action === 'approve' ? 'Approved from dashboard' : 'Rejected');
    load();
  };

  return (
    <div>
      <h1>Leave Requests</h1>
      {error && <p style={{ color: '#dc2626' }}>{error}</p>}
      <table className="table">
        <thead>
          <tr>
            <th>Employee</th><th>Type</th><th>Dates</th><th>Days</th><th>Status</th><th />
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{r.employee_name}</td>
              <td>{r.leave_type_name}</td>
              <td>{r.start_date} → {r.end_date}</td>
              <td>{r.days}</td>
              <td>{r.status_display}</td>
              <td>
                {r.status === 'PENDING' && (
                  <>
                    <button className="btn" onClick={() => act(r.id, 'approve')}>Approve</button>
                    <button className="btn danger" style={{ marginLeft: 8 }} onClick={() => act(r.id, 'reject')}>Reject</button>
                  </>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}