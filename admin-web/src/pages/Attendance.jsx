import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  downloadReport,
  getAttendance,
  getEmployees,
  getPending,
  patchAttendance,
  resolvePending,
  saveDownloadBlob,
} from '../api';
import { formatIstTime, formatWorkingHours } from '../utils/timeFormat';
import { AttendanceLocationCell } from '../utils/locationDisplay';

function fmtTime(iso) {
  return formatIstTime(iso);
}

function fmtLocation(r) {
  return <AttendanceLocationCell row={r} />;
}

const now = new Date();
const defaultMonth = String(now.getMonth() + 1);
const defaultYear = String(now.getFullYear());

export default function Attendance() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filterDate = searchParams.get('date') || '';
  const filterStatus = searchParams.get('status') || '';
  const filterMonth = searchParams.get('month') || (filterDate ? '' : defaultMonth);
  const filterYear = searchParams.get('year') || (filterDate ? '' : defaultYear);
  const filterEmployee = searchParams.get('employee') || '';

  const [tab, setTab] = useState('all');
  const [rows, setRows] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [edit, setEdit] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getEmployees({ page_size: 200 }).then((r) => setEmployees(r.data)).catch(() => {});
  }, []);

  const load = async () => {
    try {
      const params = {};
      if (filterDate) params.date = filterDate;
      else {
        if (filterMonth) params.month = filterMonth;
        if (filterYear) params.year = filterYear;
      }
      if (filterStatus) params.status = filterStatus;
      if (filterEmployee) params.employee = filterEmployee;
      const res = tab === 'pending' ? await getPending() : await getAttendance(params);
      setRows(res.data);
    } catch (e) {
      setError(e.message);
    }
  };

  useEffect(() => {
    load();
  }, [tab, filterDate, filterStatus, filterMonth, filterYear, filterEmployee]);

  const applyFilters = (patch) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(patch).forEach(([k, v]) => {
      if (v) next.set(k, v);
      else next.delete(k);
    });
    if (patch.date === '') next.delete('date');
    setSearchParams(next);
  };

  const exportExcel = async () => {
    setError('');
    let year = filterYear;
    let month = filterMonth;
    if (filterDate) {
      const [y, m] = filterDate.split('-');
      year = y;
      month = String(Number(m));
    }
    if (!month || !year) {
      setError('Select Month and Year for Excel export.');
      return;
    }
    try {
      const params = { year: String(year), month: String(month) };
      if (filterEmployee) params.employee = filterEmployee;
      const { blob, filename } = await downloadReport('monthly', params);
      saveDownloadBlob(blob, filename);
    } catch (e) {
      setError(e.message || 'Excel download failed');
    }
  };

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

  const months = Array.from({ length: 12 }, (_, i) => i + 1);
  const years = [now.getFullYear(), now.getFullYear() - 1, now.getFullYear() - 2];

  return (
    <div className="page">
      <h1 className="page-title">Attendance</h1>
      <p className="muted">
        Auto rules: Present ≥ 9h · Half day 5h–9h · Leave under 5h (on checkout).
      </p>

      <div className="filter-bar card">
        <label>
          Month
          <select
            value={filterMonth}
            onChange={(e) => applyFilters({ month: e.target.value, date: '' })}
          >
            {months.map((m) => (
              <option key={m} value={m}>
                {new Date(2000, m - 1, 1).toLocaleString('en', { month: 'long' })}
              </option>
            ))}
          </select>
        </label>
        <label>
          Year
          <select
            value={filterYear}
            onChange={(e) => applyFilters({ year: e.target.value, date: '' })}
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
        <label>
          Specific date
          <input
            type="date"
            value={filterDate}
            onChange={(e) => applyFilters({ date: e.target.value || '', month: '', year: '' })}
          />
        </label>
        <label>
          Status
          <select value={filterStatus} onChange={(e) => applyFilters({ status: e.target.value })}>
            <option value="">All</option>
            <option value="PRESENT">Present</option>
            <option value="HALF_DAY">Half day</option>
            <option value="ABSENT">Absent</option>
            <option value="LEAVE">Leave</option>
            <option value="WEEK_OFF">Week Off</option>
            <option value="PENDING">Pending</option>
          </select>
        </label>
        <label>
          Employee
          <select
            value={filterEmployee}
            onChange={(e) => applyFilters({ employee: e.target.value })}
          >
            <option value="">All employees</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.full_name || emp.user?.full_name} ({emp.employee_id})
              </option>
            ))}
          </select>
        </label>
      </div>

      {error && <p className="form-error">{error}</p>}
      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <button type="button" className={`btn ${tab === 'all' ? '' : 'ghost'}`} onClick={() => setTab('all')}>
          All
        </button>
        <button type="button" className={`btn ${tab === 'pending' ? '' : 'ghost'}`} onClick={() => setTab('pending')}>
          Pending
        </button>
        <button type="button" className="btn" onClick={exportExcel}>
          Export month to Excel
        </button>
      </div>
      <table className="table">
        <thead>
          <tr>
            <th>Employee</th>
            <th>Date</th>
            <th>Status</th>
            <th>Login</th>
            <th>Logout</th>
            <th>Working hours</th>
            <th>Location</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{r.employee_name}</td>
              <td>{r.date}</td>
              <td>{r.status_display || r.status}</td>
              <td>{fmtTime(r.check_in)}</td>
              <td>{fmtTime(r.check_out)}</td>
              <td>{formatWorkingHours(r)}</td>
              <td>{fmtLocation(r)}</td>
              <td>
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => setEdit({ id: r.id, check_out: '', reason: '' })}
                >
                  Fix
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {edit && (
        <div className="card" style={{ marginTop: 16, maxWidth: 480 }}>
          <h3>Correct attendance</h3>
          <input placeholder="Check-out ISO datetime" onChange={(e) => setEdit({ ...edit, check_out: e.target.value })} />
          <textarea placeholder="Reason" onChange={(e) => setEdit({ ...edit, reason: e.target.value })} />
          <button type="button" className="btn" onClick={save}>
            Save
          </button>
        </div>
      )}
    </div>
  );
}