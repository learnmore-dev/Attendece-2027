import { useEffect, useState } from 'react';
import { downloadReport, getEmployees, saveDownloadBlob } from '../api';

const now = new Date();

export default function Reports() {
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [employee, setEmployee] = useState('');
  const [employees, setEmployees] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    getEmployees({ page_size: 200 })
      .then((r) => setEmployees(r.data))
      .catch(() => {});
  }, []);

  const download = async (report, extra = {}) => {
    setError('');
    const params = { ...extra };
    if (report === 'monthly') {
      params.year = String(year);
      params.month = String(month);
      if (employee) params.employee = employee;
    }
    try {
      const { blob, filename } = await downloadReport(report, params);
      saveDownloadBlob(blob, filename);
    } catch (e) {
      setError(e.message || 'Download failed');
    }
  };

  const monthName = new Date(year, month - 1, 1).toLocaleString('en', { month: 'long', year: 'numeric' });

  return (
    <div className="page">
      <h1 className="page-title">Reports</h1>
      <p className="muted">
        Pichle mahine (jaise October / November) ka Excel: neeche <strong>Month</strong> aur <strong>Year</strong>
        chuno, phir <strong>Download Monthly Excel</strong> dabao. Do sheets — detail + summary.
      </p>

      <div className="card" style={{ maxWidth: 560, marginBottom: 20 }}>
        <h3 style={{ marginTop: 0 }}>Month-wise attendance → Excel</h3>
        <div className="filter-bar" style={{ marginBottom: 0 }}>
          <label>
            Month
            <select value={month} onChange={(e) => setMonth(Number(e.target.value))}>
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {new Date(2000, i, 1).toLocaleString('en', { month: 'long' })}
                </option>
              ))}
            </select>
          </label>
          <label>
            Year
            <select value={year} onChange={(e) => setYear(Number(e.target.value))}>
              {[2027, 2026, 2025].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
          <label>
            Employee (optional)
            <select value={employee} onChange={(e) => setEmployee(e.target.value)}>
              <option value="">All employees</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.full_name} ({emp.employee_id})
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="muted" style={{ margin: '12px 0' }}>
          Selected: <strong>{monthName}</strong>
        </p>
        <button type="button" className="btn" onClick={() => download('monthly')}>
          Download Monthly Excel
        </button>
        <p className="muted" style={{ fontSize: 12, marginBottom: 0 }}>
          Example: October 2026 → Month = October, Year = 2026.
        </p>
      </div>

      {error ? <p className="form-error">{error}</p> : null}

      <h3>Other exports</h3>
      <div style={{ display: 'grid', gap: 12, maxWidth: 520 }}>
        {[
          ['daily', 'Today / pick date on URL'],
          ['department', 'Department wise (today)'],
          ['leave', 'All leave applications'],
          ['pending', 'Pending check-outs'],
        ].map(([key, label]) => (
          <div className="card" key={key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>{label}</span>
            <button type="button" className="btn ghost" onClick={() => download(key)}>
              XLSX
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}