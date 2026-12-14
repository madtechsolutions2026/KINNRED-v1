import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

/**
 * Persisted session. Kept deliberately small — the access token is short-lived
 * (15m, see backend JWT_ACCESS_TTL) and the refresh token is the real
 * credential, so both must survive an app restart.
 */
const KEY = 'kinnred.session.v1';

/**
 * SecureStore is native-only. On web it throws, so fall back to localStorage —
 * acceptable for the dev web target we use to iterate on screens; a real web
 * client would need a different strategy.
 */
const webStore = {
  getItem: (k) =>
    Promise.resolve(typeof localStorage !== 'undefined' ? localStorage.getItem(k) : null),
  setItem: (k, v) => {
    if (typeof localStorage !== 'undefined') localStorage.setItem(k, v);
    return Promise.resolve();
  },
  removeItem: (k) => {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(k);
    return Promise.resolve();
  },
};

const store =
  Platform.OS === 'web'
    ? webStore
    : {
        getItem: (k) => SecureStore.getItemAsync(k),
        setItem: (k, v) => SecureStore.setItemAsync(k, v),
        removeItem: (k) => SecureStore.deleteItemAsync(k),
      };

export async function loadSession() {
  try {
    const raw = await store.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed.accessToken || !parsed.refreshToken) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function saveSession(s) {
  await store.setItem(KEY, JSON.stringify(s));
}

export async function clearSession() {
  await store.removeItem(KEY);
}
