import { NextRequest, NextResponse } from "next/server";
import { getQueueState, QueueRuleError } from "@/lib/queue-service";

export async function GET(request: NextRequest) {
  try {
    const ticketId = request.nextUrl.searchParams.get("ticketId");
    const queueId = request.nextUrl.searchParams.get("queueId");
    const slug =
      request.nextUrl.searchParams.get("queue") ||
      request.nextUrl.searchParams.get("slug");

    const state = await getQueueState(ticketId, { queueId, slug });

    return NextResponse.json(state, {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error) {
    if (error instanceof QueueRuleError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }
    const message =
      error instanceof Error ? error.message : "Failed to load queue status.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
