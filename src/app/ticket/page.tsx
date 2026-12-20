import React, { Suspense } from "react";
import { connection } from "next/server";
import { TicketLiveClient } from "@/components/TicketLiveClient";
import { getQueueSettings } from "@/lib/queue-service";

async function TicketLoader() {
  await connection();
  const initialSettings = await getQueueSettings();
  return <TicketLiveClient initialSettings={initialSettings} />;
}

export default function TicketPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-neutral-50 text-sm text-neutral-500">
          Loading your ticket...
        </div>
      }
    >
      <TicketLoader />
    </Suspense>
  );
}
