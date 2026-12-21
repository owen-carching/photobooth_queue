"use client";

import React, { useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Clock,
  Heart,
  Loader2,
  PauseCircle,
  RefreshCw,
  Sparkles,
  Ticket,
  Users,
} from "lucide-react";
import { HeartCaption, RomanticFrame } from "@/components/RomanticFrame";
import { useQueueRealtime } from "@/hooks/useQueueRealtime";
import {
  formatQueueNumber,
  formatRegistrationTime,
} from "@/lib/date";
import {
  DEFAULT_QUEUE_SETTINGS,
  getTitleFontClass,
} from "@/lib/theme-presets";
import { TICKET_STORAGE_KEY } from "@/components/JoinQueueClient";
import type { QueueSettings, TicketStateResponse } from "@/types/queue";

const emptySubscribe = () => () => {};

export function TicketLiveClient({
  initialSettings,
  initialData = null,
}: {
  initialSettings?: QueueSettings;
  initialData?: TicketStateResponse | null;
}) {
  const searchParams = useSearchParams();
  const queryId = searchParams.get("id");

  const storedTicketId = useSyncExternalStore(
    emptySubscribe,
    () => {
      try {
        return localStorage.getItem(TICKET_STORAGE_KEY);
      } catch {
        return null;
      }
    },
    () => undefined
  );

  const isHydrated = storedTicketId !== undefined;
  const resolvedTicketId = queryId || storedTicketId || null;

  // Persist URL `?id=` to localStorage as an external side-effect
  useEffect(() => {
    if (!queryId) return;
    try {
      localStorage.setItem(TICKET_STORAGE_KEY, queryId);
    } catch {
      // Ignore storage restrictions
    }
  }, [queryId]);

  const { data, loading, error, isRealtimeConnected, justRecalled, refresh } =
    useQueueRealtime({
      ticketId: resolvedTicketId,
      queueId:
        initialData?.settings?.id ??
        (initialSettings?.id && initialSettings.id !== "default"
          ? initialSettings.id
          : null),
      pollIntervalMs: 5000,
      initialData,
    });

  const ticket = data?.ticket ?? null;
  const summary = data?.summary ?? null;
  const settings = data?.settings ?? initialSettings ?? DEFAULT_QUEUE_SETTINGS;
  const currentlyServing = summary?.currentlyServing ?? null;

  const peopleAhead = ticket
    ? currentlyServing !== null && ticket.status === "waiting"
      ? Math.max(0, ticket.queue_number - currentlyServing)
      : (data?.peopleAhead ?? 0)
    : 0;

  const estimatedWaitMinutes =
    ticket && ticket.status === "waiting"
      ? peopleAhead * settings.est_minutes_per_session
      : (data?.estimatedWaitMinutes ?? 0);

  const isYourTurn = Boolean(data?.isYourTurn);
  const isCompleted = ticket?.status === "done";
  const isSkipped = ticket?.status === "skipped";
  const isPastDate =
    ticket && summary && ticket.queue_date !== summary.queueDate;

  const titleFontClass = getTitleFontClass(settings.font_preset);
  const titleSizeClass =
    settings.font_preset === "romantic"
      ? "text-5xl sm:text-6xl"
      : "text-3xl sm:text-4xl";

  return (
    <RomanticFrame variant="mobile" settings={settings}>
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-9 sm:px-6">
        {/* Header */}
        <header className="mb-5 text-center">
          {settings.logo_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={settings.logo_url}
              alt={settings.event_title}
              className="mx-auto mb-2 max-h-11 w-auto object-contain"
            />
          )}
          <HeartCaption showHearts={settings.show_floating_hearts}>
            Live Queue Companion
          </HeartCaption>
          <h1
            className={`mt-1.5 ${titleFontClass} ${titleSizeClass} leading-tight`}
            style={{ color: "var(--theme-text)" }}
          >
            {settings.event_title}
          </h1>
        </header>

        {/* Loading Initial State */}
        {(!isHydrated || (loading && !data)) && (
          <div className="romantic-card flex flex-col items-center justify-center rounded-3xl p-10 text-center">
            <Loader2
              className="h-8 w-8 animate-spin"
              style={{ color: "var(--theme-accent)" }}
            />
            <p
              className="mt-3 font-serif text-lg italic"
              style={{ color: "var(--theme-muted)" }}
            >
              Summoning your queue ticket...
            </p>
          </div>
        )}

        {/* Missing or Reset Ticket State */}
        {isHydrated &&
          !loading &&
          (!resolvedTicketId || !ticket || isPastDate) && (
            <div className="romantic-card rounded-3xl p-7 text-center">
              <div
                className="mx-auto flex h-12 w-12 items-center justify-center rounded-full"
                style={{
                  backgroundColor: "var(--theme-soft-tile)",
                  color: "var(--theme-accent)",
                }}
              >
                <Ticket className="h-6 w-6" />
              </div>
              <h2
                className="mt-4 font-serif text-2xl font-semibold"
                style={{ color: "var(--theme-text)" }}
              >
                {isPastDate
                  ? "This Ticket Is From an Earlier Session"
                  : "No Active Ticket Found"}
              </h2>
              <p
                className="mt-2 text-sm leading-relaxed"
                style={{ color: "var(--theme-muted)" }}
              >
                {error
                  ? error
                  : "Join today's photobooth line to receive your live digital queue number."}
              </p>
              <Link
                href={
                  settings.slug && !settings.is_default
                    ? `/join/${encodeURIComponent(settings.slug)}`
                    : "/join"
                }
                className="theme-btn-primary mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-semibold text-white shadow-md transition hover:brightness-105"
              >
                <Heart className="h-4 w-4 fill-current" />
                <span>Join Today&apos;s Queue</span>
              </Link>
            </div>
          )}

        {/* Active / Completed / Skipped Live Ticket View */}
        {ticket && !isPastDate && (
          <div className="space-y-4">
            {/* Pause Notice Banner */}
            {settings.is_paused && !isCompleted && !isSkipped && (
              <div
                className="flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-xs font-medium shadow-xs"
                style={{
                  backgroundColor: "var(--theme-card-bg)",
                  borderColor: "var(--theme-accent)",
                  color: "var(--theme-accent)",
                }}
              >
                <PauseCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{settings.pause_message}</span>
              </div>
            )}

            {/* CELEBRATORY / DRAMATIC BANNER WHEN IT'S THEIR TURN */}
            {isYourTurn && (
              <div
                role="status"
                aria-live="assertive"
                style={{
                  background: `linear-gradient(135deg, ${settings.accent_color}, ${settings.accent_secondary_color})`,
                }}
                className="animate-crimson-halo relative overflow-hidden rounded-3xl p-6 text-center text-white shadow-xl"
              >
                <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-[11px] font-bold tracking-[0.2em] uppercase backdrop-blur-xs">
                  {ticket.recall_count > 0 || justRecalled ? (
                    <>
                      <BellRing className="h-3.5 w-3.5 animate-bounce" />
                      <span>Paging You Again!</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>It&apos;s Your Turn</span>
                      <Sparkles className="h-3.5 w-3.5" />
                    </>
                  )}
                </div>
                <h2 className="mt-2.5 font-serif text-3xl font-bold tracking-wide">
                  The Spotlight Awaits, {ticket.first_name}!
                </h2>
                <p className="mt-1.5 text-sm text-white/90">
                  Please head directly to the photobooth now to strike your
                  pose ♥
                </p>
              </div>
            )}

            {/* Skipped / No-Show Banner */}
            {isSkipped && !isYourTurn && (
              <div className="romantic-card rounded-3xl p-5 text-center">
                <div
                  className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-full"
                  style={{
                    backgroundColor: "var(--theme-soft-tile)",
                    color: "var(--theme-accent)",
                  }}
                >
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <h2
                  className="mt-2 font-serif text-2xl font-semibold"
                  style={{ color: "var(--theme-text)" }}
                >
                  Missed Turn
                </h2>
                <p
                  className="mt-1 text-xs leading-relaxed"
                  style={{ color: "var(--theme-muted)" }}
                >
                  Your number was called earlier and marked as skipped. Please
                  check with the photobooth host if you&apos;re ready now.
                </p>
              </div>
            )}

            {/* Completed Session Banner */}
            {isCompleted && !isYourTurn && (
              <div className="romantic-card rounded-3xl p-5 text-center">
                <div
                  className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-full"
                  style={{
                    backgroundColor: "var(--theme-soft-tile)",
                    color: "var(--theme-accent)",
                  }}
                >
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <h2
                  className="mt-2 font-serif text-2xl font-semibold"
                  style={{ color: "var(--theme-text)" }}
                >
                  Immortalized Forever
                </h2>
                <p
                  className="mt-1 text-xs leading-relaxed"
                  style={{ color: "var(--theme-muted)" }}
                >
                  Thank you for visiting the photobooth, {ticket.first_name}! ♥
                </p>
              </div>
            )}

            {/* Main Ticket Card */}
            <div className="romantic-card rounded-3xl p-6 text-center sm:p-7">
              <div
                className="flex items-center justify-between text-xs"
                style={{ color: "var(--theme-muted)" }}
              >
                <div className="text-left">
                  <span className="font-medium">Guest: {ticket.first_name}</span>
                  <span className="mx-1.5 opacity-40">•</span>
                  <span className="text-[11px] opacity-85">
                    {formatRegistrationTime(ticket.created_at, false)}
                  </span>
                </div>
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                  style={{
                    borderColor: "var(--theme-border)",
                    backgroundColor: "var(--theme-soft-tile)",
                    color: "var(--theme-accent)",
                  }}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isRealtimeConnected ? "animate-pulse" : "opacity-70"
                    }`}
                    style={{ backgroundColor: "var(--theme-accent-2)" }}
                  />
                  {isRealtimeConnected ? "Live Sync" : "Auto-Updating"}
                </span>
              </div>

              {/* Your Queue Number */}
              <div
                className="my-5 rounded-2xl border px-4 py-6"
                style={{
                  borderColor: "var(--theme-border)",
                  backgroundColor: "var(--theme-soft-tile)",
                }}
              >
                <p
                  className="text-[11px] font-semibold tracking-[0.22em] uppercase"
                  style={{ color: "var(--theme-accent)" }}
                >
                  Your Queue Number
                </p>
                <div
                  className="mt-2 inline-flex items-baseline justify-center font-serif font-bold tabular-nums"
                  style={{ color: "var(--theme-text)" }}
                >
                  <span
                    className="mr-1 text-3xl sm:text-4xl"
                    style={{ color: "var(--theme-accent)" }}
                  >
                    #
                  </span>
                  <span className="text-7xl leading-none sm:text-8xl">
                    {formatQueueNumber(ticket.queue_number)}
                  </span>
                </div>
                {(isYourTurn ||
                  isCompleted ||
                  isSkipped ||
                  peopleAhead === 0 ||
                  peopleAhead === 1) && (
                  <p
                    className="mt-2.5 font-serif text-base italic"
                    style={{ color: "var(--theme-muted)" }}
                  >
                    {isYourTurn
                      ? "You are being served right now!"
                      : isCompleted
                        ? "Session completed ♥"
                        : isSkipped
                          ? "Marked as no-show / skipped"
                          : peopleAhead === 0
                            ? "You're first up next — stay close by!"
                            : "Just 1 party ahead — get your poses ready!"}
                  </p>
                )}
              </div>

              {/* Live Comparison Tiles: Currently Serving & People Ahead */}
              <div className="grid grid-cols-2 gap-3">
                <div
                  className="rounded-2xl border p-4"
                  style={{
                    borderColor: "var(--theme-border)",
                    backgroundColor: "var(--theme-input-bg)",
                  }}
                >
                  <p
                    className="text-[10px] font-semibold tracking-[0.16em] uppercase"
                    style={{ color: "var(--theme-muted)" }}
                  >
                    Currently Serving
                  </p>
                  <p
                    key={currentlyServing ?? "none"}
                    className="animate-queue-number mt-1.5 font-serif text-3xl font-bold tabular-nums sm:text-4xl"
                    style={{ color: "var(--theme-accent)" }}
                  >
                    {currentlyServing
                      ? `#${formatQueueNumber(currentlyServing)}`
                      : "—"}
                  </p>
                </div>

                <div
                  className="rounded-2xl border p-4"
                  style={{
                    borderColor: "var(--theme-border)",
                    backgroundColor: "var(--theme-input-bg)",
                  }}
                >
                  <p
                    className="text-[10px] font-semibold tracking-[0.16em] uppercase"
                    style={{ color: "var(--theme-muted)" }}
                  >
                    People Ahead
                  </p>
                  <p
                    className="mt-1.5 inline-flex items-center justify-center gap-1.5 font-serif text-3xl font-bold tabular-nums sm:text-4xl"
                    style={{ color: "var(--theme-text)" }}
                  >
                    <Users
                      className="h-5 w-5 opacity-75"
                      style={{ color: "var(--theme-accent)" }}
                    />
                    <span>{peopleAhead}</span>
                  </p>
                </div>
              </div>

              {/* Estimated Wait Time Pill (for waiting guests) */}
              {ticket.status === "waiting" && !isYourTurn && (
                <div
                  className="mt-3 flex items-center justify-center gap-2 rounded-2xl border px-4 py-2.5 text-xs font-medium"
                  style={{
                    borderColor: "var(--theme-border)",
                    backgroundColor: "var(--theme-soft-tile)",
                    color: "var(--theme-text)",
                  }}
                >
                  <Clock
                    className="h-3.5 w-3.5"
                    style={{ color: "var(--theme-accent)" }}
                  />
                  <span>
                    Estimated Wait:{" "}
                    <strong>
                      {estimatedWaitMinutes <= 0
                        ? `~${settings.est_minutes_per_session} min (Up Next)`
                        : `~${estimatedWaitMinutes} min`}
                    </strong>
                  </span>
                </div>
              )}

              {/* Manual Refresh */}
              <div
                className="mt-5 flex items-center justify-center border-t pt-4 text-xs"
                style={{
                  borderColor: "var(--theme-border)",
                  color: "var(--theme-muted)",
                }}
              >
                <button
                  type="button"
                  onClick={() => void refresh(false)}
                  className="inline-flex items-center gap-1.5 font-medium transition hover:opacity-80"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Refresh Status</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </RomanticFrame>
  );
}
