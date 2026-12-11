/**
 * PC par localhost → 127.0.0.1:8000.
 * Phone / LAN se panel (192.168.x.x:5173) → same host :8000 (127.0.0.1 phone par fail hota hai).
 */
export function resolveApiBase() {
  const fromEnv = import.meta.env.VITE_API_URL?.replace(/\/$/, '');

  if (typeof window !== 'undefined') {
    const { hostname, protocol } = window.location;
    if (hostname && hostname !== 'localhost' && hostname !== '127.0.0.1') {
      return `${protocol}//${hostname}:8000`;
    }
  }

  if (fromEnv) return fromEnv;
  if (typeof window !== 'undefined') {
    const { hostname, protocol } = window.location;
    const host = hostname || '127.0.0.1';
    return `${protocol}//${host}:8000`;
  }
  return 'http://127.0.0.1:8000';
}