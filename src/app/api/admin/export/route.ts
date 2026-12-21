import { NextRequest, NextResponse } from "next/server";
import {
  corsJson,
  getCorsHeaders,
  handleCorsOptions,
  verifyAdminAuth,
} from "@/lib/admin-auth";
import { getTodayQueueDate } from "@/lib/date";
import {
  getEntriesByDateRange,
  getQueueSettings,
  getTodaysEntries,
  QueueRuleError,
  serializeEntriesToCsv,
} from "@/lib/queue-service";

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

    const rawStart = request.nextUrl.searchParams.get("startDate")?.trim();
    const rawEnd = request.nextUrl.searchParams.get("endDate")?.trim();
    const startDate =
      rawStart && /^\d{4}-\d{2}-\d{2}$/.test(rawStart) ? rawStart : null;
    const endDate =
      rawEnd && /^\d{4}-\d{2}-\d{2}$/.test(rawEnd) ? rawEnd : null;
    const isRangeMode = Boolean(startDate && endDate);

    const queueId = request.nextUrl.searchParams.get("queueId");
    const slug =
      request.nextUrl.searchParams.get("slug") ||
      request.nextUrl.searchParams.get("queue");
    const settings = await getQueueSettings({ queueId, slug });

    const { entries } = isRangeMode
      ? await getEntriesByDateRange(startDate!, endDate!, settings.id)
      : await getTodaysEntries(queueDate, settings.id);
    const csv = serializeEntriesToCsv(entries);
    const filename = isRangeMode
      ? `photobooth-queue-${settings.slug}-${startDate}-to-${endDate}.csv`
      : `photobooth-queue-${settings.slug}-${queueDate}.csv`;

    return new NextResponse(csv, {
      status: 200,
      headers: {
        ...getCorsHeaders(request),
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error) {
    if (error instanceof QueueRuleError) {
      return corsJson(
        request,
        { error: error.message },
        { status: error.status }
      );
    }
    const message =
      error instanceof Error ? error.message : "Failed to export CSV.";
    return corsJson(request, { error: message }, { status: 500 });
  }
}
