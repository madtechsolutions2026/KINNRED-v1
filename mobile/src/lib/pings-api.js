import { authedFetch } from './api';

// --- lifecycle ---

export function sendPing(input) {
  return authedFetch('/pings', { method: 'POST', body: input });
}

export const acceptPing = (pingId) => authedFetch(`/pings/${pingId}/accept`, { method: 'POST' });

export const rejectPing = (pingId) =>
  authedFetch(`/pings/${pingId}/reject`, {
    method: 'POST',
  });

export const withdrawPing = (pingId) =>
  authedFetch(`/pings/${pingId}`, {
    method: 'DELETE',
  });

// --- folders ---

export const listRequests = () => authedFetch('/pings/requests');

export const listSent = () => authedFetch('/pings/sent');

export const listChats = () => authedFetch('/pings/chats');

// --- messaging ---

export function getThread(pingId, opts = {}) {
  const qs = new URLSearchParams();
  if (opts.cursor) qs.set('cursor', opts.cursor);
  if (opts.limit) qs.set('limit', String(opts.limit));
  const q = qs.toString();
  return authedFetch(`/pings/${pingId}/messages${q ? `?${q}` : ''}`);
}

/** D-091: { body } and/or { imageId }. */
export const sendChatMessage = (pingId, input) =>
  authedFetch(`/pings/${pingId}/messages`, { method: 'POST', body: input });

/** D-091: the sender unsends their own message, for both people. */
export const unsendMessage = (pingId, messageId) =>
  authedFetch(`/pings/${pingId}/messages/${messageId}`, { method: 'DELETE' });

export const sendMessage = (pingId, body) =>
  authedFetch(`/pings/${pingId}/messages`, { method: 'POST', body: { body } });

export const markThreadRead = (pingId) =>
  authedFetch(`/pings/${pingId}/read`, {
    method: 'POST',
  });

// --- blocks ---

export const blockUser = (publicShortId) =>
  authedFetch('/blocks', { method: 'POST', body: { publicShortId } });

/** [{ publicShortId, displayName, blockedAt }], newest first. */
export const listBlocked = () => authedFetch('/blocks');

export const unblockUser = (publicShortId) =>
  authedFetch(`/blocks/${publicShortId}`, { method: 'DELETE' });
