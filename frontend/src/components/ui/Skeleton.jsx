import React from 'react';

export function Skeleton({ className = '' }) {
  return <div className={`skeleton-shimmer rounded ${className}`} aria-hidden="true" />;
}

export function CardSkeleton({ lines = 3, className = '' }) {
  return (
    <div className={`card-flat p-5 flex flex-col gap-3 ${className}`} aria-hidden="true">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-4 w-16" />
      </div>
      <Skeleton className="h-6 w-3/4" />
      {Array.from({ length: lines }).map((_, idx) => (
        <Skeleton
          key={idx}
          className={`h-4 ${idx === lines - 1 ? 'w-2/3' : 'w-full'}`}
        />
      ))}
    </div>
  );
}

export function TableRowSkeleton({ cols = 6 }) {
  return (
    <tr aria-hidden="true">
      {Array.from({ length: cols }).map((_, idx) => (
        <td key={idx} className="px-5 py-3.5">
          <Skeleton className={`h-4 ${idx === 4 ? 'w-44' : 'w-20'}`} />
        </td>
      ))}
    </tr>
  );
}
