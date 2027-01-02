import { PermissionsAndroid, Platform } from 'react-native';
import Geolocation from '@react-native-community/geolocation';

Geolocation.setRNConfiguration({
  skipPermissionRequests: false,
  authorizationLevel: 'whenInUse',
  locationProvider: 'playServices',
});

/** Whether location is already allowed, without showing a prompt. */
export async function hasLocationPermission() {
  if (Platform.OS === 'android') {
    const P = PermissionsAndroid.PERMISSIONS;
    return (
      (await PermissionsAndroid.check(P.ACCESS_COARSE_LOCATION)) ||
      (await PermissionsAndroid.check(P.ACCESS_FINE_LOCATION))
    );
  }
  return null; // iOS has no silent check here; callers ask instead.
}

let blockedForever = false;

async function requestPermission() {
  if (Platform.OS === 'android') {
    const P = PermissionsAndroid.PERMISSIONS;
    const R = PermissionsAndroid.RESULTS;
    // Ask for both: Android shows one prompt with "Precise" and "Approximate".
    const res = await PermissionsAndroid.requestMultiple([P.ACCESS_FINE_LOCATION, P.ACCESS_COARSE_LOCATION]);
    const granted = res[P.ACCESS_COARSE_LOCATION] === R.GRANTED || res[P.ACCESS_FINE_LOCATION] === R.GRANTED;
    // "Don't ask again": the prompt will never show again, only Settings helps.
    blockedForever = !granted && res[P.ACCESS_COARSE_LOCATION] === R.NEVER_ASK_AGAIN;
    return granted;
  }
  return new Promise((resolve) => {
    Geolocation.requestAuthorization(
      () => resolve(true),
      () => resolve(false),
    );
  });
}

function readPosition(options, provider, limitMs) {
  Geolocation.setRNConfiguration({
    skipPermissionRequests: false,
    authorizationLevel: 'whenInUse',
    locationProvider: provider,
  });
  return new Promise((resolve, reject) => {
    let done = false;
    let watchId = null;

    const cleanup = () => {
      clearTimeout(timer);
      if (watchId !== null) {
        try {
          Geolocation.clearWatch(watchId);
        } catch {
          // ignore cleanup errors from already-removed native listeners
        }
        watchId = null;
      }
    };

    // Our own deadline: the fused provider ignores `timeout` and can wait forever.
    // Always clearWatch on timeout so PlayServicesLocationManager cannot fire a
    // late callback into a nulled listener (fixes fatal NPE crash).
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      cleanup();
      reject({ code: 3, message: 'Location request timed out' });
    }, limitMs);

    watchId = Geolocation.watchPosition(
      (pos) => {
        if (done) return;
        done = true;
        cleanup();
        resolve(pos);
      },
      (err) => {
        if (done) return;
        done = true;
        cleanup();
        reject(err);
      },
      options,
    );
  });
}

let inFlightLocation = null;

/**
 * Up to three quick tries, about 20 seconds at most:
 *  1. Google fused location (Wi-Fi and cell towers, works with approximate
 *     permission indoors); a position from the last 30 minutes is accepted
 *     instantly.
 *  2. Android's own network provider.
 *  3. Fused again, any cached position from the last day.
 * A permission error is never retried.
 */
async function currentPosition() {
  const tries = [
    ['playServices', { enableHighAccuracy: true, maximumAge: 30 * 60 * 1000, interval: 1000, fastestInterval: 500, timeout: 9000 }, 9000],
    ['android', { enableHighAccuracy: false, maximumAge: 30 * 60 * 1000, timeout: 7000 }, 7500],
    ['playServices', { enableHighAccuracy: false, maximumAge: 24 * 60 * 60 * 1000, interval: 1000, timeout: 4000 }, 4000],
    // GPS, only works with precise permission; slower but needs no network location.
    ['android', { enableHighAccuracy: true, maximumAge: 30 * 60 * 1000, timeout: 15000 }, 15500],
  ];
  const notes = [];
  for (const [provider, options, limit] of tries) {
    try {
      return await readPosition(options, provider, limit);
    } catch (e) {
      if (e?.code === 1) throw e;
      notes.push(`${provider === 'android' ? 'android' : 'google'}: ${e?.message ?? 'failed'}`);
    }
  }
  // Preview builds show what each try said, so a failure can be diagnosed.
  const err = { code: 3, message: 'Location request timed out', detail: notes.join(' · ') };
  throw err;
}

/**
 * Ask for foreground location permission and read a single coarse fix.
 *
 * Low accuracy on purpose: the Grid only needs neighbourhood-level position,
 * the server fuzzes it further, and low accuracy is faster and less of a
 * battery / privacy cost.
 */
export function getCurrentLocation() {
  if (inFlightLocation) return inFlightLocation;
  inFlightLocation = (async () => {
    try {
      const granted = await requestPermission();
      if (!granted) {
        return {
          ok: false,
          reason: blockedForever ? 'blocked' : 'denied',
          message: 'Location permission is off. Enable it in Settings to see people near you.',
        };
      }

      const pos = await currentPosition();
      return { ok: true, lat: pos.coords.latitude, lng: pos.coords.longitude };
    } catch (e) {
      // GeolocationError codes: 1 permission denied, 2 position unavailable
      // (location services off), 3 timeout.
      if (e?.code === 1) {
        return {
          ok: false,
          reason: 'denied',
          message: 'Location permission is off. Enable it in Settings to see people near you.',
        };
      }
      if (e?.code === 2) {
        return {
          ok: false,
          reason: 'unavailable',
          message: `Location services are turned off on this device.${e?.message ? `\n\n${e.message}` : ''}`,
        };
      }
      if (e?.code === 3) {
        return {
          ok: false,
          reason: 'timeout',
          message: `Couldn’t find your location. Check that Location is on, move near a window, and tap Try again.${e?.detail ? `\n\n${e.detail}` : ''}`,
        };
      }
      return {
        ok: false,
        reason: 'error',
        message: e?.message || 'Couldn’t get your location.',
      };
    } finally {
      inFlightLocation = null;
    }
  })();
  return inFlightLocation;
}
