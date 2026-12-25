import React, { useEffect, useState } from 'react';
import { Bot, Sparkles, ExternalLink, AlertCircle } from 'lucide-react';

const BOTPRESS_SCRIPT_URL = import.meta.env.VITE_BOTPRESS_SCRIPT_URL || '';
const BOTPRESS_CONFIG_URL = import.meta.env.VITE_BOTPRESS_CONFIG_URL || '';

const FAB_SELECTOR =
  '#fab-root, .bpFab, .bpFabWrapper, .bpFabContainer, .bpFabIcon, .bpFabImage, iframe.bpFab, iframe[name="fab"], .bp-widget-fab';

const SHADOW_HIDE_CSS = `
  .bpFab, .bpFabWrapper, .bpFabContainer, .bpFabIcon, .bpFabImage {
    display: none !important;
    visibility: hidden !important;
    opacity: 0 !important;
    pointer-events: none !important;
    width: 0 !important;
    height: 0 !important;
  }
`;

let loadPromise = null;
let initialized = false;
let pendingOpen = false;
let latestPayload = null;
let listenersAttached = false;
let fabObserverAttached = false;

const openStateListeners = new Set();

function notifyOpenState(isOpen) {
  openStateListeners.forEach((cb) => {
    try {
      cb(isOpen);
    } catch {
      // ignore subscriber errors
    }
  });
}

function hideElementSafely(el) {
  if (!el || el.nodeType !== 1) return;
  // Never hide the actual chat window
  if (el.classList?.contains('bpWebchat') || el.closest?.('.bpWebchat')) return;
  el.style.setProperty('display', 'none', 'important');
  el.style.setProperty('visibility', 'hidden', 'important');
  el.style.setProperty('pointer-events', 'none', 'important');
  el.style.setProperty('width', '0px', 'important');
  el.style.setProperty('height', '0px', 'important');
}

function suppressBotpressFab() {
  if (typeof document === 'undefined') return;

  // 1. Hide any FAB elements mounted in the light DOM
  document.querySelectorAll(FAB_SELECTOR).forEach((el) => {
    hideElementSafely(el);
    if (el.classList?.contains('bpFabIcon')) {
      const parentFab = el.closest?.('.bpFabWrapper, .bpFabContainer, .bpFab, button');
      if (parentFab) hideElementSafely(parentFab);
    }
  });

  // 2. If Botpress uses an open Shadow Root, inject hide rules inside it
  Array.from(document.body?.children || []).forEach((node) => {
    if (!node.shadowRoot) return;
    const tagHint = `${node.id || ''} ${node.className || ''} ${node.tagName || ''}`.toLowerCase();
    if (!tagHint.includes('bp') && !tagHint.includes('botpress') && !tagHint.includes('fab')) {
      return;
    }
    if (!node.shadowRoot.querySelector('style[data-sa-hide-bp-fab]')) {
      const style = document.createElement('style');
      style.setAttribute('data-sa-hide-bp-fab', 'true');
      style.textContent = SHADOW_HIDE_CSS;
      node.shadowRoot.appendChild(style);
    }
    node.shadowRoot.querySelectorAll(FAB_SELECTOR).forEach(hideElementSafely);
  });
}

function startFabSuppressionWatcher() {
  if (fabObserverAttached || typeof document === 'undefined' || !document.body) return;
  fabObserverAttached = true;

  suppressBotpressFab();

  const observer = new MutationObserver(() => {
    suppressBotpressFab();
  });
  observer.observe(document.body, { childList: true, subtree: false });

  // Catch delayed async mounts from Botpress inject.js
  [150, 600, 1500, 3000].forEach((ms) => setTimeout(suppressBotpressFab, ms));
}

function buildContextPayload(userContext) {
  if (!userContext) return null;
  return {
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
}

function pushPayloadToBotpress(payload) {
  if (!payload) return false;
  try {
    if (window.botpress?.updateUser) {
      window.botpress.updateUser({ data: payload });
      return true;
    }
    if (window.botpressWebChat?.sendEvent) {
      window.botpressWebChat.sendEvent({ type: 'trigger', payload });
      return true;
    }
  } catch {
    // ignore while Botpress finishes initializing
  }
  return false;
}

function attachBotpressLifecycleListeners() {
  startFabSuppressionWatcher();
  if (listenersAttached || !window.botpress?.on) return;
  listenersAttached = true;

  if (document.querySelector('.bpWebchat')) {
    initialized = true;
  }

  window.botpress.on('webchat:initialized', () => {
    initialized = true;
    suppressBotpressFab();
    if (latestPayload) {
      pushPayloadToBotpress(latestPayload);
    }
    if (pendingOpen) {
      pendingOpen = false;
      try {
        window.botpress.open?.();
      } catch {
        // ignore
      }
    }
  });

  window.botpress.on('webchat:ready', () => {
    initialized = true;
    suppressBotpressFab();
    if (latestPayload) {
      pushPayloadToBotpress(latestPayload);
    }
  });

  window.botpress.on('webchat:opened', () => {
    initialized = true;
    suppressBotpressFab();
    notifyOpenState(true);
    if (latestPayload) {
      pushPayloadToBotpress(latestPayload);
    }
  });

  window.botpress.on('webchat:closed', () => {
    suppressBotpressFab();
    notifyOpenState(false);
  });
}

function appendScriptOnce(src, { async = false, defer = false } = {}) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded === 'true') {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error(`Failed to load ${src}`)), {
        once: true,
      });
      if (window.botpress || window.botpressWebChat) {
        resolve();
      }
      return;
    }

    const script = document.createElement('script');
    script.src = src;
    script.async = async;
    script.defer = defer;
    script.onload = () => {
      script.dataset.loaded = 'true';
      resolve();
    };
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.body.appendChild(script);
  });
}

function waitForBotpressGlobal(timeoutMs = 5000) {
  return new Promise((resolve) => {
    const started = Date.now();
    const check = () => {
      if (window.botpress?.open || window.botpressWebChat?.sendEvent) {
        attachBotpressLifecycleListeners();
        resolve(true);
        return;
      }
      if (Date.now() - started >= timeoutMs) {
        resolve(false);
        return;
      }
      setTimeout(check, 60);
    };
    check();
  });
}

export function isBotpressConfigured() {
  return Boolean(BOTPRESS_SCRIPT_URL);
}

export function loadBotpressScripts() {
  startFabSuppressionWatcher();
  if (!BOTPRESS_SCRIPT_URL) {
    return Promise.resolve(false);
  }
  if (window.botpress?.open || window.botpressWebChat?.sendEvent) {
    attachBotpressLifecycleListeners();
    return Promise.resolve(true);
  }
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    await appendScriptOnce(BOTPRESS_SCRIPT_URL, { async: true });
    if (BOTPRESS_CONFIG_URL) {
      await appendScriptOnce(BOTPRESS_CONFIG_URL, { defer: true });
    }
    const ready = await waitForBotpressGlobal(5000);
    if (!ready) {
      loadPromise = null;
    }
    suppressBotpressFab();
    return ready;
  })().catch((err) => {
    loadPromise = null;
    throw err;
  });

  return loadPromise;
}

export function injectBotpressContext(userContext) {
  const payload = buildContextPayload(userContext);
  if (!payload) return false;
  latestPayload = payload;
  return pushPayloadToBotpress(payload);
}

export function openBotpressChat() {
  attachBotpressLifecycleListeners();
  suppressBotpressFab();
  if (window.botpress?.open) {
    if (!initialized && !document.querySelector('.bpWebchat')) {
      pendingOpen = true;
    }
    try {
      window.botpress.open();
    } catch {
      pendingOpen = true;
    }
    return true;
  }
  if (window.botpressWebChat?.sendEvent) {
    window.botpressWebChat.sendEvent({ type: 'show' });
    notifyOpenState(true);
    return true;
  }
  return false;
}

export function closeBotpressChat() {
  pendingOpen = false;
  suppressBotpressFab();
  if (window.botpress?.close) {
    window.botpress.close();
    return true;
  }
  if (window.botpressWebChat?.sendEvent) {
    window.botpressWebChat.sendEvent({ type: 'hide' });
    notifyOpenState(false);
    return true;
  }
  return false;
}

export function subscribeBotpressOpenState(callback) {
  openStateListeners.add(callback);
  return () => {
    openStateListeners.delete(callback);
  };
}

/**
 * Botpress Webchat container used on the dedicated /ayursaathi page.
 * Shares the same singleton script loader and context injector as AyurSaathiDock.
 */
export default function BotpressWebchat({ userContext = null, compact = false }) {
  const [scriptState, setScriptState] = useState(
    BOTPRESS_SCRIPT_URL ? 'loading' : 'unconfigured'
  );
  const [contextInjected, setContextInjected] = useState(false);

  useEffect(() => {
    if (!BOTPRESS_SCRIPT_URL) {
      setScriptState('unconfigured');
      return undefined;
    }

    let cancelled = false;
    loadBotpressScripts()
      .then((ready) => {
        if (!cancelled) {
          setScriptState(ready ? 'ready' : 'error');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setScriptState('error');
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (scriptState !== 'ready' || !userContext) return;
    if (injectBotpressContext(userContext)) {
      setContextInjected(true);
    }
  }, [scriptState, userContext]);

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
            Configure{' '}
            <code className="font-mono text-mono-sm text-primary">VITE_BOTPRESS_SCRIPT_URL</code>{' '}
            and{' '}
            <code className="font-mono text-mono-sm text-primary">VITE_BOTPRESS_CONFIG_URL</code>{' '}
            in <code className="font-mono text-mono-sm">.env</code> to mount the live AyurSaathi
            bot.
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
          Unable to load the Botpress Webchat script. Verify your network connection and Botpress
          URLs.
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
        <button type="button" onClick={openBotpressChat} className="btn-primary">
          <span>Open Chat Widget</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}