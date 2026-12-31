/**
 * Dev (Vite): LAN host → API :8000.
 * Docker admin: same origin; nginx proxies /api → Django.
 */
function browserOrigin() {
  if (typeof window === 'undefined') return null;
  const { protocol, hostname, port } = window.location;
  if (!hostname) return null;
  const showPort = port && port !== '80' && port !== '443';
  return `${protocol}//${hostname}${showPort ? `:${port}` : ''}`;
}

export function resolveApiBase() {
  if (typeof window !== 'undefined' && window.__SMARTATTEND_API_URL__) {
    return String(window.__SMARTATTEND_API_URL__).replace(/\/$/, '');
  }

  const origin = browserOrigin();
  if (origin) {
    const { port, hostname } = window.location;
    if (port === '18080' || port === '8080') {
      return origin.replace(/\/$/, '');
    }
    const host = hostname || '127.0.0.1';
    if (host !== 'localhost' && host !== '127.0.0.1') {
      const apiPort = port === '18080' ? '18000' : '8000';
      return `${window.location.protocol}//${host}:${apiPort}`;
    }
    return `${window.location.protocol}//${host}:8000`;
  }

  const fromEnv = import.meta.env.VITE_API_URL?.replace(/\/$/, '');
  if (fromEnv) return fromEnv;
  return 'http://127.0.0.1:8000';
}