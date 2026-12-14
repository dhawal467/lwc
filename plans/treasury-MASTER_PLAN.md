# Master Rollout Plan: Dual-Entity Treasury (`fund_manager` -> `lwc`)

> **Target Repo:** `c:\Users\dhawa\OneDrive\Documents\lwc` · **Blueprint:** `C:\Users\dhawa\Downloads\fund_manager`  
> **Wireframes:** [treasury-overview.svg](../wireframes/treasury-overview.svg) · [treasury-log-khata.svg](../wireframes/treasury-log-khata.svg) · [treasury-calendar-reconcile.svg](../wireframes/treasury-calendar-reconcile.svg)

## Domain Glossary (First-Use Definitions)
- **Tijori:** Shared office physical cash box (`SAFE_TIJORI`).
- **Party Khata:** Running account ledger for a Client, Vendor, or Piece-Rate Worker (`Karigar`).
- **PDC (Post-Dated Cheque):** Future-dated cheque tracked in `fm_cheques` until cleared at the bank.
- **Pakka / Kaccha:** GST-invoiced bank entries (`pakka_billed`) vs. cash entries (`kaccha_cash`).
- **Kasar:** Settlement discount or rounding adjustment written off when closing a party account.

---

## Phase 0: Constraints, Evidence Ledger & Scope Lock

### `[GIVEN]` Hard User Mandates
1. **A1 (Company Scope):** Treasury tracks both **Laxmi Wood Craft** and **Laxmi Industries** plus Inter-Company transfers (`LI <-> LWC`). Orders and Kanban remain workshop-focused for Laxmi Wood Craft.
2. **A2 (Auth & Roles):** Reuse `public.users` + `public.get_role()`. Treat `admin` as **Boss** (`> ₹500` approvals + void/delete authority) and `manager` as **Member**. Add zero extra login or family signup tables.
3. **A3 (Full Live Bridge):**
   - Recording a customer receipt (`payment_ledger`) selects a receiving Wallet/Bank (`Office Tijori`, `LWC Current A/C`, personal bank/wallet, etc.) and auto-posts `Client -> Wallet`.
   - Recording worker advances (`worker_advances`) or monthly payroll settlements (`payroll_settlements`) offers a payout source selector (`Office Tijori`, personal account, company bank, or standalone skip).
4. **A4 (Pure English Atelier UI):** Pure English copy inside LWC's existing Atelier design system. Drop Hindi/Devanagari UI strings.
5. **A5 (In-App Alerts Only):** Surface pending `> ₹500` approvals and 7-day PDC shortfall warnings via live badges and dashboard banners. Skip scheduled WhatsApp/Telegram cron digests.

### `[e1..e8]` Inspected Repository Facts
- `[e1]` LWC uses Next.js 14 App Router, TypeScript, Tailwind CSS v3, TanStack Query, Vitest (`74 / 74` passing), and SQL migrations up to `032_payroll_settlements.sql`.
- `[e2]` `supabase/config.toml` line 13 sets `schemas = ["public", "graphql_public"]`; custom schemas are not exposed by PostgREST by default.
- `[e3]` Both LWC `001_users_and_auth.sql` (`'admin' | 'manager'`) and `fund_manager` (`'boss' | 'son'`) create `TYPE user_role`.
- `[e4]` `fund_manager/supabase/full_production_schema.sql` enforces 5 double-entry accounting rules across 6 views (`view_wallet_balances`, `view_party_balances`, `view_pending_approvals`, `view_today_pulse`, `view_category_expenses`, `view_intercompany_transfers`) and 7 ACID RPCs.
- `[e5]` `fund_manager` grants `ALL ... TO anon` without RLS, and hardcodes `00000000...` UUIDs in `log`, `reports`, and `reconcile` client pages.
- `[e6]` LWC `016_payment_ledger.sql` calculates `order_financials.balance_due` via `SUM(p.amount)` on `public.payment_ledger`.

### `[INFERRED]` Challengeable Assumptions
- `[INFERRED-1]` Historical LWC orders/payments remain untouched; starting cash/bank/party balances load via the Day-1 Opening Balance Wizard.
- `[INFERRED-2]` Worker payroll deduction defaults to optional (`null` = unlinked) so historical payroll workflows never break.
- `[INFERRED-3]` Same-day/same-amount duplicate warnings remain advisory (user can confirm override).

---

## Phase 1: Divergence, Council & Debate Synthesis

- **Concept Framing (`antialgorithm`):** Name the module **`Treasury & Cash Ledger`** rather than generic `"SmartWallet"` / `"FinanceV2"`.
- **4-Voice Council (`council`):**
  - *Schema Isolation:* Prefix all new SQL tables, enums, views, and RPCs with `fm_` inside `public` (`[e2]`, `[e3]`).
  - *Delete Integrity:* Deleting a bridged LWC `payment_ledger` row (`DELETE /api/payments/[paymentId]`) must void its linked `fm_ledger_entries` group (`is_voided = true`).
  - *Modal Ergonomics:* Keep `AddPaymentModal` and Payroll settle dialogs simple (one Wallet/Bank selector); place full workflows inside `/dashboard/treasury/*`.
- **YAGNI Pruning (`ponytail`):** Cut Hindi translation hooks (`A4`), WhatsApp/Telegram scheduled crons (`A5`), and client mock arrays (`[e5]`).

---

## Phase 2: Architecture, Statecharts, Formal Invariants & Security

### Candidate Architecture (`architect` + `arena`)

| Dimension | **Candidate A (Selected): `public.fm_*` + Service Bridge** | **Candidate B (Rejected): Separate `treasury` Schema + DB Triggers** |
| :--- | :--- | :--- |
| **PostgREST Exposure** | Works out of the box on `public` (`[e2]`). | Fails without manual local/cloud schema config changes. |
| **Bridge Clarity** | Explicit TypeScript helpers in `src/lib/treasury/bridge.ts`. | Implicit DB triggers hide missing wallet errors during order/payroll writes. |
| **Rollout & Reversibility** | Clean additive migrations `033–035`. | Cross-schema triggers couple core `orders` tightly to Treasury. |

### Discriminated Types & Finite Statecharts (`statechart`)

```mermaid
stateDiagram-v2
    [*] --> auto_approved: amount <= 500 OR bank/transfer/money_in
    [*] --> pending: spot_expense > 500 OR client_kasar > 500
    pending --> approved: admin calls fm_rpc_boss_decide_entry(approved)
    pending --> rejected: admin rejects (to_node_id moves to personal_draw)
    auto_approved --> voided: admin voids OR bridged payment deleted
    approved --> voided: admin voids
```

```mermaid
stateDiagram-v2
    [*] --> issued_received: created (0 ledger rows)
    issued_received --> deposited: bank deposit logged (0 ledger rows)
    issued_received --> extended: new cheque_date saved
    deposited --> extended: new cheque_date saved
    issued_received --> cleared: writes 1 ledger_entry atomically
    deposited --> cleared: writes 1 ledger_entry atomically
    extended --> cleared: writes 1 ledger_entry atomically
    cleared --> bounced: sets is_voided = true on cleared_ledger_entry_id
    issued_received --> cancelled: cancelled without ledger write
```

### 6 Formal Invariants & Mutant Proofs (`hundred-x-engineer`)
1. **Computed Balances Only:** Wallet and party balances derive strictly from non-voided `fm_ledger_entries`. *Mutant proof:* Counting `is_voided = true` fails `tests/unit/treasury.test.ts`.
2. **Rejection Custody Conservation:** Rejecting a monetary `spot_expense` never deletes cash outflow; it redirects `to_node_id` to `personal_draw` and voids only companion `non_monetary` accrual rows (`[e4]`).
3. **PDC Isolation:** Uncleared cheques contribute `₹0` to `fm_view_wallet_balances`.
4. **Single-Month EMI Guard:** `fm_rpc_post_emi_debit` rejects duplicate posts in the same `YYYY-MM` period.
5. **1:1 Customer Sync:** Each `public.customers` row maps to at most one `fm_nodes` client row (`UNIQUE` where non-null).
6. **Non-Breaking LWC Order Bridge:** Bridged `payment_ledger` writes yield identical `order_financials` sums whether a wallet is chosen or skipped.

### Threat Model & `blast-radius` One Safety Fact
- **Auth & RLS:** Zero `anon` grants (`[e5]` fixed). `fm_rpc_boss_decide_entry` validates `public.get_role() = 'admin'` inside PostgreSQL (`SECURITY DEFINER`), preventing client role tampering.
- **One Safety Fact:** Adding nullable `treasury_tx_group_id UUID NULL` to `payment_ledger`, `worker_advances`, and `payroll_settlements` preserves `SUM(p.amount)` on `public.order_financials` (`[e6]`) and leaves all `74` existing Vitest assertions intact.

---

## Phase 3: Visual Intent & 8px Wireframes

- **Design Tokens (`intent.mjs` + LWC Atelier):** Smoked Walnut Dark (`#0B0A09` / `#131210` / `#C25E12`) and Gallery Travertine Light (`#F6F3EC` / `#FFFFFF` / `#B45309`) with `JetBrains Mono` (`tabular-nums`) for `en-IN` amounts.
- **Adversarial Edge States (`break-ui`):** `min-w-0 truncate` on 40-char names; `₹0` empty state with Setup Wizard link; lakh/crore formatting; `44px` tap targets at `375px` mobile width.
- **Wireframes:**
  - [treasury-overview.svg](../wireframes/treasury-overview.svg): `[1]` Sidebar section + badge, `[2]` 4-cell Cash/Bank/Pulse/Shortfall strip, `[3]` Wallet list, `[4]` Admin `> ₹500` Approval queue.
  - [treasury-log-khata.svg](../wireframes/treasury-log-khata.svg): `[1]` 5-Tab Fast Entry form, `[2]` Client/Vendor/Karigar Khata with `Pakka/Kaccha` toggle.
  - [treasury-calendar-reconcile.svg](../wireframes/treasury-calendar-reconcile.svg): `[1]` Bank-scoped PDC + EMI shortfall timeline, `[2]` Note counter (`₹500 / ₹200 / ₹100`) & variance classifier.

---

## Phase 4: 8-Dimension QA Matrix & Wave Plan

### 8-Dimension QA Summary (`qa-acceptance`)
- **Golden Path:** Log `₹15,000` spot vendor expense from `Tijori` -> Admin approves -> deducts Tijori & updates Vendor Khata.
- **Empty State:** Fresh database displays `₹0` wallets and Opening Setup CTA.
- **Boundaries & Errors:** `₹500.01` enters `pending`; `amount <= 0` returns `HTTP 400`; duplicate EMI month returns `HTTP 409`.
- **Concurrency & Compatibility:** Double-click Approve blocked via pending row check; unlinked order payments behave identically to today (`[e6]`).

### Bite-Sized Execution Waves (`2–5 min` Tasks)

#### Wave 1 — Database Core & Pure Domain Tests
- **Task 1.1:** Author `supabase/migrations/033_treasury_core.sql` (`fm_*` enums, `fm_nodes`, `fm_ledger_entries`, `fm_cheques`, `fm_recurring_emis`, `fm_reconciliations`, 25 default nodes).
- **Task 1.2:** Author `supabase/migrations/034_treasury_views_rpcs.sql` (`fm_view_*` and 7 `fm_rpc_*` functions enforcing `public.get_role()`).
- **Task 1.3:** Author `supabase/migrations/035_treasury_bridges_rls.sql` (nullable `treasury_tx_group_id`, `customers` sync backfill + trigger, strict RLS).
- **Task 1.4:** Build `src/lib/treasury/types.ts`, `calculations.ts`, and `tests/unit/treasury.test.ts` (shortfall projections, note counter, khata running balances, mutant assertions). Verify: `npm test` exits `0`.

#### Wave 2 — API Routes & Operational Bridges
- **Task 2.1:** Build `src/app/api/treasury/overview/route.ts`, `entries/route.ts`, `check-duplicate/route.ts` (`force-dynamic`, Zod validation).
- **Task 2.2:** Build `approvals/route.ts` (`admin`-only), `parties/route.ts`, `parties/[nodeId]/route.ts`, `reports/route.ts`, `transfers/route.ts`, `setup/route.ts`.
- **Task 2.3:** Build `cheques/route.ts`, `cheques/[id]/route.ts`, `emis/route.ts`, `emis/[id]/post/route.ts`, `reconcile/route.ts`.
- **Task 2.4:** Create `src/lib/treasury/bridge.ts`; wire optional account linking into `orders/[id]/payments`, `DELETE /api/payments/[paymentId]`, `workers/[id]/advances`, and `workers/payroll`. Verify: `npx tsc --noEmit && npm test`.

#### Wave 3 — Atelier UI & Modal Bridges
- **Task 3.1:** Create `src/hooks/useTreasury.ts`; update `Sidebar.tsx` and `MobileNav.tsx` with `Treasury` section + Admin pending/shortfall badges.
- **Task 3.2:** Build `/dashboard/treasury/page.tsx` and `/dashboard/treasury/log/page.tsx`.
- **Task 3.3:** Build `/dashboard/treasury/khata/page.tsx` and `khata/[nodeId]/page.tsx`.
- **Task 3.4:** Build `/dashboard/treasury/calendar/page.tsx`, `reconcile/page.tsx`, `reports/page.tsx`, and `setup/page.tsx`.
- **Task 3.5:** Add Receiving Account selector to `AddPaymentModal.tsx` and Payout Source selector to Worker Advance & Payroll settle modals. Verify: `npx tsc --noEmit && npm run build`.

#### Wave 4 — Live Browser QA & Doc Sync
- **Task 4.1:** Verify desktop (`1280x800`) and mobile (`375x812`) Treasury screens in Dark & Light modes (`0` HTTP/console errors, `0` overflow); sync `plans/README.md` & `PROJECT_MAP.md`.

---

## Phase 5: 6-Month Pre-Mortem Gauntlet (`plan-gauntlet`)

| Risk (6 Months After Launch) | Status | Mitigation & Early Tripwire |
| :--- | :---: | :--- |
| Deleted LWC order payment leaves phantom cash in `Tijori` | **Answered** | `DELETE /api/payments/[paymentId]` voids `treasury_tx_group_id` (`is_voided = true`). |
| Existing LWC customers missing from `fm_nodes` | **Answered** | Migration `035` backfills active `customers` + adds `INSERT/UPDATE` trigger. |
| Manager self-approves `> ₹500` expense by spoofing RPC input | **Answered** | `fm_rpc_boss_decide_entry` validates `public.get_role() = 'admin'` inside PostgreSQL. |
| Double-tap creates duplicate entry or approves twice | **Answered** | Client pending lock + `/api/treasury/check-duplicate` + SQL status guard. |
| Users confuse Order `/dashboard/finance` with Family `/treasury` | **Watch** | Clear labels: `/finance` = Order Receivables; `/treasury` = Dual-Entity Cash & Ledgers. |
