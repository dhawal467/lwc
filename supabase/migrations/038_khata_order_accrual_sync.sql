-- ==============================================================================
-- Migration 038: Order-Driven Treasury Client Khata Accrual Sync (DIR-03)
-- Links public.orders (quoted_amount) -> public.fm_ledger_entries (bill_order)
-- so fm_view_party_balances mirrors customer receivables in real time.
-- ==============================================================================

-- 1. Link fm_ledger_entries to orders + guarantee at most one active bill_order per order
ALTER TABLE public.fm_ledger_entries
  ADD COLUMN IF NOT EXISTS order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_fm_order_accrual_bill
  ON public.fm_ledger_entries(order_id)
  WHERE ui_action = 'bill_order' AND order_id IS NOT NULL AND NOT is_voided;

-- 2. Trigger function: Keep non-monetary bill_order accrual synced with active orders
CREATE OR REPLACE FUNCTION public.sync_order_accrual_to_fm_ledger()
RETURNS TRIGGER AS $$
DECLARE
  v_sales_node UUID;
  v_client_node UUID;
  v_existing RECORD;
  v_actor_id UUID;
  v_entry_date DATE;
BEGIN
  IF NEW.deleted_at IS NOT NULL
     OR NEW.status IN ('draft', 'cancelled')
     OR NEW.customer_id IS NULL
     OR COALESCE(NEW.quoted_amount, 0) <= 0 THEN
    UPDATE public.fm_ledger_entries
    SET is_voided = true
    WHERE order_id = NEW.id
      AND ui_action = 'bill_order'
      AND NOT is_voided;
    RETURN NEW;
  END IF;

  SELECT id INTO v_sales_node
  FROM public.fm_nodes
  WHERE code = 'SYS_SALES_REVENUE'
  LIMIT 1;

  IF v_sales_node IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT id INTO v_client_node
  FROM public.fm_nodes
  WHERE customer_id = NEW.customer_id
  LIMIT 1;

  IF v_client_node IS NULL THEN
    INSERT INTO public.fm_nodes (name, type, customer_id, phone_number, default_company)
    SELECT c.name, 'client'::public.fm_node_type, c.id, c.phone, 'laxmi_wood_craft'::public.fm_company_tag
    FROM public.customers c
    WHERE c.id = NEW.customer_id
    ON CONFLICT (customer_id) WHERE customer_id IS NOT NULL DO NOTHING;

    SELECT id INTO v_client_node
    FROM public.fm_nodes
    WHERE customer_id = NEW.customer_id
    LIMIT 1;
  END IF;

  IF v_client_node IS NULL OR v_client_node = v_sales_node THEN
    RETURN NEW;
  END IF;

  SELECT id, amount, to_node_id
  INTO v_existing
  FROM public.fm_ledger_entries
  WHERE order_id = NEW.id
    AND ui_action = 'bill_order'
    AND NOT is_voided
  LIMIT 1;

  IF FOUND
     AND v_existing.to_node_id = v_client_node
     AND v_existing.amount = ROUND(NEW.quoted_amount::NUMERIC, 2) THEN
    RETURN NEW;
  END IF;

  UPDATE public.fm_ledger_entries
  SET is_voided = true
  WHERE order_id = NEW.id
    AND ui_action = 'bill_order'
    AND NOT is_voided;

  v_actor_id := COALESCE(
    auth.uid(),
    NEW.owner_id,
    NEW.created_by,
    (SELECT id FROM public.users WHERE role = 'admin' ORDER BY created_at ASC LIMIT 1)
  );

  IF v_actor_id IS NULL THEN
    RETURN NEW;
  END IF;

  v_entry_date := COALESCE((NEW.created_at AT TIME ZONE 'Asia/Kolkata')::DATE, CURRENT_DATE);

  INSERT INTO public.fm_ledger_entries (
    entry_date,
    ui_action,
    from_node_id,
    to_node_id,
    amount,
    medium,
    company,
    bill_type,
    description,
    logged_by,
    status,
    order_id
  ) VALUES (
    v_entry_date,
    'bill_order',
    v_sales_node,
    v_client_node,
    ROUND(NEW.quoted_amount::NUMERIC, 2),
    'non_monetary',
    'laxmi_wood_craft',
    'kaccha_cash',
    'Order #' || COALESCE(NEW.order_number, LEFT(NEW.id::TEXT, 8)) || ' Accrual',
    v_actor_id,
    'auto_approved',
    NEW.id
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_sync_order_accrual_to_fm_ledger ON public.orders;
CREATE TRIGGER trg_sync_order_accrual_to_fm_ledger
  AFTER INSERT OR UPDATE OF status, quoted_amount, customer_id, deleted_at
  ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_order_accrual_to_fm_ledger();

-- 3. Idempotent historical backfill for active non-settled orders whose client has no opening_equity seed
DO $$
DECLARE
  v_sales_node UUID;
  v_equity_node UUID;
  v_fallback_admin UUID;
  r RECORD;
  v_client_node UUID;
BEGIN
  SELECT id INTO v_sales_node FROM public.fm_nodes WHERE code = 'SYS_SALES_REVENUE' LIMIT 1;
  SELECT id INTO v_equity_node FROM public.fm_nodes WHERE code = 'SYS_OPENING_EQUITY' LIMIT 1;
  SELECT id INTO v_fallback_admin FROM public.users WHERE role = 'admin' ORDER BY created_at ASC LIMIT 1;

  IF v_sales_node IS NULL OR v_fallback_admin IS NULL THEN
    RETURN;
  END IF;

  FOR r IN
    SELECT o.id, o.order_number, o.customer_id, o.quoted_amount, o.owner_id, o.created_by, o.created_at
    FROM public.orders o
    WHERE o.deleted_at IS NULL
      AND o.status IN ('confirmed', 'in_production', 'on_hold', 'dispatched', 'partial_dispatch')
      AND COALESCE(o.quoted_amount, 0) > 0
      AND o.customer_id IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM public.fm_ledger_entries le
        WHERE le.order_id = o.id
          AND le.ui_action = 'bill_order'
          AND NOT le.is_voided
      )
  LOOP
    SELECT id INTO v_client_node FROM public.fm_nodes WHERE customer_id = r.customer_id LIMIT 1;
    CONTINUE WHEN v_client_node IS NULL;

    -- Avoid double-counting clients that already seeded an Opening Equity balance
    IF v_equity_node IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.fm_ledger_entries le
      WHERE (
          (le.from_node_id = v_equity_node AND le.to_node_id = v_client_node)
          OR (le.to_node_id = v_equity_node AND le.from_node_id = v_client_node)
        )
        AND NOT le.is_voided
    ) THEN
      CONTINUE;
    END IF;

    INSERT INTO public.fm_ledger_entries (
      entry_date,
      ui_action,
      from_node_id,
      to_node_id,
      amount,
      medium,
      company,
      bill_type,
      description,
      logged_by,
      status,
      order_id
    ) VALUES (
      COALESCE((r.created_at AT TIME ZONE 'Asia/Kolkata')::DATE, CURRENT_DATE),
      'bill_order',
      v_sales_node,
      v_client_node,
      ROUND(r.quoted_amount::NUMERIC, 2),
      'non_monetary',
      'laxmi_wood_craft',
      'kaccha_cash',
      'Order #' || COALESCE(r.order_number, LEFT(r.id::TEXT, 8)) || ' Accrual',
      COALESCE(r.owner_id, r.created_by, v_fallback_admin),
      'auto_approved',
      r.id
    );
  END LOOP;
END $$;
