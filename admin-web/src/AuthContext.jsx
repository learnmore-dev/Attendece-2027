import { createContext, useContext, useMemo, useState } from 'react';
import { login as apiLogin } from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem('sa_admin_user');
    return raw ? JSON.parse(raw) : null;
  });

  const login = async (email, password) => {
    const u = await apiLogin(email, password);
    localStorage.setItem('sa_admin_user', JSON.stringify(u));
    setUser(u);
    return u;
  };

  const logout = () => {
    localStorage.removeItem('sa_admin_token');
    localStorage.removeItem('sa_admin_refresh');
    localStorage.removeItem('sa_admin_user');
    setUser(null);
  };

  const value = useMemo(
    () => ({ user, login, logout, isAuth: !!localStorage.getItem('sa_admin_token') && !!user }),
    [user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}