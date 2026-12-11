import { useCallback, useEffect, useState } from 'react';
import {
  createAdminLeave,
  getAdminLeaveBalances,
  getEmployees,
  getLeaves,
  getLeaveTypes,
  leaveAction,
  patchLeaveBalance,
} from '../api';

const now = new Date();

function fmtAvail(n) {
  if (n == null || Number.isNaN(Number(n))) return '—';
  return Number(n);
}

const emptyLeaveForm = () => ({
  employee_id: '',
  leave_type_id: '',
  start_date: '',
  end_date: '',
  reason: 'Admin entry',
  auto_approve: true,
});

/** Fixed yearly entitlement caps */
const YEARLY_ENTITLEMENT = {
  WEEK_OFF: 52,
  CL: 12,
  MANDATORY_HOLIDAY: 5,
  OPTIONAL_HOLIDAY: 5,
};

const BALANCE_LINES = [
  { code: 'WEEK_OFF', label: 'Week off', summaryKey: 'week_off' },
  { code: 'CL', label: 'Casual leave', summaryKey: 'casual_leave' },
  { code: 'MANDATORY_HOLIDAY', label: 'Mandatory holiday', summaryKey: 'mandatory_holiday' },
  { code: 'OPTIONAL_HOLIDAY', label: 'Optional holiday', summaryKey: 'optional_holiday' },
];

function maxAvailableForAdjust(summary, line) {
  const cap =
    summary?.[line.summaryKey]?.entitlement ??
    summary?.[line.summaryKey]?.allocated ??
    YEARLY_ENTITLEMENT[line.code] ??
    0;
  const pending = Number(summary?.[line.summaryKey]?.pending || 0);
  return Math.max(0, Number(cap) - pending);
}

function summaryAvailable(summary, summaryKey) {
  const block = summary?.[summaryKey] || {};
  const n = block.available ?? block.balance;
  if (n == null || Number.isNaN(Number(n))) return 0;
  return Number(n);
}

export default function Leaves() {
  const [tab, setTab] = useState('requests');
  const [rows, setRows] = useState([]);
  const [balances, setBalances] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [error, setError] = useState('');
  const [loadingBal, setLoadingBal] = useState(false);
  const [leaveFormOpen, setLeaveFormOpen] = useState(false);
  const [leaveForm, setLeaveForm] = useState(emptyLeaveForm);
  const [adjustRow, setAdjustRow] = useState(null);
  /** @type {Record<string, string>} available balance per leave type code */
  const [adjustAvailable, setAdjustAvailable] = useState({});
  const [adjustBaseline, setAdjustBaseline] = useState({});
  const [actionBusyId, setActionBusyId] = useState(null);
  const [okMsg, setOkMsg] = useState('');

  const loadRequests = () =>
    getLeaves()
      .then((r) => setRows(r.data))
      .catch((e) => setError(e.message));

  const notifyLeavesChanged = () => {
    window.dispatchEvent(new Event('sa-leaves-changed'));
  };

  const loadBalances = useCallback(() => {
    setLoadingBal(true);
    setError('');
    return getAdminLeaveBalances({ year, month })
      .then((data) => {
        const list = data?.employees ?? (Array.isArray(data) ? data : []);
        setBalances(list);
      })
      .catch((e) => setError(e.message || 'Could not load balances'))
      .finally(() => setLoadingBal(false));
  }, [year, month]);

  useEffect(() => {
    loadRequests();
    getEmployees({ page_size: 300 })
      .then((r) => setEmployees(r.data))
      .catch(() => {});
    getLeaveTypes()
      .then(setLeaveTypes)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (tab === 'balances') loadBalances();
  }, [tab, loadBalances]);

  const act = async (id, action) => {
    if (actionBusyId != null) return;
    setOkMsg('');
    setError('');
    setActionBusyId(id);
    const nextStatus = action === 'approve' ? 'APPROVED' : 'REJECTED';
    const prevRows = rows;
    setRows((list) =>
      list.map((r) =>
        r.id === id ? { ...r, status: nextStatus, status_display: nextStatus } : r
      )
    );
    try {
      const feedback = await leaveAction(
        id,
        action,
        action === 'approve' ? 'Approved from dashboard' : 'Rejected'
      );
      setOkMsg(
        typeof feedback === 'string' && feedback
          ? feedback
          : action === 'approve'
            ? 'Leave approved.'
            : 'Leave rejected.'
      );
      notifyLeavesChanged();
      loadRequests().catch(() => {});
      if (tab === 'balances') loadBalances();
    } catch (err) {
      setRows(prevRows);
      setError(err.message || 'Action failed. Read message and try once.');
    } finally {
      setActionBusyId(null);
    }
  };

  const submitLeaveForm = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const payload = {
        ...leaveForm,
        employee_id: Number(leaveForm.employee_id),
        leave_type_id: Number(leaveForm.leave_type_id),
        end_date: leaveForm.end_date || leaveForm.start_date,
      };
      await createAdminLeave(payload);
      setLeaveFormOpen(false);
      setLeaveForm(emptyLeaveForm());
      loadRequests();
      if (tab === 'balances') loadBalances();
    } catch (err) {
      setError(err.message || 'Could not save leave');
    }
  };

  const openAdjust = (row) => {
    const s = row.summary || {};
    const next = {};
    BALANCE_LINES.forEach((line) => {
      const val = summaryAvailable(s, line.summaryKey);
      next[line.code] = String(Math.round(val * 10) / 10);
    });
    setAdjustRow(row);
    setAdjustAvailable(next);
    setAdjustBaseline({ ...next });
  };

  const bumpAdjust = (code, delta) => {
    const line = BALANCE_LINES.find((l) => l.code === code);
    const max = line && adjustRow ? maxAvailableForAdjust(adjustRow.summary, line) : 99;
    setAdjustAvailable((prev) => {
      const cur = Number(prev[code] || 0);
      const raw = Math.round((cur + delta) * 10) / 10;
      const n = Math.min(max, Math.max(0, raw));
      return { ...prev, [code]: String(n) };
    });
  };

  const saveAdjust = async (e) => {
    e.preventDefault();
    if (!adjustRow) return;
    setError('');
    try {
      const summaryYear = adjustRow.summary?.year ?? year;
      let any = false;
      for (const line of BALANCE_LINES) {
        const next = adjustAvailable[line.code];
        if (next === undefined || Number(next) === Number(adjustBaseline[line.code])) continue;
        any = true;
        await patchLeaveBalance({
          employee_id: adjustRow.employee_id,
          leave_type_code: line.code,
          year: summaryYear,
          available: Number(next),
        });
      }
      if (!any) {
        setError('No changes — increase or decrease a value, then Update.');
        return;
      }
      setAdjustRow(null);
      setOkMsg('Balance update ho gaya.');
      await loadBalances();
    } catch (err) {
      setError(err.message || 'Could not update balance');
    }
  };

  const monthLabel = new Date(year, month - 1, 1).toLocaleString('en', { month: 'long', year: 'numeric' });

  const applyTypes = leaveTypes.filter((t) => t.is_active !== false);

  return (
    <div className="page">
      <h1 className="page-title">Leave</h1>

      <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
        <button type="button" className={`btn ${tab === 'requests' ? '' : 'ghost'}`} onClick={() => setTab('requests')}>
          Requests
        </button>
        <button type="button" className={`btn ${tab === 'balances' ? '' : 'ghost'}`} onClick={() => setTab('balances')}>
          Employee balances
        </button>
        {tab === 'requests' ? (
          <button type="button" className="btn" style={{ marginLeft: 'auto' }} onClick={() => setLeaveFormOpen(true)}>
            Record leave for employee
          </button>
        ) : null}
      </div>

      {error && <p className="form-error">{error}</p>}
      {okMsg && (
        <p className="muted" style={{ color: '#166534', fontWeight: 600 }}>
          {okMsg}
        </p>
      )}

      {leaveFormOpen && (
        <div className="modal-backdrop" role="presentation" onClick={() => setLeaveFormOpen(false)}>
          <form className="card modal" onClick={(ev) => ev.stopPropagation()} onSubmit={submitLeaveForm}>
            <h3 style={{ marginTop: 0 }}>Record leave (admin)</h3>
            <label>
              Employee
              <select
                required
                value={leaveForm.employee_id}
                onChange={(e) => setLeaveForm((f) => ({ ...f, employee_id: e.target.value }))}
              >
                <option value="">Select…</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.full_name} ({emp.employee_id})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Leave type
              <select
                required
                value={leaveForm.leave_type_id}
                onChange={(e) => setLeaveForm((f) => ({ ...f, leave_type_id: e.target.value }))}
              >
                <option value="">Select…</option>
                {applyTypes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Start date
              <input
                type="date"
                required
                value={leaveForm.start_date}
                onChange={(e) => setLeaveForm((f) => ({ ...f, start_date: e.target.value }))}
              />
            </label>
            <label>
              End date (optional)
              <input
                type="date"
                value={leaveForm.end_date}
                onChange={(e) => setLeaveForm((f) => ({ ...f, end_date: e.target.value }))}
              />
            </label>
            <label>
              Reason
              <input
                value={leaveForm.reason}
                onChange={(e) => setLeaveForm((f) => ({ ...f, reason: e.target.value }))}
              />
            </label>
            <label className="checkbox-line">
              <input
                type="checkbox"
                checked={leaveForm.auto_approve}
                onChange={(e) => setLeaveForm((f) => ({ ...f, auto_approve: e.target.checked }))}
              />
              Approve immediately (balance deduct ho jayega)
            </label>
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <button type="submit" className="btn">
                Save
              </button>
              <button type="button" className="btn ghost" onClick={() => setLeaveFormOpen(false)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {adjustRow && (
        <div className="modal-backdrop" role="presentation" onClick={() => setAdjustRow(null)}>
          <form
            className="card modal balance-adjust-modal"
            onClick={(ev) => ev.stopPropagation()}
            onSubmit={saveAdjust}
          >
            <h3 style={{ marginTop: 0 }}>Balance adjust — {adjustRow.employee_name}</h3>
            <p className="muted" style={{ fontSize: 13, marginBottom: 16 }}>
              Year <strong>{adjustRow.summary?.year ?? year}</strong>. Fixed yearly totals: week off{' '}
              <strong>52</strong>, CL <strong>12</strong>, mandatory <strong>5</strong>, optional <strong>5</strong>.
              You can only change <strong>remaining available</strong> (not above the yearly cap).
            </p>
            {BALANCE_LINES.map((line) => {
              const block = adjustRow.summary?.[line.summaryKey] || {};
              const was = adjustBaseline[line.code];
              const pending = block.pending;
              const total =
                block.entitlement ?? block.allocated ?? YEARLY_ENTITLEMENT[line.code] ?? '—';
              const maxAvail = maxAvailableForAdjust(adjustRow.summary, line);
              return (
                <div key={line.code} className="balance-adjust-row">
                  <div className="balance-adjust-label">
                    <strong>{line.label}</strong>
                    <span className="muted">
                      Total {total} · available {was}
                      {pending > 0 ? ` · ${pending} pending` : ''}
                    </span>
                  </div>
                  <div className="balance-adjust-controls">
                    <button type="button" className="btn ghost" aria-label="Decrease" onClick={() => bumpAdjust(line.code, -1)}>
                      −
                    </button>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max={maxAvail}
                      required
                      value={adjustAvailable[line.code] ?? ''}
                      onChange={(e) => {
                        let v = Number(e.target.value);
                        if (Number.isNaN(v)) {
                          setAdjustAvailable((prev) => ({ ...prev, [line.code]: e.target.value }));
                          return;
                        }
                        v = Math.min(maxAvail, Math.max(0, v));
                        setAdjustAvailable((prev) => ({ ...prev, [line.code]: String(v) }));
                      }}
                    />
                    <button type="button" className="btn ghost" aria-label="Increase" onClick={() => bumpAdjust(line.code, 1)}>
                      +
                    </button>
                  </div>
                </div>
              );
            })}
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <button type="submit" className="btn">
                Update
              </button>
              <button type="button" className="btn ghost" onClick={() => setAdjustRow(null)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {tab === 'requests' && (
        <table className="table">
          <thead>
            <tr>
              <th>Employee</th>
              <th>Type</th>
              <th>Dates</th>
              <th>Days</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.employee_name}</td>
                <td>{r.leave_type_name}</td>
                <td>
                  {r.start_date}
                  {r.end_date && r.end_date !== r.start_date ? ` → ${r.end_date}` : ''}
                </td>
                <td>{r.days}</td>
                <td>{r.status_display || r.status}</td>
                <td>
                  {r.status === 'PENDING' && (
                    <>
                      <button
                        type="button"
                        className="btn"
                        disabled={actionBusyId != null}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          void act(r.id, 'approve');
                        }}
                      >
                        {actionBusyId === r.id ? 'Working…' : 'Approve'}
                      </button>
                      <button
                        type="button"
                        className="btn danger"
                        style={{ marginLeft: 8 }}
                        disabled={actionBusyId != null}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          void act(r.id, 'reject');
                        }}
                      >
                        {actionBusyId === r.id ? '…' : 'Reject'}
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {tab === 'balances' && (
        <>
          <div className="filter-bar card">
            <label>
              Month
              <select value={month} onChange={(e) => setMonth(Number(e.target.value))}>
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i + 1} value={i + 1}>
                    {new Date(2000, i, 1).toLocaleString('en', { month: 'long' })}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Year
              <select value={year} onChange={(e) => setYear(Number(e.target.value))}>
                {[2027, 2026, 2025].map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="btn ghost" onClick={loadBalances}>
              Refresh
            </button>
          </div>
          <p className="muted" style={{ marginBottom: 12 }}>
            Available balances for <strong>{monthLabel}</strong>.{' '}
            <strong>Adjust</strong> increases or decreases available balance for the four leave types.
          </p>
          {loadingBal ? (
            <p className="muted">Loading…</p>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>ID</th>
                  <th>Week off</th>
                  <th>Casual leave</th>
                  <th>Mandatory holiday</th>
                  <th>Optional holiday</th>
                  <th>LOP (days taken)</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {balances.map((row) => {
                  const s = row.summary || {};
                  return (
                    <tr key={row.employee_id}>
                      <td>{row.employee_name}</td>
                      <td>{row.employee_code}</td>
                      <td>
                        {fmtAvail(s.week_off?.available ?? s.week_off?.balance)}
                        {s.week_off?.pending > 0 ? (
                          <span className="muted"> ({s.week_off.pending} pending)</span>
                        ) : null}
                      </td>
                      <td>
                        {fmtAvail(s.casual_leave?.available ?? s.casual_leave?.balance)}
                        {s.casual_leave?.pending > 0 ? (
                          <span className="muted"> ({s.casual_leave.pending} pending)</span>
                        ) : null}
                      </td>
                      <td>
                        {fmtAvail(s.mandatory_holiday?.available ?? s.mandatory_holiday?.balance)}
                        <span className="muted">
                          {' '}
                          / {s.mandatory_holiday?.total_in_calendar ?? 0} in calendar
                        </span>
                      </td>
                      <td>
                        {fmtAvail(s.optional_holiday?.available ?? s.optional_holiday?.balance)}
                        {s.optional_holiday?.pending > 0 ? (
                          <span className="muted"> ({s.optional_holiday.pending} pending)</span>
                        ) : null}
                      </td>
                      <td>
                        {s.loss_of_pay?.display ?? fmtAvail(s.loss_of_pay?.consumed ?? 0)}
                        {s.loss_of_pay?.pending > 0 ? (
                          <span className="muted"> ({s.loss_of_pay.pending} pending)</span>
                        ) : null}
                      </td>
                      <td>
                        <button type="button" className="btn ghost" onClick={() => openAdjust(row)}>
                          Adjust
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </>
      )}
    </div>
  );
}