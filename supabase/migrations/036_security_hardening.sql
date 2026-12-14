-- ==============================================================================
-- Migration 036: End-to-End Security, RLS, View, Storage & Atomic RPC Hardening
-- ==============================================================================

-- 1. Remove surviving legacy manager self-update RLS policy (prevents role -> admin escalation)
DROP POLICY IF EXISTS "Manager can update own user profile" ON public.users;

-- 2. Prevent client metadata role injection in handle_new_user() + pin search_path on SECURITY DEFINER triggers
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.users (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NULLIF(NEW.raw_user_meta_data->>'full_name', ''), 'New User'),
    COALESCE((NEW.raw_app_meta_data->>'role')::public.user_role, 'manager'::public.user_role)
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

ALTER FUNCTION public.sync_role_to_jwt_claims() SET search_path = public, auth;
ALTER FUNCTION public.process_audit_log() SET search_path = public;

-- 3. Protect public.order_financials view from unauthenticated anon access
ALTER VIEW public.order_financials SET (security_invoker = true);
REVOKE ALL ON public.order_financials FROM PUBLIC, anon;
GRANT SELECT ON public.order_financials TO authenticated;

-- 4. Tighten fm_ledger_entries manager INSERT policy (prevent status = 'approved' bypass or approved_by spoofing)
DROP POLICY IF EXISTS "Authenticated workshop members insert fm_ledger_entries" ON public.fm_ledger_entries;
CREATE POLICY "Authenticated workshop members insert fm_ledger_entries"
  ON public.fm_ledger_entries FOR INSERT TO authenticated
  WITH CHECK (
    public.get_role() IN ('admin', 'manager')
    AND logged_by = auth.uid()
    AND (
      public.get_role() = 'admin'
      OR (
        ui_action <> 'reconciliation_adj'
        AND approved_by IS NULL
        AND approved_at IS NULL
        AND (
          (ui_action IN ('spot_expense', 'kasar_discount') AND amount > 500 AND status = 'pending')
          OR (NOT (ui_action IN ('spot_expense', 'kasar_discount') AND amount > 500) AND status = 'auto_approved')
        )
      )
    )
  );

-- 5. Tighten permissive USING (true) SELECT policies on workshop tables
DROP POLICY IF EXISTS "Allow authenticated users to read settlements" ON public.payroll_settlements;
DROP POLICY IF EXISTS "Workshop members can read settlements" ON public.payroll_settlements;
CREATE POLICY "Workshop members can read settlements"
  ON public.payroll_settlements FOR SELECT TO authenticated
  USING (public.get_role() IN ('admin', 'manager'));

DROP POLICY IF EXISTS "Everyone can view order stages" ON public.order_stages;
DROP POLICY IF EXISTS "Workshop members can view order stages" ON public.order_stages;
CREATE POLICY "Workshop members can view order stages"
  ON public.order_stages FOR SELECT TO authenticated
  USING (public.get_role() IN ('admin', 'manager'));

DROP POLICY IF EXISTS "Everyone can view QC checks" ON public.qc_checks;
DROP POLICY IF EXISTS "Workshop members can view QC checks" ON public.qc_checks;
CREATE POLICY "Workshop members can view QC checks"
  ON public.qc_checks FOR SELECT TO authenticated
  USING (public.get_role() IN ('admin', 'manager'));

-- 6. Storage hardening: block anon bucket listing and allow workshop deletions on design-files
DROP POLICY IF EXISTS "Allow public reads from qc-photos" ON storage.objects;
DROP POLICY IF EXISTS "Allow workshop reads from qc-photos" ON storage.objects;
CREATE POLICY "Allow workshop reads from qc-photos"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'qc-photos' AND public.get_role() IN ('admin', 'manager'));

DROP POLICY IF EXISTS "Allow public reads from design-files" ON storage.objects;
DROP POLICY IF EXISTS "Allow workshop reads from design-files" ON storage.objects;
CREATE POLICY "Allow workshop reads from design-files"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'design-files' AND public.get_role() IN ('admin', 'manager'));

DROP POLICY IF EXISTS "Allow workshop deletes from design-files" ON storage.objects;
CREATE POLICY "Allow workshop deletes from design-files"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'design-files' AND public.get_role() IN ('admin', 'manager'));

-- 7. Duplicate-stage race prevention & non-negative financial CHECK constraints
CREATE UNIQUE INDEX IF NOT EXISTS uq_order_stages_item_stage
  ON public.order_stages(order_item_id, stage_key)
  WHERE order_item_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_order_stages_order_stage
  ON public.order_stages(order_id, stage_key)
  WHERE order_item_id IS NULL;

DO $$
BEGIN
  ALTER TABLE public.orders
    ADD CONSTRAINT chk_orders_quoted_amount_non_negative
    CHECK (quoted_amount IS NULL OR quoted_amount >= 0);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE public.order_items
    ADD CONSTRAINT chk_order_items_unit_price_non_negative
    CHECK (unit_price IS NULL OR unit_price >= 0);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE public.payroll_settlements
    ADD CONSTRAINT chk_payroll_settlements_non_negative
    CHECK (
      shifts_count >= 0
      AND daily_rate >= 0
      AND gross_wage >= 0
      AND advances_deducted >= 0
      AND net_paid >= 0
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 8. Harden fm_rpc_submit_reconciliation (FOR UPDATE lock, node type check, bank_charges bank-only, > 500 manager gate)
CREATE OR REPLACE FUNCTION public.fm_rpc_submit_reconciliation(
  p_node_id UUID,
  p_medium public.fm_payment_medium,
  p_actual_balance NUMERIC,
  p_shortage_handling TEXT,
  p_expense_category_id UUID,
  p_company public.fm_company_tag,
  p_notes TEXT,
  p_logged_by UUID
) RETURNS UUID AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_role TEXT := COALESCE(public.get_role(), (SELECT role::TEXT FROM public.users WHERE id = auth.uid()));
  v_expected NUMERIC := 0;
  v_diff NUMERIC := 0;
  v_node_type public.fm_node_type;
  v_draw_node UUID;
  v_equity_node UUID;
  v_bank_charges_cat UUID;
  v_food_cat UUID;
  v_from_node UUID;
  v_to_node UUID;
  v_status public.fm_approval_status := 'auto_approved';
  v_adj_entry_id UUID := NULL;
  v_recon_id UUID;
BEGIN
  IF v_actor_id IS NULL OR v_role NOT IN ('admin', 'manager') THEN
    RAISE EXCEPTION 'Forbidden: Authenticated workshop member required';
  END IF;

  IF p_medium NOT IN ('cash', 'bank_upi') THEN
    RAISE EXCEPTION 'Reconciliation medium must be cash or bank_upi';
  END IF;

  -- Lock target node first to serialize concurrent reconciliations on the same account
  SELECT type INTO v_node_type
  FROM public.fm_nodes
  WHERE id = p_node_id AND is_active
  FOR UPDATE;

  IF NOT FOUND OR v_node_type NOT IN ('person_wallet', 'office_safe', 'company_bank') THEN
    RAISE EXCEPTION 'Target wallet or bank node not found';
  END IF;

  IF v_node_type <> 'company_bank' AND p_shortage_handling = 'bank_charges' THEN
    RAISE EXCEPTION 'Bank charges shortage handling is valid only for company bank accounts';
  END IF;

  SELECT
    CASE WHEN p_medium = 'cash' THEN cash_balance ELSE bank_balance END
  INTO v_expected
  FROM public.fm_view_wallet_balances
  WHERE node_id = p_node_id;

  v_diff := p_actual_balance - COALESCE(v_expected, 0);

  SELECT id INTO v_equity_node FROM public.fm_nodes WHERE code = 'SYS_OPENING_EQUITY';
  SELECT id INTO v_bank_charges_cat FROM public.fm_nodes WHERE code = 'CAT_BANK_CHARGES';
  SELECT id INTO v_food_cat FROM public.fm_nodes WHERE code = 'CAT_FOOD_TEA';

  IF v_diff <> 0 THEN
    IF v_diff > 0 THEN
      v_from_node := v_equity_node;
      v_to_node := p_node_id;
      v_status := 'auto_approved';
    ELSE
      v_from_node := p_node_id;
      IF v_node_type = 'company_bank' AND p_shortage_handling = 'bank_charges' THEN
        v_to_node := v_bank_charges_cat;
      ELSIF p_shortage_handling = 'personal_draw' THEN
        SELECT COALESCE(
          (SELECT linked_draw_node_id FROM public.fm_nodes WHERE id = p_node_id),
          (SELECT id FROM public.fm_nodes WHERE code = 'DRAW_UNASSIGNED' LIMIT 1)
        ) INTO v_draw_node;
        v_to_node := v_draw_node;
      ELSE
        v_to_node := COALESCE(p_expense_category_id, v_food_cat);
        IF ABS(v_diff) > 500 AND v_role <> 'admin' THEN
          v_status := 'pending';
        END IF;
      END IF;
    END IF;

    INSERT INTO public.fm_ledger_entries (
      entry_date, ui_action, from_node_id, to_node_id, amount, medium, company,
      bill_type, description, logged_by, status
    ) VALUES (
      CURRENT_DATE,
      CASE WHEN v_diff < 0 AND v_status = 'pending' THEN 'spot_expense'::public.fm_ui_action ELSE 'reconciliation_adj'::public.fm_ui_action END,
      v_from_node,
      v_to_node,
      ABS(v_diff),
      p_medium,
      p_company,
      CASE WHEN v_node_type = 'company_bank' THEN 'pakka_billed'::public.fm_billing_type ELSE 'kaccha_cash'::public.fm_billing_type END,
      COALESCE(NULLIF(p_notes, ''), 'Reconciliation Adjustment (' || p_medium::TEXT || ')'),
      v_actor_id,
      v_status
    ) RETURNING id INTO v_adj_entry_id;
  END IF;

  INSERT INTO public.fm_reconciliations (
    node_id, medium, system_expected_balance, actual_counted_balance,
    adjustment_entry_id, notes, logged_by
  ) VALUES (
    p_node_id, p_medium, COALESCE(v_expected, 0), p_actual_balance,
    v_adj_entry_id, p_notes, v_actor_id
  ) RETURNING id INTO v_recon_id;

  RETURN v_recon_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 9. Atomic Payroll Settlement & Treasury Bridge RPC (locks settlement/worker rows & voids old group atomically)
CREATE OR REPLACE FUNCTION public.fm_rpc_settle_payroll_atomic(
  p_month TEXT,
  p_records JSONB,
  p_wallet_node_id UUID DEFAULT NULL,
  p_medium public.fm_payment_medium DEFAULT 'cash',
  p_company public.fm_company_tag DEFAULT 'laxmi_wood_craft',
  p_notes TEXT DEFAULT NULL,
  p_label TEXT DEFAULT NULL
) RETURNS UUID AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_role TEXT := COALESCE(public.get_role(), (SELECT role::TEXT FROM public.users WHERE id = auth.uid()));
  v_tx_group_id UUID := NULL;
  v_karigar_cat UUID;
  v_wallet_type public.fm_node_type;
  v_total_payout NUMERIC := 0;
  v_rec JSONB;
  v_worker_id UUID;
  v_old_groups UUID[] := '{}';
  v_old_group UUID;
BEGIN
  IF v_actor_id IS NULL OR v_role NOT IN ('admin', 'manager') THEN
    RAISE EXCEPTION 'Forbidden: Authenticated workshop member required';
  END IF;

  IF p_month IS NULL OR p_month !~ '^\d{4}-\d{2}$' THEN
    RAISE EXCEPTION 'Invalid payroll month format (expected YYYY-MM)';
  END IF;

  IF p_records IS NULL OR jsonb_typeof(p_records) <> 'array' OR jsonb_array_length(p_records) = 0 THEN
    RAISE EXCEPTION 'At least one payroll record is required';
  END IF;

  -- Serialize concurrent settlements on included workers & collect prior treasury tx groups
  FOR v_rec IN SELECT * FROM jsonb_array_elements(p_records)
  LOOP
    v_worker_id := (v_rec->>'worker_id')::UUID;
    PERFORM 1 FROM public.workers WHERE id = v_worker_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Worker not found: %', v_worker_id;
    END IF;

    SELECT treasury_tx_group_id INTO v_old_group
    FROM public.payroll_settlements
    WHERE worker_id = v_worker_id AND month = p_month
    FOR UPDATE;

    IF v_old_group IS NOT NULL THEN
      v_old_groups := array_append(v_old_groups, v_old_group);
    END IF;

    v_total_payout := v_total_payout + GREATEST(0, COALESCE((v_rec->>'net_paid')::NUMERIC, 0));
  END LOOP;

  IF p_wallet_node_id IS NOT NULL AND v_total_payout > 0 THEN
    SELECT type INTO v_wallet_type FROM public.fm_nodes WHERE id = p_wallet_node_id AND is_active;
    IF v_wallet_type NOT IN ('person_wallet', 'office_safe', 'company_bank') THEN
      RAISE EXCEPTION 'Invalid payout treasury account';
    END IF;

    SELECT id INTO v_karigar_cat FROM public.fm_nodes WHERE code = 'CAT_KARIGAR_LABOR';
    v_tx_group_id := gen_random_uuid();

    INSERT INTO public.fm_ledger_entries (
      tx_group_id, entry_date, ui_action, from_node_id, to_node_id, amount, medium, company,
      bill_type, description, logged_by, status
    ) VALUES (
      v_tx_group_id,
      CURRENT_DATE,
      'spot_expense',
      p_wallet_node_id,
      v_karigar_cat,
      v_total_payout,
      CASE WHEN p_medium IN ('bank_upi', 'cheque') THEN p_medium ELSE 'cash'::public.fm_payment_medium END,
      COALESCE(p_company, 'laxmi_wood_craft'::public.fm_company_tag),
      CASE WHEN p_medium = 'cash' THEN 'kaccha_cash'::public.fm_billing_type ELSE 'pakka_billed'::public.fm_billing_type END,
      COALESCE(NULLIF(p_notes, ''), NULLIF(p_label, ''), 'Monthly Payroll Settlement (' || p_month || ')'),
      v_actor_id,
      'auto_approved'
    );
  END IF;

  FOR v_rec IN SELECT * FROM jsonb_array_elements(p_records)
  LOOP
    INSERT INTO public.payroll_settlements (
      worker_id, month, shifts_count, daily_rate, gross_wage, advances_deducted,
      net_paid, carryover_balance, settled_by, settled_at, notes, treasury_tx_group_id
    ) VALUES (
      (v_rec->>'worker_id')::UUID,
      p_month,
      GREATEST(0, COALESCE((v_rec->>'shifts_count')::NUMERIC, 0)),
      GREATEST(0, COALESCE((v_rec->>'daily_rate')::NUMERIC, 0)),
      GREATEST(0, COALESCE((v_rec->>'gross_wage')::NUMERIC, 0)),
      GREATEST(0, COALESCE((v_rec->>'advances_deducted')::NUMERIC, 0)),
      GREATEST(0, COALESCE((v_rec->>'net_paid')::NUMERIC, 0)),
      COALESCE((v_rec->>'carryover_balance')::NUMERIC, 0),
      v_actor_id,
      NOW(),
      NULLIF(v_rec->>'notes', ''),
      v_tx_group_id
    )
    ON CONFLICT (worker_id, month) DO UPDATE SET
      shifts_count = EXCLUDED.shifts_count,
      daily_rate = EXCLUDED.daily_rate,
      gross_wage = EXCLUDED.gross_wage,
      advances_deducted = EXCLUDED.advances_deducted,
      net_paid = EXCLUDED.net_paid,
      carryover_balance = EXCLUDED.carryover_balance,
      settled_by = EXCLUDED.settled_by,
      settled_at = EXCLUDED.settled_at,
      notes = EXCLUDED.notes,
      treasury_tx_group_id = EXCLUDED.treasury_tx_group_id;
  END LOOP;

  IF array_length(v_old_groups, 1) > 0 THEN
    UPDATE public.fm_ledger_entries
    SET is_voided = TRUE
    WHERE tx_group_id = ANY(v_old_groups) AND NOT is_voided;
  END IF;

  RETURN v_tx_group_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.fm_rpc_settle_payroll_atomic(TEXT, JSONB, UUID, public.fm_payment_medium, public.fm_company_tag, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fm_rpc_settle_payroll_atomic(TEXT, JSONB, UUID, public.fm_payment_medium, public.fm_company_tag, TEXT, TEXT) TO authenticated;
