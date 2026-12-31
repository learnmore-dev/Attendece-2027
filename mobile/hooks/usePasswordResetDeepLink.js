import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect } from 'react';

function navigateToReset(queryParams) {
  const uid = queryParams?.uid;
  const token = queryParams?.token;
  if (!uid || !token) return false;
  router.push({
    pathname: '/(auth)/reset-password',
    params: {
      uid: String(uid),
      token: String(token),
      email: queryParams?.email ? String(queryParams.email) : '',
    },
  });
  return true;
}

function handleResetUrl(url) {
  if (!url || !url.includes('reset-password')) return;
  const parsed = Linking.parse(url);
  const host = (parsed.hostname || '').toLowerCase();
  const path = (parsed.path || '').replace(/^\//, '').toLowerCase();
  if (host === 'reset-password' || path === 'reset-password' || url.includes('reset-password')) {
    navigateToReset(parsed.queryParams);
  }
}

export function usePasswordResetDeepLink() {
  useEffect(() => {
    Linking.getInitialURL().then((url) => {
      if (url) handleResetUrl(url);
    });
    const sub = Linking.addEventListener('url', ({ url }) => handleResetUrl(url));
    return () => sub.remove();
  }, []);
}