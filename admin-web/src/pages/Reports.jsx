import { reportUrl } from '../api';

const reports = [
  ['daily', 'Daily Attendance'],
  ['monthly', 'Monthly Attendance'],
  ['department', 'Department Wise'],
  ['leave', 'Leave Report'],
  ['pending', 'Pending Check-outs'],
];

export default function Reports() {
  const token = localStorage.getItem('sa_admin_token');
  const download = (report) => {
    const url = reportUrl(report);
    fetch(url, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.blob())
      .then((blob) => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${report}.xlsx`;
        a.click();
      });
  };

  return (
    <div>
      <h1>Reports</h1>
      <p style={{ color: '#6b7280' }}>Excel exports use current month/date filters by default.</p>
      <div style={{ display: 'grid', gap: 12, maxWidth: 420 }}>
        {reports.map(([key, label]) => (
          <div className="card" key={key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>{label}</span>
            <button className="btn" onClick={() => download(key)}>Download XLSX</button>
          </div>
        ))}
      </div>
    </div>
  );
}