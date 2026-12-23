/**
 * S10 — push notification jobs (CLAUDE.md §5, DECISIONS.md D-076).
 *
 * A job carries REFERENCES only (who, which ping/circle/plan), never text.
 * The worker composes the title and body at dispatch time from fresh rows,
 * so a renamed user, a deleted post or a block applied in the meantime is
 * honoured — and no message content ever sits in Redis.
 */

export const PUSH_JOB = 'push' as const;

export type PushJob =
  | {
      kind: 'PING_RECEIVED';
      recipientId: string;
      actorId: string;
      pingId: string;
    }
  | {
      kind: 'PING_ACCEPTED';
      recipientId: string;
      actorId: string;
      pingId: string;
    }
  | {
      kind: 'MESSAGE_NEW';
      recipientId: string;
      actorId: string;
      pingId: string;
    }
  | {
      kind: 'CIRCLE_POST';
      circleId: string;
      actorId: string;
      postId: string;
      reminder: boolean;
    }
  | {
      kind: 'PLAN_REQUEST';
      recipientId: string;
      actorId: string;
      planId: string;
    }
  | {
      kind: 'PLAN_DECIDED';
      recipientId: string;
      actorId: string;
      planId: string;
      accepted: boolean;
    }
  | { kind: 'VERIFICATION_DECIDED'; recipientId: string; approved: boolean }
  /**
   * A test push an owner sent from the admin dashboard. The text lives in the
   * admin audit row (metadata.title / metadata.body), not in the job, so no
   * message content sits in Redis — the same rule as every other kind.
   */
  | { kind: 'ADMIN_TEST'; recipientId: string; auditId: string }
  /** D-091: someone liked the recipient's profile. */
  | { kind: 'PROFILE_LIKE'; recipientId: string; actorId: string };

export type PushKind = PushJob['kind'];

/** One device-addressed push, as handed to a provider. */
export interface PushMessage {
  token: string;
  title: string;
  body: string;
  /**
   * Deep-link data for the app. Public short ids and ping ids only — never an
   * internal user id, a phone number, or message content.
   */
  data: Record<string, string>;
}
