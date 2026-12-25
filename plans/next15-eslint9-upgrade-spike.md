# Migration Spike (`DEPS-02`): Next.js 15/16 + ESLint 9 Upgrade Readiness

> **Status:** Spike & Migration Blueprint (`Wave 6`, Task `6.2`)  
> **Current Versions (`package.json`):** `next@14.2.35`, `react@^18`, `eslint@^8`, `eslint-config-next@14.2.35`, `recharts@^3.8.1`, `@tanstack/react-query@^5.96.2`  
> **Blocking Workaround Today:** [.npmrc](../.npmrc) and [.github/workflows/ci.yml](../.github/workflows/ci.yml) pass `--legacy-peer-deps`.

---

## 1. Exact Breaking Surface Inventory

### A. Async `cookies()` (`src/lib/supabase/server.ts`)
- Currently [src/lib/supabase/server.ts](../src/lib/supabase/server.ts) calls `const cookieStore = cookies()` synchronously inside `createClient()`.
- Under Next 15+, `cookies()` returns `Promise<ReadonlyRequestCookies>`.
- **Impact:**
  1. `createClient()` becomes `export async function createClient()`.
  2. Switching to `await createClient()` touches:
     - `src/lib/auth/api-auth.ts` (`requireWorkshopAuth`, already `async` -> minimal 1-line `await createClient()` fix covers all `30+` routes using `requireWorkshopAuth`!).
     - Remaining direct `createClient()` callers (`src/app/api/user/me/route.ts`, `src/app/api/user/profile/route.ts`, plus Server Components `dashboard/page.tsx`, `finance/page.tsx`, `admin/logs/page.tsx`, `orders/[id]/page.tsx`, `orders/[id]/qc/page.tsx`, `customers/[id]/page.tsx`, `treasury/khata/[nodeId]/page.tsx`, `print/items/[itemId]/page.tsx`).
     - Test mocks mocking `@/lib/supabase/server` (`tests/unit/security.test.ts`, `tests/unit/api-fsm-qc.test.ts`, `tests/unit/api-cron-notifications.test.ts`, `tests/unit/api-finance-treasury.test.ts`) must update `mockReturnValue(...)` to `mockResolvedValue(...)` where routes call `await createClient()` directly (`requireWorkshopAuth` handles both sync and `Promise` seamlessly in TypeScript if `await createClient()` is used!).

### B. Async `params` & `searchParams` Across Pages & Route Handlers
- **App Router Pages (`6` files):**
  - `src/app/(auth)/login/page.tsx` (`searchParams`)
  - `src/app/(dashboard)/dashboard/customers/[id]/page.tsx` (`params`)
  - `src/app/(dashboard)/dashboard/orders/[id]/page.tsx` (`params`)
  - `src/app/(dashboard)/dashboard/orders/[id]/qc/page.tsx` (`params`, `searchParams`)
  - `src/app/(dashboard)/dashboard/treasury/khata/[nodeId]/page.tsx` (`params`)
  - `src/app/print/items/[itemId]/page.tsx` (`params`)
- **Dynamic Route Handlers (`20+` files under `src/app/api/`):**
  Every `[id]`, `[itemId]`, `[fileId]`, `[paymentId]`, `[nodeId]` route handler (`{ params }: { params: Promise<{ ... }> }`) plus matching Vitest route invocations (`tests/unit/*.test.ts` passing `{ params: Promise.resolve({ ... }) }`).
- **Automated Codemod:**
  ```powershell
  npx @next/codemod@canary next-async-request-api .
  ```
  Run interactively/branch-isolated first, then manually update Vitest call sites where tests invoke route handlers directly with `{ params: { id: ... } }`.

### C. ESLint 9 Flat Config (`eslint-config-next@15+`) & `--legacy-peer-deps` Removal
- Replace `.eslintrc.json` (`extends: ["next/core-web-vitals", "next/typescript"]`) with `eslint.config.mjs` using Next 15's native flat config (`@next/eslint-plugin-next` + `typescript-eslint`).
- Verify `React 18` vs `React 19` peer dependencies across `recharts@^3.8.1`, `@radix-ui/*`, `sonner`, `next-themes@^0.4.6`, and `vitest@^2.1.9` **before** deleting `legacy-peer-deps=true` from [.npmrc](../.npmrc) and switching `npm ci --legacy-peer-deps` -> `npm ci` in [.github/workflows/ci.yml](../.github/workflows/ci.yml).

---

## 2. Recommended Execution Sequence (Next Isolated PR)

1. Upgrade `eslint` + `eslint-config-next` -> migrate `.eslintrc.json` to `eslint.config.mjs` -> verify `npm run lint` passes on Next 14 baseline first.
2. Upgrade `next` (`14.2.35 -> 15.x`) keeping `react@^18` initially -> run `npx @next/codemod@canary next-async-request-api .` -> make `createClient()` async -> update `tests/unit/*.test.ts` `{ params: Promise.resolve(...) }` helpers.
3. Verify `npm ci` clean install without `--legacy-peer-deps`, delete `.npmrc` `legacy-peer-deps=true`, update [.github/workflows/ci.yml](../.github/workflows/ci.yml), and run full `npx tsc --noEmit && npm run lint && npm test && npm run build`.
4. Only after `Next 15 + React 18` is green on production build & browser QA, optionally evaluate `React 19` + `Recharts` peer alignment in a separate PR.
