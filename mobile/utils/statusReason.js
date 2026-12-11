/** Fallback if API has no status_reason (older backend). */
export function fallbackStatusReason(record, policy = { half: 5, full: 9 }) {
  if (!record) return '';
  const half = Number(policy.half) || 5;
  const full = Number(policy.full) || 9;
  const wh = record.working_hours != null ? Number(record.working_hours) : null;
  const st = record.status;

  const dur =
    wh != null
      ? (() => {
          const m = Math.round(wh * 60);
          const h = Math.floor(m / 60);
          const min = m % 60;
          return `${String(h).padStart(2, '0')}h:${String(min).padStart(2, '0')}min`;
        })()
      : '—';

  if (st === 'PENDING') {
    return 'Check-out pending — status updates after logout.';
  }
  if (st === 'HALF_DAY' && wh != null) {
    return `You logged out before ${full} hours (worked ${dur}). Between ${half}h–${full}h = Half day.`;
  }
  if (st === 'LEAVE' && wh != null && wh < half) {
    return `You logged out before ${half} hours (worked ${dur}). Under ${half}h = Leave.`;
  }
  if (st === 'PRESENT' && wh != null) {
    return `Worked ${dur} (≥${full}h) — Present.`;
  }
  return '';
}

export function reasonForRecord(record, policy) {
  return record?.status_reason?.trim() || fallbackStatusReason(record, policy);
}