import { NativeModules, Platform } from 'react-native';

/** Where release builds talk to (the Railway server). Override with KINNRED_API_URL. */
export const PRODUCTION_API_URL = 'https://api-production-f32dede0.up.railway.app';

/**
 * Resolve the API base URL.
 *
 * Priority:
 *  1. KINNRED_API_URL, if set when the JS bundle is built
 *     (e.g. `KINNRED_API_URL=https://staging... npm run android:apk`).
 *  2. Release builds                -> PRODUCTION_API_URL (the Railway server)
 *  3. Dev on Android emulator       -> http://10.0.2.2:3000  (host loopback)
 *  4. Dev on a physical device      -> the Metro host's LAN IP, :3000
 *  5. Dev on the iOS simulator      -> http://localhost:3000
 *
 * The backend serves everything under /api/v1 (see backend/src/main.ts) except
 * bare /health.
 */
function resolveBaseUrl() {
  const explicit = process.env.KINNRED_API_URL;
  if (explicit) return explicit.replace(/\/+$/, '');
  if (!__DEV__) return PRODUCTION_API_URL;

  const port = 3000;
  // The JS bundle comes from Metro on the dev machine; the backend runs there too.
  const scriptURL = NativeModules.SourceCode?.getConstants?.().scriptURL ?? '';
  const host = scriptURL.match(/^https?:\/\/([^/:]+)/)?.[1];
  if (host && host !== 'localhost' && host !== '127.0.0.1') return `http://${host}:${port}`;
  if (Platform.OS === 'android') return `http://10.0.2.2:${port}`;
  return `http://localhost:${port}`;
}

/** Scheme + host + port, no path. Used for the socket.io connection. */
export const API_ORIGIN = resolveBaseUrl();
export const API_BASE = `${API_ORIGIN}/api/v1`;

export class ApiError extends Error {
  status;
  payload;

  constructor(status, payload) {
    const msg = payload
      ? Array.isArray(payload.message)
        ? payload.message.join('\n')
        : payload.message
      : `Request failed (${status})`;
    super(msg);
    this.name = 'ApiError';
    this.status = status;
    this.payload = payload;
  }
}

/** Unauthenticated request. Used by the auth endpoints (which mint the token). */
export async function apiFetch(path, { method = 'GET', body, token, signal } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (cause) {
    throw new ApiError(0, {
      statusCode: 0,
      message: 'Can’t reach Kinnred. Check your connection and that the API is running.',
      error: String(cause),
    });
  }

  const text = await res.text();
  const data = text ? JSON.parse(text) : undefined;

  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

// ---------------------------------------------------------------------------
// Authenticated client
// ---------------------------------------------------------------------------

let tokens = null;
let onRefreshed = null;
let onLost = null;
let refreshInFlight = null;

/**
 * Wire the auth client to the AuthProvider. `refreshed` persists a rotated
 * pair; `lost` triggers sign-out when the session can no longer be recovered.
 */
export function configureAuthClient(opts) {
  tokens = opts.tokens;
  onRefreshed = opts.onRefreshed;
  onLost = opts.onLost;
}

/** Update just the tokens (e.g. right after sign-in). */
export function setAuthTokens(next) {
  tokens = next;
}

async function refreshTokens() {
  if (!tokens) throw new ApiError(401, undefined);
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const next = await apiFetch('/auth/refresh', {
        method: 'POST',
        body: { refreshToken: tokens.refreshToken },
      });
      const pair = {
        accessToken: next.accessToken,
        refreshToken: next.refreshToken,
      };
      tokens = pair;
      onRefreshed?.(pair);
      return pair;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

/**
 * Authenticated request. Attaches the bearer token, and on a 401 does a
 * single-flight refresh + one retry before giving up and signing the user out.
 */
export async function authedFetch(path, opts = {}) {
  if (!tokens) {
    // No token in hand yet. Do NOT sign the user out here — this also fires in
    // the brief window between a stored session loading and the client being
    // configured. A genuine expiry is caught by the refresh path below.
    throw new ApiError(401, { statusCode: 401, message: 'Not signed in' });
  }

  try {
    return await apiFetch(path, { ...opts, token: tokens.accessToken });
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 401) throw e;

    try {
      const fresh = await refreshTokens();
      return await apiFetch(path, { ...opts, token: fresh.accessToken });
    } catch {
      tokens = null;
      onLost?.();
      throw new ApiError(401, {
        statusCode: 401,
        message: 'Your session expired. Please sign in again.',
      });
    }
  }
}
