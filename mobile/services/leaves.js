import api, { getApiErrorMessage, unwrap } from './api';

export async function getLeaveTypes() {
  const { data } = await api.get('/api/leaves/types/');
  return unwrap({ data }) ?? [];
}

export async function getLeaveSummary(year, month) {
  const { data } = await api.get('/api/leaves/summary/', { params: { year, month } });
  return unwrap({ data });
}

export async function applyLeave(payload) {
  try {
    const { data } = await api.post('/api/leaves/apply/', payload);
    return unwrap({ data });
  } catch (e) {
    throw new Error(getApiErrorMessage(e));
  }
}

export async function getMyLeaves(status = '') {
  const { data } = await api.get('/api/leaves/my-leaves/', { params: status ? { status } : {} });
  const body = data;
  if (body?.pagination) return body.data;
  return unwrap({ data }) ?? [];
}

function normalizeHolidaysPayload(body) {
  if (!body) return { holidays: [], optionalQuota: null };
  if (Array.isArray(body)) {
    return { holidays: body.filter(Boolean), optionalQuota: null };
  }
  const list = body.holidays ?? body.data ?? [];
  return {
    holidays: Array.isArray(list) ? list.filter(Boolean) : [],
    optionalQuota: body.optional_quota ?? body.optionalQuota ?? null,
  };
}

export function coerceHolidayList(input) {
  if (Array.isArray(input)) return input.filter((h) => h && h.date);
  if (input && Array.isArray(input.holidays)) return input.holidays.filter((h) => h && h.date);
  return [];
}

export async function getHolidays(year) {
  const { data } = await api.get('/api/leaves/holidays/', { params: { year } });
  return normalizeHolidaysPayload(unwrap({ data }));
}

/** Admin list for current calendar year (2026 while testing; auto becomes 2027 from Jan). */
export async function loadAdminHolidayList() {
  const y = new Date().getFullYear();
  const packs = await Promise.all([getHolidays(y)]);
  const map = new Map();
  packs.forEach((p) => coerceHolidayList(p).forEach((h) => map.set(h.id, h)));
  const list = Array.from(map.values()).sort((a, b) =>
    String(a.date).localeCompare(String(b.date))
  );
  const years = [...new Set(list.map((h) => h.date?.slice(0, 4)).filter(Boolean))];
  return { holidays: list, years };
}

export async function getHolidaysMerged() {
  const y = new Date().getFullYear();
  const [a, b] = await Promise.all([getHolidays(y), getHolidays(y + 1)]);
  const map = new Map();
  [...(a.holidays || []), ...(b.holidays || [])].forEach((h) => map.set(h.id, h));
  return {
    holidays: Array.from(map.values()).sort((x, y) => String(x.date).localeCompare(String(y.date))),
    optionalQuota: a.optionalQuota,
  };
}