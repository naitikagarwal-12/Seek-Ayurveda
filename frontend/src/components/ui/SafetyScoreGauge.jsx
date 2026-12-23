import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { getSafetyTone } from '../../utils/format';

const ARC_COLOR_MAP = {
  safe: 'text-safe',
  moderate: 'text-moderate',
  caution: 'text-caution',
  risk: 'text-risk',
};

/**
 * Animated radial 0–100 Safety Score gauge using GSAP number counter
 * and strokeDashoffset easing.
 */
export default function SafetyScoreGauge({ score = null, size = 112, strokeWidth = 7, label = 'Safety Score' }) {
  const arcRef = useRef(null);
  const [displayScore, setDisplayScore] = useState(0);

  const hasScore = typeof score === 'number' && !Number.isNaN(score);
  const clamped = hasScore ? Math.max(0, Math.min(100, Math.round(score))) : 0;
  const tone = hasScore ? getSafetyTone(clamped) : null;

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const targetOffset = circumference - (circumference * clamped) / 100;

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!hasScore) {
      setDisplayScore(0);
      if (arcRef.current) {
        arcRef.current.style.strokeDashoffset = String(circumference);
      }
      return undefined;
    }

    if (prefersReduced) {
      setDisplayScore(clamped);
      if (arcRef.current) {
        arcRef.current.style.strokeDashoffset = String(targetOffset);
      }
      return undefined;
    }

    const counter = { val: 0 };
    const ctx = gsap.context(() => {
      gsap.to(counter, {
        val: clamped,
        duration: 0.9,
        ease: 'power3.out',
        onUpdate: () => setDisplayScore(Math.round(counter.val)),
      });
      if (arcRef.current) {
        gsap.fromTo(
          arcRef.current,
          { strokeDashoffset: circumference },
          { strokeDashoffset: targetOffset, duration: 0.95, ease: 'power3.out' }
        );
      }
    });

    return () => ctx.revert();
  }, [clamped, circumference, hasScore, targetOffset]);

  return (
    <div className="inline-flex items-center gap-3">
      <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className="text-surface-subtle"
          />
          <circle
            ref={arcRef}
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={circumference}
            strokeLinecap="round"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
            className={tone ? ARC_COLOR_MAP[tone] : 'text-outline'}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span
            className={`font-mono font-medium tabular-nums ${
              size <= 52 ? 'text-[12px]' : 'text-headline-md'
            } ${tone ? ARC_COLOR_MAP[tone] : 'text-on-surface-muted'}`}
          >
            {hasScore ? displayScore : '—'}
          </span>
          {size > 60 && (
            <span className="font-mono text-[11px] text-on-surface-muted">/100</span>
          )}
        </div>
      </div>
      {label && size > 60 && (
        <div className="hidden sm:flex flex-col">
          <span className="font-label text-label-sm text-on-surface-muted">{label}</span>
          <span className="font-mono text-mono-sm text-on-surface tabular-nums">
            {hasScore ? `${clamped}/100` : 'Awaiting scan'}
          </span>
        </div>
      )}
    </div>
  );
}
