export type Platform = 'facebook' | 'instagram';

export type Tone = 'Professional' | 'Friendly' | 'Witty' | 'Bold' | 'Inspirational';

export type ApprovalStatus = 'DRAFT' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED';

export type JobStatus = 'Queued' | 'Scheduled' | 'Processing' | 'Published' | 'Failed';

export interface ClaimWarning {
  phrase: string;
  severity: 'high' | 'medium';
  reason: string;
  suggestion: string;
}

export interface ClaimValidationResult {
  isValid: boolean;
  warnings: ClaimWarning[];
  checkedAt: string;
}

export interface ApprovalHistoryEntry {
  id: string;
  postId: string;
  action: 'CREATED' | 'EDITED' | 'REGENERATED' | 'SUBMITTED' | 'APPROVED' | 'REJECTED';
  actor: string;
  fromStatus: ApprovalStatus | null;
  toStatus: ApprovalStatus;
  note?: string;
  createdAt: string;
}

export interface Post {
  id: string;
  businessName: string;
  businessDetails: string;
  topic: string;
  targetAudience: string;
  tone: Tone;
  platforms: Platform[];
  caption: string;
  hashtags: string[];
  cta: string;
  aiProvider: string;
  claimValidation: ClaimValidationResult;
  approvalStatus: ApprovalStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PublishJob {
  id: string;
  postId: string;
  platform: Platform;
  providerLabel: string;
  status: JobStatus;
  mode: 'immediate' | 'scheduled';
  scheduledAt: string | null;
  idempotencyKey: string;
  attempts: number;
  maxAttempts: number;
  simulateFailure: boolean;
  externalPostId: string | null;
  lastError: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardSummary {
  totalPosts: number;
  draftPosts: number;
  pendingReviewPosts: number;
  approvedPosts: number;
  rejectedPosts: number;
  scheduledPosts: number;
  publishedPosts: number;
  failedJobs: number;
  queuedOrProcessingJobs: number;
  storageMode: 'postgresql' | 'memory' | 'demo-local';
  queueMode: 'bullmq-redis' | 'in-process' | 'demo-simulated';
}

export interface UserSession {
  token: string;
  user: {
    email: string;
    name: string;
    role: string;
  };
}
