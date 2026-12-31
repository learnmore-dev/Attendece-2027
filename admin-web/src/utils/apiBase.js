/**
 * On PC localhost → 127.0.0.1:8000.
 * From phone/LAN (e.g. 192.168.x.x:5173) → same host :8000 (127.0.0.1 fails on the phone).
 */
export function resolveApiBase() {
  if (typeof window !== 'undefined' && window.__SMARTATTEND_API_URL__) {
    return String(window.__SMARTATTEND_API_URL__).replace(/\/$/, '');
  }

  const fromEnv = import.meta.env.VITE_API_URL?.replace(/\/$/, '');
  if (fromEnv) return fromEnv;

  if (typeof window !== 'undefined') {
    const { hostname, protocol, port } = window.location;
    const host = hostname || '127.0.0.1';
    if (host !== 'localhost' && host !== '127.0.0.1') {
      const apiPort = port === '18080' ? '18000' : '8000';
      return `${protocol}//${host}:${apiPort}`;
    }
    return `${protocol}//${host}:8000`;
  }
  return 'http://127.0.0.1:8000';
}