-- ==============================================================================
-- Migration 034: Double-Entry Treasury Views & Atomic ACID RPCs
-- ==============================================================================

-- VIEW 1: Internal Wallet, Tijori & Bank Balances
DROP VIEW IF EXISTS public.fm_view_wallet_balances CASCADE;
CREATE OR REPLACE VIEW public.fm_view_wallet_balances WITH (security_invoker = true) AS
WITH flows AS (
  SELECT
    to_node_id AS node_id,
    medium,
    SUM(amount) AS inflow,
    0::NUMERIC AS outflow
  FROM public.fm_ledger_entries
  WHERE NOT is_voided AND medium IN ('cash', 'bank_upi', 'cheque')
  GROUP BY to_node_id, medium

  UNION ALL

  SELECT
    from_node_id AS node_id,
    medium,
    0::NUMERIC AS inflow,
    SUM(amount) AS outflow
  FROM public.fm_ledger_entries
  WHERE NOT is_voided AND medium IN ('cash', 'bank_upi', 'cheque')
  GROUP BY from_node_id, medium
)
SELECT
  n.id AS node_id,
  n.code,
  n.name,
  n.type,
  n.default_company,
  n.owner_user_id,
  COALESCE(SUM(CASE WHEN f.medium = 'cash' THEN f.inflow - f.outflow ELSE 0 END), 0) AS cash_balance,
  COALESCE(SUM(CASE WHEN f.medium IN ('bank_upi', 'cheque') THEN f.inflow - f.outflow ELSE 0 END), 0) AS bank_balance,
  COALESCE(SUM(f.inflow - f.outflow), 0) AS net_balance
FROM public.fm_nodes n
LEFT JOIN flows f ON n.id = f.node_id
WHERE n.type IN ('person_wallet', 'office_safe', 'company_bank', 'personal_draw') AND n.is_active
GROUP BY n.id, n.code, n.name, n.type, n.default_company, n.owner_user_id;

-- VIEW 2: External Party Khata Balances (Clients, Vendors, Karigars + Floating PDCs)
DROP VIEW IF EXISTS public.fm_view_party_balances CASCADE;
CREATE OR REPLACE VIEW public.fm_view_party_balances WITH (security_invoker = true) AS
WITH party_flows AS (
  SELECT
    n.id AS node_id,
    n.name,
    n.type,
    n.phone_number,
    n.default_company,
    n.default_category_id,
    n.customer_id,
    n.worker_id,
    COALESCE(SUM(CASE WHEN le.to_node_id = n.id THEN le.amount ELSE 0 END), 0) AS total_debit,
    COALESCE(SUM(CASE WHEN le.from_node_id = n.id THEN le.amount ELSE 0 END), 0) AS total_credit,
    COALESCE(SUM(
      CASE
        WHEN le.to_node_id = n.id AND le.bill_type = 'pakka_billed' THEN le.amount
        WHEN le.from_node_id = n.id AND le.bill_type = 'pakka_billed' THEN -le.amount
        ELSE 0
      END
    ), 0) AS raw_pakka_net,
    MAX(le.entry_date) AS last_tx_date
  FROM public.fm_nodes n
  LEFT JOIN public.fm_ledger_entries le
    ON (le.to_node_id = n.id OR le.from_node_id = n.id)
    AND NOT le.is_voided
    AND le.status <> 'rejected'
  WHERE n.type IN ('client', 'vendor', 'karigar') AND n.is_active
  GROUP BY n.id, n.name, n.type, n.phone_number, n.default_company, n.default_category_id, n.customer_id, n.worker_id
),
pdc_totals AS (
  SELECT
    party_node_id,
    COUNT(*) AS floating_pdc_count,
    COALESCE(SUM(amount), 0) AS floating_pdc_amount
  FROM public.fm_cheques
  WHERE status IN ('issued_received', 'deposited', 'extended')
  GROUP BY party_node_id
)
SELECT
  pf.node_id,
  pf.name,
  pf.type,
  pf.phone_number,
  pf.default_company,
  pf.default_category_id,
  pf.customer_id,
  pf.worker_id,
  pf.total_debit,
  pf.total_credit,
  CASE
    WHEN pf.type = 'client' THEN (pf.total_debit - pf.total_credit)
    ELSE (pf.total_credit - pf.total_debit)
  END AS net_outstanding,
  CASE
    WHEN pf.type = 'client' THEN pf.raw_pakka_net
    ELSE -pf.raw_pakka_net
  END AS pakka_outstanding,
  COALESCE(pt.floating_pdc_count, 0) AS floating_pdc_count,
  COALESCE(pt.floating_pdc_amount, 0) AS floating_pdc_amount,
  pf.last_tx_date
FROM party_flows pf
LEFT JOIN pdc_totals pt ON pt.party_node_id = pf.node_id;

-- VIEW 3: Pending Boss Approvals (Excludes companion bill_order legs)
DROP VIEW IF EXISTS public.fm_view_pending_approvals CASCADE;
CREATE OR REPLACE VIEW public.fm_view_pending_approvals WITH (security_invoker = true) AS
SELECT
  le.id,
  le.tx_group_id,
  le.entry_date,
  le.created_at,
  le.ui_action,
  le.amount,
  le.medium,
  le.company,
  le.description,
  le.receipt_url,
  n_from.name AS source_name,
  n_to.name AS target_name,
  COALESCE(u.full_name, u.email, 'Workshop Member') AS logged_by_name,
  n_behalf.name AS on_behalf_of_name
FROM public.fm_ledger_entries le
JOIN public.fm_nodes n_from ON n_from.id = le.from_node_id
JOIN public.fm_nodes n_to ON n_to.id = le.to_node_id
JOIN public.users u ON u.id = le.logged_by
LEFT JOIN public.fm_nodes n_behalf ON n_behalf.id = le.on_behalf_of_node_id
WHERE le.status = 'pending'
  AND NOT le.is_voided
  AND le.ui_action IN ('spot_expense', 'kasar_discount')
ORDER BY le.created_at DESC;

-- VIEW 4: Today's Pulse (Monetary Inflow vs Outflow per Company)
DROP VIEW IF EXISTS public.fm_view_today_pulse CASCADE;
CREATE OR REPLACE VIEW public.fm_view_today_pulse WITH (security_invoker = true) AS
SELECT
  company,
  COALESCE(SUM(CASE WHEN ui_action = 'money_in' AND medium IN ('cash', 'bank_upi', 'cheque') THEN amount ELSE 0 END), 0) AS money_in_today,
  COALESCE(SUM(CASE WHEN ui_action IN ('spot_expense', 'party_payment', 'personal_draw') AND medium IN ('cash', 'bank_upi', 'cheque') THEN amount ELSE 0 END), 0) AS money_out_today
FROM public.fm_ledger_entries
WHERE entry_date = CURRENT_DATE
  AND NOT is_voided
GROUP BY company;

-- VIEW 5: Monthly Category Expense Analytics (Pakka vs Kaccha)
DROP VIEW IF EXISTS public.fm_view_category_expenses CASCADE;
CREATE OR REPLACE VIEW public.fm_view_category_expenses WITH (security_invoker = true) AS
SELECT
  n.id AS category_id,
  n.code AS category_code,
  n.name AS category_name,
  le.company,
  DATE_TRUNC('month', le.entry_date)::DATE AS expense_month,
  COUNT(le.id) AS tx_count,
  COALESCE(SUM(le.amount), 0) AS total_amount,
  COALESCE(SUM(CASE WHEN le.bill_type = 'pakka_billed' THEN le.amount ELSE 0 END), 0) AS pakka_amount,
  COALESCE(SUM(CASE WHEN le.bill_type = 'kaccha_cash' THEN le.amount ELSE 0 END), 0) AS kaccha_amount
FROM public.fm_nodes n
JOIN public.fm_ledger_entries le ON le.to_node_id = n.id
WHERE n.type = 'expense_category'
  AND NOT le.is_voided
  AND le.status IN ('auto_approved', 'approved')
GROUP BY n.id, n.code, n.name, le.company, DATE_TRUNC('month', le.entry_date)::DATE;

-- VIEW 6: Inter-Company Transfers (LI <-> LWC)
DROP VIEW IF EXISTS public.fm_view_intercompany_transfers CASCADE;
CREATE OR REPLACE VIEW public.fm_view_intercompany_transfers WITH (security_invoker = true) AS
SELECT
  le.id,
  le.entry_date,
  le.created_at,
  le.amount,
  le.medium,
  le.description,
  n_from.name AS from_bank_name,
  n_to.name AS to_bank_name,
  COALESCE(u.full_name, u.email, 'Workshop Member') AS logged_by_name
FROM public.fm_ledger_entries le
JOIN public.fm_nodes n_from ON n_from.id = le.from_node_id
JOIN public.fm_nodes n_to ON n_to.id = le.to_node_id
JOIN public.users u ON u.id = le.logged_by
WHERE le.ui_action = 'inter_company'
  AND NOT le.is_voided
ORDER BY le.entry_date DESC, le.created_at DESC;

-- ==============================================================================
-- RPC 1: Log Spot Expense (Atomic 1 or 2-leg posting + > 500 Boss gate)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.fm_rpc_log_spot_expense(
  p_wallet_node_id UUID,
  p_category_node_id UUID,
  p_vendor_node_id UUID,
  p_amount NUMERIC,
  p_medium public.fm_payment_medium,
  p_company public.fm_company_tag,
  p_bill_type public.fm_billing_type,
  p_description TEXT,
  p_receipt_url TEXT,
  p_logged_by UUID,
  p_on_behalf_of_node_id UUID DEFAULT NULL,
  p_entry_date DATE DEFAULT CURRENT_DATE
) RETURNS UUID AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_role TEXT := COALESCE(public.get_role(), (SELECT role::TEXT FROM public.users WHERE id = auth.uid()));
  v_group_id UUID := gen_random_uuid();
  v_status public.fm_approval_status;
  v_primary_entry_id UUID;
BEGIN
  IF v_actor_id IS NULL OR v_role NOT IN ('admin', 'manager') THEN
    RAISE EXCEPTION 'Forbidden: Authenticated workshop member required';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be greater than 0';
  END IF;

  v_status := CASE WHEN p_amount > 500 THEN 'pending'::public.fm_approval_status ELSE 'auto_approved'::public.fm_approval_status END;

  IF p_vendor_node_id IS NOT NULL THEN
    -- Leg 1: Accrual (Vendor -> Category)
    INSERT INTO public.fm_ledger_entries (
      tx_group_id, entry_date, ui_action, from_node_id, to_node_id, amount, medium, company,
      bill_type, description, receipt_url, logged_by, on_behalf_of_node_id, status
    ) VALUES (
      v_group_id, p_entry_date, 'bill_order', p_vendor_node_id, p_category_node_id, p_amount, 'non_monetary', p_company,
      p_bill_type, p_description, p_receipt_url, v_actor_id, p_on_behalf_of_node_id, v_status
    );

    -- Leg 2: Payment (Wallet -> Vendor)
    INSERT INTO public.fm_ledger_entries (
      tx_group_id, entry_date, ui_action, from_node_id, to_node_id, amount, medium, company,
      bill_type, description, receipt_url, logged_by, on_behalf_of_node_id, status
    ) VALUES (
      v_group_id, p_entry_date, 'spot_expense', p_wallet_node_id, p_vendor_node_id, p_amount, p_medium, p_company,
      p_bill_type, p_description, p_receipt_url, v_actor_id, p_on_behalf_of_node_id, v_status
    ) RETURNING id INTO v_primary_entry_id;

    UPDATE public.fm_nodes SET last_used_at = now() WHERE id IN (p_vendor_node_id, p_category_node_id, p_wallet_node_id);
  ELSE
    INSERT INTO public.fm_ledger_entries (
      tx_group_id, entry_date, ui_action, from_node_id, to_node_id, amount, medium, company,
      bill_type, description, receipt_url, logged_by, on_behalf_of_node_id, status
    ) VALUES (
      v_group_id, p_entry_date, 'spot_expense', p_wallet_node_id, p_category_node_id, p_amount, p_medium, p_company,
      p_bill_type, p_description, p_receipt_url, v_actor_id, p_on_behalf_of_node_id, v_status
    ) RETURNING id INTO v_primary_entry_id;

    UPDATE public.fm_nodes SET last_used_at = now() WHERE id IN (p_category_node_id, p_wallet_node_id);
  END IF;

  RETURN v_primary_entry_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ==============================================================================
-- RPC 2: Admin (Boss) Approve or Reject Pending Entry (Atomic Custody Routing)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.fm_rpc_boss_decide_entry(
  p_entry_id UUID,
  p_decision public.fm_approval_status,
  p_rejection_reason TEXT DEFAULT NULL
) RETURNS VOID AS $$
DECLARE
  v_role TEXT;
  v_actor_id UUID := auth.uid();
  v_entry RECORD;
  v_draw_node_id UUID;
BEGIN
  v_role := COALESCE(public.get_role(), (SELECT role::TEXT FROM public.users WHERE id = v_actor_id));
  IF v_role IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'Forbidden: Only admins can approve or reject treasury entries';
  END IF;

  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid decision: must be approved or rejected';
  END IF;

  SELECT * INTO v_entry FROM public.fm_ledger_entries WHERE id = p_entry_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Entry not found';
  END IF;
  IF v_entry.is_voided OR v_entry.status <> 'pending' THEN
    RAISE EXCEPTION 'Entry is no longer pending approval';
  END IF;

  IF p_decision = 'approved' THEN
    UPDATE public.fm_ledger_entries
    SET status = 'approved', approved_by = v_actor_id, approved_at = now()
    WHERE tx_group_id = v_entry.tx_group_id AND NOT is_voided;
  ELSE
    IF v_entry.medium = 'non_monetary' THEN
      UPDATE public.fm_ledger_entries
      SET status = 'rejected', is_voided = true, approved_by = v_actor_id,
          approved_at = now(), rejection_reason = p_rejection_reason
      WHERE tx_group_id = v_entry.tx_group_id;
    ELSE
      -- Resolve personal draw target from on_behalf_of wallet -> source wallet -> fallback DRAW_UNASSIGNED
      SELECT COALESCE(
        (SELECT linked_draw_node_id FROM public.fm_nodes WHERE id = v_entry.on_behalf_of_node_id),
        (SELECT linked_draw_node_id FROM public.fm_nodes WHERE id = v_entry.from_node_id),
        (SELECT id FROM public.fm_nodes WHERE code = 'DRAW_UNASSIGNED' LIMIT 1)
      ) INTO v_draw_node_id;

      UPDATE public.fm_ledger_entries
      SET is_voided = true, status = 'rejected', approved_by = v_actor_id, approved_at = now()
      WHERE tx_group_id = v_entry.tx_group_id AND id <> p_entry_id;

      UPDATE public.fm_ledger_entries
      SET status = 'rejected',
          original_to_node_id = to_node_id,
          to_node_id = v_draw_node_id,
          ui_action = 'personal_draw',
          approved_by = v_actor_id,
          approved_at = now(),
          rejection_reason = COALESCE(NULLIF(p_rejection_reason, ''), 'Rejected by Boss -> converted to Personal Draw')
      WHERE id = p_entry_id;
    END IF;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ==============================================================================
-- RPC 3: PDC Cheque Lifecycle Transition (Ledger Isolation Until Cleared)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.fm_rpc_update_cheque_status(
  p_cheque_id UUID,
  p_new_status public.fm_cheque_status,
  p_user_id UUID,
  p_new_date DATE DEFAULT NULL,
  p_notes TEXT DEFAULT NULL
) RETURNS VOID AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_role TEXT := COALESCE(public.get_role(), (SELECT role::TEXT FROM public.users WHERE id = auth.uid()));
  v_chq RECORD;
  v_ledger_id UUID;
BEGIN
  IF v_actor_id IS NULL OR v_role NOT IN ('admin', 'manager') THEN
    RAISE EXCEPTION 'Forbidden: Authenticated workshop member required';
  END IF;

  SELECT * INTO v_chq FROM public.fm_cheques WHERE id = p_cheque_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cheque not found';
  END IF;

  IF v_chq.status IN ('bounced', 'cancelled') THEN
    RAISE EXCEPTION 'Cheque in terminal state (%) cannot be transitioned', v_chq.status;
  END IF;

  IF v_chq.status = 'cleared' AND p_new_status NOT IN ('bounced', 'cancelled') THEN
    RAISE EXCEPTION 'Cleared cheque can only transition to bounced or cancelled';
  END IF;

  IF p_new_status = 'cleared' AND v_chq.status <> 'cleared' THEN
    INSERT INTO public.fm_ledger_entries (
      entry_date, ui_action, from_node_id, to_node_id, amount, medium, company,
      bill_type, description, logged_by, status
    ) VALUES (
      CURRENT_DATE,
      CASE WHEN v_chq.direction = 'incoming' THEN 'money_in'::public.fm_ui_action ELSE 'party_payment'::public.fm_ui_action END,
      CASE WHEN v_chq.direction = 'incoming' THEN v_chq.party_node_id ELSE v_chq.company_bank_node_id END,
      CASE WHEN v_chq.direction = 'incoming' THEN v_chq.company_bank_node_id ELSE v_chq.party_node_id END,
      v_chq.amount,
      'cheque',
      v_chq.company,
      'pakka_billed',
      'Cheque #' || v_chq.cheque_number || ' Cleared',
      v_actor_id,
      'auto_approved'
    ) RETURNING id INTO v_ledger_id;

    UPDATE public.fm_cheques
    SET status = 'cleared', cleared_ledger_entry_id = v_ledger_id, notes = COALESCE(p_notes, notes)
    WHERE id = p_cheque_id;

  ELSIF p_new_status IN ('bounced', 'cancelled') THEN
    IF v_chq.cleared_ledger_entry_id IS NOT NULL THEN
      UPDATE public.fm_ledger_entries SET is_voided = true WHERE id = v_chq.cleared_ledger_entry_id;
    END IF;
    UPDATE public.fm_cheques
    SET status = p_new_status,
        cleared_ledger_entry_id = NULL,
        bounced_reason = CASE WHEN p_new_status = 'bounced' THEN p_notes ELSE bounced_reason END,
        notes = COALESCE(p_notes, notes)
    WHERE id = p_cheque_id;

  ELSIF p_new_status = 'extended' THEN
    IF p_new_date IS NULL THEN
      RAISE EXCEPTION 'New cheque date required to extend cheque';
    END IF;
    UPDATE public.fm_cheques
    SET status = 'extended', cheque_date = p_new_date, notes = COALESCE(p_notes, notes)
    WHERE id = p_cheque_id;

  ELSE
    UPDATE public.fm_cheques SET status = p_new_status, notes = COALESCE(p_notes, notes) WHERE id = p_cheque_id;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ==============================================================================
-- RPC 4: Non-Monetary Accrual Bill, Karigar Work & Kasar Discount
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.fm_rpc_log_bill_or_kasar(
  p_action_kind TEXT,
  p_party_node_id UUID,
  p_category_node_id UUID,
  p_amount NUMERIC,
  p_company public.fm_company_tag,
  p_bill_type public.fm_billing_type,
  p_description TEXT,
  p_receipt_url TEXT,
  p_logged_by UUID,
  p_entry_date DATE DEFAULT CURRENT_DATE
) RETURNS UUID AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_role TEXT := COALESCE(public.get_role(), (SELECT role::TEXT FROM public.users WHERE id = auth.uid()));
  v_from_node UUID;
  v_to_node UUID;
  v_ui_action public.fm_ui_action;
  v_status public.fm_approval_status := 'auto_approved';
  v_sales_node UUID;
  v_karigar_cat UUID;
  v_kasar_cat UUID;
  v_raw_mat_cat UUID;
  v_entry_id UUID;
BEGIN
  IF v_actor_id IS NULL OR v_role NOT IN ('admin', 'manager') THEN
    RAISE EXCEPTION 'Forbidden: Authenticated workshop member required';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be greater than 0';
  END IF;

  SELECT id INTO v_sales_node FROM public.fm_nodes WHERE code = 'SYS_SALES_REVENUE';
  SELECT id INTO v_karigar_cat FROM public.fm_nodes WHERE code = 'CAT_KARIGAR_LABOR';
  SELECT id INTO v_kasar_cat FROM public.fm_nodes WHERE code = 'CAT_KASAR_DISCOUNT';
  SELECT id INTO v_raw_mat_cat FROM public.fm_nodes WHERE code = 'CAT_RAW_MATERIAL';

  IF p_action_kind = 'client_order' THEN
    v_from_node := v_sales_node;
    v_to_node := p_party_node_id;
    v_ui_action := 'bill_order';
  ELSIF p_action_kind = 'vendor_bill' THEN
    v_from_node := p_party_node_id;
    v_to_node := COALESCE(p_category_node_id, v_raw_mat_cat);
    v_ui_action := 'bill_order';
  ELSIF p_action_kind = 'karigar_work' THEN
    v_from_node := p_party_node_id;
    v_to_node := v_karigar_cat;
    v_ui_action := 'bill_order';
  ELSIF p_action_kind = 'client_kasar' THEN
    v_from_node := p_party_node_id;
    v_to_node := v_kasar_cat;
    v_ui_action := 'kasar_discount';
    IF p_amount > 500 THEN v_status := 'pending'; END IF;
  ELSIF p_action_kind = 'vendor_kasar' THEN
    v_from_node := v_kasar_cat;
    v_to_node := p_party_node_id;
    v_ui_action := 'kasar_discount';
  ELSE
    RAISE EXCEPTION 'Invalid action_kind: %', p_action_kind;
  END IF;

  INSERT INTO public.fm_ledger_entries (
    entry_date, ui_action, from_node_id, to_node_id, amount, medium, company,
    bill_type, description, receipt_url, logged_by, status
  ) VALUES (
    p_entry_date, v_ui_action, v_from_node, v_to_node, p_amount, 'non_monetary', p_company,
    p_bill_type, p_description, p_receipt_url, v_actor_id, v_status
  ) RETURNING id INTO v_entry_id;

  UPDATE public.fm_nodes SET last_used_at = now() WHERE id = p_party_node_id;
  RETURN v_entry_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ==============================================================================
-- RPC 5: Post Monthly EMI Auto-Debit (Single-Month Idempotency)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.fm_rpc_post_emi_debit(
  p_emi_id UUID,
  p_logged_by UUID
) RETURNS UUID AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_role TEXT := COALESCE(public.get_role(), (SELECT role::TEXT FROM public.users WHERE id = auth.uid()));
  v_emi RECORD;
  v_current_month DATE := DATE_TRUNC('month', CURRENT_DATE)::DATE;
  v_entry_id UUID;
BEGIN
  IF v_actor_id IS NULL OR v_role NOT IN ('admin', 'manager') THEN
    RAISE EXCEPTION 'Forbidden: Authenticated workshop member required';
  END IF;

  SELECT * INTO v_emi FROM public.fm_recurring_emis WHERE id = p_emi_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'EMI schedule not found';
  END IF;

  IF NOT v_emi.is_active OR (v_emi.remaining_installments IS NOT NULL AND v_emi.remaining_installments <= 0) THEN
    RAISE EXCEPTION 'EMI schedule is inactive or completed';
  END IF;

  IF v_emi.last_posted_month = v_current_month THEN
    RAISE EXCEPTION 'EMI_ALREADY_POSTED: This EMI has already been posted for the current month';
  END IF;

  INSERT INTO public.fm_ledger_entries (
    entry_date, ui_action, from_node_id, to_node_id, amount, medium, company,
    bill_type, description, logged_by, status
  ) VALUES (
    CURRENT_DATE,
    'spot_expense',
    v_emi.company_bank_node_id,
    v_emi.expense_category_node_id,
    v_emi.amount,
    'bank_upi',
    v_emi.company,
    'pakka_billed',
    'EMI Auto-Debit: ' || v_emi.title,
    v_actor_id,
    'auto_approved'
  ) RETURNING id INTO v_entry_id;

  UPDATE public.fm_recurring_emis
  SET last_posted_month = v_current_month,
      remaining_installments = CASE
        WHEN remaining_installments IS NOT NULL AND remaining_installments > 0
        THEN remaining_installments - 1
        ELSE remaining_installments
      END,
      is_active = CASE
        WHEN remaining_installments = 1 THEN false
        ELSE is_active
      END
  WHERE id = p_emi_id;

  RETURN v_entry_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ==============================================================================
-- RPC 6: Physical Cash & Bank Reconciliation
-- ==============================================================================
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

  SELECT
    CASE WHEN p_medium = 'cash' THEN cash_balance ELSE bank_balance END,
    type
  INTO v_expected, v_node_type
  FROM public.fm_view_wallet_balances
  WHERE node_id = p_node_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target wallet or bank node not found';
  END IF;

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
      IF v_node_type = 'company_bank' OR p_shortage_handling = 'bank_charges' THEN
        v_to_node := v_bank_charges_cat;
      ELSIF p_shortage_handling = 'personal_draw' THEN
        SELECT COALESCE(
          (SELECT linked_draw_node_id FROM public.fm_nodes WHERE id = p_node_id),
          (SELECT id FROM public.fm_nodes WHERE code = 'DRAW_UNASSIGNED' LIMIT 1)
        ) INTO v_draw_node;
        v_to_node := v_draw_node;
      ELSE
        v_to_node := COALESCE(p_expense_category_id, v_food_cat);
        IF ABS(v_diff) > 500 THEN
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
    p_node_id, p_medium, v_expected, p_actual_balance,
    v_adj_entry_id, p_notes, v_actor_id
  ) RETURNING id INTO v_recon_id;

  RETURN v_recon_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ==============================================================================
-- RPC 7: Admin Day-1 Opening Balance Wizard Seeder
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.fm_rpc_seed_opening_balance(
  p_wallet_seeds JSONB,
  p_party_seeds JSONB,
  p_pdc_seeds JSONB
) RETURNS VOID AS $$
DECLARE
  v_role TEXT;
  v_actor_id UUID := auth.uid();
  v_equity_node_id UUID;
  v_group_id UUID := gen_random_uuid();
  v_item JSONB;
  v_target_node_id UUID;
  v_bank_node_id UUID;
  v_cash NUMERIC;
  v_bank NUMERIC;
  v_pakka NUMERIC;
  v_kaccha NUMERIC;
BEGIN
  v_role := COALESCE(public.get_role(), (SELECT role::TEXT FROM public.users WHERE id = v_actor_id));
  IF v_role IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'Forbidden: Only admins can seed opening balances';
  END IF;

  SELECT id INTO v_equity_node_id FROM public.fm_nodes WHERE code = 'SYS_OPENING_EQUITY';

  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_wallet_seeds, '[]'::jsonb))
  LOOP
    SELECT id INTO v_target_node_id FROM public.fm_nodes WHERE code = (v_item->>'node_code');
    CONTINUE WHEN v_target_node_id IS NULL;

    v_cash := COALESCE((v_item->>'cash_amount')::NUMERIC, 0);
    v_bank := COALESCE((v_item->>'bank_amount')::NUMERIC, 0);

    IF v_cash > 0 THEN
      INSERT INTO public.fm_ledger_entries (
        tx_group_id, ui_action, from_node_id, to_node_id, amount, medium, company, bill_type, description, logged_by, status
      ) VALUES (
        v_group_id, 'reconciliation_adj', v_equity_node_id, v_target_node_id, v_cash, 'cash',
        (v_item->>'company')::public.fm_company_tag, 'kaccha_cash', 'Day-1 Opening Cash Balance', v_actor_id, 'auto_approved'
      );
    END IF;

    IF v_bank > 0 THEN
      INSERT INTO public.fm_ledger_entries (
        tx_group_id, ui_action, from_node_id, to_node_id, amount, medium, company, bill_type, description, logged_by, status
      ) VALUES (
        v_group_id, 'reconciliation_adj', v_equity_node_id, v_target_node_id, v_bank, 'bank_upi',
        (v_item->>'company')::public.fm_company_tag,
        CASE WHEN (v_item->>'node_code') LIKE 'BANK_%' THEN 'pakka_billed'::public.fm_billing_type ELSE 'kaccha_cash'::public.fm_billing_type END,
        'Day-1 Opening Bank Balance', v_actor_id, 'auto_approved'
      );
    ELSIF v_bank < 0 THEN
      INSERT INTO public.fm_ledger_entries (
        tx_group_id, ui_action, from_node_id, to_node_id, amount, medium, company, bill_type, description, logged_by, status
      ) VALUES (
        v_group_id, 'reconciliation_adj', v_target_node_id, v_equity_node_id, ABS(v_bank), 'bank_upi',
        (v_item->>'company')::public.fm_company_tag, 'kaccha_cash', 'Day-1 Opening Reimbursement Due', v_actor_id, 'auto_approved'
      );
    END IF;
  END LOOP;

  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_party_seeds, '[]'::jsonb))
  LOOP
    SELECT id INTO v_target_node_id FROM public.fm_nodes
    WHERE LOWER(name) = LOWER(v_item->>'name') AND type = (v_item->>'type')::public.fm_node_type LIMIT 1;

    IF v_target_node_id IS NULL THEN
      INSERT INTO public.fm_nodes (name, type, phone_number, default_company)
      VALUES (
        v_item->>'name',
        (v_item->>'type')::public.fm_node_type,
        NULLIF(v_item->>'phone', ''),
        (v_item->>'company')::public.fm_company_tag
      ) RETURNING id INTO v_target_node_id;
    END IF;

    v_pakka := COALESCE((v_item->>'pakka_amount')::NUMERIC, 0);
    v_kaccha := COALESCE((v_item->>'kaccha_amount')::NUMERIC, 0);

    IF v_pakka > 0 THEN
      INSERT INTO public.fm_ledger_entries (
        tx_group_id, ui_action, from_node_id, to_node_id, amount, medium, company, bill_type, description, logged_by, status
      ) VALUES (
        v_group_id, 'bill_order',
        CASE WHEN (v_item->>'type') = 'client' THEN v_equity_node_id ELSE v_target_node_id END,
        CASE WHEN (v_item->>'type') = 'client' THEN v_target_node_id ELSE v_equity_node_id END,
        v_pakka, 'non_monetary', (v_item->>'company')::public.fm_company_tag, 'pakka_billed',
        'Day-1 Opening Balance (Pakka)', v_actor_id, 'auto_approved'
      );
    END IF;

    IF v_kaccha > 0 THEN
      INSERT INTO public.fm_ledger_entries (
        tx_group_id, ui_action, from_node_id, to_node_id, amount, medium, company, bill_type, description, logged_by, status
      ) VALUES (
        v_group_id, 'bill_order',
        CASE WHEN (v_item->>'type') = 'client' THEN v_equity_node_id ELSE v_target_node_id END,
        CASE WHEN (v_item->>'type') = 'client' THEN v_target_node_id ELSE v_equity_node_id END,
        v_kaccha, 'non_monetary', (v_item->>'company')::public.fm_company_tag, 'kaccha_cash',
        'Day-1 Opening Balance (Kaccha)', v_actor_id, 'auto_approved'
      );
    END IF;
  END LOOP;

  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_pdc_seeds, '[]'::jsonb))
  LOOP
    SELECT id INTO v_bank_node_id FROM public.fm_nodes WHERE code = (v_item->>'bank_code');
    CONTINUE WHEN v_bank_node_id IS NULL;

    SELECT id INTO v_target_node_id FROM public.fm_nodes
    WHERE LOWER(name) = LOWER(v_item->>'party_name') AND type = (v_item->>'party_type')::public.fm_node_type LIMIT 1;

    IF v_target_node_id IS NULL THEN
      INSERT INTO public.fm_nodes (name, type, default_company)
      VALUES (
        v_item->>'party_name',
        (v_item->>'party_type')::public.fm_node_type,
        (v_item->>'company')::public.fm_company_tag
      ) RETURNING id INTO v_target_node_id;
    END IF;

    INSERT INTO public.fm_cheques (
      direction, cheque_number, cheque_date, amount, company, company_bank_node_id, party_node_id, status, logged_by, notes
    ) VALUES (
      v_item->>'direction',
      v_item->>'cheque_number',
      (v_item->>'cheque_date')::DATE,
      (v_item->>'amount')::NUMERIC,
      (v_item->>'company')::public.fm_company_tag,
      v_bank_node_id,
      v_target_node_id,
      'issued_received',
      v_actor_id,
      'Seeded via Opening Balance Wizard'
    );
  END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ==============================================================================
-- View & RPC Privilege Hardening (Revoke PUBLIC/anon, allow authenticated only)
-- ==============================================================================
REVOKE ALL ON public.fm_view_wallet_balances FROM PUBLIC, anon;
REVOKE ALL ON public.fm_view_party_balances FROM PUBLIC, anon;
REVOKE ALL ON public.fm_view_pending_approvals FROM PUBLIC, anon;
REVOKE ALL ON public.fm_view_today_pulse FROM PUBLIC, anon;
REVOKE ALL ON public.fm_view_category_expenses FROM PUBLIC, anon;
REVOKE ALL ON public.fm_view_intercompany_transfers FROM PUBLIC, anon;

GRANT SELECT ON public.fm_view_wallet_balances TO authenticated;
GRANT SELECT ON public.fm_view_party_balances TO authenticated;
GRANT SELECT ON public.fm_view_pending_approvals TO authenticated;
GRANT SELECT ON public.fm_view_today_pulse TO authenticated;
GRANT SELECT ON public.fm_view_category_expenses TO authenticated;
GRANT SELECT ON public.fm_view_intercompany_transfers TO authenticated;

REVOKE ALL ON FUNCTION public.fm_rpc_log_spot_expense(UUID, UUID, UUID, NUMERIC, public.fm_payment_medium, public.fm_company_tag, public.fm_billing_type, TEXT, TEXT, UUID, UUID, DATE) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.fm_rpc_boss_decide_entry(UUID, public.fm_approval_status, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.fm_rpc_update_cheque_status(UUID, public.fm_cheque_status, UUID, DATE, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.fm_rpc_log_bill_or_kasar(TEXT, UUID, UUID, NUMERIC, public.fm_company_tag, public.fm_billing_type, TEXT, TEXT, UUID, DATE) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.fm_rpc_post_emi_debit(UUID, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.fm_rpc_submit_reconciliation(UUID, public.fm_payment_medium, NUMERIC, TEXT, UUID, public.fm_company_tag, TEXT, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.fm_rpc_seed_opening_balance(JSONB, JSONB, JSONB) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.fm_rpc_log_spot_expense(UUID, UUID, UUID, NUMERIC, public.fm_payment_medium, public.fm_company_tag, public.fm_billing_type, TEXT, TEXT, UUID, UUID, DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fm_rpc_boss_decide_entry(UUID, public.fm_approval_status, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fm_rpc_update_cheque_status(UUID, public.fm_cheque_status, UUID, DATE, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fm_rpc_log_bill_or_kasar(TEXT, UUID, UUID, NUMERIC, public.fm_company_tag, public.fm_billing_type, TEXT, TEXT, UUID, DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fm_rpc_post_emi_debit(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fm_rpc_submit_reconciliation(UUID, public.fm_payment_medium, NUMERIC, TEXT, UUID, public.fm_company_tag, TEXT, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fm_rpc_seed_opening_balance(JSONB, JSONB, JSONB) TO authenticated;
