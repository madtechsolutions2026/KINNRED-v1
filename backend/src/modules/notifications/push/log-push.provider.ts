import { Injectable, Logger } from '@nestjs/common';
import type { PushProvider } from './push-provider.interface';
import type { PushMessage } from '../notifications.types';

/**
 * Development adapter: logs what would have been sent and sends nothing.
 * Tokens are truncated in the log — a push token is a delivery address.
 */
@Injectable()
export class LogPushProvider implements PushProvider {
  readonly name = 'expo';
  private readonly logger = new Logger('Push(log)');

  send(messages: PushMessage[]): Promise<{ invalidTokens: string[] }> {
    for (const m of messages) {
      this.logger.log(
        `→ ${m.token.slice(0, 22)}… "${m.title}" — ${m.body} ${JSON.stringify(m.data)}`,
      );
    }
    return Promise.resolve({ invalidTokens: [] });
  }
}
