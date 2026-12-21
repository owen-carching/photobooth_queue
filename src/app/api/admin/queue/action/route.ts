import { NextRequest } from "next/server";
import {
  corsJson,
  handleCorsOptions,
  verifyAdminAuth,
} from "@/lib/admin-auth";
import { getTodayQueueDate } from "@/lib/date";
import {
  buildQueueLinks,
  callNextNumber,
  completeQueueEntry,
  getAdminDashboardData,
  moveEntryToFirst,
  QueueRuleError,
  recallPreviousEntry,
  recallQueueEntry,
  requeueEntry,
  resetTodayQueue,
  resolvePublicBaseUrl,
  skipQueueEntry,
  skipSelectedEntries,
  updateQueueSettings,
} from "@/lib/queue-service";

type QueueAdminAction =
  | "call_next"
  | "recall"
  | "recall_previous"
  | "move_to_first"
  | "skip"
  | "skip_selected"
  | "complete"
  | "requeue"
  | "pause"
  | "resume"
  | "open"
  | "close"
  | "reset_day";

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

  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return corsJson(
        request,
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const action = body.action as QueueAdminAction | undefined;
    const entryId =
      typeof body.entryId === "string" && body.entryId.trim()
        ? body.entryId.trim()
        : undefined;
    const callNextAfter = Boolean(body.callNextAfter);
    const requestedDate =
      typeof body.queueDate === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(body.queueDate.trim())
        ? body.queueDate.trim()
        : getTodayQueueDate();
    const queueId =
      typeof body.queueId === "string" && body.queueId.trim()
        ? body.queueId.trim()
        : request.nextUrl.searchParams.get("queueId");
    const slug =
      typeof body.slug === "string" && body.slug.trim()
        ? body.slug.trim()
        : request.nextUrl.searchParams.get("slug") ||
          request.nextUrl.searchParams.get("queue");
    const identifier = { queueId, slug };

    switch (action) {
      case "call_next":
        await callNextNumber(requestedDate, identifier);
        break;
      case "recall":
        await recallQueueEntry(entryId, requestedDate, identifier);
        break;
      case "recall_previous":
        await recallPreviousEntry(requestedDate, identifier);
        break;
      case "move_to_first":
        if (!entryId) {
          return corsJson(
            request,
            { error: "entryId is required to move a guest to first." },
            { status: 400 }
          );
        }
        await moveEntryToFirst(entryId, requestedDate, identifier);
        break;
      case "skip":
        await skipQueueEntry(entryId, callNextAfter, requestedDate, identifier);
        break;
      case "skip_selected": {
        const entryIds = Array.isArray(body.entryIds)
          ? body.entryIds.filter((id: unknown): id is string => typeof id === "string")
          : [];
        await skipSelectedEntries(entryIds, requestedDate, identifier);
        break;
      }
      case "complete":
        await completeQueueEntry(entryId, requestedDate, identifier);
        break;
      case "requeue":
        if (!entryId) {
          return corsJson(
            request,
            { error: "entryId is required to requeue a guest." },
            { status: 400 }
          );
        }
        await requeueEntry(entryId);
        break;
      case "pause":
        await updateQueueSettings({ is_paused: true }, identifier);
        break;
      case "resume":
        await updateQueueSettings({ is_paused: false }, identifier);
        break;
      case "open":
        await updateQueueSettings({ is_open: true }, identifier);
        break;
      case "close":
        await updateQueueSettings({ is_open: false }, identifier);
        break;
      case "reset_day":
        if (body.confirm !== "RESET") {
          return corsJson(
            request,
            { error: 'Reset confirmation ("RESET") is required.' },
            { status: 400 }
          );
        }
        await resetTodayQueue(requestedDate, identifier);
        break;
      default:
        return corsJson(
          request,
          { error: "Unsupported queue action." },
          { status: 400 }
        );
    }

    const dashboard = await getAdminDashboardData(requestedDate, identifier);
    const baseUrl = resolvePublicBaseUrl(request.nextUrl.origin);
    return corsJson(request, {
      ok: true,
      action,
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
      error instanceof Error ? error.message : "Failed to run queue action.";
    return corsJson(request, { error: message }, { status: 500 });
  }
}
