/**
 * MetricCard — dashboard metric card.
 * Uses design tokens: rounded-card, shadow-card.
 * Shows loading skeleton matching final geometry.
 */

import clsx from 'clsx';

export interface MetricCardProps {
  label: string;
  value: string;
  subtitle?: string;
  icon?: string;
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
        className={clsx(
          'workspace-panel min-h-[7.5rem] min-w-0 animate-pulse',
          className,
        )}
        aria-busy="true"
      >
        <div className="mb-3 h-4 w-24 max-w-full rounded bg-workspace-line" />
        <div className="mb-2 h-8 w-32 max-w-full rounded bg-workspace-line" />
        {subtitle && <div className="h-3 w-20 max-w-full rounded bg-workspace-canvas" />}
      </div>
    );
  }

  return (
    <div className={clsx('workspace-panel min-h-[7.5rem] min-w-0', className)}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-workspace-muted">{label}</span>
        {icon && (
          <span className="text-xl" aria-hidden="true">
            {icon}
          </span>
        )}
      </div>
      <div className="break-words text-xl font-semibold tabular-nums tracking-tight text-workspace-ink sm:text-2xl">
        {value}
      </div>
      {subtitle && (
        <p className="mt-1 flex items-baseline gap-1.5 text-xs text-workspace-muted">
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 shrink-0 rounded-full bg-workspace-accent"
          />
          {subtitle}
        </p>
      )}
    </div>
  );
}

export default MetricCard;
