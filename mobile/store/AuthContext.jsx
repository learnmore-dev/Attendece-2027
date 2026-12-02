import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { login as apiLogin, logout as apiLogout } from '../services/auth';
import { getAccessToken, getStoredUser, clearSession } from '../services/storage';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [bootstrapping, setBootstrapping] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const token = await getAccessToken();
        const stored = await getStoredUser();
        if (token && stored) {
          setUser(stored);
        }
      } finally {
        setBootstrapping(false);
      }
    })();
  }, []);

  const login = useCallback(async (loginId, password) => {
    const u = await apiLogin(loginId, password);
    if (u.is_staff && !u.profile) {
      await clearSession();
      const err = new Error('This account is for the admin web dashboard. Use an employee login.');
      throw err;
    }
    setUser(u);
    return u;
  }, []);

  const logout = useCallback(async () => {
    await apiLogout();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      profile: user?.profile ?? null,
      isAuthenticated: !!user,
      bootstrapping,
      login,
      logout,
      setUser,
    }),
    [user, bootstrapping, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}