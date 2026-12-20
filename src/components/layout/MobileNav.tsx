import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { useBusiness } from '@/app/providers/BusinessProvider';
import { NavIcon, type NavIconName } from '@/components/ui/NavIcon';

const primaryItems: Array<{ to: string; labelKey: string; icon: NavIconName }> = [
  { to: '/', labelKey: 'nav.dashboard', icon: 'dashboard' },
  { to: '/customers', labelKey: 'nav.customers', icon: 'customers' },
  { to: '/bills', labelKey: 'nav.bills', icon: 'bills' },
  { to: '/reminders', labelKey: 'nav.reminders', icon: 'reminders' },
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
      className="workspace-mobile-nav fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-workspace-line bg-white px-1 shadow-[0_-4px_16px_rgb(44_33_27_/_0.05)] md:hidden"
    >
      {visibleItems.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === '/'}
          className={({ isActive }) =>
            clsx(
              'flex min-h-16 min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 text-center text-[11px] font-medium leading-tight',
              isActive
                ? 'font-semibold text-workspace-dark [&>span:first-child]:bg-workspace-accentSoft [&>span:first-child]:text-workspace-accent'
                : 'text-workspace-muted',
            )
          }
        >
          <span
            className="grid h-7 min-w-9 place-items-center rounded-full"
            aria-hidden="true"
          >
            <NavIcon name={item.icon} size={18} />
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
        className="flex min-h-16 min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 text-center text-[11px] font-medium leading-tight text-workspace-muted"
      >
        <span className="grid h-7 min-w-9 place-items-center" aria-hidden="true">
          <NavIcon name="menu" size={18} />
        </span>
        <span>{t('nav.more')}</span>
      </button>
    </nav>
  );
}

export default MobileNav;
