import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';
import { config } from '../config';
import {
  ApprovalHistoryEntry,
  ApprovalStatus,
  DashboardSummary,
  JobStatus,
  Platform,
  Post,
  PublishJob,
} from '../types';
import { validateBusinessClaims } from '../services/claimValidator';
import { getProviderLabel } from '../services/mockPublisher';

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  business_name TEXT NOT NULL,
  business_details TEXT NOT NULL,
  topic TEXT NOT NULL,
  target_audience TEXT NOT NULL,
  tone TEXT NOT NULL,
  platforms JSONB NOT NULL,
  caption TEXT NOT NULL,
  hashtags JSONB NOT NULL,
  cta TEXT NOT NULL,
  ai_provider TEXT NOT NULL,
  claim_validation JSONB NOT NULL,
  approval_status TEXT NOT NULL DEFAULT 'DRAFT',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS approval_history (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  actor TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS publish_jobs (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  platform TEXT NOT NULL,
  provider_label TEXT NOT NULL,
  status TEXT NOT NULL,
  mode TEXT NOT NULL,
  scheduled_at TIMESTAMPTZ,
  idempotency_key TEXT NOT NULL UNIQUE,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  simulate_failure BOOLEAN NOT NULL DEFAULT FALSE,
  external_post_id TEXT,
  last_error TEXT,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

class DataStore {
  private pool: Pool | null = null;
  private mode: 'postgresql' | 'memory' = 'memory';

  private memPosts = new Map<string, Post>();
  private memHistory: ApprovalHistoryEntry[] = [];
  private memJobs = new Map<string, PublishJob>();

  async init(): Promise<void> {
    if (config.databaseUrl) {
      try {
        const useSsl = !config.databaseUrl.includes('localhost') && !config.databaseUrl.includes('postgres:5432');
        this.pool = new Pool({
          connectionString: config.databaseUrl,
          ssl: useSsl ? { rejectUnauthorized: false } : undefined,
        });
        await this.pool.query('SELECT 1');
        const schemaPath = path.join(__dirname, 'schema.sql');
        const sql = fs.existsSync(schemaPath) ? fs.readFileSync(schemaPath, 'utf-8') : SCHEMA_SQL;
        await this.pool.query(sql);
        this.mode = 'postgresql';
        console.log('[DB] Connected to PostgreSQL');
      } catch (err) {
        console.warn('[DB] PostgreSQL unavailable, falling back to in-memory store:', (err as Error).message);
        this.pool = null;
        this.mode = 'memory';
      }
    } else {
      console.log('[DB] DATABASE_URL not set; using in-memory store with demo seed data');
      this.mode = 'memory';
    }

    await this.seedIfEmpty();
  }

  getStorageMode(): 'postgresql' | 'memory' {
    return this.mode;
  }

  private mapPostRow(row: any): Post {
    return {
      id: row.id,
      businessName: row.business_name,
      businessDetails: row.business_details,
      topic: row.topic,
      targetAudience: row.target_audience,
      tone: row.tone,
      platforms: row.platforms,
      caption: row.caption,
      hashtags: row.hashtags,
      cta: row.cta,
      aiProvider: row.ai_provider,
      claimValidation: row.claim_validation,
      approvalStatus: row.approval_status,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  private mapHistoryRow(row: any): ApprovalHistoryEntry {
    return {
      id: row.id,
      postId: row.post_id,
      action: row.action,
      actor: row.actor,
      fromStatus: row.from_status,
      toStatus: row.to_status,
      note: row.note ?? undefined,
      createdAt: new Date(row.created_at).toISOString(),
    };
  }

  private mapJobRow(row: any): PublishJob {
    return {
      id: row.id,
      postId: row.post_id,
      platform: row.platform,
      providerLabel: row.provider_label,
      status: row.status,
      mode: row.mode,
      scheduledAt: row.scheduled_at ? new Date(row.scheduled_at).toISOString() : null,
      idempotencyKey: row.idempotency_key,
      attempts: Number(row.attempts),
      maxAttempts: Number(row.max_attempts),
      simulateFailure: Boolean(row.simulate_failure),
      externalPostId: row.external_post_id ?? null,
      lastError: row.last_error ?? null,
      publishedAt: row.published_at ? new Date(row.published_at).toISOString() : null,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  async listPosts(): Promise<Post[]> {
    if (this.pool) {
      const res = await this.pool.query('SELECT * FROM posts ORDER BY created_at DESC');
      return res.rows.map((r) => this.mapPostRow(r));
    }
    return Array.from(this.memPosts.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  async getPost(id: string): Promise<Post | null> {
    if (this.pool) {
      const res = await this.pool.query('SELECT * FROM posts WHERE id = $1', [id]);
      return res.rows[0] ? this.mapPostRow(res.rows[0]) : null;
    }
    return this.memPosts.get(id) ?? null;
  }

  async createPost(post: Post): Promise<Post> {
    if (this.pool) {
      await this.pool.query(
        `INSERT INTO posts (
          id, business_name, business_details, topic, target_audience, tone,
          platforms, caption, hashtags, cta, ai_provider, claim_validation,
          approval_status, created_at, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
        [
          post.id,
          post.businessName,
          post.businessDetails,
          post.topic,
          post.targetAudience,
          post.tone,
          JSON.stringify(post.platforms),
          post.caption,
          JSON.stringify(post.hashtags),
          post.cta,
          post.aiProvider,
          JSON.stringify(post.claimValidation),
          post.approvalStatus,
          post.createdAt,
          post.updatedAt,
        ]
      );
      return post;
    }
    this.memPosts.set(post.id, post);
    return post;
  }

  async updatePost(id: string, patch: Partial<Post>): Promise<Post | null> {
    const existing = await this.getPost(id);
    if (!existing) return null;
    const updated: Post = {
      ...existing,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    if (this.pool) {
      await this.pool.query(
        `UPDATE posts SET
          business_name=$2, business_details=$3, topic=$4, target_audience=$5,
          tone=$6, platforms=$7, caption=$8, hashtags=$9, cta=$10,
          ai_provider=$11, claim_validation=$12, approval_status=$13, updated_at=$14
         WHERE id=$1`,
        [
          updated.id,
          updated.businessName,
          updated.businessDetails,
          updated.topic,
          updated.targetAudience,
          updated.tone,
          JSON.stringify(updated.platforms),
          updated.caption,
          JSON.stringify(updated.hashtags),
          updated.cta,
          updated.aiProvider,
          JSON.stringify(updated.claimValidation),
          updated.approvalStatus,
          updated.updatedAt,
        ]
      );
      return updated;
    }
    this.memPosts.set(id, updated);
    return updated;
  }

  async addApprovalHistory(entry: ApprovalHistoryEntry): Promise<ApprovalHistoryEntry> {
    if (this.pool) {
      await this.pool.query(
        `INSERT INTO approval_history (id, post_id, action, actor, from_status, to_status, note, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          entry.id,
          entry.postId,
          entry.action,
          entry.actor,
          entry.fromStatus,
          entry.toStatus,
          entry.note ?? null,
          entry.createdAt,
        ]
      );
      return entry;
    }
    this.memHistory.push(entry);
    return entry;
  }

  async getApprovalHistory(postId: string): Promise<ApprovalHistoryEntry[]> {
    if (this.pool) {
      const res = await this.pool.query(
        'SELECT * FROM approval_history WHERE post_id = $1 ORDER BY created_at DESC',
        [postId]
      );
      return res.rows.map((r) => this.mapHistoryRow(r));
    }
    return this.memHistory
      .filter((h) => h.postId === postId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async listJobs(postId?: string): Promise<PublishJob[]> {
    if (this.pool) {
      const res = postId
        ? await this.pool.query('SELECT * FROM publish_jobs WHERE post_id = $1 ORDER BY created_at DESC', [postId])
        : await this.pool.query('SELECT * FROM publish_jobs ORDER BY created_at DESC');
      return res.rows.map((r) => this.mapJobRow(r));
    }
    const all = Array.from(this.memJobs.values());
    const filtered = postId ? all.filter((j) => j.postId === postId) : all;
    return filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async getJob(id: string): Promise<PublishJob | null> {
    if (this.pool) {
      const res = await this.pool.query('SELECT * FROM publish_jobs WHERE id = $1', [id]);
      return res.rows[0] ? this.mapJobRow(res.rows[0]) : null;
    }
    return this.memJobs.get(id) ?? null;
  }

  async getJobByIdempotencyKey(key: string): Promise<PublishJob | null> {
    if (this.pool) {
      const res = await this.pool.query('SELECT * FROM publish_jobs WHERE idempotency_key = $1', [key]);
      return res.rows[0] ? this.mapJobRow(res.rows[0]) : null;
    }
    for (const job of this.memJobs.values()) {
      if (job.idempotencyKey === key) return job;
    }
    return null;
  }

  async createJob(job: PublishJob): Promise<PublishJob> {
    if (this.pool) {
      await this.pool.query(
        `INSERT INTO publish_jobs (
          id, post_id, platform, provider_label, status, mode, scheduled_at,
          idempotency_key, attempts, max_attempts, simulate_failure,
          external_post_id, last_error, published_at, created_at, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
        [
          job.id,
          job.postId,
          job.platform,
          job.providerLabel,
          job.status,
          job.mode,
          job.scheduledAt,
          job.idempotencyKey,
          job.attempts,
          job.maxAttempts,
          job.simulateFailure,
          job.externalPostId,
          job.lastError,
          job.publishedAt,
          job.createdAt,
          job.updatedAt,
        ]
      );
      return job;
    }
    this.memJobs.set(job.id, job);
    return job;
  }

  async updateJob(id: string, patch: Partial<PublishJob>): Promise<PublishJob | null> {
    const existing = await this.getJob(id);
    if (!existing) return null;
    const updated: PublishJob = {
      ...existing,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    if (this.pool) {
      await this.pool.query(
        `UPDATE publish_jobs SET
          status=$2, attempts=$3, simulate_failure=$4, external_post_id=$5,
          last_error=$6, published_at=$7, scheduled_at=$8, updated_at=$9
         WHERE id=$1`,
        [
          updated.id,
          updated.status,
          updated.attempts,
          updated.simulateFailure,
          updated.externalPostId,
          updated.lastError,
          updated.publishedAt,
          updated.scheduledAt,
          updated.updatedAt,
        ]
      );
      return updated;
    }
    this.memJobs.set(id, updated);
    return updated;
  }

  async getDashboardSummary(queueMode: 'bullmq-redis' | 'in-process'): Promise<DashboardSummary> {
    const posts = await this.listPosts();
    const jobs = await this.listJobs();

    return {
      totalPosts: posts.length,
      draftPosts: posts.filter((p) => p.approvalStatus === 'DRAFT').length,
      pendingReviewPosts: posts.filter((p) => p.approvalStatus === 'PENDING_REVIEW').length,
      approvedPosts: posts.filter((p) => p.approvalStatus === 'APPROVED').length,
      rejectedPosts: posts.filter((p) => p.approvalStatus === 'REJECTED').length,
      scheduledPosts: jobs.filter((j) => j.status === 'Scheduled').length,
      publishedPosts: jobs.filter((j) => j.status === 'Published').length,
      failedJobs: jobs.filter((j) => j.status === 'Failed').length,
      queuedOrProcessingJobs: jobs.filter((j) => j.status === 'Queued' || j.status === 'Processing').length,
      storageMode: this.mode,
      queueMode,
    };
  }

  private async seedIfEmpty(): Promise<void> {
    const existing = await this.listPosts();
    if (existing.length > 0) return;

    const now = Date.now();
    const iso = (offsetMs: number) => new Date(now + offsetMs).toISOString();

    const seedPosts: Array<{ post: Post; history: ApprovalHistoryEntry[]; jobs: PublishJob[] }> = [
      {
        post: {
          id: 'post_seed_1',
          businessName: 'Roast & Bloom Coffee',
          businessDetails: 'Specialty single-origin espresso bar in downtown Austin serving freshly roasted beans and oat milk lattes daily from 7 AM to 6 PM.',
          topic: 'Autumn Maple Oat Latte Launch',
          targetAudience: 'Local coffee lovers & remote workers',
          tone: 'Friendly',
          platforms: ['instagram', 'facebook'],
          caption: 'Crisp mornings call for something cozy. Stop by Roast & Bloom Coffee in downtown Austin for our seasonal Maple Oat Latte, crafted with freshly roasted single-origin espresso and creamy oat milk daily from 7 AM to 6 PM.',
          hashtags: ['#RoastAndBloom', '#AustinCoffee', '#MapleOatLatte', '#SpecialtyCoffee', '#MorningRitual'],
          cta: 'Swing by before 6 PM today and tell us what you think!',
          aiProvider: 'Built-in Template AI',
          claimValidation: validateBusinessClaims(
            'Crisp mornings call for something cozy. Stop by Roast & Bloom Coffee in downtown Austin for our seasonal Maple Oat Latte.',
            'Swing by before 6 PM today!',
            'Specialty single-origin espresso bar in downtown Austin serving freshly roasted beans and oat milk lattes daily from 7 AM to 6 PM.'
          ),
          approvalStatus: 'APPROVED',
          createdAt: iso(-86400000 * 2),
          updatedAt: iso(-86400000 * 1.5),
        },
        history: [
          {
            id: 'hist_seed_1',
            postId: 'post_seed_1',
            action: 'CREATED',
            actor: 'demo@socialflow.ai',
            fromStatus: null,
            toStatus: 'DRAFT',
            note: 'Generated with AI Content Studio',
            createdAt: iso(-86400000 * 2),
          },
          {
            id: 'hist_seed_2',
            postId: 'post_seed_1',
            action: 'APPROVED',
            actor: 'demo@socialflow.ai',
            fromStatus: 'DRAFT',
            toStatus: 'APPROVED',
            note: 'Copy matches verified store hours and menu.',
            createdAt: iso(-86400000 * 1.5),
          },
        ],
        jobs: [
          {
            id: 'job_seed_1',
            postId: 'post_seed_1',
            platform: 'instagram',
            providerLabel: getProviderLabel('instagram'),
            status: 'Published',
            mode: 'immediate',
            scheduledAt: null,
            idempotencyKey: 'pub:post_seed_1:instagram:immediate',
            attempts: 1,
            maxAttempts: 3,
            simulateFailure: false,
            externalPostId: 'mock_ig_9f42a1c3b0',
            lastError: null,
            publishedAt: iso(-86400000),
            createdAt: iso(-86400000 * 1.2),
            updatedAt: iso(-86400000),
          },
        ],
      },
      {
        post: {
          id: 'post_seed_2',
          businessName: 'PulseFit Studio',
          businessDetails: 'Boutique HIIT and mobility studio offering small-group classes with certified trainers and flexible weekly memberships.',
          topic: 'Weekend Mobility & Recovery Workshop',
          targetAudience: 'Busy professionals & runners',
          tone: 'Inspirational',
          platforms: ['facebook', 'instagram'],
          caption: 'Strong workouts deserve smart recovery. Join our certified trainers at PulseFit Studio this Saturday for a small-group Mobility & Recovery Workshop designed to help runners and busy professionals move comfortably.',
          hashtags: ['#PulseFitStudio', '#MobilityWorkshop', '#SmallGroupTraining', '#ActiveRecovery', '#FitnessCommunity'],
          cta: 'Reserve your spot through the link in our bio.',
          aiProvider: 'Built-in Template AI',
          claimValidation: validateBusinessClaims(
            'Strong workouts deserve smart recovery. Join our certified trainers at PulseFit Studio.',
            'Reserve your spot through the link in our bio.',
            'Boutique HIIT and mobility studio offering small-group classes with certified trainers and flexible weekly memberships.'
          ),
          approvalStatus: 'APPROVED',
          createdAt: iso(-86400000),
          updatedAt: iso(-43200000),
        },
        history: [
          {
            id: 'hist_seed_3',
            postId: 'post_seed_2',
            action: 'APPROVED',
            actor: 'demo@socialflow.ai',
            fromStatus: 'PENDING_REVIEW',
            toStatus: 'APPROVED',
            note: 'Approved for weekend campaign.',
            createdAt: iso(-43200000),
          },
        ],
        jobs: [
          {
            id: 'job_seed_2',
            postId: 'post_seed_2',
            platform: 'facebook',
            providerLabel: getProviderLabel('facebook'),
            status: 'Scheduled',
            mode: 'scheduled',
            scheduledAt: iso(86400000 * 2),
            idempotencyKey: 'pub:post_seed_2:facebook:scheduled',
            attempts: 0,
            maxAttempts: 3,
            simulateFailure: false,
            externalPostId: null,
            lastError: null,
            publishedAt: null,
            createdAt: iso(-3600000),
            updatedAt: iso(-3600000),
          },
        ],
      },
      {
        post: {
          id: 'post_seed_3',
          businessName: 'GreenLeaf Organics',
          businessDetails: 'Family-run organic grocery delivering fresh seasonal produce boxes across the metro area every Wednesday.',
          topic: 'Wednesday Produce Box Subscriptions',
          targetAudience: 'Health-conscious families',
          tone: 'Bold',
          platforms: ['instagram'],
          caption: 'Upgrade your midweek meals with GreenLeaf Organics! Our #1 farm-fresh boxes deliver 100% guaranteed freshness with 30% off your first order every Wednesday.',
          hashtags: ['#GreenLeafOrganics', '#OrganicProduce', '#FarmToTable', '#HealthyFamilies'],
          cta: 'Order your Wednesday box today!',
          aiProvider: 'Built-in Template AI',
          claimValidation: validateBusinessClaims(
            'Upgrade your midweek meals with GreenLeaf Organics! Our #1 farm-fresh boxes deliver 100% guaranteed freshness with 30% off your first order every Wednesday.',
            'Order your Wednesday box today!',
            'Family-run organic grocery delivering fresh seasonal produce boxes across the metro area every Wednesday.'
          ),
          approvalStatus: 'PENDING_REVIEW',
          createdAt: iso(-7200000),
          updatedAt: iso(-7200000),
        },
        history: [
          {
            id: 'hist_seed_4',
            postId: 'post_seed_3',
            action: 'CREATED',
            actor: 'demo@socialflow.ai',
            fromStatus: null,
            toStatus: 'PENDING_REVIEW',
            note: 'Flagged by claim validator — needs edit before approval.',
            createdAt: iso(-7200000),
          },
        ],
        jobs: [],
      },
      {
        post: {
          id: 'post_seed_4',
          businessName: 'CloudDesk SaaS',
          businessDetails: 'Team workspace software helping remote teams organize tasks, shared docs, and sprint retrospectives in one dashboard.',
          topic: 'Q4 Product Release Notes',
          targetAudience: 'Startup founders & product managers',
          tone: 'Professional',
          platforms: ['facebook'],
          caption: 'Streamline your weekly sprint reviews with CloudDesk SaaS. Bring tasks, shared docs, and retrospectives together in a single workspace built for remote product teams.',
          hashtags: ['#CloudDeskSaaS', '#RemoteWork', '#ProductManagement', '#TeamProductivity'],
          cta: 'Explore the latest release notes on our website.',
          aiProvider: 'Built-in Template AI',
          claimValidation: validateBusinessClaims(
            'Streamline your weekly sprint reviews with CloudDesk SaaS.',
            'Explore the latest release notes on our website.',
            'Team workspace software helping remote teams organize tasks, shared docs, and sprint retrospectives in one dashboard.'
          ),
          approvalStatus: 'APPROVED',
          createdAt: iso(-18000000),
          updatedAt: iso(-14400000),
        },
        history: [
          {
            id: 'hist_seed_5',
            postId: 'post_seed_4',
            action: 'APPROVED',
            actor: 'demo@socialflow.ai',
            fromStatus: 'DRAFT',
            toStatus: 'APPROVED',
            note: 'Ready for release announcement.',
            createdAt: iso(-14400000),
          },
        ],
        jobs: [
          {
            id: 'job_seed_3',
            postId: 'post_seed_4',
            platform: 'facebook',
            providerLabel: getProviderLabel('facebook'),
            status: 'Failed',
            mode: 'immediate',
            scheduledAt: null,
            idempotencyKey: 'pub:post_seed_4:facebook:seed-fail',
            attempts: 3,
            maxAttempts: 3,
            simulateFailure: true,
            externalPostId: null,
            lastError: '[MOCK PROVIDER ERROR] Simulated FACEBOOK API rate-limit (HTTP 429) on attempt 3',
            publishedAt: null,
            createdAt: iso(-10800000),
            updatedAt: iso(-10700000),
          },
        ],
      },
    ];

    for (const item of seedPosts) {
      await this.createPost(item.post);
      for (const h of item.history) {
        await this.addApprovalHistory(h);
      }
      for (const j of item.jobs) {
        await this.createJob(j);
      }
    }
  }

  newId(prefix: string): string {
    return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
  }
}

export const store = new DataStore();
