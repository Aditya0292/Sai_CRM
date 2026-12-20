/**
 * SidebarNav — Persistent desktop sidebar navigation (260px).
 *
 * Permission-aware navigation hierarchy with explicit stage indicators:
 * - Active Stage 1 routes: Dashboard, Staff
 * - Deferred routes tagged with upcoming stage indicators
 */

import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useBusiness } from '@/app/providers/BusinessProvider';
import { useConnection } from '@/app/providers/ConnectionProvider';
import { isOwner } from '@/lib/permissions';
import { DownloadAppActions } from '@/components/ui/DownloadAppActions';
import { NavIcon, type NavIconName } from '@/components/ui/NavIcon';
import clsx from 'clsx';

interface NavItem {
  to: string;
  labelKey: string;
  icon: NavIconName;
  stage?: number;
  ownerOnly?: boolean;
  cattleFeedOnly?: boolean;
  pvcOnly?: boolean;
}

interface NavSection {
  titleKey?: string;
  items: NavItem[];
}

export function SidebarNav({
  inDrawer = false,
  onNavigate,
}: { inDrawer?: boolean; onNavigate?: () => void } = {}) {
  const { t } = useTranslation();
  const { activeBusiness, activeRole } = useBusiness();
  const { isOnline } = useConnection();

  const userIsOwner = isOwner(activeRole ?? undefined);
  const isCattleFeed = activeBusiness?.kind !== 'pvc';
  const isPvc = activeBusiness?.kind === 'pvc';

  const sections: NavSection[] = [
    {
      items: [
        { to: '/', labelKey: 'nav.dashboard', icon: 'dashboard' },
        { to: '/customers', labelKey: 'nav.customers', icon: 'customers', stage: 2 },
      ],
    },
    {
      titleKey: 'nav.cattleFeed',
      items: [
        {
          to: '/bills',
          labelKey: 'nav.bills',
          icon: 'bills',
          stage: 3,
          cattleFeedOnly: true,
        },
        {
          to: '/payments',
          labelKey: 'nav.payments',
          icon: 'payments',
          stage: 3,
          cattleFeedOnly: true,
        },
        {
          to: '/khate-utara',
          labelKey: 'nav.khateUtara',
          icon: 'ledger',
          stage: 3,
          cattleFeedOnly: true,
        },
        {
          to: '/products',
          labelKey: 'nav.products',
          icon: 'products',
          stage: 3,
          cattleFeedOnly: true,
        },
      ],
    },
    {
      items: [
        { to: '/reminders', labelKey: 'nav.reminders', icon: 'reminders', stage: 7 },
        {
          to: '/material-alerts',
          labelKey: 'nav.feedAlerts',
          icon: 'feed-alerts',
          stage: 7,
          cattleFeedOnly: true,
        },
        { to: '/messages', labelKey: 'nav.messages', icon: 'messages', stage: 7 },
        { to: '/campaigns', labelKey: 'nav.campaigns', icon: 'campaigns', stage: 7 },
      ],
    },
    {
      titleKey: 'nav.suppliers',
      items: [
        {
          to: '/suppliers',
          labelKey: 'nav.suppliers',
          icon: 'suppliers',
          stage: 4,
          ownerOnly: true,
          cattleFeedOnly: true,
        },
        {
          to: '/purchase-orders',
          labelKey: 'nav.purchaseOrders',
          icon: 'purchase-orders',
          stage: 4,
          ownerOnly: true,
          cattleFeedOnly: true,
        },
        {
          to: '/supplier-accounts',
          labelKey: 'nav.supplierAccounts',
          icon: 'supplier-accounts',
          stage: 4,
          ownerOnly: true,
          cattleFeedOnly: true,
        },
        {
          to: '/purchase-history',
          labelKey: 'nav.purchaseHistory',
          icon: 'purchase-history',
          stage: 4,
          ownerOnly: true,
          cattleFeedOnly: true,
        },
        {
          to: '/expenses',
          labelKey: 'nav.expenses',
          icon: 'expenses',
          stage: 5,
          ownerOnly: true,
          cattleFeedOnly: true,
        },
        {
          to: '/profit-dashboard',
          labelKey: 'nav.profitDashboard',
          icon: 'profit',
          stage: 5,
          ownerOnly: true,
          cattleFeedOnly: true,
        },
      ],
    },
    {
      titleKey: 'nav.reports',
      items: [
        {
          to: '/delivery-trips',
          labelKey: 'nav.deliveryTrips',
          icon: 'delivery-trips',
          cattleFeedOnly: true,
        },
        {
          to: '/reports',
          labelKey: 'nav.reports',
          icon: 'reports',
          cattleFeedOnly: true,
        },
      ],
    },
    {
      titleKey: 'nav.settings',
      items: [
        { to: '/staff', labelKey: 'nav.staff', icon: 'staff', ownerOnly: true },
        { to: '/backups', labelKey: 'nav.backups', icon: 'backups', ownerOnly: true },
        { to: '/audit', labelKey: 'nav.audit', icon: 'audit', ownerOnly: true },
        { to: '/settings', labelKey: 'nav.settings', icon: 'settings' },
      ],
    },
  ];

  return (
    <aside
      className={clsx(
        'flex-col text-workspace-ink',
        inDrawer
          ? 'flex max-h-[65dvh]'
          : 'sticky top-0 z-30 hidden h-dvh w-[12.5rem] shrink-0 border-r border-workspace-line md:flex xl:w-[14rem]',
      )}
      aria-label={inDrawer ? t('nav.more') : 'Sidebar Navigation'}
    >
      {/* Brand Header */}
      <div
        className={clsx(
          'flex min-h-16 items-center gap-2.5 border-b border-workspace-line px-3 xl:px-4',
        )}
      >
        <div
          className={clsx(
            'grid h-9 w-9 shrink-0 place-items-center rounded-full bg-workspace-accentSoft text-xs font-bold text-workspace-accent',
          )}
          aria-hidden="true"
        >
          RC
        </div>
        <div className="flex flex-col overflow-hidden">
          <span className="truncate text-sm font-bold tracking-tight text-slate-900">
            {t('common.appName')}
          </span>
          <span
            className="truncate text-xs text-workspace-muted"
            title={activeBusiness?.name}
          >
            {activeBusiness?.name ?? t('business.cattleFeed')}
          </span>
        </div>
      </div>

      {/* Nav List */}
      <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-4" role="navigation">
        {sections.map((section, idx) => {
          const visibleItems = section.items.filter((item) => {
            if (item.ownerOnly && !userIsOwner) return false;
            if (item.cattleFeedOnly && !isCattleFeed) return false;
            if (item.pvcOnly && !isPvc) return false;
            return true;
          });

          if (visibleItems.length === 0) return null;

          return (
            <div key={idx} className="space-y-1">
              {section.titleKey && (
                <div className="text-workspace-muted/80 px-3 text-[11px] font-semibold uppercase tracking-[0.06em]">
                  {t(section.titleKey)}
                </div>
              )}
              {visibleItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    clsx(
                      'flex min-h-touch items-center gap-2 rounded-full px-3 py-2 text-[13.5px] font-medium transition-colors',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                      isActive
                        ? 'bg-workspace-dark font-semibold text-white shadow-sm'
                        : 'text-workspace-muted hover:bg-white/90 hover:text-workspace-ink',
                    )
                  }
                >
                  {({ isActive }) => (
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={clsx(
                          'grid h-6 w-6 shrink-0 place-items-center',
                          isActive ? 'text-workspace-onDark' : 'text-workspace-muted',
                        )}
                        aria-hidden="true"
                      >
                        <NavIcon name={item.icon} size={16} />
                      </span>
                      <span className="truncate">{t(item.labelKey)}</span>
                    </div>
                  )}
                </NavLink>
              ))}
            </div>
          );
        })}
      </nav>

      {/* Footer Status & Download App */}
      <div className="space-y-2 border-t border-workspace-line p-3 text-xs text-workspace-muted">
        <DownloadAppActions compact />
        <div className="flex items-center gap-2 px-2 py-1">
          <span
            className={clsx(
              'h-2 w-2 rounded-full',
              isOnline ? 'bg-green-500' : 'bg-amber-500',
            )}
            aria-hidden="true"
          />
          <span>
            {isOnline ? t('shell.connectionOnline') : t('shell.connectionOffline')}
          </span>
        </div>
      </div>
    </aside>
  );
}

export default SidebarNav;
