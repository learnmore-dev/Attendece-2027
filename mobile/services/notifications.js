/**
 * Local notifications are disabled in Expo Go (requires a dev build + expo-notifications).
 * Re-enable after: npx expo install expo-notifications && add plugin in app.json
 */
export async function registerForPushNotificationsAsync() {
  return null;
}

export async function scheduleDailyCheckInReminder() {
  // no-op
}