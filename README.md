# Laxmi Wood Craft (LWC) — Workshop Operations Platform

> Cloud-native ERP & factory floor execution system for bespoke furniture manufacturing, dual-track production lifecycles, artisan payroll reconciliation, Dual-Entity Treasury accounting, and stage-gated quality control.

---

## 🏗️ Architecture & Overview

LWC orchestrates bespoke furniture manufacturing from customer design handoff to dispatch alongside double-entry workshop treasury accounting. For full architecture diagrams and system invariants, see [**`PROJECT_MAP.md`**](./PROJECT_MAP.md).

### Core Capabilities

- **Dual-Track Finite State Machine (FSM)** (`src/lib/fsm/tracks.ts`):
  - **Track A (Solid Wood)**: `carpentry` ➔ `polish` ➔ `qc_check` ➔ `dispatch`
  - **Track B (Upholstered)**: `frame_making` ➔ `polish` ➔ `upholstery` ➔ `qc_check` ➔ `dispatch`
  - **Sanding Guard**: Enforces `sanding_complete === true` on `carpentry` and `frame_making` before advancement.
  - **Quality Control Gate**: Mandatory checklist and photo proof (`qc-photos` bucket) before advancing past `qc_check`, with remediation loops on failure (`sendBackToStage` / `sendBackOrderItemToStage` / `demoteOrderItemStage`).
- **Dual-Entity Double-Entry Treasury (`/dashboard/treasury`)**:
  - Tracks wallets, Office Tijori (`SAFE_TIJORI`), company banks (`BANK_LWC`, `BANK_LI`), Client/Vendor/Karigar Khata, PDC/EMI cash timeline, physical cash reconciliation, and private bill receipt proofs (`treasury-receipts` signed URLs).
- **Artisan Wage & Cash Advance Settlement Ledger (`/dashboard/workers/payroll`)**:
  - IST-safe (`Asia/Kolkata`) calendar window aggregation (`worker_attendance_all` + `worker_advances`), frozen monthly snapshots, and atomic Treasury payroll bridges.
- **Physical Job Card QR Scan-to-Advance (`/print/items/[itemId]`)**:
  - Printable QR job cards deep-linking directly into `/dashboard/orders/[id]?item=[itemId]`.
- **Telegram Notification Hub & Retry Queue (`/dashboard/admin/logs`)**:
  - HTML-escaped Telegram alerts with queued failure retry (`GET /api/cron/notifications-retry`) and Admin delivery console.

---

## 🛠️ Tech Stack

- **Framework**: [Next.js 14.2](https://nextjs.org/) (App Router, Server Components, Route Handlers)
- **Language**: TypeScript 5 (Strict Mode)
- **Database & Auth**: [Supabase](https://supabase.com/) PostgreSQL 15+ (Migrations `001`–`037`, RLS, `public.get_role()`, Audit Triggers)
- **Object Storage**: Supabase Storage (`qc-photos`, `design-files`, private `treasury-receipts`)
- **State & Data Fetching**: TanStack Query v5
- **Styling**: Tailwind CSS v3.4, Radix UI Primitives, Lucide Icons, Sonner Toasts
- **Testing**: Vitest v2.1.9 (unit suites + opt-in Postgres integration suite)
- **CI/CD**: GitHub Actions (`.github/workflows/ci.yml`), Vercel Edge Platform

---

## 🚀 Getting Started

### 1. Prerequisites
- **Node.js**: v20.x or higher
- **npm**: v10.x or higher
- A Supabase project with migrations `001`–`037` applied

### 2. Installation
```bash
git clone https://github.com/dhawal467/lwc.git
cd lwc
npm install
```

### 3. Environment Configuration
Create `.env.local` in the project root (see `.env.example`):

```env
# Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL="https://your-project.supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="your-anon-key"
SUPABASE_SERVICE_ROLE_KEY="your-service-role-key"

# Application URL (for QR codes & Telegram deep links)
NEXT_PUBLIC_APP_URL="http://localhost:3000"

# Telegram Notifications & Cron Retry Worker
TELEGRAM_BOT_TOKEN="your-bot-token"
TELEGRAM_CHAT_ID="your-chat-id"
CRON_SECRET="your-random-cron-secret"
```

### 4. Running Locally
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

---

## 🧪 Verification & Testing

```bash
# TypeScript validation
npx tsc --noEmit

# ESLint check
npm run lint

# Run automated unit tests (runs all specs under tests/unit/)
npm test

# Optional: Run live Supabase migration/RLS integration specs
RUN_DB_INTEGRATION=1 npm test tests/integration/supabase-rls.test.ts

# Production build
npm run build
```

---

## 🔄 Git Synchronization Protocol

Always synchronize `main` and `dev` using the preflight-checked PowerShell sync script:

```powershell
powershell -ExecutionPolicy Bypass -File .\sync-git.ps1 "feat: your commit message"
```
