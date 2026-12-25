# Design Spike (`DIR-03`): Finance ↔ Treasury Khata Unification

> **Status:** Spike & Decision Specification (`Wave 6`, Task `6.1`)  
> **Baseline Commit:** `42540b9+` / `e4bc8bb` · **Prerequisite:** Migrations `035` (`payment_ledger.treasury_tx_group_id`), `036`, `037` deployed.

---

## 1. Problem Statement

Today, customer receivables live across two separate projections with partial overlap:

1. **Order Receivables (`public.order_financials`):** Defined in [016_payment_ledger.sql](../supabase/migrations/016_payment_ledger.sql) as `orders.quoted_amount - SUM(payment_ledger.amount)` (`deleted_at IS NULL`). Drives `/dashboard` (`Total Outstanding`), `/dashboard/finance`, and CSV exports (`/api/export?type=finance`).
2. **Treasury Client Khata (`public.fm_view_party_balances`):** Defined in [034_treasury_views_rpcs.sql](../supabase/migrations/034_treasury_views_rpcs.sql) (`total_debit - total_credit` across `fm_ledger_entries` for `fm_nodes` with `type = 'client'` synced from `customers` via [035_treasury_bridges_rls.sql](../supabase/migrations/035_treasury_bridges_rls.sql)).
   - Payments recorded via `POST /api/orders/[id]/payments` *with* a `wallet_node_id` post a `money_in` leg (`Client -> Wallet`) via [src/lib/treasury/bridge.ts](../src/lib/treasury/bridge.ts) and save `payment_ledger.treasury_tx_group_id`.
   - Historical pre-`035` payments and wallet-less payments (`wallet_node_id` omitted) have `treasury_tx_group_id IS NULL`.
   - Confirmed orders (`orders.quoted_amount`) do **not** yet automatically post a non-monetary `bill_order` accrual (`SYS_SALES_REVENUE -> Client`) in `fm_ledger_entries`, so `fm_view_party_balances.net_outstanding` goes negative on bridged payments unless a `client_order` bill is logged manually in `/dashboard/treasury/log`.

---

## 2. Three Architectural Options Evaluated

| Option | Single Source of Truth | Order Confirmation Behavior | Backfill Complexity | Verdict |
| :--- | :--- | :--- | :--- | :--- |
| **A. Order-Driven Double-Entry Sync** | `fm_ledger_entries` (`fm_view_party_balances` becomes canonical client balance; `orders` retains `quoted_amount` as operational mirror) | `confirm` / `PATCH quoted_amount` upserts/void-replaces a deterministic `non_monetary` `bill_order` leg keyed by `order_id` | Medium — idempotent SQL script + trigger | **Selected** |
| **B. Keep Separate Read Models** | `order_financials` for Orders, `fm_*` for Cash/Vendors only | No `bill_order` bridge | Zero | Rejected (`Client Khata` drifts permanently from `/dashboard/finance`) |
| **C. Retire `payment_ledger` Completely** | `fm_ledger_entries` only | Rewrite Order UI/API/Exports | High (breaks `/api/export`, `order_financials`, legacy views) | Rejected (too disruptive without benefit) |

---

## 3. Canonical Data & Trigger Architecture (Option A)

### Schema Extension (Planned Migration `038_khata_order_accrual_sync.sql`)
1. Add nullable `order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL` to `public.fm_ledger_entries` with partial unique index:
   ```sql
   CREATE UNIQUE INDEX uq_fm_order_accrual_bill
     ON public.fm_ledger_entries(order_id)
     WHERE ui_action = 'bill_order' AND order_id IS NOT NULL AND NOT is_voided;
   ```
2. **Accrual on Order Lifecycle (Server/Trigger):**
   - Trigger/RPC fires when `orders` transitions into `confirmed`, `in_production`, `on_hold`, `dispatched`, `partial_dispatch`, or `completed` AND `quoted_amount > 0`:
     - Upsert/post `SYS_SALES_REVENUE -> client_fm_node` (`ui_action = 'bill_order'`, `medium = 'non_monetary'`, `order_id = orders.id`).
   - If `orders.quoted_amount` is edited (before `dispatched`/`completed`), void previous `bill_order` leg for `order_id` and insert the revised amount cleanly (preserving immutable append-only ledger history!).
   - If an order transitions to `cancelled` or `deleted_at IS NOT NULL`, void its active `bill_order` leg (while retaining any actual `money_in` cash receipts so physical tijori/bank balances remain untouched until admin refunds or voids payments).
3. **Require `wallet_node_id` on Client Payments (or Default Workshop Counter Safe):**
   - In `AddPaymentModal.tsx` and `QuickCaptureFAB.tsx`, default `wallet_node_id` to `"SAFE_TIJORI"` (cash) or active bank rather than leaving `treasury_tx_group_id` null, unless Admin explicitly selects `"Legacy / Non-Treasury Record"`.

---

## 4. Historical Backfill & Cutover Rules

Run a one-time idempotent admin migration script after Boss confirms the **Opening Equity Cutover Date** (e.g., `2026-12-14`, when Treasury went live):
1. **Orders confirmed BEFORE Cutover Date:** Do NOT double-count if opening client balances were already seeded in `/dashboard/treasury/setup` (`Equity Opening Balance -> Client`). Compare `order_financials.balance_due` against existing `opening_equity` / `bill_order` rows per `customer_id`; only insert `bill_order` legs for post-cutover or unseeded customers.
2. **Unlinked `payment_ledger` rows (`treasury_tx_group_id IS NULL`) POST-Cutover Date:** Backfill into `fm_ledger_entries` using an explicit `"OPENING_RECON"` / `"SAFE_TIJORI"` balancing leg and store the generated `treasury_tx_group_id` back onto `payment_ledger` so wallet cash balances are reconciled identically once.
3. **Reconciliation Verification Query (Invariant):**
   ```sql
   SELECT c.id, c.name,
          COALESCE(SUM(ofin.balance_due), 0) AS orders_due,
          COALESCE(vpb.net_outstanding, 0)   AS khata_due
   FROM public.customers c
   LEFT JOIN public.order_financials ofin ON ofin.customer_id = c.id AND ofin.status <> 'cancelled'
   LEFT JOIN public.fm_view_party_balances vpb ON vpb.customer_id = c.id
   GROUP BY c.id, c.name, vpb.net_outstanding
   HAVING ABS(COALESCE(SUM(ofin.balance_due), 0) - COALESCE(vpb.net_outstanding, 0)) > 1;
   ```
   Expected result after cutover: **0 mismatched customer rows** (except explicit manual non-order client write-offs/Kasar logged solely in Khata).

---

## 5. Open Decisions Needed Before Writing Migration `038`
1. **Cutover Date:** Should historical `bill_order` accrual apply only from the Treasury launch date onward (preserving Day-1 Opening Balance Wizard seeds) or backfill all active orders currently not `completed`/`cancelled`? *(Recommended: active orders not `completed`/`cancelled` + skip customers with existing `opening_equity` entries.)*
2. **Kaccha vs Pakka Default on Orders:** Should auto-accrued `bill_order` entries default to `pakka_billed` or expose a `billing_type` selector on order confirmation?
