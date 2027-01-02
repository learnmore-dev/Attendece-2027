import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  login as apiLogin,
  logout as apiLogout,
  restoreSession,
  loginWithBiometric,
  unlockAppWithBiometricIfNeeded,
} from '../services/auth';
import { clearSession } from '../services/storage';
import { setOnSessionExpired } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [bootstrapping, setBootstrapping] = useState(true);

  useEffect(() => {
    setOnSessionExpired(() => setUser(null));
    return () => setOnSessionExpired(null);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const unlocked = await unlockAppWithBiometricIfNeeded();
        if (!unlocked) {
          return;
        }
        const u = await restoreSession();
        if (u) setUser(u);
      } finally {
        setBootstrapping(false);
      }
    })();
  }, []);

  const login = useCallback(async (loginId, password, location = null) => {
    const u = await apiLogin(loginId, password, location);
    setUser(u);
    return u;
  }, []);

  const biometricLogin = useCallback(async () => {
    const u = await loginWithBiometric();
    setUser(u);
    return u;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiLogout();
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      profile: user?.profile ?? null,
      isAuthenticated: !!user,
      isAdmin: !!user?.is_staff,
      bootstrapping,
      login,
      biometricLogin,
      logout,
      setUser,
    }),
    [user, bootstrapping, login, biometricLogin, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}