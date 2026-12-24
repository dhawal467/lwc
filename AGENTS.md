# LWC Workshop Platform — Agent & Developer Contract

## Commands
- Typecheck: `npx tsc --noEmit`
- Lint: `npm run lint`
- Unit tests: `npm test`
- DB integration tests (optional): `$env:RUN_DB_INTEGRATION="1"; npm test tests/integration/supabase-rls.test.ts`
- Production build: `npm run build`
- Branch sync: `powershell -ExecutionPolicy Bypass -File .\sync-git.ps1 "<message>"`

## Non-Negotiable Architecture Rules
1. **API Auth (`requireWorkshopAuth`)**: All workshop/admin Route Handlers must call `requireWorkshopAuth(requireAdmin)` from `src/lib/auth/api-auth.ts` (or its alias `requireTreasuryAuth`). Never read `user.app_metadata.role` without the `public.users.role` database fallback, and return `internalErrorResponse(...)` on unexpected server errors.
2. **IST Dates (`src/lib/date.ts`)**: Never use `.toISOString().split("T")[0]` for business dates, month windows, or CSV exports. Always use `getTodayIST()`, `getCurrentMonthIST()`, `formatDateKeyIST()`, or `getMonthRangeIST()`.
3. **FSM & Quality Gates (`src/lib/fsm/engine.ts`)**: Keep `TRACK_A_STAGES` (`carpentry`, `polish`, `qc_check`, `dispatch`) and `TRACK_B_STAGES` (`frame_making`, `polish`, `upholstery`, `qc_check`, `dispatch`). Pass `actorId` to `createServiceRoleClient(actorId)` so `audit_logs` attributes changes cleanly.
4. **Treasury (`fm_*`) & Receipts**: Preserve double-entry isolation, Boss (`> ₹500`) approval gates, and private `treasury-receipts` signed URLs via `/api/treasury/receipt-url` (`storage://treasury-receipts/...`).
5. **Security & Uploads**: Escape all Telegram HTML variables (`templates.ts`), validate uploaded files via `validateImageFile()` (`<= 5 MB`), and validate external URLs via `isSafeStorageOrHttpsUrl()`.
