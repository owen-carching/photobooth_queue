import React from "react";

interface LoadingDisplayProps {
  variant?: "ipad" | "mobile";
  label?: string;
}

/**
 * Neutral, skeleton-style loading screen shown briefly while the server
 * streams live queue settings from Supabase. Avoids flashing default theme colors.
 */
export function LoadingDisplay({
  variant = "mobile",
  label = "Loading...",
}: LoadingDisplayProps) {
  if (variant === "ipad") {
    return (
      <div
        className="flex min-h-dvh w-full flex-col justify-between bg-gradient-to-br from-neutral-50 via-stone-50 to-neutral-100 px-5 py-6 sm:px-8 sm:py-7 lg:px-12 lg:py-8"
        aria-busy="true"
        aria-label={label}
      >
        {/* Top Header Skeleton */}
        <header className="mx-auto flex w-full max-w-2xl flex-col items-center gap-3 pt-2">
          <div className="h-10 w-64 animate-pulse rounded-xl bg-neutral-200/80 sm:h-12 sm:w-80" />
          <div className="h-4 w-48 animate-pulse rounded-lg bg-neutral-200/60" />
        </header>

        {/* Two-Column Split Skeleton */}
        <div className="mx-auto my-6 grid w-full max-w-7xl flex-1 grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-8">
          {/* Left Card (QR Placeholder) */}
          <div className="flex flex-col items-center justify-center rounded-3xl border border-neutral-200/80 bg-white/80 p-8 shadow-sm backdrop-blur-sm">
            <div className="mb-4 h-4 w-36 animate-pulse rounded-full bg-neutral-200/70" />
            <div className="mb-6 h-6 w-48 animate-pulse rounded-lg bg-neutral-200/80" />
            <div className="h-52 w-52 animate-pulse rounded-2xl bg-neutral-200/70 sm:h-60 sm:w-60" />
            <div className="mt-6 h-4 w-56 animate-pulse rounded-lg bg-neutral-200/60" />
          </div>

          {/* Right Card (Now Serving Placeholder) */}
          <div className="flex flex-col items-center justify-between rounded-3xl border border-neutral-200/80 bg-white/80 p-8 shadow-sm backdrop-blur-sm">
            <div className="h-7 w-32 animate-pulse rounded-full bg-neutral-200/70" />
            <div className="my-8 flex flex-col items-center gap-4">
              <div className="h-20 w-40 animate-pulse rounded-2xl bg-neutral-200/80" />
              <div className="h-5 w-44 animate-pulse rounded-lg bg-neutral-200/60" />
            </div>
            <div className="grid w-full grid-cols-3 gap-3 border-t border-neutral-200/60 pt-5">
              <div className="h-12 animate-pulse rounded-xl bg-neutral-200/60" />
              <div className="h-12 animate-pulse rounded-xl bg-neutral-200/60" />
              <div className="h-12 animate-pulse rounded-xl bg-neutral-200/60" />
            </div>
          </div>
        </div>

        {/* Subtle Status Indicator */}
        <footer className="flex items-center justify-center gap-2 pb-1 text-xs font-medium tracking-wide text-neutral-400">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-600" />
          <span>{label}</span>
        </footer>
      </div>
    );
  }

  return (
    <div
      className="flex min-h-dvh w-full flex-col items-center justify-center bg-gradient-to-br from-neutral-50 via-stone-50 to-neutral-100 px-5 py-10"
      aria-busy="true"
      aria-label={label}
    >
      <div className="w-full max-w-md space-y-6">
        {/* Header Skeleton */}
        <div className="flex flex-col items-center gap-2.5">
          <div className="h-8 w-52 animate-pulse rounded-xl bg-neutral-200/80" />
          <div className="h-4 w-40 animate-pulse rounded-lg bg-neutral-200/60" />
        </div>

        {/* Main Card Skeleton */}
        <div className="space-y-5 rounded-3xl border border-neutral-200/80 bg-white/85 p-7 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <div className="h-5 w-28 animate-pulse rounded-full bg-neutral-200/70" />
            <div className="h-5 w-16 animate-pulse rounded-full bg-neutral-200/60" />
          </div>
          <div className="space-y-3 pt-2">
            <div className="h-11 w-full animate-pulse rounded-xl bg-neutral-200/70" />
            <div className="h-11 w-full animate-pulse rounded-xl bg-neutral-200/70" />
          </div>
          <div className="h-12 w-full animate-pulse rounded-xl bg-neutral-300/70" />
        </div>

        {/* Subtle Status Indicator */}
        <div className="flex items-center justify-center gap-2 text-xs font-medium tracking-wide text-neutral-400">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-600" />
          <span>{label}</span>
        </div>
      </div>
    </div>
  );
}
