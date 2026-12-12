import React from 'react';
import {
  FileText,
  CalendarClock,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ExternalLink,
  Clock,
  Loader2,
} from 'lucide-react';
import { DashboardSummary, JobStatus, Post, PublishJob } from '../types';

interface Props {
  summary: DashboardSummary | null;
  posts: Post[];
  jobs: PublishJob[];
  onRefresh: () => void;
  onRetryJob: (jobId: string) => void;
  onSelectPost: (postId: string) => void;
  onGoGenerate: () => void;
}

const JOB_BADGE: Record<JobStatus, string> = {
  Queued: 'bg-slate-100 text-slate-700 border-slate-200',
  Scheduled: 'bg-amber-50 text-amber-800 border-amber-200',
  Processing: 'bg-blue-50 text-blue-700 border-blue-200',
  Published: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Failed: 'bg-rose-50 text-rose-700 border-rose-200',
};

export const DashboardView: React.FC<Props> = ({
  summary,
  posts,
  jobs,
  onRefresh,
  onRetryJob,
  onSelectPost,
  onGoGenerate,
}) => {
  const postTitleMap = new Map(posts.map((p) => [p.id, `${p.businessName} — ${p.topic}`]));

  const stats = [
    {
      label: 'Total Posts',
      value: summary?.totalPosts ?? 0,
      sub: `${summary?.pendingReviewPosts ?? 0} pending review`,
      icon: FileText,
      color: 'text-indigo-600 bg-indigo-50',
    },
    {
      label: 'Scheduled Posts',
      value: summary?.scheduledPosts ?? 0,
      sub: `${summary?.queuedOrProcessingJobs ?? 0} queued / processing`,
      icon: CalendarClock,
      color: 'text-amber-600 bg-amber-50',
    },
    {
      label: 'Published Posts',
      value: summary?.publishedPosts ?? 0,
      sub: 'Mock Facebook & Instagram',
      icon: CheckCircle2,
      color: 'text-emerald-600 bg-emerald-50',
    },
    {
      label: 'Failed Jobs',
      value: summary?.failedJobs ?? 0,
      sub: 'Auto-retried up to 3x',
      icon: AlertTriangle,
      color: 'text-rose-600 bg-rose-50',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Publishing Dashboard</h2>
          <p className="text-sm text-slate-500">
            Track AI-generated posts, approval queues, scheduled jobs, and automatic retries.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onRefresh}
            className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
          <button
            onClick={onGoGenerate}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium"
          >
            + New AI Post
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-medium text-slate-500">{s.label}</span>
                <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${s.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <div className="text-3xl font-bold text-slate-900">{s.value}</div>
              <p className="text-xs text-slate-500 mt-1">{s.sub}</p>
            </div>
          );
        })}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-semibold text-slate-900">Publishing Jobs & Queue History</h3>
            <p className="text-xs text-slate-500">
              Storage: <span className="font-mono">{summary?.storageMode || 'loading'}</span> · Queue:{' '}
              <span className="font-mono">{summary?.queueMode || 'loading'}</span>
            </p>
          </div>
          <span className="text-xs px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 font-medium">
            {jobs.length} total jobs
          </span>
        </div>

        {jobs.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No publishing jobs yet. Approve a post and schedule or publish it to see jobs here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3">Post</th>
                  <th className="px-4 py-3">Platform / Provider</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Attempts</th>
                  <th className="px-4 py-3">Schedule / Published</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {jobs.map((job) => (
                  <tr key={job.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <button
                        onClick={() => onSelectPost(job.postId)}
                        className="font-medium text-slate-900 hover:text-indigo-600 text-left flex items-center gap-1.5"
                      >
                        {postTitleMap.get(job.postId) || job.postId}
                        <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                      </button>
                      <div className="text-xs text-slate-400 font-mono mt-0.5 truncate max-w-xs">
                        Key: {job.idempotencyKey}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="capitalize font-medium text-slate-800">{job.platform}</span>
                      <div className="text-xs text-slate-400">{job.providerLabel}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
                          JOB_BADGE[job.status]
                        }`}
                      >
                        {job.status === 'Processing' && <Loader2 className="w-3 h-3 animate-spin" />}
                        {job.status === 'Scheduled' && <Clock className="w-3 h-3" />}
                        {job.status}
                      </span>
                      {job.lastError && (
                        <p className="text-xs text-rose-600 mt-1 max-w-xs truncate" title={job.lastError}>
                          {job.lastError}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-mono text-slate-600">
                      {job.attempts} / {job.maxAttempts}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      {job.publishedAt ? (
                        <span>Published {new Date(job.publishedAt).toLocaleString()}</span>
                      ) : job.scheduledAt ? (
                        <span>Scheduled {new Date(job.scheduledAt).toLocaleString()}</span>
                      ) : (
                        <span>Immediate</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right space-x-2">
                      {job.status === 'Failed' && (
                        <button
                          onClick={() => onRetryJob(job.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium"
                        >
                          Retry Job
                        </button>
                      )}
                      <button
                        onClick={() => onSelectPost(job.postId)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-medium"
                      >
                        Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
