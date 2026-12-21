import { NextRequest } from "next/server";
import {
  corsJson,
  handleCorsOptions,
  verifyAdminAuth,
} from "@/lib/admin-auth";
import { getTodayQueueDate } from "@/lib/date";
import {
  buildQueueLinks,
  getAdminDashboardData,
  QueueRuleError,
  resolvePublicBaseUrl,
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

    const queueId = request.nextUrl.searchParams.get("queueId");
    const slug =
      request.nextUrl.searchParams.get("slug") ||
      request.nextUrl.searchParams.get("queue");

    const dashboard = await getAdminDashboardData(
      queueDate,
      { queueId, slug },
      startDate && endDate ? { startDate, endDate } : undefined
    );
    const baseUrl = resolvePublicBaseUrl(request.nextUrl.origin);

    return corsJson(request, {
      ...dashboard,
      links: buildQueueLinks(baseUrl, dashboard.settings),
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
      error instanceof Error
        ? error.message
        : "Failed to load admin dashboard.";
    return corsJson(request, { error: message }, { status: 500 });
  }
}
