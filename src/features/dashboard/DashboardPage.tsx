import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useBusiness } from '@/app/providers/BusinessProvider';
import { MetricCard } from '@/components/ui';
import { NavIcon } from '@/components/ui/NavIcon';
import { supabase } from '@/lib/supabase';
import { isOwner } from '@/lib/permissions';
import { formatDate } from '@/lib/dates';
import { dashboardService, type DashboardMetrics } from './dashboardService';

interface FeedAlertFollowUp {
  billId: string;
  billNumber: string;
  alertDate: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
}

const queueDestinations = {
  follow_up: '/reminders',
  feed_alert: '/material-alerts',
  birthday: '/reminders',
  delivery: '/delivery-trips',
};

const queueLabels = {
  follow_up: 'dashboard.followUp',
  feed_alert: 'nav.feedAlerts',
  birthday: 'dashboard.birthday',
  delivery: 'dashboard.dispatch',
};

const shortcutGroups: Array<{
  label: string;
  ownerOnly?: boolean;
  links: Array<{ label: string; to: string; ownerOnly?: boolean }>;
}> = [
  {
    label: 'dashboard.salesAndCustomers',
    links: [
      { label: 'payments.recordPayment', to: '/payments' },
      { label: 'nav.khateUtara', to: '/khate-utara' },
      { label: 'nav.bills', to: '/bills' },
      { label: 'nav.products', to: '/products' },
      { label: 'nav.customers', to: '/customers' },
      { label: 'nav.reminders', to: '/reminders' },
      { label: 'nav.feedAlerts', to: '/material-alerts' },
    ],
  },
  {
    label: 'dashboard.suppliersAndProfit',
    ownerOnly: true,
    links: [
      { label: 'nav.suppliers', to: '/suppliers' },
      { label: 'nav.purchaseOrders', to: '/purchase-orders' },
      { label: 'nav.supplierAccounts', to: '/supplier-accounts' },
      { label: 'nav.purchaseHistory', to: '/purchase-history' },
      { label: 'nav.expenses', to: '/expenses' },
      { label: 'nav.profitDashboard', to: '/profit-dashboard' },
    ],
  },
  {
    label: 'dashboard.operations',
    links: [
      { label: 'nav.deliveryTrips', to: '/delivery-trips' },
      { label: 'nav.messages', to: '/messages' },
      { label: 'nav.campaigns', to: '/campaigns' },
      { label: 'nav.reports', to: '/reports' },
      { label: 'nav.staff', to: '/staff', ownerOnly: true },
      { label: 'nav.settings', to: '/settings' },
    ],
  },
];

export function DashboardPage() {
  const { t, i18n } = useTranslation();
  const { activeBusiness, activeRole } = useBusiness();
  const userIsOwner = isOwner(activeRole ?? undefined);

  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [feedAlerts, setFeedAlerts] = useState<FeedAlertFollowUp[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const [feedAlertsLoaded, setFeedAlertsLoaded] = useState(false);
  const [alertsError, setAlertsError] = useState(false);
  const [completingAlerts, setCompletingAlerts] = useState<string[]>([]);
  const [alertActionErrors, setAlertActionErrors] = useState<string[]>([]);

  const loadMetrics = useCallback(async () => {
    setLoading(true);
    setError(false);
    setAlertsError(false);
    setFeedAlertsLoaded(false);
    try {
      const data = await dashboardService.getDashboardProjection(
        activeBusiness?.id || null,
        activeBusiness?.kind ?? 'cattle_feed',
      );
      setMetrics(data);

      if (activeBusiness?.id && activeBusiness.kind === 'cattle_feed') {
        const upcomingLimit = new Date(Date.now() + 3 * 86400000)
          .toISOString()
          .split('T')[0]!;
        const { data: alertBills, error: alertsLoadError } = await supabase
          .from('bills')
          .select(
            'id, bill_number, due_date, customer_id, customers(name, display_phone)',
          )
          .eq('business_id', activeBusiness.id)
          .neq('status', 'cancelled')
          .lte('due_date', upcomingLimit)
          .order('due_date', { ascending: true })
          .limit(10);

        if (alertsLoadError) {
          setAlertsError(true);
          setFeedAlerts([]);
          return;
        }

        const mapped: FeedAlertFollowUp[] = (
          (alertBills ?? []) as Array<{
            id: string;
            bill_number: string;
            due_date: string | null;
            customer_id: string;
            customers?: { name?: string; display_phone?: string } | null;
          }>
        )
          .filter((b) => Boolean(b.due_date))
          .map((b) => ({
            billId: b.id,
            billNumber: b.bill_number,
            alertDate: b.due_date!,
            customerId: b.customer_id,
            customerName: b.customers?.name ?? '',
            customerPhone: b.customers?.display_phone ?? '',
          }));
        setFeedAlerts(mapped);
        setFeedAlertsLoaded(true);
      } else {
        setFeedAlerts([]);
      }
    } catch (err) {
      console.error('Failed to load dashboard metrics:', err);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [activeBusiness?.id, activeBusiness?.kind]);

  useEffect(() => {
    void loadMetrics();
  }, [loadMetrics]);

  const locale = i18n.resolvedLanguage === 'mr' ? 'mr-IN' : 'en-IN';
  const money = (paise: number | undefined) =>
    paise === undefined
      ? '—'
      : (paise / 100).toLocaleString('en-IN', {
          style: 'currency',
          currency: 'INR',
          maximumFractionDigits: 0,
        });

  function describeQueueItem(item: DashboardMetrics['recentActionQueue'][number]) {
    switch (item.type) {
      case 'birthday':
        return {
          title: t('dashboard.birthdayTitle', { name: item.name }),
          subtitle: item.phone
            ? t('dashboard.birthdayDetail', { phone: item.phone })
            : '',
        };
      case 'delivery':
        return {
          title: t('dashboard.tripTitle', { number: item.tripNumber }),
          subtitle: item.area || t('dashboard.tripDetail'),
        };
      case 'follow_up':
        return {
          title: item.name,
          subtitle: t('dashboard.balanceDetail', { amount: money(item.amountPaise) }),
        };
      case 'feed_alert':
        return item;
    }
  }

  const summary = [
    { label: t('dashboard.activeCustomers'), value: metrics?.totalCustomersCount },
    {
      label: t('dashboard.scheduledDispatches'),
      value: metrics?.pendingDeliveryTripsCount,
    },
    {
      label: t('nav.feedAlerts'),
      value: feedAlertsLoaded ? feedAlerts.length : undefined,
    },
  ];

  async function completeAlert(billId: string) {
    setCompletingAlerts((ids) => [...ids, billId]);
    setAlertActionErrors((ids) => ids.filter((id) => id !== billId));
    try {
      const { error: updateError } = await supabase
        .from('bills')
        .update({ due_date: null })
        .eq('id', billId);
      if (updateError) throw updateError;
      setFeedAlerts((alerts) => alerts.filter((alert) => alert.billId !== billId));
    } catch {
      setAlertActionErrors((ids) => [...ids, billId]);
    } finally {
      setCompletingAlerts((ids) => ids.filter((id) => id !== billId));
    }
  }

  return (
    <div className="space-y-5 text-workspace-ink">
      <section className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-workspace-muted">
            {t('dashboard.workspace')}
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">
            {t('nav.dashboard')}
          </h1>
          {activeBusiness && (
            <p className="mt-1 text-sm text-workspace-muted">{activeBusiness.name}</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadMetrics()}
            className="workspace-button disabled:opacity-50"
          >
            <NavIcon name="refresh" size={14} className="text-workspace-muted" />{' '}
            {t('dashboard.refresh')}
          </button>
          <Link to="/bills/new" className="workspace-button workspace-button-primary">
            <NavIcon name="plus" size={15} /> {t('bills.createBill')}
          </Link>
        </div>
      </section>

      {metrics && !metrics.isBackupHealthy && metrics.backupWarning && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-950">
          <div>
            <p className="text-sm font-semibold">{t('dashboard.backupWarning')}</p>
            <p className="text-sm">{metrics.backupWarning}</p>
          </div>
          {userIsOwner && (
            <Link to="/backups" className="workspace-button">
              {t('nav.backups')}
            </Link>
          )}
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          {t('dashboard.loadError')}
        </p>
      )}

      <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
        <MetricCard
          label={t('dashboard.totalOutstanding')}
          value={money(metrics?.totalOutstandingPaise)}
          loading={loading}
          subtitle={
            metrics
              ? t('dashboard.debtorCount', { count: metrics.dueFollowUpsCount })
              : undefined
          }
        />
        <MetricCard
          label={t('dashboard.todaysCollection')}
          value={money(metrics?.todaysCollectionsPaise)}
          loading={loading}
          subtitle={
            metrics
              ? t('dashboard.paymentCount', { count: metrics.todaysPaymentsCount })
              : undefined
          }
        />
        <MetricCard
          label={t('dashboard.todaysSales')}
          value={money(metrics?.todaysSalesPaise)}
          loading={loading}
          subtitle={
            metrics
              ? t('dashboard.billCount', { count: metrics.todaysBillsCount })
              : undefined
          }
        />
        <MetricCard
          label={t('dashboard.dueFollowUps')}
          value={String(metrics?.dueFollowUpsCount ?? '—')}
          loading={loading}
          subtitle={
            metrics
              ? t('dashboard.birthdayCount', { count: metrics.todaysBirthdaysCount })
              : undefined
          }
        />
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <section
          aria-labelledby="dashboard-feed-alerts"
          className="workspace-panel min-w-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 id="dashboard-feed-alerts" className="text-lg font-semibold">
                {t('nav.feedAlerts')}
              </h2>
              <p className="mt-0.5 text-sm text-workspace-muted">
                {t('dashboard.feedDescription')}
              </p>
            </div>
            <Link to="/material-alerts" className="workspace-button">
              {t('dashboard.allFeedAlerts')}{' '}
              <NavIcon name="arrow-up-right" size={14} className="text-workspace-muted" />
            </Link>
          </div>
          {alertsError && (
            <p role="alert" className="mt-4 text-sm text-red-700">
              {t('dashboard.alertsError')}
            </p>
          )}
          {loading ? (
            <p
              role="status"
              className="mt-4 rounded-xl bg-workspace-canvas p-4 text-sm text-workspace-muted"
            >
              {t('common.loading')}
            </p>
          ) : feedAlerts.length > 0 ? (
            <ul className="mt-4 divide-y divide-workspace-line border-y border-workspace-line">
              {feedAlerts.map((alert) => {
                const digits = alert.customerPhone.replace(/\D/g, '').slice(-10);
                const whatsAppText = t('dashboard.feedMessage', {
                  name: alert.customerName,
                });
                const confirming = completingAlerts.includes(alert.billId);
                return (
                  <li key={alert.billId} className="py-2">
                    <div className="flex flex-wrap items-center justify-between gap-x-3">
                      <Link
                        to={`/customers/${alert.customerId}`}
                        className="flex min-h-touch items-center gap-2.5 rounded-lg hover:underline"
                      >
                        <span
                          aria-hidden="true"
                          className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-workspace-accentSoft text-sm font-semibold text-workspace-accent"
                        >
                          {alert.customerName.trim().charAt(0).toLocaleUpperCase() || '•'}
                        </span>
                        <span className="min-w-0">
                          <span className="block break-words text-sm font-semibold">
                            {alert.customerName || t('dashboard.customer')}
                          </span>
                          <span className="block text-xs text-workspace-muted">
                            {t('dashboard.alertDetail', {
                              date: formatDate(alert.alertDate, locale),
                              bill: alert.billNumber,
                            })}
                          </span>
                        </span>
                      </Link>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {digits.length === 10 && (
                          <a
                            href={`https://wa.me/91${digits}?text=${encodeURIComponent(whatsAppText)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="workspace-button workspace-button-accent"
                          >
                            {t('dashboard.whatsAppFollowUp')}
                          </a>
                        )}
                        <button
                          type="button"
                          disabled={confirming || loading}
                          className="workspace-button disabled:opacity-50"
                          onClick={() => void completeAlert(alert.billId)}
                        >
                          {confirming ? t('common.saving') : t('dashboard.done')}
                        </button>
                      </div>
                    </div>
                    {alertActionErrors.includes(alert.billId) && (
                      <p role="alert" className="mt-1 text-sm text-red-700">
                        {t('dashboard.completeAlertError')}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : feedAlertsLoaded && !alertsError ? (
            <p className="mt-4 rounded-xl bg-workspace-canvas p-4 text-sm text-workspace-muted">
              {t('dashboard.noFeedAlerts')}
            </p>
          ) : null}
        </section>

        <div className="space-y-4">
          <section className="workspace-panel" aria-labelledby="dashboard-summary">
            <h2 id="dashboard-summary" className="text-lg font-semibold">
              {t('dashboard.financialSummary')}
            </h2>
            <dl className="mt-2 divide-y divide-workspace-line">
              {summary.map(({ label, value }) => (
                <div
                  key={label}
                  className="flex items-baseline justify-between gap-3 py-2.5"
                >
                  <dt className="text-sm text-workspace-muted">{label}</dt>
                  <dd className="text-lg font-semibold tabular-nums">
                    {loading ? '—' : (value ?? '—')}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          <section
            className="rounded-[1.25rem] bg-workspace-dark p-4 text-white sm:p-5"
            aria-labelledby="dashboard-queue"
          >
            <h2 id="dashboard-queue" className="text-lg font-semibold">
              {t('dashboard.todaysQueue')}
            </h2>
            {loading ? (
              <p role="status" className="my-4 text-sm text-workspace-onDark">
                {t('common.loading')}
              </p>
            ) : !metrics?.recentActionQueue.length ? (
              <p className="my-4 text-sm text-workspace-onDark">
                {t(error ? 'dashboard.noData' : 'dashboard.noActions')}
              </p>
            ) : (
              <ul className="my-3 space-y-2">
                {metrics.recentActionQueue.map((item) => {
                  const { title, subtitle } = describeQueueItem(item);
                  return (
                    <li key={item.id}>
                      <Link
                        to={queueDestinations[item.type]}
                        className="flex min-h-touch items-center justify-between gap-2 rounded-xl bg-white/10 px-3 py-2 hover:bg-white/15"
                      >
                        <span className="min-w-0 break-words">
                          <span className="block text-sm font-medium">{title}</span>
                          {subtitle && (
                            <span className="block text-xs text-workspace-onDark">
                              {subtitle}
                            </span>
                          )}
                        </span>
                        <span className="shrink-0 text-xs font-semibold text-workspace-onDark">
                          {t(queueLabels[item.type])}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
            <Link to="/reminders" className="workspace-button w-full text-workspace-ink">
              {t('dashboard.openReminders')}{' '}
              <NavIcon name="arrow-up-right" size={14} className="text-workspace-muted" />
            </Link>
          </section>
        </div>

        <section
          className="workspace-panel xl:col-span-2"
          aria-labelledby="dashboard-shortcuts"
        >
          <h2 id="dashboard-shortcuts" className="text-lg font-semibold">
            {t('dashboard.quickActions')}
          </h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {shortcutGroups
              .filter((group) => !group.ownerOnly || userIsOwner)
              .map((group) => (
                <div key={group.label}>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.06em] text-workspace-muted">
                    {t(group.label)}
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {group.links
                      .filter((link) => !link.ownerOnly || userIsOwner)
                      .map((link) => (
                        <Link key={link.to} to={link.to} className="workspace-button">
                          {t(link.label)}{' '}
                          <NavIcon
                            name="arrow-up-right"
                            size={13}
                            className="text-workspace-muted"
                          />
                        </Link>
                      ))}
                  </div>
                </div>
              ))}
          </div>
        </section>
      </div>
    </div>
  );
}
