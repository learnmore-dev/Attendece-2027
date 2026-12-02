import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { getDashboard } from '../api';

const cards = [
  ['total_employees', 'Employees'],
  ['present_today', 'Present Today'],
  ['absent_today', 'Absent Today'],
  ['half_day_today', 'Half Day'],
  ['pending_checkouts', 'Pending Checkout'],
  ['on_leave_today', 'On Leave'],
  ['week_off_today', 'Week Off'],
  ['monthly_attendance_pct', 'Monthly Attendance %'],
];

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getDashboard().then(setData).catch((e) => setError(e.message));
  }, []);

  if (error) return <p style={{ color: '#dc2626' }}>{error}</p>;
  if (!data) return <p>Loading…</p>;

  const chartData = (data.monthly_trends || []).map((t) => ({
    name: `${t.month}/${t.year}`,
    Present: t.present,
    Absent: t.absent,
    Leave: t.leave,
  }));

  return (
    <div>
      <h1>Dashboard</h1>
      <p style={{ color: '#6b7280' }}>Today: {data.today}</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(180px,1fr))', gap: 12, marginBottom: 20 }}>
        {cards.map(([key, label]) => (
          <div className="card" key={key}>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#1565c0' }}>{data[key]}</div>
            <small>{label}</small>
          </div>
        ))}
      </div>

      <div className="card" style={{ height: 320 }}>
        <h3>Monthly Trends</h3>
        <ResponsiveContainer width="100%" height="90%">
          <BarChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" />
            <YAxis />
            <Tooltip />
            <Legend />
            <Bar dataKey="Present" fill="#22c55e" />
            <Bar dataKey="Absent" fill="#9ca3af" />
            <Bar dataKey="Leave" fill="#ef4444" />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}