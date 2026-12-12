import React, { useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Send,
  ShieldAlert,
  ShieldCheck,
  Edit3,
  Rocket,
} from 'lucide-react';
import { ApprovalStatus, Post } from '../types';

interface Props {
  posts: Post[];
  onApprove: (postId: string) => void;
  onReject: (postId: string) => void;
  onSelectPost: (postId: string) => void;
  onOpenPublish: (post: Post) => void;
}

const APPROVAL_BADGE: Record<ApprovalStatus, string> = {
  DRAFT: 'bg-slate-100 text-slate-700 border-slate-200',
  PENDING_REVIEW: 'bg-amber-50 text-amber-800 border-amber-200',
  APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
};

export const PostsView: React.FC<Props> = ({
  posts,
  onApprove,
  onReject,
  onSelectPost,
  onOpenPublish,
}) => {
  const [filter, setFilter] = useState<'ALL' | ApprovalStatus>('ALL');

  const filtered = filter === 'ALL' ? posts : posts.filter((p) => p.approvalStatus === filter);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Approval & Post Library</h2>
          <p className="text-sm text-slate-500">
            Review drafts, resolve claim warnings, approve or reject posts, and trigger publishing.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 bg-white p-1 rounded-xl border border-slate-200">
          {(['ALL', 'DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                filter === tab
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          No posts match this filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((post) => (
            <div
              key={post.id}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
                      {post.businessName}
                    </span>
                    <h3 className="font-bold text-slate-900">{post.topic}</h3>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-medium border shrink-0 ${
                      APPROVAL_BADGE[post.approvalStatus]
                    }`}
                  >
                    {post.approvalStatus.replace('_', ' ')}
                  </span>
                </div>

                <p className="text-sm text-slate-700 leading-relaxed">{post.caption}</p>

                <div className="flex flex-wrap gap-1.5">
                  {post.hashtags.map((h) => (
                    <span key={h} className="text-xs text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded">
                      {h}
                    </span>
                  ))}
                </div>

                <p className="text-xs text-slate-600 italic">CTA: {post.cta}</p>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {post.platforms.map((pl) => (
                    <span
                      key={pl}
                      className="text-xs capitalize px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium"
                    >
                      {pl}
                    </span>
                  ))}
                  {post.claimValidation.isValid ? (
                    <span className="text-xs text-emerald-700 flex items-center gap-1 ml-auto">
                      <ShieldCheck className="w-3.5 h-3.5" /> Claims verified
                    </span>
                  ) : (
                    <span className="text-xs text-amber-700 font-medium flex items-center gap-1 ml-auto">
                      <ShieldAlert className="w-3.5 h-3.5" /> {post.claimValidation.warnings.length} claim warning(s)
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
                <button
                  onClick={() => onSelectPost(post.id)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium flex items-center gap-1"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit / History
                </button>

                {post.approvalStatus !== 'APPROVED' && (
                  <button
                    onClick={() => onApprove(post.id)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Approve
                  </button>
                )}

                {post.approvalStatus !== 'REJECTED' && (
                  <button
                    onClick={() => onReject(post.id)}
                    className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-medium flex items-center gap-1"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Reject
                  </button>
                )}

                <button
                  onClick={() => onOpenPublish(post)}
                  disabled={post.approvalStatus !== 'APPROVED'}
                  title={
                    post.approvalStatus !== 'APPROVED'
                      ? 'Post must be explicitly APPROVED before publishing'
                      : 'Publish or schedule post'
                  }
                  className="ml-auto px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {post.approvalStatus === 'APPROVED' ? (
                    <Rocket className="w-3.5 h-3.5" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  Publish / Schedule
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
