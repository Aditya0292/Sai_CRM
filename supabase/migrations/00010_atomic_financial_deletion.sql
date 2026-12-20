-- Preserve financial history when a document has downstream accounting activity.
CREATE OR REPLACE FUNCTION public.delete_unpaid_cattle_feed_bill(p_bill_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_bill public.bills%ROWTYPE;
BEGIN
  SELECT b.* INTO v_bill FROM public.bills b
  WHERE b.id = p_bill_id AND public.is_business_owner(b.business_id, auth.uid())
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bill unavailable or owner access required' USING ERRCODE = '42501';
  END IF;
  IF v_bill.status NOT IN ('issued', 'revised')
     OR v_bill.paid_now_paise <> 0
     OR v_bill.balance_due_paise <> v_bill.total_amount_paise
     OR EXISTS (SELECT 1 FROM public.payment_allocations a WHERE a.bill_id = p_bill_id)
     OR EXISTS (
       SELECT 1 FROM public.customer_ledger_entries e
       WHERE e.business_id = v_bill.business_id AND e.customer_id = v_bill.customer_id
         AND e.reference_id = p_bill_id AND e.entry_type = 'advance_applied'
     ) THEN
    RAISE EXCEPTION 'Only unpaid bills without allocations can be deleted. Preserve the bill and use the appropriate accounting correction.'
      USING ERRCODE = '23514';
  END IF;

  DELETE FROM public.customer_ledger_entries
  WHERE business_id = v_bill.business_id AND customer_id = v_bill.customer_id
    AND reference_id = p_bill_id AND entry_type IN ('bill_charge', 'revision_delta');

  DELETE FROM public.bills WHERE id = p_bill_id;
  PERFORM public.record_audit_event(v_bill.business_id, 'bill_deleted', 'bill', p_bill_id,
    jsonb_build_object('bill_number', v_bill.bill_number));
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_draft_purchase_order(p_order_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order public.purchase_orders%ROWTYPE;
BEGIN
  SELECT po.* INTO v_order FROM public.purchase_orders po
  WHERE po.id = p_order_id AND public.is_business_owner(po.business_id, auth.uid())
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Purchase order unavailable or owner access required' USING ERRCODE = '42501';
  END IF;
  IF v_order.status <> 'draft'
     OR EXISTS (SELECT 1 FROM public.supplier_payment_allocations a WHERE a.purchase_order_id = p_order_id)
     OR EXISTS (
       SELECT 1 FROM public.supplier_ledger_entries e
       WHERE e.business_id = v_order.business_id AND e.reference_type = 'purchase_order'
         AND e.reference_id = p_order_id
     )
     OR EXISTS (
       SELECT 1 FROM public.sale_cost_snapshots s
       JOIN public.purchase_order_items i ON i.id = s.source_order_item_id
       WHERE i.order_id = p_order_id
     ) THEN
    RAISE EXCEPTION 'Only unposted draft purchase orders can be deleted. Preserve posted orders and use the appropriate accounting correction.'
      USING ERRCODE = '23514';
  END IF;

  DELETE FROM public.purchase_orders WHERE id = p_order_id;
  PERFORM public.record_audit_event(v_order.business_id, 'purchase_order_deleted',
    'purchase_order', p_order_id, jsonb_build_object('order_number', v_order.order_number));
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_unpaid_cattle_feed_bill(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.delete_draft_purchase_order(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_unpaid_cattle_feed_bill(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.delete_draft_purchase_order(UUID) TO authenticated, service_role;
REVOKE DELETE ON public.bills, public.bill_revisions, public.customer_ledger_entries,
  public.payment_allocations, public.purchase_orders, public.purchase_order_items,
  public.purchase_order_status_history, public.purchase_load_costs,
  public.supplier_ledger_entries, public.supplier_payment_allocations
  FROM anon, authenticated;
