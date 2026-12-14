import { AuthService } from './auth.service';
import { validateEnv, type AppConfig } from '../../config/env.schema';
import { verifyLowEntropySecret } from '../../common/crypto/secret-hash';

const REVIEW = '+919000000001';
const REAL = '+919876543210';

function fixture() {
  const prisma = {
    otpChallenge: {
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      create: jest.fn().mockResolvedValue({}),
    },
  };
  const sms = { sendOtp: jest.fn().mockResolvedValue(undefined) };
  const redis = {
    incr: jest.fn().mockResolvedValue(1),
    expire: jest.fn().mockResolvedValue(1),
  };
  const config = {
    APP_STAGE: 'production',
    NODE_ENV: 'production',
    STAGING_TEST_PHONES: [],
    REVIEW_LOGIN_PHONE: REVIEW,
    REVIEW_LOGIN_CODE: '482915',
    OTP_TTL_SECONDS: 300,
    OTP_MAX_PER_PHONE_PER_HOUR: 5,
  } as unknown as AppConfig;
  const service = new AuthService(
    prisma as never,
    {} as never,
    sms,
    redis as never,
    config,
  );
  return { service, prisma, sms, redis };
}

const env = {
  NODE_ENV: 'development',
  DATABASE_URL: 'postgresql://example:example@localhost/test',
  JWT_SECRET: 'j'.repeat(64),
  KYC_WEBHOOK_SECRET: 'k'.repeat(64),
  GRID_LOCATION_SALT: 'g'.repeat(64),
  STORAGE_ENDPOINT: 'http://localhost:9000',
  STORAGE_MEDIA_BUCKET: 'test-media',
  STORAGE_MEDIA_ACCESS_KEY_ID: 'test-media',
  STORAGE_MEDIA_SECRET_ACCESS_KEY: 'test-media-secret',
  STORAGE_KYC_BUCKET: 'test-kyc',
  STORAGE_KYC_ACCESS_KEY_ID: 'test-kyc',
  STORAGE_KYC_SECRET_ACCESS_KEY: 'test-kyc-secret',
};

describe('store-review login (D-080)', () => {
  it('issues the fixed code to the review number, in production, without an SMS', async () => {
    const f = fixture();
    await f.service.requestOtp(REVIEW);
    expect(f.sms.sendOtp).not.toHaveBeenCalled();
    const { codeHash } = f.prisma.otpChallenge.create.mock.calls[0][0].data;
    expect(await verifyLowEntropySecret('482915', codeHash)).toBe(true);
    expect(f.redis.incr).toHaveBeenCalled(); // still rate limited
  });

  it('gives every other number a random code by SMS', async () => {
    const f = fixture();
    await f.service.requestOtp(REAL);
    expect(f.sms.sendOtp).toHaveBeenCalledTimes(1);
    expect(f.sms.sendOtp.mock.calls[0][1]).toMatch(/^\d{6}$/);
    expect(f.sms.sendOtp.mock.calls[0][1]).not.toBe('482915');
  });

  it('requires the phone and code together, and refuses an easy code', () => {
    expect(() => validateEnv({ ...env, REVIEW_LOGIN_PHONE: REVIEW })).toThrow(
      'must be set together',
    );
    expect(() =>
      validateEnv({
        ...env,
        REVIEW_LOGIN_PHONE: REVIEW,
        REVIEW_LOGIN_CODE: '111111',
      }),
    ).toThrow('too easy');
    expect(() =>
      validateEnv({
        ...env,
        REVIEW_LOGIN_PHONE: REVIEW,
        REVIEW_LOGIN_CODE: '482915',
      }),
    ).not.toThrow();
  });
});
