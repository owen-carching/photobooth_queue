"use client";

import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Camera,
  Heart,
  Loader2,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  Sparkles,
  Ticket,
  User,
  Users,
} from "lucide-react";
import { HeartCaption, RomanticFrame } from "@/components/RomanticFrame";
import { useQueueRealtime } from "@/hooks/useQueueRealtime";
import {
  DEFAULT_QUEUE_SETTINGS,
  getTitleFontClass,
} from "@/lib/theme-presets";
import type {
  QueueSettings,
  QueueSummary,
  TicketStateResponse,
} from "@/types/queue";

export const TICKET_STORAGE_KEY = "tddup_ticket_id";
const GROUP_RELATIONS = ["Couple", "Friends", "Family", "Colleagues", "Other"] as const;
const emptySubscribe = () => () => {};

function renderJoinButtonIcon(iconName: string): React.ReactNode {
  const key = iconName.trim().toLowerCase();
  switch (key) {
    case "none":
      return null;
    case "sparkles":
      return <Sparkles className="h-4 w-4" />;
    case "camera":
      return <Camera className="h-4 w-4" />;
    case "ticket":
      return <Ticket className="h-4 w-4" />;
    case "arrow-right":
      return <ArrowRight className="h-4 w-4" />;
    case "heart":
    case "":
      return <Heart className="h-4 w-4 fill-current" />;
    default:
      return <span aria-hidden="true">{iconName.trim()}</span>;
  }
}

export function JoinQueueClient({
  initialSettings,
  initialSummary,
}: {
  initialSettings: QueueSettings;
  initialSummary: QueueSummary;
}) {
  const router = useRouter();

  const [fullName, setFullName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [email, setEmail] = useState("");
  const [partyMode, setPartyMode] = useState<"individual" | "group">(
    initialSettings.queue_mode === "group" ? "group" : "individual"
  );
  const [partySize, setPartySize] = useState<number>(2);
  const [groupRelation, setGroupRelation] = useState<string>("Couple");
  const [fieldErrors, setFieldErrors] = useState<{
    fullName?: string;
    phoneNumber?: string;
    email?: string;
    partySize?: string;
    groupRelation?: string;
    general?: string;
  }>({});
  const [submitting, setSubmitting] = useState(false);

  const ticketStorageKey =
    initialSettings.id && initialSettings.id !== "default"
      ? `${TICKET_STORAGE_KEY}_${initialSettings.id}`
      : TICKET_STORAGE_KEY;

  const storedTicketId = useSyncExternalStore(
    emptySubscribe,
    () => {
      try {
        return localStorage.getItem(ticketStorageKey);
      } catch {
        return null;
      }
    },
    () => null
  );

  const initialData = useMemo<TicketStateResponse>(
    () => ({
      summary: initialSummary,
      settings: initialSettings,
      ticket: null,
      peopleAhead: 0,
      estimatedWaitMinutes: 0,
      isYourTurn: false,
    }),
    [initialSettings, initialSummary]
  );

  const { data, loading: loadingState, refresh } = useQueueRealtime({
    ticketId: storedTicketId,
    queueId: initialSettings.id,
    queueSlug: initialSettings.slug,
    pollIntervalMs: 30000,
    initialData,
  });

  const settings = data?.settings ?? initialSettings ?? DEFAULT_QUEUE_SETTINGS;
  const summary = data?.summary ?? initialSummary ?? null;

  useEffect(() => {
    const t = data?.ticket;
    if (
      t &&
      (!t.queue_id || t.queue_id === settings.id) &&
      summary?.queueDate &&
      t.queue_date === summary.queueDate &&
      (t.status === "waiting" || t.status === "serving")
    ) {
      router.replace(`/ticket?id=${encodeURIComponent(t.id)}`);
    }
  }, [data?.ticket, settings.id, summary?.queueDate, router]);

  const validateInputs = () => {
    const nextErrors: {
      fullName?: string;
      phoneNumber?: string;
      email?: string;
    } = {};

    const trimmedName = fullName.trim().replace(/\s+/g, " ");
    const trimmedPhone = phoneNumber.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      nextErrors.fullName = "Please tell us your name before joining.";
    } else if (trimmedName.length < 2) {
      nextErrors.fullName = "Please enter at least 2 characters for your name.";
    }

    if (settings.phone_requirement !== "hidden") {
      if (settings.phone_requirement === "required" && !trimmedPhone) {
        nextErrors.phoneNumber =
          "Please enter your mobile number so we can keep track of your spot.";
      } else if (trimmedPhone) {
        const digitsOnly = trimmedPhone.replace(/\D/g, "");
        const validPhoneChars = /^[+\d\s().-]+$/.test(trimmedPhone);
        if (
          !validPhoneChars ||
          digitsOnly.length < 7 ||
          digitsOnly.length > 15
        ) {
          nextErrors.phoneNumber =
            "Please enter a valid phone number (7 to 15 digits).";
        }
      }
    }

    if (settings.email_requirement !== "hidden") {
      if (settings.email_requirement === "required" && !trimmedEmail) {
        nextErrors.email = "Please enter your email address.";
      } else if (
        trimmedEmail &&
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)
      ) {
        nextErrors.email = "Please enter a valid email address.";
      }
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
          phoneNumber:
            settings.phone_requirement === "hidden" ? "" : phoneNumber.trim(),
          email: settings.email_requirement === "hidden" ? "" : email.trim(),
          partySize:
            settings.queue_mode === "individual"
              ? 1
              : settings.queue_mode === "group" || partyMode === "group"
                ? partySize
                : 1,
          groupRelation:
            settings.queue_mode === "individual"
              ? null
              : settings.queue_mode === "group" || partyMode === "group"
                ? groupRelation
                : null,
          queueId: settings.id,
          slug: settings.slug,
        }),
      });

      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload?.entry?.id) {
        if (payload.field === "fullName") {
          setFieldErrors({ fullName: payload.error });
        } else if (payload.field === "phoneNumber") {
          setFieldErrors({ phoneNumber: payload.error });
        } else if (payload.field === "email") {
          setFieldErrors({ email: payload.error });
        } else if (payload.field === "partySize") {
          setFieldErrors({ partySize: payload.error });
        } else if (payload.field === "groupRelation") {
          setFieldErrors({ groupRelation: payload.error });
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
        localStorage.setItem(ticketStorageKey, ticketId);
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

  const titleFontClass = getTitleFontClass(settings.font_preset);
  const titleSizeClass =
    settings.font_preset === "romantic"
      ? "text-5xl sm:text-6xl"
      : "text-3xl sm:text-4xl";

  return (
    <RomanticFrame variant="mobile" settings={settings}>
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-10 sm:px-6">
        {/* Header */}
        <div className="mb-6 text-center">
          {settings.logo_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={settings.logo_url}
              alt={settings.event_title}
              className="mx-auto mb-2.5 max-h-12 w-auto object-contain"
            />
          )}
          {settings.join_eyebrow_text && (
            <HeartCaption
              showHearts={settings.show_floating_hearts}
              icon={settings.join_eyebrow_icon}
            >
              {settings.join_eyebrow_text}
            </HeartCaption>
          )}
          <h1
            className={`mt-2 ${titleFontClass} ${titleSizeClass} leading-tight`}
            style={{ color: "var(--theme-text)" }}
          >
            {settings.event_title}
          </h1>
          <p
            className="mt-1.5 font-serif text-lg italic sm:text-xl"
            style={{ color: "var(--theme-muted)" }}
          >
            {settings.join_subtitle}
          </p>
        </div>

        {/* Loading skeleton */}
        {loadingState ? (
          <div className="romantic-card flex flex-col items-center justify-center rounded-3xl p-10 text-center">
            <Loader2
              className="h-8 w-8 animate-spin"
              style={{ color: "var(--theme-accent)" }}
            />
            <p
              className="mt-3 font-serif text-lg italic"
              style={{ color: "var(--theme-muted)" }}
            >
              Checking queue availability...
            </p>
          </div>
        ) : !settings.is_open ? (
          /* Queue Closed State */
          <div className="romantic-card rounded-3xl p-7 text-center">
            <div
              className="mx-auto flex h-12 w-12 items-center justify-center rounded-full"
              style={{
                backgroundColor: "var(--theme-soft-tile)",
                color: "var(--theme-accent)",
              }}
            >
              <Lock className="h-6 w-6" />
            </div>
            <h2
              className="mt-4 font-serif text-2xl font-semibold"
              style={{ color: "var(--theme-text)" }}
            >
              Sign-Ups Closed
            </h2>
            <p
              className="mt-2 text-sm leading-relaxed"
              style={{ color: "var(--theme-muted)" }}
            >
              {settings.closed_message}
            </p>
            <button
              type="button"
              onClick={() => {
                void refresh(false);
              }}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl border px-5 py-3 text-sm font-semibold transition hover:opacity-85"
              style={{
                borderColor: "var(--theme-border)",
                color: "var(--theme-accent)",
              }}
            >
              <RefreshCw className="h-4 w-4" />
              <span>Check Again</span>
            </button>
          </div>
        ) : (
          /* Active Join Form */
          <div className="space-y-4">
            {settings.is_paused && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-xs font-medium shadow-xs"
                style={{
                  backgroundColor: "var(--theme-card-bg)",
                  borderColor: "var(--theme-accent)",
                  color: "var(--theme-accent)",
                }}
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{settings.pause_message}</span>
              </div>
            )}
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
                    className="mb-1.5 block text-xs font-semibold tracking-[0.14em] uppercase"
                    style={{ color: "var(--theme-muted)" }}
                  >
                    Full Name
                  </label>
                  <div className="relative">
                    <User
                      className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 opacity-70"
                      style={{ color: "var(--theme-accent)" }}
                    />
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
                      style={{
                        backgroundColor: "var(--theme-input-bg)",
                        color: "var(--theme-text)",
                        borderColor: fieldErrors.fullName
                          ? "#C92A42"
                          : "var(--theme-border)",
                      }}
                      className="w-full rounded-2xl border py-3.5 pr-4 pl-10 text-base placeholder:opacity-45 outline-none transition"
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

                {/* Dynamic Phone Number Input */}
                {settings.phone_requirement !== "hidden" && (
                  <div>
                    <label
                      htmlFor="phoneNumber"
                      className="mb-1.5 block text-xs font-semibold tracking-[0.14em] uppercase"
                      style={{ color: "var(--theme-muted)" }}
                    >
                      Phone Number{" "}
                      {settings.phone_requirement === "optional" && (
                        <span className="font-normal normal-case opacity-75">
                          (Optional)
                        </span>
                      )}
                    </label>
                    <div className="relative">
                      <Phone
                        className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 opacity-70"
                        style={{ color: "var(--theme-accent)" }}
                      />
                      <input
                        id="phoneNumber"
                        name="phoneNumber"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        placeholder="e.g. 012-345 6789"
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
                          fieldErrors.phoneNumber
                            ? "phoneNumber-error"
                            : undefined
                        }
                        style={{
                          backgroundColor: "var(--theme-input-bg)",
                          color: "var(--theme-text)",
                          borderColor: fieldErrors.phoneNumber
                            ? "#C92A42"
                            : "var(--theme-border)",
                        }}
                        className="w-full rounded-2xl border py-3.5 pr-4 pl-10 text-base placeholder:opacity-45 outline-none transition"
                      />
                    </div>
                    {fieldErrors.phoneNumber && (
                      <p
                        id="phoneNumber-error"
                        className="mt-1.5 text-xs font-medium text-[#C92A42]"
                      >
                        {fieldErrors.phoneNumber}
                      </p>
                    )}
                  </div>
                )}

                {/* Dynamic Email Input */}
                {settings.email_requirement !== "hidden" && (
                  <div>
                    <label
                      htmlFor="email"
                      className="mb-1.5 block text-xs font-semibold tracking-[0.14em] uppercase"
                      style={{ color: "var(--theme-muted)" }}
                    >
                      Email Address{" "}
                      {settings.email_requirement === "optional" && (
                        <span className="font-normal normal-case opacity-75">
                          (Optional)
                        </span>
                      )}
                    </label>
                    <div className="relative">
                      <Mail
                        className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 opacity-70"
                        style={{ color: "var(--theme-accent)" }}
                      />
                      <input
                        id="email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        placeholder="e.g. guest@example.com"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (fieldErrors.email) {
                            setFieldErrors((prev) => ({
                              ...prev,
                              email: undefined,
                            }));
                          }
                        }}
                        aria-invalid={Boolean(fieldErrors.email)}
                        aria-describedby={
                          fieldErrors.email ? "email-error" : undefined
                        }
                        style={{
                          backgroundColor: "var(--theme-input-bg)",
                          color: "var(--theme-text)",
                          borderColor: fieldErrors.email
                            ? "#C92A42"
                            : "var(--theme-border)",
                        }}
                        className="w-full rounded-2xl border py-3.5 pr-4 pl-10 text-base placeholder:opacity-45 outline-none transition"
                      />
                    </div>
                    {fieldErrors.email && (
                      <p
                        id="email-error"
                        className="mt-1.5 text-xs font-medium text-[#C92A42]"
                      >
                        {fieldErrors.email}
                      </p>
                    )}
                  </div>
                )}

                {/* Dynamic Individual / Group Mode */}
                {settings.queue_mode !== "individual" && (
                  <div className="space-y-4">
                    {settings.queue_mode === "both" && (
                      <div>
                        <span
                          className="mb-1.5 block text-xs font-semibold tracking-[0.14em] uppercase"
                          style={{ color: "var(--theme-muted)" }}
                        >
                          Session Type
                        </span>
                        <div className="grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              setPartyMode("individual");
                              setFieldErrors((prev) => ({
                                ...prev,
                                partySize: undefined,
                                groupRelation: undefined,
                              }));
                            }}
                            style={{
                              backgroundColor:
                                partyMode === "individual"
                                  ? "var(--theme-soft-tile)"
                                  : "var(--theme-input-bg)",
                              borderColor:
                                partyMode === "individual"
                                  ? "var(--theme-accent)"
                                  : "var(--theme-border)",
                              color:
                                partyMode === "individual"
                                  ? "var(--theme-accent)"
                                  : "var(--theme-text)",
                            }}
                            className="flex items-center justify-center gap-2 rounded-2xl border px-3 py-3 text-sm font-semibold transition"
                          >
                            <User className="h-4 w-4" />
                            <span>Individual (1)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPartyMode("group");
                              if (partySize < 2) setPartySize(2);
                            }}
                            style={{
                              backgroundColor:
                                partyMode === "group"
                                  ? "var(--theme-soft-tile)"
                                  : "var(--theme-input-bg)",
                              borderColor:
                                partyMode === "group"
                                  ? "var(--theme-accent)"
                                  : "var(--theme-border)",
                              color:
                                partyMode === "group"
                                  ? "var(--theme-accent)"
                                  : "var(--theme-text)",
                            }}
                            className="flex items-center justify-center gap-2 rounded-2xl border px-3 py-3 text-sm font-semibold transition"
                          >
                            <Users className="h-4 w-4" />
                            <span>Group (2+)</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {(settings.queue_mode === "group" ||
                      partyMode === "group") && (
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="partySize"
                            className="mb-1.5 block text-xs font-semibold tracking-[0.14em] uppercase"
                            style={{ color: "var(--theme-muted)" }}
                          >
                            Group Size (2–10)
                          </label>
                          <select
                            id="partySize"
                            value={partySize}
                            onChange={(e) => {
                              setPartySize(Number(e.target.value));
                              if (fieldErrors.partySize) {
                                setFieldErrors((prev) => ({
                                  ...prev,
                                  partySize: undefined,
                                }));
                              }
                            }}
                            style={{
                              backgroundColor: "var(--theme-input-bg)",
                              color: "var(--theme-text)",
                              borderColor: fieldErrors.partySize
                                ? "#C92A42"
                                : "var(--theme-border)",
                            }}
                            className="w-full rounded-2xl border px-4 py-3.5 text-base outline-none transition"
                          >
                            {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                              <option key={num} value={num}>
                                {num} people
                              </option>
                            ))}
                          </select>
                          {fieldErrors.partySize && (
                            <p className="mt-1.5 text-xs font-medium text-[#C92A42]">
                              {fieldErrors.partySize}
                            </p>
                          )}
                        </div>

                        <div>
                          <label
                            htmlFor="groupRelation"
                            className="mb-1.5 block text-xs font-semibold tracking-[0.14em] uppercase"
                            style={{ color: "var(--theme-muted)" }}
                          >
                            Group Relation
                          </label>
                          <select
                            id="groupRelation"
                            value={groupRelation}
                            onChange={(e) => {
                              setGroupRelation(e.target.value);
                              if (fieldErrors.groupRelation) {
                                setFieldErrors((prev) => ({
                                  ...prev,
                                  groupRelation: undefined,
                                }));
                              }
                            }}
                            style={{
                              backgroundColor: "var(--theme-input-bg)",
                              color: "var(--theme-text)",
                              borderColor: fieldErrors.groupRelation
                                ? "#C92A42"
                                : "var(--theme-border)",
                            }}
                            className="w-full rounded-2xl border px-4 py-3.5 text-base outline-none transition"
                          >
                            {GROUP_RELATIONS.map((rel) => (
                              <option key={rel} value={rel}>
                                {rel}
                              </option>
                            ))}
                          </select>
                          {fieldErrors.groupRelation && (
                            <p className="mt-1.5 text-xs font-medium text-[#C92A42]">
                              {fieldErrors.groupRelation}
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={submitting}
                  className="theme-btn-primary mt-2 flex w-full items-center justify-center gap-2 rounded-2xl px-6 py-4 text-base font-semibold text-white shadow-lg transition hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-65"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" />
                      <span>Claiming Your Place...</span>
                    </>
                  ) : (
                    <>
                      {renderJoinButtonIcon(settings.join_button_icon)}
                      <span>{settings.join_button_text}</span>
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>
        )}
      </main>
    </RomanticFrame>
  );
}
