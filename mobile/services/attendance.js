import api, { unwrap } from './api';

export async function getTodayAttendance() {
  const { data } = await api.get('/api/attendance/today/');
  return unwrap({ data });
}

export async function checkIn({ notes = '', location = null } = {}) {
  const body = { notes };
  if (location?.latitude != null && location?.longitude != null) {
    body.latitude = location.latitude;
    body.longitude = location.longitude;
    if (location.accuracy_m != null) body.accuracy_m = location.accuracy_m;
    if (location.address) body.location_address = location.address;
  }
  const { data } = await api.post('/api/attendance/check-in/', body, { timeout: 45000 });
  return unwrap({ data });
}

export async function checkOut({ notes = '', location = null } = {}) {
  const payload = { notes };
  if (location?.latitude != null && location?.longitude != null) {
    payload.latitude = location.latitude;
    payload.longitude = location.longitude;
    if (location.accuracy_m != null) payload.accuracy_m = location.accuracy_m;
    if (location.address) payload.location_address = location.address;
  }
  const res = await api.post('/api/attendance/check-out/', payload, { timeout: 45000 });
  const checkoutMessage = res.data?.message || '';
  const record = unwrap(res);
  return { ...(record || {}), _checkoutMessage: checkoutMessage };
}

export async function getAttendanceSettings() {
  const { data } = await api.get('/api/attendance/settings/');
  return unwrap({ data });
}

export async function getMonthlyHistory(month, year) {
  const { data } = await api.get('/api/attendance/history/', {
    params: { month, year },
  });
  return unwrap({ data }) ?? [];
}

export async function getMonthlySummary(month, year) {
  const { data } = await api.get('/api/attendance/monthly-summary/', {
    params: { month, year },
  });
  return unwrap({ data });
}

export async function getLeaveBalances(year, month) {
  const { data } = await api.get('/api/leaves/balance/', {
    params: { year, month },
  });
  return unwrap({ data }) ?? [];
}