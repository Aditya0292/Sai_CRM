/**
 * TopBar — Compact top header with context controls.
 * Height: 64px (h-16).
 */

import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/providers/AuthProvider';
import { useBusiness } from '@/app/providers/BusinessProvider';
import { BusinessSelector } from './BusinessSelector';
import { LanguageSelector } from './LanguageSelector';
import { UserMenu } from './UserMenu';
import { DownloadAppActions } from '@/components/ui/DownloadAppActions';
import clsx from 'clsx';

export interface TopBarProps {
  onOpenMobileMenu?: () => void;
}

export function TopBar({ onOpenMobileMenu }: TopBarProps) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { activeBusiness } = useBusiness();
  const isPvc = activeBusiness?.kind === 'pvc';

  const userName =
    (user?.user_metadata?.full_name as string | undefined) ||
    user?.email?.split('@')[0] ||
    'User';

  return (
    <header
      role="banner"
      className={clsx(
        'sticky top-0 z-20 flex h-16 w-full items-center justify-between border-b-2 bg-white/95 px-4 backdrop-blur transition-colors md:px-6',
        isPvc ? 'border-cyan-400/70' : 'border-emerald-400/70',
      )}
    >
      {/* Left: Mobile hamburger + greeting */}
      <div className="flex items-center gap-3">
        {onOpenMobileMenu && (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open menu"
            className="flex min-h-touch min-w-touch items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 md:hidden"
          >
            <svg
              className="h-6 w-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M4 6h16M4 12h16M4 18h16"
              />
            </svg>
          </button>
        )}

        <div className="hidden items-center gap-2.5 sm:flex">
          <h1 className="text-sm font-semibold text-slate-800">
            {t('shell.greeting', { name: userName })}
          </h1>
          <span
            className={clsx(
              'rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
              isPvc ? 'bg-cyan-100 text-cyan-800' : 'bg-emerald-100 text-emerald-800',
            )}
          >
            {isPvc ? '🔧 PVC & Pipes' : '🌾 Cattle Feed'}
          </span>
        </div>
      </div>

      {/* Right: Download App, Business Selector, Language Selector, User Menu */}
      <div className="flex items-center gap-2 sm:gap-3">
        <DownloadAppActions variant="topbar" />
        <BusinessSelector />
        <LanguageSelector />
        <UserMenu />
      </div>
    </header>
  );
}

export default TopBar;
