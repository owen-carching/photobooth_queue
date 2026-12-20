import React, { Suspense } from "react";
import { connection } from "next/server";
import { JoinQueueClient } from "@/components/JoinQueueClient";
import { getQueueState } from "@/lib/queue-service";

async function JoinQueueLoader() {
  await connection();
  const state = await getQueueState(null);
  return (
    <JoinQueueClient
      initialSettings={state.settings}
      initialSummary={state.summary}
    />
  );
}

export default function JoinQueuePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-neutral-50 text-sm text-neutral-500">
          Loading queue...
        </div>
      }
    >
      <JoinQueueLoader />
    </Suspense>
  );
}
