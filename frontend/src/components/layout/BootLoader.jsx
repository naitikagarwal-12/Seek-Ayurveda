import React, { useEffect, useState } from 'react';
import BrandLogo from '../ui/BrandLogo';
import { healthApi } from '../../api/endpoints';

const BOOT_PHRASES = [
  'Preparing your Purity Lens...',
  'Syncing Ayurvedic safety index...',
  'Ready',
];

/**
 * Minimal, distraction-free full-screen loader: just the centered round ring
 * animation and a brief transition line—no header, card box, or footer.
 */
export default function BootLoader({ onComplete }) {
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    let active = true;
    const start = Date.now();
    const minDisplayMs = 1100;

    const midTimer = window.setTimeout(() => {
      if (active) setStepIdx(1);
    }, 450);

    const finish = () => {
      const wait = Math.max(0, minDisplayMs - (Date.now() - start));
      window.setTimeout(() => {
        if (!active) return;
        setStepIdx(2);
        window.setTimeout(() => active && onComplete(), 220);
      }, wait);
    };

    healthApi.check().then(finish).catch(finish);

    const safetyTimer = window.setTimeout(() => {
      if (active) onComplete();
    }, 4500);

    return () => {
      active = false;
      window.clearTimeout(midTimer);
      window.clearTimeout(safetyTimer);
    };
  }, [onComplete]);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading SeekAyurveda"
      className="fixed inset-0 z-[80] min-h-screen w-full flex flex-col items-center justify-center gap-5 bg-surface text-on-surface px-6"
    >
      {/* Centered minimal round ring */}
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

      {/* Brief calm transition text */}
      <div className="flex flex-col items-center gap-1 text-center">
        <span className="font-script font-normal text-[24px] leading-none pt-2 text-on-surface">
          Seek<span className="text-primary">Ayurveda</span>
        </span>
        <p className="font-mono text-[12px] text-on-surface-muted transition-opacity duration-200">
          {BOOT_PHRASES[stepIdx]}
        </p>
      </div>
    </div>
  );
}
