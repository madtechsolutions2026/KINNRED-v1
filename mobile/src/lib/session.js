import * as Keychain from 'react-native-keychain';

/**
 * Persisted session. Kept deliberately small — the access token is short-lived
 * (15m, see backend JWT_ACCESS_TTL) and the refresh token is the real
 * credential, so both must survive an app restart.
 *
 * Stored in the iOS Keychain / Android Keystore-backed storage, never in plain
 * AsyncStorage.
 */
const KEY = 'kinnred.session.v1';

const store = {
  async getItem(k) {
    const found = await Keychain.getGenericPassword({ service: k });
    return found ? found.password : null;
  },
  async setItem(k, v) {
    await Keychain.setGenericPassword('session', v, {
      service: k,
      accessible: Keychain.ACCESSIBLE.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    });
  },
  async removeItem(k) {
    await Keychain.resetGenericPassword({ service: k });
  },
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
