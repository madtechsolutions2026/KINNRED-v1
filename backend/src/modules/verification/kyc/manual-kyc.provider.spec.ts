import { ManualKycProvider } from './manual-kyc.provider';
import { KYC_PROVIDER } from './kyc-provider.interface';
import { VerificationModule } from '../verification.module';

describe('ManualKycProvider (D-081)', () => {
  it('opens a request and refuses every webhook, so nobody can self-verify', async () => {
    const p = new ManualKycProvider();
    const s = await p.createSession({ userId: 'u1' });
    expect(s.providerRef).toMatch(/^manual_/);
    expect(s.hostedUrl).toBeUndefined();
    expect(p.verifySignature()).toBe(false);
    expect(p.parseWebhook()).toBeNull();
  });

  it('is chosen by KYC_PROVIDER=manual, and the mock is never built in production', () => {
    const providers = (
      Reflect.getMetadata('providers', VerificationModule) as any[]
    ).filter((x) => x.useFactory);
    const mockFactory = providers.find(
      (x) => x.provide !== KYC_PROVIDER,
    ).useFactory;
    const pick = providers.find((x) => x.provide === KYC_PROVIDER).useFactory;
    const prod = { KYC_PROVIDER: 'manual', NODE_ENV: 'production' };
    expect(mockFactory(prod)).toBeNull();
    const manual = new ManualKycProvider();
    expect(pick(prod, manual, null)).toBe(manual);
    expect(() =>
      mockFactory({ KYC_PROVIDER: 'mock', NODE_ENV: 'production' }),
    ).toThrow('never run in production');
  });
});
