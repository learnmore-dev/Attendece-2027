export const IST = 'Asia/Kolkata';

export function formatIstTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: IST,
  });
}

export function formatMinutes(totalMins) {
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return `${String(h).padStart(2, '0')}h:${String(m).padStart(2, '0')}min`;
}

export function formatDecimalHours(hours) {
  if (hours == null || hours === '') return '—';
  const n = Number(hours);
  if (Number.isNaN(n)) return '—';
  return formatMinutes(Math.round(n * 60));
}

export function formatDurationBetween(checkInIso, checkOutIso) {
  if (!checkInIso) return '—';
  if (!checkOutIso) return '—';
  const start = new Date(checkInIso).getTime();
  const end = new Date(checkOutIso).getTime();
  const totalMins = Math.max(0, Math.floor((end - start) / 60000));
  return formatMinutes(totalMins);
}

/** Prefer check-in/out delta; fall back to stored decimal hours. */
export function formatWorkingHours(record) {
  if (!record) return '—';
  if (record.check_in && record.check_out) {
    return formatDurationBetween(record.check_in, record.check_out);
  }
  return formatDecimalHours(record.working_hours);
}