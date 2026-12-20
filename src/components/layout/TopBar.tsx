/**
 * TopBar — Compact top header with context controls.
 * Height: 64px (h-16).
 */

import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/providers/AuthProvider';
import { LanguageSelector } from './LanguageSelector';
import { UserMenu } from './UserMenu';
import { DownloadAppActions } from '@/components/ui/DownloadAppActions';

export interface TopBarProps {
  onOpenMobileMenu?: () => void;
}

export function TopBar({ onOpenMobileMenu }: TopBarProps) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const userName =
    (user?.user_metadata?.full_name as string | undefined) ||
    user?.email?.split('@')[0] ||
    'User';

  return (
    <header
      role="banner"
      className="workspace-header sticky top-0 z-20 flex min-h-16 w-full items-center justify-between gap-2 border-b border-workspace-line bg-workspace-canvas px-4 sm:px-6 lg:px-8"
    >
      {/* Left: Mobile hamburger + greeting */}
      <div className="flex min-w-0 items-center gap-2">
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

        <span className="truncate text-sm font-semibold text-workspace-ink">
          {t('shell.greeting', { name: userName })}
        </span>
      </div>

      {/* Right: Download App, Business Selector, Language Selector, User Menu */}
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <div className="hidden lg:block">
          <DownloadAppActions variant="topbar" />
        </div>
        <LanguageSelector />
        <UserMenu />
      </div>
    </header>
  );
}

export default TopBar;
