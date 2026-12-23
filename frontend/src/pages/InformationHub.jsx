import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  ExternalLink,
  BookOpen,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
} from 'lucide-react';
import { infoHubApi, ayursaathiApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import Badge from '../components/ui/Badge';
import EmptyState from '../components/ui/EmptyState';
import PageHeader from '../components/ui/PageHeader';
import { CardSkeleton } from '../components/ui/Skeleton';
import {
  EVIDENCE_LEVEL_META,
  extractArray,
  extractPagination,
  formatDate,
} from '../utils/format';

const ARTICLE_TYPES = [
  { value: '', label: 'All Sources' },
  { value: 'daily_news', label: 'Daily Authentic News' },
  { value: 'research_paper', label: 'Research Papers' },
  { value: 'govt_news', label: 'PIB / Ayush Policy' },
];

const EVIDENCE_OPTIONS = [
  { value: '', label: 'All Evidence Levels' },
  { value: 'verified_news', label: 'Verified News' },
  { value: 'human_clinical_trial', label: 'Human Clinical Trial' },
  { value: 'systematic_review', label: 'Systematic Review' },
  { value: 'animal_or_lab_study', label: 'Animal / Lab Study' },
  { value: 'official_policy', label: 'Official Policy' },
];

export default function InformationHub() {
  const { isAuthenticated } = useAuth();

  const [articleType, setArticleType] = useState('');
  const [evidenceLevel, setEvidenceLevel] = useState('');
  const [topic, setTopic] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [q, setQ] = useState('');

  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [bookmarks, setBookmarks] = useState([]);
  const [bookmarksLoading, setBookmarksLoading] = useState(false);

  const loadArticles = useCallback(
    async (targetPage = 1) => {
      setLoading(true);
      setError(null);
      try {
        const res = await infoHubApi.articles({
          article_type: articleType || undefined,
          evidence_level: evidenceLevel || undefined,
          topic: topic.trim() || undefined,
          q: q.trim() || undefined,
          page: targetPage,
          limit: 8,
        });
        setArticles(extractArray(res.data));
        const pg = extractPagination(res.data, targetPage);
        setPage(pg.page);
        setTotalPages(pg.totalPages);
      } catch (err) {
        setError(err.message || 'Unable to load articles.');
        setArticles([]);
      } finally {
        setLoading(false);
      }
    },
    [articleType, evidenceLevel, topic, q]
  );

  useEffect(() => {
    loadArticles(1);
  }, [loadArticles]);

  useEffect(() => {
    if (!isAuthenticated) {
      setBookmarks([]);
      return undefined;
    }
    let active = true;
    setBookmarksLoading(true);
    ayursaathiApi
      .listBookmarks({ page: 1, limit: 4 })
      .then((res) => {
        if (!active) return;
        setBookmarks(extractArray(res.data));
      })
      .catch(() => active && setBookmarks([]))
      .finally(() => active && setBookmarksLoading(false));
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  const handleSearch = (e) => {
    e.preventDefault();
    setQ(searchInput);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Unified Editorial Header */}
      <PageHeader
        eyebrow="04 / Information Hub"
        title="Information Hub & Bookmarks"
        description="Evidence-badged clinical studies, Ministry of Ayush policy, and saved AyurSaathi citations."
      />

      {/* Filter Bar */}
      <section className="card-flat p-4 flex flex-col md:flex-row md:flex-wrap md:items-center gap-3">
        <form onSubmit={handleSearch} className="relative w-full md:flex-1 min-w-0 md:min-w-[220px] flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search herbs, trials, or policies..."
              className="input-clinical pl-9 pr-3 py-2 text-body-sm"
            />
          </div>
          <button type="submit" className="btn-primary py-2 px-4 shrink-0">
            Search
          </button>
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:flex items-center gap-3 w-full md:w-auto">
          <select
            aria-label="Article type"
            value={articleType}
            onChange={(e) => setArticleType(e.target.value)}
            className="input-clinical px-3 py-2 text-body-sm w-full md:w-auto"
          >
            {ARTICLE_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Evidence level"
            value={evidenceLevel}
            onChange={(e) => setEvidenceLevel(e.target.value)}
            className="input-clinical px-3 py-2 text-body-sm w-full md:w-auto"
          >
            {EVIDENCE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {topic && (
          <button
            type="button"
            onClick={() => setTopic('')}
            className="px-2.5 py-1.5 rounded bg-surface-subtle border border-outline font-mono text-mono-sm text-primary self-start md:self-auto"
          >
            Topic: {topic} ×
          </button>
        )}
      </section>

      {/* 12-Col Split: Research Feed (Span 8) + Saved Bookmarks (Span 4) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8 flex flex-col gap-5">
          {loading ? (
            <>
              <CardSkeleton lines={4} />
              <CardSkeleton lines={4} />
              <CardSkeleton lines={3} />
            </>
          ) : error ? (
            <EmptyState
              icon={AlertTriangle}
              tone="risk"
              title="Unable to load articles"
              description={error}
              action={
                <button type="button" onClick={() => loadArticles(page)} className="btn-secondary">
                  Retry
                </button>
              }
            />
          ) : articles.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No matching articles found"
              description="Try clearing filters or running a broader keyword search."
              action={
                (q || articleType || evidenceLevel || topic) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput('');
                      setQ('');
                      setArticleType('');
                      setEvidenceLevel('');
                      setTopic('');
                    }}
                    className="btn-secondary"
                  >
                    Clear Filters
                  </button>
                )
              }
            />
          ) : (
            <>
              {articles.map((article) => {
                const ev = EVIDENCE_LEVEL_META[article.evidence_level] || {
                  label:
                    article.article_type === 'govt_news'
                      ? 'Official Policy'
                      : article.article_type === 'daily_news'
                        ? 'Verified News'
                        : 'Research Paper',
                  tone: article.article_type === 'govt_news' ? 'moderate' : 'neutral',
                };
                return (
                  <article
                    key={article._id || article.external_id}
                    className="card-flat p-6 flex flex-col gap-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={ev.tone}>{ev.label}</Badge>
                        {article.is_open_access && <Badge tone="neutral">Open Access</Badge>}
                      </div>
                      <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                        {formatDate(article.published_at)}
                      </span>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <h2 className="font-headline text-headline-md text-on-surface">
                        {article.title}
                      </h2>
                      <p className="font-body text-body-sm text-on-surface-muted">
                        {[
                          Array.isArray(article.authors) && article.authors.length > 0
                            ? article.authors.slice(0, 4).join(', ')
                            : null,
                          article.journal_or_publisher,
                        ]
                          .filter(Boolean)
                          .join(' • ')}
                      </p>
                    </div>

                    {article.ai_summary && (
                      <div className="p-4 rounded-lg bg-surface border border-outline border-l-2 border-l-primary">
                        <span className="font-mono text-[11px] uppercase tracking-wider text-primary">
                          AI Summary
                        </span>
                        <p className="font-body text-body-sm text-on-surface mt-1 leading-relaxed">
                          {article.ai_summary}
                        </p>
                      </div>
                    )}

                    {Array.isArray(article.key_takeaways) && article.key_takeaways.length > 0 && (
                      <ul className="text-body-sm text-on-surface-muted flex flex-col gap-1 list-disc list-inside">
                        {article.key_takeaways.map((point, idx) => (
                          <li key={idx}>{point}</li>
                        ))}
                      </ul>
                    )}

                    {Array.isArray(article.topics) && article.topics.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {article.topics.map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setTopic(t)}
                            className="px-2 py-0.5 rounded bg-surface-subtle border border-outline font-mono text-[11px] text-on-surface-muted hover:text-primary hover:border-primary transition-colors"
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                    )}

                    <footer className="pt-3 border-t border-outline flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-mono-sm text-on-surface-muted truncate">
                        {article.doi ? `DOI: ${article.doi}` : article.external_id || ''}
                      </span>
                      {article.source_url && (
                        <a
                          href={article.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-label text-label-md text-primary hover:underline whitespace-nowrap"
                        >
                          <span>Read Original Source</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </footer>
                  </article>
                );
              })}

              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => loadArticles(page - 1)}
                    className="btn-secondary py-1.5 px-3"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Prev</span>
                  </button>
                  <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                    Page {page} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => loadArticles(page + 1)}
                    className="btn-secondary py-1.5 px-3"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        {/* Saved Bookmarks Sidebar (Span 4) */}
        <aside className="lg:col-span-4 flex flex-col gap-4 lg:sticky lg:top-24">
          <div className="flex items-center justify-between">
            <h2 className="font-title text-title-lg text-on-surface">Saved Bookmarks</h2>
            <Link
              to="/ayursaathi"
              className="font-mono text-mono-sm text-primary hover:underline"
            >
              Manage →
            </Link>
          </div>

          {!isAuthenticated ? (
            <div className="card-flat p-5 flex flex-col gap-3">
              <p className="font-body text-body-sm text-on-surface-muted">
                Sign in to see your bookmarked AyurSaathi answers and classical text citations.
              </p>
              <Link to="/login" className="btn-secondary w-full text-label-sm">
                Sign In
              </Link>
            </div>
          ) : bookmarksLoading ? (
            <CardSkeleton lines={2} />
          ) : bookmarks.length === 0 ? (
            <div className="card-flat p-5 flex flex-col items-center text-center gap-2">
              <Bookmark className="w-5 h-5 text-on-surface-muted" />
              <p className="font-body text-body-sm text-on-surface-muted">
                No AyurSaathi bookmarks saved yet.
              </p>
            </div>
          ) : (
            bookmarks.map((bm) => {
              const citations = bm.source_citations || bm.cited_texts || [];
              return (
                <article key={bm.id || bm._id} className="card-flat p-4 flex flex-col gap-2.5">
                  <span className="font-mono text-mono-sm text-on-surface-muted">
                    {formatDate(bm.created_at)}
                  </span>
                  <h3 className="font-title text-title-md text-on-surface line-clamp-2">
                    {bm.question}
                  </h3>
                  <p className="font-body text-body-sm text-on-surface-muted line-clamp-3">
                    {bm.answer || bm.bot_answer}
                  </p>
                  {Array.isArray(citations) && citations.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-outline">
                      {citations.map((c) => (
                        <Badge key={c} tone="neutral">
                          {c}
                        </Badge>
                      ))}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </aside>
      </div>
    </div>
  );
}
