import { randomUUID } from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import {
  formatRegistrationTime,
  getConfiguredTimezone,
  getTodayQueueDate,
} from "@/lib/date";
import { getSupabaseServerClient } from "@/lib/supabase";
import { DEFAULT_QUEUE_SETTINGS, THEME_PRESETS } from "@/lib/theme-presets";
import type {
  CornerStyleId,
  FieldRequirement,
  FontPresetId,
  PublicTicketView,
  QueueAnalytics,
  QueueEntry,
  QueueMode,
  QueueSettings,
  QueueSummary,
  ResetMode,
  ThemePresetId,
  TicketStateResponse,
} from "@/types/queue";

// ============================================================================
// Staff PIN Helpers
// ============================================================================

export function getConfiguredStaffPin(): string {
  return (
    process.env.STAFF_PIN?.trim() ||
    process.env.NEXT_PUBLIC_STAFF_PIN?.trim() ||
    ""
  );
}

export function isStaffPinRequired(): boolean {
  return getConfiguredStaffPin().length > 0;
}

export function verifyStaffPin(providedPin: string | null | undefined): boolean {
  const expected = getConfiguredStaffPin();
  if (!expected) return true;
  return (providedPin ?? "").trim() === expected;
}

// ============================================================================
// Custom Error Types for Clear HTTP Status Mapping
// ============================================================================

export class QueueRuleError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "QueueRuleError";
    this.status = status;
  }
}

// ============================================================================
// Local Development Fallback Store (used ONLY when Supabase env vars are unset)
// Persisted in OS temp dir so state survives Next.js dev route reloads.
// ============================================================================

const LOCAL_DEV_STORE_FILE = path.join(
  os.tmpdir(),
  "till-death-photobooth-queue-dev.json"
);

const LOCAL_DEV_SETTINGS_FILE = path.join(
  os.tmpdir(),
  "till-death-photobooth-settings-dev.json"
);

function readLocalEntries(): QueueEntry[] {
  try {
    if (!fs.existsSync(LOCAL_DEV_STORE_FILE)) return [];
    const raw = fs.readFileSync(LOCAL_DEV_STORE_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QueueEntry[]) : [];
  } catch {
    return [];
  }
}

function writeLocalEntries(entries: QueueEntry[]): void {
  try {
    fs.writeFileSync(
      LOCAL_DEV_STORE_FILE,
      JSON.stringify(entries, null, 2),
      "utf8"
    );
  } catch {
    // Ignore write failures in read-only environments
  }
}

function readLocalQueues(): QueueSettings[] {
  try {
    if (!fs.existsSync(LOCAL_DEV_SETTINGS_FILE)) {
      return [{ ...DEFAULT_QUEUE_SETTINGS }];
    }
    const raw = fs.readFileSync(LOCAL_DEV_SETTINGS_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const list = parsed.map((item) => normalizeSettings(item as Partial<QueueSettings>));
      return list.length > 0 ? list : [{ ...DEFAULT_QUEUE_SETTINGS }];
    }
    return [normalizeSettings(parsed as Partial<QueueSettings>)];
  } catch {
    return [{ ...DEFAULT_QUEUE_SETTINGS }];
  }
}

function writeLocalQueues(queues: QueueSettings[]): void {
  try {
    fs.writeFileSync(
      LOCAL_DEV_SETTINGS_FILE,
      JSON.stringify(queues, null, 2),
      "utf8"
    );
  } catch {
    // Ignore write failures in read-only environments
  }
}

// ============================================================================
// Settings Normalization & Persistence
// ============================================================================

function sanitizeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed)
    ? trimmed
    : fallback;
}

function sanitizeRequirement(
  value: unknown,
  fallback: FieldRequirement
): FieldRequirement {
  if (value === "required" || value === "optional" || value === "hidden") {
    return value;
  }
  return fallback;
}

function sanitizeQueueMode(value: unknown, fallback: QueueMode): QueueMode {
  if (value === "individual" || value === "group" || value === "both") {
    return value;
  }
  return fallback;
}

function sanitizeResetMode(value: unknown, fallback: ResetMode): ResetMode {
  if (value === "daily" || value === "continuous") {
    return value;
  }
  return fallback;
}

function sanitizeNullableDate(
  value: unknown,
  fallback: string | null
): string | null {
  if (value === null) return null;
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : fallback;
}

function getEffectiveSortOrder(entry: Pick<QueueEntry, "sort_order" | "queue_number">): number {
  return typeof entry.sort_order === "number" && Number.isFinite(entry.sort_order)
    ? entry.sort_order
    : entry.queue_number;
}

function sortWaitingEntries(a: QueueEntry, b: QueueEntry): number {
  const diff = getEffectiveSortOrder(a) - getEffectiveSortOrder(b);
  if (diff !== 0) return diff;
  return (a.created_at ?? "").localeCompare(b.created_at ?? "");
}

function sanitizeThemePreset(
  value: unknown,
  fallback: ThemePresetId
): ThemePresetId {
  if (
    value === "romantic-gothic" ||
    value === "corporate-clean" ||
    value === "midnight-horror" ||
    value === "golden-gala" ||
    value === "custom"
  ) {
    return value;
  }
  return fallback;
}

function sanitizeFontPreset(
  value: unknown,
  fallback: FontPresetId
): FontPresetId {
  if (
    value === "romantic" ||
    value === "modern" ||
    value === "editorial" ||
    value === "gothic"
  ) {
    return value;
  }
  return fallback;
}

function sanitizeCornerStyle(
  value: unknown,
  fallback: CornerStyleId
): CornerStyleId {
  if (value === "roses" || value === "none" || value === "custom") {
    return value;
  }
  return fallback;
}

function sanitizeNullableUrl(value: unknown, fallback: string | null): string | null {
  if (value === null) return null;
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://") || trimmed.startsWith("/")) {
    return trimmed;
  }
  return fallback;
}

function normalizeSettings(
  raw: Partial<QueueSettings> | null | undefined
): QueueSettings {
  const base = { ...DEFAULT_QUEUE_SETTINGS };
  if (!raw) {
    return applyEnvOverrides(base);
  }

  const normalized: QueueSettings = {
    id:
      typeof raw.id === "string" && raw.id.trim()
        ? raw.id.trim()
        : base.id,
    slug:
      typeof raw.slug === "string" && raw.slug.trim()
        ? raw.slug.trim().toLowerCase().slice(0, 64)
        : base.slug,
    name:
      typeof raw.name === "string" && raw.name.trim()
        ? raw.name.trim().slice(0, 100)
        : base.name,
    campaign_id:
      typeof raw.campaign_id === "string" && raw.campaign_id.trim()
        ? raw.campaign_id.trim().slice(0, 100)
        : null,
    is_default:
      typeof raw.is_default === "boolean" ? raw.is_default : base.is_default,
    event_title:
      typeof raw.event_title === "string" && raw.event_title.trim()
        ? raw.event_title.trim().slice(0, 100)
        : base.event_title,
    event_subtitle:
      typeof raw.event_subtitle === "string"
        ? raw.event_subtitle.trim().slice(0, 160)
        : base.event_subtitle,
    join_subtitle:
      typeof raw.join_subtitle === "string"
        ? raw.join_subtitle.trim().slice(0, 160)
        : base.join_subtitle,
    join_eyebrow_text:
      typeof raw.join_eyebrow_text === "string"
        ? raw.join_eyebrow_text.trim().slice(0, 80)
        : base.join_eyebrow_text,
    join_eyebrow_icon:
      typeof raw.join_eyebrow_icon === "string"
        ? raw.join_eyebrow_icon.trim().slice(0, 16)
        : base.join_eyebrow_icon,
    join_button_text:
      typeof raw.join_button_text === "string" && raw.join_button_text.trim()
        ? raw.join_button_text.trim().slice(0, 60)
        : base.join_button_text,
    join_button_icon:
      typeof raw.join_button_icon === "string" && raw.join_button_icon.trim()
        ? raw.join_button_icon.trim().slice(0, 24)
        : base.join_button_icon,
    qr_cta_text:
      typeof raw.qr_cta_text === "string" && raw.qr_cta_text.trim()
        ? raw.qr_cta_text.trim().slice(0, 100)
        : base.qr_cta_text,
    theme_preset: sanitizeThemePreset(raw.theme_preset, base.theme_preset),
    bg_color_start: sanitizeHexColor(raw.bg_color_start, base.bg_color_start),
    bg_color_end: sanitizeHexColor(raw.bg_color_end, base.bg_color_end),
    card_bg_color: sanitizeHexColor(raw.card_bg_color, base.card_bg_color),
    accent_color: sanitizeHexColor(raw.accent_color, base.accent_color),
    accent_secondary_color: sanitizeHexColor(
      raw.accent_secondary_color,
      base.accent_secondary_color
    ),
    text_primary_color: sanitizeHexColor(
      raw.text_primary_color,
      base.text_primary_color
    ),
    qr_fg_color: sanitizeHexColor(raw.qr_fg_color, base.qr_fg_color),
    qr_bg_color: sanitizeHexColor(raw.qr_bg_color, base.qr_bg_color),
    font_preset: sanitizeFontPreset(raw.font_preset, base.font_preset),
    corner_style: sanitizeCornerStyle(raw.corner_style, base.corner_style),
    show_floating_hearts:
      typeof raw.show_floating_hearts === "boolean"
        ? raw.show_floating_hearts
        : base.show_floating_hearts,
    floating_animation_url: sanitizeNullableUrl(
      raw.floating_animation_url,
      base.floating_animation_url
    ),
    logo_url: sanitizeNullableUrl(raw.logo_url, base.logo_url),
    corner_graphic_url: sanitizeNullableUrl(
      raw.corner_graphic_url,
      base.corner_graphic_url
    ),
    background_image_url: sanitizeNullableUrl(
      raw.background_image_url,
      base.background_image_url
    ),
    is_open: typeof raw.is_open === "boolean" ? raw.is_open : base.is_open,
    is_paused:
      typeof raw.is_paused === "boolean" ? raw.is_paused : base.is_paused,
    pause_message:
      typeof raw.pause_message === "string" && raw.pause_message.trim()
        ? raw.pause_message.trim().slice(0, 200)
        : base.pause_message,
    closed_message:
      typeof raw.closed_message === "string" && raw.closed_message.trim()
        ? raw.closed_message.trim().slice(0, 200)
        : base.closed_message,
    max_waiting_capacity:
      typeof raw.max_waiting_capacity === "number" &&
      Number.isFinite(raw.max_waiting_capacity)
        ? Math.max(0, Math.min(5000, Math.round(raw.max_waiting_capacity)))
        : base.max_waiting_capacity,
    est_minutes_per_session:
      typeof raw.est_minutes_per_session === "number" &&
      Number.isFinite(raw.est_minutes_per_session)
        ? Math.max(1, Math.min(120, Math.round(raw.est_minutes_per_session)))
        : base.est_minutes_per_session,
    phone_requirement: sanitizeRequirement(
      raw.phone_requirement,
      base.phone_requirement
    ),
    email_requirement: sanitizeRequirement(
      raw.email_requirement,
      base.email_requirement
    ),
    queue_mode: sanitizeQueueMode(raw.queue_mode, base.queue_mode),
    reset_mode: sanitizeResetMode(raw.reset_mode, base.reset_mode),
    event_start_date: sanitizeNullableDate(
      raw.event_start_date,
      base.event_start_date
    ),
    event_end_date: sanitizeNullableDate(
      raw.event_end_date,
      base.event_end_date
    ),
    show_kiosk_staff_button:
      typeof raw.show_kiosk_staff_button === "boolean"
        ? raw.show_kiosk_staff_button
        : base.show_kiosk_staff_button,
    updated_at: raw.updated_at,
  };

  return applyEnvOverrides(normalized);
}

function applyEnvOverrides(settings: QueueSettings): QueueSettings {
  if (process.env.NEXT_PUBLIC_HIDE_STAFF_BUTTON?.trim() === "true") {
    return { ...settings, show_kiosk_staff_button: false };
  }
  return settings;
}

export interface QueueIdentifier {
  queueId?: string | null;
  slug?: string | null;
}

export function resolvePublicBaseUrl(fallbackOrigin: string): string {
  const configuredAppUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  return (
    configuredAppUrl &&
    !configuredAppUrl.includes("your-photobooth-domain.vercel.app")
      ? configuredAppUrl
      : fallbackOrigin
  ).replace(/\/+$/, "");
}

export function buildQueueLinks(
  baseUrl: string,
  queue: Pick<QueueSettings, "slug" | "is_default">
): { kioskUrl: string; joinUrl: string } {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  if (queue.is_default) {
    return {
      kioskUrl: cleanBase,
      joinUrl: `${cleanBase}/join`,
    };
  }
  return {
    kioskUrl: `${cleanBase}/kiosk/${encodeURIComponent(queue.slug)}`,
    joinUrl: `${cleanBase}/join/${encodeURIComponent(queue.slug)}`,
  };
}

function sanitizeSlug(rawSlug: string): string {
  return rawSlug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

export async function getQueueSettings(
  identifier?: QueueIdentifier
): Promise<QueueSettings> {
  const queueId = identifier?.queueId?.trim() || null;
  const slug = identifier?.slug?.trim().toLowerCase() || null;
  const supabase = getSupabaseServerClient();

  if (!supabase) {
    const localQueues = readLocalQueues();
    if (queueId) {
      const found = localQueues.find((q) => q.id === queueId);
      if (!found) throw new QueueRuleError("Queue not found.", 404);
      return found;
    }
    if (slug) {
      const found = localQueues.find((q) => q.slug === slug);
      if (!found) throw new QueueRuleError("Queue not found.", 404);
      return found;
    }
    return (
      localQueues.find((q) => q.is_default) ??
      localQueues[0] ??
      applyEnvOverrides({ ...DEFAULT_QUEUE_SETTINGS })
    );
  }

  try {
    if (queueId) {
      const { data, error } = await supabase
        .from("queue_settings")
        .select("*")
        .eq("id", queueId)
        .maybeSingle();

      if (error) {
        if (error.code === "22P02") {
          throw new QueueRuleError("Invalid queueId format.", 400);
        }
        return applyEnvOverrides({ ...DEFAULT_QUEUE_SETTINGS });
      }
      if (!data) {
        throw new QueueRuleError("Queue not found.", 404);
      }
      return normalizeSettings(data as Partial<QueueSettings>);
    }

    if (slug) {
      const { data, error } = await supabase
        .from("queue_settings")
        .select("*")
        .eq("slug", slug)
        .maybeSingle();

      if (error) {
        if (error.code === "42703" || error.code === "PGRST204") {
          // Pre-v4 fallback if slug column doesn't exist yet
          if (slug === "default") {
            return getQueueSettings();
          }
          throw new QueueRuleError(
            "Multi-queue requires migration_v4_multi_queue.sql to be run in Supabase.",
            503
          );
        }
        return applyEnvOverrides({ ...DEFAULT_QUEUE_SETTINGS });
      }
      if (!data) {
        throw new QueueRuleError("Queue not found.", 404);
      }
      return normalizeSettings(data as Partial<QueueSettings>);
    }

    // Default queue lookup (`is_default = true`, fallback to first row or legacy 'default')
    const { data: defaultRow, error: defaultErr } = await supabase
      .from("queue_settings")
      .select("*")
      .eq("is_default", true)
      .limit(1)
      .maybeSingle();

    if (!defaultErr && defaultRow) {
      return normalizeSettings(defaultRow as Partial<QueueSettings>);
    }

    // Fallback: pre-v4 (`id = 'default'`) or first available row
    const { data: fallbackRow, error: fallbackErr } = await supabase
      .from("queue_settings")
      .select("*")
      .limit(1)
      .maybeSingle();

    if (fallbackErr || !fallbackRow) {
      return applyEnvOverrides({ ...DEFAULT_QUEUE_SETTINGS });
    }

    return normalizeSettings(fallbackRow as Partial<QueueSettings>);
  } catch (err) {
    if (err instanceof QueueRuleError) {
      throw err;
    }
    return applyEnvOverrides({ ...DEFAULT_QUEUE_SETTINGS });
  }
}

export async function listQueues(): Promise<QueueSettings[]> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return readLocalQueues();
  }

  const { data, error } = await supabase
    .from("queue_settings")
    .select("*")
    .order("is_default", { ascending: false })
    .order("name", { ascending: true });

  if (error) {
    // Fallback if pre-v4 (no is_default / name columns yet)
    if (error.code === "42703" || error.code === "PGRST204") {
      const def = await getQueueSettings();
      return [def];
    }
    throw new Error(`Failed to list queues: ${error.message}`);
  }

  if (!data || data.length === 0) {
    return [applyEnvOverrides({ ...DEFAULT_QUEUE_SETTINGS })];
  }

  return data.map((row) => normalizeSettings(row as Partial<QueueSettings>));
}

export interface CreateQueueInput {
  name: string;
  slug: string;
  campaign_id?: string | null;
}

export async function createQueue(
  input: CreateQueueInput
): Promise<QueueSettings> {
  const cleanName = input.name?.trim();
  const cleanSlug = sanitizeSlug(input.slug ?? "");
  const cleanCampaignId = input.campaign_id?.trim() || null;

  if (!cleanName || cleanName.length < 1) {
    throw new QueueRuleError("Queue name is required.", 400);
  }
  if (!cleanSlug || cleanSlug.length < 2) {
    throw new QueueRuleError(
      "Queue slug must be at least 2 characters (letters, numbers, hyphens).",
      400
    );
  }

  // Clone theme/rules from current default queue
  const defaultQueue = await getQueueSettings();
  const newQueue: QueueSettings = normalizeSettings({
    ...defaultQueue,
    id: randomUUID(),
    slug: cleanSlug,
    name: cleanName.slice(0, 100),
    campaign_id: cleanCampaignId,
    is_default: false,
    event_title: cleanName.slice(0, 100),
    updated_at: new Date().toISOString(),
  });

  const supabase = getSupabaseServerClient();
  if (!supabase) {
    const queues = readLocalQueues();
    if (queues.some((q) => q.slug === cleanSlug)) {
      throw new QueueRuleError(
        `A queue with slug "${cleanSlug}" already exists.`,
        409
      );
    }
    if (
      cleanCampaignId &&
      queues.some((q) => q.campaign_id === cleanCampaignId)
    ) {
      throw new QueueRuleError(
        `Campaign "${cleanCampaignId}" is already linked to another queue.`,
        409
      );
    }
    queues.push(newQueue);
    writeLocalQueues(queues);
    return newQueue;
  }

  const { data, error } = await supabase
    .from("queue_settings")
    .insert(newQueue)
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      const msg = error.message || "";
      if (msg.includes("campaign_id")) {
        throw new QueueRuleError(
          `Campaign "${cleanCampaignId}" is already linked to another queue.`,
          409
        );
      }
      throw new QueueRuleError(
        `A queue with slug "${cleanSlug}" already exists.`,
        409
      );
    }
    if (error.code === "42703" || error.code === "PGRST204") {
      throw new QueueRuleError(
        "Multi-queue requires migration_v4_multi_queue.sql to be run in Supabase SQL Editor first.",
        503
      );
    }
    throw new Error(`Failed to create queue: ${error.message}`);
  }

  return normalizeSettings(data as Partial<QueueSettings>);
}

export async function updateQueueSettings(
  patch: Partial<QueueSettings> & { applyPreset?: ThemePresetId },
  identifier?: QueueIdentifier
): Promise<QueueSettings> {
  const current = await getQueueSettings(identifier);
  let presetPatch: Partial<QueueSettings> = {};

  if (patch.applyPreset && patch.applyPreset !== "custom") {
    presetPatch = THEME_PRESETS[patch.applyPreset] ?? {};
  } else if (
    patch.theme_preset &&
    patch.theme_preset !== "custom" &&
    patch.theme_preset !== current.theme_preset &&
    !patch.bg_color_start &&
    !patch.accent_color
  ) {
    presetPatch = THEME_PRESETS[patch.theme_preset] ?? {};
  }

  const merged = normalizeSettings({
    ...current,
    ...presetPatch,
    ...patch,
    id: current.id,
    is_default: current.is_default,
    slug:
      typeof patch.slug === "string" && patch.slug.trim()
        ? sanitizeSlug(patch.slug)
        : current.slug,
    updated_at: new Date().toISOString(),
  });

  const supabase = getSupabaseServerClient();
  if (!supabase) {
    const queues = readLocalQueues();
    const idx = queues.findIndex((q) => q.id === current.id);
    if (idx >= 0) {
      queues[idx] = merged;
    } else {
      queues.push(merged);
    }
    writeLocalQueues(queues);
    return merged;
  }

  const { data, error } = await supabase
    .from("queue_settings")
    .upsert(merged, { onConflict: "id" })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      throw new QueueRuleError(
        "Slug or campaign_id conflicts with an existing queue.",
        409
      );
    }
    if (error.code === "42P01" || error.code === "PGRST205") {
      throw new Error(
        "The queue_settings table does not exist yet. Run supabase/migration_v2_internal_dashboard.sql in your Supabase SQL Editor first."
      );
    }
    throw new Error(`Failed to update queue settings: ${error.message}`);
  }

  return normalizeSettings(data as Partial<QueueSettings>);
}

// ============================================================================
// Pure Summary, Progress & Analytics Calculations
// ============================================================================

function toFirstName(fullName: string): string {
  const trimmed = fullName.trim();
  if (!trimmed) return "Guest";
  return trimmed.split(/\s+/)[0];
}

export function computeQueueSummary(
  entries: QueueEntry[],
  queueDate: string,
  storageMode: "supabase" | "local-memory",
  settings: QueueSettings = DEFAULT_QUEUE_SETTINGS,
  options?: { ignoreDateFilter?: boolean }
): QueueSummary {
  const todaysEntries = entries
    .filter(
      (e) =>
        (options?.ignoreDateFilter || e.queue_date === queueDate) &&
        e.status !== "cancelled"
    )
    .sort((a, b) => a.queue_number - b.queue_number);

  const servingEntries = todaysEntries.filter((e) => e.status === "serving");
  const activeServing =
    servingEntries.length > 0
      ? servingEntries[servingEntries.length - 1]
      : null;

  const waitingEntries = todaysEntries
    .filter((e) => e.status === "waiting")
    .sort(sortWaitingEntries);
  const doneEntries = todaysEntries.filter((e) => e.status === "done");
  const skippedEntries = todaysEntries.filter((e) => e.status === "skipped");

  const latestIssuedNumber =
    todaysEntries.length > 0
      ? todaysEntries[todaysEntries.length - 1].queue_number
      : 0;

  return {
    queueDate,
    currentlyServing: activeServing ? activeServing.queue_number : null,
    currentlyServingName: activeServing
      ? toFirstName(activeServing.full_name)
      : null,
    currentlyServingEntryId: activeServing ? activeServing.id : null,
    currentlyServingPartySize: activeServing?.party_size ?? null,
    currentlyServingGroupRelation: activeServing?.group_relation ?? null,
    currentlyServingRecallCount: activeServing?.recall_count ?? 0,
    currentlyServingLastRecalledAt: activeServing?.last_recalled_at ?? null,
    latestIssuedNumber,
    totalJoinedToday: todaysEntries.length,
    waitingCount: waitingEntries.length,
    doneCount: doneEntries.length,
    skippedCount: skippedEntries.length,
    nextWaitingNumber:
      waitingEntries.length > 0 ? waitingEntries[0].queue_number : null,
    isAtCapacity: false,
    storageMode,
    pinRequired: isStaffPinRequired(),
  };
}

export function computeQueueAnalytics(entries: QueueEntry[]): QueueAnalytics {
  const activeEntries = entries.filter((e) => e.status !== "cancelled");
  const waitingEntries = activeEntries.filter((e) => e.status === "waiting");
  const servingEntries = activeEntries.filter((e) => e.status === "serving");
  const doneEntries = activeEntries.filter((e) => e.status === "done");
  const skippedEntries = activeEntries.filter((e) => e.status === "skipped");

  const activeServing =
    servingEntries.length > 0
      ? servingEntries[servingEntries.length - 1]
      : null;

  const resolvedCount = doneEntries.length + skippedEntries.length;
  const noShowRatePercent =
    resolvedCount > 0
      ? Math.round((skippedEntries.length / resolvedCount) * 1000) / 10
      : 0;

  // Average wait minutes from registration (`created_at`) to being called (`called_at`)
  const waitSamples: number[] = [];
  for (const entry of activeEntries) {
    if (!entry.called_at || !entry.created_at) continue;
    const startMs = Date.parse(entry.created_at);
    const calledMs = Date.parse(entry.called_at);
    if (!Number.isNaN(startMs) && !Number.isNaN(calledMs) && calledMs >= startMs) {
      waitSamples.push((calledMs - startMs) / 60000);
    }
  }

  const averageWaitMinutes =
    waitSamples.length > 0
      ? Math.round(
          (waitSamples.reduce((sum, v) => sum + v, 0) / waitSamples.length) * 10
        ) / 10
      : null;

  // Hourly breakdown in configured venue timezone
  const tz = getConfiguredTimezone();
  const hourBuckets = new Map<string, number>();

  for (const entry of activeEntries) {
    const dt = new Date(entry.created_at);
    if (Number.isNaN(dt.getTime())) continue;
    let hour24 = "00";
    try {
      hour24 = new Intl.DateTimeFormat("en-GB", {
        timeZone: tz,
        hour: "2-digit",
        hour12: false,
      })
        .format(dt)
        .padStart(2, "0");
    } catch {
      hour24 = String(dt.getHours()).padStart(2, "0");
    }
    if (hour24 === "24") hour24 = "00";
    hourBuckets.set(hour24, (hourBuckets.get(hour24) ?? 0) + 1);
  }

  const formatHourLabel = (hourStr: string) => {
    const h = Number.parseInt(hourStr, 10);
    if (Number.isNaN(h)) return hourStr;
    if (h === 0) return "12 AM";
    if (h < 12) return `${h} AM`;
    if (h === 12) return "12 PM";
    return `${h - 12} PM`;
  };

  const hourlyBreakdown = Array.from(hourBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([hour, count]) => ({
      hour,
      label: formatHourLabel(hour),
      count,
    }));

  let peakHour: { hourLabel: string; count: number } | null = null;
  for (const item of hourlyBreakdown) {
    if (!peakHour || item.count > peakHour.count) {
      peakHour = { hourLabel: item.label, count: item.count };
    }
  }

  return {
    totalIssued: activeEntries.length,
    currentlyWaiting: waitingEntries.length,
    currentlyServing: activeServing ? activeServing.queue_number : null,
    completedCount: doneEntries.length,
    skippedCount: skippedEntries.length,
    noShowRatePercent,
    averageWaitMinutes,
    peakHour,
    hourlyBreakdown,
  };
}

/**
 * Calculates how many parties are ahead of a guest (`yourNumber - currentlyServing`,
 * clamped cleanly to >= 0), handling pre-opening and completed states gracefully.
 */
export function computeTicketProgress(
  ticket: PublicTicketView | null,
  summary: QueueSummary,
  highestDoneOrSkippedNumber = 0
): { peopleAhead: number; isYourTurn: boolean } {
  if (!ticket) {
    return { peopleAhead: 0, isYourTurn: false };
  }

  const isYourTurn =
    ticket.status === "serving" ||
    (ticket.status === "waiting" &&
      summary.currentlyServing !== null &&
      summary.currentlyServing === ticket.queue_number);

  if (
    isYourTurn ||
    ticket.status === "done" ||
    ticket.status === "skipped" ||
    ticket.status === "cancelled"
  ) {
    return { peopleAhead: 0, isYourTurn };
  }

  if (summary.currentlyServing !== null) {
    return {
      peopleAhead: Math.max(0, ticket.queue_number - summary.currentlyServing),
      isYourTurn: false,
    };
  }

  const baseline =
    highestDoneOrSkippedNumber > 0 ? highestDoneOrSkippedNumber + 1 : 1;
  return {
    peopleAhead: Math.max(0, ticket.queue_number - baseline),
    isYourTurn: false,
  };
}

// ============================================================================
// Data Operations (Supabase Primary + Local Dev Fallback)
// ============================================================================

function sortEntriesForDisplay(entries: QueueEntry[]): QueueEntry[] {
  return [...entries].sort((a, b) => {
    if (a.status === "waiting" && b.status === "waiting") {
      return sortWaitingEntries(a, b);
    }
    return a.queue_number - b.queue_number;
  });
}

export async function getTodaysEntries(
  queueDate = getTodayQueueDate(),
  queueId?: string | null
): Promise<{
  entries: QueueEntry[];
  storageMode: "supabase" | "local-memory";
}> {
  const supabase = getSupabaseServerClient();

  if (!supabase) {
    const all = readLocalEntries();
    return {
      entries: sortEntriesForDisplay(
        all.filter(
          (e) =>
            e.queue_date === queueDate &&
            (!queueId || !e.queue_id || e.queue_id === queueId)
        )
      ),
      storageMode: "local-memory",
    };
  }

  let query = supabase
    .from("queue_entries")
    .select("*")
    .eq("queue_date", queueDate);

  if (queueId) {
    query = query.eq("queue_id", queueId);
  }

  const { data, error } = await query.order("queue_number", {
    ascending: true,
  });

  if (error) {
    // Pre-v4 fallback if queue_id column doesn't exist yet
    if (queueId && (error.code === "42703" || error.code === "PGRST204")) {
      const { data: legacyData, error: legacyErr } = await supabase
        .from("queue_entries")
        .select("*")
        .eq("queue_date", queueDate)
        .order("queue_number", { ascending: true });

      if (legacyErr) {
        throw new Error(`Failed to fetch today's queue: ${legacyErr.message}`);
      }
      return {
        entries: sortEntriesForDisplay((legacyData ?? []) as QueueEntry[]),
        storageMode: "supabase",
      };
    }
    throw new Error(`Failed to fetch today's queue: ${error.message}`);
  }

  return {
    entries: sortEntriesForDisplay((data ?? []) as QueueEntry[]),
    storageMode: "supabase",
  };
}

export async function getQueueState(
  ticketId?: string | null,
  identifier?: QueueIdentifier
): Promise<TicketStateResponse> {
  const queueDate = getTodayQueueDate();
  const supabase = getSupabaseServerClient();

  let resolvedIdentifier = identifier;
  let preloadedTicket: QueueEntry | null = null;

  // If ticketId is passed without an explicit queue identifier, infer the queue from the ticket
  if (ticketId && !identifier?.queueId && !identifier?.slug) {
    if (!supabase) {
      preloadedTicket =
        readLocalEntries().find((e) => e.id === ticketId) ?? null;
    } else {
      const { data } = await supabase
        .from("queue_entries")
        .select("*")
        .eq("id", ticketId)
        .maybeSingle();
      preloadedTicket = (data as QueueEntry | null) ?? null;
    }
    if (preloadedTicket?.queue_id) {
      resolvedIdentifier = { queueId: preloadedTicket.queue_id };
    }
  }

  const settings = await getQueueSettings(resolvedIdentifier);
  const { entries, storageMode } = await getTodaysEntries(
    queueDate,
    settings.id
  );

  const summary = computeQueueSummary(entries, queueDate, storageMode, settings);

  const highestResolvedNumber = entries
    .filter((e) => e.status === "done" || e.status === "skipped")
    .reduce((max, e) => Math.max(max, e.queue_number), 0);

  let foundEntry: QueueEntry | null = preloadedTicket;

  if (ticketId && !foundEntry) {
    foundEntry = entries.find((e) => e.id === ticketId) ?? null;

    if (!foundEntry) {
      if (!supabase) {
        foundEntry =
          readLocalEntries().find((e) => e.id === ticketId) ?? null;
      } else {
        const { data } = await supabase
          .from("queue_entries")
          .select("*")
          .eq("id", ticketId)
          .maybeSingle();
        foundEntry = (data as QueueEntry | null) ?? null;
      }
    }
  }

  // Never leak or redirect to a ticket belonging to a different queue when a queue was explicitly requested
  if (
    foundEntry &&
    (identifier?.queueId || identifier?.slug) &&
    foundEntry.queue_id &&
    foundEntry.queue_id !== settings.id
  ) {
    foundEntry = null;
  }

  const ticket: PublicTicketView | null = foundEntry
    ? {
        id: foundEntry.id,
        queue_id: foundEntry.queue_id ?? settings.id,
        queue_number: foundEntry.queue_number,
        queue_date: foundEntry.queue_date,
        first_name: toFirstName(foundEntry.full_name),
        status: foundEntry.status,
        recall_count: foundEntry.recall_count ?? 0,
        last_recalled_at: foundEntry.last_recalled_at ?? null,
        created_at: foundEntry.created_at,
      }
    : null;

  const { peopleAhead, isYourTurn } = computeTicketProgress(
    ticket,
    summary,
    highestResolvedNumber
  );

  const estimatedWaitMinutes =
    isYourTurn ||
    !ticket ||
    ticket.status === "done" ||
    ticket.status === "skipped" ||
    ticket.status === "cancelled"
      ? 0
      : peopleAhead * settings.est_minutes_per_session;

  return {
    summary,
    settings,
    ticket,
    peopleAhead,
    estimatedWaitMinutes,
    isYourTurn,
  };
}

export async function getEntriesByDateRange(
  startDate: string,
  endDate: string,
  queueId?: string | null
): Promise<{
  entries: QueueEntry[];
  storageMode: "supabase" | "local-memory";
}> {
  const supabase = getSupabaseServerClient();

  if (!supabase) {
    const all = readLocalEntries();
    return {
      entries: sortEntriesForDisplay(
        all.filter(
          (e) =>
            e.queue_date >= startDate &&
            e.queue_date <= endDate &&
            (!queueId || !e.queue_id || e.queue_id === queueId)
        )
      ),
      storageMode: "local-memory",
    };
  }

  let query = supabase
    .from("queue_entries")
    .select("*")
    .gte("queue_date", startDate)
    .lte("queue_date", endDate);

  if (queueId) {
    query = query.eq("queue_id", queueId);
  }

  const { data, error } = await query
    .order("queue_date", { ascending: true })
    .order("queue_number", { ascending: true });

  if (error) {
    throw new Error(`Failed to fetch queue range: ${error.message}`);
  }

  return {
    entries: sortEntriesForDisplay((data ?? []) as QueueEntry[]),
    storageMode: "supabase",
  };
}

export async function getAdminDashboardData(
  queueDate = getTodayQueueDate(),
  identifier?: QueueIdentifier,
  dateRange?: { startDate?: string | null; endDate?: string | null }
) {
  const settings = await getQueueSettings(identifier);
  const startDate = dateRange?.startDate?.trim() || null;
  const endDate = dateRange?.endDate?.trim() || null;
  const isRangeMode = Boolean(startDate && endDate);

  const { entries, storageMode } = isRangeMode
    ? await getEntriesByDateRange(startDate!, endDate!, settings.id)
    : await getTodaysEntries(queueDate, settings.id);

  const summary = computeQueueSummary(
    entries,
    queueDate,
    storageMode,
    settings,
    { ignoreDateFilter: isRangeMode }
  );
  const analytics = computeQueueAnalytics(entries);

  return {
    queueDate: isRangeMode ? startDate! : queueDate,
    ...(isRangeMode ? { startDate, endDate } : {}),
    summary,
    analytics,
    settings,
    entries,
  };
}

export interface JoinQueueInput {
  fullName: string;
  phoneNumber?: string;
  email?: string;
  partySize?: number;
  groupRelation?: string | null;
  queueId?: string | null;
  slug?: string | null;
}

/**
 * Safely assigns today's next `queue_number` (handling daily resets by `queue_date`),
 * enforces `is_open` from `queue_settings`, and inserts with `status = 'waiting'` and `sort_order = queue_number`.
 */
export async function joinQueue(input: JoinQueueInput): Promise<QueueEntry> {
  const cleanName = input.fullName.trim();
  const cleanPhone = (input.phoneNumber ?? "").trim();
  const cleanEmail = (input.email ?? "").trim();
  const cleanPartySize =
    typeof input.partySize === "number" && Number.isFinite(input.partySize)
      ? Math.max(1, Math.min(20, Math.round(input.partySize)))
      : 1;
  const cleanGroupRelation =
    cleanPartySize > 1 && typeof input.groupRelation === "string"
      ? input.groupRelation.trim().slice(0, 60) || null
      : null;

  const queueDate = getTodayQueueDate();
  const supabase = getSupabaseServerClient();

  const settings = await getQueueSettings({
    queueId: input.queueId,
    slug: input.slug,
  });

  if (!settings.is_open) {
    throw new QueueRuleError(settings.closed_message, 403);
  }

  // Ensure phone meets legacy v1 constraint (`>= 5 chars`) if DB hasn't been migrated yet
  const persistedPhone = cleanPhone || "Not provided";

  if (!supabase) {
    const all = readLocalEntries();
    const maxNumber = all
      .filter((e) => {
        if (e.queue_id && e.queue_id !== settings.id) return false;
        if (settings.reset_mode === "continuous") {
          if (
            settings.event_start_date &&
            e.queue_date < settings.event_start_date
          ) {
            return false;
          }
          if (
            settings.event_end_date &&
            e.queue_date > settings.event_end_date
          ) {
            return false;
          }
          return true;
        }
        return e.queue_date === queueDate;
      })
      .reduce((max, e) => Math.max(max, e.queue_number), 0);

    const nextNumber = maxNumber + 1;
    const nowIso = new Date().toISOString();
    const entry: QueueEntry = {
      id: randomUUID(),
      queue_id: settings.id,
      queue_number: nextNumber,
      sort_order: nextNumber,
      queue_date: queueDate,
      registered_time: formatRegistrationTime(nowIso),
      full_name: cleanName,
      phone_number: persistedPhone,
      email: cleanEmail || null,
      party_size: cleanPartySize,
      group_relation: cleanGroupRelation,
      status: "waiting",
      recall_count: 0,
      last_recalled_at: null,
      called_at: null,
      completed_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    };

    all.push(entry);
    writeLocalEntries(all);
    return entry;
  }

  // 1. Try v5 7-argument atomic RPC (`join_queue_today` with sort_order, party_size, group_relation)
  const rpcV5 = await supabase.rpc("join_queue_today", {
    p_full_name: cleanName,
    p_phone_number: persistedPhone,
    p_queue_date: queueDate,
    p_email: cleanEmail || null,
    p_queue_id: settings.id,
    p_party_size: cleanPartySize,
    p_group_relation: cleanGroupRelation,
  });

  if (!rpcV5.error && rpcV5.data) {
    const row = Array.isArray(rpcV5.data) ? rpcV5.data[0] : rpcV5.data;
    if (row && row.id) {
      if (!row.queue_id) {
        await supabase
          .from("queue_entries")
          .update({ queue_id: settings.id })
          .eq("id", row.id);
        row.queue_id = settings.id;
      }
      return row as QueueEntry;
    }
  }

  // 2. Try v4 5-argument atomic RPC (pre-v5 fallback)
  const rpcV4 = await supabase.rpc("join_queue_today", {
    p_full_name: cleanName,
    p_phone_number: persistedPhone,
    p_queue_date: queueDate,
    p_email: cleanEmail || null,
    p_queue_id: settings.id,
  });

  if (!rpcV4.error && rpcV4.data) {
    const row = Array.isArray(rpcV4.data) ? rpcV4.data[0] : rpcV4.data;
    if (row && row.id) {
      if (!row.queue_id) {
        await supabase
          .from("queue_entries")
          .update({ queue_id: settings.id })
          .eq("id", row.id);
        row.queue_id = settings.id;
      }
      return row as QueueEntry;
    }
  }

  // 3. Legacy v2/v1 RPC fallbacks only apply to the default queue (they lack p_queue_id)
  if (settings.is_default) {
    const rpcV2 = await supabase.rpc("join_queue_today", {
      p_full_name: cleanName,
      p_phone_number: persistedPhone,
      p_queue_date: queueDate,
      p_email: cleanEmail || null,
    });

    if (!rpcV2.error && rpcV2.data) {
      const row = Array.isArray(rpcV2.data) ? rpcV2.data[0] : rpcV2.data;
      if (row && row.id) {
        if (!row.queue_id) {
          await supabase
            .from("queue_entries")
            .update({ queue_id: settings.id })
            .eq("id", row.id);
          row.queue_id = settings.id;
        }
        return row as QueueEntry;
      }
    }

    const rpcV1 = await supabase.rpc("join_queue_today", {
      p_full_name: cleanName,
      p_phone_number: persistedPhone,
      p_queue_date: queueDate,
    });

    if (!rpcV1.error && rpcV1.data) {
      const row = Array.isArray(rpcV1.data) ? rpcV1.data[0] : rpcV1.data;
      if (row && row.id) {
        const patch: Record<string, unknown> = {};
        if (cleanEmail) patch.email = cleanEmail;
        if (!row.queue_id) patch.queue_id = settings.id;
        if (Object.keys(patch).length > 0) {
          await supabase.from("queue_entries").update(patch).eq("id", row.id);
          if (!row.queue_id) row.queue_id = settings.id;
        }
        return row as QueueEntry;
      }
    }
  }

  // 5. Direct insert fallback with retry on unique constraint conflict (strictly per queue_id)
  let minNextNumber = 1;

  for (let attempt = 0; attempt < 5; attempt++) {
    let counterQuery = supabase
      .from("queue_entries")
      .select("queue_number")
      .eq("queue_id", settings.id);

    if (settings.reset_mode === "continuous") {
      if (settings.event_start_date) {
        counterQuery = counterQuery.gte("queue_date", settings.event_start_date);
      }
      if (settings.event_end_date) {
        counterQuery = counterQuery.lte("queue_date", settings.event_end_date);
      }
    } else {
      counterQuery = counterQuery.eq("queue_date", queueDate);
    }

    const { data: latestRows, error: latestError } = await counterQuery
      .order("queue_number", { ascending: false })
      .limit(1);

    if (latestError) {
      throw new Error(`Unable to read queue counter: ${latestError.message}`);
    }

    const queriedNext =
      latestRows && latestRows.length > 0 ? latestRows[0].queue_number + 1 : 1;
    const nextNumber = Math.max(queriedNext, minNextNumber);

    const payloadV2: Record<string, unknown> = {
      queue_id: settings.id,
      queue_number: nextNumber,
      sort_order: nextNumber,
      queue_date: queueDate,
      full_name: cleanName,
      phone_number: persistedPhone,
      party_size: cleanPartySize,
      group_relation: cleanGroupRelation,
      status: "waiting",
      ...(cleanEmail ? { email: cleanEmail } : {}),
    };

    const { data: inserted, error: insertError } = await supabase
      .from("queue_entries")
      .insert(payloadV2)
      .select("*")
      .single();

    if (!insertError && inserted) {
      return inserted as QueueEntry;
    }

    if (insertError?.code === "23505") {
      if (insertError.message?.includes("queue_entries_date_number_unique")) {
        throw new Error(
          "Database still has legacy global queue_entries_date_number_unique constraint. Run migration_v8_per_queue_unique_constraint.sql in Supabase to enable independent per-queue numbering."
        );
      }
      minNextNumber = nextNumber + 1;
      continue;
    }

    // If email column doesn't exist yet (42703 / PGRST204), retry without email
    if (
      cleanEmail &&
      (insertError?.code === "42703" ||
        insertError?.code === "PGRST204" ||
        insertError?.message?.includes("email"))
    ) {
      const { data: insertedBasic, error: basicError } = await supabase
        .from("queue_entries")
        .insert({
          queue_id: settings.id,
          queue_number: nextNumber,
          sort_order: nextNumber,
          queue_date: queueDate,
          full_name: cleanName,
          phone_number: persistedPhone,
          status: "waiting",
        })
        .select("*")
        .single();

      if (!basicError && insertedBasic) {
        return insertedBasic as QueueEntry;
      }
      if (basicError?.code === "23505") {
        if (basicError.message?.includes("queue_entries_date_number_unique")) {
          throw new Error(
            "Database still has legacy global queue_entries_date_number_unique constraint. Run migration_v8_per_queue_unique_constraint.sql in Supabase to enable independent per-queue numbering."
          );
        }
        minNextNumber = nextNumber + 1;
        continue;
      }
    }

    throw new Error(
      `Failed to join queue: ${insertError?.message ?? "Unknown database error"}`
    );
  }

  throw new Error(
    "High traffic while assigning queue number. Please tap Join again."
  );
}

/**
 * Staff action: Marks current `serving` entry as `done` (stamping `completed_at`)
 * and promotes the next `waiting` entry for today to `serving` (stamping `called_at`).
 */
export async function callNextNumber(
  queueDate = getTodayQueueDate(),
  identifier?: QueueIdentifier
): Promise<{
  nowServing: QueueEntry | null;
  summary: QueueSummary;
}> {
  const supabase = getSupabaseServerClient();
  const settings = await getQueueSettings(identifier);
  const nowIso = new Date().toISOString();

  if (!supabase) {
    const all = readLocalEntries();
    let promoted: QueueEntry | null = null;
    const isTargetQueue = (e: QueueEntry) =>
      e.queue_date === queueDate && (!e.queue_id || e.queue_id === settings.id);

    for (const entry of all) {
      if (isTargetQueue(entry) && entry.status === "serving") {
        entry.status = "done";
        entry.completed_at = entry.completed_at ?? nowIso;
        entry.updated_at = nowIso;
      }
    }

    const nextWaiting = all
      .filter((e) => isTargetQueue(e) && e.status === "waiting")
      .sort(sortWaitingEntries)[0];

    if (nextWaiting) {
      nextWaiting.status = "serving";
      nextWaiting.called_at = nextWaiting.called_at ?? nowIso;
      nextWaiting.updated_at = nowIso;
      promoted = nextWaiting;
    }

    writeLocalEntries(all);
    const queueEntries = all.filter(isTargetQueue);
    const summary = computeQueueSummary(
      queueEntries,
      queueDate,
      "local-memory",
      settings
    );
    return { nowServing: promoted, summary };
  }

  const rpcResult = await supabase.rpc("call_next_queue_entry", {
    p_queue_date: queueDate,
    p_queue_id: settings.id,
  });

  if (rpcResult.error) {
    // Fallback sequential update
    const { error: finishError } = await supabase
      .from("queue_entries")
      .update({ status: "done", completed_at: nowIso })
      .eq("queue_id", settings.id)
      .eq("queue_date", queueDate)
      .eq("status", "serving");

    if (finishError) {
      // Retry without completed_at in case DB hasn't been migrated yet
      const { error: finishFallbackErr } = await supabase
        .from("queue_entries")
        .update({ status: "done" })
        .eq("queue_date", queueDate)
        .eq("status", "serving");
      if (finishFallbackErr) {
        throw new Error(
          `Failed to mark current guest done: ${finishFallbackErr.message}`
        );
      }
    }

    const { data: waitingRows, error: waitingError } = await supabase
      .from("queue_entries")
      .select("*")
      .eq("queue_id", settings.id)
      .eq("queue_date", queueDate)
      .eq("status", "waiting");

    if (waitingError) {
      throw new Error(`Failed to find next guest: ${waitingError.message}`);
    }

    const sortedWaiting = ((waitingRows ?? []) as QueueEntry[]).sort(
      sortWaitingEntries
    );

    if (sortedWaiting.length > 0) {
      const targetId = sortedWaiting[0].id;
      const { error: promoteError } = await supabase
        .from("queue_entries")
        .update({ status: "serving", called_at: nowIso })
        .eq("id", targetId);

      if (promoteError) {
        const { error: promoteFallbackErr } = await supabase
          .from("queue_entries")
          .update({ status: "serving" })
          .eq("id", targetId);
        if (promoteFallbackErr) {
          throw new Error(
            `Failed to promote next guest: ${promoteFallbackErr.message}`
          );
        }
      }
    }
  }

  const { entries, storageMode } = await getTodaysEntries(
    queueDate,
    settings.id
  );
  const summary = computeQueueSummary(entries, queueDate, storageMode, settings);
  const nowServing = entries.find((e) => e.status === "serving") ?? null;

  return { nowServing, summary };
}

async function getMinWaitingSortOrder(
  queueId: string,
  queueDate: string,
  localEntries?: QueueEntry[]
): Promise<number> {
  if (localEntries) {
    const waiting = localEntries.filter(
      (e) =>
        e.queue_date === queueDate &&
        (!e.queue_id || e.queue_id === queueId) &&
        e.status === "waiting"
    );
    if (waiting.length === 0) return 1;
    return Math.min(...waiting.map((e) => getEffectiveSortOrder(e)));
  }

  const supabase = getSupabaseServerClient();
  if (!supabase) return 1;

  const { data } = await supabase
    .from("queue_entries")
    .select("sort_order, queue_number")
    .eq("queue_id", queueId)
    .eq("queue_date", queueDate)
    .eq("status", "waiting");

  if (!data || data.length === 0) return 1;
  return Math.min(
    ...data.map((r) =>
      getEffectiveSortOrder(r as Pick<QueueEntry, "sort_order" | "queue_number">)
    )
  );
}

async function applyRecallToEntry(
  targetRow: QueueEntry,
  queueId: string,
  queueDate: string
): Promise<QueueEntry> {
  const supabase = getSupabaseServerClient();
  const nowIso = new Date().toISOString();
  const nextCount = (targetRow.recall_count ?? 0) + 1;

  if (!supabase) {
    const all = readLocalEntries();
    const target = all.find((e) => e.id === targetRow.id);
    if (!target) return targetRow;

    if (target.status === "skipped" || target.status === "done") {
      const hasServing = all.some(
        (e) =>
          e.queue_date === queueDate &&
          (!e.queue_id || e.queue_id === queueId) &&
          e.status === "serving" &&
          e.id !== target.id
      );

      if (!hasServing) {
        target.status = "serving";
        target.called_at = nowIso;
        target.completed_at = null;
      } else {
        const minOrder = await getMinWaitingSortOrder(queueId, queueDate, all);
        target.status = "waiting";
        target.sort_order = minOrder - 1;
        target.completed_at = null;
      }
    }

    target.recall_count = nextCount;
    target.last_recalled_at = nowIso;
    target.updated_at = nowIso;
    writeLocalEntries(all);
    return target;
  }

  let updatePatch: Record<string, unknown> = {
    recall_count: nextCount,
    last_recalled_at: nowIso,
  };

  if (targetRow.status === "skipped" || targetRow.status === "done") {
    const { data: servingRows, error: servingErr } = await supabase
      .from("queue_entries")
      .select("id")
      .eq("queue_id", queueId)
      .eq("queue_date", queueDate)
      .eq("status", "serving")
      .neq("id", targetRow.id)
      .limit(1);

    if (servingErr) {
      throw new Error(`Failed to check serving status: ${servingErr.message}`);
    }

    if (!servingRows || servingRows.length === 0) {
      updatePatch = {
        ...updatePatch,
        status: "serving",
        called_at: nowIso,
        completed_at: null,
      };
    } else {
      const minOrder = await getMinWaitingSortOrder(queueId, queueDate);
      updatePatch = {
        ...updatePatch,
        status: "waiting",
        sort_order: minOrder - 1,
        completed_at: null,
      };
    }
  }

  const { data: updated, error: updateError } = await supabase
    .from("queue_entries")
    .update(updatePatch)
    .eq("id", targetRow.id)
    .select("*")
    .single();

  if (updateError) {
    if (updateError.code === "42703" || updateError.code === "PGRST204") {
      throw new Error(
        "This action requires the latest Supabase migration (migration_v5_sort_order_and_group_mode.sql)."
      );
    }
    throw new Error(`Failed to re-call guest: ${updateError.message}`);
  }

  return updated as QueueEntry;
}

/**
 * Staff action: Re-calls / alerts a serving guest, or recalls a skipped/done guest
 * back into serving (if free) or to the front of waiting (if someone is serving).
 */
export async function recallQueueEntry(
  entryId?: string,
  queueDate = getTodayQueueDate(),
  identifier?: QueueIdentifier
): Promise<QueueEntry | null> {
  const supabase = getSupabaseServerClient();
  const settings = await getQueueSettings(identifier);

  if (!supabase) {
    const all = readLocalEntries();
    const target = entryId
      ? all.find((e) => e.id === entryId)
      : all
          .filter(
            (e) =>
              e.queue_date === queueDate &&
              (!e.queue_id || e.queue_id === settings.id) &&
              e.status === "serving"
          )
          .sort((a, b) => a.queue_number - b.queue_number)
          .pop();

    if (!target) return null;
    return applyRecallToEntry(target, target.queue_id ?? settings.id, target.queue_date);
  }

  const query = supabase.from("queue_entries").select("*");
  const { data: targetRow, error: fetchError } = entryId
    ? await query.eq("id", entryId).maybeSingle()
    : await query
        .eq("queue_id", settings.id)
        .eq("queue_date", queueDate)
        .eq("status", "serving")
        .order("queue_number", { ascending: false })
        .limit(1)
        .maybeSingle();

  if (fetchError) {
    throw new Error(`Failed to locate guest for re-call: ${fetchError.message}`);
  }
  if (!targetRow) return null;

  const entry = targetRow as QueueEntry;
  return applyRecallToEntry(entry, entry.queue_id ?? settings.id, entry.queue_date);
}

/**
 * Staff action: Finds the most recently updated skipped or done entry for today's queue
 * and recalls it using the same recall rules.
 */
export async function recallPreviousEntry(
  queueDate = getTodayQueueDate(),
  identifier?: QueueIdentifier
): Promise<QueueEntry | null> {
  const supabase = getSupabaseServerClient();
  const settings = await getQueueSettings(identifier);

  if (!supabase) {
    const all = readLocalEntries();
    const target = all
      .filter(
        (e) =>
          e.queue_date === queueDate &&
          (!e.queue_id || e.queue_id === settings.id) &&
          (e.status === "skipped" || e.status === "done")
      )
      .sort((a, b) =>
        (b.updated_at ?? b.completed_at ?? b.created_at).localeCompare(
          a.updated_at ?? a.completed_at ?? a.created_at
        )
      )[0];

    if (!target) {
      throw new QueueRuleError(
        "No previous skipped or completed guest found to recall.",
        404
      );
    }
    return applyRecallToEntry(target, settings.id, queueDate);
  }

  const { data: targetRow, error: fetchError } = await supabase
    .from("queue_entries")
    .select("*")
    .eq("queue_id", settings.id)
    .eq("queue_date", queueDate)
    .in("status", ["skipped", "done"])
    .order("updated_at", { ascending: false })
    .order("completed_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (fetchError) {
    throw new Error(`Failed to find previous guest: ${fetchError.message}`);
  }
  if (!targetRow) {
    throw new QueueRuleError(
      "No previous skipped or completed guest found to recall.",
      404
    );
  }

  return applyRecallToEntry(targetRow as QueueEntry, settings.id, queueDate);
}

/**
 * Staff action: Moves a waiting entry to the front of the waiting list by setting
 * `sort_order = MIN(waiting sort_order) - 1`, without changing `queue_number`.
 */
export async function moveEntryToFirst(
  entryId: string,
  queueDate = getTodayQueueDate(),
  identifier?: QueueIdentifier
): Promise<QueueEntry> {
  const supabase = getSupabaseServerClient();
  const settings = await getQueueSettings(identifier);
  const nowIso = new Date().toISOString();

  if (!supabase) {
    const all = readLocalEntries();
    const target = all.find((e) => e.id === entryId);
    if (!target) {
      throw new QueueRuleError("Queue entry not found.", 404);
    }
    if (target.status !== "waiting") {
      throw new QueueRuleError("Only waiting entries can be moved to first.", 400);
    }
    const minOrder = await getMinWaitingSortOrder(
      target.queue_id ?? settings.id,
      target.queue_date,
      all
    );
    target.sort_order = minOrder - 1;
    target.updated_at = nowIso;
    writeLocalEntries(all);
    return target;
  }

  const { data: targetRow, error: fetchErr } = await supabase
    .from("queue_entries")
    .select("*")
    .eq("id", entryId)
    .maybeSingle();

  if (fetchErr) {
    throw new Error(`Failed to fetch entry: ${fetchErr.message}`);
  }
  if (!targetRow) {
    throw new QueueRuleError("Queue entry not found.", 404);
  }

  const entry = targetRow as QueueEntry;
  if (entry.status !== "waiting") {
    throw new QueueRuleError("Only waiting entries can be moved to first.", 400);
  }

  const targetQueueId = entry.queue_id ?? settings.id;
  const minOrder = await getMinWaitingSortOrder(
    targetQueueId,
    entry.queue_date ?? queueDate
  );

  const { data: updated, error: updateErr } = await supabase
    .from("queue_entries")
    .update({ sort_order: minOrder - 1 })
    .eq("id", entryId)
    .select("*")
    .single();

  if (updateErr) {
    if (updateErr.code === "42703" || updateErr.code === "PGRST204") {
      throw new Error(
        "Move to first requires migration_v5_sort_order_and_group_mode.sql in Supabase SQL Editor."
      );
    }
    throw new Error(`Failed to move entry to first: ${updateErr.message}`);
  }

  return updated as QueueEntry;
}

/**
 * Staff action: Marks all specified waiting entries as `skipped`.
 */
export async function skipSelectedEntries(
  entryIds: string[],
  queueDate = getTodayQueueDate(),
  identifier?: QueueIdentifier
): Promise<void> {
  const cleanIds = Array.from(
    new Set(entryIds.map((id) => id.trim()).filter(Boolean))
  );
  if (cleanIds.length === 0) {
    throw new QueueRuleError("entryIds must contain at least one ID.", 400);
  }

  const supabase = getSupabaseServerClient();
  const settings = await getQueueSettings(identifier);
  const nowIso = new Date().toISOString();

  if (!supabase) {
    const all = readLocalEntries();
    const idSet = new Set(cleanIds);
    for (const entry of all) {
      if (
        idSet.has(entry.id) &&
        entry.status === "waiting" &&
        (!entry.queue_id || entry.queue_id === settings.id) &&
        entry.queue_date === queueDate
      ) {
        entry.status = "skipped";
        entry.completed_at = nowIso;
        entry.updated_at = nowIso;
      }
    }
    writeLocalEntries(all);
    return;
  }

  const { error } = await supabase
    .from("queue_entries")
    .update({ status: "skipped", completed_at: nowIso })
    .eq("queue_id", settings.id)
    .eq("status", "waiting")
    .in("id", cleanIds);

  if (error) {
    throw new Error(`Failed to skip selected entries: ${error.message}`);
  }
}

/**
 * Staff action: Marks a guest as No-Show / Skipped (`skipped`) and optionally calls next.
 */
export async function skipQueueEntry(
  entryId?: string,
  callNextAfter = false,
  queueDate = getTodayQueueDate(),
  identifier?: QueueIdentifier
): Promise<void> {
  const supabase = getSupabaseServerClient();
  const nowIso = new Date().toISOString();
  const settings = await getQueueSettings(identifier);

  if (!supabase) {
    const all = readLocalEntries();
    const target = entryId
      ? all.find((e) => e.id === entryId)
      : all
          .filter(
            (e) =>
              e.queue_date === queueDate &&
              (!e.queue_id || e.queue_id === settings.id) &&
              e.status === "serving"
          )
          .sort((a, b) => a.queue_number - b.queue_number)
          .pop();

    if (target) {
      target.status = "skipped";
      target.completed_at = nowIso;
      target.updated_at = nowIso;
      writeLocalEntries(all);
    }

    if (callNextAfter) {
      await callNextNumber(queueDate, identifier);
    }
    return;
  }

  let targetId = entryId;
  if (!targetId) {
    const { data: servingRow } = await supabase
      .from("queue_entries")
      .select("id")
      .eq("queue_id", settings.id)
      .eq("queue_date", queueDate)
      .eq("status", "serving")
      .order("queue_number", { ascending: false })
      .limit(1)
      .maybeSingle();
    targetId = servingRow?.id;
  }

  if (targetId) {
    const { error } = await supabase
      .from("queue_entries")
      .update({ status: "skipped", completed_at: nowIso })
      .eq("id", targetId);

    if (error) {
      // Fallback for un-migrated v1 DBs where 'skipped' isn't in check constraint yet
      if (error.code === "23514" || error.code === "42703" || error.code === "PGRST204") {
        const { error: fallbackErr } = await supabase
          .from("queue_entries")
          .update({ status: error.code === "23514" ? "cancelled" : "skipped" })
          .eq("id", targetId);
        if (fallbackErr) {
          throw new Error(`Failed to skip guest: ${fallbackErr.message}`);
        }
      } else {
        throw new Error(`Failed to skip guest: ${error.message}`);
      }
    }
  }

  if (callNextAfter) {
    await callNextNumber(queueDate, identifier);
  }
}

/**
 * Staff action: Marks a specific (or currently serving) guest as Completed (`done`).
 */
export async function completeQueueEntry(
  entryId?: string,
  queueDate = getTodayQueueDate(),
  identifier?: QueueIdentifier
): Promise<void> {
  const supabase = getSupabaseServerClient();
  const nowIso = new Date().toISOString();
  const settings = await getQueueSettings(identifier);

  if (!supabase) {
    const all = readLocalEntries();
    const target = entryId
      ? all.find((e) => e.id === entryId)
      : all
          .filter(
            (e) =>
              e.queue_date === queueDate &&
              (!e.queue_id || e.queue_id === settings.id) &&
              e.status === "serving"
          )
          .sort((a, b) => a.queue_number - b.queue_number)
          .pop();

    if (target) {
      target.status = "done";
      target.completed_at = target.completed_at ?? nowIso;
      target.updated_at = nowIso;
      writeLocalEntries(all);
    }
    return;
  }

  let targetId = entryId;
  if (!targetId) {
    const { data: servingRow } = await supabase
      .from("queue_entries")
      .select("id")
      .eq("queue_id", settings.id)
      .eq("queue_date", queueDate)
      .eq("status", "serving")
      .order("queue_number", { ascending: false })
      .limit(1)
      .maybeSingle();
    targetId = servingRow?.id;
  }

  if (!targetId) return;

  const { error } = await supabase
    .from("queue_entries")
    .update({ status: "done", completed_at: nowIso })
    .eq("id", targetId);

  if (error) {
    if (error.code === "42703" || error.code === "PGRST204") {
      const { error: fallbackErr } = await supabase
        .from("queue_entries")
        .update({ status: "done" })
        .eq("id", targetId);
      if (fallbackErr) {
        throw new Error(`Failed to complete guest: ${fallbackErr.message}`);
      }
      return;
    }
    throw new Error(`Failed to complete guest: ${error.message}`);
  }
}

/**
 * Staff action: Moves a skipped/done guest back into `waiting` status.
 */
export async function requeueEntry(entryId: string): Promise<void> {
  const supabase = getSupabaseServerClient();
  const nowIso = new Date().toISOString();

  if (!supabase) {
    const all = readLocalEntries();
    const target = all.find((e) => e.id === entryId);
    if (target) {
      target.status = "waiting";
      target.completed_at = null;
      target.updated_at = nowIso;
      writeLocalEntries(all);
    }
    return;
  }

  const { error } = await supabase
    .from("queue_entries")
    .update({ status: "waiting", completed_at: null })
    .eq("id", entryId);

  if (error) {
    if (error.code === "42703" || error.code === "PGRST204") {
      const { error: fallbackErr } = await supabase
        .from("queue_entries")
        .update({ status: "waiting" })
        .eq("id", entryId);
      if (fallbackErr) {
        throw new Error(`Failed to requeue guest: ${fallbackErr.message}`);
      }
      return;
    }
    throw new Error(`Failed to requeue guest: ${error.message}`);
  }
}

/**
 * Staff action: Resets today's queue counter safely back to #001 by clearing
 * today's `queue_entries` records.
 */
export async function resetTodayQueue(
  queueDate = getTodayQueueDate(),
  identifier?: QueueIdentifier
): Promise<QueueSummary> {
  const supabase = getSupabaseServerClient();
  const settings = await getQueueSettings(identifier);

  if (!supabase) {
    const remaining = readLocalEntries().filter(
      (e) =>
        !(
          e.queue_date === queueDate &&
          (!e.queue_id || e.queue_id === settings.id)
        )
    );
    writeLocalEntries(remaining);
    return computeQueueSummary([], queueDate, "local-memory", settings);
  }

  const { error } = await supabase
    .from("queue_entries")
    .delete()
    .eq("queue_id", settings.id)
    .eq("queue_date", queueDate);

  if (error) {
    throw new Error(`Failed to reset today's queue: ${error.message}`);
  }

  return computeQueueSummary([], queueDate, "supabase", settings);
}

/**
 * Converts queue entries into an RFC-4180 compliant CSV string.
 */
export function serializeEntriesToCsv(entries: QueueEntry[]): string {
  const escapeCsvCell = (value: string | number | null | undefined): string => {
    const str = value === null || value === undefined ? "" : String(value);
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headers = [
    "queue_number",
    "full_name",
    "phone_number",
    "email",
    "status",
    "queue_date",
    "registered_time",
    "wait_minutes",
    "called_at",
    "completed_at",
    "created_at",
  ];

  const rows = entries.map((entry) => {
    let waitMins = "";
    if (entry.called_at && entry.created_at) {
      const diff =
        (Date.parse(entry.called_at) - Date.parse(entry.created_at)) / 60000;
      if (Number.isFinite(diff) && diff >= 0) {
        waitMins = String(Math.round(diff * 10) / 10);
      }
    }

    return [
      escapeCsvCell(entry.queue_number),
      escapeCsvCell(entry.full_name),
      escapeCsvCell(entry.phone_number),
      escapeCsvCell(entry.email ?? ""),
      escapeCsvCell(entry.status),
      escapeCsvCell(entry.queue_date),
      escapeCsvCell(
        entry.registered_time || formatRegistrationTime(entry.created_at)
      ),
      escapeCsvCell(waitMins),
      escapeCsvCell(entry.called_at ?? ""),
      escapeCsvCell(entry.completed_at ?? ""),
      escapeCsvCell(entry.created_at),
    ].join(",");
  });

  // Include UTF-8 BOM so Excel on macOS/Windows opens international names cleanly
  return "\uFEFF" + [headers.join(","), ...rows].join("\r\n") + "\r\n";
}
