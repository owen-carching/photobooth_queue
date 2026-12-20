import { NextRequest } from "next/server";
import {
  corsJson,
  handleCorsOptions,
  verifyAdminAuth,
} from "@/lib/admin-auth";
import {
  buildQueueLinks,
  getQueueSettings,
  QueueRuleError,
  resolvePublicBaseUrl,
  updateQueueSettings,
} from "@/lib/queue-service";
import { THEME_PRESETS } from "@/lib/theme-presets";
import type { QueueSettings, ThemePresetId } from "@/types/queue";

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
    const queueId = request.nextUrl.searchParams.get("queueId");
    const slug =
      request.nextUrl.searchParams.get("slug") ||
      request.nextUrl.searchParams.get("queue");

    const settings = await getQueueSettings({ queueId, slug });
    const baseUrl = resolvePublicBaseUrl(request.nextUrl.origin);

    return corsJson(request, {
      settings,
      presets: THEME_PRESETS,
      links: buildQueueLinks(baseUrl, settings),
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
      error instanceof Error ? error.message : "Failed to fetch settings.";
    return corsJson(request, { error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  if (!verifyAdminAuth(request)) {
    return corsJson(
      request,
      { error: "Unauthorized. Valid Admin API Key or Staff PIN required." },
      { status: 401 }
    );
  }

  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return corsJson(
        request,
        { error: "Invalid settings payload." },
        { status: 400 }
      );
    }

    const bodyRecord = body as Record<string, unknown>;
    const queueId =
      (typeof bodyRecord.queueId === "string" && bodyRecord.queueId.trim()) ||
      request.nextUrl.searchParams.get("queueId") ||
      undefined;
    const slug =
      (typeof bodyRecord.targetSlug === "string" &&
        bodyRecord.targetSlug.trim()) ||
      request.nextUrl.searchParams.get("slug") ||
      request.nextUrl.searchParams.get("queue") ||
      undefined;

    const updated = await updateQueueSettings(
      body as Partial<QueueSettings> & { applyPreset?: ThemePresetId },
      { queueId, slug }
    );

    const baseUrl = resolvePublicBaseUrl(request.nextUrl.origin);
    return corsJson(request, {
      ok: true,
      settings: updated,
      links: buildQueueLinks(baseUrl, updated),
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
      error instanceof Error ? error.message : "Failed to update settings.";
    return corsJson(request, { error: message }, { status: 500 });
  }
}
