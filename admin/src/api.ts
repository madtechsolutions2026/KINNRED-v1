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
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

export const session = {
  get: () => sessionStorage.getItem(TOKEN_KEY),
  set: (t: string) => sessionStorage.setItem(TOKEN_KEY, t),
  clear: () => sessionStorage.removeItem(TOKEN_KEY),
};

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = session.get();
  let res: Response;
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
  const json = text ? (JSON.parse(text) as Record<string, unknown>) : {};

  if (!res.ok) {
    if (res.status === 401 && path !== '/auth/login') onUnauthorized?.();
    const msg = json.message;
    throw new ApiError(
      res.status,
      Array.isArray(msg) ? msg.join(', ') : typeof msg === 'string' ? msg : `Request failed (${res.status})`,
    );
  }
  return json as T;
}

const qs = (params: Record<string, string | number | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};

// ------------------------------------------------------------------ types

export type AdminRole = 'OWNER' | 'MODERATOR';
export interface Me {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
}
export interface Page<T> {
  results: T[];
  nextCursor: string | null;
}
export interface Stats {
  users: { total: number; verified: number; suspended: number; new24h: number; new7d: number; active24h: number };
  verification: { pending: number };
  circles: { total: number };
  activity: { pings24h: number; messages24h: number; upcomingPlans: number };
  push: { devices: number };
  signupsLast14Days: { day: string; count: number }[];
}
export interface UserRow {
  publicShortId: string;
  displayName: string | null;
  username: string | null;
  phone: string;
  gender: string;
  age: number;
  isVerified: boolean;
  suspended: boolean;
  lastSeenAt: string | null;
  createdAt: string;
}
export interface UserDetail extends Omit<UserRow, 'displayName'> {
  photosLocked: boolean;
  suspendedAt: string | null;
  suspendedReason: string | null;
  profile: { displayName: string | null; bio: string | null; interests: string[]; lookingFor: string[] } | null;
  settings: { discoverable: boolean; recordProfileViews: boolean };
  counts: Record<string, number>;
  verificationRequests: {
    id: string;
    state: string;
    provider: string;
    decidedBy: string | null;
    decidedAt: string | null;
    reason: string | null;
    createdAt: string;
  }[];
  audit: { action: string; reason: string | null; createdAt: string; admin: string }[];
}
export interface VerificationRow {
  id: string;
  state: string;
  provider: string;
  decidedBy: string | null;
  decidedAt: string | null;
  reason: string | null;
  createdAt: string;
  user: { publicShortId: string; displayName: string | null; username: string | null; suspended: boolean; joinedAt: string };
}
export interface CircleRow {
  publicShortId: string;
  name: string;
  description: string | null;
  tier: string;
  category: string;
  chatEnabled: boolean;
  createdAt: string;
  createdBy: { publicShortId: string; displayName: string | null };
  members: number;
  posts: number;
  messages: number;
}
export interface AuditRow {
  id: string;
  action: string;
  targetType: string;
  targetId: string | null;
  reason: string | null;
  metadata: unknown;
  createdAt: string;
  admin: { name: string; email: string };
}
export interface AdminRow {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  active: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

// -------------------------------------------------------------- endpoints

export const api = {
  login: (email: string, password: string) =>
    request<{ accessToken: string; admin: Me }>('POST', '/auth/login', { email, password }),
  me: () => request<Me>('GET', '/me'),
  changePassword: (currentPassword: string, newPassword: string) =>
    request('POST', '/me/password', { currentPassword, newPassword }),

  stats: () => request<Stats>('GET', '/stats'),

  users: (p: { q?: string; status?: string; cursor?: string }) => request<Page<UserRow>>('GET', `/users${qs(p)}`),
  user: (shortId: string) => request<UserDetail>('GET', `/users/${encodeURIComponent(shortId)}`),
  suspend: (shortId: string, reason: string) =>
    request('POST', `/users/${encodeURIComponent(shortId)}/suspend`, { reason }),
  unsuspend: (shortId: string, reason: string) =>
    request('POST', `/users/${encodeURIComponent(shortId)}/unsuspend`, { reason }),
  unverify: (shortId: string, reason: string) =>
    request('POST', `/users/${encodeURIComponent(shortId)}/unverify`, { reason }),

  verification: (p: { state?: string; cursor?: string }) =>
    request<Page<VerificationRow>>('GET', `/verification${qs(p)}`),
  decide: (id: string, outcome: 'APPROVED' | 'REJECTED', reason?: string) =>
    request('POST', `/verification/${encodeURIComponent(id)}/decide`, { outcome, ...(reason && { reason }) }),

  circles: (p: { q?: string; tier?: string; cursor?: string }) => request<Page<CircleRow>>('GET', `/circles${qs(p)}`),
  deleteCircle: (shortId: string, reason: string) =>
    request('DELETE', `/circles/${encodeURIComponent(shortId)}`, { reason }),

  audit: (p: { cursor?: string }) => request<Page<AuditRow>>('GET', `/audit${qs(p)}`),

  admins: () => request<AdminRow[]>('GET', '/admins'),
  createAdmin: (email: string, name: string, role: AdminRole) =>
    request<{ admin: AdminRow; temporaryPassword: string }>('POST', '/admins', { email, name, role }),
  updateAdmin: (id: string, patch: { active?: boolean; role?: AdminRole }) =>
    request('PATCH', `/admins/${encodeURIComponent(id)}`, patch),
  resetAdminPassword: (id: string) =>
    request<{ temporaryPassword: string }>('POST', `/admins/${encodeURIComponent(id)}/reset-password`),
};
