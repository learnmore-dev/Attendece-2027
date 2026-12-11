function fromYmd(ymd) {
  if (!ymd) return new Date();
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

function eachDay(start, end) {
  const out = [];
  let d = fromYmd(start);
  const last = fromYmd(end || start);
  while (d <= last) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    out.push(`${y}-${m}-${day}`);
    d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
  }
  return out;
}

function leaveToAttendanceStatus(l) {
  const c = (l.leave_type_code || '').toUpperCase();
  if (c === 'WEEK_OFF') return 'WEEK_OFF';
  if (c === 'MANDATORY_HOLIDAY' || c === 'OPTIONAL_HOLIDAY') return 'HOLIDAY';
  return 'LEAVE';
}

export function findHolidayOnDate(holidays, dateStr) {
  if (!dateStr || !holidays?.length) return null;
  return holidays.find((h) => h?.date === dateStr) || null;
}

export function mergeAttendanceAndLeaves(attendanceRows, leaves, holidays = []) {
  const map = {};
  (holidays || []).forEach((h) => {
    if (!h?.date) return;
    const cat = String(h.category || '').toUpperCase();
    const kind = cat === 'OPTIONAL' ? 'Optional holiday' : 'Mandatory holiday';
    map[h.date] = {
      date: h.date,
      status: 'HOLIDAY',
      status_display: `${kind}: ${h.name || 'Holiday'}`,
      holiday_category: cat,
    };
  });
  (attendanceRows || []).forEach((r) => {
    if (r?.date) map[r.date] = { ...r };
  });
  (leaves || []).forEach((l) => {
    const st = (l.status || '').toUpperCase();
    if (st !== 'PENDING' && st !== 'APPROVED') return;
    const att = leaveToAttendanceStatus(l);
    const label = l.leave_type_name || att;
    const suffix = st === 'PENDING' ? ' (Pending)' : '';
    eachDay(l.start_date, l.end_date || l.start_date).forEach((date) => {
      map[date] = {
        date,
        status: att,
        status_display: `${label}${suffix}`,
        leave_type_code: l.leave_type_code,
        leave_status: st,
      };
    });
  });
  return Object.values(map);
}

export function findLeaveOnDate(leaves, dateStr) {
  if (!dateStr || !leaves?.length) return null;
  return (
    leaves.find((l) => {
      const st = (l.status || '').toUpperCase();
      if (st !== 'PENDING' && st !== 'APPROVED') return false;
      const end = l.end_date || l.start_date;
      return dateStr >= l.start_date && dateStr <= end;
    }) || null
  );
}