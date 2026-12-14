import { Module } from '@nestjs/common';
import { VerificationController } from './verification.controller';
import { VerificationService } from './verification.service';
import { KYC_PROVIDER } from './kyc/kyc-provider.interface';
import { MockKycProvider } from './kyc/mock-kyc.provider';
import { ManualKycProvider } from './kyc/manual-kyc.provider';
import { APP_CONFIG } from '../../config/config.module';
import type { AppConfig } from '../../config/env.schema';

/**
 * Verification (KYC / liveness).
 *
 * The vendor is chosen here and nowhere else, by KYC_PROVIDER (D-081):
 *  - `manual` — the team approves each request on the admin dashboard. Use
 *               this in production until a vendor is signed.
 *  - `mock`   — development only; accepts signed fake webhooks. It refuses to
 *               construct in production.
 * Adding Persona/Onfido is a new adapter in `kyc/` and one more case below —
 * nothing outside `kyc/` knows a vendor payload shape (CLAUDE.md §5).
 *
 * MockKycProvider is still exported so tests can sign webhook payloads the
 * way a vendor would. It is only built when it is the chosen provider, so a
 * `manual` production server never constructs it.
 */
@Module({
  controllers: [VerificationController],
  providers: [
    VerificationService,
    ManualKycProvider,
    {
      provide: MockKycProvider,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) =>
        config.KYC_PROVIDER === 'mock' ? new MockKycProvider(config) : null,
    },
    {
      provide: KYC_PROVIDER,
      inject: [APP_CONFIG, ManualKycProvider, MockKycProvider],
      useFactory: (
        config: AppConfig,
        manual: ManualKycProvider,
        mock: MockKycProvider | null,
      ) => (config.KYC_PROVIDER === 'manual' ? manual : mock),
    },
  ],
  exports: [VerificationService, MockKycProvider],
})
export class VerificationModule {}
