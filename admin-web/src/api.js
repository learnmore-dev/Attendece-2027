import axios from 'axios';
import { notifyUnauthorized } from './authSession';
import { resolveApiBase } from './utils/apiBase';

const baseURL = resolveApiBase();

const api = axios.create({ baseURL, headers: { 'Content-Type': 'application/json' } });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('sa_admin_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

function errMessage(err) {
  if (!err?.response) {
    return `Cannot reach backend (${baseURL}). Check API is running and VITE_API_URL matches your server port.`;
  }
  const body = err?.response?.data;
  if (body?.details && typeof body.details === 'object') {
    const parts = Object.entries(body.details).map(([field, msgs]) => {
      const text = Array.isArray(msgs) ? msgs.join(' ') : String(msgs);
      return `${field}: ${text}`;
    });
    if (parts.length) {
      return `${body.message || 'Validation failed'} — ${parts.join('; ')}`;
    }
  }
  if (body?.message) return body.message;
  if (body?.detail) return body.detail;
  if (body?.details) return JSON.stringify(body.details);
  return err?.message || 'Request failed';
}

export function unwrap(res) {
  const body = res.data;
  if (body?.success === false) throw new Error(body.message || 'Request failed');
  return body?.data ?? body;
}

async function blobErrorMessage(blob) {
  try {
    const text = await blob.text();
    const j = JSON.parse(text);
    return j.message || j.detail || text.slice(0, 200);
  } catch {
    return 'Download failed';
  }
}

api.interceptors.response.use(
  (r) => r,
  async (err) => {
    const status = err?.response?.status;
    if (status === 401 || status === 403) {
      notifyUnauthorized();
    }
    if (status === 404 && err?.config?.responseType === 'blob') {
      return Promise.reject(
        new Error(
          'Export URL not found. Restart the backend, confirm you are logged in as admin, select month and year, then try again.'
        )
      );
    }
    return Promise.reject(new Error(errMessage(err)));
  }
);

export function unwrapList(res) {
  const body = res.data;
  if (body?.success === false) throw new Error(body.message || 'Request failed');
  return { data: body.data, pagination: body.pagination };
}

export async function login(loginId, password) {
  const res = await api.post('/api/auth/login/', { login: loginId.trim(), password });
  const payload = unwrap(res);
  const user = payload.user;
  if (!user?.is_staff && !user?.profile) {
    throw new Error('Employee profile not found. Contact your administrator.');
  }
  localStorage.setItem('sa_admin_token', payload.access);
  localStorage.setItem('sa_admin_refresh', payload.refresh);
  return user;
}

export function homePathForUser(user) {
  if (!user) return '/login';
  return user.is_staff ? '/' : '/employee';
}

export async function getTodayAttendance() {
  return unwrap(await api.get('/api/attendance/today/'));
}

export async function checkIn(body = {}) {
  return unwrap(await api.post('/api/attendance/check-in/', body));
}

export async function checkOut(notes = '') {
  return unwrap(await api.post('/api/attendance/check-out/', { notes }));
}

export async function getLeaveBalances(params) {
  return unwrap(await api.get('/api/leaves/balance/', { params })) ?? [];
}

export async function getMyLeaves(params) {
  const { data } = unwrapList(await api.get('/api/leaves/my-leaves/', { params }));
  return data ?? [];
}

export async function getDashboard(params) {
  return unwrap(await api.get('/api/admin/dashboard/', { params }));
}

export async function getSocialDailyReport(date) {
  return unwrap(await api.get('/api/admin/social/daily/', { params: date ? { date } : {} }));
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

export async function setEmployeeActive(id, isActive) {
  return unwrap(await api.patch(`/api/admin/employees/${id}/`, { is_active: !!isActive }));
}

export async function reactivateEmployee(id) {
  return unwrap(await api.post(`/api/admin/employees/${id}/reactivate/`));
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

export async function getAdminLeaveBalances(params = {}) {
  return unwrap(await api.get('/api/admin/leaves/balances/', { params }));
}

export async function leaveAction(id, action, admin_comment = '') {
  const res = await api.post(`/api/admin/leaves/${id}/`, { action, admin_comment });
  const body = res.data;
  if (body?.success === false) throw new Error(body.message || 'Request failed');
  return body?.message || body?.data;
}

/** Admin: create leave record (optional auto-approve). */
export async function createAdminLeave(data) {
  return unwrap(await api.post('/api/admin/leaves/', data));
}

/** Week off / CL yearly allocated days adjust. */
export async function patchLeaveBalance(data) {
  return unwrap(await api.patch('/api/admin/leaves/balances/', data));
}

export async function getLeaveTypes() {
  return unwrap(await api.get('/api/admin/leaves/types/'));
}

export async function createLeaveType(data) {
  return unwrap(await api.post('/api/admin/leaves/types/', data));
}

export async function updateLeaveType(id, data) {
  return unwrap(await api.patch(`/api/admin/leaves/types/${id}/`, data));
}

export async function deleteLeaveType(id) {
  return unwrap(await api.delete(`/api/admin/leaves/types/${id}/`));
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

function filenameFromDisposition(header) {
  if (!header) return '';
  const m = /filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i.exec(header);
  return m ? decodeURIComponent(m[1].trim()) : '';
}

/** Excel/PDF download with auth (same axios session as rest of admin). */
export async function downloadReport(report, params = {}) {
  const url = '/api/admin/attendance/export/monthly/';
  const query =
    report === 'monthly'
      ? {
          report: 'monthly',
          format: 'xlsx',
          year: params.year,
          month: params.month,
          ...(params.employee ? { employee: params.employee } : {}),
        }
      : { report, format: 'xlsx', ...params };

  const res = await api.get(url, {
    params: query,
    responseType: 'blob',
  });
  const type = res.headers['content-type'] || '';
  if (type.includes('application/json') || res.data?.type?.includes('json')) {
    throw new Error(await blobErrorMessage(res.data));
  }
  const name =
    filenameFromDisposition(res.headers['content-disposition']) ||
    (report === 'monthly' && params.year && params.month
      ? `attendance-${params.year}-${String(params.month).padStart(2, '0')}.xlsx`
      : `${report}.xlsx`);
  return { blob: res.data, filename: name };
}

export function saveDownloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 3000);
}

export default api;