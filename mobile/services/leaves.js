import api, { unwrap } from './api';

export async function getLeaveTypes() {
  const { data } = await api.get('/api/leaves/types/');
  return unwrap({ data }) ?? [];
}

export async function applyLeave(payload) {
  const { data } = await api.post('/api/leaves/apply/', payload);
  return unwrap({ data });
}

export async function getMyLeaves(status = '') {
  const { data } = await api.get('/api/leaves/my-leaves/', { params: status ? { status } : {} });
  const body = data;
  if (body?.pagination) return body.data;
  return unwrap({ data }) ?? [];
}

export async function getHolidays(year) {
  const { data } = await api.get('/api/leaves/holidays/', { params: { year } });
  return unwrap({ data }) ?? [];
}

export async function selectOptionalHoliday(holidayId) {
  const { data } = await api.post('/api/leaves/holidays/select/', { holiday_id: holidayId });
  return unwrap({ data });
}