import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';

export default function Login() {
  const { login, isAuth, homePath } = useAuth();
  const navigate = useNavigate();
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (isAuth) return <Navigate to={homePath} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const u = await login(loginId, password);
      navigate(u.is_staff ? '/' : '/employee', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-screen">
      <section className="login-hero" aria-hidden>
        <img src="/login-hero-bg.jpg" alt="" className="login-hero-photo" />
        <div className="login-hero-gradient" />
        <div className="login-hero-text">
          <p className="login-hero-title">Learnmore Technologies</p>
          <p className="login-hero-sub">Innovate • Grow • Together</p>
        </div>
        <div className="login-hero-wave" />
      </section>

      <section className="login-red-wrap">
        <div className="login-curve login-curve-left" />
        <div className="login-curve login-curve-right" />
        <form className="login-card" onSubmit={submit}>
          <h1 className="login-welcome">Welcome Back!</h1>
          <p className="login-sub">Sign in to your account to continue</p>

          {error ? <p className="login-error">{error}</p> : null}

          <label className="login-field">
            <span className="login-field-icon" aria-hidden>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
            </span>
            <input
              type="text"
              autoComplete="username"
              placeholder="Employee ID or Email"
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
            />
          </label>

          <label className="login-field">
            <span className="login-field-icon" aria-hidden>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="11" width="18" height="11" rx="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
            </span>
            <input
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              className="login-eye"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? (
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              ) : (
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                  <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                  <line x1="1" y1="1" x2="23" y2="23" />
                </svg>
              )}
            </button>
          </label>

          <div className="login-options">
            <span className="login-remember">
              <input type="checkbox" id="remember" defaultChecked readOnly />
              <label htmlFor="remember">Remember Me</label>
            </span>
            <span className="login-forgot muted">Forgot password? (mobile app)</span>
          </div>

          <button className="login-submit" type="submit" disabled={loading}>
            {loading ? 'Signing in…' : (
              <>
                Login <span aria-hidden>→</span>
              </>
            )}
          </button>

          <p className="login-powered">
            Powered by <strong>Learnmore Technologies</strong>
          </p>
        </form>
      </section>

      <footer className="login-footer">
        <div className="login-footer-item">
          <span>👥</span>
          <span>
            People
            <br />
            First
          </span>
        </div>
        <div className="login-footer-divider" />
        <div className="login-footer-item">
          <span>💡</span>
          <span>
            Drive
            <br />
            Innovation
          </span>
        </div>
        <div className="login-footer-divider" />
        <div className="login-footer-item">
          <span>🤝</span>
          <span>
            Build
            <br />
            Together
          </span>
        </div>
      </footer>
    </div>
  );
}