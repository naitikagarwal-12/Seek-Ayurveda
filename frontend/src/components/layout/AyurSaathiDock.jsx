import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Sparkles, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ayursaathiApi } from '../../api/endpoints';
import {
  closeBotpressChat,
  injectBotpressContext,
  isBotpressConfigured,
  loadBotpressScripts,
  subscribeBotpressOpenState,
  toggleBotpressChat,
} from '../botpress/BotpressWebchat';

export default function AyurSaathiDock() {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [chatOpen, setChatOpen] = useState(false);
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

  // Load Botpress v3.7 immediately so its native toggle mode binds to #ayursaathi-launcher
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
        // ignore preload failure
      });

    return unsubscribe;
  }, []);

  // Silently sync user's Prakriti, allergies, and recent scans whenever auth state changes
  useEffect(() => {
    syncUserContextSilently();
  }, [syncUserContextSilently]);

  // Keyboard shortcuts: Cmd+K / Ctrl+K toggles chat, Escape closes it
  useEffect(() => {
    if (hiddenOnPage) return undefined;
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!isBotpressConfigured()) {
          navigate('/ayursaathi');
          return;
        }
        toggleBotpressChat();
      } else if (e.key === 'Escape' && chatOpen) {
        closeBotpressChat();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hiddenOnPage, chatOpen, navigate]);

  // Notice: when Botpress is configured, do NOT call open()/toggle() here.
  // Botpress v3.7's native Custom Element launcher binds its own click -> toggle() handler to #ayursaathi-launcher.
  const handleLauncherClick = () => {
    if (!isBotpressConfigured()) {
      navigate('/ayursaathi');
    } else if (isAuthenticated && !contextRef.current) {
      syncUserContextSilently();
    }
  };

  if (hiddenOnPage) return null;

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-[70] flex flex-col items-end">
      {/* Minimal Glassmorphic AI Chatbot Trigger with travelling emerald-gold hover border beam */}
      <span className="fab-ayursaathi-wrap transition-transform duration-200 hover:-translate-y-0.5 hover:scale-[1.03]">
        <button
          id="ayursaathi-launcher"
          type="button"
          onClick={handleLauncherClick}
          aria-expanded={chatOpen}
          aria-label={chatOpen ? 'Close AyurSaathi AI' : 'Open AyurSaathi AI'}
          className="group fab-glass-ayursaathi rounded-full w-12 h-12 sm:w-auto sm:h-[52px] sm:px-5 inline-flex items-center justify-center gap-2 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
        >
          <span className="relative flex items-center justify-center">
            {chatOpen ? (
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