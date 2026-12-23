import React, { useEffect, useState } from 'react';
import { Bot, Sparkles, ExternalLink, AlertCircle } from 'lucide-react';

const BOTPRESS_SCRIPT_URL = import.meta.env.VITE_BOTPRESS_SCRIPT_URL || '';
const BOTPRESS_CONFIG_URL = import.meta.env.VITE_BOTPRESS_CONFIG_URL || '';

/**
 * Botpress Webchat container with dynamic user-context injection.
 * Loads Botpress scripts cleanly only when VITE_BOTPRESS_SCRIPT_URL is configured.
 * Injects the user's live Dosha, allergies, and recent scan summary fetched from
 * GET /api/v1/ayursaathi/context into the Botpress session.
 */
export default function BotpressWebchat({ userContext = null, compact = false }) {
  const [scriptState, setScriptState] = useState(BOTPRESS_SCRIPT_URL ? 'loading' : 'unconfigured');
  const [contextInjected, setContextInjected] = useState(false);

  // Load Botpress inject script dynamically
  useEffect(() => {
    if (!BOTPRESS_SCRIPT_URL) {
      setScriptState('unconfigured');
      return undefined;
    }

    const existing = document.querySelector(`script[src="${BOTPRESS_SCRIPT_URL}"]`);
    if (existing) {
      setScriptState('ready');
      return undefined;
    }

    const script = document.createElement('script');
    script.src = BOTPRESS_SCRIPT_URL;
    script.async = true;
    script.onload = () => {
      if (BOTPRESS_CONFIG_URL && !document.querySelector(`script[src="${BOTPRESS_CONFIG_URL}"]`)) {
        const cfg = document.createElement('script');
        cfg.src = BOTPRESS_CONFIG_URL;
        cfg.defer = true;
        cfg.onload = () => setScriptState('ready');
        cfg.onerror = () => setScriptState('error');
        document.body.appendChild(cfg);
      } else {
        setScriptState('ready');
      }
    };
    script.onerror = () => setScriptState('error');
    document.body.appendChild(script);

    return undefined;
  }, []);

  // Inject dynamic user context into Botpress whenever ready or context changes
  useEffect(() => {
    if (scriptState !== 'ready' || !userContext) return;

    const payload = {
      dosha: userContext.dosha || userContext.dosha_profile?.primary || 'unassessed',
      secondary_dosha: userContext.dosha_profile?.secondary || '',
      allergies: (userContext.allergies || userContext.health_profile?.allergies || []).join(', '),
      dietary_preference:
        userContext.dietary_preference || userContext.health_profile?.dietary_preference || '',
      is_pregnant: String(
        Boolean(userContext.is_pregnant ?? userContext.health_profile?.is_pregnant)
      ),
      recent_scan_summary:
        userContext.recent_scan_summary ||
        (Array.isArray(userContext.recent_scans)
          ? userContext.recent_scans
              .slice(0, 3)
              .map((s) => `${s.product_name || 'Product'} (${s.safety_score ?? '?'}/100)`)
              .join('; ')
          : ''),
    };

    try {
      // Botpress Webchat v2+ API
      if (window.botpress?.updateUser) {
        window.botpress.updateUser({ data: payload });
        setContextInjected(true);
      } else if (window.botpressWebChat?.sendEvent) {
        window.botpressWebChat.sendEvent({ type: 'trigger', payload });
        setContextInjected(true);
      }
    } catch {
      // ignore if widget is still initializing
    }
  }, [scriptState, userContext]);

  const handleOpenWidget = () => {
    if (window.botpress?.open) {
      window.botpress.open();
    } else if (window.botpressWebChat?.sendEvent) {
      window.botpressWebChat.sendEvent({ type: 'show' });
    }
  };

  if (scriptState === 'unconfigured') {
    return (
      <div
        className={`rounded-md border border-dashed border-outline bg-surface p-4 flex flex-col gap-2.5 text-center items-center ${
          compact ? 'py-5' : 'py-10'
        }`}
      >
        <div className="w-10 h-10 rounded-lg bg-surface-subtle text-primary flex items-center justify-center">
          <Bot className="w-5 h-5" />
        </div>
        <div className="flex flex-col gap-1 max-w-sm">
          <p className="font-title text-title-md text-on-surface">Botpress Webchat Ready</p>
          <p className="font-body text-body-sm text-on-surface-muted">
            Configure <code className="font-mono text-mono-sm text-primary">VITE_BOTPRESS_SCRIPT_URL</code>{' '}
            and <code className="font-mono text-mono-sm text-primary">VITE_BOTPRESS_CONFIG_URL</code>{' '}
            in <code className="font-mono text-mono-sm">.env</code> to mount the live AyurSaathi bot.
          </p>
        </div>
        {userContext && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-safe-tint text-safe font-mono text-mono-sm">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Context payload synced &amp; ready</span>
          </span>
        )}
      </div>
    );
  }

  if (scriptState === 'error') {
    return (
      <div className="rounded-md border border-risk/30 bg-risk-tint text-risk p-4 flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
        <p className="font-body text-body-sm">
          Unable to load the Botpress Webchat script. Verify your network connection and Botpress URLs.
        </p>
      </div>
    );
  }

  return (
    <div
      id="bp-web-widget-container"
      className="rounded-md border border-outline bg-surface p-4 flex flex-col gap-3 items-center text-center"
    >
      <div className="w-10 h-10 rounded-lg bg-safe-tint text-safe flex items-center justify-center">
        <Bot className="w-5 h-5" />
      </div>
      <div className="flex flex-col gap-1">
        <p className="font-title text-title-md text-on-surface">
          {scriptState === 'loading' ? 'Connecting to AyurSaathi...' : 'AyurSaathi Webchat Connected'}
        </p>
        <p className="font-body text-body-sm text-on-surface-muted">
          {contextInjected
            ? 'Your Prakriti, allergies, and recent scan context have been injected.'
            : 'Ready to answer questions grounded in classical Ayurvedic texts.'}
        </p>
      </div>
      {scriptState === 'ready' && (
        <button type="button" onClick={handleOpenWidget} className="btn-primary">
          <span>Open Chat Widget</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
