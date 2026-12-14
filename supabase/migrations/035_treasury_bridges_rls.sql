-- ==============================================================================
-- Migration 035: LWC Operational Bridges & Strict Treasury RLS Policies
-- ==============================================================================

-- 1. Non-breaking nullable Treasury link columns on existing LWC tables
ALTER TABLE public.payment_ledger
  ADD COLUMN IF NOT EXISTS treasury_tx_group_id UUID NULL;

ALTER TABLE public.worker_advances
  ADD COLUMN IF NOT EXISTS treasury_tx_group_id UUID NULL;

ALTER TABLE public.payroll_settlements
  ADD COLUMN IF NOT EXISTS treasury_tx_group_id UUID NULL;

CREATE INDEX IF NOT EXISTS idx_payment_ledger_treasury_group
  ON public.payment_ledger(treasury_tx_group_id) WHERE treasury_tx_group_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_worker_advances_treasury_group
  ON public.worker_advances(treasury_tx_group_id) WHERE treasury_tx_group_id IS NOT NULL;

-- 2. Auto-sync LWC customers -> fm_nodes ('client') for seamless Khata & Order bridge
INSERT INTO public.fm_nodes (name, type, customer_id, phone_number, default_company)
SELECT
  c.name,
  'client'::public.fm_node_type,
  c.id,
  c.phone,
  'laxmi_wood_craft'::public.fm_company_tag
FROM public.customers c
ON CONFLICT (customer_id) WHERE customer_id IS NOT NULL DO NOTHING;

CREATE OR REPLACE FUNCTION public.sync_customer_to_fm_node()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.fm_nodes (name, type, customer_id, phone_number, default_company)
  VALUES (NEW.name, 'client'::public.fm_node_type, NEW.id, NEW.phone, 'laxmi_wood_craft'::public.fm_company_tag)
  ON CONFLICT (customer_id) WHERE customer_id IS NOT NULL
  DO UPDATE SET
    name = EXCLUDED.name,
    phone_number = EXCLUDED.phone_number;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_sync_customer_to_fm_node ON public.customers;
CREATE TRIGGER trg_sync_customer_to_fm_node
  AFTER INSERT OR UPDATE OF name, phone ON public.customers
  FOR EACH ROW EXECUTE FUNCTION public.sync_customer_to_fm_node();

-- 3. Strict Row-Level Security (Zero anon access)
ALTER TABLE public.fm_nodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fm_ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fm_cheques ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fm_recurring_emis ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fm_reconciliations ENABLE ROW LEVEL SECURITY;

-- fm_nodes
DROP POLICY IF EXISTS "Authenticated workshop members read fm_nodes" ON public.fm_nodes;
CREATE POLICY "Authenticated workshop members read fm_nodes"
  ON public.fm_nodes FOR SELECT TO authenticated
  USING (public.get_role() IN ('admin', 'manager'));

DROP POLICY IF EXISTS "Authenticated workshop members insert fm_nodes" ON public.fm_nodes;
CREATE POLICY "Authenticated workshop members insert fm_nodes"
  ON public.fm_nodes FOR INSERT TO authenticated
  WITH CHECK (public.get_role() IN ('admin', 'manager') AND is_system_node = false);

DROP POLICY IF EXISTS "Admin full management on fm_nodes" ON public.fm_nodes;
CREATE POLICY "Admin full management on fm_nodes"
  ON public.fm_nodes FOR ALL TO authenticated
  USING (public.get_role() = 'admin')
  WITH CHECK (public.get_role() = 'admin');

-- fm_ledger_entries
DROP POLICY IF EXISTS "Authenticated workshop members read fm_ledger_entries" ON public.fm_ledger_entries;
CREATE POLICY "Authenticated workshop members read fm_ledger_entries"
  ON public.fm_ledger_entries FOR SELECT TO authenticated
  USING (public.get_role() IN ('admin', 'manager'));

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
        AND NOT (ui_action IN ('spot_expense', 'kasar_discount') AND amount > 500 AND status = 'auto_approved')
      )
    )
  );

DROP POLICY IF EXISTS "Admin full management on fm_ledger_entries" ON public.fm_ledger_entries;
CREATE POLICY "Admin full management on fm_ledger_entries"
  ON public.fm_ledger_entries FOR ALL TO authenticated
  USING (public.get_role() = 'admin')
  WITH CHECK (public.get_role() = 'admin');

-- fm_cheques
DROP POLICY IF EXISTS "Authenticated workshop members read & insert fm_cheques" ON public.fm_cheques;
CREATE POLICY "Authenticated workshop members read & insert fm_cheques"
  ON public.fm_cheques FOR SELECT TO authenticated
  USING (public.get_role() IN ('admin', 'manager'));

DROP POLICY IF EXISTS "Authenticated workshop members create fm_cheques" ON public.fm_cheques;
CREATE POLICY "Authenticated workshop members create fm_cheques"
  ON public.fm_cheques FOR INSERT TO authenticated
  WITH CHECK (public.get_role() IN ('admin', 'manager'));

DROP POLICY IF EXISTS "Authenticated workshop members update fm_cheques" ON public.fm_cheques;
CREATE POLICY "Authenticated workshop members update fm_cheques"
  ON public.fm_cheques FOR UPDATE TO authenticated
  USING (public.get_role() IN ('admin', 'manager'))
  WITH CHECK (public.get_role() IN ('admin', 'manager'));

DROP POLICY IF EXISTS "Admin delete fm_cheques" ON public.fm_cheques;
CREATE POLICY "Admin delete fm_cheques"
  ON public.fm_cheques FOR DELETE TO authenticated
  USING (public.get_role() = 'admin');

-- fm_recurring_emis
DROP POLICY IF EXISTS "Authenticated workshop members read fm_recurring_emis" ON public.fm_recurring_emis;
CREATE POLICY "Authenticated workshop members read fm_recurring_emis"
  ON public.fm_recurring_emis FOR SELECT TO authenticated
  USING (public.get_role() IN ('admin', 'manager'));

DROP POLICY IF EXISTS "Admin manage fm_recurring_emis" ON public.fm_recurring_emis;
CREATE POLICY "Admin manage fm_recurring_emis"
  ON public.fm_recurring_emis FOR ALL TO authenticated
  USING (public.get_role() = 'admin')
  WITH CHECK (public.get_role() = 'admin');

-- fm_reconciliations
DROP POLICY IF EXISTS "Authenticated workshop members read & insert fm_reconciliations" ON public.fm_reconciliations;
CREATE POLICY "Authenticated workshop members read & insert fm_reconciliations"
  ON public.fm_reconciliations FOR SELECT TO authenticated
  USING (public.get_role() IN ('admin', 'manager'));

DROP POLICY IF EXISTS "Authenticated workshop members insert fm_reconciliations" ON public.fm_reconciliations;
CREATE POLICY "Authenticated workshop members insert fm_reconciliations"
  ON public.fm_reconciliations FOR INSERT TO authenticated
  WITH CHECK (public.get_role() IN ('admin', 'manager'));

-- 4. Cascade Void Triggers (Recycle bin / cascade deletes never orphan Treasury entries)
CREATE OR REPLACE FUNCTION public.fm_void_linked_ledger_group()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.treasury_tx_group_id IS NOT NULL THEN
    UPDATE public.fm_ledger_entries
    SET is_voided = TRUE
    WHERE tx_group_id = OLD.treasury_tx_group_id AND NOT is_voided;
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_void_treasury_on_payment_delete ON public.payment_ledger;
CREATE TRIGGER trg_void_treasury_on_payment_delete
  AFTER DELETE ON public.payment_ledger
  FOR EACH ROW EXECUTE FUNCTION public.fm_void_linked_ledger_group();

DROP TRIGGER IF EXISTS trg_void_treasury_on_advance_delete ON public.worker_advances;
CREATE TRIGGER trg_void_treasury_on_advance_delete
  AFTER DELETE ON public.worker_advances
  FOR EACH ROW EXECUTE FUNCTION public.fm_void_linked_ledger_group();

DROP TRIGGER IF EXISTS trg_void_treasury_on_payroll_delete ON public.payroll_settlements;
CREATE TRIGGER trg_void_treasury_on_payroll_delete
  AFTER DELETE ON public.payroll_settlements
  FOR EACH ROW EXECUTE FUNCTION public.fm_void_linked_ledger_group();

DROP POLICY IF EXISTS "Admin full management on fm_reconciliations" ON public.fm_reconciliations;
CREATE POLICY "Admin full management on fm_reconciliations"
  ON public.fm_reconciliations FOR ALL TO authenticated
  USING (public.get_role() = 'admin')
  WITH CHECK (public.get_role() = 'admin');
