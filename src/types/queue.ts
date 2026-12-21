export type QueueStatus =
  | "waiting"
  | "serving"
  | "done"
  | "skipped"
  | "cancelled";

export type FieldRequirement = "required" | "optional" | "hidden";
export type QueueMode = "individual" | "group" | "both";
export type ResetMode = "daily" | "continuous";

export type ThemePresetId =
  | "romantic-gothic"
  | "corporate-clean"
  | "midnight-horror"
  | "golden-gala"
  | "custom";

export type FontPresetId = "romantic" | "modern" | "editorial" | "gothic";

export type CornerStyleId = "roses" | "none" | "custom";

export interface QueueEntry {
  id: string;
  queue_id?: string;
  queue_number: number;
  sort_order?: number | null;
  queue_date: string; // YYYY-MM-DD
  registered_time?: string; // HH:MM:SS AM/PM (Malaysia Time)
  full_name: string;
  phone_number: string;
  email?: string | null;
  party_size?: number;
  group_relation?: string | null;
  status: QueueStatus;
  called_at?: string | null;
  completed_at?: string | null;
  recall_count?: number;
  last_recalled_at?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface QueueSettings {
  id: string;
  slug: string;
  name: string;
  campaign_id: string | null;
  is_default: boolean;
  event_title: string;
  event_subtitle: string;
  join_subtitle: string;
  join_eyebrow_text: string;
  join_eyebrow_icon: string;
  join_button_text: string;
  join_button_icon: string;
  qr_cta_text: string;
  theme_preset: ThemePresetId;
  bg_color_start: string;
  bg_color_end: string;
  card_bg_color: string;
  accent_color: string;
  accent_secondary_color: string;
  text_primary_color: string;
  qr_fg_color: string;
  qr_bg_color: string;
  font_preset: FontPresetId;
  corner_style: CornerStyleId;
  show_floating_hearts: boolean;
  floating_animation_url: string | null;
  logo_url: string | null;
  corner_graphic_url: string | null;
  background_image_url: string | null;
  is_open: boolean;
  is_paused: boolean;
  pause_message: string;
  closed_message: string;
  max_waiting_capacity: number; // 0 = unlimited
  est_minutes_per_session: number;
  phone_requirement: FieldRequirement;
  email_requirement: FieldRequirement;
  queue_mode: QueueMode;
  reset_mode: ResetMode;
  event_start_date: string | null;
  event_end_date: string | null;
  show_kiosk_staff_button: boolean;
  updated_at?: string;
}

/**
 * Public-safe ticket view returned to a specific guest on `/ticket`.
 */
export interface PublicTicketView {
  id: string;
  queue_id?: string | null;
  queue_number: number;
  queue_date: string;
  first_name: string;
  status: QueueStatus;
  recall_count: number;
  last_recalled_at: string | null;
  created_at: string;
}

/**
 * Summary snapshot of today's queue for the iPad split display (`/`)
 * and the guest live queue view (`/ticket`).
 */
export interface QueueSummary {
  queueDate: string;
  currentlyServing: number | null;
  currentlyServingName: string | null;
  currentlyServingEntryId: string | null;
  currentlyServingPartySize?: number | null;
  currentlyServingGroupRelation?: string | null;
  currentlyServingRecallCount: number;
  currentlyServingLastRecalledAt: string | null;
  latestIssuedNumber: number;
  totalJoinedToday: number;
  waitingCount: number;
  doneCount: number;
  skippedCount: number;
  nextWaitingNumber: number | null;
  isAtCapacity: boolean;
  storageMode: "supabase" | "local-memory";
  pinRequired: boolean;
}

export interface QueueAnalytics {
  totalIssued: number;
  currentlyWaiting: number;
  currentlyServing: number | null;
  completedCount: number;
  skippedCount: number;
  noShowRatePercent: number;
  averageWaitMinutes: number | null;
  peakHour: { hourLabel: string; count: number } | null;
  hourlyBreakdown: Array<{ hour: string; label: string; count: number }>;
}

export interface QueueListItem {
  id: string;
  slug: string;
  name: string;
  campaign_id: string | null;
  is_default: boolean;
  is_open: boolean;
  is_paused: boolean;
  links: {
    kioskUrl: string;
    joinUrl: string;
  };
}

export interface TicketStateResponse {
  summary: QueueSummary;
  settings: QueueSettings;
  ticket: PublicTicketView | null;
  peopleAhead: number;
  estimatedWaitMinutes: number;
  isYourTurn: boolean;
}
