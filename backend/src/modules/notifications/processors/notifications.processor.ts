import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { QUEUES } from '../../../queue/queue.constants';
import { NotificationsDispatcher } from '../notifications.dispatcher';
import { PUSH_JOB, type PushJob } from '../notifications.types';

/** Consumes the notifications queue. Worker process only (D-002, D-030). */
@Processor(QUEUES.NOTIFICATIONS)
export class NotificationsProcessor extends WorkerHost {
  private readonly logger = new Logger(NotificationsProcessor.name);

  constructor(private readonly dispatcher: NotificationsDispatcher) {
    super();
  }

  async process(job: Job<PushJob>): Promise<void> {
    if (job.name !== PUSH_JOB) {
      this.logger.warn(`Ignoring unknown job "${job.name}"`);
      return;
    }
    const { sent, pruned } = await this.dispatcher.dispatch(job.data);
    if (sent || pruned) {
      this.logger.log(
        `${job.data.kind}: sent ${sent}, pruned ${pruned} dead token(s)`,
      );
    }
  }
}
