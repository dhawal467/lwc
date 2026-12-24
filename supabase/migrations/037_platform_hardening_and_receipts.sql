-- ==============================================================================
-- Migration 037: Platform Hardening, Partial Indexes, Private Receipt Bucket,
-- Financial Audit Triggers, Attendance Archive View & Atomic Settlement+Kasar
-- ==============================================================================

-- 1. Partial composite indexes for active order queues & pending PDC queries (PERF-05)
CREATE INDEX IF NOT EXISTS idx_orders_active_status_delivery
  ON public.orders(status, delivery_date)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_orders_active_created
  ON public.orders(created_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_fm_cheques_party_node
  ON public.fm_cheques(party_node_id, cheque_date)
  WHERE status IN ('issued_received', 'deposited', 'extended');

-- 2. Storage bucket MIME/size tightening & private treasury-receipts bucket (SEC-03, DIR-01)
UPDATE storage.buckets
SET file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
WHERE id IN ('qc-photos', 'design-files');

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'treasury-receipts',
  'treasury-receipts',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Allow authenticated uploads to qc-photos" ON storage.objects;
DROP POLICY IF EXISTS "Allow workshop uploads to qc-photos" ON storage.objects;
CREATE POLICY "Allow workshop uploads to qc-photos"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'qc-photos' AND public.get_role() IN ('admin', 'manager'));

DROP POLICY IF EXISTS "Allow authenticated uploads to design-files" ON storage.objects;
DROP POLICY IF EXISTS "Allow workshop uploads to design-files" ON storage.objects;
CREATE POLICY "Allow workshop uploads to design-files"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'design-files' AND public.get_role() IN ('admin', 'manager'));

DROP POLICY IF EXISTS "Allow workshop reads from treasury-receipts" ON storage.objects;
CREATE POLICY "Allow workshop reads from treasury-receipts"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'treasury-receipts' AND public.get_role() IN ('admin', 'manager'));

DROP POLICY IF EXISTS "Allow workshop uploads to treasury-receipts" ON storage.objects;
CREATE POLICY "Allow workshop uploads to treasury-receipts"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'treasury-receipts' AND public.get_role() IN ('admin', 'manager'));

DROP POLICY IF EXISTS "Allow workshop deletes from treasury-receipts" ON storage.objects;
CREATE POLICY "Allow workshop deletes from treasury-receipts"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'treasury-receipts' AND public.get_role() IN ('admin', 'manager'));

-- 3. Financial Audit Triggers parity (MIG-01, DIR-04)
DROP TRIGGER IF EXISTS audit_worker_advances ON public.worker_advances;
CREATE TRIGGER audit_worker_advances
  AFTER INSERT OR UPDATE OR DELETE ON public.worker_advances
  FOR EACH ROW EXECUTE FUNCTION public.process_audit_log();

DROP TRIGGER IF EXISTS audit_payroll_settlements ON public.payroll_settlements;
CREATE TRIGGER audit_payroll_settlements
  AFTER INSERT OR UPDATE OR DELETE ON public.payroll_settlements
  FOR EACH ROW EXECUTE FUNCTION public.process_audit_log();

DROP TRIGGER IF EXISTS audit_payment_ledger ON public.payment_ledger;
CREATE TRIGGER audit_payment_ledger
  AFTER INSERT OR UPDATE OR DELETE ON public.payment_ledger
  FOR EACH ROW EXECUTE FUNCTION public.process_audit_log();

DROP TRIGGER IF EXISTS audit_fm_ledger_entries ON public.fm_ledger_entries;
CREATE TRIGGER audit_fm_ledger_entries
  AFTER INSERT OR UPDATE OR DELETE ON public.fm_ledger_entries
  FOR EACH ROW EXECUTE FUNCTION public.process_audit_log();

DROP TRIGGER IF EXISTS audit_fm_cheques ON public.fm_cheques;
CREATE TRIGGER audit_fm_cheques
  AFTER INSERT OR UPDATE OR DELETE ON public.fm_cheques
  FOR EACH ROW EXECUTE FUNCTION public.process_audit_log();

-- 4. Attendance archive workshop read policy + RLS-respecting union view (TECH-05, DIR-04)
DROP POLICY IF EXISTS "Workshop members can read attendance_archive" ON public.attendance_archive;
CREATE POLICY "Workshop members can read attendance_archive"
  ON public.attendance_archive FOR SELECT TO authenticated
  USING (public.get_role() IN ('admin', 'manager'));

CREATE OR REPLACE VIEW public.worker_attendance_all
WITH (security_invoker = true) AS
SELECT
  id,
  worker_id,
  date,
  status,
  shifts_worked,
  notes,
  created_at,
  NULL::TIMESTAMPTZ AS archived_at
FROM public.attendance
UNION ALL
SELECT
  id,
  worker_id,
  date,
  status,
  shifts_worked,
  notes,
  created_at,
  archived_at
FROM public.attendance_archive;

REVOKE ALL ON public.worker_attendance_all FROM PUBLIC, anon;
GRANT SELECT ON public.worker_attendance_all TO authenticated;

-- 5. Atomic settlement + inline Kasar RPC (BUG-05)
CREATE OR REPLACE FUNCTION public.fm_rpc_log_settlement_with_kasar(
  p_ui_action public.fm_ui_action,
  p_from_node_id UUID,
  p_to_node_id UUID,
  p_amount NUMERIC,
  p_medium public.fm_payment_medium,
  p_company public.fm_company_tag,
  p_bill_type public.fm_billing_type,
  p_description TEXT,
  p_receipt_url TEXT,
  p_on_behalf_of_node_id UUID DEFAULT NULL,
  p_entry_date DATE DEFAULT CURRENT_DATE,
  p_kasar_amount NUMERIC DEFAULT 0
) RETURNS JSONB AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_role TEXT := COALESCE(public.get_role(), (SELECT role::TEXT FROM public.users WHERE id = auth.uid()));
  v_group_id UUID := gen_random_uuid();
  v_entry_id UUID;
  v_party_node_id UUID;
  v_kasar_cat UUID;
  v_kasar_status public.fm_approval_status := 'auto_approved';
  v_kasar_from UUID;
  v_kasar_to UUID;
  v_rounded_kasar NUMERIC := ROUND(COALESCE(p_kasar_amount, 0), 2);
BEGIN
  IF v_actor_id IS NULL OR v_role NOT IN ('admin', 'manager') THEN
    RAISE EXCEPTION 'Forbidden: Authenticated workshop member required';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Settlement amount must be greater than 0';
  END IF;

  INSERT INTO public.fm_ledger_entries (
    tx_group_id, entry_date, ui_action, from_node_id, to_node_id, amount, medium, company,
    bill_type, description, receipt_url, logged_by, on_behalf_of_node_id, status
  ) VALUES (
    v_group_id, p_entry_date, p_ui_action, p_from_node_id, p_to_node_id, p_amount, p_medium, p_company,
    p_bill_type, p_description, p_receipt_url, v_actor_id, p_on_behalf_of_node_id, 'auto_approved'
  ) RETURNING id INTO v_entry_id;

  IF v_rounded_kasar > 0 THEN
    IF p_ui_action NOT IN ('money_in', 'party_payment') THEN
      RAISE EXCEPTION 'Inline Kasar is only valid on money_in or party_payment settlements';
    END IF;

    SELECT id INTO v_kasar_cat FROM public.fm_nodes WHERE code = 'CAT_KASAR_DISCOUNT';
    IF v_kasar_cat IS NULL THEN
      RAISE EXCEPTION 'CAT_KASAR_DISCOUNT system node missing';
    END IF;

    IF p_ui_action = 'money_in' THEN
      v_party_node_id := p_from_node_id;
      v_kasar_from := p_from_node_id;
      v_kasar_to := v_kasar_cat;
      IF v_rounded_kasar > 500 AND v_role <> 'admin' THEN
        v_kasar_status := 'pending';
      END IF;
    ELSE
      v_party_node_id := p_to_node_id;
      v_kasar_from := v_kasar_cat;
      v_kasar_to := p_to_node_id;
    END IF;

    INSERT INTO public.fm_ledger_entries (
      tx_group_id, entry_date, ui_action, from_node_id, to_node_id, amount, medium, company,
      bill_type, description, receipt_url, logged_by, status
    ) VALUES (
      gen_random_uuid(),
      p_entry_date,
      'kasar_discount',
      v_kasar_from,
      v_kasar_to,
      v_rounded_kasar,
      'non_monetary',
      p_company,
      p_bill_type,
      CASE WHEN NULLIF(p_description, '') IS NOT NULL THEN 'Kasar discount (' || p_description || ')' ELSE 'Settlement Kasar discount' END,
      NULL,
      v_actor_id,
      v_kasar_status
    );

    UPDATE public.fm_nodes SET last_used_at = now() WHERE id = v_party_node_id;
  END IF;

  RETURN jsonb_build_object('id', v_entry_id, 'tx_group_id', v_group_id);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.fm_rpc_log_settlement_with_kasar(
  public.fm_ui_action,
  UUID,
  UUID,
  NUMERIC,
  public.fm_payment_medium,
  public.fm_company_tag,
  public.fm_billing_type,
  TEXT,
  TEXT,
  UUID,
  DATE,
  NUMERIC
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.fm_rpc_log_settlement_with_kasar(
  public.fm_ui_action,
  UUID,
  UUID,
  NUMERIC,
  public.fm_payment_medium,
  public.fm_company_tag,
  public.fm_billing_type,
  TEXT,
  TEXT,
  UUID,
  DATE,
  NUMERIC
) TO authenticated;
