import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

const KEY_BIOMETRIC = 'sa_biometric_unlock';
const KEY_LAST_LOGIN = 'sa_last_login_id';
const KEY_REMEMBER_DEVICE = 'sa_remember_device';
const KEY_REMEMBER_EMAIL = 'sa_remember_email';

export async function getBiometricCapability() {
  const hasHardware = await LocalAuthentication.hasHardwareAsync();
  const enrolled = await LocalAuthentication.isEnrolledAsync();
  const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
  let label = 'Biometric';
  if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
    label = 'Fingerprint';
  } else if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
    label = 'Face ID';
  }
  return {
    supported: hasHardware && enrolled,
    hasHardware,
    enrolled,
    label,
  };
}

export async function promptBiometric(message = 'Confirm your identity') {
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: message,
    cancelLabel: 'Cancel',
    disableDeviceFallback: false,
    fallbackLabel: 'Use passcode',
  });
  return result.success === true;
}

export async function isBiometricUnlockEnabled() {
  const v = await SecureStore.getItemAsync(KEY_BIOMETRIC);
  return v === '1';
}

export async function enableBiometricUnlock(loginId) {
  await SecureStore.setItemAsync(KEY_BIOMETRIC, '1');
  if (loginId) {
    await SecureStore.setItemAsync(KEY_LAST_LOGIN, loginId.trim().toLowerCase());
  }
}

export async function disableBiometricUnlock() {
  await SecureStore.deleteItemAsync(KEY_BIOMETRIC);
}

export async function getLastLoginId() {
  return SecureStore.getItemAsync(KEY_LAST_LOGIN);
}

export async function setRememberDevice(email, enabled) {
  if (enabled && email) {
    await SecureStore.setItemAsync(KEY_REMEMBER_DEVICE, '1');
    await SecureStore.setItemAsync(KEY_REMEMBER_EMAIL, email.trim().toLowerCase());
    await SecureStore.setItemAsync(KEY_LAST_LOGIN, email.trim().toLowerCase());
  } else {
    await SecureStore.deleteItemAsync(KEY_REMEMBER_DEVICE);
    await SecureStore.deleteItemAsync(KEY_REMEMBER_EMAIL);
  }
}

export async function isRememberDeviceEnabled() {
  return (await SecureStore.getItemAsync(KEY_REMEMBER_DEVICE)) === '1';
}

export async function getRememberedEmail() {
  return SecureStore.getItemAsync(KEY_REMEMBER_EMAIL);
}

export async function clearRememberDevice() {
  await SecureStore.deleteItemAsync(KEY_REMEMBER_DEVICE);
  await SecureStore.deleteItemAsync(KEY_REMEMBER_EMAIL);
}