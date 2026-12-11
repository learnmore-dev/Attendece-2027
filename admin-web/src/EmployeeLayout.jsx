import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext';

export default function EmployeeLayout() {
  const { user, profile, logout } = useAuth();
  const navigate = useNavigate();

  const name = profile?.full_name || user?.full_name || 'Employee';

  const onLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="employee-shell">
      <header className="employee-header">
        <div>
          <img src="/lt-logo.png" alt="" className="employee-logo" />
          <span className="employee-header-title">SmartAttend</span>
        </div>
        <div className="employee-header-user">
          <span className="muted">{profile?.employee_id}</span>
          <strong>{name}</strong>
          <button type="button" className="btn ghost logout-btn" onClick={onLogout}>
            Logout
          </button>
        </div>
      </header>
      <nav className="employee-tabs">
        <NavLink to="/employee" end className={({ isActive }) => (isActive ? 'active' : '')}>
          Home
        </NavLink>
        <NavLink to="/employee/leaves" className={({ isActive }) => (isActive ? 'active' : '')}>
          My leaves
        </NavLink>
      </nav>
      <main className="employee-main">
        <Outlet />
      </main>
    </div>
  );
}