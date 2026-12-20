import { NextRequest } from "next/server";
import {
  corsJson,
  handleCorsOptions,
  verifyAdminAuth,
} from "@/lib/admin-auth";
import {
  buildQueueLinks,
  QueueRuleError,
  resolvePublicBaseUrl,
  updateQueueSettings,
} from "@/lib/queue-service";
import { getSupabaseServerClient } from "@/lib/supabase";

const ALLOWED_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml",
  "image/gif",
]);

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

type AssetSlot = "logo" | "corner" | "background";

export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request);
}

export async function POST(request: NextRequest) {
  if (!verifyAdminAuth(request)) {
    return corsJson(
      request,
      { error: "Unauthorized. Valid Admin API Key or Staff PIN required." },
      { status: 401 }
    );
  }

  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return corsJson(
      request,
      {
        error:
          "Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and key in environment variables.",
      },
      { status: 503 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const rawSlot = formData.get("slot");
    const applyToSettings = formData.get("applyToSettings") !== "false";
    const queueId =
      (typeof formData.get("queueId") === "string" &&
        String(formData.get("queueId")).trim()) ||
      request.nextUrl.searchParams.get("queueId");
    const slug =
      (typeof formData.get("slug") === "string" &&
        String(formData.get("slug")).trim()) ||
      request.nextUrl.searchParams.get("slug") ||
      request.nextUrl.searchParams.get("queue");

    if (!(file instanceof File)) {
      return corsJson(
        request,
        { error: 'Missing image "file" in multipart form data.' },
        { status: 400 }
      );
    }

    const slot: AssetSlot =
      rawSlot === "logo" || rawSlot === "corner" || rawSlot === "background"
        ? rawSlot
        : "logo";

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      return corsJson(
        request,
        {
          error:
            "Unsupported image type. Allowed formats: PNG, JPEG, WebP, SVG, GIF.",
        },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_BYTES) {
      return corsJson(
        request,
        { error: "File exceeds maximum size of 5 MB." },
        { status: 400 }
      );
    }

    const safeExt =
      file.name.split(".").pop()?.replace(/[^a-zA-Z0-9]/g, "") || "png";
    const objectPath = `${slot}/${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}.${safeExt}`;

    const buffer = Buffer.from(await file.arrayBuffer());

    const { error: uploadError } = await supabase.storage
      .from("event-assets")
      .upload(objectPath, buffer, {
        contentType: file.type,
        upsert: true,
      });

    if (uploadError) {
      throw new Error(
        `Storage upload failed (ensure event-assets bucket exists via migration_v2): ${uploadError.message}`
      );
    }

    const {
      data: { publicUrl },
    } = supabase.storage.from("event-assets").getPublicUrl(objectPath);

    let settings = undefined;
    if (applyToSettings) {
      const patch =
        slot === "logo"
          ? { logo_url: publicUrl }
          : slot === "corner"
            ? { corner_graphic_url: publicUrl, corner_style: "custom" as const }
            : { background_image_url: publicUrl };

      settings = await updateQueueSettings(patch, { queueId, slug });
    }

    const baseUrl = resolvePublicBaseUrl(request.nextUrl.origin);
    return corsJson(request, {
      ok: true,
      slot,
      url: publicUrl,
      settings,
      ...(settings ? { links: buildQueueLinks(baseUrl, settings) } : {}),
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
      error instanceof Error ? error.message : "Failed to upload asset.";
    return corsJson(request, { error: message }, { status: 500 });
  }
}
