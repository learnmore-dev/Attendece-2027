import * as Location from 'expo-location';
import { Linking, Platform } from 'react-native';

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
export async function getCheckInLocationOptional(positionTimeoutMs = 10000) {
  try {
    const servicesOn = await Location.hasServicesEnabledAsync();
    if (!servicesOn) return null;

    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return null;

    const position = await withTimeout(
      Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      }),
      positionTimeoutMs
    );

    const { latitude, longitude, accuracy } = position.coords;
    if (latitude == null || longitude == null) return null;

    const lat = round6(latitude);
    const lng = round6(longitude);
    let address = '';

    try {
      const places = await withTimeout(
        Location.reverseGeocodeAsync({ latitude: lat, longitude: lng }),
        3500
      );
      address = formatPlace(places?.[0]);
    } catch {
      address = '';
    }

    return {
      latitude: lat,
      longitude: lng,
      accuracy_m: accuracy ?? null,
      address: address || formatCoords(lat, lng) || '',
    };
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