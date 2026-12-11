import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { resolveApiBase } from '../utils/apiBase';

const apiBase = resolveApiBase();

/** Mobile app WebView: JWT session → admin web localStorage */
export default function MobileAuth() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const access = params.get('access');
      const refresh = params.get('refresh');
      if (!access) {
        navigate('/login', { replace: true });
        return;
      }

      localStorage.setItem('sa_admin_token', access);
      if (refresh) localStorage.setItem('sa_admin_refresh', refresh);

      try {
        const res = await fetch(`${apiBase}/api/auth/profile/`, {
          headers: { Authorization: `Bearer ${access}`, Accept: 'application/json' },
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body?.message || 'Profile load failed');

        const profile = body?.data ?? body;
        const storedRaw = params.get('user');
        let baseUser = null;
        if (storedRaw) {
          try {
            baseUser = JSON.parse(decodeURIComponent(storedRaw));
          } catch {
            baseUser = null;
          }
        }

        const isStaff = baseUser?.is_staff ?? profile.is_staff ?? !profile?.employee_id;
        const user = {
          ...(baseUser || {
            id: profile.id,
            email: profile.email,
            full_name: profile.full_name,
          }),
          is_staff: isStaff,
          profile: profile?.employee_id ? profile : baseUser?.profile ?? null,
        };

        localStorage.setItem('sa_admin_user', JSON.stringify(user));
        if (cancelled) return;
        const dest = user.is_staff ? '/' : '/employee';
        window.location.replace(dest);
      } catch (e) {
        if (!cancelled) setError(e.message || 'Sign-in failed');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [navigate, params]);

  if (error) {
    return (
      <div className="login-page login-page--center">
        <p className="form-error">{error}</p>
        <a href="/login">Back to login</a>
      </div>
    );
  }

  return (
    <div className="login-page login-page--center">
      <p className="muted">Opening dashboard…</p>
    </div>
  );
}