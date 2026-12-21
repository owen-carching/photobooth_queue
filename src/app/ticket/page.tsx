import React, { Suspense } from "react";
import { connection } from "next/server";
import { LoadingDisplay } from "@/components/LoadingDisplay";
import { TicketLiveClient } from "@/components/TicketLiveClient";
import { getQueueSettings, getQueueState } from "@/lib/queue-service";

async function TicketLoader({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  await connection();
  const resolved = await searchParams;
  const ticketId = resolved?.id?.trim() || null;

  let initialData = null;

  if (ticketId) {
    try {
      initialData = await getQueueState(ticketId);
    } catch {
      // Fall back to default queue settings if ticket lookup fails
    }
  }

  if (initialData) {
    return (
      <TicketLiveClient
        initialSettings={initialData.settings}
        initialData={initialData}
      />
    );
  }

  const initialSettings = await getQueueSettings();
  return <TicketLiveClient initialSettings={initialSettings} />;
}

export default function TicketPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  return (
    <Suspense
      fallback={<LoadingDisplay variant="mobile" label="Loading your ticket..." />}
    >
      <TicketLoader searchParams={searchParams} />
    </Suspense>
  );
}
