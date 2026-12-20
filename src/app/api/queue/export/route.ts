import { NextRequest, NextResponse } from "next/server";
import { getTodayQueueDate } from "@/lib/date";
import {
  getQueueSettings,
  getTodaysEntries,
  serializeEntriesToCsv,
  verifyStaffPin,
} from "@/lib/queue-service";

export async function GET(request: NextRequest) {
  try {
    const pin =
      request.headers.get("x-staff-pin") ??
      request.nextUrl.searchParams.get("pin");

    if (!verifyStaffPin(pin)) {
      return NextResponse.json(
        { error: "Unauthorized. Valid Staff PIN required." },
        { status: 401 }
      );
    }

    const queueId = request.nextUrl.searchParams.get("queueId");
    const slug =
      request.nextUrl.searchParams.get("queue") ||
      request.nextUrl.searchParams.get("slug");
    const settings = await getQueueSettings({ queueId, slug });

    const queueDate = getTodayQueueDate();
    const { entries } = await getTodaysEntries(queueDate, settings.id);
    const csv = serializeEntriesToCsv(entries);

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="till-death-queue-${queueDate}.csv"`,
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to export CSV.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
