import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Loader2, Sparkles, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ayursaathiApi } from '../../api/endpoints';
import {
  closeBotpressChat,
  injectBotpressContext,
  isBotpressConfigured,
  loadBotpressScripts,
  openBotpressChat,
  subscribeBotpressOpenState,
} from '../botpress/BotpressWebchat';

export default function AyurSaathiDock() {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [chatOpen, setChatOpen] = useState(false);
  const [booting, setBooting] = useState(false);
  const contextRef = useRef(null);

  // Hide floating dock on the dedicated /ayursaathi page (which embeds the panel directly)
  const hiddenOnPage = location.pathname === '/ayursaathi';

  const syncUserContextSilently = useCallback(async () => {
    if (!isAuthenticated) {
      contextRef.current = null;
      return;
    }
    try {
      const res = await ayursaathiApi.context();
      contextRef.current = res.data || null;
      if (contextRef.current) {
        injectBotpressContext(contextRef.current);
      }
    } catch {
      // keep chat working even if context sync fails silently
    }
  }, [isAuthenticated]);

  // Preload Botpress silently in the background so the very first click opens immediately
  useEffect(() => {
    if (!isBotpressConfigured()) return undefined;

    const unsubscribe = subscribeBotpressOpenState((isOpen) => {
      setChatOpen(isOpen);
    });

    loadBotpressScripts()
      .then((ready) => {
        if (ready && contextRef.current) {
          injectBotpressContext(contextRef.current);
        }
      })
      .catch(() => {
        // retry on click if background preload fails
      });

    return unsubscribe;
  }, []);

  // Silently sync user's Prakriti, allergies, and recent scans whenever auth state changes
  useEffect(() => {
    syncUserContextSilently();
  }, [syncUserContextSilently]);

  const handleToggleChat = useCallback(async () => {
    if (!isBotpressConfigured()) {
      navigate('/ayursaathi');
      return;
    }

    if (chatOpen) {
      closeBotpressChat();
      setChatOpen(false);
      return;
    }

    setBooting(true);
    try {
      const ready = await loadBotpressScripts();
      if (!ready) {
        navigate('/ayursaathi');
        return;
      }

      if (contextRef.current) {
        injectBotpressContext(contextRef.current);
      } else if (isAuthenticated) {
        // Refresh context in parallel without delaying chat opening
        syncUserContextSilently();
      }

      openBotpressChat();
    } catch {
      navigate('/ayursaathi');
    } finally {
      setBooting(false);
    }
  }, [chatOpen, isAuthenticated, navigate, syncUserContextSilently]);

  // Keyboard shortcuts: Cmd+K / Ctrl+K toggles chat directly, Escape closes it
  useEffect(() => {
    if (hiddenOnPage) return undefined;
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        handleToggleChat();
      } else if (e.key === 'Escape' && chatOpen) {
        closeBotpressChat();
        setChatOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hiddenOnPage, chatOpen, handleToggleChat]);

  if (hiddenOnPage) return null;

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-[70] flex flex-col items-end">
      {/* Dummy target so Botpress Custom Element launcher suppresses its default bubble */}
      <div id="ayursaathi-botpress-trigger" className="hidden" aria-hidden="true" />

      {/* Minimal Glassmorphic AI Chatbot Trigger with travelling emerald-gold hover border beam */}
      <span className="fab-ayursaathi-wrap transition-transform duration-200 hover:-translate-y-0.5 hover:scale-[1.03]">
        <button
          id="ayursaathi-launcher"
          type="button"
          onClick={handleToggleChat}
          disabled={booting}
          aria-expanded={chatOpen}
          aria-label={chatOpen ? 'Close AyurSaathi AI' : 'Open AyurSaathi AI'}
          className="group fab-glass-ayursaathi rounded-full w-12 h-12 sm:w-auto sm:h-[52px] sm:px-5 inline-flex items-center justify-center gap-2 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
        >
          <span className="relative flex items-center justify-center">
            {booting ? (
              <Loader2 className="w-5 h-5 animate-spin" strokeWidth={1.9} />
            ) : chatOpen ? (
              <X className="w-5 h-5" strokeWidth={1.9} />
            ) : (
              <Sparkles
                className="w-5 h-5 transition-transform duration-200 group-hover:scale-110"
                strokeWidth={1.9}
              />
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