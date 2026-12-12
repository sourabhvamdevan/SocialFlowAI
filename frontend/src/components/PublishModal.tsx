import React, { useState } from 'react';
import { X, Rocket, CalendarClock, ShieldCheck, AlertTriangle } from 'lucide-react';
import { api } from '../services/api';
import { Platform, Post } from '../types';

interface Props {
  post: Post;
  onClose: () => void;
  onPublished: (msg: string) => void;
}

export const PublishModal: React.FC<Props> = ({ post, onClose, onPublished }) => {
  const [platforms, setPlatforms] = useState<Platform[]>(post.platforms);
  const [mode, setMode] = useState<'immediate' | 'scheduled'>('immediate');
  const [scheduledAt, setScheduledAt] = useState(() => {
    const dt = new Date(Date.now() + 3600_000);
    return dt.toISOString().slice(0, 16);
  });
  const [idempotencyKey, setIdempotencyKey] = useState(`campaign-${post.id.slice(-6)}-v1`);
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const togglePlatform = (p: Platform) => {
    setPlatforms((prev) =>
      prev.includes(p) ? (prev.length > 1 ? prev.filter((x) => x !== p) : prev) : [...prev, p]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.publishPost(post.id, {
        platforms,
        mode,
        scheduledAt: mode === 'scheduled' ? new Date(scheduledAt).toISOString() : null,
        idempotencyKey: idempotencyKey.trim() || undefined,
        simulateFailure,
      });

      if (res.idempotentReplays > 0) {
        onPublished(
          `Idempotency guard prevented duplicate publishing (${res.idempotentReplays} existing job returned).`
        );
      } else {
        onPublished(
          mode === 'scheduled'
            ? `Scheduled ${res.jobs.length} mock publishing job(s).`
            : `Queued ${res.jobs.length} mock publishing job(s).`
        );
      }
      onClose();
    } catch (err: any) {
      setError(err.message || 'Publishing failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-bold text-slate-900">Publish or Schedule Post</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-100 text-xs text-indigo-900 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-indigo-600" />
            <span>
              <strong>Mock Publishing Provider Active:</strong> Posts are dispatched to clearly labelled
              Mock Facebook &amp; Instagram Graph API providers with automatic retries and idempotency protection.
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Target Platforms</label>
            <div className="flex gap-2">
              {(['instagram', 'facebook'] as Platform[]).map((p) => (
                <button
                  type="button"
                  key={p}
                  onClick={() => togglePlatform(p)}
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium capitalize border ${
                    platforms.includes(p)
                      ? 'bg-indigo-50 border-indigo-500 text-indigo-700'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Publishing Mode</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMode('immediate')}
                className={`p-3 rounded-xl border text-left text-xs ${
                  mode === 'immediate'
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-900'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                <div className="font-semibold flex items-center gap-1.5">
                  <Rocket className="w-4 h-4" /> Immediate
                </div>
                <p className="mt-0.5 text-slate-500">Queue and process now</p>
              </button>
              <button
                type="button"
                onClick={() => setMode('scheduled')}
                className={`p-3 rounded-xl border text-left text-xs ${
                  mode === 'scheduled'
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-900'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                <div className="font-semibold flex items-center gap-1.5">
                  <CalendarClock className="w-4 h-4" /> Scheduled
                </div>
                <p className="mt-0.5 text-slate-500">Pick future date &amp; time</p>
              </button>
            </div>
          </div>

          {mode === 'scheduled' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Scheduled Date &amp; Time</label>
              <input
                type="datetime-local"
                required
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Idempotency Key (Prevents Duplicate Publishing)
            </label>
            <input
              value={idempotencyKey}
              onChange={(e) => setIdempotencyKey(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
            />
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 cursor-pointer">
            <input
              type="checkbox"
              checked={simulateFailure}
              onChange={(e) => setSimulateFailure(e.target.checked)}
              className="mt-0.5 rounded"
            />
            <span className="text-xs text-amber-900">
              <strong className="flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                Simulate Provider Failure (Test Auto-Retries)
              </strong>
              Triggers a mock HTTP 429 error so you can watch automatic 3x retries and test manual retry.
            </span>
          </label>

          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium disabled:opacity-60"
            >
              {submitting ? 'Submitting...' : mode === 'scheduled' ? 'Schedule Post' : 'Publish Now'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
