import React, { useEffect, useState } from 'react';

/**
 * Global frosted loading overlay matching the BootLoader round ring animation.
 * Automatically appears whenever the app enters an active API loading state
 * (debounced by 180ms so instant responses never flash).
 */
export default function GlobalLoaderOverlay() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let showTimer = null;

    const handleLoading = (e) => {
      const active = Boolean(e.detail?.active);
      if (active) {
        if (!showTimer) {
          showTimer = window.setTimeout(() => {
            setVisible(true);
            showTimer = null;
          }, 40);
        }
      } else {
        if (showTimer) {
          window.clearTimeout(showTimer);
          showTimer = null;
        }
        setVisible(false);
      }
    };

    window.addEventListener('seekayurveda:loading', handleLoading);
    return () => {
      window.removeEventListener('seekayurveda:loading', handleLoading);
      if (showTimer) window.clearTimeout(showTimer);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-surface/65 backdrop-blur-md transition-opacity duration-200"
    >
      <div className="p-7 rounded-2xl glass-chrome border border-outline flex flex-col items-center gap-4 shadow-[0_18px_48px_-20px_rgba(14,36,28,0.28)]">
        <div className="relative w-20 h-20 flex items-center justify-center">
          <svg className="w-20 h-20" viewBox="0 0 96 96" fill="none" aria-hidden="true">
            <circle cx="48" cy="48" r="40" className="stroke-outline" strokeWidth="3" />
            <circle
              cx="48"
              cy="48"
              r="40"
              className="stroke-primary loader-ring-spin"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray="90 162"
            />
          </svg>
          <span className="absolute w-7 h-7 rounded-lg bg-primary/12 text-primary flex items-center justify-center">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="2" />
              <path
                d="M12 6.5C9.2 9.5 9.2 14.5 12 17.5C14.8 14.5 14.8 9.5 12 6.5Z"
                stroke="currentColor"
                strokeWidth="1.75"
              />
            </svg>
          </span>
        </div>
        <span className="font-mono text-[11.5px] tracking-[0.14em] uppercase text-on-surface-muted">
          Loading SeekAyurveda...
        </span>
      </div>
    </div>
  );
}
