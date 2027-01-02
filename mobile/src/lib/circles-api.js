import { authedFetch } from './api';

export const CATEGORY_LABELS = {
  ARTS_CULTURE: 'Arts & Culture',
  BOOKS_WRITING: 'Books & Writing',
  BUSINESS_CAREER: 'Business & Career',
  EDUCATION_LEARNING: 'Education & Learning',
  FAITH_SPIRITUALITY: 'Faith & Spirituality',
  FITNESS_WELLBEING: 'Fitness & Wellbeing',
  FOOD_DRINK: 'Food & Drink',
  GAMING: 'Gaming',
  HEALTH_SUPPORT: 'Health & Support',
  HOBBIES_CRAFTS: 'Hobbies & Crafts',
  LGBTQ: 'LGBTQ+',
  MOVIES_TV: 'Movies & TV',
  MUSIC: 'Music',
  NIGHTLIFE_SOCIAL: 'Nightlife & Social',
  OUTDOORS_NATURE: 'Outdoors & Nature',
  PARENTING_FAMILY: 'Parenting & Family',
  PETS_ANIMALS: 'Pets & Animals',
  PHOTOGRAPHY: 'Photography',
  SCIENCE_TECH: 'Science & Tech',
  SPORTS: 'Sports',
  TRAVEL: 'Travel',
  VOLUNTEERING_CAUSES: 'Volunteering & Causes',
  OTHER: 'Other',
};

export const TIER_LABELS = {
  OPEN: 'Open',
  INVITE_ONLY: 'Invite only',
  INCOGNITO: 'Incognito',
};

// --- browse / detail ---

export function browseCircles(opts) {
  const qs = new URLSearchParams();
  if (opts.q) qs.set('q', opts.q);
  if (opts.category) qs.set('category', opts.category);
  if (opts.cursor) qs.set('cursor', opts.cursor);
  if (opts.limit) qs.set('limit', String(opts.limit));
  const q = qs.toString();
  return authedFetch(`/circles${q ? `?${q}` : ''}`);
}

export const listMyCircles = () => authedFetch('/circles/mine');

export const getCircle = (shortId) => authedFetch(`/circles/${shortId}`);

export const createCircle = (input) => authedFetch('/circles', { method: 'POST', body: input });

export const updateCircle = (shortId, input) =>
  authedFetch(`/circles/${shortId}`, { method: 'PATCH', body: input });

export const deleteCircle = (shortId) =>
  authedFetch(`/circles/${shortId}`, { method: 'DELETE' });

// --- membership ---

export const getMembers = (shortId) => authedFetch(`/circles/${shortId}/members`);

export const getJoinRequests = (shortId) => authedFetch(`/circles/${shortId}/requests`);

export const joinCircle = (shortId) => authedFetch(`/circles/${shortId}/join`, { method: 'POST' });

export const requestToJoin = (shortId) =>
  authedFetch(`/circles/${shortId}/request`, { method: 'POST' });

export const acceptInvite = (shortId) =>
  authedFetch(`/circles/${shortId}/accept-invite`, {
    method: 'POST',
  });

export const leaveCircle = (shortId) =>
  authedFetch(`/circles/${shortId}/leave`, {
    method: 'POST',
  });

export const decideRequest = (shortId, userShortId, approve) =>
  authedFetch(`/circles/${shortId}/requests/${userShortId}/${approve ? 'approve' : 'reject'}`, {
    method: 'POST',
  });

export const inviteMember = (shortId, publicShortId) =>
  authedFetch(`/circles/${shortId}/invite`, {
    method: 'POST',
    body: { publicShortId },
  });

export const kickMember = (shortId, userShortId) =>
  authedFetch(`/circles/${shortId}/members/${userShortId}`, {
    method: 'DELETE',
  });

// --- posts ---

export function getPosts(shortId, opts = {}) {
  const qs = new URLSearchParams();
  if (opts.cursor) qs.set('cursor', opts.cursor);
  if (opts.limit) qs.set('limit', String(opts.limit));
  const q = qs.toString();
  return authedFetch(`/circles/${shortId}/posts${q ? `?${q}` : ''}`);
}

export const createPost = (shortId, input) =>
  authedFetch(`/circles/${shortId}/posts`, { method: 'POST', body: input });

export const deletePost = (shortId, postId) =>
  authedFetch(`/circles/${shortId}/posts/${postId}`, {
    method: 'DELETE',
  });

/** D-090 invite links. The code is 8 letters/digits, shown as ABCD-EFGH. */
export const getInviteLink = (shortId) => authedFetch(`/circles/${shortId}/invite-link`);
export const resetInviteLink = (shortId) =>
  authedFetch(`/circles/${shortId}/invite-link/reset`, { method: 'POST' });
export const previewInvite = (code) =>
  authedFetch(`/circles/invite-links/${encodeURIComponent(code)}`);
export const joinByInvite = (code) =>
  authedFetch(`/circles/invite-links/${encodeURIComponent(code)}/join`, { method: 'POST' });

/** One post with photos, likes and comment count (D-087). */
export const getPost = (shortId, postId) => authedFetch(`/circles/${shortId}/posts/${postId}`);

export const likePost = (shortId, postId, like) =>
  authedFetch(`/circles/${shortId}/posts/${postId}/like`, { method: like ? 'POST' : 'DELETE' });

export function getComments(shortId, postId, opts = {}) {
  const qs = new URLSearchParams();
  if (opts.cursor) qs.set('cursor', opts.cursor);
  const q = qs.toString();
  return authedFetch(`/circles/${shortId}/posts/${postId}/comments${q ? `?${q}` : ''}`);
}

/** `parentId` makes it a reply (D-094); replies are one level deep. */
export const addComment = (shortId, postId, body, parentId) =>
  authedFetch(`/circles/${shortId}/posts/${postId}/comments`, {
    method: 'POST',
    body: parentId ? { body, parentId } : { body },
  });

export const deleteComment = (shortId, postId, commentId) =>
  authedFetch(`/circles/${shortId}/posts/${postId}/comments/${commentId}`, { method: 'DELETE' });

// --- group chat ---

export function getCircleMessages(shortId, opts = {}) {
  const qs = new URLSearchParams();
  if (opts.cursor) qs.set('cursor', opts.cursor);
  if (opts.limit) qs.set('limit', String(opts.limit));
  const q = qs.toString();
  return authedFetch(`/circles/${shortId}/messages${q ? `?${q}` : ''}`);
}

export const sendCircleMessage = (shortId, body) =>
  authedFetch(`/circles/${shortId}/messages`, {
    method: 'POST',
    body: { body },
  });
