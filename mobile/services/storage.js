import * as SecureStore from 'expo-secure-store';

const KEYS = {
  ACCESS: 'sa_access_token',
  REFRESH: 'sa_refresh_token',
  USER: 'sa_user_json',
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