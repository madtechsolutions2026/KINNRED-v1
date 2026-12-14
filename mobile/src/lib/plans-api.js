import { authedFetch } from './api';
export const getPlans = (radiusMeters, mine = false, cursor) =>
  authedFetch(
    `/plans?mine=${mine}${radiusMeters !== undefined ? '&radiusMeters=' + radiusMeters : ''}${cursor ? '&cursor=' + encodeURIComponent(cursor) : ''}`,
  );
export const createPlan = (body) => authedFetch('/plans', { method: 'POST', body });
export const requestPlan = (id) =>
  authedFetch(`/plans/${id}/requests`, {
    method: 'POST',
  });
export const withdrawPlan = (id) => authedFetch(`/plans/${id}/requests/me`, { method: 'DELETE' });
export const decidePlan = (id, requester, state) =>
  authedFetch(`/plans/${id}/requests/${requester}`, {
    method: 'PATCH',
    body: { state },
  });
export const cancelPlan = (id) => authedFetch(`/plans/${id}`, { method: 'DELETE' });
