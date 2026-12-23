import { ApiError, authedFetch } from './api';

/** PROFILE_PHOTO: face photos (lockable). AESTHETIC: "what you like" pictures, never locked (D-085). */
export const listOwnMedia = (kind = 'PROFILE_PHOTO') => authedFetch(`/media?kind=${kind}`);
export const listOwnPhotos = () => listOwnMedia('PROFILE_PHOTO');

export const deletePhoto = (id) => authedFetch(`/media/${id}`, { method: 'DELETE' });

const reserveUpload = (contentType, kind) =>
  authedFetch('/media/upload-url', {
    method: 'POST',
    body: { kind, contentType },
  });

const confirmUpload = (assetId) =>
  authedFetch(`/media/${assetId}/confirm`, {
    method: 'POST',
  });

/**
 * Full profile-photo upload: reserve → PUT bytes straight to storage → confirm.
 * The API never sees the bytes (CLAUDE.md §5); the worker validates them and
 * flips the asset to READY, which the caller then polls for.
 */
export async function uploadProfilePhoto(image, kind = 'PROFILE_PHOTO') {
  const reservation = await reserveUpload(image.mimeType, kind);

  if (image.fileSize && image.fileSize > reservation.maxBytes) {
    throw new ApiError(413, {
      statusCode: 413,
      message: `That image is too large. Max ${Math.round(
        reservation.maxBytes / (1024 * 1024),
      )} MB.`,
    });
  }

  const blob = await (await fetch(image.uri)).blob();

  let putRes;
  try {
    putRes = await fetch(reservation.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': image.mimeType },
      body: blob,
    });
  } catch (cause) {
    throw new ApiError(0, {
      statusCode: 0,
      message: 'Upload failed — check your connection and try again.',
      error: String(cause),
    });
  }

  if (!putRes.ok) {
    throw new ApiError(putRes.status, {
      statusCode: putRes.status,
      message: 'Storage rejected the upload. Try a different photo.',
    });
  }

  await confirmUpload(reservation.assetId);
  return { assetId: reservation.assetId };
}

/**
 * Poll the owner's gallery until `assetId` leaves PROCESSING. Resolves with the
 * terminal asset (READY or REJECTED) or throws on timeout.
 */
export async function waitForProcessing(
  assetId,
  { tries = 20, intervalMs = 1500, kind = 'PROFILE_PHOTO' } = {},
) {
  for (let i = 0; i < tries; i += 1) {
    const assets = await listOwnMedia(kind);
    const asset = assets.find((a) => a.id === assetId);
    if (asset && asset.status !== 'PROCESSING' && asset.status !== 'PENDING') {
      return asset;
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new ApiError(0, {
    statusCode: 0,
    message: 'Still processing your photo. It should appear shortly.',
  });
}
