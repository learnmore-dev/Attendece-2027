import { useCallback, useEffect, useMemo, useState } from 'react';
import { getSocialDailyReport } from '../api';

function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function pillStyle(bg, color) {
  return {
    background: bg,
    color,
    padding: '4px 10px',
    borderRadius: 999,
    fontSize: 12,
    fontWeight: 700,
    whiteSpace: 'nowrap',
  };
}

function shortLabel(id) {
  const map = {
    website: 'Web',
    facebook: 'FB',
    linkedin: 'IN',
    instagram: 'IG',
    youtube: 'YT',
    twitter: 'X',
  };
  return map[id] || id;
}

export default function SocialEngagement() {
  const [date, setDate] = useState(todayIso());
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getSocialDailyReport(date);
      setReport(data);
    } catch (e) {
      setReport(null);
      setError(e.message || 'Load failed');
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    load();
  }, [load]);

  const platforms = report?.platforms ?? [];
  const employees = useMemo(() => {
    const rows = report?.employees ?? [];
    if (filter === 'done') return rows.filter((r) => r.liked_count > 0);
    if (filter === 'pending') return rows.filter((r) => r.liked_count === 0);
    if (filter === 'all_done') return rows.filter((r) => r.all_platforms_done);
    return rows;
  }, [report, filter]);

  const summary = report?.summary;

  return (
    <div className="page">
      <h1 className="page-title">Social engagement</h1>
      <p className="muted">
        Employees tap <strong>Mark done</strong> on the mobile Social tab after liking or following. This is
        self-reported — Facebook/LinkedIn are not verified via API.
      </p>

      <div className="filter-bar" style={{ marginBottom: 16 }}>
        <label>
          Date (IST)
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label>
          Show
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">All employees</option>
            <option value="done">At least one platform marked</option>
            <option value="pending">Not marked today</option>
            <option value="all_done">All platforms marked</option>
          </select>
        </label>
        <button type="button" className="btn btn-secondary" onClick={load} disabled={loading}>
          Refresh
        </button>
      </div>

      {error ? <p className="form-error">{error}</p> : null}

      {summary ? (
        <div
          className="stat-grid"
          style={{ marginBottom: 20, gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))' }}
        >
          <div className="stat-card">
            <div className="stat-value">{summary.total_active_employees}</div>
            <div className="stat-label">Active employees</div>
          </div>
          <div className="stat-card">
            <div className="stat-value" style={{ color: '#15803d' }}>
              {summary.engaged_at_least_one}
            </div>
            <div className="stat-label">Marked today (≥1)</div>
          </div>
          <div className="stat-card">
            <div className="stat-value" style={{ color: '#b45309' }}>
              {summary.not_engaged_count}
            </div>
            <div className="stat-label">Not marked</div>
          </div>
          <div className="stat-card">
            <div className="stat-value" style={{ color: '#1565c0' }}>
              {summary.engaged_all_platforms}
            </div>
            <div className="stat-label">All platforms done</div>
          </div>
        </div>
      ) : null}

      {loading ? <p className="muted">Loading…</p> : null}

      {!loading && report ? (
        <>
          {(report.not_engaged_today?.length ?? 0) > 0 ? (
            <div className="card" style={{ marginBottom: 20, borderLeft: '4px solid #f97316' }}>
              <h3 style={{ marginTop: 0 }}>Not marked today</h3>
              <p className="muted" style={{ marginTop: 0 }}>
                {report.not_engaged_today.map((e) => `${e.full_name} (${e.employee_id})`).join(' · ')}
              </p>
            </div>
          ) : (
            <div className="card" style={{ marginBottom: 20, borderLeft: '4px solid #22c55e' }}>
              <p className="muted" style={{ margin: 0 }}>
                Every active employee marked at least one platform today.
              </p>
            </div>
          )}

          <div style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>LMT ID</th>
                  <th>Dept</th>
                  {platforms.map((p) => (
                    <th key={p.id} title={p.label}>
                      {shortLabel(p.id)}
                    </th>
                  ))}
                  <th>Count</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {employees.length === 0 ? (
                  <tr>
                    <td colSpan={platforms.length + 5} className="muted">
                      No rows for this filter.
                    </td>
                  </tr>
                ) : (
                  employees.map((row) => {
                    const liked = new Set(row.platforms_liked || []);
                    const pending = row.liked_count === 0;
                    return (
                      <tr key={row.id} style={pending ? { opacity: 0.72 } : undefined}>
                        <td>{row.full_name}</td>
                        <td>{row.employee_id}</td>
                        <td>{row.department || '—'}</td>
                        {platforms.map((p) => (
                          <td key={p.id} style={{ textAlign: 'center' }}>
                            {liked.has(p.id) ? (
                              <span title={`Marked ${p.label}`} style={{ color: '#15803d', fontWeight: 700 }}>
                                ✓
                              </span>
                            ) : (
                              <span style={{ color: '#d1d5db' }}>—</span>
                            )}
                          </td>
                        ))}
                        <td>
                          {row.liked_count}/{platforms.length}
                        </td>
                        <td>
                          {row.all_platforms_done ? (
                            <span style={pillStyle('#dcfce7', '#15803d')}>All done</span>
                          ) : pending ? (
                            <span style={pillStyle('#ffedd5', '#c2410c')}>Not done</span>
                          ) : (
                            <span style={pillStyle('#dbeafe', '#1d4ed8')}>Partial</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </div>
  );
}