import { Inject, Injectable, Logger } from '@nestjs/common';
import { APP_CONFIG } from '../../../config/config.module';
import type { AppConfig } from '../../../config/env.schema';
import type { PushProvider } from './push-provider.interface';
import type { PushMessage } from '../notifications.types';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
/** Expo accepts at most 100 messages per request. */
const CHUNK = 100;

interface ExpoTicket {
  status: 'ok' | 'error';
  message?: string;
  details?: { error?: string };
}

/**
 * Expo push service adapter. Expo fronts FCM (Android) and APNs (iOS), so the
 * app registers one token type and the backend speaks one API (D-076).
 *
 * Only runs in the worker — never in a request path (CLAUDE.md §5).
 */
@Injectable()
export class ExpoPushProvider implements PushProvider {
  readonly name = 'expo';
  private readonly logger = new Logger(ExpoPushProvider.name);

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  async send(messages: PushMessage[]): Promise<{ invalidTokens: string[] }> {
    const invalidTokens: string[] = [];

    for (let i = 0; i < messages.length; i += CHUNK) {
      const chunk = messages.slice(i, i + CHUNK);

      const res = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
          ...(this.config.EXPO_ACCESS_TOKEN && {
            authorization: `Bearer ${this.config.EXPO_ACCESS_TOKEN}`,
          }),
        },
        body: JSON.stringify(
          chunk.map((m) => ({
            to: m.token,
            title: m.title,
            body: m.body,
            data: m.data,
            sound: 'default',
            channelId: 'default',
            priority: 'high',
          })),
        ),
      });

      // A transport failure is worth a BullMQ retry; per-token errors are not.
      if (!res.ok) {
        throw new Error(`Expo push HTTP ${res.status}`);
      }

      const json = (await res.json()) as { data?: ExpoTicket[] };
      (json.data ?? []).forEach((ticket, idx) => {
        if (ticket.status !== 'error') return;
        if (ticket.details?.error === 'DeviceNotRegistered') {
          invalidTokens.push(chunk[idx].token);
        } else {
          this.logger.warn(
            `Expo push error: ${ticket.details?.error ?? ticket.message ?? 'unknown'}`,
          );
        }
      });
    }

    return { invalidTokens };
  }
}
