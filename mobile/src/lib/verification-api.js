import { authedFetch } from './api';

/** { isVerified, latestRequest: { id, state, reason, createdAt, decidedAt } | null } */
export const getVerificationStatus = () => authedFetch('/verification/status');

/** Opens a review for an already-uploaded, READY selfie (kind KYC_DOCUMENT). */
export const submitVerification = (selfieAssetId) =>
  authedFetch('/verification', { method: 'POST', body: { selfieAssetId } });
