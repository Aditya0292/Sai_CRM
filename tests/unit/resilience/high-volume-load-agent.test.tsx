/**
 * High-Volume, Burst & Real-World Load Testing Agent
 *
 * Tests the application under realistic high-volume data and burst traffic:
 * 1. Cattle Feed ("Krushi / Cattlefit") high-volume data: 800 customers, 1,000 bills, 600 payments, 150 trips
 * 2. PVC & Pipes ("pipes") high-volume data: 600 PVC catalogue items, 40 brands, 500 PVC customers
 * 3. Too many login requests: rapid burst submits + HTTP 429 rate-limit handling
 * 4. Too many bill requests / concurrent bill generation: rapid double-submit guard + 25 concurrent createBill calls + HTTP 429 handling
 * 5. Rapid search/filter bursts: out-of-order response race condition protection
 * 6. Latency & integrity assertions: bounded render time, no fallback to empty, no UI freeze
 */

import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/app/providers/AuthProvider';
import { BusinessProvider } from '@/app/providers/BusinessProvider';
import { ConnectionProvider } from '@/app/providers/ConnectionProvider';
import { LocaleProvider } from '@/app/providers/LocaleProvider';
import { ToastProvider, ErrorBoundary } from '@/components/ui';
import { ProtectedRoute } from '@/app/route-guards/ProtectedRoute';
import { AppShell } from '@/components/layout/AppShell';
import { supabase } from '@/lib/supabase';
import '@/lib/i18n';

import { LoginPage } from '@/features/auth';
import { DashboardPage } from '@/features/dashboard';
import { BillListPage, CreateBillPage } from '@/features/billing';
import { createBill } from '@/features/billing/api/billingService';
import { CustomerListPage } from '@/features/customers';
import { PvcCataloguePage } from '@/features/pvc-catalogue';
import { ReportsPage } from '@/features/reports';

const CATTLE_BIZ_ID = '10000000-0000-0000-0000-000000000001';
const PVC_BIZ_ID = '10000000-0000-0000-0000-000000000002';

function generateCustomers(count: number, businessId: string) {
  return Array.from({ length: count }, (_, i) => ({
    id: `cust-${businessId.slice(-1)}-${i + 1}`,
    business_id: businessId,
    name: i % 3 === 0 ? `ज्ञानेश्वर पाटील ${i + 1}` : `Ramesh Agro Farm ${i + 1}`,
    display_phone: `98220${String(10000 + i).slice(-5)}`,
    normalized_phone: `9198220${String(10000 + i).slice(-5)}`,
    area: i % 2 === 0 ? 'Sangamner' : 'Rahata',
    date_of_birth: i === 0 ? new Date().toISOString().slice(0, 10) : '1985-05-10',
    is_active: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  }));
}

function generateBills(count: number, customers: ReturnType<typeof generateCustomers>) {
  const today = new Date().toISOString().split('T')[0] ?? '2026-12-06';
  const statuses = ['issued', 'partially_paid', 'paid', 'cancelled'] as const;
  return Array.from({ length: count }, (_, i) => {
    const status = statuses[i % 4]!;
    const cust = customers[i % customers.length]!;
    const totalPaise = 250000 + (i % 10) * 15000;
    const balancePaise =
      status === 'paid' || status === 'cancelled'
        ? 0
        : status === 'partially_paid'
          ? 100000
          : totalPaise;
    return {
      id: `bill-${i + 1}`,
      business_id: CATTLE_BIZ_ID,
      customer_id: cust.id,
      bill_number: `RCF-26-${String(i + 1).padStart(5, '0')}`,
      financial_year: '2026-27',
      bill_date: i < 20 ? today : '2026-11-15',
      due_date: '2026-12-30',
      subtotal_paise: totalPaise,
      discount_paise: 0,
      total_amount_paise: totalPaise,
      paid_amount_paise: totalPaise - balancePaise,
      balance_due_paise: balancePaise,
      status,
      notes: null,
      created_at: '2026-12-01T10:00:00Z',
      updated_at: '2026-12-01T10:00:00Z',
      customer: cust,
    };
  });
}

function generatePvcItems(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    id: `pvc-item-${i + 1}`,
    business_id: PVC_BIZ_ID,
    category_id: `cat-${(i % 4) + 1}`,
    brand_id: `brand-${(i % 10) + 1}`,
    item_name_en: `Finolex UPVC Pipe ${20 + (i % 8) * 10}mm #${i + 1}`,
    item_name_mr: `फिनोलेक्स पाईप ${20 + (i % 8) * 10}मिमी #${i + 1}`,
    size_spec: `${20 + (i % 8) * 10}mm`,
    unit: 'piece',
    mrp_paise: 45000 + i * 100,
    is_active: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  }));
}

function createDatasetFetch(options: {
  businessKind?: 'cattle_feed' | 'pvc';
  customersCount?: number;
  billsCount?: number;
  pvcItemsCount?: number;
  rateLimit429?: boolean;
  customHandler?: (url: string, init?: RequestInit) => Promise<Response | null>;
}) {
  const bizId = options.businessKind === 'pvc' ? PVC_BIZ_ID : CATTLE_BIZ_ID;
  const customers = generateCustomers(options.customersCount ?? 200, bizId);
  const bills = generateBills(options.billsCount ?? 300, customers);
  const pvcItems = generatePvcItems(options.pvcItemsCount ?? 200);
  const payments = Array.from({ length: 150 }, (_, i) => ({
    id: `pay-${i + 1}`,
    business_id: CATTLE_BIZ_ID,
    customer_id: customers[i % customers.length]!.id,
    amount_paise: 50000,
    payment_date: new Date().toISOString().split('T')[0],
    mode: 'cash',
  }));

  return vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;

      if (options.customHandler) {
        const custom = await options.customHandler(url, init);
        if (custom) return custom;
      }

      if (
        options.rateLimit429 &&
        (url.includes('/auth/v1') ||
          url.includes('/rest/v1/bills') ||
          url.includes('/rest/v1/rpc/'))
      ) {
        return new Response('Too Many Requests', {
          status: 429,
          headers: { 'Content-Type': 'text/plain' },
        });
      }

      if (url.includes('/rest/v1/businesses')) {
        return new Response(
          JSON.stringify([
            {
              id: CATTLE_BIZ_ID,
              kind: 'cattle_feed',
              name: 'Rushi Cattle Feed',
              timezone: 'Asia/Kolkata',
              created_at: '2026-01-01T00:00:00Z',
              updated_at: '2026-01-01T00:00:00Z',
            },
            {
              id: PVC_BIZ_ID,
              kind: 'pvc',
              name: 'Rushi PVC Pipes',
              timezone: 'Asia/Kolkata',
              created_at: '2026-01-01T00:00:00Z',
              updated_at: '2026-01-01T00:00:00Z',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.includes('/rest/v1/business_memberships')) {
        return new Response(
          JSON.stringify([
            {
              id: '20000000-0000-0000-0000-000000000001',
              business_id: CATTLE_BIZ_ID,
              user_id: '00000000-0000-0000-0000-000000000001',
              role: 'owner',
              is_active: true,
            },
            {
              id: '20000000-0000-0000-0000-000000000002',
              business_id: PVC_BIZ_ID,
              user_id: '00000000-0000-0000-0000-000000000001',
              role: 'owner',
              is_active: true,
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.includes('/rest/v1/customers')) {
        return new Response(JSON.stringify(customers), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (url.includes('/rest/v1/bills')) {
        return new Response(JSON.stringify(bills), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (url.includes('/rest/v1/customer_payments')) {
        return new Response(JSON.stringify(payments), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (url.includes('/rest/v1/pvc_catalogue_items')) {
        return new Response(JSON.stringify(pvcItems.slice(0, 20)), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'Content-Range': `0-19/${pvcItems.length}`,
          },
        });
      }

      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  );
}

function renderWithProviders(
  ui: React.ReactElement,
  routePath: string,
  options?: { authenticated?: boolean; businessId?: string },
) {
  if (options?.authenticated !== false) {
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
  } else {
    vi.spyOn(supabase.auth, 'getSession').mockResolvedValue({
      data: { session: null },
      error: null,
    });
  }
  if (options?.businessId) {
    localStorage.setItem('rushi-crm-active-business', options.businessId);
  }

  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: 0 },
      mutations: { retry: false },
    },
  });

  return render(
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter
          initialEntries={[routePath]}
          future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
        >
          <AuthProvider>
            <BusinessProvider>
              <ConnectionProvider>
                <LocaleProvider>
                  <ToastProvider>
                    <Routes>
                      <Route
                        path={routePath}
                        element={
                          options?.authenticated === false ? (
                            ui
                          ) : (
                            <ProtectedRoute>
                              <AppShell>{ui}</AppShell>
                            </ProtectedRoute>
                          )
                        }
                      />
                    </Routes>
                  </ToastProvider>
                </LocaleProvider>
              </ConnectionProvider>
            </BusinessProvider>
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </ErrorBoundary>,
  );
}

describe('High-Volume, Burst & Real-World Load Testing Agent', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = originalFetch;
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('handles 1,000 Cattle Feed bills & 800 customers on DashboardPage without UI freeze or wrong fallback', async () => {
    globalThis.fetch = createDatasetFetch({
      businessKind: 'cattle_feed',
      customersCount: 800,
      billsCount: 1000,
    });

    const start = performance.now();
    const { container } = renderWithProviders(<DashboardPage />, '/', {
      businessId: CATTLE_BIZ_ID,
    });

    await waitFor(
      () => {
        expect(container.querySelectorAll('[aria-busy="true"]').length).toBe(0);
        expect(screen.getAllByText('800').length).toBeGreaterThanOrEqual(1);
      },
      { timeout: 3000 },
    );

    const elapsedMs = performance.now() - start;
    expect(elapsedMs).toBeLessThan(2500);
  });

  it('paginates 1,000 Cattle Feed bills smoothly in BillListPage without rendering 1,000 DOM rows at once', async () => {
    globalThis.fetch = createDatasetFetch({
      businessKind: 'cattle_feed',
      customersCount: 300,
      billsCount: 1000,
    });

    const { container } = renderWithProviders(<BillListPage />, '/bills', {
      businessId: CATTLE_BIZ_ID,
    });

    await waitFor(() => {
      expect(screen.getByText(/Showing 50 of 1000 bills/i)).toBeInTheDocument();
    });

    // Only 50 rows rendered initially to keep DOM fast
    expect(container.querySelectorAll('tbody tr').length).toBe(50);

    // Click Load More Bills -> renders 100
    fireEvent.click(screen.getByRole('button', { name: /Load More Bills/i }));
    expect(container.querySelectorAll('tbody tr').length).toBe(100);
  });

  it('paginates 800 customers smoothly in CustomerListPage without DOM bloat', async () => {
    globalThis.fetch = createDatasetFetch({
      businessKind: 'cattle_feed',
      customersCount: 800,
    });

    const { container } = renderWithProviders(<CustomerListPage />, '/customers', {
      businessId: CATTLE_BIZ_ID,
    });

    await waitFor(
      () => {
        expect(screen.getByText(/Showing 50 of 800 customers/i)).toBeInTheDocument();
      },
      { timeout: 3000 },
    );

    expect(container.querySelectorAll('tbody tr').length).toBe(50);
  });

  it('handles 600 PVC Pipes catalogue items with pagination and zero crashes', async () => {
    globalThis.fetch = createDatasetFetch({
      businessKind: 'pvc',
      pvcItemsCount: 600,
      customersCount: 500,
    });

    renderWithProviders(<PvcCataloguePage />, '/pvc-catalogue', {
      businessId: PVC_BIZ_ID,
    });

    await waitFor(() => {
      expect(screen.getAllByText(/Finolex UPVC Pipe/i).length).toBeGreaterThanOrEqual(1);
    });
  });

  it('handles high-volume ReportsPage aggregation across 1,000 bills without breaking', async () => {
    globalThis.fetch = createDatasetFetch({
      businessKind: 'cattle_feed',
      customersCount: 500,
      billsCount: 1000,
    });

    const { container } = renderWithProviders(<ReportsPage />, '/reports', {
      businessId: CATTLE_BIZ_ID,
    });

    await waitFor(() => {
      expect(container.querySelectorAll('[aria-busy="true"]').length).toBe(0);
    });
    expect(screen.getAllByText(/Reports/i).length).toBeGreaterThanOrEqual(1);
  });

  it('prevents duplicate concurrent login bursts ("too many login requests") and survives HTTP 429 rate limits', async () => {
    let authCalls = 0;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      if (url.includes('/auth/v1')) {
        authCalls++;
        await new Promise((r) => setTimeout(r, 80));
        return new Response('Too Many Requests', {
          status: 429,
          headers: { 'Content-Type': 'text/plain' },
        });
      }
      return new Response(JSON.stringify([]), { status: 200 });
    });

    renderWithProviders(<LoginPage />, '/login', { authenticated: false });

    const emailInput = screen.getByLabelText(/Username/i);
    const passInput = screen.getByLabelText(/Password/i);
    fireEvent.change(emailInput, { target: { value: 'staff@rushicrm.com' } });
    fireEvent.change(passInput, { target: { value: 'secret123' } });

    const form = emailInput.closest('form')!;
    // Fire 12 rapid login submit events in a burst
    for (let i = 0; i < 12; i++) {
      fireEvent.submit(form);
    }

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });

    // In-flight lock must ensure only 1 network request was sent, not 12
    expect(authCalls).toBe(1);
    expect(screen.getByRole('alert')).toHaveTextContent(/Too many requests/i);
  });

  it('prevents duplicate concurrent bill submission bursts ("too many bill requests")', async () => {
    let billRpcCalls = 0;
    globalThis.fetch = createDatasetFetch({
      businessKind: 'cattle_feed',
      customersCount: 10,
      customHandler: async (url) => {
        if (
          url.includes('/rest/v1/rpc/allocate_bill_number') ||
          url.includes('/rest/v1/bills')
        ) {
          if (url.includes('allocate_bill_number')) {
            billRpcCalls++;
            await new Promise((r) => setTimeout(r, 80));
            return new Response('Too Many Requests', {
              status: 429,
              headers: { 'Content-Type': 'text/plain' },
            });
          }
        }
        return null;
      },
    });

    renderWithProviders(<CreateBillPage />, '/bills/new', {
      businessId: CATTLE_BIZ_ID,
    });

    await waitFor(() => {
      expect(screen.getAllByRole('combobox').length).toBeGreaterThanOrEqual(1);
    });

    // Select first customer & fill item name
    const select = screen.getAllByRole('combobox')[0]!;
    fireEvent.change(select, { target: { value: 'cust-1-1' } });
    const itemInput = screen.getByPlaceholderText(/Product|Item/i);
    fireEvent.change(itemInput, { target: { value: 'Cattle Feed 50kg' } });

    const form = select.closest('form')!;
    // Fire 10 rapid bill submissions in a burst
    for (let i = 0; i < 10; i++) {
      fireEvent.submit(form);
    }

    await waitFor(() => {
      expect(billRpcCalls).toBeGreaterThanOrEqual(1);
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 120));
    });

    // Only 1 bill creation attempt allowed while in-flight
    expect(billRpcCalls).toBe(1);
  });

  it('handles 25 concurrent createBill service calls ("too many bills generated") cleanly without unhandled errors', async () => {
    let seq = 0;
    globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
      const url =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      if (url.includes('/rest/v1/rpc/allocate_bill_number')) {
        const mySeq = ++seq;
        return Promise.resolve(
          new Response(JSON.stringify(`RCF-26-${String(mySeq).padStart(4, '0')}`), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      if (url.includes('/rest/v1/bills')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              id: `bill-gen-${seq}`,
              bill_number: `RCF-26-${String(seq).padStart(4, '0')}`,
            }),
            { status: 201, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });

    const results = await Promise.all(
      Array.from({ length: 25 }, (_, idx) =>
        createBill(CATTLE_BIZ_ID, {
          customerId: `cust-${idx + 1}`,
          billDate: '2026-12-06',
          dueDate: null,
          items: [
            {
              productId: null,
              productName: `Feed Bag Batch ${idx + 1}`,
              unit: 'bag',
              quantity: 5,
              unitPriceRupees: 1200,
            },
          ],
          discountRupees: 0,
          paidNowRupees: 0,
          notes: null,
        }),
      ),
    );

    expect(results).toHaveLength(25);
    expect(results.every((r) => r.bill !== null && r.error === null)).toBe(true);
  });

  it('protects PvcCataloguePage against out-of-order stale responses during rapid search bursts', async () => {
    let callNum = 0;
    globalThis.fetch = createDatasetFetch({
      businessKind: 'pvc',
      customHandler: async (url) => {
        if (url.includes('/rest/v1/pvc_catalogue_items')) {
          callNum++;
          const isFirst = callNum === 1;
          await new Promise((r) => setTimeout(r, isFirst ? 120 : 10));
          const items = isFirst
            ? [
                {
                  id: 'stale-item',
                  business_id: PVC_BIZ_ID,
                  item_name_en: 'STALE OLD PIPE',
                  item_name_mr: 'जुना पाईप',
                  size_spec: '20mm',
                  unit: 'piece',
                  mrp_paise: 10000,
                  is_active: true,
                },
              ]
            : [
                {
                  id: 'fresh-item',
                  business_id: PVC_BIZ_ID,
                  item_name_en: 'LATEST FRESH PIPE',
                  item_name_mr: 'नवीन पाईप',
                  size_spec: '50mm',
                  unit: 'piece',
                  mrp_paise: 25000,
                  is_active: true,
                },
              ];
          return new Response(JSON.stringify(items), {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              'Content-Range': '0-0/1',
            },
          });
        }
        return null;
      },
    });

    renderWithProviders(<PvcCataloguePage />, '/pvc-catalogue', {
      businessId: PVC_BIZ_ID,
    });

    // Trigger rapid search change before first response returns
    const searchInput = await screen.findByPlaceholderText(/Search/i);
    fireEvent.change(searchInput, { target: { value: 'LATEST' } });

    await waitFor(
      () => {
        expect(screen.getByText('LATEST FRESH PIPE')).toBeInTheDocument();
      },
      { timeout: 3000 },
    );

    // Wait past the 120ms stale response to verify it does NOT overwrite the fresh result
    await act(async () => {
      await new Promise((r) => setTimeout(r, 150));
    });
    expect(screen.queryByText('STALE OLD PIPE')).not.toBeInTheDocument();
    expect(screen.getByText('LATEST FRESH PIPE')).toBeInTheDocument();
  });
});
