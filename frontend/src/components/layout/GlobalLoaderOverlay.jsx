import React, { useEffect, useState } from 'react';
import BrandLogo from '../ui/BrandLogo';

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
          <span className="absolute inset-0 m-auto w-11 h-11 p-1 flex items-center justify-center">
            <BrandLogo variant="auto" className="w-full h-full" alt="SeekAyurveda logo" />
          </span>
        </div>
        <span className="font-mono text-[11.5px] tracking-[0.14em] uppercase text-on-surface-muted">
          Loading SeekAyurveda...
        </span>
      </div>
    </div>
  );
}
