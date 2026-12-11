import Constants from 'expo-constants';

const extra = Constants.expoConfig?.extra ?? {};

function isLoopback(url) {
  try {
    const host = new URL(url.startsWith('http') ? url : `http://${url}`).hostname;
    return host === '127.0.0.1' || host === 'localhost' || host === '::1';
  } catch {
    return false;
  }
}

function hostFromUrl(url) {
  try {
    return new URL(url.startsWith('http') ? url : `http://${url}`).hostname;
  } catch {
    return null;
  }
}

/** Expo Go / dev: PC ka IP jo Metro use karta hai (hotspot par bhi yahi sahi rehta hai). */
export function getDevMachineHost() {
  const hostUri =
    Constants.expoConfig?.hostUri ??
    Constants.manifest2?.extra?.expoGo?.debuggerHost ??
    Constants.manifest?.debuggerHost;

  if (typeof hostUri === 'string' && hostUri.length) {
    return hostUri.split(':')[0];
  }

  const linking = Constants.expoConfig?.linkingUri ?? Constants.linkingUri;
  if (typeof linking === 'string' && linking.includes('://')) {
    try {
      const normalized = linking.replace(/^exp:\/\//, 'http://').replace(/^exps:\/\//, 'https://');
      return new URL(normalized).hostname;
    } catch {
      /* ignore */
    }
  }

  return extra.devLanHost || null;
}

/**
 * API base URL — hotspot/Wi‑Fi switch par stale .env IP ignore karke Metro host use karo.
 */
export function resolveServiceUrl(configured, defaultPort) {
  const trimmed = (configured || '').trim().replace(/\/$/, '');
  const devHost = getDevMachineHost();

  if (devHost) {
    if (!trimmed || isLoopback(trimmed)) {
      return `http://${devHost}:${defaultPort}`;
    }
    const cfgHost = hostFromUrl(trimmed);
    if (!cfgHost || cfgHost !== devHost) {
      return `http://${devHost}:${defaultPort}`;
    }
    return trimmed;
  }

  if (trimmed && !isLoopback(trimmed)) {
    return trimmed;
  }
  if (trimmed) return trimmed;
  return `http://127.0.0.1:${defaultPort}`;
}