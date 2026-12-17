import { FcmPushProvider, parseServiceAccount } from './fcm-push.provider';
import type { AppConfig } from '../../../config/env.schema';

// The real config module validates .env on import; the provider only needs the token.
jest.mock('../../../config/config.module', () => ({ APP_CONFIG: Symbol('APP_CONFIG') }));

jest.mock('google-auth-library', () => ({
  JWT: jest.fn().mockImplementation(() => ({
    getAccessToken: jest.fn().mockResolvedValue({ token: 'access-token' }),
  })),
}));

const SA = { project_id: 'kinnred-test', client_email: 'push@kinnred-test.iam', private_key: 'k' };
const config = { FCM_SERVICE_ACCOUNT_JSON: JSON.stringify(SA) } as unknown as AppConfig;
const msg = (token: string) => ({ token, title: 'T', body: 'B', data: { type: 'ping' } });

function reply(status: number, errorCode?: string) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () =>
      Promise.resolve(errorCode ? { error: { status: errorCode, details: [{ errorCode }] } } : {}),
  };
}

describe('FcmPushProvider', () => {
  const fetchMock = jest.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  it('parses raw and base64 service-account keys, and rejects junk', () => {
    expect(parseServiceAccount(JSON.stringify(SA)).project_id).toBe('kinnred-test');
    const b64 = Buffer.from(JSON.stringify(SA)).toString('base64');
    expect(parseServiceAccount(b64).client_email).toBe(SA.client_email);
    expect(() => parseServiceAccount(JSON.stringify({ project_id: 'x' }))).toThrow();
  });

  it('sends one FCM v1 request per message to the project, with the default channel', async () => {
    fetchMock.mockResolvedValue(reply(200));
    const out = await new FcmPushProvider(config).send([msg('a'.repeat(40))]);

    expect(out.invalidTokens).toEqual([]);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://fcm.googleapis.com/v1/projects/kinnred-test/messages:send');
    expect(init.headers.authorization).toBe('Bearer access-token');
    const body = JSON.parse(init.body);
    expect(body.message.token).toBe('a'.repeat(40));
    expect(body.message.android.notification.channel_id).toBe('default');
    expect(body.message.data).toEqual({ type: 'ping' });
  });

  it('reports dead tokens and leaves good ones alone', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(200))
      .mockResolvedValueOnce(reply(404, 'UNREGISTERED'))
      .mockResolvedValueOnce(reply(400, 'INVALID_ARGUMENT'));
    const out = await new FcmPushProvider(config).send([msg('ok'), msg('gone'), msg('ExponentPushToken[x]')]);
    expect(out.invalidTokens).toEqual(['gone', 'ExponentPushToken[x]']);
  });

  it('throws (so the job retries) only when nothing got through for transport reasons', async () => {
    fetchMock.mockResolvedValue(reply(503, 'UNAVAILABLE'));
    await expect(new FcmPushProvider(config).send([msg('a'), msg('b')])).rejects.toThrow(/transport/);

    fetchMock.mockReset();
    fetchMock.mockResolvedValueOnce(reply(200)).mockResolvedValueOnce(reply(503, 'UNAVAILABLE'));
    await expect(new FcmPushProvider(config).send([msg('a'), msg('b')])).resolves.toEqual({
      invalidTokens: [],
    });
  });

  it('refuses to run without a service account', async () => {
    const bare = {} as AppConfig;
    await expect(new FcmPushProvider(bare).send([msg('a')])).rejects.toThrow(/FCM_SERVICE_ACCOUNT_JSON/);
  });
});
