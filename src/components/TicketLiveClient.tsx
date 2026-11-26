"use client";

import React, { useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Heart,
  Loader2,
  RefreshCw,
  Sparkles,
  Ticket,
  Users,
} from "lucide-react";
import { HeartCaption, RomanticFrame } from "@/components/RomanticFrame";
import { useQueueRealtime } from "@/hooks/useQueueRealtime";
import { formatQueueNumber } from "@/lib/date";
import { TICKET_STORAGE_KEY } from "@/app/join/page";

const emptySubscribe = () => () => {};

export function TicketLiveClient() {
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

  const { data, loading, error, isRealtimeConnected, refresh } =
    useQueueRealtime({
      ticketId: resolvedTicketId,
      pollIntervalMs: 5000,
    });

  const ticket = data?.ticket ?? null;
  const summary = data?.summary ?? null;
  const currentlyServing = summary?.currentlyServing ?? null;

  // Clamped calculation: Math.max(0, yourNumber - currentlyServing), with server-assisted edge cases
  const peopleAhead = ticket
    ? currentlyServing !== null && ticket.status === "waiting"
      ? Math.max(0, ticket.queue_number - currentlyServing)
      : (data?.peopleAhead ?? 0)
    : 0;

  const isYourTurn = Boolean(data?.isYourTurn);
  const isCompleted = ticket?.status === "done";
  const isPastDate =
    ticket && summary && ticket.queue_date !== summary.queueDate;

  return (
    <RomanticFrame variant="mobile">
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-9 sm:px-6">
        {/* Header */}
        <header className="mb-5 text-center">
          <HeartCaption>Live Queue Companion</HeartCaption>
          <h1 className="mt-1.5 font-script text-5xl leading-tight text-[#1D0D13] sm:text-6xl">
            Till Death Do Us Part
          </h1>
        </header>

        {/* Loading Initial State */}
        {(!isHydrated || (loading && !data)) && (
          <div className="romantic-card flex flex-col items-center justify-center rounded-3xl p-10 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-[#9E1B32]" />
            <p className="mt-3 font-serif text-lg italic text-[#5B2E3C]">
              Summoning your queue ticket...
            </p>
          </div>
        )}

        {/* Missing or Reset Ticket State */}
        {isHydrated &&
          !loading &&
          (!resolvedTicketId || !ticket || isPastDate) && (
            <div className="romantic-card rounded-3xl p-7 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FDE8EE] text-[#9E1B32]">
                <Ticket className="h-6 w-6" />
              </div>
              <h2 className="mt-4 font-serif text-2xl font-semibold text-[#1D0D13]">
                {isPastDate
                  ? "This Ticket Is From an Earlier Session"
                  : "No Active Ticket Found"}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#6E4753]">
                {error
                  ? error
                  : "Join today's photobooth line to receive your live digital queue number."}
              </p>
              <Link
                href="/join"
                className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#9E1B32] to-[#C92A42] px-5 py-3.5 text-sm font-semibold text-white shadow-md transition hover:brightness-105"
              >
                <Heart className="h-4 w-4 fill-current" />
                <span>Join Today&apos;s Queue</span>
              </Link>
            </div>
          )}

        {/* Active / Completed Live Ticket View */}
        {ticket && !isPastDate && (
          <div className="space-y-4">
            {/* CELEBRATORY / DRAMATIC BANNER WHEN IT'S THEIR TURN */}
            {isYourTurn && (
              <div
                role="status"
                aria-live="assertive"
                className="animate-crimson-halo relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#7C1124] via-[#9E1B32] to-[#C92A42] p-6 text-center text-white shadow-xl"
              >
                <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-[11px] font-bold tracking-[0.2em] uppercase backdrop-blur-xs">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>It&apos;s Your Turn</span>
                  <Sparkles className="h-3.5 w-3.5" />
                </div>
                <h2 className="mt-2.5 font-serif text-3xl font-bold tracking-wide">
                  The Spotlight Awaits, {ticket.first_name}!
                </h2>
                <p className="mt-1.5 text-sm text-[#FDE8EE]">
                  Please head directly to the photobooth now to strike your
                  pose ♥
                </p>
              </div>
            )}

            {/* Completed Session Banner */}
            {isCompleted && !isYourTurn && (
              <div className="rounded-3xl border border-[#9E1B32]/25 bg-white/90 p-5 text-center shadow-sm">
                <div className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#FDE8EE] text-[#9E1B32]">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <h2 className="mt-2 font-serif text-2xl font-semibold text-[#1D0D13]">
                  Immortalized Forever
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#6E4753]">
                  Thank you for visiting the photobooth, {ticket.first_name}! Want
                  another round?{" "}
                  <Link
                    href="/join"
                    className="font-semibold text-[#9E1B32] underline underline-offset-2"
                  >
                    Re-join the queue
                  </Link>
                  .
                </p>
              </div>
            )}

            {/* Main Ticket Card */}
            <div className="romantic-card rounded-3xl p-6 text-center sm:p-7">
              <div className="flex items-center justify-between text-xs text-[#6E4753]">
                <span className="font-medium">Guest: {ticket.first_name}</span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#9E1B32]/15 bg-[#FDE8EE]/80 px-2.5 py-0.5 text-[11px] font-semibold text-[#9E1B32]">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isRealtimeConnected
                        ? "animate-pulse bg-[#C92A42]"
                        : "bg-[#9E1B32]/70"
                    }`}
                  />
                  {isRealtimeConnected ? "Live Sync" : "Auto-Updating"}
                </span>
              </div>

              {/* Your Queue Number */}
              <div className="my-5 rounded-2xl border border-[#9E1B32]/15 bg-gradient-to-b from-[#FFF9FB] to-[#FDE8EE]/70 px-4 py-6">
                <p className="text-[11px] font-semibold tracking-[0.22em] text-[#9E1B32] uppercase">
                  Your Queue Number
                </p>
                <div className="mt-2 inline-flex items-baseline justify-center font-serif font-bold text-[#1D0D13] tabular-nums">
                  <span className="mr-1 text-3xl text-[#9E1B32] sm:text-4xl">
                    #
                  </span>
                  <span className="text-7xl leading-none sm:text-8xl">
                    {formatQueueNumber(ticket.queue_number)}
                  </span>
                </div>
                <p className="mt-2.5 font-serif text-base italic text-[#6E4753]">
                  {isYourTurn
                    ? "You are being served right now!"
                    : isCompleted
                      ? "Session completed ♥"
                      : peopleAhead === 0
                        ? "You're first up next — stay close by!"
                        : peopleAhead === 1
                          ? "Just 1 party ahead — get your poses ready!"
                          : "Relax & mingle — this screen updates automatically."}
                </p>
              </div>

              {/* Live Comparison Tiles: Currently Serving & People Ahead */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-[#9E1B32]/15 bg-white/85 p-4">
                  <p className="text-[10px] font-semibold tracking-[0.16em] text-[#6E4753] uppercase">
                    Currently Serving
                  </p>
                  <p
                    key={currentlyServing ?? "none"}
                    className="animate-queue-number mt-1.5 font-serif text-3xl font-bold text-[#9E1B32] tabular-nums sm:text-4xl"
                  >
                    {currentlyServing
                      ? `#${formatQueueNumber(currentlyServing)}`
                      : "—"}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#9E1B32]/15 bg-white/85 p-4">
                  <p className="text-[10px] font-semibold tracking-[0.16em] text-[#6E4753] uppercase">
                    People Ahead
                  </p>
                  <p className="mt-1.5 inline-flex items-center justify-center gap-1.5 font-serif text-3xl font-bold text-[#1D0D13] tabular-nums sm:text-4xl">
                    <Users className="h-5 w-5 text-[#9E1B32]/75" />
                    <span>{peopleAhead}</span>
                  </p>
                </div>
              </div>

              {/* Manual Refresh + Secondary Link */}
              <div className="mt-5 flex items-center justify-between border-t border-[#9E1B32]/12 pt-4 text-xs text-[#6E4753]">
                <button
                  type="button"
                  onClick={() => void refresh(false)}
                  className="inline-flex items-center gap-1.5 font-medium text-[#6E4753] transition hover:text-[#9E1B32]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Refresh Status</span>
                </button>
                <Link
                  href="/join"
                  className="font-medium text-[#9E1B32] underline-offset-2 hover:underline"
                >
                  Register another guest
                </Link>
              </div>
            </div>
          </div>
        )}
      </main>
    </RomanticFrame>
  );
}
