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

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml",
  "image/gif",
  "image/apng",
]);

const FLOATING_ANIMATION_MIME_BY_EXT: Record<string, string> = {
  gif: "image/gif",
  webp: "image/webp",
  png: "image/png",
  apng: "image/apng",
  svg: "image/svg+xml",
  json: "application/json",
  webm: "video/webm",
  mp4: "video/mp4",
};

const ALLOWED_FLOATING_MIME_TYPES = new Set(
  Object.values(FLOATING_ANIMATION_MIME_BY_EXT)
);

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_ANIMATION_BYTES = 15 * 1024 * 1024; // 15 MB

type AssetSlot = "logo" | "corner" | "background" | "floating_animation";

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
      rawSlot === "logo" ||
      rawSlot === "corner" ||
      rawSlot === "background" ||
      rawSlot === "floating_animation"
        ? rawSlot
        : "logo";

    const rawExt =
      file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") ||
      "";

    let contentType = file.type;
    if (slot === "floating_animation") {
      const inferredFromExt = FLOATING_ANIMATION_MIME_BY_EXT[rawExt];
      if (!contentType || contentType === "application/octet-stream" || contentType === "text/plain") {
        contentType = inferredFromExt || contentType;
      }
      if (
        !ALLOWED_FLOATING_MIME_TYPES.has(contentType) &&
        !inferredFromExt
      ) {
        return corsJson(
          request,
          {
            error:
              "Unsupported floating animation format. Allowed: GIF, WebP, PNG, APNG, SVG, JSON (Lottie), WebM, MP4.",
          },
          { status: 400 }
        );
      }
      if (!ALLOWED_FLOATING_MIME_TYPES.has(contentType) && inferredFromExt) {
        contentType = inferredFromExt;
      }
      if (file.size > MAX_ANIMATION_BYTES) {
        return corsJson(
          request,
          { error: "Floating animation file exceeds maximum size of 15 MB." },
          { status: 400 }
        );
      }
    } else {
      if (!ALLOWED_IMAGE_MIME_TYPES.has(contentType)) {
        return corsJson(
          request,
          {
            error:
              "Unsupported image type. Allowed formats: PNG, JPEG, WebP, SVG, GIF.",
          },
          { status: 400 }
        );
      }
      if (file.size > MAX_IMAGE_BYTES) {
        return corsJson(
          request,
          { error: "File exceeds maximum size of 5 MB." },
          { status: 400 }
        );
      }
    }

    const safeExt = rawExt || "png";
    const objectPath = `${slot}/${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}.${safeExt}`;

    const buffer = Buffer.from(await file.arrayBuffer());

    const { error: uploadError } = await supabase.storage
      .from("event-assets")
      .upload(objectPath, buffer, {
        contentType,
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
            : slot === "floating_animation"
              ? { floating_animation_url: publicUrl }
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
