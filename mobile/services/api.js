import axios from 'axios';
import Constants from 'expo-constants';
import { resolveServiceUrl } from './networkHost';
import {
  getAccessToken,
  getRefreshToken,
  saveTokens,
  clearSession,
} from './storage';

const extra = Constants.expoConfig?.extra ?? {};

/** Re-resolve each request — hostUri is empty on first import in Expo Go. */
export function getApiBaseUrl() {
  return resolveServiceUrl(
    process.env.EXPO_PUBLIC_API_URL || extra.apiUrl || '',
    8000
  );
}

const api = axios.create({
  timeout: 12000,
  headers: { 'Content-Type': 'application/json' },
});

let refreshPromise = null;
let onSessionExpired = null;

export function setOnSessionExpired(handler) {
  onSessionExpired = handler;
}

export function getApiErrorMessage(error) {
  const body = error.response?.data;
  if (body?.message) return body.message;
  if (body?.details) {
    const d = body.details;
    if (typeof d === 'string') return d;
    const first = Object.values(d).flat?.()[0];
    if (typeof first === 'string') return first;
    if (first && typeof first === 'object' && first[0]) return String(first[0]);
  }
  if (error.response?.status === 401) {
    return 'Session expired. Please sign in again.';
  }
  if (error.code === 'NETWORK' || !error.response) {
    return error.message || 'Network error';
  }
  return error.message || 'Request failed';
}

async function refreshAccessToken() {
  const refresh = await getRefreshToken();
  if (!refresh) throw new Error('No refresh token');
  const { data } = await axios.post(`${getApiBaseUrl()}/api/auth/refresh/`, {
    refresh,
  });
  const access = data.access ?? data?.data?.access;
  if (!access) throw new Error('Refresh failed');
  await saveTokens(access, data.refresh ?? refresh);
  return access;
}

api.interceptors.request.use(async (config) => {
  config.baseURL = getApiBaseUrl();
  const token = await getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    if (
      error.response?.status === 401 &&
      original &&
      !original._retry &&
      !original.url?.includes('/api/auth/login') &&
      !original.url?.includes('/api/auth/refresh') &&
      !original.url?.includes('/api/auth/logout')
    ) {
      original._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = refreshAccessToken().finally(() => {
            refreshPromise = null;
          });
        }
        const newToken = await refreshPromise;
        original.headers.Authorization = `Bearer ${newToken}`;
        return api(original);
      } catch {
        await clearSession();
        onSessionExpired?.();
      }
    }
    if (!error.response) {
      const err = new Error(
        `Cannot reach server at ${getApiBaseUrl()}. Same Wi‑Fi? Django: runserver 0.0.0.0:8000. Phone browser try: ${getApiBaseUrl()}/api/attendance/settings/`
      );
      err.code = 'NETWORK';
      return Promise.reject(err);
    }
    return Promise.reject(error);
  }
);

export function unwrap(response) {
  const body = response.data;
  if (body && typeof body.success === 'boolean') {
    if (!body.success) {
      const err = new Error(body.message || 'Request failed');
      err.details = body.details;
      err.code = body.error;
      throw err;
    }
    return body.data;
  }
  return body;
}

export default api;
export { refreshAccessToken };