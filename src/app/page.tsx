"use client";

import React, { useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { Smartphone, Sparkles, Users, Wifi } from "lucide-react";
import { HeartCaption, RomanticFrame } from "@/components/RomanticFrame";
import { StaffControlModal } from "@/components/StaffControlModal";
import { useQueueRealtime } from "@/hooks/useQueueRealtime";
import { formatQueueNumber } from "@/lib/date";

const emptySubscribe = () => () => {};

/**
 * Resolves `${NEXT_PUBLIC_APP_URL}/join` for the iPad QR Code, falling back to
 * `window.location.origin/join` during local preview if NEXT_PUBLIC_APP_URL is
 * unset or still contains the `.env.example` placeholder.
 */
function resolveJoinUrl(runtimeOrigin: string): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim() ?? "";
  const isValidConfigured =
    configured.length > 0 &&
    !configured.includes("your-photobooth-domain.vercel.app");

  const base = (isValidConfigured ? configured : runtimeOrigin).replace(
    /\/+$/,
    ""
  );
  return base ? `${base}/join` : "/join";
}

export default function IPadSplitDisplayPage() {
  const { data, isRealtimeConnected, justChangedServing, refresh } =
    useQueueRealtime({
      pollIntervalMs: 5000,
    });

  const runtimeOrigin = useSyncExternalStore(
    emptySubscribe,
    () => window.location.origin,
    () => ""
  );

  const joinUrl = useMemo(() => resolveJoinUrl(runtimeOrigin), [runtimeOrigin]);
  const summary = data?.summary ?? null;
  const currentlyServing = summary?.currentlyServing ?? null;

  return (
    <RomanticFrame variant="ipad">
      <main className="mx-auto flex min-h-dvh w-full max-w-7xl flex-col justify-between px-5 py-6 sm:px-8 sm:py-7 lg:px-12 lg:py-8">
        {/* Top Romantic Header */}
        <header className="text-center">
          <h1 className="font-script text-5xl leading-tight text-[#1D0D13] drop-shadow-[0_1px_1px_rgba(255,255,255,0.8)] sm:text-6xl lg:text-7xl">
            Till Death Do Us Part
          </h1>
          <p className="mt-1 font-serif text-lg italic tracking-wide text-[#4A2531] sm:text-xl lg:text-2xl">
            Strike a pose with your one true love...
          </p>
        </header>

        {/* Landscape iPad Split Display: Left QR Panel | Right Now Serving Panel */}
        <section
          aria-label="Photobooth Queue Split Display"
          className="my-auto grid w-full grid-cols-1 items-stretch gap-6 py-5 md:grid-cols-2 lg:gap-9"
        >
          {/* LEFT PANEL: Scannable QR Code */}
          <div className="romantic-card flex flex-col items-center justify-between rounded-[2rem] p-6 text-center sm:p-8 lg:p-10">
            <div>
              <HeartCaption>Join The Photobooth Queue</HeartCaption>
              <h2 className="mt-2 font-serif text-2xl font-semibold text-[#1D0D13] sm:text-3xl">
                Scan to Claim Your Spot
              </h2>
            </div>

            {/* High-Contrast QR Frame */}
            <div className="my-5 flex flex-col items-center">
              <div className="relative rounded-3xl border-2 border-[#9E1B32]/25 bg-white p-5 shadow-[0_14px_34px_-12px_rgba(158,27,50,0.25)] sm:p-6">
                {/* Subtle crimson corner ticks */}
                <span className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 border-t-2 border-l-2 border-[#9E1B32]" />
                <span className="pointer-events-none absolute top-2.5 right-2.5 h-3.5 w-3.5 border-t-2 border-r-2 border-[#9E1B32]" />
                <span className="pointer-events-none absolute bottom-2.5 left-2.5 h-3.5 w-3.5 border-b-2 border-l-2 border-[#9E1B32]" />
                <span className="pointer-events-none absolute right-2.5 bottom-2.5 h-3.5 w-3.5 border-r-2 border-b-2 border-[#9E1B32]" />

                <QRCodeSVG
                  value={joinUrl}
                  size={224}
                  level="H"
                  bgColor="#FFFFFF"
                  fgColor="#1D0D13"
                  marginSize={1}
                  title="Scan to join the photobooth queue"
                  className="h-48 w-48 sm:h-56 sm:w-56 lg:h-60 lg:w-60"
                />
              </div>
            </div>

            <div className="space-y-2">
              <p className="inline-flex items-center justify-center gap-2 text-sm font-semibold text-[#9E1B32] sm:text-base">
                <Smartphone className="h-4 w-4 shrink-0" />
                <span>Point your phone camera at the QR code</span>
              </p>
              <p className="mx-auto max-w-xs text-xs leading-relaxed text-[#6E4753] sm:text-sm">
                Works seamlessly on any Wi-Fi or mobile data — watch your live
                place in line right from your phone.
              </p>
              <div className="pt-1">
                <Link
                  href="/join"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#9E1B32]/20 bg-[#FDE8EE]/80 px-3.5 py-1 text-[11px] font-medium text-[#9E1B32] transition hover:border-[#9E1B32]/45 hover:bg-[#FAD2DE]/70"
                >
                  <Wifi className="h-3 w-3" />
                  <span className="max-w-[250px] truncate">{joinUrl}</span>
                </Link>
              </div>
            </div>
          </div>

          {/* RIGHT PANEL: Dynamic "NOW SERVING" Display */}
          <div
            className={`romantic-card flex flex-col items-center justify-between rounded-[2rem] p-6 text-center transition-all duration-500 sm:p-8 lg:p-10 ${
              justChangedServing
                ? "ring-4 ring-[#C92A42]/45 shadow-[0_24px_64px_-12px_rgba(201,42,66,0.38)]"
                : ""
            }`}
          >
            <div className="flex w-full flex-col items-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#9E1B32]/20 bg-[#FDE8EE]/85 px-3.5 py-1 text-[11px] font-semibold tracking-[0.2em] text-[#9E1B32] uppercase">
                <span
                  className={`h-2 w-2 rounded-full ${
                    isRealtimeConnected
                      ? "animate-pulse bg-[#C92A42]"
                      : "bg-[#9E1B32]/65"
                  }`}
                />
                <span>Now Serving</span>
              </div>
              <p className="mt-2 font-serif text-lg italic text-[#6E4753]">
                {currentlyServing
                  ? "Step into the booth, lovebirds"
                  : summary && summary.waitingCount > 0
                    ? "Guests are ready — host will call next shortly"
                    : "Awaiting our next guests"}
              </p>
            </div>

            {/* Monumental Animated Serving Number */}
            <div className="my-6 flex flex-col items-center justify-center">
              <div
                key={currentlyServing ?? "idle"}
                aria-live="polite"
                aria-atomic="true"
                className="animate-queue-number flex flex-col items-center"
              >
                {currentlyServing ? (
                  <>
                    <div className="inline-flex items-baseline justify-center font-serif font-bold tracking-tight text-[#9E1B32] tabular-nums">
                      <span className="mr-1 text-4xl text-[#C92A42]/75 sm:text-5xl lg:text-6xl">
                        #
                      </span>
                      <span className="text-8xl leading-none drop-shadow-[0_6px_20px_rgba(158,27,50,0.2)] sm:text-9xl lg:text-[8.5rem]">
                        {formatQueueNumber(currentlyServing)}
                      </span>
                    </div>
                    {summary?.currentlyServingName && (
                      <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#9E1B32] to-[#C92A42] px-4 py-1 text-xs font-semibold tracking-wider text-white uppercase shadow-sm">
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>Welcome, {summary.currentlyServingName}</span>
                      </p>
                    )}
                  </>
                ) : (
                  <div className="py-4">
                    <span className="font-serif text-8xl leading-none font-semibold text-[#9E1B32]/35 sm:text-9xl">
                      —
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Compact Indicators: Latest Issued Number & Total Joined Today */}
            <div className="w-full">
              <div className="grid grid-cols-3 divide-x divide-[#9E1B32]/15 rounded-2xl border border-[#9E1B32]/15 bg-[#FDE8EE]/65 px-3 py-3.5">
                <div className="px-2">
                  <p className="text-[10px] font-semibold tracking-[0.14em] text-[#6E4753] uppercase sm:text-[11px]">
                    Latest Issued
                  </p>
                  <p className="mt-0.5 font-serif text-2xl font-bold text-[#1D0D13] tabular-nums sm:text-3xl">
                    {summary && summary.latestIssuedNumber > 0
                      ? `#${formatQueueNumber(summary.latestIssuedNumber)}`
                      : "—"}
                  </p>
                </div>

                <div className="px-2">
                  <p className="text-[10px] font-semibold tracking-[0.14em] text-[#6E4753] uppercase sm:text-[11px]">
                    Joined Today
                  </p>
                  <p className="mt-0.5 inline-flex items-center justify-center gap-1.5 font-serif text-2xl font-bold text-[#1D0D13] tabular-nums sm:text-3xl">
                    <Users className="h-4 w-4 text-[#9E1B32]/75" />
                    <span>{summary?.totalJoinedToday ?? 0}</span>
                  </p>
                </div>

                <div className="px-2">
                  <p className="text-[10px] font-semibold tracking-[0.14em] text-[#6E4753] uppercase sm:text-[11px]">
                    In Waiting
                  </p>
                  <p className="mt-0.5 font-serif text-2xl font-bold text-[#9E1B32] tabular-nums sm:text-3xl">
                    {summary?.waitingCount ?? 0}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Bottom Subtle Romantic Tagline */}
        <footer className="pb-6 text-center md:pb-1">
          <HeartCaption>
            Keep Your Phone Handy • We&apos;ll Summon You When It&apos;s Time
          </HeartCaption>
        </footer>

        {/* Discreet Corner Staff / Host Controls */}
        <StaffControlModal
          summary={summary}
          onQueueMutated={async () => {
            await refresh(true);
          }}
        />
      </main>
    </RomanticFrame>
  );
}
