import React, { useEffect, useState } from 'react';
import { X, ShieldAlert, ShieldCheck, Wand2, History, Server, RefreshCw } from 'lucide-react';
import { api } from '../services/api';
import { ApprovalHistoryEntry, Post, PublishJob } from '../types';

interface Props {
  postId: string;
  onClose: () => void;
  onUpdated: () => void;
  onNotify: (msg: string) => void;
}

export const PostDetailModal: React.FC<Props> = ({ postId, onClose, onUpdated, onNotify }) => {
  const [post, setPost] = useState<Post | null>(null);
  const [history, setHistory] = useState<ApprovalHistoryEntry[]>([]);
  const [jobs, setJobs] = useState<PublishJob[]>([]);
  const [caption, setCaption] = useState('');
  const [cta, setCta] = useState('');
  const [hashtags, setHashtags] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const data = await api.getPostDetail(postId);
      setPost(data.post);
      setHistory(data.approvalHistory);
      setJobs(data.jobs);
      setCaption(data.post.caption);
      setCta(data.post.cta);
      setHashtags(data.post.hashtags.join(' '));
    } catch (err: any) {
      onNotify(err.message || 'Failed to load post details');
    }
  };

  useEffect(() => {
    void load();
  }, [postId]);

  const handleSave = async (autoFixClaims = false) => {
    if (!post) return;
    setSaving(true);
    try {
      await api.updatePost(post.id, {
        caption,
        cta,
        hashtags: hashtags.split(/[\s,]+/).filter(Boolean),
        autoFixClaims,
      });
      await load();
      onUpdated();
      onNotify(autoFixClaims ? 'Unsupported claims auto-fixed.' : 'Post updated.');
    } catch (err: any) {
      onNotify(err.message || 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  const handleRetry = async (jobId: string) => {
    try {
      await api.retryJob(jobId);
      await load();
      onUpdated();
      onNotify('Retry queued for failed job.');
    } catch (err: any) {
      onNotify(err.message || 'Retry failed');
    }
  };

  if (!post) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto border border-slate-200">
        <div className="sticky top-0 bg-white px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-indigo-600 uppercase">{post.businessName}</span>
            <h3 className="text-lg font-bold text-slate-900">{post.topic}</h3>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-slate-100 text-slate-500">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Claim Validation */}
          {post.claimValidation.isValid ? (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
              <ShieldCheck className="w-4 h-4" />
              All business claims verified against provided business details.
            </div>
          ) : (
            <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-amber-600" />
                  Unsupported Business Claims Detected
                </span>
                <button
                  onClick={() => handleSave(true)}
                  disabled={saving}
                  className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white font-medium flex items-center gap-1"
                >
                  <Wand2 className="w-3 h-3" /> Auto-Fix
                </button>
              </div>
              <ul className="list-disc pl-5 space-y-1">
                {post.claimValidation.warnings.map((w, i) => (
                  <li key={i}>
                    <strong>&ldquo;{w.phrase}&rdquo;</strong> — {w.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Editor */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Caption</label>
              <textarea
                rows={3}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Hashtags</label>
                <input
                  value={hashtags}
                  onChange={(e) => setHashtags(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">CTA</label>
                <input
                  value={cta}
                  onChange={(e) => setCta(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
            </div>
            <button
              onClick={() => handleSave(false)}
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>

          {/* Publishing Jobs */}
          <div>
            <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-3">
              <Server className="w-4 h-4 text-indigo-600" />
              Publishing Jobs ({jobs.length})
            </h4>
            {jobs.length === 0 ? (
              <p className="text-xs text-slate-500">No publishing jobs created for this post yet.</p>
            ) : (
              <div className="space-y-2">
                {jobs.map((job) => (
                  <div
                    key={job.id}
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold capitalize text-slate-900">
                        {job.platform} · {job.status}
                      </span>
                      <span className="font-mono text-slate-500">
                        Attempts: {job.attempts}/{job.maxAttempts}
                      </span>
                    </div>
                    <div className="text-slate-600">Provider: {job.providerLabel}</div>
                    <div className="font-mono text-slate-500">Idempotency Key: {job.idempotencyKey}</div>
                    {job.externalPostId && (
                      <div className="font-mono text-emerald-700">External Post ID: {job.externalPostId}</div>
                    )}
                    {job.lastError && <div className="text-rose-600">Error: {job.lastError}</div>}
                    {job.status === 'Failed' && (
                      <button
                        onClick={() => handleRetry(job.id)}
                        className="mt-1 px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white font-medium inline-flex items-center gap-1"
                      >
                        <RefreshCw className="w-3 h-3" /> Retry Now
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Approval History */}
          <div>
            <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-3">
              <History className="w-4 h-4 text-indigo-600" />
              Approval Audit History ({history.length})
            </h4>
            <div className="space-y-2">
              {history.map((h) => (
                <div key={h.id} className="p-3 rounded-lg border border-slate-200 text-xs flex justify-between gap-2">
                  <div>
                    <span className="font-semibold text-slate-900">{h.action}</span>{' '}
                    <span className="text-slate-500">
                      ({h.fromStatus || 'NEW'} &rarr; {h.toStatus}) by {h.actor}
                    </span>
                    {h.note && <p className="text-slate-600 mt-0.5">{h.note}</p>}
                  </div>
                  <span className="text-slate-400 shrink-0">
                    {new Date(h.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
