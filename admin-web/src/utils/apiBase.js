/**
 * On PC localhost → 127.0.0.1:8000.
 * From phone/LAN (e.g. 192.168.x.x:5173) → same host :8000 (127.0.0.1 fails on the phone).
 */
export function resolveApiBase() {
  const fromEnv = import.meta.env.VITE_API_URL?.replace(/\/$/, '');
  // Production Docker build sets VITE_API_URL (e.g. :18000 on AWS). Must win over LAN :8000 guess.
  if (fromEnv) return fromEnv;

  if (typeof window !== 'undefined') {
    const { hostname, protocol } = window.location;
    if (hostname && hostname !== 'localhost' && hostname !== '127.0.0.1') {
      return `${protocol}//${hostname}:8000`;
    }
  }
  if (typeof window !== 'undefined') {
    const { hostname, protocol } = window.location;
    const host = hostname || '127.0.0.1';
    return `${protocol}//${host}:8000`;
  }
  return 'http://127.0.0.1:8000';
}