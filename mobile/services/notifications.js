import * as Notifications from 'expo-notifications';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export async function registerForPushNotifications() {
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== 'granted') return null;
  return Notifications.getExpoPushTokenAsync().catch(() => null);
}

export async function scheduleCheckoutReminder(eveningHour = 18) {
  await Notifications.cancelAllScheduledNotificationsAsync();
  return Notifications.scheduleNotificationAsync({
    content: {
      title: 'SmartAttend',
      body: 'Remember to check out before leaving.',
    },
    trigger: {
      hour: eveningHour,
      minute: 0,
      repeats: true,
    },
  });
}