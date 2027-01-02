import * as Location from 'expo-location';
import Constants from 'expo-constants';
import { Linking, Platform } from 'react-native';

/** Expo Go loads this project inside the Expo Go app — Android permissions are under Expo Go, not SmartAttend. */
export function locationSettingsHint() {
  const isExpoGo = Constants.appOwnership === 'expo';
  if (Platform.OS === 'android') {
    return isExpoGo
      ? 'Settings → Apps → Expo Go → Permissions → Location → Allow (while using the app).'
      : 'Settings → Apps → SmartAttend → Permissions → Location → Allow.';
  }
  return isExpoGo
    ? 'Settings → Expo Go → Location → While Using the App.'
    : 'Settings → SmartAttend → Location → While Using the App.';
}

export async function openAppSettings() {
  try {
    await Linking.openSettings();
  } catch {
    /* ignore */
  }
}

function round6(n) {
  return Math.round(Number(n) * 1e6) / 1e6;
}

async function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error('timeout')), ms);
    }),
  ]);
}

/**
 * GPS for check-in/out. Address optional — check-in API must not wait on slow geocode.
 */
/**
 * GPS required for login / check-in / check-out (server geofence). Throws user-friendly errors.
 */
function positionFromWatch(timeoutMs) {
  return new Promise((resolve, reject) => {
    let sub = null;
    const timer = setTimeout(() => {
      sub?.remove();
      reject(new Error('timeout'));
    }, timeoutMs);
    Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.High,
        distanceInterval: 0,
        timeInterval: 1000,
      },
      (pos) => {
        if (pos?.coords?.latitude != null && pos?.coords?.longitude != null) {
          clearTimeout(timer);
          sub?.remove();
          resolve(pos);
        }
      }
    )
      .then((subscription) => {
        sub = subscription;
      })
      .catch((e) => {
        clearTimeout(timer);
        reject(e);
      });
  });
}

async function readPosition(positionTimeoutMs) {
  try {
    const last = await Location.getLastKnownPositionAsync();
    if (last?.coords?.latitude != null && last?.coords?.longitude != null) {
      return last;
    }
  } catch {
    /* ignore */
  }

  const attempts = [
    () =>
      Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
        mayShowUserSettingsDialog: true,
      }),
    () =>
      Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
        mayShowUserSettingsDialog: true,
      }),
    () => positionFromWatch(Math.min(positionTimeoutMs, 15000)),
  ];

  for (const attempt of attempts) {
    try {
      return await withTimeout(attempt(), positionTimeoutMs);
    } catch {
      /* next strategy */
    }
  }
  return null;
}

function coordsToPayload(position) {
  const { latitude, longitude, accuracy } = position.coords;
  const lat = round6(latitude);
  const lng = round6(longitude);
  return { lat, lng, accuracy, latitude: lat, longitude: lng, accuracy_m: accuracy ?? null };
}

async function attachAddress(payload) {
  let address = '';
  try {
    const places = await withTimeout(
      Location.reverseGeocodeAsync({ latitude: payload.latitude, longitude: payload.longitude }),
      5000
    );
    address = formatPlace(places?.[0]);
  } catch {
    address = '';
  }
  return {
    latitude: payload.latitude,
    longitude: payload.longitude,
    accuracy_m: payload.accuracy_m,
    address: address || formatCoords(payload.latitude, payload.longitude) || '',
  };
}

/**
 * Call from a button press (Login / Check-in) so Android shows the system Allow/Deny dialog.
 */
export async function ensureLocationPermission() {
  const servicesOn = await Location.hasServicesEnabledAsync();
  if (!servicesOn) {
    const err = new Error('Turn on Location in quick settings (GPS), then tap Login again.');
    err.code = 'LOCATION_SERVICES_OFF';
    throw err;
  }

  let permission = await Location.getForegroundPermissionsAsync();
  if (permission.status !== 'granted') {
    permission = await Location.requestForegroundPermissionsAsync();
  }

  if (permission.status === 'granted') {
    return true;
  }

  const err = new Error(
    permission.canAskAgain === false
      ? 'Location is blocked. Allow Location for this app in Settings, then try again.'
      : 'Tap Allow when your phone asks for location, then try Login again.'
  );
  err.code = 'LOCATION_PERMISSION_DENIED';
  throw err;
}

export async function getRequiredLocation(positionTimeoutMs = 30000) {
  await ensureLocationPermission();
  const position = await readPosition(positionTimeoutMs);
  if (!position?.coords) {
    const err = new Error('Getting GPS fix… try again in a few seconds near a window or outdoors.');
    err.code = 'LOCATION_NO_FIX';
    throw err;
  }
  return attachAddress(coordsToPayload(position));
}

/** Check-in/out: try hard for GPS; WFH may continue without fix (server saves coords when present). */
export async function getAttendanceLocation({ workFromHome = false } = {}) {
  await ensureLocationPermission();

  const position = await readPosition(workFromHome ? 25000 : 30000);
  if (position?.coords) {
    return attachAddress(coordsToPayload(position));
  }

  if (workFromHome) {
    return null;
  }

  const err = new Error('Could not get GPS for check-in. Wait a few seconds and try again.');
  err.code = 'LOCATION_NO_FIX';
  throw err;
}

export async function getCheckInLocationOptional(positionTimeoutMs = 15000) {
  try {
    await ensureLocationPermission();
    const position = await readPosition(positionTimeoutMs);
    if (!position?.coords) return null;
    return attachAddress(coordsToPayload(position));
  } catch {
    return null;
  }
}

export function formatPlace(place) {
  if (!place) return '';
  const seen = new Set();
  const parts = [];
  for (const key of ['name', 'street', 'streetNumber', 'district', 'subregion', 'city', 'region']) {
    const val = place[key];
    if (val && !seen.has(val)) {
      seen.add(val);
      parts.push(String(val));
    }
  }
  if (place.postalCode) parts.push(place.postalCode);
  if (place.country && !seen.has(place.country)) parts.push(place.country);
  return parts.join(', ');
}

export function formatCoords(lat, lng) {
  if (lat == null || lng == null) return null;
  const la = Number(lat);
  const ln = Number(lng);
  if (Number.isNaN(la) || Number.isNaN(ln)) return null;
  return `${la.toFixed(6)}, ${ln.toFixed(6)}`;
}

export function mapsUrl(lat, lng) {
  const la = Number(lat);
  const ln = Number(lng);
  if (Number.isNaN(la) || Number.isNaN(ln)) return null;
  const label = encodeURIComponent('Attendance');
  if (Platform.OS === 'ios') {
    return `maps:0,0?q=${label}@${la},${ln}`;
  }
  return `https://www.google.com/maps?q=${la},${ln}`;
}

export async function openMaps(lat, lng) {
  const url = mapsUrl(lat, lng);
  if (!url) return;
  try {
    await Linking.openURL(url);
  } catch {
    /* ignore */
  }
}