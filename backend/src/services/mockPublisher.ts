import crypto from 'crypto';
import { Platform, Post } from '../types';

export interface MockPublishResult {
  providerLabel: string;
  externalPostId: string;
  publishedAt: string;
}

export function getProviderLabel(platform: Platform): string {
  return platform === 'facebook'
    ? 'Mock Facebook Graph API Provider'
    : 'Mock Instagram Graph API Provider';
}

export async function publishToMockSocialProvider(params: {
  post: Post;
  platform: Platform;
  attempt: number;
  simulateFailure: boolean;
}): Promise<MockPublishResult> {
  // Brief simulated network latency
  await new Promise((resolve) => setTimeout(resolve, 350));

  if (params.simulateFailure) {
    throw new Error(
      `[MOCK PROVIDER ERROR] Simulated ${params.platform.toUpperCase()} API rate-limit (HTTP 429) on attempt ${params.attempt}`
    );
  }

  const prefix = params.platform === 'facebook' ? 'mock_fb' : 'mock_ig';
  const externalPostId = `${prefix}_${crypto.randomBytes(5).toString('hex')}`;

  return {
    providerLabel: getProviderLabel(params.platform),
    externalPostId,
    publishedAt: new Date().toISOString(),
  };
}
