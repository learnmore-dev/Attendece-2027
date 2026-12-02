import api, { unwrap } from './api';

export async function getTodayAttendance() {
  const { data } = await api.get('/api/attendance/today/');
  return unwrap({ data });
}

export async function checkIn(notes = '') {
  const { data } = await api.post('/api/attendance/check-in/', { notes });
  return unwrap({ data });
}

export async function checkOut(notes = '') {
  const { data } = await api.post('/api/attendance/check-out/', { notes });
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