import { authedFetch } from './api';
export const LOOKING_FOR_LABELS = {
  DATING: 'Dating',
  FRIENDSHIP: 'Friendship',
  NETWORKING: 'Networking',
  ACTIVITY_PARTNERS: 'Activity partners',
  JUST_EXPLORING: 'Just exploring',
};

export const getMyProfile = () => authedFetch('/users/me');

export const updateProfile = (input) => authedFetch('/users/me', { method: 'PATCH', body: input });

export const updateSettings = (input) =>
  authedFetch('/users/me/settings', { method: 'PATCH', body: input });

export const getMyQr = () => authedFetch('/users/me/qr');

export const getMyViewers = () => authedFetch('/users/me/viewers');

export const getPublicProfile = (publicShortId) => authedFetch(`/users/${publicShortId}`);

// D-091 profile likes.
export const likeProfile = (publicShortId, like) =>
  authedFetch(`/users/${publicShortId}/like`, { method: like ? 'POST' : 'DELETE' });
/** Who liked me, newest first. Opening the list marks them seen. */
export const getMyLikes = () => authedFetch('/users/me/likes');
/** Profiles I have liked, newest first. */
export const getMySentLikes = () => authedFetch('/users/me/likes/sent');
export const getMyLikesCount = () => authedFetch('/users/me/likes/count');
