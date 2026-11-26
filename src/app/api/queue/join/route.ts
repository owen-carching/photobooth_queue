import { NextRequest, NextResponse } from "next/server";
import { joinQueue } from "@/lib/queue-service";

/**
 * Validates guest details and issues today's next sequential `queue_number`.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Please enter your full name and phone number." },
        { status: 400 }
      );
    }

    const rawName = typeof body.fullName === "string" ? body.fullName : "";
    const rawPhone =
      typeof body.phoneNumber === "string" ? body.phoneNumber : "";

    const fullName = rawName.trim().replace(/\s+/g, " ");
    const phoneNumber = rawPhone.trim();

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

    const entry = await joinQueue(fullName, phoneNumber);

    return NextResponse.json(
      {
        entry: {
          id: entry.id,
          queue_number: entry.queue_number,
          queue_date: entry.queue_date,
          status: entry.status,
          created_at: entry.created_at,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unable to join the queue right now. Please try again.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
