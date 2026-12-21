import { NextRequest, NextResponse } from "next/server";
import {
  getQueueSettings,
  joinQueue,
  QueueRuleError,
} from "@/lib/queue-service";

/**
 * Validates guest details against live `queue_settings` (open/closed, capacity,
 * required vs optional phone/email) and issues today's next sequential `queue_number`.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Please enter your details to join the queue." },
        { status: 400 }
      );
    }

    const queueId =
      (typeof body.queueId === "string" && body.queueId.trim()) ||
      (typeof body.queue_id === "string" && body.queue_id.trim()) ||
      request.nextUrl.searchParams.get("queueId")?.trim() ||
      null;
    const slug =
      (typeof body.slug === "string" && body.slug.trim()) ||
      (typeof body.queueSlug === "string" && body.queueSlug.trim()) ||
      (typeof body.queue === "string" && body.queue.trim()) ||
      request.nextUrl.searchParams.get("queue")?.trim() ||
      request.nextUrl.searchParams.get("slug")?.trim() ||
      request.nextUrl.searchParams.get("queueSlug")?.trim() ||
      null;

    const settings = await getQueueSettings({ queueId, slug });
    if (!settings.is_open) {
      return NextResponse.json(
        { error: settings.closed_message },
        { status: 403 }
      );
    }

    const rawName = typeof body.fullName === "string" ? body.fullName : "";
    const rawPhone =
      typeof body.phoneNumber === "string" ? body.phoneNumber : "";
    const rawEmail = typeof body.email === "string" ? body.email : "";

    const fullName = rawName.trim().replace(/\s+/g, " ");
    const phoneNumber = rawPhone.trim();
    const email = rawEmail.trim();

    if (fullName.length < 2) {
      return NextResponse.json(
        {
          field: "fullName",
          error: "Please enter your full name (at least 2 characters).",
        },
        { status: 400 }
      );
    }

    if (fullName.length > 80) {
      return NextResponse.json(
        {
          field: "fullName",
          error: "Name is a little too long (maximum 80 characters).",
        },
        { status: 400 }
      );
    }

    // Dynamic phone validation based on queue_settings.phone_requirement
    if (settings.phone_requirement !== "hidden") {
      if (settings.phone_requirement === "required" && !phoneNumber) {
        return NextResponse.json(
          {
            field: "phoneNumber",
            error: "Please enter your mobile number to claim your spot.",
          },
          { status: 400 }
        );
      }

      if (phoneNumber) {
        const digitsOnly = phoneNumber.replace(/\D/g, "");
        const validChars = /^[+\d\s().-]+$/.test(phoneNumber);
        if (!validChars || digitsOnly.length < 7 || digitsOnly.length > 15) {
          return NextResponse.json(
            {
              field: "phoneNumber",
              error: "Please enter a valid mobile number (7 to 15 digits).",
            },
            { status: 400 }
          );
        }
      }
    }

    // Dynamic email validation based on queue_settings.email_requirement
    if (settings.email_requirement !== "hidden") {
      if (settings.email_requirement === "required" && !email) {
        return NextResponse.json(
          {
            field: "email",
            error: "Please enter your email address.",
          },
          { status: 400 }
        );
      }

      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return NextResponse.json(
          {
            field: "email",
            error: "Please enter a valid email address.",
          },
          { status: 400 }
        );
      }
    }

    // Dynamic Individual / Group mode validation based on queue_settings.queue_mode
    const ALLOWED_RELATIONS = new Set([
      "Couple",
      "Friends",
      "Family",
      "Colleagues",
      "Other",
    ]);

    let partySize = 1;
    let groupRelation: string | null = null;

    if (settings.queue_mode === "individual") {
      partySize = 1;
      groupRelation = null;
    } else {
      const rawPartySize = Number(
        body.partySize ?? body.party_size ?? (settings.queue_mode === "group" ? 2 : 1)
      );
      const rawRelation =
        typeof (body.groupRelation ?? body.group_relation) === "string"
          ? String(body.groupRelation ?? body.group_relation).trim()
          : "";

      if (settings.queue_mode === "group" || rawPartySize > 1) {
        if (
          !Number.isFinite(rawPartySize) ||
          rawPartySize < 2 ||
          rawPartySize > 10
        ) {
          return NextResponse.json(
            {
              field: "partySize",
              error: "Please choose a group size between 2 and 10 people.",
            },
            { status: 400 }
          );
        }
        if (!rawRelation || !ALLOWED_RELATIONS.has(rawRelation)) {
          return NextResponse.json(
            {
              field: "groupRelation",
              error: "Please select your group relation.",
            },
            { status: 400 }
          );
        }
        partySize = Math.round(rawPartySize);
        groupRelation = rawRelation;
      }
    }

    const entry = await joinQueue({
      fullName,
      phoneNumber:
        settings.phone_requirement === "hidden" ? "" : phoneNumber,
      email: settings.email_requirement === "hidden" ? "" : email,
      partySize,
      groupRelation,
      queueId: settings.id,
      slug: settings.slug,
    });

    return NextResponse.json(
      {
        entry: {
          id: entry.id,
          queue_id: entry.queue_id ?? settings.id,
          queue_number: entry.queue_number,
          queue_date: entry.queue_date,
          status: entry.status,
          created_at: entry.created_at,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof QueueRuleError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }

    const message =
      error instanceof Error
        ? error.message
        : "Unable to join the queue right now. Please try again.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
