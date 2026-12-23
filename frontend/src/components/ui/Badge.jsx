import React from 'react';
import { TONE_BADGE_CLASS } from '../../utils/format';

export default function Badge({ children, tone = 'neutral', mono = false, className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded whitespace-nowrap ${
        mono ? 'font-mono text-mono-sm' : 'font-label text-label-sm'
      } ${TONE_BADGE_CLASS[tone] || TONE_BADGE_CLASS.neutral} ${className}`}
    >
      {children}
    </span>
  );
}
