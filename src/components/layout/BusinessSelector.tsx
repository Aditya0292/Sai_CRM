/**
 * BusinessSelector — Displays the active Cattle Feed business badge.
 * Single-section mode (PVC section removed).
 */

import { useTranslation } from 'react-i18next';
import { useBusiness } from '@/app/providers/BusinessProvider';

export function BusinessSelector() {
  const { t } = useTranslation();
  const { activeBusiness, loading } = useBusiness();

  if (loading) {
    return (
      <div className="h-9 w-40 animate-pulse rounded-lg bg-slate-200" aria-busy="true" />
    );
  }

  if (!activeBusiness) {
    return null;
  }

  return (
    <div className="inline-flex min-h-touch items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-sm font-medium text-emerald-900">
      <span
        className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-600"
        aria-hidden="true"
      />
      <span className="max-w-[140px] truncate md:max-w-[200px]">
        {activeBusiness.name}
      </span>
      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-semibold uppercase text-amber-800">
        {t('business.cattleFeed')}
      </span>
    </div>
  );
}

export default BusinessSelector;
