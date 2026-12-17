import { NextRequest } from "next/server";
import {
  corsJson,
  handleCorsOptions,
  verifyAdminAuth,
} from "@/lib/admin-auth";
import { getQueueSettings, updateQueueSettings } from "@/lib/queue-service";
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
    const settings = await getQueueSettings();
    return corsJson(request, {
      settings,
      presets: THEME_PRESETS,
    });
  } catch (error) {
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

    const updated = await updateQueueSettings(
      body as Partial<QueueSettings> & { applyPreset?: ThemePresetId }
    );

    return corsJson(request, {
      ok: true,
      settings: updated,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update settings.";
    return corsJson(request, { error: message }, { status: 500 });
  }
}
