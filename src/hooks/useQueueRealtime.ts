"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import type { TicketStateResponse } from "@/types/queue";

interface UseQueueRealtimeOptions {
  ticketId?: string | null;
  queueId?: string | null;
  queueSlug?: string | null;
  pollIntervalMs?: number;
  initialData?: TicketStateResponse | null;
}

export function useQueueRealtime({
  ticketId = null,
  queueId = null,
  queueSlug = null,
  pollIntervalMs = 30000,
  initialData = null,
}: UseQueueRealtimeOptions = {}) {
  const [data, setData] = useState<TicketStateResponse | null>(initialData);
  const [loading, setLoading] = useState<boolean>(!initialData);
  const [error, setError] = useState<string | null>(null);
  const [isRealtimeConnected, setIsRealtimeConnected] =
    useState<boolean>(false);
  const [justChangedServing, setJustChangedServing] = useState<boolean>(false);
  const [justRecalled, setJustRecalled] = useState<boolean>(false);

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recallTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevServingRef = useRef<number | null | undefined>(
    initialData ? (initialData.summary?.currentlyServing ?? null) : undefined
  );
  const prevRecallRef = useRef<string | null | undefined>(
    initialData
      ? (initialData.ticket?.last_recalled_at ??
          initialData.summary?.currentlyServingLastRecalledAt ??
          null)
      : undefined
  );

  const applyFetchedState = useCallback((nextData: TicketStateResponse) => {
    const nextServing = nextData.summary?.currentlyServing ?? null;

    if (
      prevServingRef.current !== undefined &&
      prevServingRef.current !== nextServing &&
      nextServing !== null
    ) {
      setJustChangedServing(true);
      if (highlightTimerRef.current) {
        clearTimeout(highlightTimerRef.current);
      }
      highlightTimerRef.current = setTimeout(() => {
        setJustChangedServing(false);
      }, 2600);
    }
    prevServingRef.current = nextServing;

    const recallTimestamp =
      nextData.ticket?.last_recalled_at ??
      nextData.summary?.currentlyServingLastRecalledAt ??
      null;

    if (
      prevRecallRef.current !== undefined &&
      prevRecallRef.current !== recallTimestamp &&
      recallTimestamp !== null
    ) {
      setJustRecalled(true);
      if (recallTimerRef.current) {
        clearTimeout(recallTimerRef.current);
      }
      recallTimerRef.current = setTimeout(() => {
        setJustRecalled(false);
      }, 4000);
    }
    prevRecallRef.current = recallTimestamp;

    setData(nextData);
    setError(null);
    setLoading(false);
  }, []);

  const loadQueueState = useCallback(
    async (signal?: AbortSignal): Promise<TicketStateResponse> => {
      const params = new URLSearchParams();
      if (ticketId) {
        params.set("ticketId", ticketId);
      }
      if (queueId) {
        params.set("queueId", queueId);
      } else if (queueSlug) {
        params.set("queue", queueSlug);
      }
      const query = params.toString();
      const res = await fetch(`/api/queue/state${query ? `?${query}` : ""}`, {
        cache: "no-store",
        signal,
      });

      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        throw new Error(payload.error || "Unable to load live queue status.");
      }

      return (await res.json()) as TicketStateResponse;
    },
    [ticketId, queueId, queueSlug]
  );

  // Public refresh helper for event handlers (e.g. button clicks / staff mutations)
  const refresh = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      try {
        const nextData = await loadQueueState();
        applyFetchedState(nextData);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Failed to sync queue.";
        setError(message);
        setLoading(false);
      }
    },
    [loadQueueState, applyFetchedState]
  );

  // Debounced refresh so multi-row atomic updates (done + serving) coalesce cleanly
  const scheduleRefresh = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      loadQueueState()
        .then(applyFetchedState)
        .catch((err) => {
          const message =
            err instanceof Error ? err.message : "Failed to sync queue.";
          setError(message);
          setLoading(false);
        });
    }, 140);
  }, [loadQueueState, applyFetchedState]);

  // Initial fetch on mount or ticketId change
  useEffect(() => {
    const controller = new AbortController();
    loadQueueState(controller.signal)
      .then((nextData) => {
        if (!controller.signal.aborted) {
          applyFetchedState(nextData);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        const message =
          err instanceof Error ? err.message : "Failed to sync queue.";
        setError(message);
        setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [loadQueueState, applyFetchedState]);

  // 1. Subscribe to Supabase Realtime changes on `public.queue_entries` & `public.queue_settings`
  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      return;
    }

    const channelName = `queue_live_${queueId ?? "default"}_${ticketId ?? "display"}_${Math.random()
      .toString(36)
      .slice(2, 8)}`;

    const entriesFilter = queueId ? `queue_id=eq.${queueId}` : undefined;
    const settingsFilter = queueId ? `id=eq.${queueId}` : undefined;

    const channel = supabase
      .channel(channelName)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "queue_entries",
          ...(entriesFilter ? { filter: entriesFilter } : {}),
        },
        () => {
          scheduleRefresh();
        }
      )
      .on(
        "postgres_changes",
        {
          event: queueId ? "UPDATE" : "*",
          schema: "public",
          table: "queue_settings",
          ...(settingsFilter ? { filter: settingsFilter } : {}),
        },
        () => {
          scheduleRefresh();
        }
      )
      .subscribe((status) => {
        setIsRealtimeConnected(status === "SUBSCRIBED");
      });

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      if (highlightTimerRef.current) {
        clearTimeout(highlightTimerRef.current);
      }
      if (recallTimerRef.current) {
        clearTimeout(recallTimerRef.current);
      }
      void supabase.removeChannel(channel);
    };
  }, [ticketId, queueId, scheduleRefresh]);

  // 2. Lightweight 30s polling fallback + instant resync on online / focus / visibilitychange
  useEffect(() => {
    const triggerBackgroundSync = () => {
      loadQueueState()
        .then(applyFetchedState)
        .catch(() => {
          // Keep last known good state during transient mobile network handoffs
        });
    };

    const interval = setInterval(() => {
      if (
        typeof document === "undefined" ||
        document.visibilityState === "visible"
      ) {
        triggerBackgroundSync();
      }
    }, pollIntervalMs);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        triggerBackgroundSync();
      }
    };

    window.addEventListener("online", triggerBackgroundSync);
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener("online", triggerBackgroundSync);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [pollIntervalMs, loadQueueState, applyFetchedState]);

  return {
    data,
    loading,
    error,
    isRealtimeConnected,
    justChangedServing,
    justRecalled,
    refresh,
  };
}
