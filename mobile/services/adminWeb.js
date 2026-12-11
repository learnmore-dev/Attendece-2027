import Constants from 'expo-constants';
import { resolveServiceUrl } from './networkHost';

const extra = Constants.expoConfig?.extra ?? {};

/** Admin panel — app ke andar WebView (external browser nahi). */
export function getAdminWebUrl() {
  const fromEnv = process.env.EXPO_PUBLIC_ADMIN_URL || extra.adminWebUrl;
  return resolveServiceUrl(fromEnv || '', 5173);
}