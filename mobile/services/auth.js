import api, { unwrap } from './api';
import { saveTokens, saveUser, clearSession } from './storage';

export async function login(loginId, password) {
  const { data } = await api.post('/api/auth/login/', {
    login: loginId.trim(),
    password,
  });
  const payload = unwrap({ data });
  await saveTokens(payload.access, payload.refresh);
  await saveUser(payload.user);
  return payload.user;
}

export async function logout() {
  const refresh = await (await import('./storage')).getRefreshToken();
  try {
    if (refresh) {
      await api.post('/api/auth/logout/', { refresh });
    }
  } catch {
    // ignore network errors on logout
  }
  await clearSession();
}

export async function fetchProfile() {
  const { data } = await api.get('/api/auth/profile/');
  const profile = unwrap({ data });
  await saveUser({ profile });
  return profile;
}

export async function requestForgotPassword(email) {
  const { data } = await api.post('/api/auth/forgot-password/', { email });
  return unwrap({ data });
}