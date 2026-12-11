import api, { unwrap } from './api';

export async function getSocialTodayStatus() {
  const res = await api.get('/api/social/today/');
  return unwrap(res);
}

export async function markSocialLiked(platformId) {
  const res = await api.post('/api/social/engage/', { platform_id: platformId });
  return unwrap(res);
}