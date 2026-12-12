import { describe, expect, it, beforeAll } from 'vitest';
import { sanitizeUnsupportedClaims, validateBusinessClaims } from '../src/services/claimValidator';
import { store } from '../src/db/store';
import { publishQueue } from '../src/services/publishQueue';
import { Post } from '../src/types';

describe('Claim Validation Service', () => {
  it('flags unsupported superlatives, percentages, and guarantees not in business details', () => {
    const result = validateBusinessClaims(
      'Try our #1 organic coffee with 100% guaranteed energy and 40% off today!',
      'Order now for free forever!',
      'Local coffee roaster in Austin serving freshly roasted beans from 7 AM to 6 PM.'
    );

    expect(result.isValid).toBe(false);
    expect(result.warnings.length).toBeGreaterThanOrEqual(4);
    const phrases = result.warnings.map((w) => w.phrase.toLowerCase());
    expect(phrases).toContain('#1');
    expect(phrases).toContain('100%');
    expect(phrases).toContain('40% off');
  });

  it('allows claims that are explicitly verified in business details', () => {
    const result = validateBusinessClaims(
      'Enjoy 20% off your first coffee box at Austin Roasters.',
      'Visit our downtown shop today.',
      'Austin Roasters offers 20% off your first coffee box for new local subscribers.'
    );

    expect(result.isValid).toBe(true);
    expect(result.warnings).toHaveLength(0);
  });

  it('sanitizes unsupported claims cleanly', () => {
    const sanitized = sanitizeUnsupportedClaims(
      'Our #1 clinically proven formula is 100% guaranteed!',
      'Get 50% off now.',
      'Small-batch botanical skincare made in Portland.'
    );

    expect(sanitized.validation.isValid).toBe(true);
    expect(sanitized.caption).not.toContain('#1');
    expect(sanitized.caption).not.toContain('clinically proven');
  });
});

describe('Approval Gating & Idempotent Publishing Workflow', () => {
  let testPost: Post;

  beforeAll(async () => {
    await store.init();
    await publishQueue.init();

    const now = new Date().toISOString();
    testPost = await store.createPost({
      id: store.newId('post_test'),
      businessName: 'Test Bakery',
      businessDetails: 'Neighborhood sourdough bakery open Tuesday to Sunday.',
      topic: 'Fresh Sourdough Loaves',
      targetAudience: 'Local foodies',
      tone: 'Friendly',
      platforms: ['instagram', 'facebook'],
      caption: 'Fresh sourdough loaves baked every morning from Tuesday to Sunday.',
      hashtags: ['#TestBakery', '#Sourdough'],
      cta: 'Stop by our counter before noon.',
      aiProvider: 'Test Provider',
      claimValidation: { isValid: true, warnings: [], checkedAt: now },
      approvalStatus: 'DRAFT',
      createdAt: now,
      updatedAt: now,
    });
  });

  it('blocks publishing until the post is explicitly APPROVED', async () => {
    await expect(
      publishQueue.enqueuePublish({
        postId: testPost.id,
        platform: 'instagram',
        mode: 'immediate',
      })
    ).rejects.toThrow(/APPROVED/i);
  });

  it('publishes approved posts and prevents duplicate publishing via idempotency key', async () => {
    await store.updatePost(testPost.id, { approvalStatus: 'APPROVED' });

    const first = await publishQueue.enqueuePublish({
      postId: testPost.id,
      platform: 'instagram',
      mode: 'immediate',
      idempotencyKey: 'test-idem-key-1',
    });

    expect(first.idempotentReplay).toBe(false);
    expect(first.job.platform).toBe('instagram');

    const second = await publishQueue.enqueuePublish({
      postId: testPost.id,
      platform: 'instagram',
      mode: 'immediate',
      idempotencyKey: 'test-idem-key-1',
    });

    expect(second.idempotentReplay).toBe(true);
    expect(second.job.id).toBe(first.job.id);
  });

  it('supports scheduled jobs with Scheduled initial status', async () => {
    const futureDate = new Date(Date.now() + 3600_000).toISOString();
    const res = await publishQueue.enqueuePublish({
      postId: testPost.id,
      platform: 'facebook',
      mode: 'scheduled',
      scheduledAt: futureDate,
      idempotencyKey: 'test-sched-key-1',
    });

    expect(res.job.status).toBe('Scheduled');
    expect(res.job.scheduledAt).toBe(futureDate);
  });
});
