let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export function notifyUnauthorized() {
  unauthorizedHandler?.();
}

export function clearAdminSession() {
  localStorage.removeItem('sa_admin_token');
  localStorage.removeItem('sa_admin_refresh');
  localStorage.removeItem('sa_admin_user');
}