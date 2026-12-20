/**
 * UserMenu — Profile and sign out dropdown.
 */

import { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/providers/AuthProvider';
import { useBusiness } from '@/app/providers/BusinessProvider';
import clsx from 'clsx';

export function UserMenu() {
  const { t } = useTranslation();
  const { user, signOut } = useAuth();
  const { activeRole } = useBusiness();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const displayName = user?.email?.split('@')[0] ?? 'User';
  const roleLabel = activeRole ? t(`business.${activeRole}`) : '';

  return (
    <div className="relative inline-block text-left" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={t('shell.profile')}
        className={clsx(
          'inline-flex min-h-touch items-center gap-2 rounded-full p-1 pr-2.5 text-sm font-medium text-workspace-ink transition-colors hover:bg-white',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-workspace-accent focus-visible:ring-offset-2',
        )}
      >
        <div
          className="flex h-8 w-8 items-center justify-center rounded-full bg-workspace-accentSoft text-xs font-semibold text-workspace-accent"
          aria-hidden="true"
        >
          {displayName.slice(0, 2).toUpperCase()}
        </div>
        <div className="hidden text-left md:block">
          <p className="text-xs font-semibold leading-tight text-workspace-ink">
            {displayName}
          </p>
          {roleLabel && (
            <p className="text-[10px] leading-tight text-workspace-muted">{roleLabel}</p>
          )}
        </div>
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-orientation="vertical"
          className="absolute right-0 z-50 mt-1.5 w-48 origin-top-right rounded-2xl border border-workspace-line bg-white py-1 shadow-lg focus:outline-none"
        >
          <div className="border-b border-workspace-line px-4 py-2">
            <p className="truncate text-xs font-medium text-workspace-ink">
              {user?.email}
            </p>
            {roleLabel && (
              <span className="mt-1 inline-block rounded-full bg-workspace-canvas px-2 py-0.5 text-[10px] font-medium text-workspace-muted">
                {roleLabel}
              </span>
            )}
          </div>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setIsOpen(false);
              void signOut();
            }}
            className="flex min-h-touch w-full items-center px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50 focus:bg-red-50 focus:outline-none"
          >
            {t('auth.signOut')}
          </button>
        </div>
      )}
    </div>
  );
}

export default UserMenu;
