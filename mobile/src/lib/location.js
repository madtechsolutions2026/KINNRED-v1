import { PermissionsAndroid, Platform } from 'react-native';
import Geolocation from '@react-native-community/geolocation';

Geolocation.setRNConfiguration({
  skipPermissionRequests: false,
  authorizationLevel: 'whenInUse',
  locationProvider: 'auto',
});

/** Whether location is already allowed, without showing a prompt. */
export async function hasLocationPermission() {
  if (Platform.OS === 'android') {
    return PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION);
  }
  return null; // iOS has no silent check here; callers ask instead.
}

let blockedForever = false;

async function requestPermission() {
  if (Platform.OS === 'android') {
    const result = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
    );
    // "Don't ask again": the prompt will never show again, only Settings helps.
    blockedForever = result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN;
    return result === PermissionsAndroid.RESULTS.GRANTED;
  }
  return new Promise((resolve) => {
    Geolocation.requestAuthorization(
      () => resolve(true),
      () => resolve(false),
    );
  });
}

function currentPosition() {
  return new Promise((resolve, reject) => {
    Geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: false,
      timeout: 20000,
      maximumAge: 60000,
    });
  });
}

/**
 * Ask for foreground location permission and read a single coarse fix.
 *
 * Low accuracy on purpose: the Grid only needs neighbourhood-level position,
 * the server fuzzes it further, and low accuracy is faster and less of a
 * battery / privacy cost.
 */
export async function getCurrentLocation() {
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
        message: 'Location services are turned off on this device.',
      };
    }
    return {
      ok: false,
      reason: 'error',
      message: e?.message || 'Couldn’t get your location.',
    };
  }
}
