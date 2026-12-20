-- Run only on a disposable database with all migrations and synthetic seed applied.
BEGIN;
DO $$
DECLARE
  biz CONSTANT uuid := '10000000-0000-0000-0000-000000000001';
  owner_id CONSTANT uuid := '00000000-0000-0000-0000-000000000001';
  staff_id CONSTANT uuid := '00000000-0000-0000-0000-000000000002';
  customer_id uuid;
  supplier_id uuid;
  bill uuid;
  po uuid;
BEGIN
  INSERT INTO public.customers (business_id, name, normalized_phone, display_phone)
    VALUES (biz, 'Deletion Fixture', '+919000009991', '9000009991')
    RETURNING id INTO customer_id;
  INSERT INTO public.suppliers (business_id, name)
    VALUES (biz, 'Deletion Fixture Supplier') RETURNING id INTO supplier_id;
  INSERT INTO public.bills (business_id, customer_id, bill_number, financial_year,
    subtotal_paise, total_amount_paise, balance_due_paise)
    VALUES (biz, customer_id, 'QA-BILL-1', '2026-27', 100, 100, 100) RETURNING id INTO bill;
  INSERT INTO public.bill_items (bill_id, product_name_snapshot, unit_snapshot, quantity, unit_price_paise, total_paise)
    VALUES (bill, 'QA Feed', 'bag', 1, 100, 100);
  INSERT INTO public.customer_ledger_entries
    (business_id, customer_id, entry_type, reference_id, debit_paise)
    VALUES (biz, customer_id, 'bill_charge', bill, 100);
  INSERT INTO public.purchase_orders (business_id, supplier_id, order_number, financial_year)
    VALUES (biz, supplier_id, 'QA-PO-1', '2026-27') RETURNING id INTO po;
  INSERT INTO public.purchase_order_items (order_id, product_name, quantity_bags, unit_rate_paise, total_paise)
    VALUES (po, 'QA Feed', 1, 100, 100);

  PERFORM set_config('request.jwt.claim.sub', staff_id::text, true);
  BEGIN
    PERFORM public.delete_unpaid_cattle_feed_bill(bill);
    RAISE EXCEPTION 'Staff bill delete succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.delete_draft_purchase_order(po);
    RAISE EXCEPTION 'Staff PO delete succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
  UPDATE public.bills SET paid_now_paise = 10, balance_due_paise = 90 WHERE id = bill;
  BEGIN
    PERFORM public.delete_unpaid_cattle_feed_bill(bill);
    RAISE EXCEPTION 'Paid bill delete succeeded';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  UPDATE public.bills SET paid_now_paise = 0, balance_due_paise = 100 WHERE id = bill;
  UPDATE public.purchase_orders SET status = 'received' WHERE id = po;
  BEGIN
    PERFORM public.delete_draft_purchase_order(po);
    RAISE EXCEPTION 'Posted PO delete succeeded';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  UPDATE public.purchase_orders SET status = 'draft' WHERE id = po;

  -- Force a late failure during audit insertion and verify the earlier deletes roll back.
  ALTER TABLE public.audit_events ADD CONSTRAINT qa_reject_deletion
    CHECK (action NOT IN ('bill_deleted', 'purchase_order_deleted'));
  BEGIN
    PERFORM public.delete_unpaid_cattle_feed_bill(bill);
    RAISE EXCEPTION 'Bill audit failure was not propagated';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    PERFORM public.delete_draft_purchase_order(po);
    RAISE EXCEPTION 'PO audit failure was not propagated';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  IF NOT EXISTS (SELECT 1 FROM public.bills WHERE id = bill)
     OR NOT EXISTS (SELECT 1 FROM public.bill_items WHERE bill_id = bill)
     OR NOT EXISTS (SELECT 1 FROM public.customer_ledger_entries WHERE reference_id = bill)
     OR NOT EXISTS (SELECT 1 FROM public.purchase_orders WHERE id = po)
     OR NOT EXISTS (SELECT 1 FROM public.purchase_order_items WHERE order_id = po) THEN
    RAISE EXCEPTION 'Rollback lost dependent records';
  END IF;
  ALTER TABLE public.audit_events DROP CONSTRAINT qa_reject_deletion;
  IF NOT public.delete_unpaid_cattle_feed_bill(bill) OR NOT public.delete_draft_purchase_order(po) THEN
    RAISE EXCEPTION 'Deletion not confirmed';
  END IF;
  IF EXISTS (SELECT 1 FROM public.bills WHERE id = bill)
     OR EXISTS (SELECT 1 FROM public.bill_items WHERE bill_id = bill)
     OR EXISTS (SELECT 1 FROM public.customer_ledger_entries WHERE reference_id = bill)
     OR EXISTS (SELECT 1 FROM public.purchase_orders WHERE id = po)
     OR EXISTS (SELECT 1 FROM public.purchase_order_items WHERE order_id = po)
     OR (SELECT count(*) FROM public.audit_events WHERE target_id IN (bill, po)) <> 2 THEN
    RAISE EXCEPTION 'Successful deletion left dependents or missed audit events';
  END IF;
END;
$$;
ROLLBACK;
