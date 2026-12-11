import * as SecureStore from 'expo-secure-store';

const KEYS = {
  ACCESS: 'sa_access_token',
  REFRESH: 'sa_refresh_token',
  USER: 'sa_user_json',
  LOCAL_LOGOUT: 'sa_local_logout',
};

export async function saveTokens(access, refresh) {
  await SecureStore.setItemAsync(KEYS.ACCESS, access);
  await SecureStore.setItemAsync(KEYS.REFRESH, refresh);
}

export async function saveUser(user) {
  await SecureStore.setItemAsync(KEYS.USER, JSON.stringify(user));
}

export async function getAccessToken() {
  return SecureStore.getItemAsync(KEYS.ACCESS);
}

export async function getRefreshToken() {
  return SecureStore.getItemAsync(KEYS.REFRESH);
}

export async function getStoredUser() {
  const raw = await SecureStore.getItemAsync(KEYS.USER);
  return raw ? JSON.parse(raw) : null;
}

export async function clearSession() {
  await SecureStore.deleteItemAsync(KEYS.ACCESS);
  await SecureStore.deleteItemAsync(KEYS.REFRESH);
  await SecureStore.deleteItemAsync(KEYS.USER);
}

/** Logout with Remember Me: drop access token only; refresh stays for biometric. */
export async function clearAccessTokenOnly() {
  await SecureStore.deleteItemAsync(KEYS.ACCESS);
}

export async function setLocalLogoutFlag(active) {
  if (active) {
    await SecureStore.setItemAsync(KEYS.LOCAL_LOGOUT, '1');
  } else {
    await SecureStore.deleteItemAsync(KEYS.LOCAL_LOGOUT);
  }
}

export async function isLocalLogoutFlagSet() {
  return (await SecureStore.getItemAsync(KEYS.LOCAL_LOGOUT)) === '1';
}

export async function hasStoredSession() {
  const refresh = await SecureStore.getItemAsync(KEYS.REFRESH);
  return !!refresh;
}