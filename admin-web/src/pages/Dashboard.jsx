import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuthRedirect } from '../AuthContext';
import { getDashboard } from '../api';
import { formatIstTime, formatWorkingHours } from '../utils/timeFormat';
import { formatDashboardLocation, googleMapsUrl } from '../utils/locationDisplay';

const primaryStats = [
  { key: 'total_employees', label: 'Employee', glyph: '👤', color: '#1d4ed8', bg: '#dbeafe' },
  { key: 'present_today', label: 'Present Today', glyph: '✓', color: '#16a34a', bg: '#dcfce7' },
  { key: 'absent_today', label: 'Absent Today', glyph: '!', color: '#ea580c', bg: '#ffedd5' },
  { key: 'half_day_today', label: 'Half Day', glyph: '🌴', color: '#7c3aed', bg: '#ede9fe' },
  { key: 'pending_checkouts', label: 'Pending Checkout', glyph: '⏱', color: '#0891b2', bg: '#e0f2fe' },
  { key: 'on_leave_today', label: 'On Leave', glyph: '💼', color: '#059669', bg: '#d1fae5' },
  { key: 'week_off_today', label: 'Week Off', glyph: '⏻', color: '#7c3aed', bg: '#f3e8ff' },
];

const pctStat = {
  key: 'monthly_attendance_pct',
  label: 'Monthly Attendance %',
  glyph: '📅',
  color: '#c90000',
  bg: '#fee2e2',
  suffix: '%',
};

const PIE_COLORS = ['#22c55e', '#3b82f6', '#c90000'];

function fmtTime(iso) {
  return formatIstTime(iso);
}

function fmtLoc(row) {
  const text = formatDashboardLocation(row);
  if (text === '—') return text;
  const url = googleMapsUrl(row.check_in_latitude, row.check_in_longitude);
  if (!url) return text;
  return (
  <span>
    {text}{' '}
    <a href={url} target="_blank" rel="noreferrer" className="loc-link">
      Map
    </a>
  </span>
  );
}

function fmtActivityDay(d) {
  return new Date(d).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function monthLabel(y, m) {
  return new Date(y, m - 1, 1).toLocaleString('en', { month: 'long', year: 'numeric' });
}

export default function Dashboard() {
  const { goLogin } = useAuthRedirect();
  const { pendingLeaves = 0, user } = useOutletContext() || {};
  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth() + 1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [detailKey, setDetailKey] = useState(null);

  const load = useCallback(() => {
    getDashboard({ year: viewYear, month: viewMonth })
      .then(setData)
      .catch((e) => setError(e.message));
  }, [viewYear, viewMonth]);

  useEffect(() => {
    load();
    const id = setInterval(load, 45000);
    return () => clearInterval(id);
  }, [load]);

  const chartData = useMemo(
    () =>
      (data?.monthly_trends || []).map((t) => ({
        name: `${t.month}/${t.year}`,
        Present: t.present,
        Absent: t.absent,
        Leave: t.leave,
      })),
    [data]
  );

  const pieData = useMemo(() => {
    const s = data?.attendance_summary;
    if (!s) return [];
    return [
      { name: 'Present', value: s.present || 0, color: '#22c55e' },
      { name: 'Absent', value: s.absent || 0, color: '#3b82f6' },
      { name: 'Leave', value: s.leave || 0, color: '#c90000' },
    ];
  }, [data]);

  const attendancePct = data?.monthly_attendance_pct ?? 0;

  const monthOptions = useMemo(() => {
    const opts = [];
    for (let y = viewYear - 1; y <= viewYear + 1; y += 1) {
      for (let m = 1; m <= 12; m += 1) {
        opts.push({ y, m, label: monthLabel(y, m) });
      }
    }
    return opts;
  }, [viewYear]);

  const renderStat = (c) => {
    const clickable = !c.suffix && data?.today_breakdown?.[c.key];
    return (
      <button
        key={c.key}
        type="button"
        className={`stat-card-mock${clickable ? ' clickable' : ''}`}
        disabled={!clickable}
        onClick={() => clickable && setDetailKey(c.key)}
      >
        <div className="stat-icon-mock" style={{ background: c.bg, color: c.color }}>
          {c.glyph}
        </div>
        <div className="stat-text-mock">
          <div className="stat-value-mock">
            {data[c.key]}
            {c.suffix || ''}
          </div>
          <div className="stat-label-mock">{c.label}</div>
        </div>
      </button>
    );
  };

  if (error) {
    return (
      <div className="card" style={{ maxWidth: 480, margin: '24px auto' }}>
        <h3>Dashboard load nahi hua</h3>
        <p className="form-error">{error}</p>
        <p className="muted">Session expire ho sakta hai — dubara login karein.</p>
        <button type="button" className="btn" onClick={goLogin}>
          Login page
        </button>
      </div>
    );
  }
  if (!data) return <p className="muted">Loading…</p>;

  return (
    <div className="dashboard-mock">
      <section className="dash-banner">
        <img src="/hero-building.jpg?v=5" alt="" className="dash-banner-img" />
        <div className="dash-banner-overlay" />
        <div className="dash-banner-inner">
          <div className="dash-banner-top">
            <Link to="/leaves" className="topbar-bell light">
              <span className="bell-emoji">🔔</span>
              {pendingLeaves > 0 ? <span className="bell-badge">{pendingLeaves}</span> : null}
            </Link>
            <div className="topbar-user light">
              <div className="topbar-avatar photo">{user?.full_name?.charAt(0) || 'A'}</div>
              <span className="topbar-name">Admin</span>
              <span className="topbar-caret">▾</span>
            </div>
          </div>
          <div className="dash-banner-text">
            <h1>Dashboard</h1>
            <p>Welcome to Learnmore Technologies Admin Panel</p>
          </div>
        </div>
      </section>

      <div className="stats-row-7">{primaryStats.map(renderStat)}</div>
      <div className="stats-row-1">{renderStat(pctStat)}</div>

      {detailKey && (
        <div className="modal-backdrop" onClick={() => setDetailKey(null)} role="presentation">
          <div className="modal card" onClick={(e) => e.stopPropagation()} role="dialog">
            <div className="card-head">
              <h3>
                {[...primaryStats, pctStat].find((s) => s.key === detailKey)?.label} — {data.today}
              </h3>
              <button type="button" className="btn ghost" onClick={() => setDetailKey(null)}>
                Close
              </button>
            </div>
            <table className="table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>ID</th>
                  <th>Status</th>
                  <th>In</th>
                  <th>Out</th>
                  <th>Working</th>
                  <th>Location</th>
                </tr>
              </thead>
              <tbody>
                {(data.today_breakdown[detailKey] || []).map((row) => (
                  <tr key={`${row.employee_code}-${row.attendance_id}`}>
                    <td>{row.employee_name}</td>
                    <td>{row.employee_code}</td>
                    <td>{row.status_display}</td>
                    <td>{fmtTime(row.check_in)}</td>
                    <td>{fmtTime(row.check_out)}</td>
                    <td>{formatWorkingHours(row)}</td>
                    <td>{fmtLoc(row)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="card chart-card-mock">
        <div className="card-head">
          <h3>Monthly Trends</h3>
          <select
            className="trend-month-select"
            value={`${viewYear}-${viewMonth}`}
            onChange={(e) => {
              const [y, m] = e.target.value.split('-').map(Number);
              setViewYear(y);
              setViewMonth(m);
            }}
          >
            {monthOptions.map((o) => (
              <option key={`${o.y}-${o.m}`} value={`${o.y}-${o.m}`}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <div className="chart-area">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} barGap={4}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
              <XAxis dataKey="name" tick={{ fontSize: 12 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="Present" fill="#22c55e" radius={[6, 6, 0, 0]} />
              <Bar dataKey="Absent" fill="#3b82f6" radius={[6, 6, 0, 0]} />
              <Bar dataKey="Leave" fill="#c90000" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="dash-bottom-mock">
        <div className="card panel-mock">
          <h3>Recent Activities</h3>
          <ul className="activity-mock-list">
            {(data.recent_activities || []).map((a, i) => (
              <li key={`${a.title}-${i}`} className="activity-mock-item">
                <span
                  className={`activity-dot ${a.title.includes('Out') ? 'blue' : a.tag === 'Pending' ? 'warn' : 'green'}`}
                />
                <div className="activity-mock-body">
                  <strong>{a.title}</strong>
                  <span>
                    {fmtActivityDay(a.date)}
                    {a.time ? ` · ${a.time}` : ''}
                    {a.location ? ` · ${a.location}` : ''}
                  </span>
                </div>
                <span
                  className={`tag ${a.tag === 'On Time' || a.tag === 'Approved' ? 'tag-green' : a.tag === 'Pending' ? 'tag-warn' : 'tag-blue'}`}
                >
                  {a.tag}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="card panel-mock">
          <h3>Attendance Summary</h3>
          <div className="summary-mock-row">
            <div className="summary-donut">
              <div className="summary-pct-lg">{attendancePct}%</div>
              <ResponsiveContainer width="100%" height={180}>
                <PieChart>
                  <Pie data={pieData} innerRadius={58} outerRadius={78} dataKey="value" paddingAngle={3}>
                    {pieData.map((entry, i) => (
                      <Cell key={i} fill={entry.color || PIE_COLORS[i]} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <CardCaption>Attendance</CardCaption>
            </div>
            <div className="summary-breakdown">
              {pieData.map((row) => (
                <div key={row.name} className="summary-line">
                  <span className="dot" style={{ background: row.color }} />
                  <span>
                    {row.name} ({row.value})
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div className="summary-foot-mock">Total Days: {data.attendance_summary?.total_days ?? '—'}</div>
        </div>

        <div className="card panel-mock">
          <h3>Quick Actions</h3>
          <div className="quick-mock-grid">
            <Link to="/employees" className="quick-mock">
              <span className="quick-mock-icon">👥</span>
              Manage Employees
            </Link>
            <Link to="/reports" className="quick-mock">
              <span className="quick-mock-icon">▤</span>
              View Reports
            </Link>
            <Link to="/leaves" className="quick-mock">
              <span className="quick-mock-icon">◎</span>
              Apply Leave
            </Link>
            <Link to="/leave-types" className="quick-mock">
              <span className="quick-mock-icon">⚙</span>
              Settings
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function CardCaption({ children }) {
  return <div className="summary-caption">{children}</div>;
}