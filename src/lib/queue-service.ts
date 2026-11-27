import { randomUUID } from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { formatRegistrationTime, getTodayQueueDate } from "@/lib/date";
import { getSupabaseServerClient } from "@/lib/supabase";
import type {
  PublicTicketView,
  QueueEntry,
  QueueSummary,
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
// Local Development Fallback Store (used ONLY when Supabase env vars are unset)
// Persisted in OS temp dir so state survives Next.js dev route reloads.
// ============================================================================

const LOCAL_DEV_STORE_FILE = path.join(
  os.tmpdir(),
  "till-death-photobooth-queue-dev.json"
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

// ============================================================================
// Pure Summary & Position Calculations
// ============================================================================

function toFirstName(fullName: string): string {
  const trimmed = fullName.trim();
  if (!trimmed) return "Guest";
  return trimmed.split(/\s+/)[0];
}

export function computeQueueSummary(
  entries: QueueEntry[],
  queueDate: string,
  storageMode: "supabase" | "local-memory"
): QueueSummary {
  const todaysEntries = entries
    .filter((e) => e.queue_date === queueDate && e.status !== "cancelled")
    .sort((a, b) => a.queue_number - b.queue_number);

  // If multiple rows were somehow marked 'serving', pick the highest serving number
  const servingEntries = todaysEntries.filter((e) => e.status === "serving");
  const activeServing =
    servingEntries.length > 0
      ? servingEntries[servingEntries.length - 1]
      : null;

  const waitingEntries = todaysEntries.filter((e) => e.status === "waiting");
  const doneEntries = todaysEntries.filter((e) => e.status === "done");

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
    latestIssuedNumber,
    totalJoinedToday: todaysEntries.length,
    waitingCount: waitingEntries.length,
    doneCount: doneEntries.length,
    nextWaitingNumber:
      waitingEntries.length > 0 ? waitingEntries[0].queue_number : null,
    storageMode,
    pinRequired: isStaffPinRequired(),
  };
}

/**
 * Calculates how many parties are ahead of a guest (`yourNumber - currentlyServing`,
 * clamped cleanly to >= 0), handling pre-opening and completed states gracefully.
 */
export function computeTicketProgress(
  ticket: PublicTicketView | null,
  summary: QueueSummary,
  highestDoneNumber = 0
): { peopleAhead: number; isYourTurn: boolean } {
  if (!ticket) {
    return { peopleAhead: 0, isYourTurn: false };
  }

  const isYourTurn =
    ticket.status === "serving" ||
    (ticket.status === "waiting" &&
      summary.currentlyServing !== null &&
      summary.currentlyServing === ticket.queue_number);

  if (isYourTurn || ticket.status === "done" || ticket.status === "cancelled") {
    return { peopleAhead: 0, isYourTurn };
  }

  // Primary formula: yourNumber - currentlyServing, clamped cleanly >= 0
  if (summary.currentlyServing !== null) {
    return {
      peopleAhead: Math.max(0, ticket.queue_number - summary.currentlyServing),
      isYourTurn: false,
    };
  }

  // Before the host calls the first guest (or between calls when nobody is actively 'serving'):
  // Baseline is either the last completed number + 1 or #1 at the start of the day.
  const baseline = highestDoneNumber > 0 ? highestDoneNumber + 1 : 1;
  return {
    peopleAhead: Math.max(0, ticket.queue_number - baseline),
    isYourTurn: false,
  };
}

// ============================================================================
// Data Operations (Supabase Primary + Local Dev Fallback)
// ============================================================================

export async function getTodaysEntries(queueDate = getTodayQueueDate()): Promise<{
  entries: QueueEntry[];
  storageMode: "supabase" | "local-memory";
}> {
  const supabase = getSupabaseServerClient();

  if (!supabase) {
    const all = readLocalEntries();
    return {
      entries: all
        .filter((e) => e.queue_date === queueDate)
        .sort((a, b) => a.queue_number - b.queue_number),
      storageMode: "local-memory",
    };
  }

  const { data, error } = await supabase
    .from("queue_entries")
    .select("*")
    .eq("queue_date", queueDate)
    .order("queue_number", { ascending: true });

  if (error) {
    throw new Error(`Failed to fetch today's queue: ${error.message}`);
  }

  return {
    entries: (data ?? []) as QueueEntry[],
    storageMode: "supabase",
  };
}

export async function getQueueState(
  ticketId?: string | null
): Promise<TicketStateResponse> {
  const queueDate = getTodayQueueDate();
  const supabase = getSupabaseServerClient();

  const { entries, storageMode } = await getTodaysEntries(queueDate);
  const summary = computeQueueSummary(entries, queueDate, storageMode);

  const highestDoneNumber = entries
    .filter((e) => e.status === "done")
    .reduce((max, e) => Math.max(max, e.queue_number), 0);

  let foundEntry: QueueEntry | null = null;

  if (ticketId) {
    foundEntry = entries.find((e) => e.id === ticketId) ?? null;

    // If the ticket was from an earlier date, look it up directly by ID so we can show a clear message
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

  const ticket: PublicTicketView | null = foundEntry
    ? {
        id: foundEntry.id,
        queue_number: foundEntry.queue_number,
        queue_date: foundEntry.queue_date,
        first_name: toFirstName(foundEntry.full_name),
        status: foundEntry.status,
        created_at: foundEntry.created_at,
      }
    : null;

  const { peopleAhead, isYourTurn } = computeTicketProgress(
    ticket,
    summary,
    highestDoneNumber
  );

  return {
    summary,
    ticket,
    peopleAhead,
    isYourTurn,
  };
}

/**
 * Safely assigns today's next `queue_number` (handling daily resets by `queue_date`)
 * and inserts the guest with `status = 'waiting'`.
 */
export async function joinQueue(
  fullName: string,
  phoneNumber: string
): Promise<QueueEntry> {
  const cleanName = fullName.trim();
  const cleanPhone = phoneNumber.trim();
  const queueDate = getTodayQueueDate();
  const supabase = getSupabaseServerClient();

  if (!supabase) {
    const all = readLocalEntries();
    const maxToday = all
      .filter((e) => e.queue_date === queueDate)
      .reduce((max, e) => Math.max(max, e.queue_number), 0);

    const nowIso = new Date().toISOString();
    const entry: QueueEntry = {
      id: randomUUID(),
      queue_number: maxToday + 1,
      queue_date: queueDate,
      registered_time: formatRegistrationTime(nowIso),
      full_name: cleanName,
      phone_number: cleanPhone,
      status: "waiting",
      created_at: nowIso,
      updated_at: nowIso,
    };

    all.push(entry);
    writeLocalEntries(all);
    return entry;
  }

  // 1. Prefer the atomic Postgres advisory-locked RPC (`join_queue_today`)
  const rpcResult = await supabase.rpc("join_queue_today", {
    p_full_name: cleanName,
    p_phone_number: cleanPhone,
    p_queue_date: queueDate,
  });

  if (!rpcResult.error && rpcResult.data) {
    const row = Array.isArray(rpcResult.data)
      ? rpcResult.data[0]
      : rpcResult.data;
    if (row && row.id) {
      return row as QueueEntry;
    }
  }

  // 2. Fallback if user only ran the CREATE TABLE DDL without the RPC function:
  // Query max(queue_number) for today and retry up to 5 times on unique constraint conflict.
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data: latestRows, error: latestError } = await supabase
      .from("queue_entries")
      .select("queue_number")
      .eq("queue_date", queueDate)
      .order("queue_number", { ascending: false })
      .limit(1);

    if (latestError) {
      throw new Error(`Unable to read queue counter: ${latestError.message}`);
    }

    const nextNumber =
      latestRows && latestRows.length > 0 ? latestRows[0].queue_number + 1 : 1;

    const { data: inserted, error: insertError } = await supabase
      .from("queue_entries")
      .insert({
        queue_number: nextNumber,
        queue_date: queueDate,
        full_name: cleanName,
        phone_number: cleanPhone,
        status: "waiting",
      })
      .select("*")
      .single();

    if (!insertError && inserted) {
      return inserted as QueueEntry;
    }

    // Postgres 23505 = unique_violation -> another guest grabbed that number simultaneously; retry
    if (insertError?.code === "23505") {
      continue;
    }

    throw new Error(
      `Failed to join queue: ${insertError?.message ?? "Unknown database error"}`
    );
  }

  throw new Error("High traffic while assigning queue number. Please tap Join again.");
}

/**
 * Staff action: Marks current `serving` entry as `done` and promotes the next
 * `waiting` entry for today to `serving`.
 */
export async function callNextNumber(): Promise<{
  nowServing: QueueEntry | null;
  summary: QueueSummary;
}> {
  const queueDate = getTodayQueueDate();
  const supabase = getSupabaseServerClient();

  if (!supabase) {
    const all = readLocalEntries();
    let promoted: QueueEntry | null = null;

    for (const entry of all) {
      if (entry.queue_date === queueDate && entry.status === "serving") {
        entry.status = "done";
        entry.updated_at = new Date().toISOString();
      }
    }

    const nextWaiting = all
      .filter((e) => e.queue_date === queueDate && e.status === "waiting")
      .sort((a, b) => a.queue_number - b.queue_number)[0];

    if (nextWaiting) {
      nextWaiting.status = "serving";
      nextWaiting.updated_at = new Date().toISOString();
      promoted = nextWaiting;
    }

    writeLocalEntries(all);
    const summary = computeQueueSummary(all, queueDate, "local-memory");
    return { nowServing: promoted, summary };
  }

  // 1. Try atomic RPC first
  const rpcResult = await supabase.rpc("call_next_queue_entry", {
    p_queue_date: queueDate,
  });

  if (rpcResult.error) {
    // 2. Fallback sequential update if RPC was not installed
    const { error: finishError } = await supabase
      .from("queue_entries")
      .update({ status: "done" })
      .eq("queue_date", queueDate)
      .eq("status", "serving");

    if (finishError) {
      throw new Error(
        `Failed to mark current guest done: ${finishError.message}`
      );
    }

    const { data: waitingRows, error: waitingError } = await supabase
      .from("queue_entries")
      .select("*")
      .eq("queue_date", queueDate)
      .eq("status", "waiting")
      .order("queue_number", { ascending: true })
      .limit(1);

    if (waitingError) {
      throw new Error(`Failed to find next guest: ${waitingError.message}`);
    }

    if (waitingRows && waitingRows.length > 0) {
      const targetId = waitingRows[0].id;
      const { error: promoteError } = await supabase
        .from("queue_entries")
        .update({ status: "serving" })
        .eq("id", targetId);

      if (promoteError) {
        throw new Error(`Failed to promote next guest: ${promoteError.message}`);
      }
    }
  }

  const { entries, storageMode } = await getTodaysEntries(queueDate);
  const summary = computeQueueSummary(entries, queueDate, storageMode);
  const nowServing =
    entries.find((e) => e.status === "serving") ?? null;

  return { nowServing, summary };
}

/**
 * Staff action: Resets today's queue counter safely back to #001 by clearing
 * today's `queue_entries` records.
 */
export async function resetTodayQueue(): Promise<QueueSummary> {
  const queueDate = getTodayQueueDate();
  const supabase = getSupabaseServerClient();

  if (!supabase) {
    const remaining = readLocalEntries().filter(
      (e) => e.queue_date !== queueDate
    );
    writeLocalEntries(remaining);
    return computeQueueSummary([], queueDate, "local-memory");
  }

  const { error } = await supabase
    .from("queue_entries")
    .delete()
    .eq("queue_date", queueDate);

  if (error) {
    throw new Error(`Failed to reset today's queue: ${error.message}`);
  }

  return computeQueueSummary([], queueDate, "supabase");
}

/**
 * Converts today's queue entries into an RFC-4180 compliant CSV string.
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
    "status",
    "queue_date",
    "registered_time",
    "created_at",
  ];

  const rows = entries.map((entry) =>
    [
      escapeCsvCell(entry.queue_number),
      escapeCsvCell(entry.full_name),
      escapeCsvCell(entry.phone_number),
      escapeCsvCell(entry.status),
      escapeCsvCell(entry.queue_date),
      escapeCsvCell(
        entry.registered_time || formatRegistrationTime(entry.created_at)
      ),
      escapeCsvCell(entry.created_at),
    ].join(",")
  );

  // Include UTF-8 BOM so Excel on macOS/Windows opens international names cleanly
  return "\uFEFF" + [headers.join(","), ...rows].join("\r\n") + "\r\n";
}
