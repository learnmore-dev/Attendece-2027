import { Link, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext';

const links = [
  ['/', 'Dashboard'],
  ['/employees', 'Employees'],
  ['/attendance', 'Attendance'],
  ['/leaves', 'Leaves'],
  ['/holidays', 'Holidays'],
  ['/reports', 'Reports'],
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <aside style={{ width: 220, background: '#fff', borderRight: '1px solid #e5e7eb', padding: 16 }}>
        <h2 style={{ color: '#1565c0', marginTop: 0 }}>SmartAttend</h2>
        <p style={{ fontSize: 13, color: '#6b7280' }}>{user?.full_name}</p>
        <nav style={{ display: 'grid', gap: 8 }}>
          {links.map(([to, label]) => (
            <Link key={to} to={to}>{label}</Link>
          ))}
        </nav>
        <button className="btn ghost" style={{ marginTop: 24, width: '100%' }} onClick={() => { logout(); navigate('/login'); }}>
          Logout
        </button>
      </aside>
      <main style={{ flex: 1, padding: 20 }}>
        <Outlet />
      </main>
    </div>
  );
}