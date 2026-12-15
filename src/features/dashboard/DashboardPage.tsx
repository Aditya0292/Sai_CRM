/**
 * DashboardPage — Rushi CRM platform authoritative executive dashboard.
 *
 * Rules:
 * - Strictly derives monetary totals from non-cancelled bills and payment records.
 * - Distinctly surfaces Sales vs Collections.
 * - Multi-business scope support (Cattle Feed & PVC).
 * - Action queues for follow-ups, birthdays, and delivery dispatches.
 * - Displays backup health and operational warnings.
 */

import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useBusiness } from '@/app/providers/BusinessProvider';
import { MetricCard } from '@/components/ui';
import { supabase } from '@/lib/supabase';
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

export function DashboardPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { activeBusiness } = useBusiness();

  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [feedAlerts, setFeedAlerts] = useState<FeedAlertFollowUp[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isPvc = activeBusiness?.kind === 'pvc';

  const loadMetrics = useCallback(async () => {
    setLoading(true);
    setError(null);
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
        const { data: alertBills } = await supabase
          .from('bills')
          .select(
            'id, bill_number, due_date, customer_id, customers(name, display_phone)',
          )
          .eq('business_id', activeBusiness.id)
          .neq('status', 'cancelled')
          .lte('due_date', upcomingLimit)
          .order('due_date', { ascending: true })
          .limit(10);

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
            customerName: b.customers?.name ?? 'Customer',
            customerPhone: b.customers?.display_phone ?? '',
          }));
        setFeedAlerts(mapped);
      } else {
        setFeedAlerts([]);
      }
    } catch (err) {
      console.error('Failed to load dashboard metrics:', err);
      setError('Unable to load authoritative metrics from server.');
    } finally {
      setLoading(false);
    }
  }, [activeBusiness?.id, activeBusiness?.kind]);

  useEffect(() => {
    void loadMetrics();
  }, [loadMetrics]);

  return (
    <div className="space-y-6">
      {/* Page Title & Scope (Distinct Business Theme Banner) */}
      <div
        className={`flex flex-col gap-2 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
          isPvc
            ? 'border-cyan-200 bg-gradient-to-r from-cyan-50 via-sky-50 to-white'
            : 'border-emerald-200 bg-gradient-to-r from-emerald-50 via-teal-50 to-white'
        }`}
      >
        <div>
          <div className="flex items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                isPvc ? 'bg-cyan-600 text-white' : 'bg-emerald-600 text-white'
              }`}
            >
              {isPvc ? '🔧 PVC & Pipes Workspace' : '🌾 Cattle Feed Workspace'}
            </span>
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
            {t('nav.dashboard', 'Executive Dashboard')} / मुख्य नियंत्रण कक्ष
          </h1>
          <p className="text-sm text-slate-600">
            {activeBusiness
              ? `${activeBusiness.name} (${isPvc ? 'PVC & Irrigation — Non-Billing Catalogue' : 'Cattle Feed — Billing & Ledger'})`
              : 'Isolated Business Scope'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            void loadMetrics();
          }}
          className={`self-start rounded-lg border bg-white px-3 py-1.5 text-xs font-semibold shadow-sm sm:self-auto ${
            isPvc
              ? 'border-cyan-200 text-cyan-700 hover:bg-cyan-50'
              : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
          }`}
        >
          ↻ Refresh Snapshot
        </button>
      </div>

      {/* Backup Health Warning Banner */}
      {metrics && !metrics.isBackupHealthy && metrics.backupWarning && (
        <div className="flex items-center justify-between rounded-lg border border-amber-300 bg-amber-50 p-4">
          <div className="flex items-center gap-3">
            <span className="text-xl">⚠️</span>
            <div>
              <span className="text-sm font-bold text-amber-900">Backup Warning:</span>
              <p className="text-xs text-amber-800">{metrics.backupWarning}</p>
            </div>
          </div>
          <button
            onClick={() => navigate('/backups')}
            className="rounded bg-amber-600 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-700"
          >
            Manage Backups
          </button>
        </div>
      )}

      {error && (
        <div className="rounded border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Row 1: Primary Business-Specific Metric Cards */}
      {isPvc ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label="PVC Customers / ग्राहक"
            value={metrics ? String(metrics.totalCustomersCount) : '—'}
            subtitle="Registered PVC & contractor accounts"
            icon="👥"
            loading={loading}
          />
          <MetricCard
            label="PVC Catalogue Items / पाईप आयटम"
            value={metrics ? String(metrics.pvcItemsCount) : '—'}
            subtitle="Indexed pipes & fittings"
            icon="🔍"
            loading={loading}
          />
          <MetricCard
            label="Connected Brands / ब्रँड"
            value={metrics ? String(metrics.pvcBrandsCount) : '—'}
            subtitle="Active PVC market brands"
            icon="✨"
            loading={loading}
          />
          <MetricCard
            label="Today's Birthdays / वाढदिवस"
            value={metrics ? String(metrics.todaysBirthdaysCount) : '—'}
            subtitle="Customer greeting reminders"
            icon="🎂"
            loading={loading}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label="Total Outstanding / एकूण बाकी"
            value={
              metrics
                ? `₹${(metrics.totalOutstandingPaise / 100).toLocaleString('en-IN', {
                    maximumFractionDigits: 0,
                  })}`
                : '—'
            }
            subtitle={
              metrics
                ? `${metrics.dueFollowUpsCount} debtor customers`
                : 'Awaiting ledger calculation'
            }
            icon="💳"
            loading={loading}
          />
          <MetricCard
            label="Today's Collections / आजची जमा"
            value={
              metrics
                ? `₹${(metrics.todaysCollectionsPaise / 100).toLocaleString('en-IN', {
                    maximumFractionDigits: 0,
                  })}`
                : '—'
            }
            subtitle={
              metrics
                ? `${metrics.todaysPaymentsCount} recorded payments`
                : 'Awaiting payment ledger'
            }
            icon="💰"
            loading={loading}
          />
          <MetricCard
            label="Today's Sales / आजची विक्री"
            value={
              metrics
                ? `₹${(metrics.todaysSalesPaise / 100).toLocaleString('en-IN', {
                    maximumFractionDigits: 0,
                  })}`
                : '—'
            }
            subtitle={
              metrics
                ? `${metrics.todaysBillsCount} active bills issued`
                : 'Awaiting commercial bills'
            }
            icon="📈"
            loading={loading}
          />
          <MetricCard
            label="Follow-Up Queue / स्मरणपत्रे"
            value={metrics ? String(metrics.dueFollowUpsCount) : '—'}
            subtitle={
              metrics?.todaysBirthdaysCount
                ? `Includes ${metrics.todaysBirthdaysCount} birthdays today`
                : 'Pending debtor follow-ups'
            }
            icon="⏰"
            loading={loading}
          />
        </div>
      )}

      {/* Feed Alert / Low-Stock Customer Follow-Up Notifications */}
      {!isPvc && feedAlerts.length > 0 && (
        <div className="rounded-card border border-amber-300 bg-amber-50/70 p-4 shadow-card">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-amber-950">
                🌾 Feed Alert &amp; Low-Stock Follow-Up Notifications ({feedAlerts.length}
                )
              </h2>
              <p className="text-xs text-amber-800">
                Customers whose cattle feed may be running low — follow up to check stock
                and take a new order.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {feedAlerts.map((alert) => {
              const digits = alert.customerPhone.replace(/\D/g, '').slice(-10);
              const waMsg = `नमस्कार ${alert.customerName} जी, श्री महालक्ष्मी ॲग्रो एजन्सीज कडून चौकशी — आपले पशुखाद्य संपत आले असेल तर कृपया कळवावे, नवीन ऑर्डर पाठवता येईल.`;
              return (
                <div
                  key={alert.billId}
                  className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-white px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => navigate(`/customers/${alert.customerId}`)}
                      className="truncate text-sm font-semibold text-slate-900 hover:text-brand-600"
                    >
                      {alert.customerName}
                    </button>
                    <p className="text-xs text-slate-500">
                      Alert: {formatDate(alert.alertDate)} · Bill {alert.billNumber}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {digits.length === 10 && (
                      <a
                        href={`https://wa.me/91${digits}?text=${encodeURIComponent(waMsg)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        💬 Follow Up
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        void supabase
                          .from('bills')
                          .update({ due_date: null })
                          .eq('id', alert.billId)
                          .then(() => {
                            setFeedAlerts((prev) =>
                              prev.filter((a) => a.billId !== alert.billId),
                            );
                          });
                      }}
                      className="rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                    >
                      ✓ Done
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Grid: Overview & Action Queue */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left 2 Cols: Financial & Delivery Highlights */}
        <div className="space-y-6 lg:col-span-2">
          {/* Quick Shortcuts (Business-Aware) */}
          {activeBusiness?.kind === 'pvc' ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <button
                type="button"
                onClick={() => navigate('/item-search')}
                className="rounded-lg border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-blue-500"
              >
                <span className="text-xl">🔍</span>
                <div className="mt-2 text-sm font-semibold text-slate-800">
                  PVC Item Search
                </div>
                <span className="text-xs text-slate-400">पाईप व आयटम शोध</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/brands')}
                className="rounded-lg border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-blue-500"
              >
                <span className="text-xl">✨</span>
                <div className="mt-2 text-sm font-semibold text-slate-800">
                  PVC Brands
                </div>
                <span className="text-xs text-slate-400">ब्रँड डिरेक्टरी</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/posters')}
                className="rounded-lg border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-blue-500"
              >
                <span className="text-xl">🎨</span>
                <div className="mt-2 text-sm font-semibold text-slate-800">
                  Poster Designer
                </div>
                <span className="text-xs text-slate-400">पोस्टर बनवा</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/digital-cards')}
                className="rounded-lg border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-blue-500"
              >
                <span className="text-xl">📇</span>
                <div className="mt-2 text-sm font-semibold text-slate-800">
                  Digital Card
                </div>
                <span className="text-xs text-slate-400">डिजिटल व्हिजिटिंग कार्ड</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <button
                type="button"
                onClick={() => navigate('/bills/new')}
                className="rounded-lg border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-blue-500"
              >
                <span className="text-xl">🧾</span>
                <div className="mt-2 text-sm font-semibold text-slate-800">New Bill</div>
                <span className="text-xs text-slate-400">नवीन बिल बनवा</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/payments')}
                className="rounded-lg border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-blue-500"
              >
                <span className="text-xl">💵</span>
                <div className="mt-2 text-sm font-semibold text-slate-800">
                  Record Payment
                </div>
                <span className="text-xs text-slate-400">पैसे जमा करा</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/khate-utara')}
                className="rounded-lg border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-blue-500"
              >
                <span className="text-xl">📑</span>
                <div className="mt-2 text-sm font-semibold text-slate-800">
                  Khate Utara
                </div>
                <span className="text-xs text-slate-400">खाते उतारा</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/delivery-trips')}
                className="rounded-lg border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-blue-500"
              >
                <span className="text-xl">🚚</span>
                <div className="mt-2 text-sm font-semibold text-slate-800">
                  Delivery Trips
                </div>
                <span className="text-xs text-slate-400">डिलिव्हरी फेऱ्या</span>
              </button>
            </div>
          )}

          {/* Owner Daily Workflow Pipeline (Strictly Separated per Business) */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                {isPvc
                  ? 'PVC & Marketing Pipeline / पीव्हीसी कामकाज'
                  : 'Cattle Feed Pipeline / पशुखाद्य कामकाज'}
              </h2>
              <span className="text-[11px] text-slate-400">1-Click Workspace</span>
            </div>

            {isPvc ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-cyan-700">
                    Catalogue &amp; Branding
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: 'PVC Search', to: '/item-search' },
                      { label: 'Brands', to: '/brands' },
                      { label: 'Posters', to: '/posters' },
                      { label: 'Digital Card', to: '/digital-cards' },
                    ].map((link) => (
                      <button
                        key={link.to}
                        type="button"
                        onClick={() => navigate(link.to)}
                        className="rounded-md border border-cyan-200 bg-cyan-50/60 px-2.5 py-1 text-xs font-medium text-cyan-800 transition hover:border-cyan-400 hover:bg-cyan-100"
                      >
                        {link.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-cyan-700">
                    Customers, Outreach &amp; Team
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: 'Customers', to: '/customers' },
                      { label: 'Groups', to: '/groups' },
                      { label: 'Reminders', to: '/reminders' },
                      { label: 'Messages', to: '/messages' },
                      { label: 'Campaigns', to: '/campaigns' },
                      { label: 'Staff', to: '/staff' },
                      { label: 'Settings', to: '/settings' },
                    ].map((link) => (
                      <button
                        key={link.to}
                        type="button"
                        onClick={() => navigate(link.to)}
                        className="rounded-md border border-cyan-200 bg-cyan-50/60 px-2.5 py-1 text-xs font-medium text-cyan-800 transition hover:border-cyan-400 hover:bg-cyan-100"
                      >
                        {link.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                    Sales &amp; Customers
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: 'Bills', to: '/bills' },
                      { label: 'Products', to: '/products' },
                      { label: 'Customers', to: '/customers' },
                      { label: 'Reminders', to: '/reminders' },
                      { label: 'Feed Alerts', to: '/material-alerts' },
                    ].map((link) => (
                      <button
                        key={link.to}
                        type="button"
                        onClick={() => navigate(link.to)}
                        className="rounded-md border border-emerald-200 bg-emerald-50/60 px-2.5 py-1 text-xs font-medium text-emerald-800 transition hover:border-emerald-400 hover:bg-emerald-100"
                      >
                        {link.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                    Suppliers &amp; Profit
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: 'Suppliers', to: '/suppliers' },
                      { label: 'Purchase Orders', to: '/purchase-orders' },
                      { label: 'Company Accounts', to: '/supplier-accounts' },
                      { label: 'Purchase History', to: '/purchase-history' },
                      { label: 'Expenses', to: '/expenses' },
                      { label: 'Profit', to: '/profit-dashboard' },
                    ].map((link) => (
                      <button
                        key={link.to}
                        type="button"
                        onClick={() => navigate(link.to)}
                        className="rounded-md border border-emerald-200 bg-emerald-50/60 px-2.5 py-1 text-xs font-medium text-emerald-800 transition hover:border-emerald-400 hover:bg-emerald-100"
                      >
                        {link.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                    Outreach, Trips &amp; Team
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: 'Messages', to: '/messages' },
                      { label: 'Campaigns', to: '/campaigns' },
                      { label: 'Delivery Trips', to: '/delivery-trips' },
                      { label: 'Reports', to: '/reports' },
                      { label: 'Staff', to: '/staff' },
                      { label: 'Settings', to: '/settings' },
                    ].map((link) => (
                      <button
                        key={link.to}
                        type="button"
                        onClick={() => navigate(link.to)}
                        className="rounded-md border border-emerald-200 bg-emerald-50/60 px-2.5 py-1 text-xs font-medium text-emerald-800 transition hover:border-emerald-400 hover:bg-emerald-100"
                      >
                        {link.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Business-Specific Summary Card */}
          {isPvc ? (
            <div className="rounded-lg border border-cyan-200 bg-white p-6 shadow-sm">
              <h2 className="mb-2 text-base font-semibold text-slate-900">
                PVC &amp; Irrigation Catalogue Summary
              </h2>
              <p className="mb-4 text-xs text-slate-500">
                Dedicated PVC marketing, pipe/fitting item search, brand directory, and
                digital visiting card workspace. Strictly separated from Cattle Feed
                billing.
              </p>

              <div className="grid grid-cols-1 gap-4 border-t pt-2 sm:grid-cols-3">
                <div>
                  <span className="text-xs font-semibold uppercase text-slate-400">
                    PVC Customers
                  </span>
                  <p className="mt-1 text-xl font-bold text-cyan-900">
                    {metrics?.totalCustomersCount ?? 0}
                  </p>
                </div>
                <div>
                  <span className="text-xs font-semibold uppercase text-slate-400">
                    Catalogue Items
                  </span>
                  <p className="mt-1 text-xl font-bold text-cyan-900">
                    {metrics?.pvcItemsCount ?? 0}
                  </p>
                </div>
                <div>
                  <span className="text-xs font-semibold uppercase text-slate-400">
                    Connected Brands
                  </span>
                  <p className="mt-1 text-xl font-bold text-cyan-900">
                    {metrics?.pvcBrandsCount ?? 0}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-emerald-200 bg-white p-6 shadow-sm">
              <h2 className="mb-2 text-base font-semibold text-slate-900">
                Financial Status &amp; Business Summary
              </h2>
              <p className="mb-4 text-xs text-slate-500">
                All financial figures are strictly calculated in integer paise and
                reconciled against authoritative Cattle Feed ledgers. Cancelled bills are
                fully excluded from active sales.
              </p>

              <div className="grid grid-cols-1 gap-4 border-t pt-2 sm:grid-cols-3">
                <div>
                  <span className="text-xs font-semibold uppercase text-slate-400">
                    Active Customers
                  </span>
                  <p className="mt-1 text-xl font-bold text-slate-800">
                    {metrics?.totalCustomersCount ?? 0}
                  </p>
                </div>
                <div>
                  <span className="text-xs font-semibold uppercase text-slate-400">
                    Scheduled Dispatches
                  </span>
                  <p className="mt-1 text-xl font-bold text-slate-800">
                    {metrics?.pendingDeliveryTripsCount ?? 0}
                  </p>
                </div>
                <div>
                  <span className="text-xs font-semibold uppercase text-slate-400">
                    Feed Finish Alerts
                  </span>
                  <p className="mt-1 text-xl font-bold text-slate-800">
                    {metrics?.feedFinishAlertsCount ?? 0}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Col: Today's Action Queue */}
        <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
          <div>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Today&apos;s Action Queue / आजची कामे
              </h2>
              <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-800">
                {metrics?.recentActionQueue.length ?? 0}
              </span>
            </div>

            {loading ? (
              <div className="py-12 text-center text-xs text-slate-400">
                Loading action queue...
              </div>
            ) : !metrics?.recentActionQueue.length ? (
              <div className="py-12 text-center text-xs text-slate-400">
                No immediate actions pending today. All tasks up to date!
              </div>
            ) : (
              <div className="space-y-3">
                {metrics.recentActionQueue.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      navigate(
                        item.type === 'delivery'
                          ? '/delivery-trips'
                          : item.type === 'feed_alert'
                            ? '/material-alerts'
                            : '/reminders',
                      )
                    }
                    className="flex w-full items-center justify-between rounded border border-slate-100 bg-slate-50 p-3 text-left transition hover:border-blue-300 hover:bg-slate-100"
                  >
                    <div>
                      <div className="text-xs font-semibold text-slate-800">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-slate-500">{item.subtitle}</div>
                    </div>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                        item.badgeColor === 'purple'
                          ? 'bg-purple-100 text-purple-800'
                          : item.badgeColor === 'amber'
                            ? 'bg-amber-100 text-amber-800'
                            : item.badgeColor === 'emerald'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-blue-100 text-blue-800'
                      }`}
                    >
                      {item.badgeText}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="mt-4 border-t pt-4">
            <button
              onClick={() => navigate('/reminders')}
              className="w-full text-center text-xs font-semibold text-blue-600 hover:text-blue-800"
            >
              Open Full Reminder Queue →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
