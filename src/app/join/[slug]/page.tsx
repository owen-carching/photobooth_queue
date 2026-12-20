import React, { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { JoinQueueClient } from "@/components/JoinQueueClient";
import { LoadingDisplay } from "@/components/LoadingDisplay";
import { getQueueState, QueueRuleError } from "@/lib/queue-service";

async function JoinBySlugLoader({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await connection();
  const { slug } = await params;

  try {
    const state = await getQueueState(null, { slug });
    return (
      <JoinQueueClient
        initialSettings={state.settings}
        initialSummary={state.summary}
      />
    );
  } catch (error) {
    if (error instanceof QueueRuleError && error.status === 404) {
      notFound();
    }
    throw error;
  }
}

export default function JoinSlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={<LoadingDisplay variant="mobile" label="Loading queue..." />}
    >
      <JoinBySlugLoader params={params} />
    </Suspense>
  );
}
