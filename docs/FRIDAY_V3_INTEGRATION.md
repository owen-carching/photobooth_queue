# Integrating Photobooth Queue into `friday-v3`

This guide connects your internal **`friday-v3`** SPA (Vite + React 18 + TypeScript + Axios + TanStack Query + TanStack Table + Recharts + `react-colorful` + `qrcode.react`) to this standalone Photobooth Kiosk app via **`.env`** — **without modifying `friday`'s external Cloud Run / Laravel backend**.

---

## 1. Environment Variables Setup

### A. On This Photobooth App (Vercel Environment Variables)

Add these in **Vercel -> photobooth-queue -> Settings -> Environment Variables** (then **Redeploy**):

| Variable | Example Value | Purpose |
| :--- | :--- | :--- |
| `ADMIN_API_KEY` | `pb_admin_super_secret_key_2026` | Secret key checked on `/api/admin/*` requests from `friday-v3`. |
| `ALLOWED_ADMIN_ORIGINS` | `https://your-friday-v3-domain.com,http://localhost:5173` | CORS allowlist for your `friday-v3` SPA (leave blank or `*` during testing). |
| `SUPABASE_SERVICE_ROLE_KEY` | `sb_secret_...` *(from Supabase -> API Keys -> Secret keys)* | Lets Vercel API routes write to `queue_settings`, `queue_entries`, and `event-assets` Storage securely. |
| `NEXT_PUBLIC_HIDE_STAFF_BUTTON` | `true` *(optional)* | Forces the corner `Staff / Host` button off on the public iPad display (can also be toggled live in `queue_settings`). |

### B. On `friday-v3` (`.env`)

Add these to your `friday-v3/.env` file (remember Vite exposes `VITE_*` variables to the browser):

```env
# Base URL of your deployed Photobooth Queue Vercel app (no trailing slash)
VITE_PHOTOBOOTH_API_URL=https://your-photobooth-queue.vercel.app

# Must match ADMIN_API_KEY (or STAFF_PIN) configured on Photobooth Queue Vercel
VITE_PHOTOBOOTH_ADMIN_KEY=pb_admin_super_secret_key_2026

# Optional: For instant Realtime auto-refresh inside friday-v3 (alongside TanStack Query polling)
VITE_PHOTOBOOTH_SUPABASE_URL=https://sdyacpsqvhzjrhzvmaxg.supabase.co
VITE_PHOTOBOOTH_SUPABASE_ANON_KEY=sb_publishable_...
```

> **Note:** `friday-v3` already uses `VITE_FRIDAY_API_URL` for your main Cloud Run API. Create a **separate** Axios instance (`photoboothApi`) using `VITE_PHOTOBOOTH_API_URL` so your main `friday` Axios interceptors/auth headers don't collide.
>
> **No Staff Password Prompt Needed in `friday-v3`:** Your top 3 access tiers in `friday-v3` already control who can open the Photobooth Queue page. Keep `VITE_PHOTOBOOTH_ADMIN_KEY` in `.env` so `friday-v3` sends it silently in the background (`x-admin-key` header) — staff never type a password, and outsiders cannot call `/api/admin/*` directly.

---

## 2. Database Migration (Run Once in Supabase)

Open your Supabase **SQL Editor** (`sdyacpsqvhzjrhzvmaxg`) and run [`supabase/migration_v2_internal_dashboard.sql`](../supabase/migration_v2_internal_dashboard.sql). This safely adds:
- `queue_entries` columns: `email`, `called_at`, `completed_at`, `recall_count`, `last_recalled_at`, plus `'skipped'` (No-Show) status.
- `queue_settings` table (Realtime-enabled) for live branding, theme presets, colors, fonts, pause/open toggles, capacity limits, session duration, and phone/email rules.
- `event-assets` public Storage bucket for uploaded logos, corner art, and backgrounds.

---

## 3. Admin REST Endpoints Exposed by This App

All `/api/admin/*` endpoints support CORS preflight (`OPTIONS`) and authenticate via `x-admin-key: <VITE_PHOTOBOOTH_ADMIN_KEY>` (or `Authorization: Bearer <key>`).

| Method & Path | Purpose |
| :--- | :--- |
| `GET /api/admin/dashboard?date=YYYY-MM-DD` | Returns `{ queueDate, summary, analytics, settings, entries, links: { kioskUrl, joinUrl } }` |
| `POST /api/admin/queue/action` | Operations: `{ action: "call_next" \| "recall" \| "skip" \| "complete" \| "requeue" \| "pause" \| "resume" \| "open" \| "close" \| "reset_day", entryId?, callNextAfter?, confirm? }` |
| `GET /api/admin/settings` | Fetches `{ settings, presets }` |
| `PATCH /api/admin/settings` | Updates text, colors, fonts, rules, or applies a preset `{ applyPreset: "romantic-gothic" \| "corporate-clean" \| "midnight-horror" \| "golden-gala" }` |
| `POST /api/admin/upload` | Multipart form upload (`file`, `slot: "logo" \| "corner" \| "background"`) -> uploads to `event-assets` & updates `queue_settings` |
| `GET /api/admin/export?date=YYYY-MM-DD` | Downloads CSV (`queue_number`, `full_name`, `phone_number`, `email`, `status`, `queue_date`, `registered_time`, `wait_minutes`, `called_at`, `completed_at`, `created_at`) |

---

## 4. Drop-In Axios Client & TanStack Query Hooks for `friday-v3`

Create `src/services/photobooth.ts` inside `friday-v3`:

```ts
import axios from "axios";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export type QueueStatus = "waiting" | "serving" | "done" | "skipped" | "cancelled";
export type FieldRequirement = "required" | "optional" | "hidden";
export type ThemePresetId =
  | "romantic-gothic"
  | "corporate-clean"
  | "midnight-horror"
  | "golden-gala"
  | "custom";
export type FontPresetId = "romantic" | "modern" | "editorial" | "gothic";
export type CornerStyleId = "roses" | "none" | "custom";

export interface PhotoboothEntry {
  id: string;
  queue_number: number;
  queue_date: string;
  registered_time?: string;
  full_name: string;
  phone_number: string;
  email?: string | null;
  status: QueueStatus;
  called_at?: string | null;
  completed_at?: string | null;
  recall_count?: number;
  last_recalled_at?: string | null;
  created_at: string;
}

export interface PhotoboothSettings {
  id: string;
  event_title: string;
  event_subtitle: string;
  join_subtitle: string;
  qr_cta_text: string;
  theme_preset: ThemePresetId;
  bg_color_start: string;
  bg_color_end: string;
  card_bg_color: string;
  accent_color: string;
  accent_secondary_color: string;
  text_primary_color: string;
  font_preset: FontPresetId;
  corner_style: CornerStyleId;
  show_floating_hearts: boolean;
  logo_url: string | null;
  corner_graphic_url: string | null;
  background_image_url: string | null;
  is_open: boolean;
  is_paused: boolean;
  pause_message: string;
  closed_message: string;
  max_waiting_capacity: number;
  est_minutes_per_session: number;
  phone_requirement: FieldRequirement;
  email_requirement: FieldRequirement;
  show_kiosk_staff_button: boolean;
}

export interface PhotoboothDashboardResponse {
  queueDate: string;
  summary: {
    queueDate: string;
    currentlyServing: number | null;
    currentlyServingName: string | null;
    currentlyServingEntryId: string | null;
    currentlyServingRecallCount: number;
    latestIssuedNumber: number;
    totalJoinedToday: number;
    waitingCount: number;
    doneCount: number;
    skippedCount: number;
    nextWaitingNumber: number | null;
    isAtCapacity: boolean;
  };
  analytics: {
    totalIssued: number;
    currentlyWaiting: number;
    currentlyServing: number | null;
    completedCount: number;
    skippedCount: number;
    noShowRatePercent: number;
    averageWaitMinutes: number | null;
    peakHour: { hourLabel: string; count: number } | null;
    hourlyBreakdown: Array<{ hour: string; label: string; count: number }>;
  };
  settings: PhotoboothSettings;
  entries: PhotoboothEntry[];
  links: {
    kioskUrl: string;
    joinUrl: string;
  };
}

export const photoboothApi = axios.create({
  baseURL: import.meta.env.VITE_PHOTOBOOTH_API_URL,
  headers: {
    "x-admin-key": import.meta.env.VITE_PHOTOBOOTH_ADMIN_KEY ?? "",
  },
});

export const PHOTOBOOTH_QUERY_KEY = ["photobooth", "dashboard"] as const;

export function usePhotoboothDashboard(date?: string) {
  return useQuery({
    queryKey: [...PHOTOBOOTH_QUERY_KEY, date ?? "today"],
    queryFn: async () => {
      const { data } = await photoboothApi.get<PhotoboothDashboardResponse>(
        "/api/admin/dashboard",
        { params: date ? { date } : undefined }
      );
      return data;
    },
    refetchInterval: 4000,
  });
}

export function usePhotoboothAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      action:
        | "call_next"
        | "recall"
        | "skip"
        | "complete"
        | "requeue"
        | "pause"
        | "resume"
        | "open"
        | "close"
        | "reset_day";
      entryId?: string;
      callNextAfter?: boolean;
      confirm?: "RESET";
      queueDate?: string;
    }) => {
      const { data } = await photoboothApi.post<PhotoboothDashboardResponse>(
        "/api/admin/queue/action",
        payload
      );
      return data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData([...PHOTOBOOTH_QUERY_KEY, "today"], data);
      void queryClient.invalidateQueries({ queryKey: PHOTOBOOTH_QUERY_KEY });
    },
  });
}

export function useUpdatePhotoboothSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      patch: Partial<PhotoboothSettings> & { applyPreset?: ThemePresetId }
    ) => {
      const { data } = await photoboothApi.patch<{
        ok: boolean;
        settings: PhotoboothSettings;
      }>("/api/admin/settings", patch);
      return data.settings;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PHOTOBOOTH_QUERY_KEY });
    },
  });
}

export function useUploadPhotoboothAsset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      file,
      slot,
    }: {
      file: File;
      slot: "logo" | "corner" | "background";
    }) => {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("slot", slot);
      const { data } = await photoboothApi.post<{
        ok: boolean;
        url: string;
        settings: PhotoboothSettings;
      }>("/api/admin/upload", formData);
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PHOTOBOOTH_QUERY_KEY });
    },
  });
}

export async function downloadPhotoboothCsv(date?: string) {
  const response = await photoboothApi.get("/api/admin/export", {
    params: date ? { date } : undefined,
    responseType: "blob",
  });
  const blobUrl = URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = `photobooth-queue-${date ?? "today"}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(blobUrl);
}
```

---

## 5. Matching `friday-v3` Packages to Each Feature

Since `friday-v3` already has these libraries installed, you can wire the new route (e.g. `src/routes/photobooth-queue.tsx`) directly with zero new dependencies:

1. **Live Queue Table**: Use `@tanstack/react-table` with `data.entries`, showing `queue_number`, `full_name`, `phone_number`, `email`, `registered_time`, `status`, and quick per-row buttons (**Re-call**, **Complete**, **Skip**, **Re-queue**).
2. **Customer Matching**: Normalize `entry.phone_number` (strip non-digits, normalize `01x` <-> `601x`) and `entry.email` to link guests to existing `friday` customer records in the table or side drawer.
3. **Theme Pickers**: Wire `react-colorful` (`HexColorPicker`) to `bg_color_start`, `bg_color_end`, `card_bg_color`, `accent_color`, `accent_secondary_color`, and `text_primary_color`, plus quick preset buttons for `"romantic-gothic"`, `"corporate-clean"`, `"midnight-horror"`, and `"golden-gala"`.
4. **Analytics Chart**: Pass `data.analytics.hourlyBreakdown` directly into `recharts` (`<ResponsiveContainer>` + `<BarChart data={analytics.hourlyBreakdown}>`).
5. **Downloadable Table-Tent QR Code**: Render `<QRCodeCanvas value={data.links.joinUrl} size={512} />` from `qrcode.react` inside `friday-v3` and export PNG via `canvas.toDataURL("image/png")`.
