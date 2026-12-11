/** India (Asia/Kolkata) for clock display */
export const IST = 'Asia/Kolkata';

export function formatIstTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: IST,
  });
}

export function formatIstDateLong(date) {
  const d = date instanceof Date ? date : new Date(date);
  return d.toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: IST,
  });
}

/** Decimal hours from API → `00h:27min` */
export function formatDecimalHours(hours) {
  if (hours == null || hours === '') return '00h:00min';
  const n = Number(hours);
  if (Number.isNaN(n)) return '00h:00min';
  const totalMins = Math.round(n * 60);
  return formatMinutes(totalMins);
}

/** Duration between ISO timestamps (same rule as server delta). */
export function formatDurationBetween(checkInIso, checkOutIso, liveEnd = false) {
  if (!checkInIso) return '00h:00min';
  const start = new Date(checkInIso).getTime();
  const end = checkOutIso
    ? new Date(checkOutIso).getTime()
    : liveEnd
      ? Date.now()
      : start;
  const totalMins = Math.max(0, Math.floor((end - start) / 60000));
  return formatMinutes(totalMins);
}

export function formatMinutes(totalMins) {
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return `${String(h).padStart(2, '0')}h:${String(m).padStart(2, '0')}min`;
}