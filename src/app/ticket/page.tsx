import React, { Suspense } from "react";
import { connection } from "next/server";
import { LoadingDisplay } from "@/components/LoadingDisplay";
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
      fallback={<LoadingDisplay variant="mobile" label="Loading your ticket..." />}
    >
      <TicketLoader />
    </Suspense>
  );
}
