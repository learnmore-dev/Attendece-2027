import axios from 'axios';

const baseURL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';

const api = axios.create({ baseURL, headers: { 'Content-Type': 'application/json' } });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('sa_admin_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export function unwrap(res) {
  const body = res.data;
  if (body?.success === false) throw new Error(body.message || 'Request failed');
  return body?.data ?? body;
}

export function unwrapList(res) {
  const body = res.data;
  if (body?.success === false) throw new Error(body.message || 'Request failed');
  return { data: body.data, pagination: body.pagination };
}

export async function login(email, password) {
  const res = await api.post('/api/auth/login/', { email, password });
  const payload = unwrap(res);
  if (!payload.user?.is_staff) throw new Error('Admin account required.');
  localStorage.setItem('sa_admin_token', payload.access);
  localStorage.setItem('sa_admin_refresh', payload.refresh);
  return payload.user;
}

export async function getDashboard() {
  return unwrap(await api.get('/api/admin/dashboard/'));
}

export async function getEmployees(params) {
  return unwrapList(await api.get('/api/admin/employees/', { params }));
}

export async function createEmployee(data) {
  return unwrap(await api.post('/api/admin/employees/', data));
}

export async function updateEmployee(id, data) {
  return unwrap(await api.put(`/api/admin/employees/${id}/`, data));
}

export async function deleteEmployee(id, permanent = false) {
  return unwrap(
    await api.delete(`/api/admin/employees/${id}/`, { params: permanent ? { confirm: 'true' } : {} })
  );
}

export async function getAttendance(params) {
  return unwrapList(await api.get('/api/admin/attendance/', { params }));
}

export async function getPending() {
  return unwrapList(await api.get('/api/admin/attendance/pending/'));
}

export async function patchAttendance(id, data) {
  return unwrap(await api.patch(`/api/admin/attendance/${id}/`, data));
}

export async function resolvePending(id, data) {
  return unwrap(await api.post(`/api/admin/attendance/${id}/resolve-pending/`, data));
}

export async function getLeaves(params) {
  return unwrapList(await api.get('/api/admin/leaves/', { params }));
}

export async function leaveAction(id, action, admin_comment = '') {
  return unwrap(await api.post(`/api/admin/leaves/${id}/`, { action, admin_comment }));
}

export async function getHolidays() {
  return unwrapList(await api.get('/api/admin/holidays/'));
}

export async function saveHoliday(data, id) {
  if (id) return unwrap(await api.patch(`/api/admin/holidays/${id}/`, data));
  return unwrap(await api.post('/api/admin/holidays/', data));
}

export async function removeHoliday(id) {
  return unwrap(await api.delete(`/api/admin/holidays/${id}/`));
}

export function reportUrl(report, params = {}) {
  const q = new URLSearchParams({ report, format: 'xlsx', ...params });
  return `${baseURL}/api/admin/reports/export/?${q}`;
}

export default api;