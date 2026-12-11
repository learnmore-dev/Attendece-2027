import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { SidebarIcon, IconLogout } from './components/SidebarIcons';
import { useAuth } from './AuthContext';
import { getLeaves } from './api';

const links = [
  ['/', 'Dashboard'],
  ['/employees', 'Employees'],
  ['/attendance', 'Attendance'],
  ['/leaves', 'Leave'],
  ['/leave-types', 'Leave types'],
  ['/holidays', 'Holidays'],
  ['/reports', 'Reports'],
  ['/social', 'Social'],
];

function TopbarActions({ pendingLeaves, user }) {
  return (
    <div className="topbar-right">
      <Link to="/leaves" className="topbar-bell" aria-label="Notifications">
        <span className="bell-emoji">🔔</span>
        {pendingLeaves > 0 ? <span className="bell-badge">{pendingLeaves}</span> : null}
      </Link>
      <div className="topbar-user">
        <div className="topbar-avatar">{user?.full_name?.charAt(0) || 'A'}</div>
        <span className="topbar-name">Admin</span>
        <span className="topbar-caret">▾</span>
      </div>
    </div>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isDashboard = location.pathname === '/';
  const [pendingLeaves, setPendingLeaves] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const load = () => {
      getLeaves({ status: 'PENDING', page_size: 1 })
        .then((r) => setPendingLeaves(r.pagination?.count ?? 0))
        .catch(() => setPendingLeaves(0));
    };
    load();
    const onLeavesChanged = () => load();
    window.addEventListener('sa-leaves-changed', onLeavesChanged);
    const id = setInterval(load, 45000);
    return () => {
      clearInterval(id);
      window.removeEventListener('sa-leaves-changed', onLeavesChanged);
    };
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  return (
    <div className={`app-shell${menuOpen ? ' sidebar-open' : ''}`}>
      <button
        type="button"
        className="sidebar-menu-btn"
        aria-label="Menu"
        onClick={() => setMenuOpen((o) => !o)}
      >
        ☰
      </button>
      {menuOpen ? (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Close menu"
          onClick={() => setMenuOpen(false)}
        />
      ) : null}
      <aside className="sidebar">
        <div className="sidebar-brand">
          <img src="/lt-logo.png" alt="Learnmore" className="sidebar-logo" />
          <div className="sidebar-brand-text">Learnmore Technologies</div>
        </div>
        <nav className="sidebar-nav">
          {links.map(([to, label]) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            >
              <SidebarIcon to={to} active={location.pathname === to || (to !== '/' && location.pathname.startsWith(to))} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          <button
            type="button"
            className="nav-item logout-btn"
            onClick={() => {
              logout();
              navigate('/login');
            }}
          >
            <IconLogout />
            Logout
          </button>
          <div className="sidebar-wave">
            <div className="sidebar-wave-inner">
              <span>Innovate · Grow · Together</span>
            </div>
          </div>
        </div>
      </aside>
      <div className="main-wrap">
        {!isDashboard ? (
          <header className="topbar">
            <h2 className="topbar-page-title">
              {links.find(([to]) => to !== '/' && location.pathname.startsWith(to))?.[1] || 'Admin'}
            </h2>
            <TopbarActions pendingLeaves={pendingLeaves} user={user} />
          </header>
        ) : null}
        <main className={`main-content${isDashboard ? ' main-dashboard' : ''}`}>
          <Outlet context={{ pendingLeaves, user }} />
        </main>
      </div>
    </div>
  );
}