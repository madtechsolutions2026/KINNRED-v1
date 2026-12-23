/**
 * Thin client for the backend's /api/v1/admin routes (DECISIONS.md D-077).
 *
 * The admin session token lives in sessionStorage: it is gone when the tab
 * closes, and it is never shared with the app-user session (different secret,
 * different token type — the backend rejects either one on the other side).
 */

const BASE = `${(import.meta.env.VITE_API_URL ?? 'http://localhost:3000').replace(/\/$/, '')}/api/v1/admin`;
const TOKEN_KEY = 'kinnred-admin-token';

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

let onUnauthorized = null;
export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

export const session = {
  get: () => sessionStorage.getItem(TOKEN_KEY),
  set: (t) => sessionStorage.setItem(TOKEN_KEY, t),
  clear: () => sessionStorage.removeItem(TOKEN_KEY),
};

async function request(method, path, body) {
  const token = session.get();
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        ...(body !== undefined && { 'content-type': 'application/json' }),
        ...(token && { authorization: `Bearer ${token}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check VITE_API_URL and CORS_ORIGINS.');
  }

  const text = await res.text();
  const json = text ? JSON.parse(text) : {};

  if (!res.ok) {
    if (res.status === 401 && path !== '/auth/login') onUnauthorized?.();
    const msg = json.message;
    throw new ApiError(
      res.status,
      Array.isArray(msg)
        ? msg.join(', ')
        : typeof msg === 'string'
          ? msg
          : `Request failed (${res.status})`,
    );
  }
  return json;
}

const qs = (params) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};

// ------------------------------------------------------------------ types

// -------------------------------------------------------------- endpoints

export const api = {
  login: (email, password) => request('POST', '/auth/login', { email, password }),
  me: () => request('GET', '/me'),
  changePassword: (currentPassword, newPassword) =>
    request('POST', '/me/password', { currentPassword, newPassword }),

  stats: () => request('GET', '/stats'),

  testNotification: (publicShortId, title, body) =>
    request('POST', '/notifications/test', { publicShortId, title, body }),

  users: (p) => request('GET', `/users${qs(p)}`),
  user: (shortId) => request('GET', `/users/${encodeURIComponent(shortId)}`),
  suspend: (shortId, reason) =>
    request('POST', `/users/${encodeURIComponent(shortId)}/suspend`, { reason }),
  unsuspend: (shortId, reason) =>
    request('POST', `/users/${encodeURIComponent(shortId)}/unsuspend`, { reason }),
  unverify: (shortId, reason) =>
    request('POST', `/users/${encodeURIComponent(shortId)}/unverify`, { reason }),

  verification: (p) => request('GET', `/verification${qs(p)}`),
  verificationImages: (id) => request('GET', `/verification/${encodeURIComponent(id)}/images`),
  decide: (id, outcome, reason) =>
    request('POST', `/verification/${encodeURIComponent(id)}/decide`, {
      outcome,
      ...(reason && { reason }),
    }),

  circles: (p) => request('GET', `/circles${qs(p)}`),
  deleteCircle: (shortId, reason) =>
    request('DELETE', `/circles/${encodeURIComponent(shortId)}`, { reason }),

  reports: (p) => request('GET', `/reports${qs(p)}`),
  resolveReport: (id, body) => request('POST', `/reports/${encodeURIComponent(id)}/resolve`, body),

  audit: (p) => request('GET', `/audit${qs(p)}`),

  admins: () => request('GET', '/admins'),
  createAdmin: (email, name, role) => request('POST', '/admins', { email, name, role }),
  updateAdmin: (id, patch) => request('PATCH', `/admins/${encodeURIComponent(id)}`, patch),
  resetAdminPassword: (id) => request('POST', `/admins/${encodeURIComponent(id)}/reset-password`),
};
