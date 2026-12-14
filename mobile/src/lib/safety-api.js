import { authedFetch } from './api';

/**
 * Safety endpoints (backend D-078, D-079).
 *
 * Report targets: USER and CIRCLE take a public short id; CIRCLE_POST,
 * CIRCLE_MESSAGE and MESSAGE take the post/message id.
 */
export const REPORT_REASONS = [
  { value: 'HARASSMENT', label: 'Harassment or bullying' },
  { value: 'INAPPROPRIATE', label: 'Sexual or inappropriate content' },
  { value: 'FAKE_PROFILE', label: 'Fake profile or impersonation' },
  { value: 'SPAM', label: 'Spam or scam' },
  { value: 'UNDERAGE', label: 'May be under 18' },
  { value: 'SAFETY', label: 'Threats or safety concern' },
  { value: 'OTHER', label: 'Something else' },
];

export const reportContent = ({ targetType, targetId, reason, details }) =>
  authedFetch('/reports', {
    method: 'POST',
    body: { targetType, targetId, reason, details: details?.trim() || undefined },
  });

/** Permanently deletes the signed-in account. The caller signs out afterwards. */
export const deleteMyAccount = () =>
  authedFetch('/users/me', { method: 'DELETE', body: { confirm: 'DELETE' } });
