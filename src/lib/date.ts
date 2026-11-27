/**
 * Resolves the configured venue IANA timezone (defaults to Malaysia Time `Asia/Kuala_Lumpur`).
 */
export function getConfiguredTimezone(): string {
  return (
    process.env.QUEUE_TIMEZONE?.trim() ||
    process.env.NEXT_PUBLIC_QUEUE_TIMEZONE?.trim() ||
    "Asia/Kuala_Lumpur"
  );
}

/**
 * Returns today's calendar date (`YYYY-MM-DD`) in the configured event timezone.
 *
 * Why this matters:
 * Vercel functions default to `UTC`, which can roll over to a new `queue_date`
 * mid-event (e.g. 8:00 AM MYT). Formatting with `en-CA` in the configured IANA
 * timezone keeps daily numbering aligned with the venue's clock.
 */
export function getTodayQueueDate(): string {
  const configuredTz = getConfiguredTimezone();

  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: configuredTz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  }
}

/**
 * Formats an ISO timestamp (`created_at`) into a clean local registration time
 * in Malaysia Time (e.g. `09:57:12 AM`).
 */
export function formatRegistrationTime(
  isoString: string | null | undefined,
  includeSeconds = true
): string {
  if (!isoString) return "—";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return String(isoString);

  const configuredTz = getConfiguredTimezone();
  const options: Intl.DateTimeFormatOptions = {
    timeZone: configuredTz,
    hour: "2-digit",
    minute: "2-digit",
    ...(includeSeconds ? { second: "2-digit" } : {}),
    hour12: true,
  };

  try {
    return new Intl.DateTimeFormat("en-MY", options)
      .format(date)
      .toUpperCase();
  } catch {
    return new Intl.DateTimeFormat("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      ...(includeSeconds ? { second: "2-digit" } : {}),
      hour12: true,
    })
      .format(date)
      .toUpperCase();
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
