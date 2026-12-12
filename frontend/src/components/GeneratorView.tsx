import React, { useState } from 'react';
import {
  Sparkles,
  ShieldAlert,
  ShieldCheck,
  Wand2,
  RefreshCw,
  CheckCircle2,
  Send,
  Save,
} from 'lucide-react';
import { api } from '../services/api';
import { Platform, Post, Tone } from '../types';

interface Props {
  onPostCreated: (post: Post) => void;
  onNotify: (msg: string) => void;
}

const TONES: Tone[] = ['Professional', 'Friendly', 'Witty', 'Bold', 'Inspirational'];

export const GeneratorView: React.FC<Props> = ({ onPostCreated, onNotify }) => {
  const [businessName, setBusinessName] = useState('Aurora Bakery & Cafe');
  const [businessDetails, setBusinessDetails] = useState(
    'Artisan sourdough bakery in Seattle baking fresh organic loaves, croissants, and seasonal pastries every morning from 7 AM to 4 PM.'
  );
  const [topic, setTopic] = useState('Weekend Cinnamon Brioche Drop');
  const [targetAudience, setTargetAudience] = useState('Local brunch lovers & families');
  const [tone, setTone] = useState<Tone>('Friendly');
  const [platforms, setPlatforms] = useState<Platform[]>(['instagram', 'facebook']);

  const [generating, setGenerating] = useState(false);
  const [activePost, setActivePost] = useState<Post | null>(null);
  const [editCaption, setEditCaption] = useState('');
  const [editHashtags, setEditHashtags] = useState('');
  const [editCta, setEditCta] = useState('');
  const [saving, setSaving] = useState(false);

  const togglePlatform = (p: Platform) => {
    setPlatforms((prev) =>
      prev.includes(p) ? (prev.length > 1 ? prev.filter((x) => x !== p) : prev) : [...prev, p]
    );
  };

  const syncEditor = (post: Post) => {
    setActivePost(post);
    setEditCaption(post.caption);
    setEditHashtags(post.hashtags.join(' '));
    setEditCta(post.cta);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    try {
      const post = await api.generatePost({
        businessName,
        businessDetails,
        topic,
        targetAudience,
        tone,
        platforms,
      });
      syncEditor(post);
      onPostCreated(post);
      onNotify('AI content generated and saved as Draft.');
    } catch (err: any) {
      onNotify(err.message || 'Generation failed');
    } finally {
      setGenerating(false);
    }
  };

  const handleRegenerate = async () => {
    if (!activePost) return;
    setGenerating(true);
    try {
      const post = await api.regeneratePost(activePost.id);
      syncEditor(post);
      onPostCreated(post);
      onNotify('Content regenerated and claim validation refreshed.');
    } catch (err: any) {
      onNotify(err.message || 'Regeneration failed');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveEdits = async (autoFixClaims = false) => {
    if (!activePost) return;
    setSaving(true);
    try {
      const hashtags = editHashtags
        .split(/[\s,]+/)
        .map((h) => h.trim())
        .filter(Boolean);
      const updated = await api.updatePost(activePost.id, {
        caption: editCaption,
        hashtags,
        cta: editCta,
        autoFixClaims,
      });
      syncEditor(updated);
      onPostCreated(updated);
      onNotify(autoFixClaims ? 'Unsupported claims auto-fixed!' : 'Draft edits saved & validated.');
    } catch (err: any) {
      onNotify(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickApproval = async (action: 'SUBMIT' | 'APPROVE') => {
    if (!activePost) return;
    setSaving(true);
    try {
      const updated = await api.approvalAction(
        activePost.id,
        action,
        action === 'APPROVE' ? 'Approved directly from AI Content Studio' : 'Submitted for review'
      );
      syncEditor(updated);
      onPostCreated(updated);
      onNotify(action === 'APPROVE' ? 'Post approved! Ready to publish or schedule.' : 'Post submitted for review.');
    } catch (err: any) {
      onNotify(err.message || 'Approval action failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form
        onSubmit={handleGenerate}
        className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4"
      >
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-indigo-600" />
            AI Content Studio
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Provide verified business details so the validator can flag unsupported claims.
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Business Name</label>
          <input
            required
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Verified Business Details (Source of Truth)
          </label>
          <textarea
            required
            rows={3}
            value={businessDetails}
            onChange={(e) => setBusinessDetails(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Content Topic</label>
          <input
            required
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Target Audience</label>
            <input
              required
              value={targetAudience}
              onChange={(e) => setTargetAudience(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Preferred Tone</label>
            <select
              value={tone}
              onChange={(e) => setTone(e.target.value as Tone)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            >
              {TONES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Target Platforms</label>
          <div className="flex gap-2">
            {(['instagram', 'facebook'] as Platform[]).map((p) => {
              const active = platforms.includes(p);
              return (
                <button
                  type="button"
                  key={p}
                  onClick={() => togglePlatform(p)}
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium capitalize border transition ${
                    active
                      ? 'bg-indigo-50 border-indigo-500 text-indigo-700'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {p}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="submit"
          disabled={generating}
          className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-sm flex items-center justify-center gap-2 disabled:opacity-60"
        >
          <Sparkles className="w-4 h-4" />
          {generating ? 'Generating Content...' : 'Generate Caption, Hashtags & CTA'}
        </button>
      </form>

      <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        {!activePost ? (
          <div className="h-full min-h-[360px] flex flex-col items-center justify-center text-center text-slate-400">
            <Sparkles className="w-10 h-10 mb-3 text-indigo-300" />
            <p className="font-medium text-slate-600">Generated content will appear here</p>
            <p className="text-xs max-w-sm mt-1">
              Edit captions, test the unsupported-claim validator (try typing &ldquo;#1&rdquo; or &ldquo;50% off&rdquo;), regenerate, or approve right away.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-slate-900">{activePost.topic}</h3>
                <p className="text-xs text-slate-500">
                  Provider: {activePost.aiProvider} · Status:{' '}
                  <span className="font-semibold text-indigo-700">{activePost.approvalStatus}</span>
                </p>
              </div>
              <button
                onClick={handleRegenerate}
                disabled={generating}
                className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${generating ? 'animate-spin' : ''}`} />
                Regenerate
              </button>
            </div>

            {activePost.claimValidation.isValid ? (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Claim Validation Passed — No unsupported business claims detected.</span>
              </div>
            ) : (
              <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-amber-600" />
                    {activePost.claimValidation.warnings.length} Unsupported Claim Warning(s)
                  </span>
                  <button
                    onClick={() => handleSaveEdits(true)}
                    disabled={saving}
                    className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white font-medium flex items-center gap-1"
                  >
                    <Wand2 className="w-3 h-3" />
                    Auto-Fix Claims
                  </button>
                </div>
                <ul className="list-disc pl-5 space-y-1">
                  {activePost.claimValidation.warnings.map((w, idx) => (
                    <li key={idx}>
                      <strong className="font-mono">&ldquo;{w.phrase}&rdquo;</strong>: {w.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Caption</label>
              <textarea
                rows={4}
                value={editCaption}
                onChange={(e) => setEditCaption(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Hashtags</label>
              <input
                value={editHashtags}
                onChange={(e) => setEditHashtags(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Call to Action (CTA)</label>
              <input
                value={editCta}
                onChange={(e) => setEditCta(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <button
                onClick={() => handleSaveEdits(false)}
                disabled={saving}
                className="px-3.5 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-medium flex items-center gap-1.5"
              >
                <Save className="w-4 h-4" />
                Save & Re-Validate
              </button>
              <button
                onClick={() => handleQuickApproval('SUBMIT')}
                disabled={saving}
                className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-sm font-medium flex items-center gap-1.5"
              >
                <Send className="w-4 h-4" />
                Submit for Review
              </button>
              <button
                onClick={() => handleQuickApproval('APPROVE')}
                disabled={saving}
                className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                Approve Now
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
