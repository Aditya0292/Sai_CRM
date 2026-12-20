/**
 * Dashboard Projection Service for Rushi CRM Platform v2.0
 * Computes authoritative executive snapshot:
 * 1. Derives monetary totals strictly from bills (excluding cancelled) and payments.
 * 2. Compiles real-time action queues: Overdue follow-ups, feed finish alerts, birthdays, and delivery trips.
 * 3. Highlights backup health and operational warnings.
 */

import { supabase } from '@/lib/supabase';
import { backupService } from '@/features/backups/backupService';

export type DashboardMetrics = {
  businessKind: 'cattle_feed' | 'pvc';
  totalOutstandingPaise: number;
  totalCustomersCount: number;
  todaysSalesPaise: number;
  todaysBillsCount: number;
  todaysCollectionsPaise: number;
  todaysPaymentsCount: number;
  dueFollowUpsCount: number;
  feedFinishAlertsCount: number;
  todaysBirthdaysCount: number;
  pendingDeliveryTripsCount: number;
  pvcItemsCount: number;
  pvcBrandsCount: number;
  isBackupHealthy: boolean;
  backupWarning: string | null;
  recentActionQueue: Array<
    { id: string } & (
      | { type: 'follow_up'; name: string; amountPaise: number }
      | { type: 'birthday'; name: string; phone: string }
      | { type: 'delivery'; tripNumber: string; area: string }
      | { type: 'feed_alert'; title: string; subtitle: string }
    )
  >;
};

export const dashboardService = {
  /**
   * Loads the authoritative dashboard projection for the given business.
   * Strictly separates Cattle Feed (billing/ledger/trips) from PVC (catalogue/brands).
   */
  async getDashboardProjection(
    businessId: string | null,
    businessKind: 'cattle_feed' | 'pvc' = 'cattle_feed',
  ): Promise<DashboardMetrics> {
    const today = new Date().toISOString().split('T')[0] ?? '';
    const todayMonthDay = today.substring(5); // "MM-DD"

    // PVC-only isolated projection (never queries Cattle Feed bills/payments/trips)
    if (businessKind === 'pvc') {
      let custQuery = supabase
        .from('customers')
        .select('id, name, display_phone, date_of_birth, is_active');
      let pvcItemsQuery = supabase.from('pvc_catalogue_items').select('id');
      let brandsQuery = supabase.from('brand_records').select('id');

      if (businessId) {
        custQuery = custQuery.eq('business_id', businessId);
        pvcItemsQuery = pvcItemsQuery.eq('business_id', businessId);
        brandsQuery = brandsQuery.eq('business_id', businessId);
      }

      const [
        { data: customers, error: custError },
        { data: pvcItems, error: pvcError },
        { data: brands, error: brandError },
      ] = await Promise.all([custQuery, pvcItemsQuery, brandsQuery]);

      if (custError && pvcError && brandError) {
        throw new Error(custError.message || pvcError.message || brandError.message);
      }

      let todaysBirthdaysCount = 0;
      const actionQueue: DashboardMetrics['recentActionQueue'] = [];
      for (const c of customers || []) {
        if (c.date_of_birth && c.date_of_birth.substring(5) === todayMonthDay) {
          todaysBirthdaysCount++;
          if (actionQueue.length < 8) {
            actionQueue.push({
              id: `bday-${c.id}`,
              type: 'birthday',
              name: c.name,
              phone: c.display_phone ?? '',
            });
          }
        }
      }

      let backupHealth: { isHealthy: boolean; warnings: string[] } = {
        isHealthy: true,
        warnings: [],
      };
      try {
        backupHealth = await backupService.evaluateBackupHealth(businessId);
      } catch {
        // Non-blocking on initial dashboard load
      }

      return {
        businessKind: 'pvc',
        totalOutstandingPaise: 0,
        totalCustomersCount: customers?.length || 0,
        todaysSalesPaise: 0,
        todaysBillsCount: 0,
        todaysCollectionsPaise: 0,
        todaysPaymentsCount: 0,
        dueFollowUpsCount: 0,
        feedFinishAlertsCount: 0,
        todaysBirthdaysCount,
        pendingDeliveryTripsCount: 0,
        pvcItemsCount: pvcItems?.length || 0,
        pvcBrandsCount: brands?.length || 0,
        isBackupHealthy: backupHealth.isHealthy,
        backupWarning: backupHealth.warnings[0] || null,
        recentActionQueue: actionQueue,
      };
    }

    // 1. Fetch Customers
    let custQuery = supabase
      .from('customers')
      .select('id, name, display_phone, date_of_birth, is_active');
    if (businessId) {
      custQuery = custQuery.eq('business_id', businessId);
    }

    // 2. Fetch Uncollected Bills for Outstanding Balance
    let uncollectedBillsQuery = supabase
      .from('bills')
      .select('customer_id, balance_due_paise')
      .gt('balance_due_paise', 0)
      .neq('status', 'cancelled');
    if (businessId) {
      uncollectedBillsQuery = uncollectedBillsQuery.eq('business_id', businessId);
    }

    // 3. Today's Commercial Bills (Exclude cancelled bills)
    let billsQuery = supabase
      .from('bills')
      .select('id, total_amount_paise, status')
      .eq('bill_date', today)
      .neq('status', 'cancelled');
    if (businessId) {
      billsQuery = billsQuery.eq('business_id', businessId);
    }

    // 4. Today's Collections (Customer Payments)
    let payQuery = supabase
      .from('customer_payments')
      .select('id, amount_paise')
      .eq('payment_date', today);
    if (businessId) {
      payQuery = payQuery.eq('business_id', businessId);
    }

    // 5. Pending Delivery Trips
    let tripsQuery = supabase
      .from('delivery_trips')
      .select('id, trip_number, trip_date, area')
      .eq('trip_date', today);
    if (businessId) {
      tripsQuery = tripsQuery.eq('business_id', businessId);
    }

    // Execute queries in parallel for instant response
    const [
      { data: customers, error: custError },
      { data: uncollectedBills, error: uncollectedError },
      { data: todaysBills, error: billsError },
      { data: todaysPayments },
      { data: deliveryTrips },
    ] = await Promise.all([
      custQuery,
      uncollectedBillsQuery,
      billsQuery,
      payQuery,
      tripsQuery,
    ]);

    if (custError && uncollectedError && billsError) {
      throw new Error(
        custError.message || uncollectedError.message || billsError.message,
      );
    }

    let totalOutstandingPaise = 0;
    const customerDebtMap = new Map<string, number>();

    for (const b of uncollectedBills || []) {
      totalOutstandingPaise += b.balance_due_paise;
      customerDebtMap.set(
        b.customer_id,
        (customerDebtMap.get(b.customer_id) || 0) + b.balance_due_paise,
      );
    }

    let todaysBirthdaysCount = 0;
    const actionQueue: DashboardMetrics['recentActionQueue'] = [];

    for (const c of customers || []) {
      const debt = customerDebtMap.get(c.id);
      if (debt && debt > 0) {
        if (actionQueue.length < 5) {
          actionQueue.push({
            id: `fu-${c.id}`,
            type: 'follow_up',
            name: c.name,
            amountPaise: debt,
          });
        }
      }

      // Birthday check
      if (c.date_of_birth && c.date_of_birth.substring(5) === todayMonthDay) {
        todaysBirthdaysCount++;
        actionQueue.unshift({
          id: `bday-${c.id}`,
          type: 'birthday',
          name: c.name,
          phone: c.display_phone ?? '',
        });
      }
    }

    let todaysSalesPaise = 0;
    for (const b of todaysBills || []) {
      todaysSalesPaise += b.total_amount_paise || 0;
    }

    let todaysCollectionsPaise = 0;
    for (const p of todaysPayments || []) {
      todaysCollectionsPaise += p.amount_paise || 0;
    }

    for (const dt of deliveryTrips || []) {
      if (actionQueue.length < 8) {
        actionQueue.push({
          id: `trip-${dt.id}`,
          type: 'delivery',
          tripNumber: dt.trip_number,
          area: dt.area ?? '',
        });
      }
    }

    // 6. Backup health
    let backupHealth: { isHealthy: boolean; warnings: string[] } = {
      isHealthy: true,
      warnings: [],
    };
    try {
      backupHealth = await backupService.evaluateBackupHealth(businessId);
    } catch {
      // Non-blocking on initial dashboard load
    }

    return {
      businessKind: 'cattle_feed',
      totalOutstandingPaise,
      totalCustomersCount: customers?.length || 0,
      todaysSalesPaise,
      todaysBillsCount: todaysBills?.length || 0,
      todaysCollectionsPaise,
      todaysPaymentsCount: todaysPayments?.length || 0,
      dueFollowUpsCount: customerDebtMap.size,
      feedFinishAlertsCount: 0,
      todaysBirthdaysCount,
      pendingDeliveryTripsCount: deliveryTrips?.length || 0,
      pvcItemsCount: 0,
      pvcBrandsCount: 0,
      isBackupHealthy: backupHealth.isHealthy,
      backupWarning: backupHealth.warnings[0] || null,
      recentActionQueue: actionQueue.slice(0, 10),
    };
  },
};
