-- ==============================================================================
-- Migration 033: Dual-Entity Treasury Core Schema & Seed Nodes (fm_*)
-- Integrated from fund_manager into Laxmi Wood Craft Master Project
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Prefixed Enums (Zero collision with public.user_role)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'fm_node_type') THEN
    CREATE TYPE public.fm_node_type AS ENUM (
      'person_wallet',
      'office_safe',
      'company_bank',
      'client',
      'vendor',
      'karigar',
      'expense_category',
      'revenue_account',
      'personal_draw',
      'opening_equity'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'fm_company_tag') THEN
    CREATE TYPE public.fm_company_tag AS ENUM ('laxmi_industries', 'laxmi_wood_craft');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'fm_payment_medium') THEN
    CREATE TYPE public.fm_payment_medium AS ENUM ('cash', 'bank_upi', 'cheque', 'non_monetary');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'fm_billing_type') THEN
    CREATE TYPE public.fm_billing_type AS ENUM ('pakka_billed', 'kaccha_cash');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'fm_approval_status') THEN
    CREATE TYPE public.fm_approval_status AS ENUM ('auto_approved', 'pending', 'approved', 'rejected');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'fm_cheque_status') THEN
    CREATE TYPE public.fm_cheque_status AS ENUM (
      'issued_received', 'deposited', 'cleared', 'bounced', 'extended', 'cancelled'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'fm_ui_action') THEN
    CREATE TYPE public.fm_ui_action AS ENUM (
      'money_in', 'spot_expense', 'party_payment', 'bill_order',
      'wallet_transfer', 'personal_draw', 'kasar_discount', 'inter_company', 'reconciliation_adj'
    );
  END IF;
END $$;

-- 2. Accounting Nodes (Wallets, Banks, Clients, Vendors, Karigars, Categories)
CREATE TABLE IF NOT EXISTS public.fm_nodes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE,
  name TEXT NOT NULL,
  type public.fm_node_type NOT NULL,
  owner_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  worker_id UUID REFERENCES public.workers(id) ON DELETE SET NULL,
  linked_draw_node_id UUID REFERENCES public.fm_nodes(id) ON DELETE SET NULL,
  default_company public.fm_company_tag NOT NULL DEFAULT 'laxmi_wood_craft',
  default_category_id UUID REFERENCES public.fm_nodes(id) ON DELETE SET NULL,
  phone_number TEXT,
  is_system_node BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_used_at TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_fm_nodes_customer_id
  ON public.fm_nodes(customer_id) WHERE customer_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_fm_nodes_worker_id
  ON public.fm_nodes(worker_id) WHERE worker_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_fm_nodes_type_active
  ON public.fm_nodes(type, last_used_at DESC) WHERE is_active;

-- 3. Double-Entry Immutable Ledger
CREATE TABLE IF NOT EXISTS public.fm_ledger_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tx_group_id UUID NOT NULL DEFAULT gen_random_uuid(),
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  ui_action public.fm_ui_action NOT NULL,
  from_node_id UUID NOT NULL REFERENCES public.fm_nodes(id),
  to_node_id UUID NOT NULL REFERENCES public.fm_nodes(id),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),

  medium public.fm_payment_medium NOT NULL,
  company public.fm_company_tag NOT NULL,
  bill_type public.fm_billing_type NOT NULL DEFAULT 'kaccha_cash',
  description TEXT,
  receipt_url TEXT,

  logged_by UUID NOT NULL REFERENCES public.users(id),
  on_behalf_of_node_id UUID REFERENCES public.fm_nodes(id) ON DELETE SET NULL,
  status public.fm_approval_status NOT NULL DEFAULT 'auto_approved',
  approved_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  rejection_reason TEXT,
  original_to_node_id UUID REFERENCES public.fm_nodes(id) ON DELETE SET NULL,
  is_voided BOOLEAN NOT NULL DEFAULT false,

  CONSTRAINT fm_no_self_transfer CHECK (from_node_id <> to_node_id)
);

CREATE INDEX IF NOT EXISTS idx_fm_ledger_from ON public.fm_ledger_entries(from_node_id) WHERE NOT is_voided;
CREATE INDEX IF NOT EXISTS idx_fm_ledger_to ON public.fm_ledger_entries(to_node_id) WHERE NOT is_voided;
CREATE INDEX IF NOT EXISTS idx_fm_ledger_date ON public.fm_ledger_entries(entry_date DESC) WHERE NOT is_voided;
CREATE INDEX IF NOT EXISTS idx_fm_ledger_pending ON public.fm_ledger_entries(status) WHERE status = 'pending' AND NOT is_voided;
CREATE INDEX IF NOT EXISTS idx_fm_ledger_tx_group ON public.fm_ledger_entries(tx_group_id);

-- 4. Post-Dated Cheque Register (Isolated until Cleared)
CREATE TABLE IF NOT EXISTS public.fm_cheques (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  direction TEXT NOT NULL CHECK (direction IN ('incoming', 'outgoing')),
  cheque_number TEXT NOT NULL,
  issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
  cheque_date DATE NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  company public.fm_company_tag NOT NULL,
  company_bank_node_id UUID NOT NULL REFERENCES public.fm_nodes(id),
  party_node_id UUID NOT NULL REFERENCES public.fm_nodes(id),
  status public.fm_cheque_status NOT NULL DEFAULT 'issued_received',

  cleared_ledger_entry_id UUID REFERENCES public.fm_ledger_entries(id) ON DELETE SET NULL,
  bounced_reason TEXT,
  logged_by UUID NOT NULL REFERENCES public.users(id),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fm_cheques_active_date
  ON public.fm_cheques(cheque_date)
  WHERE status IN ('issued_received', 'deposited', 'extended');

-- 5. Recurring Monthly EMIs
CREATE TABLE IF NOT EXISTS public.fm_recurring_emis (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  debit_day_of_month INT NOT NULL CHECK (debit_day_of_month BETWEEN 1 AND 31),
  company public.fm_company_tag NOT NULL,
  company_bank_node_id UUID NOT NULL REFERENCES public.fm_nodes(id),
  expense_category_node_id UUID NOT NULL REFERENCES public.fm_nodes(id),
  remaining_installments INT,
  last_posted_month DATE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. Physical Cash & Bank Reconciliations
CREATE TABLE IF NOT EXISTS public.fm_reconciliations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reconcile_date DATE NOT NULL DEFAULT CURRENT_DATE,
  node_id UUID NOT NULL REFERENCES public.fm_nodes(id),
  medium public.fm_payment_medium NOT NULL CHECK (medium IN ('cash', 'bank_upi')),
  system_expected_balance NUMERIC(12, 2) NOT NULL,
  actual_counted_balance NUMERIC(12, 2) NOT NULL,
  difference NUMERIC(12, 2) GENERATED ALWAYS AS (actual_counted_balance - system_expected_balance) STORED,
  adjustment_entry_id UUID REFERENCES public.fm_ledger_entries(id) ON DELETE SET NULL,
  notes TEXT,
  logged_by UUID NOT NULL REFERENCES public.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. Seed Default Dual-Entity Nodes (Idempotent)
INSERT INTO public.fm_nodes (code, name, type, default_company, is_system_node) VALUES
  ('BANK_LI', 'Laxmi Industries Current A/C', 'company_bank', 'laxmi_industries', true),
  ('BANK_LWC', 'Laxmi Wood Craft Current A/C', 'company_bank', 'laxmi_wood_craft', true),
  ('SAFE_TIJORI', 'Office Safe (Tijori)', 'office_safe', 'laxmi_wood_craft', true),
  ('WALLET_BHAGWANDAS', 'Bhagwan Das Wallet', 'person_wallet', 'laxmi_industries', true),
  ('WALLET_LEELADHAR', 'Leeladhar Wallet', 'person_wallet', 'laxmi_wood_craft', true),
  ('WALLET_KAPIL', 'Kapil Wallet', 'person_wallet', 'laxmi_industries', true),
  ('WALLET_RAHUL', 'Rahul Wallet', 'person_wallet', 'laxmi_industries', true),
  ('WALLET_DHAWAL', 'Dhawal Wallet', 'person_wallet', 'laxmi_wood_craft', true),
  ('DRAW_BHAGWANDAS', 'Bhagwan Das Personal Draw', 'personal_draw', 'laxmi_industries', true),
  ('DRAW_LEELADHAR', 'Leeladhar Personal Draw', 'personal_draw', 'laxmi_wood_craft', true),
  ('DRAW_KAPIL', 'Kapil Personal Draw', 'personal_draw', 'laxmi_industries', true),
  ('DRAW_RAHUL', 'Rahul Personal Draw', 'personal_draw', 'laxmi_industries', true),
  ('DRAW_DHAWAL', 'Dhawal Personal Draw', 'personal_draw', 'laxmi_wood_craft', true),
  ('DRAW_UNASSIGNED', 'General Member Draw', 'personal_draw', 'laxmi_wood_craft', true),
  ('SYS_OPENING_EQUITY', 'Opening Balance Equity', 'opening_equity', 'laxmi_wood_craft', true),
  ('SYS_SALES_REVENUE', 'Client Orders / Sales', 'revenue_account', 'laxmi_wood_craft', true),
  ('CAT_RAW_MATERIAL', 'Raw Materials (Wood / Ply / Hardware)', 'expense_category', 'laxmi_wood_craft', true),
  ('CAT_POLISH_FINISH', 'Polish & Finishing Materials', 'expense_category', 'laxmi_wood_craft', true),
  ('CAT_KARIGAR_LABOR', 'Artisan / Karigar Labor & Payroll', 'expense_category', 'laxmi_wood_craft', true),
  ('CAT_TRANSPORT', 'Transport & Freight', 'expense_category', 'laxmi_wood_craft', true),
  ('CAT_FOOD_TEA', 'Tea, Snacks & Worker Food', 'expense_category', 'laxmi_wood_craft', true),
  ('CAT_MACHINERY', 'Machinery Repair & Tools', 'expense_category', 'laxmi_wood_craft', true),
  ('CAT_FUEL', 'Vehicle Fuel & Maintenance', 'expense_category', 'laxmi_wood_craft', true),
  ('CAT_ELECTRICITY_BILL', 'Electricity & Factory Utilities', 'expense_category', 'laxmi_wood_craft', true),
  ('CAT_KASAR_DISCOUNT', 'Kasar / Settlement Discount', 'expense_category', 'laxmi_wood_craft', true),
  ('CAT_BANK_CHARGES', 'Bank Charges & Interest', 'expense_category', 'laxmi_wood_craft', true)
ON CONFLICT (code) DO NOTHING;

-- Link wallets to matching personal_draw nodes for atomic rejected-expense routing
UPDATE public.fm_nodes w
SET linked_draw_node_id = d.id
FROM public.fm_nodes d
WHERE
  (w.code = 'WALLET_BHAGWANDAS' AND d.code = 'DRAW_BHAGWANDAS')
  OR (w.code = 'WALLET_LEELADHAR' AND d.code = 'DRAW_LEELADHAR')
  OR (w.code = 'WALLET_KAPIL' AND d.code = 'DRAW_KAPIL')
  OR (w.code = 'WALLET_RAHUL' AND d.code = 'DRAW_RAHUL')
  OR (w.code = 'WALLET_DHAWAL' AND d.code = 'DRAW_DHAWAL')
  OR (w.code IN ('SAFE_TIJORI', 'BANK_LI', 'BANK_LWC') AND d.code = 'DRAW_UNASSIGNED');
