import {
  ApprovalHistoryEntry,
  ApprovalStatus,
  ClaimValidationResult,
  ClaimWarning,
  DashboardSummary,
  Platform,
  Post,
  PublishJob,
  Tone,
} from '../types';

const STORAGE_KEY = 'socialflow_ai_demo_state_v1';

interface DemoState {
  posts: Post[];
  history: ApprovalHistoryEntry[];
  jobs: PublishJob[];
}

const CLAIM_RULES: Array<{
  regex: RegExp;
  severity: 'high' | 'medium';
  reason: string;
  suggestion: string;
}> = [
  {
    regex: /\b(#1|number\s*one|world'?s\s+best|best\s+in\s+the\s+world|industry[- ]leading)\b/gi,
    severity: 'high',
    reason: 'Superlative ranking claim is not stated in verified business details.',
    suggestion: 'Replace with a grounded benefit or add verified proof to business details.',
  },
  {
    regex: /\b(100%|guaranteed|risk[- ]free|money[- ]back\s+guarantee|never\s+fails?)\b/gi,
    severity: 'high',
    reason: 'Absolute guarantee claim must be explicitly supported by business details.',
    suggestion: 'Soften the wording or document exact guarantee terms in business details.',
  },
  {
    regex: /\b(clinically\s+proven|scientifically\s+proven|fda\s+approved|doctor\s+recommended|award[- ]winning)\b/gi,
    severity: 'high',
    reason: 'Certification, clinical, or award claim requires explicit evidence in business details.',
    suggestion: 'Remove unless explicitly listed in verified business details.',
  },
  {
    regex: /\b(free\s+forever|lifetime\s+free|unlimited\s+free)\b/gi,
    severity: 'medium',
    reason: 'Open-ended free promise is not verified in business details.',
    suggestion: 'State the exact verified offer instead.',
  },
  {
    regex: /\b\d{1,3}%\s*(off|discount|faster|better|more|savings?)\b/gi,
    severity: 'high',
    reason: 'Specific percentage claim does not appear in verified business details.',
    suggestion: 'Only use numbers explicitly listed in verified business details.',
  },
];

export function validateClaimsLocal(
  caption: string,
  cta: string,
  businessDetails: string
): ClaimValidationResult {
  const combined = `${caption} ${cta}`;
  const facts = businessDetails.toLowerCase();
  const warnings: ClaimWarning[] = [];
  const seen = new Set<string>();

  for (const rule of CLAIM_RULES) {
    const matches = combined.match(rule.regex);
    if (!matches) continue;
    for (const raw of matches) {
      const key = raw.toLowerCase().trim();
      if (seen.has(key) || facts.includes(key)) continue;
      seen.add(key);
      warnings.push({
        phrase: raw.trim(),
        severity: rule.severity,
        reason: rule.reason,
        suggestion: rule.suggestion,
      });
    }
  }

  return {
    isValid: warnings.length === 0,
    warnings,
    checkedAt: new Date().toISOString(),
  };
}

function sanitizeClaimsLocal(caption: string, cta: string, businessDetails: string) {
  const facts = businessDetails.toLowerCase();
  const pairs: Array<[RegExp, string]> = [
    [/\b(#1|number\s*one|world'?s\s+best|best\s+in\s+the\s+world|industry[- ]leading)\b/gi, 'trusted'],
    [/\b(100%|guaranteed|risk[- ]free|money[- ]back\s+guarantee|never\s+fails?)\b/gi, 'reliable'],
    [/\b(clinically\s+proven|scientifically\s+proven|fda\s+approved|doctor\s+recommended|award[- ]winning)\b/gi, 'carefully crafted'],
    [/\b(free\s+forever|lifetime\s+free|unlimited\s+free)\b/gi, 'accessible'],
    [/\b\d{1,3}%\s*(off|discount|faster|better|more|savings?)\b/gi, 'great value'],
  ];
  let cleanCaption = caption;
  let cleanCta = cta;
  for (const [regex, replacement] of pairs) {
    cleanCaption = cleanCaption.replace(regex, (m) => (facts.includes(m.toLowerCase().trim()) ? m : replacement));
    cleanCta = cleanCta.replace(regex, (m) => (facts.includes(m.toLowerCase().trim()) ? m : replacement));
  }
  cleanCaption = cleanCaption.replace(/\s{2,}/g, ' ').trim();
  cleanCta = cleanCta.replace(/\s{2,}/g, ' ').trim();
  return {
    caption: cleanCaption,
    cta: cleanCta,
    validation: validateClaimsLocal(cleanCaption, cleanCta, businessDetails),
  };
}

function providerLabel(platform: Platform): string {
  return platform === 'facebook'
    ? 'Mock Facebook Graph API Provider'
    : 'Mock Instagram Graph API Provider';
}

function createSeedState(): DemoState {
  const now = Date.now();
  const iso = (offsetMs: number) => new Date(now + offsetMs).toISOString();

  const posts: Post[] = [
    {
      id: 'post_demo_1',
      businessName: 'Roast & Bloom Coffee',
      businessDetails:
        'Specialty single-origin espresso bar in downtown Austin serving freshly roasted beans and oat milk lattes daily from 7 AM to 6 PM.',
      topic: 'Autumn Maple Oat Latte Launch',
      targetAudience: 'Local coffee lovers & remote workers',
      tone: 'Friendly',
      platforms: ['instagram', 'facebook'],
      caption:
        'Crisp mornings call for something cozy. Stop by Roast & Bloom Coffee in downtown Austin for our seasonal Maple Oat Latte, crafted with freshly roasted single-origin espresso and creamy oat milk daily from 7 AM to 6 PM.',
      hashtags: ['#RoastAndBloom', '#AustinCoffee', '#MapleOatLatte', '#SpecialtyCoffee', '#MorningRitual'],
      cta: 'Swing by before 6 PM today and tell us what you think!',
      aiProvider: 'Demo AI Studio (Offline Fallback)',
      claimValidation: validateClaimsLocal(
        'Crisp mornings call for something cozy. Stop by Roast & Bloom Coffee in downtown Austin.',
        'Swing by before 6 PM today!',
        'Specialty single-origin espresso bar in downtown Austin serving freshly roasted beans and oat milk lattes daily from 7 AM to 6 PM.'
      ),
      approvalStatus: 'APPROVED',
      createdAt: iso(-86400000 * 2),
      updatedAt: iso(-86400000 * 1.5),
    },
    {
      id: 'post_demo_2',
      businessName: 'PulseFit Studio',
      businessDetails:
        'Boutique HIIT and mobility studio offering small-group classes with certified trainers and flexible weekly memberships.',
      topic: 'Weekend Mobility & Recovery Workshop',
      targetAudience: 'Busy professionals & runners',
      tone: 'Inspirational',
      platforms: ['facebook', 'instagram'],
      caption:
        'Strong workouts deserve smart recovery. Join our certified trainers at PulseFit Studio this Saturday for a small-group Mobility & Recovery Workshop designed to help runners and busy professionals move comfortably.',
      hashtags: ['#PulseFitStudio', '#MobilityWorkshop', '#SmallGroupTraining', '#ActiveRecovery', '#FitnessCommunity'],
      cta: 'Reserve your spot through the link in our bio.',
      aiProvider: 'Demo AI Studio (Offline Fallback)',
      claimValidation: validateClaimsLocal(
        'Strong workouts deserve smart recovery. Join our certified trainers at PulseFit Studio.',
        'Reserve your spot through the link in our bio.',
        'Boutique HIIT and mobility studio offering small-group classes with certified trainers and flexible weekly memberships.'
      ),
      approvalStatus: 'APPROVED',
      createdAt: iso(-86400000),
      updatedAt: iso(-43200000),
    },
    {
      id: 'post_demo_3',
      businessName: 'GreenLeaf Organics',
      businessDetails:
        'Family-run organic grocery delivering fresh seasonal produce boxes across the metro area every Wednesday.',
      topic: 'Wednesday Produce Box Subscriptions',
      targetAudience: 'Health-conscious families',
      tone: 'Bold',
      platforms: ['instagram'],
      caption:
        'Upgrade your midweek meals with GreenLeaf Organics! Our #1 farm-fresh boxes deliver 100% guaranteed freshness with 30% off your first order every Wednesday.',
      hashtags: ['#GreenLeafOrganics', '#OrganicProduce', '#FarmToTable', '#HealthyFamilies'],
      cta: 'Order your Wednesday box today!',
      aiProvider: 'Demo AI Studio (Offline Fallback)',
      claimValidation: validateClaimsLocal(
        'Upgrade your midweek meals with GreenLeaf Organics! Our #1 farm-fresh boxes deliver 100% guaranteed freshness with 30% off your first order every Wednesday.',
        'Order your Wednesday box today!',
        'Family-run organic grocery delivering fresh seasonal produce boxes across the metro area every Wednesday.'
      ),
      approvalStatus: 'PENDING_REVIEW',
      createdAt: iso(-7200000),
      updatedAt: iso(-7200000),
    },
    {
      id: 'post_demo_4',
      businessName: 'CloudDesk SaaS',
      businessDetails:
        'Team workspace software helping remote teams organize tasks, shared docs, and sprint retrospectives in one dashboard.',
      topic: 'Q4 Product Release Notes',
      targetAudience: 'Startup founders & product managers',
      tone: 'Professional',
      platforms: ['facebook'],
      caption:
        'Streamline your weekly sprint reviews with CloudDesk SaaS. Bring tasks, shared docs, and retrospectives together in a single workspace built for remote product teams.',
      hashtags: ['#CloudDeskSaaS', '#RemoteWork', '#ProductManagement', '#TeamProductivity'],
      cta: 'Explore the latest release notes on our website.',
      aiProvider: 'Demo AI Studio (Offline Fallback)',
      claimValidation: validateClaimsLocal(
        'Streamline your weekly sprint reviews with CloudDesk SaaS.',
        'Explore the latest release notes on our website.',
        'Team workspace software helping remote teams organize tasks, shared docs, and sprint retrospectives in one dashboard.'
      ),
      approvalStatus: 'APPROVED',
      createdAt: iso(-18000000),
      updatedAt: iso(-14400000),
    },
  ];

  const history: ApprovalHistoryEntry[] = [
    {
      id: 'hist_demo_1',
      postId: 'post_demo_1',
      action: 'CREATED',
      actor: 'demo@socialflow.ai',
      fromStatus: null,
      toStatus: 'DRAFT',
      note: 'Generated with AI Content Studio',
      createdAt: iso(-86400000 * 2),
    },
    {
      id: 'hist_demo_2',
      postId: 'post_demo_1',
      action: 'APPROVED',
      actor: 'demo@socialflow.ai',
      fromStatus: 'DRAFT',
      toStatus: 'APPROVED',
      note: 'Verified against store hours and menu.',
      createdAt: iso(-86400000 * 1.5),
    },
    {
      id: 'hist_demo_3',
      postId: 'post_demo_2',
      action: 'APPROVED',
      actor: 'demo@socialflow.ai',
      fromStatus: 'PENDING_REVIEW',
      toStatus: 'APPROVED',
      note: 'Ready for weekend campaign.',
      createdAt: iso(-43200000),
    },
    {
      id: 'hist_demo_4',
      postId: 'post_demo_3',
      action: 'CREATED',
      actor: 'demo@socialflow.ai',
      fromStatus: null,
      toStatus: 'PENDING_REVIEW',
      note: 'Flagged by claim validator — click Auto-Fix or edit before approving.',
      createdAt: iso(-7200000),
    },
    {
      id: 'hist_demo_5',
      postId: 'post_demo_4',
      action: 'APPROVED',
      actor: 'demo@socialflow.ai',
      fromStatus: 'DRAFT',
      toStatus: 'APPROVED',
      note: 'Approved for release notes broadcast.',
      createdAt: iso(-14400000),
    },
  ];

  const jobs: PublishJob[] = [
    {
      id: 'job_demo_1',
      postId: 'post_demo_1',
      platform: 'instagram',
      providerLabel: providerLabel('instagram'),
      status: 'Published',
      mode: 'immediate',
      scheduledAt: null,
      idempotencyKey: 'pub:post_demo_1:instagram:immediate',
      attempts: 1,
      maxAttempts: 3,
      simulateFailure: false,
      externalPostId: 'mock_ig_9f42a1c3b0',
      lastError: null,
      publishedAt: iso(-86400000),
      createdAt: iso(-86400000 * 1.2),
      updatedAt: iso(-86400000),
    },
    {
      id: 'job_demo_2',
      postId: 'post_demo_2',
      platform: 'facebook',
      providerLabel: providerLabel('facebook'),
      status: 'Scheduled',
      mode: 'scheduled',
      scheduledAt: iso(86400000 * 2),
      idempotencyKey: 'pub:post_demo_2:facebook:scheduled',
      attempts: 0,
      maxAttempts: 3,
      simulateFailure: false,
      externalPostId: null,
      lastError: null,
      publishedAt: null,
      createdAt: iso(-3600000),
      updatedAt: iso(-3600000),
    },
    {
      id: 'job_demo_3',
      postId: 'post_demo_4',
      platform: 'facebook',
      providerLabel: providerLabel('facebook'),
      status: 'Failed',
      mode: 'immediate',
      scheduledAt: null,
      idempotencyKey: 'pub:post_demo_4:facebook:seed-fail',
      attempts: 3,
      maxAttempts: 3,
      simulateFailure: true,
      externalPostId: null,
      lastError: '[MOCK PROVIDER ERROR] Simulated FACEBOOK API rate-limit (HTTP 429) on attempt 3',
      publishedAt: null,
      createdAt: iso(-10800000),
      updatedAt: iso(-10700000),
    },
  ];

  return { posts, history, jobs };
}

function loadState(): DemoState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as DemoState;
  } catch {
    // ignore storage errors
  }
  const seeded = createSeedState();
  saveState(seeded);
  return seeded;
}

function saveState(state: DemoState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function generateCopyLocal(input: {
  businessName: string;
  businessDetails: string;
  topic: string;
  targetAudience: string;
  tone: Tone;
  platforms: Platform[];
}) {
  const openers: Record<Tone, string> = {
    Professional: `At ${input.businessName}, we are focused on delivering practical value around ${input.topic}.`,
    Friendly: `Hey ${input.targetAudience}! We're excited to share our latest update on ${input.topic} at ${input.businessName}.`,
    Witty: `Good news for ${input.targetAudience}: ${input.businessName} just made ${input.topic} way easier to love.`,
    Bold: `Ready to level up ${input.topic}? ${input.businessName} is built for ${input.targetAudience}.`,
    Inspirational: `Small, consistent steps create lasting momentum. At ${input.businessName}, ${input.topic} is designed to support ${input.targetAudience}.`,
  };

  const snippet =
    input.businessDetails.length > 170
      ? `${input.businessDetails.slice(0, 167).trim()}...`
      : input.businessDetails.trim();

  const slug = (s: string) =>
    s
      .replace(/[^a-zA-Z0-9\s]/g, '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase())
      .join('');

  const ctas: Record<Tone, string> = {
    Professional: `Visit ${input.businessName} today to learn more.`,
    Friendly: `Drop a comment below or tap our link in bio to check it out!`,
    Witty: `Tap the link and see what the buzz is about.`,
    Bold: `Explore ${input.businessName} now and take the next step.`,
    Inspirational: `Start your journey with ${input.businessName} today.`,
  };

  return {
    caption: `${openers[input.tone]} ${snippet}`,
    hashtags: Array.from(
      new Set([
        `#${slug(input.businessName) || 'BrandUpdate'}`,
        `#${slug(input.topic) || 'SocialContent'}`,
        `#${input.tone}Tone`,
        '#SmallBusiness',
        ...input.platforms.map((p) => (p === 'instagram' ? '#InstagramReady' : '#FacebookCommunity')),
      ])
    ).slice(0, 5),
    cta: ctas[input.tone],
    aiProvider: 'Demo AI Studio (Offline Fallback)',
  };
}

export const demoStore = {
  reset(): void {
    const fresh = createSeedState();
    saveState(fresh);
  },

  getDashboard(): { summary: DashboardSummary; recentPosts: Post[]; recentJobs: PublishJob[] } {
    const state = loadState();
    const summary: DashboardSummary = {
      totalPosts: state.posts.length,
      draftPosts: state.posts.filter((p) => p.approvalStatus === 'DRAFT').length,
      pendingReviewPosts: state.posts.filter((p) => p.approvalStatus === 'PENDING_REVIEW').length,
      approvedPosts: state.posts.filter((p) => p.approvalStatus === 'APPROVED').length,
      rejectedPosts: state.posts.filter((p) => p.approvalStatus === 'REJECTED').length,
      scheduledPosts: state.jobs.filter((j) => j.status === 'Scheduled').length,
      publishedPosts: state.jobs.filter((j) => j.status === 'Published').length,
      failedJobs: state.jobs.filter((j) => j.status === 'Failed').length,
      queuedOrProcessingJobs: state.jobs.filter((j) => j.status === 'Queued' || j.status === 'Processing').length,
      storageMode: 'demo-local',
      queueMode: 'demo-simulated',
    };
    return {
      summary,
      recentPosts: state.posts.slice(0, 10),
      recentJobs: state.jobs.slice(0, 20),
    };
  },

  listPosts(): Post[] {
    return loadState().posts;
  },

  getPostDetail(id: string): { post: Post; approvalHistory: ApprovalHistoryEntry[]; jobs: PublishJob[] } {
    const state = loadState();
    const post = state.posts.find((p) => p.id === id);
    if (!post) throw new Error('Post not found');
    return {
      post,
      approvalHistory: state.history.filter((h) => h.postId === id),
      jobs: state.jobs.filter((j) => j.postId === id),
    };
  },

  generatePost(input: {
    businessName: string;
    businessDetails: string;
    topic: string;
    targetAudience: string;
    tone: Tone;
    platforms: Platform[];
    submitForReview?: boolean;
  }): Post {
    const state = loadState();
    const gen = generateCopyLocal(input);
    const now = new Date().toISOString();
    const status: ApprovalStatus = input.submitForReview ? 'PENDING_REVIEW' : 'DRAFT';
    const post: Post = {
      id: uid('post'),
      businessName: input.businessName.trim(),
      businessDetails: input.businessDetails.trim(),
      topic: input.topic.trim(),
      targetAudience: input.targetAudience.trim(),
      tone: input.tone,
      platforms: input.platforms,
      caption: gen.caption,
      hashtags: gen.hashtags,
      cta: gen.cta,
      aiProvider: gen.aiProvider,
      claimValidation: validateClaimsLocal(gen.caption, gen.cta, input.businessDetails),
      approvalStatus: status,
      createdAt: now,
      updatedAt: now,
    };

    state.posts.unshift(post);
    state.history.unshift({
      id: uid('hist'),
      postId: post.id,
      action: 'CREATED',
      actor: 'demo@socialflow.ai',
      fromStatus: null,
      toStatus: status,
      note: 'Generated in Demo Mode',
      createdAt: now,
    });
    saveState(state);
    return post;
  },

  regeneratePost(id: string): Post {
    const state = loadState();
    const idx = state.posts.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error('Post not found');
    const existing = state.posts[idx];
    const gen = generateCopyLocal(existing);
    const now = new Date().toISOString();
    const updated: Post = {
      ...existing,
      caption: `${gen.caption} (Refreshed angle)`,
      hashtags: gen.hashtags,
      cta: gen.cta,
      claimValidation: validateClaimsLocal(gen.caption, gen.cta, existing.businessDetails),
      approvalStatus: 'DRAFT',
      updatedAt: now,
    };
    state.posts[idx] = updated;
    state.history.unshift({
      id: uid('hist'),
      postId: id,
      action: 'REGENERATED',
      actor: 'demo@socialflow.ai',
      fromStatus: existing.approvalStatus,
      toStatus: 'DRAFT',
      note: 'Regenerated copy; approval reset to DRAFT.',
      createdAt: now,
    });
    saveState(state);
    return updated;
  },

  updatePost(
    id: string,
    patch: {
      caption?: string;
      hashtags?: string[];
      cta?: string;
      platforms?: Platform[];
      autoFixClaims?: boolean;
    }
  ): Post {
    const state = loadState();
    const idx = state.posts.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error('Post not found');
    const existing = state.posts[idx];

    let caption = patch.caption ?? existing.caption;
    let cta = patch.cta ?? existing.cta;
    let validation = validateClaimsLocal(caption, cta, existing.businessDetails);

    if (patch.autoFixClaims) {
      const fixed = sanitizeClaimsLocal(caption, cta, existing.businessDetails);
      caption = fixed.caption;
      cta = fixed.cta;
      validation = fixed.validation;
    }

    const nextStatus: ApprovalStatus =
      existing.approvalStatus === 'APPROVED' ? 'PENDING_REVIEW' : existing.approvalStatus;
    const now = new Date().toISOString();

    const updated: Post = {
      ...existing,
      caption,
      cta,
      hashtags: patch.hashtags ?? existing.hashtags,
      platforms: patch.platforms ?? existing.platforms,
      claimValidation: validation,
      approvalStatus: nextStatus,
      updatedAt: now,
    };
    state.posts[idx] = updated;
    state.history.unshift({
      id: uid('hist'),
      postId: id,
      action: 'EDITED',
      actor: 'demo@socialflow.ai',
      fromStatus: existing.approvalStatus,
      toStatus: nextStatus,
      note: patch.autoFixClaims
        ? 'Auto-fixed unsupported business claims.'
        : existing.approvalStatus === 'APPROVED'
        ? 'Edited after approval; requires re-approval.'
        : 'Draft updated.',
      createdAt: now,
    });
    saveState(state);
    return updated;
  },

  approvalAction(id: string, action: 'SUBMIT' | 'APPROVE' | 'REJECT', note?: string): Post {
    const state = loadState();
    const idx = state.posts.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error('Post not found');
    const existing = state.posts[idx];
    const map: Record<typeof action, ApprovalStatus> = {
      SUBMIT: 'PENDING_REVIEW',
      APPROVE: 'APPROVED',
      REJECT: 'REJECTED',
    };
    const actionMap: Record<typeof action, 'SUBMITTED' | 'APPROVED' | 'REJECTED'> = {
      SUBMIT: 'SUBMITTED',
      APPROVE: 'APPROVED',
      REJECT: 'REJECTED',
    };
    const now = new Date().toISOString();
    const updated: Post = {
      ...existing,
      approvalStatus: map[action],
      updatedAt: now,
    };
    state.posts[idx] = updated;
    state.history.unshift({
      id: uid('hist'),
      postId: id,
      action: actionMap[action],
      actor: 'demo@socialflow.ai',
      fromStatus: existing.approvalStatus,
      toStatus: map[action],
      note: note?.trim() || undefined,
      createdAt: now,
    });
    saveState(state);
    return updated;
  },

  publishPost(
    postId: string,
    payload: {
      platforms: Platform[];
      mode: 'immediate' | 'scheduled';
      scheduledAt?: string | null;
      idempotencyKey?: string;
      simulateFailure?: boolean;
    }
  ): { jobs: PublishJob[]; idempotentReplays: number } {
    const state = loadState();
    const post = state.posts.find((p) => p.id === postId);
    if (!post) throw new Error('Post not found');
    if (post.approvalStatus !== 'APPROVED') {
      throw new Error('Publishing blocked: post must be explicitly APPROVED first.');
    }

    const scheduledIso =
      payload.mode === 'scheduled' && payload.scheduledAt
        ? new Date(payload.scheduledAt).toISOString()
        : null;

    const createdJobs: PublishJob[] = [];
    let replays = 0;

    for (const platform of payload.platforms) {
      const key = payload.idempotencyKey
        ? `${payload.idempotencyKey}:${platform}`
        : `pub:${postId}:${platform}:${scheduledIso || 'immediate'}`;

      const existing = state.jobs.find((j) => j.idempotencyKey === key);
      if (existing) {
        replays += 1;
        createdJobs.push(existing);
        continue;
      }

      const now = new Date().toISOString();
      const delayMs =
        payload.mode === 'scheduled' && scheduledIso
          ? Math.max(0, new Date(scheduledIso).getTime() - Date.now())
          : 0;

      const job: PublishJob = {
        id: uid('job'),
        postId,
        platform,
        providerLabel: providerLabel(platform),
        status: delayMs > 0 ? 'Scheduled' : 'Queued',
        mode: payload.mode,
        scheduledAt: scheduledIso,
        idempotencyKey: key,
        attempts: 0,
        maxAttempts: 3,
        simulateFailure: Boolean(payload.simulateFailure),
        externalPostId: null,
        lastError: null,
        publishedAt: null,
        createdAt: now,
        updatedAt: now,
      };

      state.jobs.unshift(job);
      createdJobs.push(job);
      saveState(state);

      if (delayMs === 0) {
        this.simulateBackgroundExecution(job.id);
      }
    }

    return { jobs: createdJobs, idempotentReplays: replays };
  },

  retryJob(jobId: string): PublishJob {
    const state = loadState();
    const job = state.jobs.find((j) => j.id === jobId);
    if (!job) throw new Error('Job not found');
    job.status = 'Queued';
    job.attempts = 0;
    job.lastError = null;
    job.simulateFailure = false;
    job.updatedAt = new Date().toISOString();
    saveState(state);
    this.simulateBackgroundExecution(job.id);
    return job;
  },

  listJobs(postId?: string): PublishJob[] {
    const jobs = loadState().jobs;
    return postId ? jobs.filter((j) => j.postId === postId) : jobs;
  },

  simulateBackgroundExecution(jobId: string): void {
    const runAttempt = (attempt: number) => {
      const s1 = loadState();
      const j1 = s1.jobs.find((j) => j.id === jobId);
      if (!j1) return;
      j1.status = 'Processing';
      j1.attempts = attempt;
      j1.updatedAt = new Date().toISOString();
      saveState(s1);

      setTimeout(() => {
        const s2 = loadState();
        const j2 = s2.jobs.find((j) => j.id === jobId);
        if (!j2) return;

        if (j2.simulateFailure) {
          j2.lastError = `[MOCK PROVIDER ERROR] Simulated ${j2.platform.toUpperCase()} API rate-limit (HTTP 429) on attempt ${attempt}`;
          j2.updatedAt = new Date().toISOString();
          if (attempt < j2.maxAttempts) {
            j2.status = 'Queued';
            saveState(s2);
            setTimeout(() => runAttempt(attempt + 1), 700 * attempt);
          } else {
            j2.status = 'Failed';
            saveState(s2);
          }
        } else {
          j2.status = 'Published';
          j2.externalPostId = `mock_${j2.platform === 'facebook' ? 'fb' : 'ig'}_${Math.random()
            .toString(36)
            .slice(2, 10)}`;
          j2.publishedAt = new Date().toISOString();
          j2.lastError = null;
          j2.updatedAt = new Date().toISOString();
          saveState(s2);
        }
      }, 650);
    };

    setTimeout(() => runAttempt(1), 250);
  },
};
