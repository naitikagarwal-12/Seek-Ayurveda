import React from 'react';

/**
 * Shared editorial page header used across all inner routes so spacing,
 * eyebrow labels, serif headlines, subtitles, and action alignment remain
 * 100% consistent with the SeekAyurveda Landing Page.
 */
export default function PageHeader({ eyebrow, title, description, actions = null }) {
  return (
    <header className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-7 mb-1 border-b border-outline">
      <div className="flex flex-col gap-2 max-w-2xl">
        {eyebrow && (
          <div className="inline-flex items-center gap-2 self-start">
            <span className="w-4 h-px bg-primary/70" aria-hidden="true" />
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-primary">
              {eyebrow}
            </span>
          </div>
        )}
        <h1 className="font-headline text-[32px] sm:text-[40px] leading-[1.1] tracking-[-0.02em] font-medium text-on-surface text-balance">
          {title}
        </h1>
        {description && (
          <p className="font-body text-[15px] leading-[1.6] text-on-surface-muted text-pretty">
            {description}
          </p>
        )}
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>
      )}
    </header>
  );
}
