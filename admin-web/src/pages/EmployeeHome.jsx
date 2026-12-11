import { useCallback, useEffect, useState } from 'react';
import { checkIn, checkOut, getLeaveBalances, getTodayAttendance } from '../api';
import { useAuth } from '../AuthContext';

function formatTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function EmployeeHome() {
  const { profile } = useAuth();
  const [today, setToday] = useState(null);
  const [balances, setBalances] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;

  const load = useCallback(async () => {
    setError('');
    try {
      const [t, b] = await Promise.all([
        getTodayAttendance(),
        getLeaveBalances({ year, month }),
      ]);
      setToday(t);
      setBalances(Array.isArray(b) ? b : []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [year, month]);

  useEffect(() => {
    load();
  }, [load]);

  const doCheckIn = async () => {
    setActionLoading(true);
    setMessage('');
    setError('');
    try {
      let body = {};
      if (navigator.geolocation) {
        const pos = await new Promise((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 12000 });
        });
        body = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy_m: pos.coords.accuracy,
        };
      }
      await checkIn(body);
      setMessage('Check-in successful');
      await load();
    } catch (e) {
      setError(e.message || 'Check-in failed');
    } finally {
      setActionLoading(false);
    }
  };

  const doCheckOut = async () => {
    setActionLoading(true);
    setMessage('');
    setError('');
    try {
      await checkOut('');
      setMessage('Check-out successful');
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setActionLoading(false);
    }
  };

  const canCheckIn = today && !today.check_in;
  const canCheckOut = today && today.check_in && !today.check_out;

  return (
    <div>
      <h1 className="page-title">Hello, {profile?.first_name || profile?.full_name || 'there'}</h1>
      <p className="muted">{now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>

      {error ? <p className="form-error">{error}</p> : null}
      {message ? <p className="form-success">{message}</p> : null}

      {loading ? (
        <p className="muted">Loading…</p>
      ) : (
        <>
          <section className="card employee-today">
            <h2>Today</h2>
            <p>
              Status: <strong>{today?.status_display || today?.status || '—'}</strong>
            </p>
            <p>
              Check in: <strong>{formatTime(today?.check_in)}</strong> · Check out:{' '}
              <strong>{formatTime(today?.check_out)}</strong>
            </p>
            <div className="employee-actions">
              <button type="button" className="btn" disabled={!canCheckIn || actionLoading} onClick={doCheckIn}>
                Check in
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!canCheckOut || actionLoading}
                onClick={doCheckOut}
              >
                Check out
              </button>
            </div>
          </section>

          <section className="card" style={{ marginTop: 16 }}>
            <h2>Leave balance</h2>
            {balances.length === 0 ? (
              <p className="muted">No balance data</p>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>Available</th>
                  </tr>
                </thead>
                <tbody>
                  {balances.map((row) => (
                    <tr key={row.leave_type_code || row.code || row.name}>
                      <td>{row.leave_type_name || row.name}</td>
                      <td>{row.balance ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}
    </div>
  );
}