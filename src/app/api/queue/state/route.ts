import { NextRequest, NextResponse } from "next/server";
import { getQueueState } from "@/lib/queue-service";

export async function GET(request: NextRequest) {
  try {
    const ticketId = request.nextUrl.searchParams.get("ticketId");
    const state = await getQueueState(ticketId);

    return NextResponse.json(state, {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load queue status.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
