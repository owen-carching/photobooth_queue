import { NextRequest } from "next/server";
import {
  corsJson,
  handleCorsOptions,
  verifyAdminAuth,
} from "@/lib/admin-auth";
import {
  buildQueueLinks,
  createQueue,
  listQueues,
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
    const baseUrl = resolvePublicBaseUrl(request.nextUrl.origin);
    const queues = await listQueues();

    return corsJson(request, {
      queues: queues.map((q) => ({
        id: q.id,
        slug: q.slug,
        name: q.name,
        campaign_id: q.campaign_id,
        is_default: q.is_default,
        is_open: q.is_open,
        is_paused: q.is_paused,
        links: buildQueueLinks(baseUrl, q),
      })),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to list queues.";
    return corsJson(request, { error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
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
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const name = typeof body.name === "string" ? body.name : "";
    const slug = typeof body.slug === "string" ? body.slug : "";
    const campaignId =
      typeof body.campaign_id === "string"
        ? body.campaign_id
        : typeof body.campaignId === "string"
          ? body.campaignId
          : null;

    const created = await createQueue({
      name,
      slug,
      campaign_id: campaignId,
    });

    const baseUrl = resolvePublicBaseUrl(request.nextUrl.origin);
    return corsJson(
      request,
      {
        queue: {
          id: created.id,
          slug: created.slug,
          name: created.name,
          campaign_id: created.campaign_id,
          is_default: created.is_default,
          is_open: created.is_open,
          is_paused: created.is_paused,
          links: buildQueueLinks(baseUrl, created),
        },
        settings: created,
        links: buildQueueLinks(baseUrl, created),
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof QueueRuleError) {
      return corsJson(
        request,
        { error: error.message },
        { status: error.status }
      );
    }
    const message =
      error instanceof Error ? error.message : "Failed to create queue.";
    return corsJson(request, { error: message }, { status: 500 });
  }
}
