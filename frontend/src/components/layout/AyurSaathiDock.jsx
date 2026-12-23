import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDown, Sparkles, X, Bookmark, ExternalLink, RefreshCw } from 'lucide-react';
import gsap from 'gsap';
import { useAuth } from '../../context/AuthContext';
import { ayursaathiApi } from '../../api/endpoints';
import BotpressWebchat from '../botpress/BotpressWebchat';

export default function AyurSaathiDock() {
  const { isAuthenticated, doshaLabel } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [contextData, setContextData] = useState(null);
  const [contextLoading, setContextLoading] = useState(false);
  const [contextError, setContextError] = useState(null);
  const panelRef = useRef(null);

  // Hide floating dock on the dedicated /ayursaathi page (which embeds the panel directly)
  const hiddenOnPage = location.pathname === '/ayursaathi';

  const fetchContext = useCallback(async () => {
    if (!isAuthenticated) {
      setContextData(null);
      setContextError(null);
      return;
    }
    setContextLoading(true);
    setContextError(null);
    try {
      const res = await ayursaathiApi.context();
      setContextData(res.data);
    } catch (err) {
      setContextError(err.message || 'Unable to sync context');
    } finally {
      setContextLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (open && isAuthenticated && !contextData) {
      fetchContext();
    }
  }, [open, isAuthenticated, contextData, fetchContext]);

  // Animate drawer entry with GSAP
  useEffect(() => {
    if (open && panelRef.current) {
      gsap.fromTo(
        panelRef.current,
        { opacity: 0, y: 12, scale: 0.98 },
        { opacity: 1, y: 0, scale: 1, duration: 0.22, ease: 'power2.out' }
      );
    }
  }, [open]);

  // Keyboard shortcut: Cmd+K / Ctrl+K
  useEffect(() => {
    if (hiddenOnPage) return undefined;
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hiddenOnPage, open]);

  if (hiddenOnPage) return null;

  const activeDosha =
    contextData?.dosha || contextData?.dosha_profile?.primary || doshaLabel || null;
  const allergiesList = contextData?.allergies || contextData?.health_profile?.allergies || [];
  const recentScansCount =
    contextData?.recent_scans_count ??
    (Array.isArray(contextData?.recent_scans) ? contextData.recent_scans.length : null);

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-40 flex flex-col items-end gap-2">
      {open && (
        <aside
          ref={panelRef}
          aria-label="AyurSaathi Assistant Drawer"
          className="w-[calc(100vw-2rem)] sm:w-96 max-h-[calc(100dvh-6rem)] glass-chrome border border-outline rounded-2xl overflow-hidden flex flex-col shadow-[0_18px_48px_-20px_rgba(14,36,28,0.3)] dark:shadow-[0_20px_52px_-20px_rgba(0,0,0,0.65)]"
        >
          <header className="px-4 py-3 border-b border-outline flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  isAuthenticated ? 'bg-safe' : 'bg-on-surface-muted'
                }`}
              />
              <span className="font-title text-title-md text-on-surface truncate">AyurSaathi</span>
            </div>
            <div className="flex items-center gap-1">
              {isAuthenticated && (
                <button
                  type="button"
                  onClick={fetchContext}
                  title="Refresh user context"
                  aria-label="Refresh user context"
                  className="p-1.5 rounded text-on-surface-muted hover:text-on-surface hover:bg-surface-subtle"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${contextLoading ? 'animate-spin' : ''}`} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Collapse AyurSaathi"
                className="p-1.5 rounded text-on-surface-muted hover:text-on-surface hover:bg-surface-subtle"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Synced User Context Strip */}
          <div className="px-4 py-2 bg-surface-subtle/75 border-b border-outline font-mono text-mono-sm text-on-surface-muted">
            {isAuthenticated ? (
              contextLoading ? (
                'Syncing Prakriti & scan context...'
              ) : contextError ? (
                <span className="text-risk">{contextError}</span>
              ) : (
                <span>
                  Context: {activeDosha || 'Unassessed'}
                  {allergiesList.length > 0 ? ` • Allergies: ${allergiesList.join(', ')}` : ''}
                  {recentScansCount !== null ? ` • ${recentScansCount} Recent Scans` : ''}
                </span>
              )
            ) : (
              <span>
                Guest mode —{' '}
                <Link to="/login" onClick={() => setOpen(false)} className="text-primary underline">
                  sign in
                </Link>{' '}
                to sync your Dosha & scan context.
              </span>
            )}
          </div>

          {/* Botpress Integration Slot */}
          <div className="p-3.5 flex-1 min-h-0 max-h-72 overflow-y-auto">
            <BotpressWebchat userContext={contextData} compact />
          </div>

          <footer className="px-4 py-2.5 border-t border-outline bg-surface-card/70 flex items-center justify-between">
            <Link
              to="/ayursaathi"
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-1.5 font-label text-label-sm text-primary hover:underline"
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>Saved Bookmarks</span>
            </Link>
            <Link
              to="/ayursaathi"
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-1 font-mono text-mono-sm text-on-surface-muted hover:text-on-surface"
            >
              <span>Expand</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          </footer>
        </aside>
      )}

      {/* Minimal Glassmorphic AI Chatbot Trigger with travelling emerald-gold hover border beam */}
      <span className="fab-ayursaathi-wrap transition-transform duration-200 hover:-translate-y-0.5 hover:scale-[1.03]">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label={open ? 'Close AyurSaathi AI' : 'Open AyurSaathi AI'}
          className="group fab-glass-ayursaathi rounded-full w-12 h-12 sm:w-auto sm:h-[52px] sm:px-5 inline-flex items-center justify-center gap-2 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
        >
          <span className="relative flex items-center justify-center">
            {open ? (
              <X className="w-5 h-5" strokeWidth={1.9} />
            ) : (
              <Sparkles className="w-5 h-5 transition-transform duration-200 group-hover:scale-110" strokeWidth={1.9} />
            )}
          </span>
          <span className="hidden sm:inline font-label text-[13.5px] font-medium tracking-[-0.01em] whitespace-nowrap">
            AyurSaathi
          </span>
        </button>
      </span>
    </div>
  );
}
