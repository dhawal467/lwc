# Master Rollout Plan: Platform Hardening & Operational Upgrade (`42540b9+`)

> **Target Repo:** `c:\Users\dhawa\OneDrive\Documents\lwc` · **Baseline Commit:** `42540b9`  
> **Wireframe:** [platform-hardening.svg](../wireframes/platform-hardening.svg) · **Mode:** Read-only `/master-plan` (zero app code edited).

## TL;DR Summary

This 6-phase rollout fixes every reliability, timezone (`IST`), security, performance, test, debt, and documentation gap identified in the `/improve` audit across seven ordered waves (`Wave 0`–`Wave 6`), keeping LWC invariants and Smoked Walnut Atelier tokens intact:

- **Waves 0–1:** Shared auth (`requireWorkshopAuth`), `IST` calendar math, Telegram HTML escaping, multi-item QC targeting, Kanban `dispatch`, live KPIs, and inline Kasar rollback.
- **Waves 2–3:** 33-route auth unification, Migration `037` (indexes, buckets, audit triggers, archive view), strict CSP, lightweight alert badge, pagination, and god-file splits.
- **Waves 4–6:** Signed Treasury receipt proof, `CRON_SECRET` Telegram retry worker, `135+` Vitest tests + RLS specs, aligned docs/CI, and gated `Next 15` + `Finance↔Treasury` spikes.

---

## Domain Glossary (First-Use Definitions)

- **Phase 1 vs Phase 2 Orders:** Legacy single-track orders (`orders.track`, stages use `order_id`) vs item-based orders (`order_items.track`, stages use `order_item_id`).
- **Tijori & Kasar (`fm_*`):** Shared physical cash box (`SAFE_TIJORI`) and rounding write-offs logged via `fm_rpc_log_bill_or_kasar`.
- **IST Day Boundary:** Workshop timezone (`Asia/Kolkata`, `UTC+05:30`). `.toISOString().split("T")[0]` shifts post-midnight IST and month bounds back one UTC day.

---

## Phase 0: Recon, Constraint Lock & Evidence Packet

### `[GIVEN]` User Mandates
1. Plan every finding from the `/improve` audit into self-contained waves with exact files, interfaces, verification commands, and rollback guards.
2. Keep production source code untouched during `/master-plan`.
3. Preserve all LWC FSM invariants, `public.get_role()` boundaries, and Smoked Walnut Dark/Light tokens.

### `[e1..e12]` Verified Baseline Facts — Code & Schema

- `[e1]` Commit `42540b9` passes `npx tsc --noEmit`, `npm run lint` (`0` errors, `4` `<img>` warnings), and `npm test` (`7 / 7` suites, `89 / 89` tests).
- `[e2]` Stack: Next.js `14.2.35`, React `18`, TS `5`, Supabase Postgres `15+` (`001`–`036`), TanStack Query v5, Vitest `2.1.9`, Tailwind `3.4.17`.
- `[e3]` Of `55` API routes under `src/app/api/`, `33` still call `supabase.auth.getUser()` inline instead of [src/lib/treasury/api-auth.ts](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/lib/treasury/api-auth.ts).
- `[e4]` `31` files under `src/` carry `eslint-disable @typescript-eslint/no-explicit-any` because [types/index.ts](file:///c:/Users/dhawa/OneDrive/Documents/lwc/types/index.ts) omits post-migration columns (`blocked*`, `owner_id`, `treasury_tx_group_id`).
- `[e5]` [OrderItemCard.tsx#L502](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/components/orders/OrderItemCard.tsx#L502) omits `stageId`/`itemId` on QC links; [qc/page.tsx#L30-L36](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/app/%28dashboard%29/dashboard/orders/%5Bid%5D/qc/page.tsx#L30-L36) grabs the first `in_progress` stage on the order.
- `[e6]` [advances/route.ts#L31](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/app/api/workers/%5Bid%5D/advances/route.ts#L31), [attendance-summary/route.ts#L26](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/app/api/workers/%5Bid%5D/attendance-summary/route.ts#L26), and [WorkerAttendanceModal.tsx#L30-L38](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/components/workers/WorkerAttendanceModal.tsx#L30-L38) format local-midnight dates using `.toISOString().split("T")[0]`.

### `[e7..e12]` Verified Baseline Facts — UI, Ops & Docs

- `[e7]` [kanban/route.ts#L53](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/app/api/kanban/route.ts#L53) omits `'dispatched'` on Phase 2 `order_items` (line `26` includes it for Phase 1 `orders`).
- `[e8]` [DashboardStatsCards.tsx#L25](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/app/%28dashboard%29/dashboard/components/DashboardStatsCards.tsx#L25) hardcodes `On Hold: 0`; [dashboard/stats/route.ts#L23-L38](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/app/api/dashboard/stats/route.ts#L23-L38) sums gross `quoted_amount` instead of receivables and skips `cancelled`/`dispatched` in Overdue.
- `[e9]` [Sidebar.tsx#L38-L41](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/components/layout/Sidebar.tsx#L38-L41) and [MobileNav.tsx](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/components/layout/MobileNav.tsx) run 7-query `useTreasuryOverview()` everywhere; [QueryProvider.tsx#L4](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/providers/QueryProvider.tsx#L4) bundles `ReactQueryDevtools`; `class-variance-authority` has `0` imports and `@types/qrcode` sits in `dependencies`.
- `[e10]` `030_notification_infrastructure.sql` and [send.ts](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/lib/notifications/send.ts) queue failed Telegram alerts into `notification_queue`, and `.env.example` sets `CRON_SECRET=`, with no cron worker.
- `[e11]` [022_attendance_archive.sql](file:///c:/Users/dhawa/OneDrive/Documents/lwc/supabase/migrations/022_attendance_archive.sql) archives attendance >30 days into `attendance_archive`, yet zero routes query it.
- `[e12]` [README.md#L14-L15](file:///c:/Users/dhawa/OneDrive/Documents/lwc/README.md#L14-L15) documents obsolete stages (`cad`, `woodwork`, `sanding`, `packing`) while `src/lib/fsm/tracks.ts` defines `carpentry`, `frame_making`, `polish`, `upholstery`, `qc_check`, `dispatch`.

### `[INFERRED]` Challengeable Scope Defaults
- `[INFERRED-1]` Isolate high-blast items (`DIR-03` Finance↔Treasury backfill and `DEPS-02` Next 15/ESLint 9) inside gated Wave 6 spikes so Waves 0–5 ship cleanly.
- `[INFERRED-2]` Route specs use Vitest Node mocks matching `tests/unit/security.test.ts` plus opt-in Supabase RLS tests (`RUN_DB_INTEGRATION=1`).
- `[INFERRED-3]` Treasury receipt photos (`receipt_url`) use a private `treasury-receipts` bucket with 5-minute signed URLs.

---

## Phase 1: Divergence & Council Synthesis

- **Framing (`antialgorithm`):** Deliver **Workshop Verification & Structural Hygiene** — closing silent drops, date shifts, auth gaps, and observability blind spots rather than a vague rewrite.

- **Tradeoff Council (`council`):**
  - *Architect:* Ship shared `requireWorkshopAuth`, `src/lib/date.ts`, and FSM guards in Wave 0 before touching routes or splitting large files.
  - *Skeptic & Pragmatist:* Land P1 bug/security fixes (`Waves 0–2`) first with green `npm test` between every wave; defer god-file splits (`Wave 3`) until route/FSM tests protect callers, and keep `Next 15` / Khata backfill isolated in `Wave 6`.
  - *Critic:* Remove `'unsafe-eval'` in CSP (`SEC-05`), keep `'unsafe-inline'` unless nonces are plumbed for `next-themes`, and verify production headers via `next start`.

---

## Phase 2: Architecture, Statecharts, Formal Invariants & Security

### Candidate Architecture Selection (`architect`)

| Dimension | **Candidate A (Selected): Canonical Modules + Migration `037` + Gated Wave 6** | **Candidate B (Rejected): Big-Bang API + Next 15 Rewrite** |
| :--- | :--- | :--- |
| **Rollout Safety** | Preserves HTTP contracts; green build & tests after every wave. | Breaks hooks and blocks P1 fixes behind codemods. |
| **Boundaries** | Unified `src/lib/auth/`, `src/lib/date.ts`, `src/lib/security/`, `src/lib/fsm/`. | Simultaneous churn across 100+ routes lacking baseline test coverage. |

### Production QC & Retry Statecharts (`statechart`)

```mermaid
stateDiagram-v2
    [*] --> qc_in_progress: Active qc_check stage (Phase 1 or 2)
    qc_in_progress --> next_or_complete: passed = true -> advanceStage / advanceOrderItemStage
    qc_in_progress --> remediate_target: passed = false -> sendBack / demote (never wedged)
    remediate_target --> qc_in_progress: Rework complete
```

```mermaid
stateDiagram-v2
    [*] --> pending: Telegram API failure (retry_count = 0)
    pending --> sent: Cron/Admin retry succeeds -> processed_at set
    pending --> pending: Fails with retry_count < max_retries -> 1m/5m/15m wait interval
    pending --> dead_letter: retry_count >= max_retries (shown in Admin Console)
```

### 6 Formal Invariants & Mutant Proofs (`hundred-x-engineer`)
1. **Multi-Item QC Determinism:** `/dashboard/orders/[id]/qc?stageId=<uuid>` targets that exact row; without `stageId`, it selects an active `qc_check` stage rather than earlier stages. *Mutant proof:* Reverting to `.find(s => s.status === 'in_progress')` fails `tests/unit/api-fsm-qc.test.ts`.
2. **IST Calendar Completeness:** `getMonthRangeIST(month)` includes day `1` through the exact calendar last day under `TZ=Asia/Kolkata`. *Mutant proof:* `.toISOString().split("T")[0]` drops month-end days in IST unit tests.
3. **Kanban Dispatch Parity:** Both Phase 1 orders and Phase 2 items in `dispatched` stay visible until completion.
4. **Notification Retry Conservation:** Failed Telegram calls queue once and retry up to `max_retries` without duplicate sends once marked `'sent'`.
5. **Workshop Auth Uniformity:** Zero routes skip `public.users.role` fallback or mutate soft-deleted orders (`deleted_at IS NOT NULL`).
6. **Storage Quarantine:** `qc-photos` and `design-files` reject non-images and `> 5 MB` files; `treasury-receipts` blocks `anon` reads and uses 5-minute signed URLs.

### Threat Boundaries & One Safety Fact (`blast-radius`)
- **Trust Boundaries:** HTML-escaped Telegram strings (`SEC-02`), MIME/URL checks (`SEC-03`), server-enforced roles (`SEC-01`, `BUG-08`), and manager inline-Kasar voiding (`BUG-05`).
- **One Safety Fact:** Extracting `requireWorkshopAuth` from [src/lib/treasury/api-auth.ts](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/lib/treasury/api-auth.ts) keeps `{ ok, supabase, user, role }` and HTTP `401`/`403` payloads identical.

---

## Phase 3: Visual Intent & Edge Contracts (`unparalleled`)

- **Design Tokens:** Preserve Smoked Walnut Dark (`#0B0A09` / `#131210` / `#C25E12`) and Gallery Travertine Light (`#F6F3EC` / `#FFFFFF` / `#B45309`) with `4.5:1` WCAG AA contrast and `font-mono tabular-nums`.
- **Edge States (`break-ui`):** 40-char filenames truncate (`min-w-0 truncate`) beside `44px` replace/remove buttons; expired receipt URLs show `"Receipt unavailable — Refresh"`; empty `notification_queue` reads `"All Telegram alerts delivered cleanly"`; `375px` mobile viewports show zero horizontal overflow.

---

## Phase 4: Self-Contained Execution Waves (`2–5 min` Tasks)

| Gate | Command | Pass Condition |
| :--- | :--- | :--- |
| Typecheck & Lint | `npx tsc --noEmit` ; `npm run lint` | Exit `0`, zero ESLint errors |
| Tests & Build | `npm test` ; `npm run build` | Exit `0`, all suites & routes green |

> **Boundary (`Waves 0–5`):** Do NOT bump `next`/`eslint` majors (`DEPS-02`) or backfill orders into `fm_ledger_entries` (`DIR-03`) outside Wave 6.

### Wave 0 — Canonical Shared Foundations (`TECH-01`, `TECH-04`, `BUG-02`, `SEC-02`, `SEC-03`)

#### Task 0.1 — Unified `requireWorkshopAuth` & Safe Error Helper
Create `src/lib/auth/api-auth.ts` exporting `requireWorkshopAuth(requireAdmin = false)` and `internalErrorResponse(context, err)` (`status: 500` generic JSON, server-logged stack), and re-export `requireTreasuryAuth` in [src/lib/treasury/api-auth.ts](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/lib/treasury/api-auth.ts).
- **Verify:** `npx tsc --noEmit` exits `0`.

#### Task 0.2 — Canonical IST Date Module
Create `src/lib/date.ts` (`getTodayIST()`, `getMonthRangeIST(month)`, `formatDateKeyIST(date)` using `Asia/Kolkata` / `Date.UTC`) and align `getMonthDateRange()` in [src/lib/payroll.ts](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/lib/payroll.ts).
- **Verify:** Add `tests/unit/date-ist.test.ts` (`2026-03`, leap Feb, `2026-12-24T19:00:00Z` -> `2026-12-25` IST) and run `npm test` -> pass.

#### Task 0.3 — Telegram HTML Escaping & Upload Guards
Escape `orderLink()` (`escapeHtml(encodeURIComponent(orderId))`), `typeLabel`, `stageLabel()`, and `blockReasonLabel()` fallbacks in [src/lib/notifications/templates.ts](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/lib/notifications/templates.ts). Create `src/lib/security/uploads.ts` (`validateImageFile` `<= 5 MB`, `isSafeStorageOrHttpsUrl`).
- **Verify:** Expand `tests/unit/notifications.test.ts` & `tests/unit/security.test.ts` with XSS/`javascript:` inputs -> pass.

#### Task 0.4 — DRY Formatters & Domain Constants
Move `formatINR` to `src/lib/utils.ts` (re-export in `calculations.ts`), consolidate stage/block labels in [src/lib/design-constants.ts](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/lib/design-constants.ts), replace inline formatters across `payroll`, `finance`, `PaymentLedgerPanel`, `templates.ts`, and `QuickCaptureFAB`, and fix `newStatus === "complete"` in [LogsTable.tsx#L69](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/app/%28dashboard%29/dashboard/admin/logs/LogsTable.tsx#L69).
- **Verify:** `npx tsc --noEmit` & `npm run lint` & `npm test` -> exit `0`.

---

### Wave 1 — Production & Financial Logic Bug Fixes (`BUG-01`..`BUG-07`)

#### Task 1.1 — Phase 2 Multi-Item QC & Phase 1 Fail Recovery
Update [OrderItemCard.tsx#L502](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/components/orders/OrderItemCard.tsx#L502) link to `/dashboard/orders/${orderId}/qc?stageId=${currentStage.id}&itemId=${item.id}`. Update [qc/page.tsx](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/app/%28dashboard%29/dashboard/orders/%5Bid%5D/qc/page.tsx) to read `searchParams` (`stageId`, `itemId`), prefer matching `qc_check` stage, then fallback to any active `qc_check` stage. Update [src/app/api/qc/route.ts#L129-L138](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/app/api/qc/route.ts#L129-L138) so Phase 1 fail invokes `sendBackToStage(orderStage.order_id, fallbackTarget, user.id)`.
- **Verify:** Add QC route cases in `tests/unit/api-fsm-qc.test.ts`; `npm test` -> pass.

#### Task 1.2 — Kanban `dispatched` Visibility
Include `'dispatched'` in [kanban/route.ts#L53](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/app/api/kanban/route.ts#L53) alongside `'in_production'` and `'on_hold'`.
- **Verify:** `npx tsc --noEmit` -> exit `0`.

#### Task 1.3 — Live On Hold, Overdue & Receivables KPIs
Update [dashboard/stats/route.ts](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/app/api/dashboard/stats/route.ts) to use `getTodayIST()`, exclude `['completed', 'dispatched', 'cancelled']` from Overdue, count live `on_hold` orders + blocked items, and sum `balance_due` from `order_financials` (excluding `cancelled`). Wire [DashboardStatsCards.tsx#L25](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/app/%28dashboard%29/dashboard/components/DashboardStatsCards.tsx#L25), `use-dashboard-stats.ts`, and [dashboard/page.tsx#L43-L68](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/app/%28dashboard%29/dashboard/page.tsx#L43-L68).
- **Verify:** `npx tsc --noEmit` & `npm test` -> pass.

#### Task 1.4 — IST Dates Across Attendance & Default Inputs
Replace `.toISOString().split("T")[0]` in [WorkerAttendanceModal.tsx](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/components/workers/WorkerAttendanceModal.tsx), [advances/route.ts#L31](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/app/api/workers/%5Bid%5D/advances/route.ts#L31), [attendance-summary/route.ts#L26](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/app/api/workers/%5Bid%5D/attendance-summary/route.ts#L26), `workers/page.tsx`, `orders/[id]/payments/route.ts`, `treasury/entries/route.ts`, and `treasury/check-duplicate/route.ts`.
- **Verify:** `npm test tests/unit/date-ist.test.ts` -> pass.

#### Task 1.5 — Inline Kasar Rollback & `EditOrderModal` Sync
Replace direct table rollback in [treasury/entries/route.ts#L204-L211](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/app/api/treasury/entries/route.ts#L204-L211) with `await voidTreasuryTxGroup(supabase, txGroupId, user.id)`. Drop the raw JSON `materials_checklist` field from [EditOrderModal.tsx](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/components/orders/EditOrderModal.tsx) and invalidate `["order", orderId]` in `OrderItemCard.tsx` and `usePayments.ts`.
- **Verify:** `npx tsc --noEmit` & `npm run lint` & `npm test` -> exit `0`.

---

### Wave 2 — API Auth/Role Consolidation, CSP & SQL Migration `037` (`SEC-01`, `SEC-03`..`05`, `BUG-08`, `MIG-01`, `PERF-05`)

#### Task 2.1 — Route Auth, Role Guards & Input Whitelists
Convert remaining `33` API routes to `requireWorkshopAuth(false|true)` (`admin`-only on `workers POST`, `workers/[id] PATCH/DELETE`, `finance/outstanding`, `export`, `admin/logs`, `users`, `production-timing`), guard missing routes (`attendance`, `customers`, `order-items/[itemId]/hold`, `orders/[id]/items`, `orders/[id]/events`), whitelist `workers POST`, reject `unit_price < 0` or unsafe `photo_url`, filter `.is("deleted_at", null)` on `hold`/`priority`, and use `internalErrorResponse()`.
- **Verify:** Expand `tests/unit/security.test.ts`; `npx tsc --noEmit` & `npm test` -> exit `0`.

#### Task 2.2 — Author & Apply `supabase/migrations/037_platform_hardening_and_receipts.sql`
Create Migration `037` with: partial indexes (`idx_orders_active_status_delivery`, `idx_orders_active_created`, `idx_fm_cheques_party_node`), 5 MB image-only bucket policies on `qc-photos` & `design-files`, private `treasury-receipts` bucket (`admin`/`manager` RLS), `process_audit_log()` triggers on financial tables (`worker_advances`, `payroll_settlements`, `payment_ledger`, `fm_ledger_entries`, `fm_cheques`), `security_invoker` view `worker_attendance_all` (`attendance` + `attendance_archive`), and atomic RPC `fm_rpc_log_settlement_with_kasar`.
- **Verify:** Apply locally via `supabase migration up` (`ON_ERROR_STOP=1`) with exit `0`.

#### Task 2.3 — CSP Hardening (`SEC-05`)
Remove `'unsafe-eval'` from [src/lib/security/headers.mjs](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/lib/security/headers.mjs), build (`npm run build`), and test `/login`, `/dashboard`, `/dashboard/treasury`, `/dashboard/finance` under `npm run start` with zero CSP errors.

---

### Wave 3 — Performance, Bundle Cleanup & Structural Refactor (`PERF-01`..`06`, `DEPS-01`, `TECH-02`..`05`)

#### Task 3.1 — Lightweight Alert Count Endpoint (`PERF-01`)
Add `GET /api/treasury/alerts-count` returning `{ pendingApprovalCount, shortfallCount }`, wire `useTreasuryAlertsCount()` in [useTreasury.ts](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/hooks/useTreasury.ts), and remove `useTreasuryOverview()` from `Sidebar.tsx` and `MobileNav.tsx`.

#### Task 3.2 — Dependencies & Devtools Splitting (`PERF-02`, `DEPS-01`)
Uninstall `class-variance-authority`, move `@tanstack/react-query-devtools` and `@types/qrcode` to `devDependencies`, dynamic-import devtools only in `development` inside [QueryProvider.tsx](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/providers/QueryProvider.tsx), and lazy-load charts on `/dashboard/finance`.
- **Verify:** `npm run build` compiles cleanly with reduced shared bundle size.

#### Task 3.3 — Parallel Queries, Event Actor & Archive Reads (`PERF-03`, `PERF-06`, `TECH-05`, `DIR-04`)
Use `Promise.all` for independent awaits in `dashboard/stats`, `workers/payroll` GET, `delivery-load`, `kanban`, and [src/lib/events.ts](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/lib/events.ts); pass `actorId` cleanly; query `worker_attendance_all` in `attendance-summary` and `payroll`; make `/dashboard/finance/page.tsx` a Server Component auth gate; delete dead `cancelOrderItems` branch in `orders/[id]/route.ts`.

#### Task 3.4 — Pagination & Projections (`PERF-04`)
Add `.range()` pagination plus `?mode=summary`/search filters on `GET /api/orders` and `GET /api/customers`, replacing `select("*")` with explicit field lists.
- **Verify:** `npm test` & `npm run build` -> pass.

#### Task 3.5 — Type Sync & God-File Decomposition (`TECH-02`, `TECH-03`, `TECH-04`)
Sync [types/index.ts](file:///c:/Users/dhawa/OneDrive/Documents/lwc/types/index.ts) with `001`–`037`, drop `no-explicit-any` suppressions in `engine.ts`, `OrderItemCard.tsx`, `OrderDetailView.tsx`, and `treasury/bridge.ts`, extract `assertStageReady()`, split sub-components from `payroll/page.tsx`, `OrderItemCard.tsx`, `LogsTable.tsx`, and `treasury/calendar/page.tsx`, and reuse [bottom-sheet.tsx](file:///c:/Users/dhawa/OneDrive/Documents/lwc/src/components/ui/bottom-sheet.tsx) in `QuickCaptureFAB.tsx`.
- **Verify:** `npm run lint` (`0` errors, `<= 5` justified `any` suppressions) & `npm test` -> pass.

---

### Wave 4 — Direction Upgrades & Test Fortress (`DIR-01`, `DIR-02`, `TEST-01`..`03`)

#### Task 4.1 — Treasury Receipt Upload & Signed Viewer (`DIR-01`)
Add compressed bill photo upload in `/dashboard/treasury/log` storing private object paths in `receipt_url`, `GET /api/treasury/receipt-url` returning `300s` signed URLs via `requireWorkshopAuth`, and a modal preview inside Pending Approvals.
- **Verify:** Upload, inspect proof modal, and approve `> ₹500` spot expense in browser verification.

#### Task 4.2 — Telegram Retry Cron & Admin Console (`DIR-02`)
Add `GET /api/cron/notifications-retry` guarded by `crypto.timingSafeEqual` against `CRON_SECRET`, retrying `pending` rows up to `max_retries`, plus a `"Notification Delivery"` tab + retry action in `/dashboard/admin/logs`.
- **Verify:** Unit-test `401` secret mismatch, retry success, max-retry exhaustion, and claim uniqueness.

#### Task 4.3 — Full API, FSM & DB Integration Suites (`TEST-01`..`03`)
Expand `tests/unit/fsm.test.ts` (cover `qc_checks` 24h guard & all `order_item` transitions), add `tests/unit/api-finance-treasury.test.ts` & `tests/unit/api-cron-notifications.test.ts`, and add opt-in `tests/integration/supabase-rls.test.ts` (`RUN_DB_INTEGRATION=1`).
- **Verify:** `npx tsc --noEmit` & `npm run lint` & `npm test` -> all pass (`>= 135` tests).

---

### Wave 5 — Documentation, DX & Preflight (`DOCS-01`, `DX-01`)

#### Task 5.1 — Docs, Agent Rules & Preflight Hook
Update [README.md](file:///c:/Users/dhawa/OneDrive/Documents/lwc/README.md) and [PROJECT_MAP.md](file:///c:/Users/dhawa/OneDrive/Documents/lwc/PROJECT_MAP.md) to match `TRACK_A_STAGES`/`TRACK_B_STAGES`, `001`–`037`, Treasury, `CRON_SECRET`, and live test totals; create `AGENTS.md` + `CLAUDE.md`; update [sync-git.ps1](file:///c:/Users/dhawa/OneDrive/Documents/lwc/sync-git.ps1) to block commits on failing typecheck/tests or untracked `.env`/`.sql` files.
- **Verify:** Run PowerShell syntax check and update [plans/README.md](file:///c:/Users/dhawa/OneDrive/Documents/lwc/plans/README.md).

---

### Wave 6 — Gated Design & Major Upgrade Track *(After Waves 0–5)*

#### Task 6.1 — Finance ↔ Treasury Khata Unification Spike (`DIR-03`)
Write `plans/finance-khata-unification.md` defining single-source receivables (`order_financials` vs `fm_view_party_balances`), historical backfill rules, and confirmation accrual policy.

#### Task 6.2 — Next 15/16 + ESLint 9 Migration Spike (`DEPS-02`)
Run `@next/codemod` for async `params`/`cookies()`, migrate ESLint config, test React/TanStack compatibility, and drop `legacy-peer-deps=true` from [.npmrc](file:///c:/Users/dhawa/OneDrive/Documents/lwc/.npmrc) and [.github/workflows/ci.yml](file:///c:/Users/dhawa/OneDrive/Documents/lwc/.github/workflows/ci.yml).

---

## Phase 5: 8-Dimension QA, YAGNI Cuts & Pre-Mortem Gauntlet

### 8-Dimension QA Summary (`qa-acceptance`)
- **Golden Path:** Multi-item order targets exact item QC stage (`?stageId=`); fail reactivates rework cleanly; Treasury `> ₹500` receipt uploads and renders via signed URL in Pending Approvals.
- **Boundaries & Security:** `00:15 IST` and month-end dates align; empty `notification_queue` shows clean message; unauthenticated/`viewer` calls return `401`/`403`; Telegram payloads escape HTML cleanly.

### YAGNI Cuts (`ponytail`)
- Rejected adding `zod` or running `shadcn` init (keep zero-dep TypeScript validators); deferred `Next 15` and historical Khata backfill to gated Wave 6.

### 6-Month Pre-Mortem (`plan-gauntlet`)

| Risk | Status | Early Tripwire & Mitigation |
| :--- | :---: | :--- |
| Removing `'unsafe-eval'` breaks prod charts | **Answered** | Run `npm run build && npm run start` headless browser check on `/dashboard/finance` & `/dashboard/treasury` in Wave 2. |
| Pagination breaks modal selectors | **Answered** | Retain lightweight `?mode=summary` search endpoints (`OrderQuickSearch`) and check callers via `blast-radius`. |
| MIME filter blocks iOS HEIC photos | **Answered** | Convert via `browser-image-compression` or whitelist `image/heic`/`image/heif` cleanly. |
| `022` archive cron already ran on prod | **Unsettled (check prod DB)** | Wave 3 `worker_attendance_all` SQL view merges archived attendance cleanly without data loss. |

---

## Done Criteria (Execution Complete When All Hold)
- [ ] `npx tsc --noEmit`, `npm run lint`, `npm test` (`>= 135` tests passing), and `npm run build` exit `0`.
- [ ] Local migrations `001`–`037` apply cleanly; RLS/RPC integration tests pass when `RUN_DB_INTEGRATION=1`.
- [ ] Browser E2E verifies Dark & Light modes across Dashboard KPIs, Multi-Item QC, Kanban `Dispatch`, Attendance Calendar, Receipt Proof, and Notification Delivery (`0` console errors, `0` horizontal overflow at `375px`).
- [ ] [plans/README.md](file:///c:/Users/dhawa/OneDrive/Documents/lwc/plans/README.md), [README.md](file:///c:/Users/dhawa/OneDrive/Documents/lwc/README.md), [PROJECT_MAP.md](file:///c:/Users/dhawa/OneDrive/Documents/lwc/PROJECT_MAP.md), and `AGENTS.md` align with current code.
