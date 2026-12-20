import { NextRequest, NextResponse } from "next/server";
import { callNextNumber, verifyStaffPin } from "@/lib/queue-service";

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
    const queueId =
      typeof body?.queueId === "string"
        ? body.queueId
        : request.nextUrl.searchParams.get("queueId");
    const slug =
      typeof body?.slug === "string"
        ? body.slug
        : request.nextUrl.searchParams.get("queue") ||
          request.nextUrl.searchParams.get("slug");

    const result = await callNextNumber(undefined, { queueId, slug });
    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to call next number.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
