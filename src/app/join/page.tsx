"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Heart,
  Loader2,
  Phone,
  Ticket,
  User,
} from "lucide-react";
import { HeartCaption, RomanticFrame } from "@/components/RomanticFrame";
import { formatQueueNumber } from "@/lib/date";

export const TICKET_STORAGE_KEY = "tddup_ticket_id";

interface ExistingTicketHint {
  id: string;
  queueNumber: number;
}

export default function JoinQueuePage() {
  const router = useRouter();

  const [fullName, setFullName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    fullName?: string;
    phoneNumber?: string;
    general?: string;
  }>({});
  const [submitting, setSubmitting] = useState(false);
  const [existingTicket, setExistingTicket] =
    useState<ExistingTicketHint | null>(null);

  // Check if guest already holds an active ticket today so they can jump right back if needed
  useEffect(() => {
    const storedId = localStorage.getItem(TICKET_STORAGE_KEY);
    if (!storedId) return;

    let cancelled = false;
    fetch(`/api/queue/state?ticketId=${encodeURIComponent(storedId)}`, {
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (cancelled || !payload?.ticket) return;
        const t = payload.ticket;
        if (
          t.queue_date === payload.summary?.queueDate &&
          (t.status === "waiting" || t.status === "serving")
        ) {
          setExistingTicket({
            id: t.id,
            queueNumber: t.queue_number,
          });
        }
      })
      .catch(() => {
        // Non-blocking convenience check
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const validateInputs = () => {
    const nextErrors: { fullName?: string; phoneNumber?: string } = {};
    const trimmedName = fullName.trim().replace(/\s+/g, " ");
    const trimmedPhone = phoneNumber.trim();

    if (!trimmedName) {
      nextErrors.fullName = "Please tell us your name before joining.";
    } else if (trimmedName.length < 2) {
      nextErrors.fullName = "Please enter at least 2 characters for your name.";
    }

    const digitsOnly = trimmedPhone.replace(/\D/g, "");
    const validPhoneChars = /^[+\d\s().-]+$/.test(trimmedPhone);
    if (!trimmedPhone) {
      nextErrors.phoneNumber =
        "Please enter your mobile number so we can keep track of your spot.";
    } else if (
      !validPhoneChars ||
      digitsOnly.length < 7 ||
      digitsOnly.length > 15
    ) {
      nextErrors.phoneNumber =
        "Please enter a valid phone number (7 to 15 digits).";
    }

    setFieldErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateInputs()) return;

    setSubmitting(true);
    setFieldErrors({});

    try {
      const response = await fetch("/api/queue/join", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          fullName: fullName.trim(),
          phoneNumber: phoneNumber.trim(),
        }),
      });

      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload?.entry?.id) {
        if (payload.field === "fullName") {
          setFieldErrors({ fullName: payload.error });
        } else if (payload.field === "phoneNumber") {
          setFieldErrors({ phoneNumber: payload.error });
        } else {
          setFieldErrors({
            general:
              payload.error ||
              "Something went wrong while claiming your place. Please try again.",
          });
        }
        setSubmitting(false);
        return;
      }

      const ticketId: string = payload.entry.id;

      try {
        localStorage.setItem(TICKET_STORAGE_KEY, ticketId);
      } catch {
        // Private browsing fallback: URL parameter still carries ticketId
      }

      router.push(`/ticket?id=${encodeURIComponent(ticketId)}`);
    } catch {
      setFieldErrors({
        general:
          "Unable to reach the queue server. Please check your signal and try again.",
      });
      setSubmitting(false);
    }
  };

  return (
    <RomanticFrame variant="mobile">
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-10 sm:px-6">
        {/* Header */}
        <div className="mb-6 text-center">
          <HeartCaption>Photobooth Companion</HeartCaption>
          <h1 className="mt-2 font-script text-5xl leading-tight text-[#1D0D13] sm:text-6xl">
            Till Death Do Us Part
          </h1>
          <p className="mt-1.5 font-serif text-lg italic text-[#5B2E3C] sm:text-xl">
            Enter your details to claim your place...
          </p>
        </div>

        {/* Helpful Return Banner if guest already has an active ticket */}
        {existingTicket && (
          <Link
            href={`/ticket?id=${encodeURIComponent(existingTicket.id)}`}
            className="mb-4 flex items-center justify-between rounded-2xl border border-[#9E1B32]/25 bg-white/85 px-4 py-3 text-xs font-medium text-[#1D0D13] shadow-xs backdrop-blur-sm transition hover:border-[#9E1B32] hover:bg-white"
          >
            <span className="inline-flex items-center gap-2">
              <Ticket className="h-4 w-4 text-[#9E1B32]" />
              <span>
                You already hold active ticket{" "}
                <strong className="font-semibold text-[#9E1B32]">
                  #{formatQueueNumber(existingTicket.queueNumber)}
                </strong>
              </span>
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-[#9E1B32]">
              View <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>
        )}

        {/* Romantic Join Card */}
        <div className="romantic-card rounded-3xl p-6 sm:p-8">
          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            {fieldErrors.general && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-2xl border border-[#C92A42]/35 bg-[#FDE8EE] px-4 py-3 text-sm text-[#6E1022]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#C92A42]" />
                <span>{fieldErrors.general}</span>
              </div>
            )}

            {/* Full Name Input */}
            <div>
              <label
                htmlFor="fullName"
                className="mb-1.5 block text-xs font-semibold tracking-[0.14em] text-[#5B2E3C] uppercase"
              >
                Full Name
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#9E1B32]/65" />
                <input
                  id="fullName"
                  name="fullName"
                  type="text"
                  autoComplete="name"
                  placeholder="e.g. Morticia Addams"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (fieldErrors.fullName) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        fullName: undefined,
                      }));
                    }
                  }}
                  aria-invalid={Boolean(fieldErrors.fullName)}
                  aria-describedby={
                    fieldErrors.fullName ? "fullName-error" : undefined
                  }
                  className={`w-full rounded-2xl border bg-white py-3.5 pr-4 pl-10 text-base text-[#1D0D13] placeholder:text-[#6E4753]/45 outline-none transition ${
                    fieldErrors.fullName
                      ? "border-[#C92A42] ring-3 ring-[#C92A42]/15"
                      : "border-[#9E1B32]/20 focus:border-[#9E1B32] focus:ring-3 focus:ring-[#9E1B32]/15"
                  }`}
                />
              </div>
              {fieldErrors.fullName && (
                <p
                  id="fullName-error"
                  className="mt-1.5 text-xs font-medium text-[#C92A42]"
                >
                  {fieldErrors.fullName}
                </p>
              )}
            </div>

            {/* Phone Number Input */}
            <div>
              <label
                htmlFor="phoneNumber"
                className="mb-1.5 block text-xs font-semibold tracking-[0.14em] text-[#5B2E3C] uppercase"
              >
                Phone Number
              </label>
              <div className="relative">
                <Phone className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#9E1B32]/65" />
                <input
                  id="phoneNumber"
                  name="phoneNumber"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="e.g. +1 (555) 234-5678"
                  value={phoneNumber}
                  onChange={(e) => {
                    setPhoneNumber(e.target.value);
                    if (fieldErrors.phoneNumber) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        phoneNumber: undefined,
                      }));
                    }
                  }}
                  aria-invalid={Boolean(fieldErrors.phoneNumber)}
                  aria-describedby={
                    fieldErrors.phoneNumber ? "phoneNumber-error" : undefined
                  }
                  className={`w-full rounded-2xl border bg-white py-3.5 pr-4 pl-10 text-base text-[#1D0D13] placeholder:text-[#6E4753]/45 outline-none transition ${
                    fieldErrors.phoneNumber
                      ? "border-[#C92A42] ring-3 ring-[#C92A42]/15"
                      : "border-[#9E1B32]/20 focus:border-[#9E1B32] focus:ring-3 focus:ring-[#9E1B32]/15"
                  }`}
                />
              </div>
              {fieldErrors.phoneNumber ? (
                <p
                  id="phoneNumber-error"
                  className="mt-1.5 text-xs font-medium text-[#C92A42]"
                >
                  {fieldErrors.phoneNumber}
                </p>
              ) : (
                <p className="mt-1.5 text-[11px] text-[#6E4753]">
                  Used only for today&apos;s photobooth guest list.
                </p>
              )}
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={submitting}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#9E1B32] to-[#C92A42] px-6 py-4 text-base font-semibold text-white shadow-lg shadow-[#9E1B32]/25 transition hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-65"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  <span>Claiming Your Place...</span>
                </>
              ) : (
                <>
                  <Heart className="h-4 w-4 fill-current" />
                  <span>Join Queue</span>
                </>
              )}
            </button>
          </form>
        </div>

        <p className="mt-6 text-center text-xs text-[#6E4753]">
          Keep the next screen open to watch your live queue number update in
          real time.
        </p>
      </main>
    </RomanticFrame>
  );
}
