import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { useBusiness } from '@/app/providers/BusinessProvider';

const primaryItems = [
  { to: '/', labelKey: 'nav.dashboard', icon: '▦' },
  { to: '/customers', labelKey: 'nav.customers', icon: '♙' },
  { to: '/bills', labelKey: 'nav.bills', icon: '▤' },
  { to: '/reminders', labelKey: 'nav.reminders', icon: '◷' },
];

interface MobileNavProps {
  menuOpen: boolean;
  onOpenMenu: () => void;
}

export function MobileNav({ menuOpen, onOpenMenu }: MobileNavProps) {
  const { t } = useTranslation();
  const { activeBusiness } = useBusiness();
  const visibleItems = primaryItems.filter(
    (item) => item.to !== '/bills' || activeBusiness?.kind !== 'pvc',
  );

  return (
    <nav
      aria-label="Mobile Bottom Navigation"
      className="workspace-mobile-nav fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-workspace-line bg-white px-1 shadow-[0_-4px_16px_rgb(44_33_27_/_0.06)] md:hidden"
    >
      {visibleItems.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === '/'}
          className={({ isActive }) =>
            clsx(
              'flex min-h-16 min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 text-center text-[11px] leading-tight',
              isActive
                ? 'font-semibold text-workspace-accent [&>span:first-child]:bg-workspace-accentSoft'
                : 'text-workspace-muted',
            )
          }
        >
          <span
            className="grid h-7 min-w-9 place-items-center rounded-full text-lg"
            aria-hidden="true"
          >
            {item.icon}
          </span>
          <span className="break-words">{t(item.labelKey)}</span>
        </NavLink>
      ))}
      <button
        type="button"
        onClick={onOpenMenu}
        aria-haspopup="dialog"
        aria-expanded={menuOpen}
        aria-label={t('nav.more')}
        className="flex min-h-16 min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 text-center text-[11px] leading-tight text-workspace-muted"
      >
        <span className="grid h-7 min-w-9 place-items-center text-lg" aria-hidden="true">
          ☰
        </span>
        <span>{t('nav.more')}</span>
      </button>
    </nav>
  );
}

export default MobileNav;
