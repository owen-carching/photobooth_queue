# Till Death Do Us Part — Photobooth Queue Microsite

A romantic-gothic **"Till Death Do Us Part"** photobooth queue microsite built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **Supabase (PostgreSQL + Realtime)** — ready for one-click deployment to **Vercel**.

---

## Features & Routes

- **`/` — Landscape iPad Split Display**
  - **Left Panel**: High-contrast scannable QR code (`qrcode.react`) encoding `${NEXT_PUBLIC_APP_URL}/join` so guests can scan on any Wi-Fi or mobile carrier.
  - **Right Panel**: Animated **NOW SERVING** display with live Supabase Realtime sync, plus compact counters for **Latest Issued**, **Joined Today**, and **In Waiting**.
  - **Corner `Staff / Host` Console** (optional PIN lock via `STAFF_PIN`):
    - **Call Next Number**: Marks the current `serving` guest as `done` and promotes the next `waiting` guest to `serving`.
    - **Export Today's CSV**: Downloads `till-death-queue-YYYY-MM-DD.csv` (`queue_number`, `full_name`, `phone_number`, `status`, `created_at`).
    - **Start New Day / Reset Counter**: Safe two-step confirmation to reset today's counter back to `#001`.
- **`/join` — Mobile Guest Join Page**
  - Mobile-first card with friendly validation for **Full Name** and **Phone Number**.
  - Safely assigns sequential daily numbers (`queue_date` + Postgres advisory lock RPC) and redirects to `/ticket?id=<ticket_id>` while storing the ticket ID in `localStorage`.
- **`/ticket` — Guest Live Queue Companion**
  - Displays **Your Queue Number**, **Currently Serving**, and **People Ahead** (`yourNumber - currentlyServing`, clamped cleanly).
  - Subscribes to **Supabase Realtime** (`postgres_changes` on `public.queue_entries`) with a gentle 5-second polling & screen-wake fallback, plus a dramatic crimson spotlight banner when it's the guest's turn.

---

## Quick Setup

### 1. Database Setup (Supabase)

1. Create a new project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** in your Supabase Dashboard and run the full script in [`supabase/schema.sql`](./supabase/schema.sql).
   - Creates `public.queue_entries` with indexes and RLS policies.
   - Adds atomic functions `join_queue_today` and `call_next_queue_entry` to prevent race conditions when multiple guests scan simultaneously.
   - Adds `public.queue_entries` to the `supabase_realtime` publication.

### 2. Environment Variables

Copy [`.env.example`](./.env.example) to `.env.local` and fill in your values:

```bash
cp .env.example .env.local
```

| Variable | Required | Description |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_APP_URL` | Yes (Prod) | Public URL of your deployed site (e.g. `https://photobooth.yourdomain.com`), used for the iPad QR code. |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Your Supabase Project URL (`Project Settings -> API`). |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Your Supabase anon/public key (`Project Settings -> API`). |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional | Server-only Supabase Service Role key for API route writes/exports. |
| `STAFF_PIN` | Optional | PIN code required to unlock the corner **Staff / Host** modal on the iPad (leave blank to disable PIN). |
| `QUEUE_TIMEZONE` | Optional | Venue IANA timezone (e.g. `Asia/Singapore`, `America/New_York`) so evening events don't roll over at midnight UTC. |

> **Local Preview Note**: If you run `npm run dev` before setting Supabase credentials, the app automatically runs in a temporary local preview store so you can test the UI immediately.

### 3. Run Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000` for the iPad display, or `http://localhost:3000/join` for the mobile guest flow.

### 4. Deploy to Vercel

1. Push this repository to GitHub / GitLab / Bitbucket.
2. Import the project in [Vercel](https://vercel.com/new).
3. Add the environment variables from `.env.example` in **Vercel Project Settings -> Environment Variables** (set `NEXT_PUBLIC_APP_URL` to your production Vercel URL).
4. Deploy!
