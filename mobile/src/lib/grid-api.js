import { authedFetch } from './api';
/**
 * Search radii. These are the ONLY accepted values — the backend rejects
 * anything else, because a free-form radius would let a caller binary-search a
 * user's true distance (CLAUDE.md §2.2, distance-buckets.ts).
 */
export const GRID_RADII = [1000, 3000, 10000, 50000];
// Omit radiusMeters for the default All distances view.

export const RADIUS_LABELS = {
  1000: 'Within 1 km',
  3000: 'Within 3 km',
  10000: 'Within 10 km',
  50000: 'Within 50 km',
};

export function updateLocation(lat, lng) {
  return authedFetch('/grid/location', {
    method: 'PUT',
    body: { lat, lng },
  });
}

export function deleteLocation() {
  return authedFetch('/grid/location', { method: 'DELETE' });
}

export function getNearby(filters, opts = {}) {
  const qs = new URLSearchParams();
  if (filters.radiusMeters) qs.set('radiusMeters', String(filters.radiusMeters));
  if (filters.minAge != null) qs.set('minAge', String(filters.minAge));
  if (filters.maxAge != null) qs.set('maxAge', String(filters.maxAge));
  for (const g of filters.genders ?? []) qs.append('genders', g);
  for (const l of filters.lookingFor ?? []) qs.append('lookingFor', l);
  if (filters.onlineOnly) qs.set('onlineOnly', 'true');
  if (opts.cursor) qs.set('cursor', opts.cursor);
  if (opts.limit) qs.set('limit', String(opts.limit));

  const q = qs.toString();
  return authedFetch(`/grid/nearby${q ? `?${q}` : ''}`);
}
