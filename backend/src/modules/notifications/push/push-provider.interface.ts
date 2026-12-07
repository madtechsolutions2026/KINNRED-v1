import type { PushMessage } from '../notifications.types';

/**
 * Delivery adapter seam (D-076), the same shape as the KYC provider seam:
 * the dispatcher never knows which vendor is behind it.
 */
export interface PushProvider {
  /** Adapter name, stored on each DeviceToken row ("expo"). */
  readonly name: string;

  /**
   * Sends a batch. Must not throw for per-token failures — those are reported
   * back as `invalidTokens` (to delete) so one dead device never fails the
   * whole batch. Throws only for a transport-level failure worth retrying.
   */
  send(messages: PushMessage[]): Promise<{ invalidTokens: string[] }>;
}

export const PUSH_PROVIDER = Symbol('PUSH_PROVIDER');
