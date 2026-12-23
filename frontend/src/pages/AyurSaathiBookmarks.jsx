import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, Plus, X, RefreshCw, AlertTriangle } from 'lucide-react';
import { ayursaathiApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import BotpressWebchat from '../components/botpress/BotpressWebchat';
import Badge from '../components/ui/Badge';
import EmptyState from '../components/ui/EmptyState';
import PageHeader from '../components/ui/PageHeader';
import { CardSkeleton } from '../components/ui/Skeleton';
import { extractArray, formatDate } from '../utils/format';

export default function AyurSaathiBookmarks() {
  const { isAuthenticated, doshaLabel } = useAuth();
  const toast = useToast();

  const [bookmarks, setBookmarks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [activeTag, setActiveTag] = useState('');

  const [contextData, setContextData] = useState(null);
  const [contextLoading, setContextLoading] = useState(false);

  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    question: '',
    answer: '',
    source_citations: '',
    topic: '',
  });

  const loadBookmarks = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    setError(null);
    try {
      const res = await ayursaathiApi.listBookmarks();
      setBookmarks(extractArray(res.data));
    } catch (err) {
      setError(err.message || 'Unable to load bookmarks.');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  const loadContext = useCallback(async () => {
    if (!isAuthenticated) return;
    setContextLoading(true);
    try {
      const res = await ayursaathiApi.context();
      setContextData(res.data);
    } catch {
      setContextData(null);
    } finally {
      setContextLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated) {
      loadBookmarks();
      loadContext();
    } else {
      setBookmarks([]);
      setContextData(null);
    }
  }, [isAuthenticated, loadBookmarks, loadContext]);

  const handleSaveBookmark = async (e) => {
    e.preventDefault();
    if (!form.question.trim() || !form.answer.trim()) return;
    setSaving(true);
    try {
      await ayursaathiApi.saveBookmark({
        question: form.question.trim(),
        answer: form.answer.trim(),
        source_citations: form.source_citations
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        topic: form.topic.trim() || undefined,
      });
      toast.success('Bookmark saved to your account.');
      setForm({ question: '', answer: '', source_citations: '', topic: '' });
      setShowAdd(false);
      loadBookmarks();
    } catch (err) {
      toast.error(err.message || 'Unable to save bookmark.');
    } finally {
      setSaving(false);
    }
  };

  const allTags = Array.from(
    new Set(
      bookmarks.flatMap((bm) => {
        if (bm.topic) return [bm.topic];
        return Array.isArray(bm.tags) ? bm.tags : [];
      })
    )
  );

  const visibleBookmarks = activeTag
    ? bookmarks.filter((bm) => bm.topic === activeTag || (bm.tags || []).includes(activeTag))
    : bookmarks;

  const activeDosha =
    contextData?.dosha || contextData?.dosha_profile?.primary || doshaLabel || 'Unassessed';
  const allergies = contextData?.allergies || contextData?.health_profile?.allergies || [];
  const recentScansCount =
    contextData?.recent_scans_count ??
    (Array.isArray(contextData?.recent_scans) ? contextData.recent_scans.length : null);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left: Saved Bookmarks (Span 7) */}
      <section className="lg:col-span-7 flex flex-col gap-6">
        <PageHeader
          eyebrow="05 / AyurSaathi"
          title="Saved AyurSaathi Bookmarks"
          description="Classical text answers and personalized guidance saved from your sessions."
          actions={
            isAuthenticated && (
              <>
                <Badge tone="neutral" mono>
                  {bookmarks.length} Saved
                </Badge>
                <button
                  type="button"
                  onClick={() => setShowAdd(true)}
                  className="btn-secondary py-1.5 px-3.5 text-label-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Save Q&amp;A</span>
                </button>
              </>
            )
          }
        />

        {/* Tag Filters */}
        {allTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTag('')}
              className={`px-3 py-1 rounded-full font-mono text-mono-sm border transition-colors ${
                !activeTag
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-surface-subtle text-on-surface-muted border-outline hover:text-on-surface'
              }`}
            >
              All
            </button>
            {allTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setActiveTag(tag === activeTag ? '' : tag)}
                className={`px-3 py-1 rounded-full font-mono text-mono-sm border transition-colors ${
                  activeTag === tag
                    ? 'bg-primary text-on-primary border-primary'
                    : 'bg-surface-subtle text-on-surface-muted border-outline hover:text-on-surface'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>
        )}

        {!isAuthenticated ? (
          <EmptyState
            icon={Bookmark}
            title="Sign in to access your bookmarks"
            description="Save important Botpress / AyurSaathi answers with classical text citations across all your devices."
            action={
              <Link to="/login" className="btn-primary">
                Sign In / Register
              </Link>
            }
          />
        ) : loading ? (
          <>
            <CardSkeleton lines={3} />
            <CardSkeleton lines={3} />
          </>
        ) : error ? (
          <EmptyState
            icon={AlertTriangle}
            tone="risk"
            title="Unable to load bookmarks"
            description={error}
            action={
              <button type="button" onClick={loadBookmarks} className="btn-secondary">
                Retry
              </button>
            }
          />
        ) : visibleBookmarks.length === 0 ? (
          <EmptyState
            icon={Bookmark}
            title="No bookmarks saved yet"
            description="Save an AyurSaathi answer with its cited classical texts using the Save Q&A button above."
            action={
              <button type="button" onClick={() => setShowAdd(true)} className="btn-primary">
                <Plus className="w-4 h-4" />
                <span>Save First Bookmark</span>
              </button>
            }
          />
        ) : (
          visibleBookmarks.map((bm) => {
            const citations = bm.source_citations || bm.cited_texts || [];
            const topicBadges = bm.topic ? [bm.topic] : bm.tags || [];
            return (
              <article key={bm.id || bm._id} className="card-flat p-5 sm:p-6 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                    {formatDate(bm.created_at)}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {topicBadges.map((tag) => (
                      <Badge
                        key={tag}
                        tone={tag.toLowerCase().includes('schedule') || tag.toLowerCase().includes('risk') ? 'risk' : 'neutral'}
                        mono
                      >
                        {tag}
                      </Badge>
                    ))}
                  </div>
                </div>

                <h2 className="font-title text-title-md text-on-surface">Q: {bm.question}</h2>
                <p className="font-body text-body-md text-on-surface-muted whitespace-pre-line">
                  {bm.answer || bm.bot_answer}
                </p>

                {Array.isArray(citations) && citations.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-outline">
                    <span className="font-label text-label-sm text-on-surface-muted">
                      Cited Texts:
                    </span>
                    {citations.map((text) => (
                      <span
                        key={text}
                        className="px-2.5 py-0.5 rounded bg-surface-subtle border border-outline font-label text-label-sm text-primary"
                      >
                        {text}
                      </span>
                    ))}
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>

      {/* Right: Modular Glassmorphic AyurSaathi Chat Panel (Span 5) */}
      <aside
        aria-label="AyurSaathi Assistant Panel"
        className="lg:col-span-5 glass-chrome border border-outline rounded-2xl overflow-hidden flex flex-col lg:sticky lg:top-24 shadow-[0_6px_26px_-16px_rgba(16,42,33,0.16)]"
      >
        <header className="px-5 py-4 border-b border-outline flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span
                className={`w-2 h-2 rounded-full ${isAuthenticated ? 'bg-safe' : 'bg-on-surface-muted'}`}
              />
              <div className="flex flex-col">
                <h2 className="font-title text-title-md text-on-surface">AyurSaathi Assistant</h2>
                <span className="font-label text-label-sm text-on-surface-muted">
                  Botpress Webchat &amp; Context Bridge
                </span>
              </div>
            </div>

            {isAuthenticated && (
              <div className="flex items-center gap-1.5">
                <Badge tone={contextData ? 'safe' : 'neutral'} mono>
                  {contextData ? 'Synced' : 'Idle'}
                </Badge>
                <button
                  type="button"
                  onClick={loadContext}
                  aria-label="Refresh context"
                  className="p-1.5 rounded text-on-surface-muted hover:text-on-surface hover:bg-surface-subtle"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${contextLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            )}
          </div>

          <div className="px-3 py-2 rounded bg-surface-subtle border border-outline font-mono text-mono-sm text-on-surface-muted">
            {isAuthenticated ? (
              <>
                Active Context: {activeDosha}
                {allergies.length > 0 ? ` • Allergies: ${allergies.join(', ')}` : ''}
                {recentScansCount !== null ? ` • ${recentScansCount} Recent Scans` : ''}
              </>
            ) : (
              'Sign in to inject your Dosha, allergies, and scan summary into Botpress.'
            )}
          </div>
        </header>

        <div className="p-5 bg-surface/50">
          <BotpressWebchat userContext={contextData} />
        </div>
      </aside>

      {/* Save Q&A Modal */}
      {showAdd && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Save AyurSaathi Bookmark"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          onClick={() => setShowAdd(false)}
        >
          <div
            className="w-full max-w-lg max-h-[90dvh] overflow-y-auto card-flat p-5 sm:p-6 flex flex-col gap-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-outline pb-3">
              <h2 className="font-headline text-headline-md text-on-surface">
                Save AyurSaathi Answer
              </h2>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                aria-label="Close modal"
                className="p-1.5 rounded border border-outline text-on-surface-muted hover:text-on-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form className="flex flex-col gap-4" onSubmit={handleSaveBookmark}>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">Question</span>
                <input
                  required
                  value={form.question}
                  onChange={(e) => setForm({ ...form, question: e.target.value })}
                  placeholder="Enter your question"
                  className="input-clinical px-3 py-2 text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">Answer</span>
                <textarea
                  required
                  rows={4}
                  value={form.answer}
                  onChange={(e) => setForm({ ...form, answer: e.target.value })}
                  placeholder="Paste the Botpress / AyurSaathi response"
                  className="input-clinical px-3 py-2 text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">
                  Cited Texts (comma-separated)
                </span>
                <input
                  value={form.source_citations}
                  onChange={(e) => setForm({ ...form, source_citations: e.target.value })}
                  placeholder="e.g., Charak Samhita, Ashtanga Hridayam"
                  className="input-clinical px-3 py-2 text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">
                  Topic (optional)
                </span>
                <input
                  value={form.topic}
                  onChange={(e) => setForm({ ...form, topic: e.target.value })}
                  placeholder="e.g., Dinacharya"
                  className="input-clinical px-3 py-2 text-body-sm"
                />
              </label>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-outline">
                <button type="button" onClick={() => setShowAdd(false)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="btn-primary px-5">
                  {saving ? 'Saving...' : 'Save Bookmark'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
