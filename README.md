# Till Death Do Us Part — Photobooth Queue Microsite

A dynamic photobooth queue microsite and live companion built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **Supabase (PostgreSQL + Realtime + Storage)** — featuring a romantic-gothic **"Till Death Do Us Part"** default theme and full remote customization & operations APIs for your internal **`friday-v3`** dashboard.

---

## Features & Routes

- **`/` — Landscape iPad / TV Split Display**
  - **Left Panel**: High-contrast scannable QR code (`qrcode.react`) encoding `${NEXT_PUBLIC_APP_URL}/join`, plus automatic **Closed** and **Queue Full** states driven live from `queue_settings`.
  - **Right Panel**: Animated **NOW SERVING** display with live Supabase Realtime sync, **Re-call / Alert** visual pulse, **Paused** intermission banner, and compact counters (**Latest Issued**, **Joined Today**, **In Waiting**).
  - **Dynamic Theme Engine**: Live presets (`romantic-gothic`, `corporate-clean`, `midnight-horror`, `golden-gala`), custom hex colors, font presets, uploaded logos/corner art/backgrounds, and toggleable corner `Staff / Host` button.
- **`/join` — Mobile Guest Join Page**
  - Mobile-first card driven by live `queue_settings` (dynamic title/subtitle, Open/Closed & Max Capacity enforcement, and Required/Optional/Hidden Phone & Email fields).
  - Prevents duplicate active registrations per device and redirects straight to `/ticket?id=<ticket_id>`.
- **`/ticket` — Guest Live Queue Companion**
  - Displays **Your Queue Number**, **Currently Serving**, **People Ahead**, and **Estimated Wait Time** (`peopleAhead * est_minutes_per_session`).
  - Subscribes to **Supabase Realtime** on both `queue_entries` and `queue_settings`, with a gentle 5-second polling fallback, Re-call alerts, Pause notices, and Skip/Completed states.
- **`/api/admin/*` — CORS-Enabled Admin API for `friday-v3`**
  - Connects your separate internal Vite + React dashboard via `.env` without modifying `friday`'s backend. See [`docs/FRIDAY_V3_INTEGRATION.md`](./docs/FRIDAY_V3_INTEGRATION.md).

---

## Quick Setup

### 1. Database Setup (Supabase)

- **Fresh Project**: Open **SQL Editor** in Supabase and run [`supabase/schema.sql`](./supabase/schema.sql).
- **Existing v1 Project**: Open **SQL Editor** in Supabase and run [`supabase/migration_v2_internal_dashboard.sql`](./supabase/migration_v2_internal_dashboard.sql).
  - Upgrades `queue_entries` (`email`, `called_at`, `completed_at`, `recall_count`, `last_recalled_at`, `'skipped'` status).
  - Creates Realtime-enabled `queue_settings` and public `event-assets` Storage bucket.

### 2. Environment Variables

Copy [`.env.example`](./.env.example) to `.env.local` (or configure in **Vercel -> Project Settings -> Environment Variables**):

| Variable | Required | Description |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_APP_URL` | Yes (Prod) | Public URL of your deployed site (e.g. `https://photobooth.yourdomain.com`), used for the iPad QR code. |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Your Supabase Project URL (`Project Settings -> API`). |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Your Supabase publishable/anon key (`Project Settings -> API Keys`). |
| `SUPABASE_SERVICE_ROLE_KEY` | Recommended | Server-only Supabase secret key for admin writes, Storage uploads, and CSV exports. |
| `STAFF_PIN` | Optional | PIN code for the iPad **Staff / Host** modal (default `1402`). |
| `ADMIN_API_KEY` | Optional | Dedicated API key for `friday-v3` calls to `/api/admin/*` (falls back to `STAFF_PIN`). |
| `ALLOWED_ADMIN_ORIGINS` | Optional | Comma-separated CORS origins for `friday-v3` (defaults to `*`). |
| `NEXT_PUBLIC_HIDE_STAFF_BUTTON` | Optional | Set `true` to hide the corner Staff button on the public iPad display. |
| `QUEUE_TIMEZONE` | Optional | Venue IANA timezone (defaults to `Asia/Kuala_Lumpur`). |

### 3. Run Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000` for the iPad display, or `http://localhost:3000/join` for the mobile guest flow.

### 4. Connecting `friday-v3`

Follow [`docs/FRIDAY_V3_INTEGRATION.md`](./docs/FRIDAY_V3_INTEGRATION.md) for the exact `.env` keys and copy-pasteable Axios + TanStack Query hooks for `friday-v3`.
