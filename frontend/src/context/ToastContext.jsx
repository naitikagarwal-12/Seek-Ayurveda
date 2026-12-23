import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

let toastSeq = 0;

const TONE_STYLES = {
  safe: 'bg-safe-tint text-safe border-safe/25',
  moderate: 'bg-moderate-tint text-moderate border-moderate/25',
  risk: 'bg-risk-tint text-risk border-risk/25',
  info: 'bg-surface-card text-on-surface border-outline',
};

const TONE_ICONS = {
  safe: CheckCircle2,
  moderate: AlertTriangle,
  risk: AlertCircle,
  info: Info,
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (message, { tone = 'info', title = null, duration = 4200 } = {}) => {
      const id = ++toastSeq;
      setToasts((prev) => [...prev.slice(-3), { id, message, title, tone }]);
      if (duration > 0) {
        window.setTimeout(() => dismiss(id), duration);
      }
      return id;
    },
    [dismiss]
  );

  const toast = {
    info: (msg, opts) => push(msg, { ...opts, tone: 'info' }),
    success: (msg, opts) => push(msg, { ...opts, tone: 'safe' }),
    warning: (msg, opts) => push(msg, { ...opts, tone: 'moderate' }),
    error: (msg, opts) => push(msg, { ...opts, tone: 'risk', duration: opts?.duration ?? 5500 }),
    dismiss,
  };

  return (
    <ToastContext.Provider value={toast}>
      {children}
      {/* Floating glassmorphic toast stack */}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="fixed top-20 right-4 sm:right-6 z-50 flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
      >
        {toasts.map((item) => {
          const Icon = TONE_ICONS[item.tone] || Info;
          return (
            <div
              key={item.id}
              role="status"
              className={`pointer-events-auto rounded-lg border px-4 py-3 flex items-start gap-3 glass-chrome transition-all duration-surface-enter ${
                TONE_STYLES[item.tone] || TONE_STYLES.info
              }`}
            >
              <Icon className="w-4 h-4 mt-0.5 shrink-0" />
              <div className="flex-1 min-w-0">
                {item.title && (
                  <p className="font-title text-label-md font-semibold">{item.title}</p>
                )}
                <p className="font-body text-body-sm break-words">{item.message}</p>
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Dismiss notification"
                className="p-0.5 rounded opacity-70 hover:opacity-100 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
