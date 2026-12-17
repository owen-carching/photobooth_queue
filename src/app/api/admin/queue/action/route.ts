import { NextRequest } from "next/server";
import {
  corsJson,
  handleCorsOptions,
  verifyAdminAuth,
} from "@/lib/admin-auth";
import { getTodayQueueDate } from "@/lib/date";
import {
  callNextNumber,
  completeQueueEntry,
  getAdminDashboardData,
  recallQueueEntry,
  requeueEntry,
  resetTodayQueue,
  skipQueueEntry,
  updateQueueSettings,
} from "@/lib/queue-service";

type QueueAdminAction =
  | "call_next"
  | "recall"
  | "skip"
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

    switch (action) {
      case "call_next":
        await callNextNumber(requestedDate);
        break;
      case "recall":
        await recallQueueEntry(entryId, requestedDate);
        break;
      case "skip":
        await skipQueueEntry(entryId, callNextAfter, requestedDate);
        break;
      case "complete":
        await completeQueueEntry(entryId, requestedDate);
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
        await updateQueueSettings({ is_paused: true });
        break;
      case "resume":
        await updateQueueSettings({ is_paused: false });
        break;
      case "open":
        await updateQueueSettings({ is_open: true });
        break;
      case "close":
        await updateQueueSettings({ is_open: false });
        break;
      case "reset_day":
        if (body.confirm !== "RESET") {
          return corsJson(
            request,
            { error: 'Reset confirmation ("RESET") is required.' },
            { status: 400 }
          );
        }
        await resetTodayQueue(requestedDate);
        break;
      default:
        return corsJson(
          request,
          { error: "Unsupported queue action." },
          { status: 400 }
        );
    }

    const dashboard = await getAdminDashboardData(requestedDate);
    return corsJson(request, {
      ok: true,
      action,
      ...dashboard,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to run queue action.";
    return corsJson(request, { error: message }, { status: 500 });
  }
}
