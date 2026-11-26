import { NextRequest, NextResponse } from "next/server";
import { resetTodayQueue, verifyStaffPin } from "@/lib/queue-service";

export async function POST(request: NextRequest) {
  try {
    const pin = request.headers.get("x-staff-pin");
    if (!verifyStaffPin(pin)) {
      return NextResponse.json(
        { error: "Unauthorized. Valid Staff PIN required." },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => ({}));
    if (body?.confirm !== "RESET") {
      return NextResponse.json(
        { error: "Reset confirmation is required." },
        { status: 400 }
      );
    }

    const summary = await resetTodayQueue();
    return NextResponse.json({ ok: true, summary });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to reset today's queue.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
