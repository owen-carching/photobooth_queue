import { NextRequest, NextResponse } from "next/server";
import { getConfiguredStaffPin } from "@/lib/queue-service";

/**
 * Builds CORS headers so the separate `friday-v3` Vite SPA can call
 * `/api/admin/*` routes directly via Axios / TanStack Query.
 */
export function getCorsHeaders(request: NextRequest): Record<string, string> {
  const configured = process.env.ALLOWED_ADMIN_ORIGINS?.trim() ?? "";
  const requestOrigin = request.headers.get("origin")?.trim() ?? "";

  let allowOrigin = "*";
  if (!configured || configured === "*") {
    allowOrigin = requestOrigin || "*";
  } else {
    const allowedList = configured
      .split(",")
      .map((item) => item.trim().replace(/\/+$/, ""))
      .filter(Boolean);

    const normalizedOrigin = requestOrigin.replace(/\/+$/, "");
    if (normalizedOrigin && allowedList.includes(normalizedOrigin)) {
      allowOrigin = requestOrigin;
    } else if (allowedList.length > 0) {
      allowOrigin = allowedList[0];
    }
  }

  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers":
      "Content-Type, Authorization, x-admin-key, x-staff-pin",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

export function handleCorsOptions(request: NextRequest): NextResponse {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(request),
  });
}

export function corsJson(
  request: NextRequest,
  data: unknown,
  init?: ResponseInit
): NextResponse {
  const cors = getCorsHeaders(request);
  return NextResponse.json(data, {
    ...init,
    headers: {
      ...cors,
      "Cache-Control": "no-store, max-age=0",
      ...(init?.headers ?? {}),
    },
  });
}

/**
 * Verifies cross-app admin credentials sent by `friday-v3` (or staff console).
 * Accepts `Authorization: Bearer <key>`, `x-admin-key`, `x-staff-pin`, or `?key=`.
 * Matches `ADMIN_API_KEY` (preferred) or `STAFF_PIN` when configured.
 */
export function verifyAdminAuth(request: NextRequest): boolean {
  const adminKey = process.env.ADMIN_API_KEY?.trim() ?? "";
  const staffPin = getConfiguredStaffPin();

  // If neither key nor PIN is configured in env, allow access (local dev)
  if (!adminKey && !staffPin) {
    return true;
  }

  const authHeader = request.headers.get("authorization")?.trim() ?? "";
  const bearerToken = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";

  const provided =
    bearerToken ||
    request.headers.get("x-admin-key")?.trim() ||
    request.headers.get("x-staff-pin")?.trim() ||
    request.nextUrl.searchParams.get("key")?.trim() ||
    request.nextUrl.searchParams.get("pin")?.trim() ||
    "";

  if (!provided) return false;
  if (adminKey && provided === adminKey) return true;
  if (staffPin && provided === staffPin) return true;
  return false;
}
