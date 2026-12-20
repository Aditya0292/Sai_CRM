/**
 * MetricCard — dashboard metric card.
 * Uses design tokens: rounded-card, shadow-card.
 * Shows loading skeleton matching final geometry.
 */

import type { ReactNode } from 'react';
import clsx from 'clsx';

export interface MetricCardProps {
  label: string;
  value: string;
  subtitle?: string;
  icon?: ReactNode;
  loading?: boolean;
  className?: string;
}

export function MetricCard({
  label,
  value,
  subtitle,
  icon,
  loading = false,
  className,
}: MetricCardProps) {
  if (loading) {
    return (
      <div
        className={clsx('workspace-panel min-h-[7rem] min-w-0 animate-pulse', className)}
        aria-busy="true"
      >
        <div className="mb-3 h-3.5 w-24 max-w-full rounded bg-workspace-line" />
        <div className="mb-2 h-8 w-28 max-w-full rounded bg-workspace-line" />
        {subtitle && <div className="h-3 w-20 max-w-full rounded bg-workspace-canvas" />}
      </div>
    );
  }

  return (
    <div className={clsx('workspace-panel min-h-[7rem] min-w-0', className)}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-workspace-muted">{label}</span>
        {icon && (
          <span className="text-workspace-muted" aria-hidden="true">
            {icon}
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <div className="break-words text-2xl font-semibold tabular-nums tracking-[-0.03em] text-workspace-ink sm:text-[1.75rem] sm:leading-none">
          {value}
        </div>
        {subtitle && (
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-workspace-muted">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 shrink-0 rounded-full bg-workspace-accent"
            />
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
}

export default MetricCard;
