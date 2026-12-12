import { Router } from 'express';
import { z } from 'zod';
import { store } from '../db/store';
import { AuthRequest } from '../middleware/auth';
import { generateSocialContent } from '../services/aiService';
import { sanitizeUnsupportedClaims, validateBusinessClaims } from '../services/claimValidator';
import { publishQueue } from '../services/publishQueue';
import { ApprovalStatus, Post } from '../types';

const platformEnum = z.enum(['facebook', 'instagram']);
const toneEnum = z.enum(['Professional', 'Friendly', 'Witty', 'Bold', 'Inspirational']);

const generatePostSchema = z.object({
  businessName: z.string().min(2, 'Business name is required'),
  businessDetails: z.string().min(10, 'Provide at least 10 characters of verified business details'),
  topic: z.string().min(3, 'Content topic is required'),
  targetAudience: z.string().min(3, 'Target audience is required'),
  tone: toneEnum,
  platforms: z.array(platformEnum).min(1, 'Select at least one platform'),
  submitForReview: z.boolean().optional(),
});

const updatePostSchema = z.object({
  caption: z.string().min(5).optional(),
  hashtags: z.array(z.string().min(1)).optional(),
  cta: z.string().min(2).optional(),
  platforms: z.array(platformEnum).min(1).optional(),
  businessDetails: z.string().min(10).optional(),
  autoFixClaims: z.boolean().optional(),
});

const approvalActionSchema = z.object({
  action: z.enum(['SUBMIT', 'APPROVE', 'REJECT']),
  note: z.string().max(400).optional(),
});

const publishRequestSchema = z.object({
  platforms: z.array(platformEnum).min(1),
  mode: z.enum(['immediate', 'scheduled']),
  scheduledAt: z.string().nullable().optional(),
  idempotencyKey: z.string().max(160).optional(),
  simulateFailure: z.boolean().optional(),
});

export const postsRouter = Router();

postsRouter.get('/', async (_req, res, next) => {
  try {
    const posts = await store.listPosts();
    res.json({ posts });
  } catch (err) {
    next(err);
  }
});

postsRouter.get('/:id', async (req, res, next) => {
  try {
    const post = await store.getPost(req.params.id);
    if (!post) {
      res.status(404).json({ error: 'Post not found' });
      return;
    }
    const [approvalHistory, jobs] = await Promise.all([
      store.getApprovalHistory(post.id),
      store.listJobs(post.id),
    ]);
    res.json({ post, approvalHistory, jobs });
  } catch (err) {
    next(err);
  }
});

postsRouter.post('/generate', async (req: AuthRequest, res, next) => {
  try {
    const input = generatePostSchema.parse(req.body);
    const generated = await generateSocialContent(input);
    const claimValidation = validateBusinessClaims(
      generated.caption,
      generated.cta,
      input.businessDetails
    );

    const now = new Date().toISOString();
    const initialStatus: ApprovalStatus = input.submitForReview ? 'PENDING_REVIEW' : 'DRAFT';

    const post: Post = {
      id: store.newId('post'),
      businessName: input.businessName.trim(),
      businessDetails: input.businessDetails.trim(),
      topic: input.topic.trim(),
      targetAudience: input.targetAudience.trim(),
      tone: input.tone,
      platforms: input.platforms,
      caption: generated.caption,
      hashtags: generated.hashtags,
      cta: generated.cta,
      aiProvider: generated.aiProvider,
      claimValidation,
      approvalStatus: initialStatus,
      createdAt: now,
      updatedAt: now,
    };

    await store.createPost(post);
    await store.addApprovalHistory({
      id: store.newId('hist'),
      postId: post.id,
      action: 'CREATED',
      actor: req.userEmail || 'demo@socialflow.ai',
      fromStatus: null,
      toStatus: initialStatus,
      note: `Generated via ${generated.aiProvider}`,
      createdAt: now,
    });

    res.status(201).json({ post });
  } catch (err) {
    next(err);
  }
});

postsRouter.post('/:id/regenerate', async (req: AuthRequest, res, next) => {
  try {
    const existing = await store.getPost(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Post not found' });
      return;
    }

    const generated = await generateSocialContent({
      businessName: existing.businessName,
      businessDetails: existing.businessDetails,
      topic: existing.topic,
      targetAudience: existing.targetAudience,
      tone: existing.tone,
      platforms: existing.platforms,
    });

    const claimValidation = validateBusinessClaims(
      generated.caption,
      generated.cta,
      existing.businessDetails
    );

    const nextStatus: ApprovalStatus = 'DRAFT';
    const updated = await store.updatePost(existing.id, {
      caption: generated.caption,
      hashtags: generated.hashtags,
      cta: generated.cta,
      aiProvider: generated.aiProvider,
      claimValidation,
      approvalStatus: nextStatus,
    });

    await store.addApprovalHistory({
      id: store.newId('hist'),
      postId: existing.id,
      action: 'REGENERATED',
      actor: req.userEmail || 'demo@socialflow.ai',
      fromStatus: existing.approvalStatus,
      toStatus: nextStatus,
      note: 'Content regenerated; approval reset to DRAFT.',
      createdAt: new Date().toISOString(),
    });

    res.json({ post: updated });
  } catch (err) {
    next(err);
  }
});

postsRouter.patch('/:id', async (req: AuthRequest, res, next) => {
  try {
    const existing = await store.getPost(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Post not found' });
      return;
    }

    const body = updatePostSchema.parse(req.body);
    let caption = body.caption ?? existing.caption;
    let cta = body.cta ?? existing.cta;
    const businessDetails = body.businessDetails ?? existing.businessDetails;
    const hashtags = body.hashtags
      ? body.hashtags.map((h) => (h.startsWith('#') ? h.trim() : `#${h.trim()}`))
      : existing.hashtags;

    let claimValidation = validateBusinessClaims(caption, cta, businessDetails);
    if (body.autoFixClaims) {
      const sanitized = sanitizeUnsupportedClaims(caption, cta, businessDetails);
      caption = sanitized.caption;
      cta = sanitized.cta;
      claimValidation = sanitized.validation;
    }

    // Editing an approved post requires re-approval before publishing
    const nextStatus: ApprovalStatus =
      existing.approvalStatus === 'APPROVED' ? 'PENDING_REVIEW' : existing.approvalStatus;

    const updated = await store.updatePost(existing.id, {
      caption,
      cta,
      hashtags,
      platforms: body.platforms ?? existing.platforms,
      businessDetails,
      claimValidation,
      approvalStatus: nextStatus,
    });

    await store.addApprovalHistory({
      id: store.newId('hist'),
      postId: existing.id,
      action: 'EDITED',
      actor: req.userEmail || 'demo@socialflow.ai',
      fromStatus: existing.approvalStatus,
      toStatus: nextStatus,
      note: body.autoFixClaims
        ? 'Auto-fixed unsupported business claims.'
        : existing.approvalStatus === 'APPROVED'
        ? 'Post edited after approval; moved back to PENDING_REVIEW.'
        : 'Draft updated.',
      createdAt: new Date().toISOString(),
    });

    res.json({ post: updated });
  } catch (err) {
    next(err);
  }
});

postsRouter.post('/:id/approval', async (req: AuthRequest, res, next) => {
  try {
    const existing = await store.getPost(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Post not found' });
      return;
    }

    const { action, note } = approvalActionSchema.parse(req.body);

    const statusMap: Record<typeof action, ApprovalStatus> = {
      SUBMIT: 'PENDING_REVIEW',
      APPROVE: 'APPROVED',
      REJECT: 'REJECTED',
    };

    const actionMap: Record<typeof action, 'SUBMITTED' | 'APPROVED' | 'REJECTED'> = {
      SUBMIT: 'SUBMITTED',
      APPROVE: 'APPROVED',
      REJECT: 'REJECTED',
    };

    const nextStatus = statusMap[action];
    const updated = await store.updatePost(existing.id, {
      approvalStatus: nextStatus,
    });

    const historyEntry = await store.addApprovalHistory({
      id: store.newId('hist'),
      postId: existing.id,
      action: actionMap[action],
      actor: req.userEmail || 'demo@socialflow.ai',
      fromStatus: existing.approvalStatus,
      toStatus: nextStatus,
      note: note?.trim() || undefined,
      createdAt: new Date().toISOString(),
    });

    res.json({ post: updated, historyEntry });
  } catch (err) {
    next(err);
  }
});

postsRouter.post('/:id/publish', async (req, res, next) => {
  try {
    const body = publishRequestSchema.parse(req.body);
    const results = [];

    for (const platform of body.platforms) {
      const key = body.idempotencyKey
        ? `${body.idempotencyKey}:${platform}`
        : undefined;
      const result = await publishQueue.enqueuePublish({
        postId: req.params.id,
        platform,
        mode: body.mode,
        scheduledAt: body.scheduledAt ?? null,
        idempotencyKey: key,
        simulateFailure: body.simulateFailure,
      });
      results.push(result);
    }

    res.status(202).json({
      jobs: results.map((r) => r.job),
      idempotentReplays: results.filter((r) => r.idempotentReplay).length,
    });
  } catch (err) {
    next(err);
  }
});
