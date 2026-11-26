import { NextRequest, NextResponse } from "next/server";
import { isStaffPinRequired, verifyStaffPin } from "@/lib/queue-service";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const pin = typeof body?.pin === "string" ? body.pin : "";

  if (!isStaffPinRequired()) {
    return NextResponse.json({ ok: true, pinRequired: false });
  }

  if (!verifyStaffPin(pin)) {
    return NextResponse.json(
      { ok: false, error: "Incorrect Staff PIN. Please try again." },
      { status: 401 }
    );
  }

  return NextResponse.json({ ok: true, pinRequired: true });
}
