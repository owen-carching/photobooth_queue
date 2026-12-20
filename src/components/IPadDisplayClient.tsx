"use client";

import React, { useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import {
  BellRing,
  Lock,
  PauseCircle,
  Smartphone,
  Sparkles,
  Users,
  Wifi,
} from "lucide-react";
import { HeartCaption, RomanticFrame } from "@/components/RomanticFrame";
import { StaffControlModal } from "@/components/StaffControlModal";
import { useQueueRealtime } from "@/hooks/useQueueRealtime";
import { formatQueueNumber } from "@/lib/date";
import {
  DEFAULT_QUEUE_SETTINGS,
  getTitleFontClass,
} from "@/lib/theme-presets";
import type { QueueSettings, TicketStateResponse } from "@/types/queue";

const emptySubscribe = () => () => {};

/**
 * Resolves `${NEXT_PUBLIC_APP_URL}/join` for the iPad QR Code, falling back to
 * `window.location.origin/join` during local preview if NEXT_PUBLIC_APP_URL is
 * unset or still contains the `.env.example` placeholder.
 */
function resolveJoinUrl(
  runtimeOrigin: string,
  settings: Pick<QueueSettings, "slug" | "is_default">
): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim() ?? "";
  const isValidConfigured =
    configured.length > 0 &&
    !configured.includes("your-photobooth-domain.vercel.app");

  const base = (isValidConfigured ? configured : runtimeOrigin).replace(
    /\/+$/,
    ""
  );
  const joinPath = settings.is_default
    ? "/join"
    : `/join/${encodeURIComponent(settings.slug)}`;
  return base ? `${base}${joinPath}` : joinPath;
}

export function IPadDisplayClient({
  initialData,
}: {
  initialData: TicketStateResponse;
}) {
  const {
    data,
    isRealtimeConnected,
    justChangedServing,
    justRecalled,
    refresh,
  } = useQueueRealtime({
    pollIntervalMs: 30000,
    initialData,
    queueId: initialData.settings.id,
    queueSlug: initialData.settings.slug,
  });

  const runtimeOrigin = useSyncExternalStore(
    emptySubscribe,
    () => window.location.origin,
    () => ""
  );

  const summary = data?.summary ?? null;
  const settings = data?.settings ?? DEFAULT_QUEUE_SETTINGS;
  const joinUrl = useMemo(
    () => resolveJoinUrl(runtimeOrigin, settings),
    [runtimeOrigin, settings]
  );
  const currentlyServing = summary?.currentlyServing ?? null;

  const titleFontClass = getTitleFontClass(settings.font_preset);
  const titleSizeClass =
    settings.font_preset === "romantic"
      ? "text-5xl sm:text-6xl lg:text-7xl"
      : "text-3xl sm:text-5xl lg:text-6xl";

  return (
    <RomanticFrame variant="ipad" settings={settings}>
      <main className="mx-auto flex min-h-dvh w-full max-w-7xl flex-col justify-between px-5 py-6 sm:px-8 sm:py-7 lg:px-12 lg:py-8">
        {/* Top Event Header */}
        <header className="text-center">
          {settings.logo_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={settings.logo_url}
              alt={settings.event_title}
              className="mx-auto mb-2 max-h-14 w-auto object-contain"
            />
          )}
          <h1
            className={`${titleFontClass} ${titleSizeClass} leading-tight`}
            style={{ color: "var(--theme-text)" }}
          >
            {settings.event_title}
          </h1>
          {settings.event_subtitle && (
            <p
              className="mt-1 font-serif text-lg italic tracking-wide sm:text-xl lg:text-2xl"
              style={{ color: "var(--theme-muted)" }}
            >
              {settings.event_subtitle}
            </p>
          )}

          {settings.is_paused && (
            <div
              className="mx-auto mt-3 inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-semibold shadow-sm"
              style={{
                backgroundColor: "var(--theme-card-bg)",
                borderColor: "var(--theme-accent)",
                color: "var(--theme-accent)",
              }}
            >
              <PauseCircle className="h-4 w-4 shrink-0" />
              <span>{settings.pause_message}</span>
            </div>
          )}
        </header>

        {/* Landscape iPad Split Display: Left QR Panel | Right Now Serving Panel */}
        <section
          aria-label="Photobooth Queue Split Display"
          className="my-auto grid w-full grid-cols-1 items-stretch gap-6 py-5 md:grid-cols-2 lg:gap-9"
        >
          {/* LEFT PANEL: Scannable QR Code */}
          <div className="romantic-card flex flex-col items-center justify-between rounded-[2rem] p-6 text-center sm:p-8 lg:p-10">
            <div>
              <HeartCaption showHearts={settings.show_floating_hearts}>
                Join The Photobooth Queue
              </HeartCaption>
              <h2
                className="mt-2 font-serif text-2xl font-semibold sm:text-3xl"
                style={{ color: "var(--theme-text)" }}
              >
                {settings.qr_cta_text}
              </h2>
            </div>

            {/* High-Contrast QR Frame or Closed / Capacity State */}
            <div className="my-5 flex flex-col items-center">
              {!settings.is_open ? (
                <div
                  className="flex h-56 w-56 flex-col items-center justify-center rounded-3xl border-2 p-6 text-center sm:h-60 sm:w-60"
                  style={{
                    borderColor: "var(--theme-border)",
                    backgroundColor: "var(--theme-soft-tile)",
                  }}
                >
                  <Lock
                    className="h-9 w-9"
                    style={{ color: "var(--theme-accent)" }}
                  />
                  <p
                    className="mt-3 font-serif text-xl font-semibold"
                    style={{ color: "var(--theme-text)" }}
                  >
                    Sign-Ups Closed
                  </p>
                  <p
                    className="mt-1.5 text-xs leading-relaxed"
                    style={{ color: "var(--theme-muted)" }}
                  >
                    {settings.closed_message}
                  </p>
                </div>
              ) : summary?.isAtCapacity ? (
                <div
                  className="flex h-56 w-56 flex-col items-center justify-center rounded-3xl border-2 p-6 text-center sm:h-60 sm:w-60"
                  style={{
                    borderColor: "var(--theme-border)",
                    backgroundColor: "var(--theme-soft-tile)",
                  }}
                >
                  <Users
                    className="h-9 w-9"
                    style={{ color: "var(--theme-accent)" }}
                  />
                  <p
                    className="mt-3 font-serif text-xl font-semibold"
                    style={{ color: "var(--theme-text)" }}
                  >
                    Queue Currently Full
                  </p>
                  <p
                    className="mt-1.5 text-xs leading-relaxed"
                    style={{ color: "var(--theme-muted)" }}
                  >
                    Maximum {settings.max_waiting_capacity} parties waiting.
                    Spots reopen as guests finish!
                  </p>
                </div>
              ) : (
                <div
                  className="relative rounded-3xl border-2 p-5 shadow-[0_14px_34px_-12px_rgba(17,12,16,0.22)] sm:p-6"
                  style={{
                    borderColor: "var(--theme-border)",
                    backgroundColor: settings.qr_bg_color,
                  }}
                >
                  {/* Subtle accent corner ticks */}
                  <span
                    className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 border-t-2 border-l-2"
                    style={{ borderColor: "var(--theme-accent)" }}
                  />
                  <span
                    className="pointer-events-none absolute top-2.5 right-2.5 h-3.5 w-3.5 border-t-2 border-r-2"
                    style={{ borderColor: "var(--theme-accent)" }}
                  />
                  <span
                    className="pointer-events-none absolute bottom-2.5 left-2.5 h-3.5 w-3.5 border-b-2 border-l-2"
                    style={{ borderColor: "var(--theme-accent)" }}
                  />
                  <span
                    className="pointer-events-none absolute right-2.5 bottom-2.5 h-3.5 w-3.5 border-r-2 border-b-2"
                    style={{ borderColor: "var(--theme-accent)" }}
                  />

                  <QRCodeSVG
                    value={joinUrl}
                    size={224}
                    level="H"
                    bgColor={settings.qr_bg_color}
                    fgColor={settings.qr_fg_color}
                    marginSize={1}
                    title="Scan to join the photobooth queue"
                    className="h-48 w-48 sm:h-56 sm:w-56 lg:h-60 lg:w-60"
                  />
                </div>
              )}
            </div>

            <div className="space-y-2">
              <p
                className="inline-flex items-center justify-center gap-2 text-sm font-semibold sm:text-base"
                style={{ color: "var(--theme-accent)" }}
              >
                <Smartphone className="h-4 w-4 shrink-0" />
                <span>Point your phone camera at the QR code</span>
              </p>
              <p
                className="mx-auto max-w-xs text-xs leading-relaxed sm:text-sm"
                style={{ color: "var(--theme-muted)" }}
              >
                Works seamlessly on any Wi-Fi or mobile data — watch your live
                place in line right from your phone.
              </p>
              <div className="pt-1">
                <Link
                  href="/join"
                  className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 text-[11px] font-medium transition hover:opacity-85"
                  style={{
                    borderColor: "var(--theme-border)",
                    backgroundColor: "var(--theme-soft-tile)",
                    color: "var(--theme-accent)",
                  }}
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
              justChangedServing || justRecalled
                ? "animate-crimson-halo ring-2"
                : ""
            }`}
            style={
              justChangedServing || justRecalled
                ? ({
                    "--tw-ring-color": "var(--theme-accent-2)",
                  } as React.CSSProperties)
                : undefined
            }
          >
            <div className="flex w-full flex-col items-center">
              <div
                className="inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-[11px] font-semibold tracking-[0.2em] uppercase"
                style={{
                  borderColor: "var(--theme-border)",
                  backgroundColor: "var(--theme-soft-tile)",
                  color: "var(--theme-accent)",
                }}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    isRealtimeConnected ? "animate-pulse" : "opacity-65"
                  }`}
                  style={{ backgroundColor: "var(--theme-accent-2)" }}
                />
                <span>Now Serving</span>
              </div>

              {justRecalled && currentlyServing ? (
                <p
                  className="mt-2 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold text-white shadow-sm animate-pulse"
                  style={{ backgroundColor: "var(--theme-accent-2)" }}
                >
                  <BellRing className="h-3.5 w-3.5" />
                  <span>
                    Paging #{formatQueueNumber(currentlyServing)} Again — Please
                    Head to the Booth!
                  </span>
                </p>
              ) : (
                <p
                  className="mt-2 font-serif text-lg italic"
                  style={{ color: "var(--theme-muted)" }}
                >
                  {settings.is_paused
                    ? "Photobooth paused briefly"
                    : currentlyServing
                      ? "Step into the booth when your number appears"
                      : summary && summary.waitingCount > 0
                        ? "Guests are ready — host will call next shortly"
                        : "Awaiting our next guests"}
                </p>
              )}
            </div>

            {/* Monumental Animated Serving Number */}
            <div className="my-6 flex flex-col items-center justify-center">
              <div
                key={`${currentlyServing ?? "idle"}-${summary?.currentlyServingRecallCount ?? 0}`}
                aria-live="polite"
                aria-atomic="true"
                className="animate-queue-number flex flex-col items-center"
              >
                {currentlyServing ? (
                  <>
                    <div
                      className="inline-flex items-baseline justify-center font-serif font-bold tracking-tight tabular-nums"
                      style={{ color: "var(--theme-accent)" }}
                    >
                      <span
                        className="mr-1 text-4xl opacity-75 sm:text-5xl lg:text-6xl"
                        style={{ color: "var(--theme-accent-2)" }}
                      >
                        #
                      </span>
                      <span className="text-8xl leading-none sm:text-9xl lg:text-[8.5rem]">
                        {formatQueueNumber(currentlyServing)}
                      </span>
                    </div>
                    {summary?.currentlyServingName && (
                      <p className="theme-btn-primary mt-3 inline-flex items-center gap-1.5 rounded-full px-4 py-1 text-xs font-semibold tracking-wider text-white uppercase shadow-sm">
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>Welcome, {summary.currentlyServingName}</span>
                      </p>
                    )}
                  </>
                ) : (
                  <div className="py-4">
                    <span
                      className="font-serif text-8xl leading-none font-semibold opacity-35 sm:text-9xl"
                      style={{ color: "var(--theme-accent)" }}
                    >
                      —
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Compact Indicators: Latest Issued, Joined Today & In Waiting */}
            <div className="w-full">
              <div
                className="grid grid-cols-3 divide-x rounded-2xl border px-3 py-3.5"
                style={{
                  borderColor: "var(--theme-border)",
                  backgroundColor: "var(--theme-soft-tile)",
                }}
              >
                <div className="px-2" style={{ borderColor: "var(--theme-border)" }}>
                  <p
                    className="text-[10px] font-semibold tracking-[0.14em] uppercase sm:text-[11px]"
                    style={{ color: "var(--theme-muted)" }}
                  >
                    Latest Issued
                  </p>
                  <p
                    className="mt-0.5 font-serif text-2xl font-bold tabular-nums sm:text-3xl"
                    style={{ color: "var(--theme-text)" }}
                  >
                    {summary && summary.latestIssuedNumber > 0
                      ? `#${formatQueueNumber(summary.latestIssuedNumber)}`
                      : "—"}
                  </p>
                </div>

                <div className="px-2" style={{ borderColor: "var(--theme-border)" }}>
                  <p
                    className="text-[10px] font-semibold tracking-[0.14em] uppercase sm:text-[11px]"
                    style={{ color: "var(--theme-muted)" }}
                  >
                    Joined Today
                  </p>
                  <p
                    className="mt-0.5 inline-flex items-center justify-center gap-1.5 font-serif text-2xl font-bold tabular-nums sm:text-3xl"
                    style={{ color: "var(--theme-text)" }}
                  >
                    <Users
                      className="h-4 w-4 opacity-80"
                      style={{ color: "var(--theme-accent)" }}
                    />
                    <span>{summary?.totalJoinedToday ?? 0}</span>
                  </p>
                </div>

                <div className="px-2" style={{ borderColor: "var(--theme-border)" }}>
                  <p
                    className="text-[10px] font-semibold tracking-[0.14em] uppercase sm:text-[11px]"
                    style={{ color: "var(--theme-muted)" }}
                  >
                    In Waiting
                  </p>
                  <p
                    className="mt-0.5 font-serif text-2xl font-bold tabular-nums sm:text-3xl"
                    style={{ color: "var(--theme-accent)" }}
                  >
                    {summary?.waitingCount ?? 0}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Bottom Subtle Tagline */}
        <footer className="pb-6 text-center md:pb-1">
          <HeartCaption showHearts={settings.show_floating_hearts}>
            Keep Your Phone Handy • We&apos;ll Summon You When It&apos;s Time
          </HeartCaption>
        </footer>

        {/* Discreet Corner Staff / Host Controls (hidden when moved to internal dashboard) */}
        {settings.show_kiosk_staff_button && (
          <StaffControlModal
            summary={summary}
            queueId={settings.id}
            onQueueMutated={async () => {
              await refresh(true);
            }}
          />
        )}
      </main>
    </RomanticFrame>
  );
}
