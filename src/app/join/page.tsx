import React, { Suspense } from "react";
import { connection } from "next/server";
import { JoinQueueClient } from "@/components/JoinQueueClient";
import { LoadingDisplay } from "@/components/LoadingDisplay";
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
      fallback={<LoadingDisplay variant="mobile" label="Loading queue..." />}
    >
      <JoinQueueLoader />
    </Suspense>
  );
}
