import React, { useCallback, useEffect, useState } from 'react';
import {
  Sparkles,
  LayoutDashboard,
  FileCheck2,
  LogOut,
  Wifi,
  WifiOff,
  RotateCcw,
} from 'lucide-react';
import { api } from './services/api';
import { DashboardSummary, Post, PublishJob, UserSession } from './types';
import { LoginView } from './components/LoginView';
import { DashboardView } from './components/DashboardView';
import { GeneratorView } from './components/GeneratorView';
import { PostsView } from './components/PostsView';
import { PostDetailModal } from './components/PostDetailModal';
import { PublishModal } from './components/PublishModal';

type Tab = 'dashboard' | 'generate' | 'posts';

export default function App() {
  const [session, setSession] = useState<UserSession | null>(() => {
    try {
      const saved = localStorage.getItem('socialflow_session');
      if (saved) {
        const parsed = JSON.parse(saved) as UserSession;
        api.setToken(parsed.token);
        return parsed;
      }
    } catch {
      // ignore
    }
    return null;
  });

  const [tab, setTab] = useState<Tab>('dashboard');
  const [isDemoMode, setIsDemoMode] = useState(api.getIsDemoMode());
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [jobs, setJobs] = useState<PublishJob[]>([]);
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [publishPost, setPublishPost] = useState<Post | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 4000);
  }, []);

  const refreshAll = useCallback(async () => {
    const [dash, allPosts, allJobs] = await Promise.all([
      api.getDashboard(),
      api.listPosts(),
      api.listJobs(),
    ]);
    setSummary(dash.summary);
    setPosts(allPosts);
    setJobs(allJobs);
  }, []);

  useEffect(() => {
    const unsub = api.subscribeMode(setIsDemoMode);
    return unsub;
  }, []);

  useEffect(() => {
    if (!session) return;
    void api.checkBackend().then(() => refreshAll());
  }, [session, refreshAll]);

  // Poll automatically while any job is Queued or Processing
  useEffect(() => {
    if (!session) return;
    const hasActiveJob = jobs.some((j) => j.status === 'Queued' || j.status === 'Processing');
    if (!hasActiveJob) return;
    const interval = setInterval(() => {
      void refreshAll();
    }, 1200);
    return () => clearInterval(interval);
  }, [session, jobs, refreshAll]);

  const handleLogin = (newSession: UserSession) => {
    localStorage.setItem('socialflow_session', JSON.stringify(newSession));
    setSession(newSession);
  };

  const handleLogout = () => {
    localStorage.removeItem('socialflow_session');
    api.setToken(null);
    setSession(null);
  };

  const handleApprove = async (postId: string) => {
    try {
      await api.approvalAction(postId, 'APPROVE', 'Approved by reviewer');
      await refreshAll();
      notify('Post approved! You can now publish or schedule it.');
    } catch (err: any) {
      notify(err.message || 'Approve failed');
    }
  };

  const handleReject = async (postId: string) => {
    const note = window.prompt('Optional rejection reason:', 'Needs updated wording before approval') ?? '';
    try {
      await api.approvalAction(postId, 'REJECT', note);
      await refreshAll();
      notify('Post rejected and logged in approval history.');
    } catch (err: any) {
      notify(err.message || 'Reject failed');
    }
  };

  const handleRetryJob = async (jobId: string) => {
    try {
      await api.retryJob(jobId);
      await refreshAll();
      notify('Failed job re-queued for publishing.');
    } catch (err: any) {
      notify(err.message || 'Retry failed');
    }
  };

  const handleReconnect = async () => {
    const ok = await api.checkBackend();
    await refreshAll();
    notify(ok ? 'Connected to live backend!' : 'Backend still unreachable — staying in Demo Mode.');
  };

  const handleResetDemo = async () => {
    api.resetDemoData();
    await refreshAll();
    notify('Demo dataset restored.');
  };

  if (!session) {
    return <LoginView onLogin={handleLogin} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <span className="font-bold text-slate-900 hidden sm:inline">SocialFlow AI</span>
          </div>

          <nav className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
            <button
              onClick={() => setTab('dashboard')}
              className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium flex items-center gap-1.5 transition ${
                tab === 'dashboard' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutDashboard className="w-4 h-4" />
              Dashboard
            </button>
            <button
              onClick={() => setTab('generate')}
              className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium flex items-center gap-1.5 transition ${
                tab === 'generate' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              AI Studio
            </button>
            <button
              onClick={() => setTab('posts')}
              className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium flex items-center gap-1.5 transition ${
                tab === 'posts' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileCheck2 className="w-4 h-4" />
              Posts &amp; Approvals
            </button>
          </nav>

          <div className="flex items-center gap-2">
            {isDemoMode ? (
              <button
                onClick={handleReconnect}
                title="Click to retry live backend connection"
                className="px-2.5 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium flex items-center gap-1.5"
              >
                <WifiOff className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Demo Mode</span>
              </button>
            ) : (
              <span className="px-2.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium flex items-center gap-1.5">
                <Wifi className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Live API</span>
              </span>
            )}

            {isDemoMode && (
              <button
                onClick={handleResetDemo}
                title="Reset demo data"
                className="p-2 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}

            <button
              onClick={handleLogout}
              title={`Sign out (${session.user.email})`}
              className="p-2 rounded-lg hover:bg-slate-100 text-slate-500"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {isDemoMode && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-center text-xs text-amber-900">
          Backend API is unreachable — running in <strong>Interactive Demo Mode</strong> with local demo data.
          Every feature (AI generation, claim validation, approvals, scheduling, retries) works locally.
        </div>
      )}

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex-1">
        {tab === 'dashboard' && (
          <DashboardView
            summary={summary}
            posts={posts}
            jobs={jobs}
            onRefresh={refreshAll}
            onRetryJob={handleRetryJob}
            onSelectPost={setSelectedPostId}
            onGoGenerate={() => setTab('generate')}
          />
        )}

        {tab === 'generate' && (
          <GeneratorView
            onPostCreated={() => {
              void refreshAll();
            }}
            onNotify={notify}
          />
        )}

        {tab === 'posts' && (
          <PostsView
            posts={posts}
            onApprove={handleApprove}
            onReject={handleReject}
            onSelectPost={setSelectedPostId}
            onOpenPublish={setPublishPost}
          />
        )}
      </main>

      {selectedPostId && (
        <PostDetailModal
          postId={selectedPostId}
          onClose={() => setSelectedPostId(null)}
          onUpdated={() => void refreshAll()}
          onNotify={notify}
        />
      )}

      {publishPost && (
        <PublishModal
          post={publishPost}
          onClose={() => setPublishPost(null)}
          onPublished={(msg) => {
            notify(msg);
            void refreshAll();
          }}
        />
      )}

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white text-xs sm:text-sm px-4 py-3 rounded-xl shadow-lg max-w-md">
          {toast}
        </div>
      )}
    </div>
  );
}
