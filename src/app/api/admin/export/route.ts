import { NextRequest, NextResponse } from "next/server";
import {
  corsJson,
  getCorsHeaders,
  handleCorsOptions,
  verifyAdminAuth,
} from "@/lib/admin-auth";
import { getTodayQueueDate } from "@/lib/date";
import { getTodaysEntries, serializeEntriesToCsv } from "@/lib/queue-service";

export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request);
}

export async function GET(request: NextRequest) {
  if (!verifyAdminAuth(request)) {
    return corsJson(
      request,
      { error: "Unauthorized. Valid Admin API Key or Staff PIN required." },
      { status: 401 }
    );
  }

  try {
    const requestedDate = request.nextUrl.searchParams.get("date")?.trim();
    const queueDate =
      requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate)
        ? requestedDate
        : getTodayQueueDate();

    const { entries } = await getTodaysEntries(queueDate);
    const csv = serializeEntriesToCsv(entries);

    return new NextResponse(csv, {
      status: 200,
      headers: {
        ...getCorsHeaders(request),
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="photobooth-queue-${queueDate}.csv"`,
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to export CSV.";
    return corsJson(request, { error: message }, { status: 500 });
  }
}
