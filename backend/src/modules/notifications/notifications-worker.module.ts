import { Logger, Module } from '@nestjs/common';
import { APP_CONFIG } from '../../config/config.module';
import type { AppConfig } from '../../config/env.schema';
import { BlocksModule } from '../../common/blocks/blocks.module';
import { NotificationsDispatcher } from './notifications.dispatcher';
import { NotificationsProcessor } from './processors/notifications.processor';
import { PUSH_PROVIDER } from './push/push-provider.interface';
import { LogPushProvider } from './push/log-push.provider';
import { ExpoPushProvider } from './push/expo-push.provider';
import { FcmPushProvider } from './push/fcm-push.provider';

/** S10 worker side: the consumer and the vendor adapter (D-076). */
@Module({
  imports: [BlocksModule],
  providers: [
    NotificationsDispatcher,
    NotificationsProcessor,
    LogPushProvider,
    ExpoPushProvider,
    FcmPushProvider,
    {
      provide: PUSH_PROVIDER,
      inject: [APP_CONFIG, LogPushProvider, ExpoPushProvider, FcmPushProvider],
      useFactory: (
        config: AppConfig,
        log: LogPushProvider,
        expo: ExpoPushProvider,
        fcm: FcmPushProvider,
      ) => {
        if (config.PUSH_PROVIDER === 'fcm') return fcm;
        if (config.PUSH_PROVIDER === 'expo') return expo;
        if (config.NODE_ENV === 'production') {
          new Logger('Push').warn(
            'PUSH_PROVIDER=log in production — pushes are logged, not delivered',
          );
        }
        return log;
      },
    },
  ],
})
export class NotificationsWorkerModule {}
