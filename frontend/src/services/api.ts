import { demoStore } from '../data/demoStore';
import {
  ApprovalHistoryEntry,
  DashboardSummary,
  Platform,
  Post,
  PublishJob,
  Tone,
  UserSession,
} from '../types';

const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/$/, '');

type ModeListener = (isDemo: boolean) => void;

class ApiClient {
  private isDemoMode = false;
  private listeners = new Set<ModeListener>();
  private token: string | null = null;

  setToken(token: string | null) {
    this.token = token;
  }

  getIsDemoMode(): boolean {
    return this.isDemoMode;
  }

  subscribeMode(listener: ModeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private setDemoMode(val: boolean) {
    if (this.isDemoMode !== val) {
      this.isDemoMode = val;
      this.listeners.forEach((cb) => cb(val));
    }
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(init?.headers as Record<string, string>),
      };
      if (this.token) {
        headers.Authorization = `Bearer ${this.token}`;
      }

      const res = await fetch(`${API_BASE}${path}`, {
        ...init,
        headers,
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (res.status >= 500) {
        throw new Error(`Backend returned HTTP ${res.status}`);
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(data.error || `Request failed (${res.status})`) as Error & {
          isClientError?: boolean;
        };
        err.isClientError = true;
        throw err;
      }

      this.setDemoMode(false);
      return data as T;
    } catch (err: any) {
      clearTimeout(timeout);
      if (err?.isClientError) {
        throw err;
      }
      this.setDemoMode(true);
      throw err;
    }
  }

  async checkBackend(): Promise<boolean> {
    try {
      await this.request('/api/health');
      this.setDemoMode(false);
      return true;
    } catch {
      this.setDemoMode(true);
      return false;
    }
  }

  async login(email: string, password: string): Promise<UserSession> {
    try {
      const res = await this.request<UserSession>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      this.setToken(res.token);
      return res;
    } catch (err: any) {
      if (err?.isClientError) throw err;
      // Offline demo login fallback
      if (email.toLowerCase() === 'demo@socialflow.ai' && password === 'demo1234') {
        const session: UserSession = {
          token: 'demo-offline-token',
          user: {
            email: 'demo@socialflow.ai',
            name: 'Demo Marketing Manager',
            role: 'Approver & Publisher',
          },
        };
        this.setToken(session.token);
        return session;
      }
      throw new Error('Use demo@socialflow.ai / demo1234 to sign in.');
    }
  }

  async getDashboard(): Promise<{
    summary: DashboardSummary;
    recentPosts: Post[];
    recentJobs: PublishJob[];
  }> {
    if (this.isDemoMode) return demoStore.getDashboard();
    try {
      return await this.request('/api/dashboard');
    } catch {
      return demoStore.getDashboard();
    }
  }

  async listPosts(): Promise<Post[]> {
    if (this.isDemoMode) return demoStore.listPosts();
    try {
      const res = await this.request<{ posts: Post[] }>('/api/posts');
      return res.posts;
    } catch {
      return demoStore.listPosts();
    }
  }

  async getPostDetail(id: string): Promise<{
    post: Post;
    approvalHistory: ApprovalHistoryEntry[];
    jobs: PublishJob[];
  }> {
    if (this.isDemoMode) return demoStore.getPostDetail(id);
    try {
      return await this.request(`/api/posts/${id}`);
    } catch (err: any) {
      if (err?.isClientError) throw err;
      return demoStore.getPostDetail(id);
    }
  }

  async generatePost(input: {
    businessName: string;
    businessDetails: string;
    topic: string;
    targetAudience: string;
    tone: Tone;
    platforms: Platform[];
    submitForReview?: boolean;
  }): Promise<Post> {
    if (this.isDemoMode) return demoStore.generatePost(input);
    try {
      const res = await this.request<{ post: Post }>('/api/posts/generate', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return res.post;
    } catch (err: any) {
      if (err?.isClientError) throw err;
      return demoStore.generatePost(input);
    }
  }

  async regeneratePost(id: string): Promise<Post> {
    if (this.isDemoMode) return demoStore.regeneratePost(id);
    try {
      const res = await this.request<{ post: Post }>(`/api/posts/${id}/regenerate`, {
        method: 'POST',
      });
      return res.post;
    } catch (err: any) {
      if (err?.isClientError) throw err;
      return demoStore.regeneratePost(id);
    }
  }

  async updatePost(
    id: string,
    patch: {
      caption?: string;
      hashtags?: string[];
      cta?: string;
      platforms?: Platform[];
      autoFixClaims?: boolean;
    }
  ): Promise<Post> {
    if (this.isDemoMode) return demoStore.updatePost(id, patch);
    try {
      const res = await this.request<{ post: Post }>(`/api/posts/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      return res.post;
    } catch (err: any) {
      if (err?.isClientError) throw err;
      return demoStore.updatePost(id, patch);
    }
  }

  async approvalAction(id: string, action: 'SUBMIT' | 'APPROVE' | 'REJECT', note?: string): Promise<Post> {
    if (this.isDemoMode) return demoStore.approvalAction(id, action, note);
    try {
      const res = await this.request<{ post: Post }>(`/api/posts/${id}/approval`, {
        method: 'POST',
        body: JSON.stringify({ action, note }),
      });
      return res.post;
    } catch (err: any) {
      if (err?.isClientError) throw err;
      return demoStore.approvalAction(id, action, note);
    }
  }

  async publishPost(
    postId: string,
    payload: {
      platforms: Platform[];
      mode: 'immediate' | 'scheduled';
      scheduledAt?: string | null;
      idempotencyKey?: string;
      simulateFailure?: boolean;
    }
  ): Promise<{ jobs: PublishJob[]; idempotentReplays: number }> {
    if (this.isDemoMode) return demoStore.publishPost(postId, payload);
    try {
      return await this.request(`/api/posts/${postId}/publish`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch (err: any) {
      if (err?.isClientError) throw err;
      return demoStore.publishPost(postId, payload);
    }
  }

  async listJobs(): Promise<PublishJob[]> {
    if (this.isDemoMode) return demoStore.listJobs();
    try {
      const res = await this.request<{ jobs: PublishJob[] }>('/api/jobs');
      return res.jobs;
    } catch {
      return demoStore.listJobs();
    }
  }

  async retryJob(jobId: string): Promise<PublishJob> {
    if (this.isDemoMode) return demoStore.retryJob(jobId);
    try {
      const res = await this.request<{ job: PublishJob }>(`/api/jobs/${jobId}/retry`, {
        method: 'POST',
        body: JSON.stringify({ clearSimulatedFailure: true }),
      });
      return res.job;
    } catch (err: any) {
      if (err?.isClientError) throw err;
      return demoStore.retryJob(jobId);
    }
  }

  resetDemoData() {
    demoStore.reset();
  }
}

export const api = new ApiClient();
