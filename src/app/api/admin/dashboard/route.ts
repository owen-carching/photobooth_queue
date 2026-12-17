import { NextRequest } from "next/server";
import {
  corsJson,
  handleCorsOptions,
  verifyAdminAuth,
} from "@/lib/admin-auth";
import { getTodayQueueDate } from "@/lib/date";
import { getAdminDashboardData } from "@/lib/queue-service";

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

    const dashboard = await getAdminDashboardData(queueDate);
    const configuredAppUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
    const fallbackOrigin = request.nextUrl.origin;
    const baseUrl = (
      configuredAppUrl &&
      !configuredAppUrl.includes("your-photobooth-domain.vercel.app")
        ? configuredAppUrl
        : fallbackOrigin
    ).replace(/\/+$/, "");

    return corsJson(request, {
      ...dashboard,
      links: {
        kioskUrl: baseUrl,
        joinUrl: `${baseUrl}/join`,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to load admin dashboard.";
    return corsJson(request, { error: message }, { status: 500 });
  }
}
