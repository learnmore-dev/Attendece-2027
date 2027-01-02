import axios from 'axios';
import api, { unwrap, getApiBaseUrl, refreshAccessToken } from './api';
import {
  saveTokens,
  saveUser,
  clearSession,
  clearAccessTokenOnly,
  setLocalLogoutFlag,
  isLocalLogoutFlagSet,
  getRefreshToken,
  getStoredUser,
  hasStoredSession,
} from './storage';
import {
  isBiometricUnlockEnabled,
  promptBiometric,
  getBiometricCapability,
  isRememberDeviceEnabled,
  clearRememberDevice,
  disableBiometricUnlock,
} from './biometric';

export async function login(loginId, password, location = null) {
  try {
    const body = {
      login: loginId.trim(),
      password,
    };
    if (location?.latitude != null && location?.longitude != null) {
      body.latitude = location.latitude;
      body.longitude = location.longitude;
    }
    const { data } = await api.post('/api/auth/login/', body);
    const payload = unwrap({ data });
    await saveTokens(payload.access, payload.refresh);
    await saveUser(payload.user);
    await setLocalLogoutFlag(false);
    return payload.user;
  } catch (error) {
    const { getApiErrorMessage } = await import('./api');
    const err = new Error(getApiErrorMessage(error));
    err.status = error.response?.status;
    throw err;
  }
}

export async function logout() {
  const remember = await isRememberDeviceEnabled();
  const refresh = await getRefreshToken();

  if (remember && refresh) {
    await setLocalLogoutFlag(true);
    await clearAccessTokenOnly();
    return;
  }

  try {
    if (refresh) {
      await axios.post(
        `${getApiBaseUrl()}/api/auth/logout/`,
        { refresh },
        { headers: { 'Content-Type': 'application/json' }, timeout: 12000 }
      );
    }
  } catch {
    // server unreachable or token already invalid — still clear local session
  }
  await setLocalLogoutFlag(false);
  await disableBiometricUnlock();
  await clearRememberDevice();
  await clearSession();
}

export async function fetchProfile() {
  const { data } = await api.get('/api/auth/profile/');
  const profile = unwrap({ data });
  const stored = await (await import('./storage')).getStoredUser();
  const merged = stored
    ? { ...stored, profile: profile?.employee_id ? profile : { ...stored.profile, ...profile } }
    : { profile };
  await saveUser(merged);
  return profile;
}

/** Verify stored tokens still work (used on app open). */
export async function restoreSession() {
  const { getAccessToken, clearSession } = await import('./storage');
  if (await isLocalLogoutFlagSet()) {
    return null;
  }
  const token = await getAccessToken();
  if (!token) {
    const refresh = await getRefreshToken();
    if (!refresh) {
      await clearSession();
      return null;
    }
    try {
      await refreshAccessToken();
    } catch {
      await clearSession();
      return null;
    }
  }
  const stored = await getStoredUser();
  try {
    await fetchProfile();
    return (await getStoredUser()) || stored;
  } catch {
    await clearSession();
    return null;
  }
}

/** Fingerprint / Face ID → existing secure refresh token (no password stored). */
export async function loginWithBiometric() {
  const { supported, label } = await getBiometricCapability();
  if (!supported) {
    throw new Error(
      `${label} is not set up on this phone. Add fingerprint or Face ID in device settings.`
    );
  }
  const enabled = await isBiometricUnlockEnabled();
  if (!enabled) {
    throw new Error('Sign in with email/password first and turn on Remember Me.');
  }
  if (!(await hasStoredSession())) {
    throw new Error('No saved session. Sign in with your password once.');
  }
  const ok = await promptBiometric('SmartAttend — sign in');
  if (!ok) {
    throw new Error('Biometric verification was cancelled or failed.');
  }
  try {
    await refreshAccessToken();
  } catch {
    await clearSession();
    throw new Error('Session expired. Sign in again with email and password.');
  }
  const stored = await getStoredUser();
  try {
    await fetchProfile();
  } catch {
    await clearSession();
    throw new Error('Could not load profile. Try signing in with your password.');
  }
  await setLocalLogoutFlag(false);
  return (await getStoredUser()) || stored;
}

export async function unlockAppWithBiometricIfNeeded() {
  if (await isLocalLogoutFlagSet()) return true;
  const enabled = await isBiometricUnlockEnabled();
  if (!enabled) return true;
  if (!(await hasStoredSession())) return true;
  const { supported } = await getBiometricCapability();
  if (!supported) return true;
  return promptBiometric('Unlock SmartAttend');
}

export async function requestForgotPassword(email) {
  const { data } = await api.post('/api/auth/forgot-password/', { email });
  const body = data;
  if (body && typeof body.success === 'boolean') {
    if (!body.success) throw new Error(body.message || 'Request failed');
    const payload = body.data || {};
    return {
      message: body.message,
      reset: payload.reset,
    };
  }
  return body;
}

export async function resetPassword({ uid, token, new_password, confirm_password }) {
  try {
    const { data } = await api.post('/api/auth/reset-password/', {
      uid,
      token,
      new_password,
      confirm_password,
    });
    return unwrap({ data });
  } catch (error) {
    const { getApiErrorMessage } = await import('./api');
    throw new Error(getApiErrorMessage(error));
  }
}