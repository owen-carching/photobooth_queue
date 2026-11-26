/**
 * Returns today's calendar date (`YYYY-MM-DD`) in the configured event timezone.
 *
 * Why this matters:
 * Vercel functions default to `UTC`, which can roll over to a new `queue_date`
 * mid-event (e.g. 8:00 PM EST or 8:00 AM SGT). Formatting with `en-CA` in the
 * configured IANA timezone keeps daily numbering aligned with the venue's clock.
 */
export function getTodayQueueDate(): string {
  const configuredTz =
    process.env.QUEUE_TIMEZONE?.trim() ||
    process.env.NEXT_PUBLIC_QUEUE_TIMEZONE?.trim() ||
    "Asia/Kuala_Lumpur";

  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: configuredTz || undefined,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    // Fallback if an invalid IANA timezone string was supplied
    return new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  }
}

/**
 * Formats a queue number for display with 3-digit romantic ticket padding (e.g. 007).
 */
export function formatQueueNumber(num: number | null | undefined): string {
  if (num === null || num === undefined || num <= 0) {
    return "—";
  }
  return String(num).padStart(3, "0");
}
