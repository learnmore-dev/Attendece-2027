import { useEffect, useMemo, useState } from 'react';
import { homePathForUser, login as apiLogin } from './api';
import { clearAdminSession, setUnauthorizedHandler } from './authSession';
import { AuthContext } from './authContext';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem('sa_admin_user');
    return raw ? JSON.parse(raw) : null;
  });
  const [token, setToken] = useState(() => localStorage.getItem('sa_admin_token'));

  const logout = () => {
    clearAdminSession();
    setUser(null);
    setToken(null);
  };

  useEffect(() => {
    setUnauthorizedHandler(() => {
      logout();
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const login = async (loginId, password) => {
    const u = await apiLogin(loginId, password);
    localStorage.setItem('sa_admin_user', JSON.stringify(u));
    setUser(u);
    setToken(localStorage.getItem('sa_admin_token'));
    return u;
  };

  const value = useMemo(
    () => ({
      user,
      profile: user?.profile ?? null,
      login,
      logout,
      isAuth: !!token && !!user,
      isAdmin: !!user?.is_staff,
      isEmployee: !!user && !user.is_staff,
      homePath: homePathForUser(user),
    }),
    [user, token]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}