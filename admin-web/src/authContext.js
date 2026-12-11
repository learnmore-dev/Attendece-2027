import { createContext, useContext } from 'react';
import { useNavigate } from 'react-router-dom';

export const AuthContext = createContext(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}

export function useAuthRedirect() {
  const navigate = useNavigate();
  const { logout, isAuth } = useAuth();
  const goLogin = () => {
    logout();
    navigate('/login', { replace: true });
  };
  return { isAuth, goLogin };
}