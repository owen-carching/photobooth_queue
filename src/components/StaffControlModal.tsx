"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  KeyRound,
  Loader2,
  Lock,
  RotateCcw,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import { formatQueueNumber } from "@/lib/date";
import type { QueueSummary } from "@/types/queue";

interface StaffControlModalProps {
  summary: QueueSummary | null;
  queueId?: string;
  onQueueMutated: () => Promise<void>;
}

const SESSION_PIN_KEY = "tddup_staff_pin_session";

export function StaffControlModal({
  summary,
  queueId,
  onQueueMutated,
}: StaffControlModalProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [savedPin, setSavedPin] = useState("");
  const [verifyingPin, setVerifyingPin] = useState(false);

  const [callingNext, setCallingNext] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const pinRequired = summary?.pinRequired ?? false;
  const isUnlocked = !pinRequired || savedPin.length > 0;

  const openModal = () => {
    setFeedback(null);
    setConfirmingReset(false);
    try {
      const existing = sessionStorage.getItem(SESSION_PIN_KEY) ?? "";
      setSavedPin(existing);
    } catch {
      // Ignore storage access errors
    }
    setIsOpen(true);
  };

  const closeModal = () => {
    setIsOpen(false);
    setConfirmingReset(false);
    setFeedback(null);
  };

  const handleLockSession = () => {
    try {
      sessionStorage.removeItem(SESSION_PIN_KEY);
    } catch {
      // Ignore storage errors
    }
    setSavedPin("");
    setPinInput("");
    setFeedback(null);
  };

  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinInput.trim()) {
      setFeedback({ type: "error", message: "Please enter the Staff PIN." });
      return;
    }

    setVerifyingPin(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/staff/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: pinInput.trim() }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.ok) {
        setFeedback({
          type: "error",
          message: data.error || "Incorrect PIN. Please try again.",
        });
        return;
      }

      try {
        sessionStorage.setItem(SESSION_PIN_KEY, pinInput.trim());
      } catch {
        // Ignore storage errors
      }
      setSavedPin(pinInput.trim());
      setPinInput("");
    } catch {
      setFeedback({
        type: "error",
        message: "Unable to verify PIN. Check your connection.",
      });
    } finally {
      setVerifyingPin(false);
    }
  };

  const handleCallNext = async () => {
    setCallingNext(true);
    setFeedback(null);
    setConfirmingReset(false);
    try {
      const res = await fetch("/api/queue/next", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-staff-pin": savedPin,
        },
        body: JSON.stringify({ queueId }),
      });
      const payload = await res.json().catch(() => ({}));

      if (res.status === 401) {
        handleLockSession();
        setFeedback({
          type: "error",
          message: "Session expired or PIN changed. Please re-enter PIN.",
        });
        return;
      }

      if (!res.ok) {
        throw new Error(payload.error || "Failed to advance queue.");
      }

      await onQueueMutated();

      if (payload.nowServing) {
        setFeedback({
          type: "success",
          message: `Now serving #${formatQueueNumber(
            payload.nowServing.queue_number
          )} (${payload.nowServing.full_name}).`,
        });
      } else {
        setFeedback({
          type: "success",
          message:
            "Previous guest marked done. No guests are currently waiting.",
        });
      }
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error ? err.message : "Could not call next number.",
      });
    } finally {
      setCallingNext(false);
    }
  };

  const handleExportCsv = async () => {
    setExportingCsv(true);
    setFeedback(null);
    try {
      const exportUrl = queueId
        ? `/api/queue/export?queueId=${encodeURIComponent(queueId)}`
        : "/api/queue/export";
      const res = await fetch(exportUrl, {
        method: "GET",
        headers: {
          "x-staff-pin": savedPin,
        },
      });

      if (res.status === 401) {
        handleLockSession();
        setFeedback({
          type: "error",
          message: "Valid Staff PIN required to export guest list.",
        });
        return;
      }

      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        throw new Error(payload.error || "Failed to generate CSV.");
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      const dateLabel = summary?.queueDate || "today";
      link.href = url;
      link.download = `till-death-queue-${dateLabel}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      setFeedback({
        type: "success",
        message: `Downloaded CSV for ${dateLabel}.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "CSV export failed.",
      });
    } finally {
      setExportingCsv(false);
    }
  };

  const handleResetQueue = async () => {
    setResetting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/queue/reset", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-staff-pin": savedPin,
        },
        body: JSON.stringify({ confirm: "RESET", queueId }),
      });

      const payload = await res.json().catch(() => ({}));

      if (res.status === 401) {
        handleLockSession();
        setFeedback({
          type: "error",
          message: "Valid Staff PIN required to reset counter.",
        });
        return;
      }

      if (!res.ok) {
        throw new Error(payload.error || "Failed to reset counter.");
      }

      setConfirmingReset(false);
      await onQueueMutated();
      setFeedback({
        type: "success",
        message: "Queue counter reset! The next guest to join will receive #001.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Queue reset failed.",
      });
    } finally {
      setResetting(false);
    }
  };

  return (
    <>
      {/* Discreet Corner Staff / Host Trigger */}
      <button
        type="button"
        onClick={openModal}
        aria-label="Open Staff and Host Queue Controls"
        className="fixed right-4 bottom-4 z-30 inline-flex items-center gap-1.5 rounded-full border border-[#9E1B32]/20 bg-white/65 px-3.5 py-1.5 text-xs font-medium text-[#6E4753] shadow-sm backdrop-blur-md transition hover:border-[#9E1B32]/45 hover:bg-white/95 hover:text-[#9E1B32]"
      >
        <Lock className="h-3.5 w-3.5" />
        <span>Staff / Host</span>
      </button>

      {/* Modal Overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1D0D13]/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="staff-modal-title"
        >
          <div className="romantic-card relative w-full max-w-lg rounded-3xl p-6 sm:p-7">
            {/* Close button */}
            <button
              type="button"
              onClick={closeModal}
              aria-label="Close Staff Controls"
              className="absolute top-5 right-5 rounded-full p-2 text-[#6E4753] transition hover:bg-[#9E1B32]/10 hover:text-[#9E1B32]"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="mb-5 pr-8">
              <p className="text-[11px] font-semibold tracking-[0.2em] text-[#9E1B32] uppercase">
                Host Console
              </p>
              <h2
                id="staff-modal-title"
                className="font-serif text-2xl font-semibold text-[#1D0D13] sm:text-3xl"
              >
                Photobooth Queue Controls
              </h2>
              {summary?.storageMode === "local-memory" && (
                <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-900">
                  Local Preview Mode — Add Supabase keys in .env.local for live
                  cloud sync
                </p>
              )}
            </div>

            {feedback && (
              <div
                className={`mb-5 flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm ${
                  feedback.type === "success"
                    ? "border-emerald-700/20 bg-emerald-50/90 text-emerald-950"
                    : "border-[#C92A42]/30 bg-[#FDE8EE] text-[#6E1022]"
                }`}
              >
                {feedback.type === "success" ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#C92A42]" />
                )}
                <span>{feedback.message}</span>
              </div>
            )}

            {/* Step 1: PIN Lock Gate (if STAFF_PIN is configured) */}
            {!isUnlocked ? (
              <form onSubmit={handleVerifyPin} className="space-y-4">
                <p className="text-sm text-[#6E4753]">
                  Enter the Staff PIN to unlock queue controls for this iPad
                  session.
                </p>
                <div>
                  <label
                    htmlFor="staff-pin-input"
                    className="mb-1.5 block text-xs font-semibold tracking-wider text-[#6E4753] uppercase"
                  >
                    Staff PIN
                  </label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#9E1B32]/65" />
                    <input
                      id="staff-pin-input"
                      type="password"
                      inputMode="numeric"
                      autoFocus
                      value={pinInput}
                      onChange={(e) => setPinInput(e.target.value)}
                      placeholder="••••"
                      className="w-full rounded-xl border border-[#9E1B32]/25 bg-white px-10 py-3 text-base tracking-widest text-[#1D0D13] outline-none transition focus:border-[#9E1B32] focus:ring-3 focus:ring-[#9E1B32]/15"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={verifyingPin}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#9E1B32] to-[#C92A42] px-5 py-3.5 text-sm font-semibold text-white shadow-md transition hover:brightness-105 disabled:opacity-60"
                >
                  {verifyingPin ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Verifying...
                    </>
                  ) : (
                    <>
                      <Lock className="h-4 w-4" />
                      Unlock Controls
                    </>
                  )}
                </button>
              </form>
            ) : (
              /* Step 2: Unlocked Host Controls */
              <div className="space-y-5">
                {/* Live Queue Snapshot */}
                <div className="grid grid-cols-3 gap-2.5 rounded-2xl border border-[#9E1B32]/15 bg-[#FDE8EE]/65 p-3.5 text-center">
                  <div>
                    <p className="text-[10px] font-semibold tracking-wider text-[#6E4753] uppercase">
                      Serving
                    </p>
                    <p className="mt-0.5 font-serif text-2xl font-bold text-[#9E1B32] tabular-nums">
                      {summary?.currentlyServing
                        ? `#${formatQueueNumber(summary.currentlyServing)}`
                        : "—"}
                    </p>
                    {summary?.currentlyServingName && (
                      <p className="truncate text-[11px] text-[#6E4753]">
                        {summary.currentlyServingName}
                      </p>
                    )}
                  </div>
                  <div className="border-x border-[#9E1B32]/12 px-2">
                    <p className="text-[10px] font-semibold tracking-wider text-[#6E4753] uppercase">
                      Waiting
                    </p>
                    <p className="mt-0.5 font-serif text-2xl font-bold text-[#1D0D13] tabular-nums">
                      {summary?.waitingCount ?? 0}
                    </p>
                    <p className="text-[11px] text-[#6E4753]">
                      {summary?.nextWaitingNumber
                        ? `Next: #${formatQueueNumber(summary.nextWaitingNumber)}`
                        : "Line clear"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold tracking-wider text-[#6E4753] uppercase">
                      Joined Today
                    </p>
                    <p className="mt-0.5 font-serif text-2xl font-bold text-[#1D0D13] tabular-nums">
                      {summary?.totalJoinedToday ?? 0}
                    </p>
                    <p className="text-[11px] text-[#6E4753]">
                      {summary?.doneCount ?? 0} done
                    </p>
                  </div>
                </div>

                {/* Primary CTA: Call Next Number */}
                <button
                  type="button"
                  onClick={handleCallNext}
                  disabled={
                    callingNext ||
                    ((summary?.waitingCount ?? 0) === 0 &&
                      !summary?.currentlyServing)
                  }
                  className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-[#9E1B32] to-[#C92A42] px-5 py-4 text-base font-semibold text-white shadow-lg shadow-[#9E1B32]/25 transition hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {callingNext ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" />
                      Updating Queue...
                    </>
                  ) : summary?.nextWaitingNumber ? (
                    <>
                      <UserCheck className="h-5 w-5" />
                      Call Next Number (#
                      {formatQueueNumber(summary.nextWaitingNumber)})
                    </>
                  ) : summary?.currentlyServing ? (
                    <>
                      <Sparkles className="h-5 w-5" />
                      Mark Current (#
                      {formatQueueNumber(summary.currentlyServing)}) Done
                    </>
                  ) : (
                    <>
                      <UserCheck className="h-5 w-5" />
                      No Guests Waiting Yet
                    </>
                  )}
                </button>

                {/* Secondary Actions: CSV Export & Safe Reset */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    disabled={exportingCsv}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#9E1B32]/25 bg-white px-4 py-3 text-sm font-semibold text-[#1D0D13] transition hover:border-[#9E1B32] hover:bg-[#FFF5F8] disabled:opacity-55"
                  >
                    {exportingCsv ? (
                      <Loader2 className="h-4 w-4 animate-spin text-[#9E1B32]" />
                    ) : (
                      <Download className="h-4 w-4 text-[#9E1B32]" />
                    )}
                    Export Today&apos;s CSV
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setFeedback(null);
                      setConfirmingReset((prev) => !prev);
                    }}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#9E1B32]/25 bg-white px-4 py-3 text-sm font-semibold text-[#9E1B32] transition hover:border-[#C92A42] hover:bg-[#FDE8EE]/60"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Start New Day / Reset
                  </button>
                </div>

                {/* Safe Reset Confirmation Drawer */}
                {confirmingReset && (
                  <div className="rounded-2xl border border-[#C92A42]/35 bg-[#FDE8EE]/90 p-4">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#C92A42]" />
                      <div className="text-xs leading-relaxed text-[#6E1022]">
                        <p className="font-semibold text-sm">
                          Reset today&apos;s counter back to #001?
                        </p>
                        <p className="mt-1">
                          This clears today&apos;s ({summary?.queueDate}) entries
                          so numbering starts fresh at{" "}
                          <strong className="font-semibold">#001</strong>. Export
                          today&apos;s CSV first if you need to archive guest
                          details.
                        </p>
                      </div>
                    </div>
                    <div className="mt-3.5 flex items-center justify-end gap-2.5">
                      <button
                        type="button"
                        onClick={() => setConfirmingReset(false)}
                        disabled={resetting}
                        className="rounded-lg border border-[#9E1B32]/20 bg-white px-3.5 py-2 text-xs font-semibold text-[#6E4753] hover:bg-neutral-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleResetQueue}
                        disabled={resetting}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#9E1B32] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#C92A42] disabled:opacity-60"
                      >
                        {resetting ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Resetting...
                          </>
                        ) : (
                          "Yes, Reset Counter"
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {/* Footer Info + Lock Button */}
                <div className="flex items-center justify-between border-t border-[#9E1B32]/12 pt-3 text-xs text-[#6E4753]">
                  <span>Queue Date: {summary?.queueDate ?? "—"}</span>
                  {pinRequired && (
                    <button
                      type="button"
                      onClick={handleLockSession}
                      className="font-medium text-[#9E1B32] underline-offset-2 hover:underline"
                    >
                      Lock Panel
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
