import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './AuthContext';
import EmployeeLayout from './EmployeeLayout';
import Layout from './Layout';
import Login from './pages/Login';
import MobileAuth from './pages/MobileAuth';
import Dashboard from './pages/Dashboard';
import Employees from './pages/Employees';
import Attendance from './pages/Attendance';
import Leaves from './pages/Leaves';
import LeaveTypes from './pages/LeaveTypes';
import Holidays from './pages/Holidays';
import Reports from './pages/Reports';
import SocialEngagement from './pages/SocialEngagement';
import EmployeeHome from './pages/EmployeeHome';
import EmployeeLeaves from './pages/EmployeeLeaves';

function AdminRoute({ children }) {
  const { isAuth, isAdmin, homePath } = useAuth();
  if (!isAuth) return <Navigate to="/login" replace />;
  if (!isAdmin) return <Navigate to={homePath} replace />;
  return children;
}

function EmployeeRoute({ children }) {
  const { isAuth, isEmployee, homePath } = useAuth();
  if (!isAuth) return <Navigate to="/login" replace />;
  if (!isEmployee) return <Navigate to={homePath} replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/auth/mobile" element={<MobileAuth />} />
      <Route
        path="/"
        element={(
          <AdminRoute>
            <Layout />
          </AdminRoute>
        )}
      >
        <Route index element={<Dashboard />} />
        <Route path="employees" element={<Employees />} />
        <Route path="attendance" element={<Attendance />} />
        <Route path="leaves" element={<Leaves />} />
        <Route path="leave-types" element={<LeaveTypes />} />
        <Route path="holidays" element={<Holidays />} />
        <Route path="reports" element={<Reports />} />
        <Route path="social" element={<SocialEngagement />} />
      </Route>
      <Route
        path="/employee"
        element={(
          <EmployeeRoute>
            <EmployeeLayout />
          </EmployeeRoute>
        )}
      >
        <Route index element={<EmployeeHome />} />
        <Route path="leaves" element={<EmployeeLeaves />} />
      </Route>
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}