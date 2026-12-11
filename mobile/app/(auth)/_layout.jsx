import { Stack } from 'expo-router';

export default function AuthLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="login" />
      <Stack.Screen name="forgot-password" options={{ headerShown: true, title: 'Forgot password' }} />
      <Stack.Screen name="reset-password" options={{ headerShown: true, title: 'New password' }} />
    </Stack>
  );
}