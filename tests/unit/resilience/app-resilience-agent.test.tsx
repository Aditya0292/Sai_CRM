/**
 * Full-Application Resilience Testing Agent
 *
 * Systematically mounts EVERY route in Rushi CRM under 5 chaos/network conditions:
 * 1. healthy: Valid 200 JSON responses
 * 2. offline: navigator.onLine = false & fetch rejects with TypeError('Failed to fetch')
 * 3. server-500: HTTP 502/500 with non-JSON HTML body (simulating proxy/backend down)
 * 4. postgrest-400: HTTP 400 PostgREST schema/query error
 * 5. latency-timeout: Delayed response followed by AbortError
 *
 * For every route x condition, the agent asserts:
 * - Zero uncaught render errors (component tree does not crash)
 * - Zero unhandled promise rejections
 * - Loading indicators settle (no permanent/infinite loading spinner)
 * - Non-empty rendered DOM inside the app
 */

import React from 'react';
import { render, cleanup, act, waitFor, screen } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/app/providers/AuthProvider';
import { BusinessProvider } from '@/app/providers/BusinessProvider';
import { ConnectionProvider } from '@/app/providers/ConnectionProvider';
import { LocaleProvider } from '@/app/providers/LocaleProvider';
import { ToastProvider, ErrorBoundary } from '@/components/ui';
import { ProtectedRoute } from '@/app/route-guards/ProtectedRoute';
import { AccessDenied } from '@/app/route-guards/AccessDenied';
import { AppShell } from '@/components/layout/AppShell';
import { supabase } from '@/lib/supabase';
import '@/lib/i18n';

import { LoginPage } from '@/features/auth';
import { DashboardPage } from '@/features/dashboard';
import { CustomerListPage, CustomerDetailPage } from '@/features/customers';
import { GroupsPage } from '@/features/customer-groups';
import { ImportPage } from '@/features/imports';
import {
  PublicQrRegistrationPage,
  QrRegistrationsListPage,
} from '@/features/qr-registration';
import { BillListPage, BillDetailPage, CreateBillPage } from '@/features/billing';
import { PaymentListPage } from '@/features/payments';
import { KhateUtaraPage } from '@/features/account-statements';
import { ProductListPage } from '@/features/products';
import { SupplierListPage } from '@/features/suppliers';
import {
  PurchaseOrderListPage,
  CreatePurchaseOrderPage,
  PurchaseOrderDetailPage,
} from '@/features/purchase-orders';
import { SupplierAccountPage } from '@/features/supplier-accounts';
import { PurchaseHistoryPage } from '@/features/purchase-history';
import { ExpenseListPage } from '@/features/expenses';
import { ProfitDashboardPage } from '@/features/profitability';
import { PosterGeneratorPage } from '@/features/posters';
import { RemindersPage } from '@/features/reminders';
import { MessagingHubPage } from '@/features/messaging';
import { MaterialAlertsPage } from '@/features/material-alerts';
import { DeliveryTripsPage } from '@/features/delivery-trips';
import { CampaignListPage, CreateCampaignPage } from '@/features/broadcasts';
import { PvcCataloguePage } from '@/features/pvc-catalogue';
import { BrandDirectoryPage } from '@/features/brands';
import { DigitalCardEditorPage, PublicDigitalCardPage } from '@/features/digital-cards';
import { ReportsPage } from '@/features/reports';
import { BackupManagerPage } from '@/features/backups';
import { AuditLogPage } from '@/features/audit';
import { StaffManagementPage } from '@/features/staff';
import { SettingsPage } from '@/features/settings';

type ChaosMode =
  'healthy' | 'offline' | 'server-500' | 'postgrest-400' | 'latency-timeout';

interface RouteSpec {
  path: string;
  name: string;
  isPublic?: boolean;
  element: React.ReactElement;
}

const ALL_ROUTES: RouteSpec[] = [
  // Public routes
  { path: '/login', name: 'LoginPage', isPublic: true, element: <LoginPage /> },
  {
    path: '/access-denied',
    name: 'AccessDenied',
    isPublic: true,
    element: <AccessDenied />,
  },
  {
    path: '/qr-register',
    name: 'PublicQrRegistrationPage',
    isPublic: true,
    element: <PublicQrRegistrationPage />,
  },
  {
    path: '/qr-register/10000000-0000-0000-0000-000000000001',
    name: 'PublicQrRegistrationPageWithId',
    isPublic: true,
    element: <PublicQrRegistrationPage />,
  },
  {
    path: '/card/rushi-pvc',
    name: 'PublicDigitalCardPage',
    isPublic: true,
    element: <PublicDigitalCardPage />,
  },

  // Protected routes
  { path: '/', name: 'DashboardPage', element: <DashboardPage /> },
  { path: '/customers', name: 'CustomerListPage', element: <CustomerListPage /> },
  {
    path: '/customers/cust-1',
    name: 'CustomerDetailPage',
    element: <CustomerDetailPage />,
  },
  { path: '/groups', name: 'GroupsPage', element: <GroupsPage /> },
  { path: '/imports', name: 'ImportPage', element: <ImportPage /> },
  {
    path: '/qr-registrations',
    name: 'QrRegistrationsListPage',
    element: <QrRegistrationsListPage />,
  },
  { path: '/bills', name: 'BillListPage', element: <BillListPage /> },
  { path: '/bills/new', name: 'CreateBillPage', element: <CreateBillPage /> },
  { path: '/bills/bill-1', name: 'BillDetailPage', element: <BillDetailPage /> },
  { path: '/payments', name: 'PaymentListPage', element: <PaymentListPage /> },
  { path: '/khate-utara', name: 'KhateUtaraPage', element: <KhateUtaraPage /> },
  { path: '/products', name: 'ProductListPage', element: <ProductListPage /> },
  { path: '/reminders', name: 'RemindersPage', element: <RemindersPage /> },
  { path: '/messages', name: 'MessagingHubPage', element: <MessagingHubPage /> },
  {
    path: '/material-alerts',
    name: 'MaterialAlertsPage',
    element: <MaterialAlertsPage />,
  },
  { path: '/campaigns', name: 'CampaignListPage', element: <CampaignListPage /> },
  { path: '/campaigns/new', name: 'CreateCampaignPage', element: <CreateCampaignPage /> },
  { path: '/suppliers', name: 'SupplierListPage', element: <SupplierListPage /> },
  {
    path: '/purchase-orders',
    name: 'PurchaseOrderListPage',
    element: <PurchaseOrderListPage />,
  },
  {
    path: '/purchase-orders/new',
    name: 'CreatePurchaseOrderPage',
    element: <CreatePurchaseOrderPage />,
  },
  {
    path: '/purchase-orders/po-1',
    name: 'PurchaseOrderDetailPage',
    element: <PurchaseOrderDetailPage />,
  },
  {
    path: '/supplier-accounts',
    name: 'SupplierAccountPage',
    element: <SupplierAccountPage />,
  },
  {
    path: '/purchase-history',
    name: 'PurchaseHistoryPage',
    element: <PurchaseHistoryPage />,
  },
  { path: '/expenses', name: 'ExpenseListPage', element: <ExpenseListPage /> },
  {
    path: '/profit-dashboard',
    name: 'ProfitDashboardPage',
    element: <ProfitDashboardPage />,
  },
  { path: '/item-search', name: 'PvcCatalogueItemSearch', element: <PvcCataloguePage /> },
  { path: '/pvc-catalogue', name: 'PvcCataloguePage', element: <PvcCataloguePage /> },
  { path: '/posters', name: 'PosterGeneratorPage', element: <PosterGeneratorPage /> },
  {
    path: '/digital-cards',
    name: 'DigitalCardEditorPage',
    element: <DigitalCardEditorPage />,
  },
  { path: '/brands', name: 'BrandDirectoryPage', element: <BrandDirectoryPage /> },
  { path: '/delivery-trips', name: 'DeliveryTripsPage', element: <DeliveryTripsPage /> },
  { path: '/reports', name: 'ReportsPage', element: <ReportsPage /> },
  { path: '/backups', name: 'BackupManagerPage', element: <BackupManagerPage /> },
  { path: '/audit', name: 'AuditLogPage', element: <AuditLogPage /> },
  { path: '/staff', name: 'StaffManagementPage', element: <StaffManagementPage /> },
  { path: '/settings', name: 'SettingsPage', element: <SettingsPage /> },
];

function createChaosFetch(mode: ChaosMode) {
  return vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      const headers = new Headers(
        init?.headers || (input instanceof Request ? input.headers : undefined),
      );
      const accept = headers.get('accept') || '';
      const isSingle = accept.includes('vnd.pgrst.object+json');

      if (mode === 'offline') {
        throw new TypeError('Failed to fetch');
      }

      if (mode === 'latency-timeout') {
        await new Promise((r) => setTimeout(r, 20));
        throw new DOMException('The operation was aborted due to timeout', 'AbortError');
      }

      if (mode === 'server-500') {
        return new Response('<html><body>502 Bad Gateway</body></html>', {
          status: 502,
          headers: { 'Content-Type': 'text/html' },
        });
      }

      if (mode === 'postgrest-400') {
        return new Response(
          JSON.stringify({
            code: '42703',
            message: 'column "test" does not exist',
            details: null,
            hint: null,
          }),
          {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
          },
        );
      }

      // Healthy mode
      if (url.includes('/rest/v1/businesses')) {
        const biz = [
          {
            id: '10000000-0000-0000-0000-000000000001',
            kind: 'cattle_feed',
            name: 'Rushi Cattle Feed',
            timezone: 'Asia/Kolkata',
            created_at: '2026-01-01T00:00:00Z',
            updated_at: '2026-01-01T00:00:00Z',
          },
        ];
        return new Response(JSON.stringify(isSingle ? biz[0] : biz), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (url.includes('/rest/v1/business_memberships')) {
        const mem = [
          {
            id: '20000000-0000-0000-0000-000000000001',
            business_id: '10000000-0000-0000-0000-000000000001',
            user_id: '00000000-0000-0000-0000-000000000001',
            role: 'owner',
            is_active: true,
            created_at: '2026-01-01T00:00:00Z',
            updated_at: '2026-01-01T00:00:00Z',
          },
        ];
        return new Response(JSON.stringify(isSingle ? mem[0] : mem), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (url.includes('/rest/v1/rpc/')) {
        return new Response(JSON.stringify(null), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (isSingle) {
        return new Response(
          JSON.stringify({
            message: 'No rows found',
            details: 'The result contains 0 rows',
          }),
          {
            status: 406,
            headers: { 'Content-Type': 'application/json' },
          },
        );
      }

      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  );
}

function TestAppShell({ route }: { route: RouteSpec }) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: 0 },
      mutations: { retry: false },
    },
  });

  const routeElement = route.isPublic ? (
    route.element
  ) : (
    <ProtectedRoute>
      <AppShell>{route.element}</AppShell>
    </ProtectedRoute>
  );

  // Match pattern for parameterized routes
  let routePath = route.path;
  if (route.path.startsWith('/customers/')) routePath = '/customers/:id';
  else if (route.path.startsWith('/bills/') && route.path !== '/bills/new')
    routePath = '/bills/:id';
  else if (
    route.path.startsWith('/purchase-orders/') &&
    route.path !== '/purchase-orders/new'
  )
    routePath = '/purchase-orders/:id';
  else if (route.path.startsWith('/qr-register/')) routePath = '/qr-register/:businessId';
  else if (route.path.startsWith('/card/')) routePath = '/card/:slug';

  return (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter
        initialEntries={[route.path]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <AuthProvider>
          <BusinessProvider>
            <ConnectionProvider>
              <LocaleProvider>
                <ToastProvider>
                  <Routes>
                    <Route path={routePath} element={routeElement} />
                    <Route path="*" element={routeElement} />
                  </Routes>
                </ToastProvider>
              </LocaleProvider>
            </ConnectionProvider>
          </BusinessProvider>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Full-Application Resilience Testing Agent', () => {
  const originalFetch = globalThis.fetch;
  let unhandledRejections: unknown[] = [];
  const rejectionHandler = (reason: unknown) => {
    unhandledRejections.push(reason);
  };

  beforeEach(() => {
    unhandledRejections = [];
    process.on('unhandledRejection', rejectionHandler);
    const mockUser = {
      id: '00000000-0000-0000-0000-000000000001',
      email: 'rushikesh@rushicrm.local',
      user_metadata: { full_name: 'Rushikesh Desai', role: 'owner' },
    };
    const mockSession = {
      access_token: 'test-token',
      refresh_token: 'test-refresh',
      token_type: 'bearer',
      expires_in: 3600,
      user: mockUser,
    };
    vi.spyOn(supabase.auth, 'getSession').mockResolvedValue({
      data: { session: mockSession as never },
      error: null,
    });
    vi.spyOn(supabase.auth, 'getUser').mockResolvedValue({
      data: { user: mockUser as never },
      error: null,
    });
  });

  afterEach(() => {
    cleanup();
    process.off('unhandledRejection', rejectionHandler);
    globalThis.fetch = originalFetch;
    localStorage.clear();
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      value: true,
    });
    vi.restoreAllMocks();
  });

  const modes: ChaosMode[] = [
    'healthy',
    'offline',
    'server-500',
    'postgrest-400',
    'latency-timeout',
  ];

  for (const mode of modes) {
    describe(`Chaos Condition: [${mode}]`, () => {
      it.each(ALL_ROUTES)(
        'renders $name ($path) without crashing or hanging in loading state',
        async (route) => {
          Object.defineProperty(navigator, 'onLine', {
            configurable: true,
            value: mode !== 'offline',
          });
          globalThis.fetch = createChaosFetch(mode);

          const { container } = render(<TestAppShell route={route} />);

          // Allow debounced timers (like 250ms search debounce) and async effects to settle
          await act(async () => {
            await new Promise((r) => setTimeout(r, 320));
          });

          // 1. Must render non-empty content (no blank screen)
          expect(container.innerHTML.trim().length).toBeGreaterThan(0);

          // 2. Must not have unhandled promise rejections
          expect(unhandledRejections).toEqual([]);

          // 3. Must not remain stuck in full-page loading spinner
          await waitFor(
            () => {
              const busyElements = container.querySelectorAll('[aria-busy="true"]');
              expect(Array.from(busyElements).map((el) => el.outerHTML)).toEqual([]);
            },
            { timeout: 3000 },
          );
        },
        15000,
      );
    });
  }

  describe('ErrorBoundary Crash Protection', () => {
    it('catches unexpected component render throws without white-screening', () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      function BombComponent(): React.ReactElement {
        throw new Error('Simulated unexpected render crash');
      }

      render(
        <ErrorBoundary>
          <BombComponent />
        </ErrorBoundary>,
      );

      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.getByText(/Simulated unexpected render crash/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Try Again/i })).toBeInTheDocument();
      consoleSpy.mockRestore();
    });
  });
});
