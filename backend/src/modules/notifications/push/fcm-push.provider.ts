import { Inject, Injectable, Logger } from '@nestjs/common';
import { JWT } from 'google-auth-library';
import { APP_CONFIG } from '../../../config/config.module';
import type { AppConfig } from '../../../config/env.schema';
import type { PushProvider } from './push-provider.interface';
import type { PushMessage } from '../notifications.types';

const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
/** FCM v1 sends one message per request; keep a few in flight at a time. */
const CONCURRENCY = 10;

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

/** Accepts the service-account JSON as-is or base64-encoded (easier in a .env file). */
export function parseServiceAccount(raw: string): ServiceAccount {
  const text = raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
  const json = JSON.parse(text) as Partial<ServiceAccount>;
  if (!json.project_id || !json.client_email || !json.private_key) {
    throw new Error('FCM_SERVICE_ACCOUNT_JSON is not a Firebase service-account key');
  }
  return json as ServiceAccount;
}

interface FcmError {
  error?: { status?: string; details?: { errorCode?: string }[] };
}

/**
 * Firebase Cloud Messaging (HTTP v1) adapter (D-082). The app registers its
 * FCM token directly — Android natively, iOS through FCM's APNs bridge — so
 * no third-party relay sits between us and the device.
 *
 * Only runs in the worker — never in a request path (CLAUDE.md §5).
 */
@Injectable()
export class FcmPushProvider implements PushProvider {
  readonly name = 'fcm';
  private readonly logger = new Logger(FcmPushProvider.name);
  private client: JWT | null = null;
  private projectId = '';

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  private auth(): JWT {
    if (!this.client) {
      if (!this.config.FCM_SERVICE_ACCOUNT_JSON) {
        throw new Error('PUSH_PROVIDER=fcm needs FCM_SERVICE_ACCOUNT_JSON');
      }
      const sa = parseServiceAccount(this.config.FCM_SERVICE_ACCOUNT_JSON);
      this.projectId = sa.project_id;
      this.client = new JWT({ email: sa.client_email, key: sa.private_key, scopes: [SCOPE] });
    }
    return this.client;
  }

  async send(messages: PushMessage[]): Promise<{ invalidTokens: string[] }> {
    const client = this.auth();
    const { token: accessToken } = await client.getAccessToken();
    if (!accessToken) throw new Error('FCM: could not get an access token');
    const url = `https://fcm.googleapis.com/v1/projects/${this.projectId}/messages:send`;

    const invalidTokens: string[] = [];
    let transportFailures = 0;

    const sendOne = async (m: PushMessage) => {
      let res: Response;
      try {
        res = await fetch(url, {
          method: 'POST',
          headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
          body: JSON.stringify({
            message: {
              token: m.token,
              notification: { title: m.title, body: m.body },
              data: m.data,
              android: {
                priority: 'HIGH',
                // channel_id must match the app's channel (mobile/src/lib/push.js).
                notification: { channel_id: 'default', sound: 'default' },
              },
              apns: { payload: { aps: { sound: 'default' } } },
            },
          }),
        });
      } catch {
        transportFailures++;
        return;
      }
      if (res.ok) return;

      const err = ((await res.json().catch(() => ({}))) as FcmError).error;
      const code = err?.details?.find((d) => d.errorCode)?.errorCode ?? err?.status;
      // UNREGISTERED: app uninstalled / token rotated. INVALID_ARGUMENT on a
      // token is almost always a malformed or foreign token (e.g. an old Expo
      // token left over from before D-082). Both are dead addresses.
      if (code === 'UNREGISTERED' || code === 'INVALID_ARGUMENT' || res.status === 404) {
        invalidTokens.push(m.token);
      } else if (res.status >= 500 || res.status === 429 || res.status === 401) {
        transportFailures++;
      } else {
        this.logger.warn(`FCM push error ${res.status}: ${code ?? 'unknown'}`);
      }
    };

    for (let i = 0; i < messages.length; i += CONCURRENCY) {
      await Promise.all(messages.slice(i, i + CONCURRENCY).map(sendOne));
    }

    // Retry the batch (BullMQ) only if nothing got through for transport reasons.
    if (transportFailures > 0 && transportFailures === messages.length - invalidTokens.length) {
      throw new Error(`FCM push: ${transportFailures} transport failure(s)`);
    }
    return { invalidTokens };
  }
}
