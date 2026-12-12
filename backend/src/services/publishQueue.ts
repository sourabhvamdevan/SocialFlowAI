import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { config } from '../config';
import { store } from '../db/store';
import { Platform, PublishJob } from '../types';
import { getProviderLabel, publishToMockSocialProvider } from './mockPublisher';

interface EnqueueInput {
  postId: string;
  platform: Platform;
  mode: 'immediate' | 'scheduled';
  scheduledAt?: string | null;
  idempotencyKey?: string;
  simulateFailure?: boolean;
}

export interface EnqueueResult {
  job: PublishJob;
  idempotentReplay: boolean;
}

const QUEUE_NAME = 'social-publish-jobs';

class PublishQueueService {
  private queueMode: 'bullmq-redis' | 'in-process' = 'in-process';
  private queue: Queue | null = null;
  private worker: Worker | null = null;
  private connection: IORedis | null = null;

  async init(): Promise<void> {
    if (!config.redisUrl) {
      console.log('[Queue] REDIS_URL not set; using in-process background job queue with retries');
      this.queueMode = 'in-process';
      return;
    }

    try {
      this.connection = new IORedis(config.redisUrl, {
        maxRetriesPerRequest: null,
        connectTimeout: 4000,
      });

      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Redis connect timeout')), 4000);
        this.connection!.once('ready', () => {
          clearTimeout(timer);
          resolve();
        });
        this.connection!.once('error', (err) => {
          clearTimeout(timer);
          reject(err);
        });
      });

      this.queue = new Queue(QUEUE_NAME, { connection: this.connection });
      this.worker = new Worker(
        QUEUE_NAME,
        async (bullJob) => {
          const { publishJobId } = bullJob.data as { publishJobId: string };
          await this.executeJobAttempt(publishJobId, bullJob.attemptsMade + 1);
        },
        { connection: this.connection }
      );

      this.worker.on('failed', async (bullJob, err) => {
        if (!bullJob) return;
        const { publishJobId } = bullJob.data as { publishJobId: string };
        const attemptsMade = bullJob.attemptsMade;
        const maxAttempts = bullJob.opts.attempts || 3;
        const finalStatus = attemptsMade >= maxAttempts ? 'Failed' : 'Queued';
        await store.updateJob(publishJobId, {
          status: finalStatus,
          attempts: attemptsMade,
          lastError: err.message,
        });
      });

      this.queueMode = 'bullmq-redis';
      console.log('[Queue] Connected to Redis + BullMQ');
    } catch (err) {
      console.warn('[Queue] Redis unavailable, falling back to in-process queue:', (err as Error).message);
      this.connection?.disconnect();
      this.connection = null;
      this.queue = null;
      this.worker = null;
      this.queueMode = 'in-process';
    }
  }

  getQueueMode(): 'bullmq-redis' | 'in-process' {
    return this.queueMode;
  }

  async enqueuePublish(input: EnqueueInput): Promise<EnqueueResult> {
    const post = await store.getPost(input.postId);
    if (!post) {
      throw Object.assign(new Error('Post not found'), { statusCode: 404 });
    }

    if (post.approvalStatus !== 'APPROVED') {
      throw Object.assign(
        new Error('Publishing blocked: post must be explicitly APPROVED before publishing or scheduling.'),
        { statusCode: 403 }
      );
    }

    const scheduledIso =
      input.mode === 'scheduled' && input.scheduledAt ? new Date(input.scheduledAt).toISOString() : null;

    if (input.mode === 'scheduled' && (!scheduledIso || Number.isNaN(new Date(scheduledIso).getTime()))) {
      throw Object.assign(new Error('Valid scheduledAt timestamp is required for scheduled publishing.'), {
        statusCode: 400,
      });
    }

    const idempotencyKey =
      input.idempotencyKey?.trim() ||
      `pub:${input.postId}:${input.platform}:${scheduledIso || 'immediate'}`;

    const existing = await store.getJobByIdempotencyKey(idempotencyKey);
    if (existing) {
      return { job: existing, idempotentReplay: true };
    }

    const now = new Date().toISOString();
    const delayMs =
      input.mode === 'scheduled' && scheduledIso
        ? Math.max(0, new Date(scheduledIso).getTime() - Date.now())
        : 0;

    const job: PublishJob = {
      id: store.newId('job'),
      postId: input.postId,
      platform: input.platform,
      providerLabel: getProviderLabel(input.platform),
      status: delayMs > 0 ? 'Scheduled' : 'Queued',
      mode: input.mode,
      scheduledAt: scheduledIso,
      idempotencyKey,
      attempts: 0,
      maxAttempts: 3,
      simulateFailure: Boolean(input.simulateFailure),
      externalPostId: null,
      lastError: null,
      publishedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    await store.createJob(job);
    await this.dispatchJob(job.id, delayMs);

    return { job, idempotentReplay: false };
  }

  async retryJob(jobId: string, clearSimulatedFailure = true): Promise<PublishJob> {
    const job = await store.getJob(jobId);
    if (!job) {
      throw Object.assign(new Error('Publish job not found'), { statusCode: 404 });
    }
    if (job.status !== 'Failed') {
      throw Object.assign(new Error('Only Failed jobs can be manually retried.'), { statusCode: 400 });
    }

    const reset = await store.updateJob(jobId, {
      status: 'Queued',
      attempts: 0,
      lastError: null,
      simulateFailure: clearSimulatedFailure ? false : job.simulateFailure,
    });

    await this.dispatchJob(jobId, 0);
    return reset!;
  }

  private async dispatchJob(publishJobId: string, delayMs: number): Promise<void> {
    if (this.queue && this.queueMode === 'bullmq-redis') {
      await this.queue.add(
        'publish-post',
        { publishJobId },
        {
          jobId: `${publishJobId}_${Date.now()}`,
          delay: delayMs,
          attempts: 3,
          backoff: { type: 'exponential', delay: 1500 },
          removeOnComplete: 100,
          removeOnFail: 100,
        }
      );
      return;
    }

    // In-process async worker with automatic exponential retries
    const runWithRetries = async (attempt: number) => {
      try {
        await this.executeJobAttempt(publishJobId, attempt);
      } catch (err) {
        const current = await store.getJob(publishJobId);
        const maxAttempts = current?.maxAttempts ?? 3;
        if (attempt < maxAttempts) {
          await store.updateJob(publishJobId, {
            status: 'Queued',
            attempts: attempt,
            lastError: (err as Error).message,
          });
          const backoffMs = 800 * Math.pow(2, attempt - 1);
          setTimeout(() => void runWithRetries(attempt + 1), backoffMs);
        } else {
          await store.updateJob(publishJobId, {
            status: 'Failed',
            attempts: attempt,
            lastError: (err as Error).message,
          });
        }
      }
    };

    // Cap in-process setTimeout to safe 32-bit int
    const safeDelay = Math.min(delayMs, 2_147_000_000);
    setTimeout(() => void runWithRetries(1), Math.max(150, safeDelay));
  }

  private async executeJobAttempt(publishJobId: string, attempt: number): Promise<void> {
    const job = await store.getJob(publishJobId);
    if (!job) return;
    const post = await store.getPost(job.postId);
    if (!post) throw new Error('Associated post no longer exists');

    await store.updateJob(publishJobId, {
      status: 'Processing',
      attempts: attempt,
    });

    const result = await publishToMockSocialProvider({
      post,
      platform: job.platform,
      attempt,
      simulateFailure: job.simulateFailure,
    });

    await store.updateJob(publishJobId, {
      status: 'Published',
      attempts: attempt,
      externalPostId: result.externalPostId,
      publishedAt: result.publishedAt,
      lastError: null,
    });
  }
}

export const publishQueue = new PublishQueueService();
