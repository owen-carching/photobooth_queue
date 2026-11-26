import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";

/**
 * Checks whether valid Supabase credentials are configured (ignoring `.env.example` placeholders).
 */
export function isSupabaseConfigured(): boolean {
  if (!supabaseUrl || !supabaseAnonKey) return false;
  if (
    supabaseUrl.includes("your-project-ref") ||
    supabaseAnonKey.includes("your-supabase-anon-key")
  ) {
    return false;
  }
  return supabaseUrl.startsWith("http://") || supabaseUrl.startsWith("https://");
}

let browserClient: SupabaseClient | null = null;

/**
 * Browser-side singleton Supabase client used exclusively for Realtime subscriptions.
 * Returns `null` when Supabase env vars are not yet set (e.g. initial local preview).
 */
export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;

  if (!browserClient) {
    browserClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    });
  }

  return browserClient;
}

/**
 * Server-side Supabase client for Next.js Route Handlers.
 * Uses `SUPABASE_SERVICE_ROLE_KEY` when available (recommended for Vercel production),
 * falling back cleanly to `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
 */
export function getSupabaseServerClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;

  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const useServiceKey =
    serviceRoleKey &&
    !serviceRoleKey.includes("your-supabase-service-role-key")
      ? serviceRoleKey
      : supabaseAnonKey;

  return createClient(supabaseUrl, useServiceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
