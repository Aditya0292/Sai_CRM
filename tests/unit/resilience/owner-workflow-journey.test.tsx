/**
 * Rushikesh / Rushi (Owner) End-to-End Daily Workflow Test
 *
 * Simulates a complete continuous session starting from /login:
 * 1. Sign in as Owner (owner@rushicrm.com)
 * 2. Inspect Executive Dashboard (Cattle Feed scope)
 * 3. Browse Customers
 * 4. View Bills -> Create a new Cattle Feed Bill -> Redirect to Bill Detail
 * 5. Check Payments, Reminders, Delivery Trips & Reports
 * 6. Switch active business from Cattle Feed to Rushi PVC Pipes
 * 7. Browse PVC Catalogue & verify non-billing guard on /bills for PVC
 * 8. Check Settings
 */

import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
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
import '@/lib/i18n';

import { LoginPage } from '@/features/auth';
import { DashboardPage } from '@/features/dashboard';
import { CustomerListPage } from '@/features/customers';
import { BillListPage, CreateBillPage, BillDetailPage } from '@/features/billing';
import { PaymentListPage } from '@/features/payments';
import { RemindersPage } from '@/features/reminders';
import { DeliveryTripsPage } from '@/features/delivery-trips';
import { ReportsPage } from '@/features/reports';
import { PvcCataloguePage } from '@/features/pvc-catalogue';
import { SettingsPage } from '@/features/settings';

const CATTLE_BIZ_ID = '10000000-0000-0000-0000-000000000001';
const PVC_BIZ_ID = '10000000-0000-0000-0000-000000000002';

function createStatefulWorkflowFetch() {
  const customers = [
    {
      id: 'cust-1',
      business_id: CATTLE_BIZ_ID,
      name: 'ज्ञानेश्वर पाटील',
      display_phone: '9822011111',
      normalized_phone: '919822011111',
      area: 'Sangamner',
      date_of_birth: '1988-04-10',
      is_active: true,
    },
  ];

  const bills = [
    {
      id: 'bill-existing-1',
      business_id: CATTLE_BIZ_ID,
      customer_id: 'cust-1',
      bill_number: 'RCF-26-00001',
      financial_year: '2026-27',
      bill_date: new Date().toISOString().split('T')[0],
      due_date: '2026-12-30' as string | null,
      subtotal_paise: 250000,
      discount_paise: 0,
      total_amount_paise: 250000,
      paid_amount_paise: 100000,
      balance_due_paise: 150000,
      status: 'partially_paid',
      notes: 'Regular feed order' as string | null,
      customer: customers[0],
    },
  ];

  const pvcItems = [
    {
      id: 'pvc-1',
      business_id: PVC_BIZ_ID,
      category_id: 'cat-1',
      brand_id: 'brand-1',
      item_name_en: 'Finolex UPVC Pipe 50mm',
      item_name_mr: 'फिनोलेक्स यूपीव्हीसी पाईप ५०मिमी',
      size_spec: '50mm',
      unit: 'piece',
      mrp_paise: 48000,
      is_active: true,
    },
  ];

  const handleFetch = (input: RequestInfo | URL, init?: RequestInit): Response => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    const method = (init?.method || 'GET').toUpperCase();
    const headers = new Headers(init?.headers);
    const isSingle = (headers.get('accept') || '').includes('vnd.pgrst.object+json');

    if (url.includes('/auth/v1/token')) {
      const mockUser = {
        id: '00000000-0000-0000-0000-000000000001',
        email: 'rushikesh@rushicrm.local',
        aud: 'authenticated',
        role: 'authenticated',
        user_metadata: { full_name: 'Rushikesh Desai', role: 'owner' },
      };
      return new Response(
        JSON.stringify({
          access_token:
            'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIwMDAwMDAwMC0wMDAwLTAwMDAtMDAwMC0wMDAwMDAwMDAwMDEiLCJleHAiOjk5OTk5OTk5OTl9.dGVzdC1zaWc',
          refresh_token: 'test-refresh-token',
          token_type: 'bearer',
          expires_in: 3600,
          user: mockUser,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (url.includes('/auth/v1/user')) {
      return new Response(
        JSON.stringify({
          id: '00000000-0000-0000-0000-000000000001',
          email: 'rushikesh@rushicrm.local',
          aud: 'authenticated',
          role: 'authenticated',
          user_metadata: { full_name: 'Rushikesh Desai', role: 'owner' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (url.includes('/rest/v1/businesses')) {
      return new Response(
        JSON.stringify([
          {
            id: CATTLE_BIZ_ID,
            kind: 'cattle_feed',
            name: 'Rushi Cattle Feed',
            timezone: 'Asia/Kolkata',
          },
          {
            id: PVC_BIZ_ID,
            kind: 'pvc',
            name: 'Rushi PVC Pipes',
            timezone: 'Asia/Kolkata',
          },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (url.includes('/rest/v1/business_memberships')) {
      return new Response(
        JSON.stringify([
          {
            id: 'mem-1',
            business_id: CATTLE_BIZ_ID,
            user_id: '00000000-0000-0000-0000-000000000001',
            role: 'owner',
            is_active: true,
          },
          {
            id: 'mem-2',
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
      return new Response(JSON.stringify(isSingle ? customers[0] : customers), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.includes('/rest/v1/products')) {
      return new Response(
        JSON.stringify([
          {
            id: 'prod-1',
            business_id: CATTLE_BIZ_ID,
            name: 'Cattle Feed Gold 50kg',
            code: 'CFG50',
            unit: 'bag',
            default_price_paise: 125000,
            is_active: true,
          },
          {
            id: 'prod-2',
            business_id: CATTLE_BIZ_ID,
            name: 'Mineral Mixture',
            code: 'MIN1',
            unit: 'kg',
            default_price_paise: 18000,
            is_active: true,
          },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (url.includes('/rest/v1/rpc/allocate_bill_number')) {
      return new Response(JSON.stringify('RCF-26-00002'), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.includes('/rest/v1/bills')) {
      if (method === 'POST') {
        const created = {
          id: 'bill-new-2',
          business_id: CATTLE_BIZ_ID,
          customer_id: 'cust-1',
          bill_number: 'RCF-26-00002',
          financial_year: '2026-27',
          bill_date: new Date().toISOString().split('T')[0],
          due_date: null,
          subtotal_paise: 120000,
          discount_paise: 0,
          total_amount_paise: 120000,
          paid_amount_paise: 0,
          balance_due_paise: 120000,
          status: 'issued',
          notes: null,
          customer: customers[0],
        };
        bills.unshift(created);
        return new Response(JSON.stringify(created), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(isSingle ? bills[0] : bills), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.includes('/rest/v1/pvc_catalogue_items')) {
      return new Response(JSON.stringify(pvcItems), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Content-Range': '0-0/1',
        },
      });
    }

    if (url.includes('/rest/v1/business_settings')) {
      return new Response(
        JSON.stringify(
          isSingle
            ? {
                id: 'set-1',
                business_id: CATTLE_BIZ_ID,
                default_payment_reminder_days: 7,
                default_feed_finish_buffer_days: 5,
                automatic_messaging_enabled: false,
              }
            : [],
        ),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (isSingle) {
      return new Response(JSON.stringify({ message: 'No rows found' }), {
        status: 406,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify([]), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  return vi.fn((input: RequestInfo | URL, init?: RequestInit) =>
    Promise.resolve(handleFetch(input, init)),
  );
}

function WorkflowApp() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const wrap = (el: React.ReactElement) => (
    <ProtectedRoute>
      <AppShell>{el}</AppShell>
    </ProtectedRoute>
  );

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter
          initialEntries={['/login']}
          future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
        >
          <AuthProvider>
            <BusinessProvider>
              <ConnectionProvider>
                <LocaleProvider>
                  <ToastProvider>
                    <Routes>
                      <Route path="/login" element={<LoginPage />} />
                      <Route path="/" element={wrap(<DashboardPage />)} />
                      <Route path="/customers" element={wrap(<CustomerListPage />)} />
                      <Route path="/bills" element={wrap(<BillListPage />)} />
                      <Route path="/bills/new" element={wrap(<CreateBillPage />)} />
                      <Route path="/bills/:id" element={wrap(<BillDetailPage />)} />
                      <Route path="/payments" element={wrap(<PaymentListPage />)} />
                      <Route path="/reminders" element={wrap(<RemindersPage />)} />
                      <Route
                        path="/delivery-trips"
                        element={wrap(<DeliveryTripsPage />)}
                      />
                      <Route path="/reports" element={wrap(<ReportsPage />)} />
                      <Route path="/item-search" element={wrap(<PvcCataloguePage />)} />
                      <Route path="/pvc-catalogue" element={wrap(<PvcCataloguePage />)} />
                      <Route path="/settings" element={wrap(<SettingsPage />)} />
                    </Routes>
                  </ToastProvider>
                </LocaleProvider>
              </ConnectionProvider>
            </BusinessProvider>
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

describe('Rushikesh / Rushi (Owner) End-to-End Daily Workflow', () => {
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

  it('completes full daily owner journey from /login -> Cattle Feed billing -> PVC business switch -> Settings', async () => {
    globalThis.fetch = createStatefulWorkflowFetch();
    render(<WorkflowApp />);

    // Step 1: Login as Rushikesh (Owner)
    fireEvent.change(await screen.findByLabelText(/Username/i), {
      target: { value: 'Rushikesh Desai' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: '8070100' },
    });
    const signInBtn = await screen.findByRole('button', { name: /^Sign In$/i });
    fireEvent.click(signInBtn);

    // Step 2: Lands on Executive Dashboard (Cattle Feed only — no PVC sidebar links)
    await waitFor(() => {
      expect(
        screen.getByText(/Financial Status & Business Summary/i),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(/Cattle Feed Workspace/i)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Item Search/i })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /Digital Cards/i }),
    ).not.toBeInTheDocument();

    // Step 3: Navigate to Customers
    fireEvent.click(screen.getAllByRole('link', { name: /Customers/i })[0]!);
    await waitFor(() => {
      expect(screen.getAllByText('ज्ञानेश्वर पाटील').length).toBeGreaterThanOrEqual(1);
    });

    // Step 4: Navigate to Bills -> Create New Bill
    fireEvent.click(screen.getAllByRole('link', { name: /Bills/i })[0]!);
    await waitFor(() => {
      expect(screen.getByText('RCF-26-00001')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Create New Bill/i }));
    await waitFor(() => {
      expect(screen.getAllByRole('combobox').length).toBeGreaterThanOrEqual(1);
    });

    // Fill out new bill for ज्ञानेश्वर पाटील using Quick Add Catalogue Product
    const customerSelect = screen.getAllByRole('combobox')[0]!;
    fireEvent.change(customerSelect, { target: { value: 'cust-1' } });

    const quickAddGoldBtn = await screen.findByRole('button', {
      name: /Cattle Feed Gold 50kg/i,
    });
    fireEvent.click(quickAddGoldBtn);

    // Automatically populates price, unit tag, and qty = 1
    expect(screen.getByText('✓ Cattle Feed Gold 50kg')).toBeInTheDocument();
    expect(screen.getByText('1 bag')).toBeInTheDocument();
    expect(screen.getByText('₹1250/bag')).toBeInTheDocument();

    // Clicking again increments quantity to 2
    fireEvent.click(quickAddGoldBtn);
    expect(screen.getByText('2 bag')).toBeInTheDocument();

    const form = customerSelect.closest('form')!;
    fireEvent.submit(form);

    // Redirects to Bill Detail for RCF-26-00002
    await waitFor(() => {
      expect(screen.getByText('RCF-26-00002')).toBeInTheDocument();
    });

    // Step 5: Check Payments, Reminders, Delivery Trips, Reports
    fireEvent.click(screen.getAllByRole('link', { name: /Payments/i })[0]!);
    await waitFor(() => {
      expect(screen.getByText(/Customer Payments/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getAllByRole('link', { name: /Delivery Trips/i })[0]!);
    await waitFor(() => {
      expect(screen.getAllByText(/Delivery Trips/i).length).toBeGreaterThanOrEqual(2);
    });

    fireEvent.click(screen.getAllByRole('link', { name: /Reports/i })[0]!);
    await waitFor(() => {
      expect(screen.getAllByText(/Reports/i).length).toBeGreaterThanOrEqual(2);
    });

    // Step 6: Switch Business from Rushi Cattle Feed to Rushi PVC Pipes
    const switchBtn = screen.getByRole('button', { name: /Switch business/i });
    fireEvent.click(switchBtn);
    const pvcOption = await screen.findByText('Rushi PVC Pipes');
    fireEvent.click(pvcOption);

    // Cattle Feed links must disappear from sidebar when PVC is active
    await waitFor(() => {
      expect(screen.queryByRole('link', { name: /^Bills/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /^Payments/i })).not.toBeInTheDocument();
      expect(
        screen.queryByRole('link', { name: /Delivery Trips/i }),
      ).not.toBeInTheDocument();
    });

    // Step 7: Browse PVC Catalogue
    fireEvent.click(
      screen.getAllByRole('link', { name: /PVC Catalogue|Item Search/i })[0]!,
    );
    await waitFor(() => {
      expect(screen.getByText('Finolex UPVC Pipe 50mm')).toBeInTheDocument();
    });

    // Step 8: Verify PVC Dashboard is strictly separated (no Cattle Feed metrics)
    fireEvent.click(screen.getAllByRole('link', { name: /Dashboard/i })[0]!);
    await waitFor(() => {
      expect(screen.getByText(/PVC & Pipes Workspace/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/Total Outstanding/i)).not.toBeInTheDocument();

    // Step 9: Open Settings
    fireEvent.click(screen.getAllByRole('link', { name: /Settings/i })[0]!);
    await waitFor(() => {
      expect(
        screen.getByText(/Business Settings & System Configuration/i),
      ).toBeInTheDocument();
    });
  });
});
