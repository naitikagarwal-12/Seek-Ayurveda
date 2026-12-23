import React from 'react';
import { Leaf } from 'lucide-react';

export default function EmptyState({
  icon: Icon = Leaf,
  title,
  description,
  action = null,
  tone = 'neutral',
  className = '',
}) {
  const iconTone =
    tone === 'risk'
      ? 'bg-risk-tint text-risk'
      : tone === 'moderate'
        ? 'bg-moderate-tint text-moderate'
        : 'bg-surface-subtle text-primary';

  return (
    <div
      className={`card-flat px-6 py-10 flex flex-col items-center justify-center text-center gap-3 ${className}`}
    >
      <div className={`w-11 h-11 rounded-lg flex items-center justify-center ${iconTone}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div className="flex flex-col gap-1 max-w-md">
        <h3 className="font-title text-title-md text-on-surface">{title}</h3>
        {description && (
          <p className="font-body text-body-sm text-on-surface-muted text-pretty">{description}</p>
        )}
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}
