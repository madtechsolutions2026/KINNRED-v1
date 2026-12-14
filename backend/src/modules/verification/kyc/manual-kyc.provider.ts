import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { KycDecision, KycProvider, KycSession } from './kyc-provider.interface';

/**
 * Manual review KYC adapter (D-081) — the launch option until a vendor is
 * chosen.
 *
 * `createSession` just opens the request; the user's selfie and document are
 * already stored in the private KYC bucket. A team member then approves or
 * rejects it on the admin dashboard's Verification page, which goes through
 * `VerificationService.adminDecide` and writes an audit row. That path
 * already existed (D-077); this adapter only makes it the primary one.
 *
 * There is no webhook: every inbound call is refused, so nobody can
 * self-verify by posting to /verification/webhook. Safe in production.
 *
 * Trade-off: verification takes as long as the review queue. Plan to look at
 * the queue at least daily, and swap in Persona/Onfido when volume grows —
 * that is a new adapter in this folder plus one line in verification.module.ts.
 */
@Injectable()
export class ManualKycProvider implements KycProvider {
  readonly name = 'manual';
  private readonly logger = new Logger(ManualKycProvider.name);

  createSession(input: { userId: string }): Promise<KycSession> {
    const providerRef = `manual_${randomUUID()}`;
    this.logger.log(
      `Verification ${providerRef} queued for manual review (user ${input.userId})`,
    );
    return Promise.resolve({ providerRef });
  }

  verifySignature(): boolean {
    return false;
  }

  parseWebhook(): KycDecision | null {
    return null;
  }
}
