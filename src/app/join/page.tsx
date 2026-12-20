import React, { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { JoinQueueClient } from "@/components/JoinQueueClient";
import { LoadingDisplay } from "@/components/LoadingDisplay";
import { getQueueState, QueueRuleError } from "@/lib/queue-service";

async function JoinQueueLoader({
  searchParams,
}: {
  searchParams: Promise<{ queue?: string }>;
}) {
  await connection();
  const resolved = await searchParams;
  const slug = resolved?.queue?.trim() || null;

  try {
    const state = await getQueueState(null, slug ? { slug } : undefined);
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

export default function JoinQueuePage({
  searchParams,
}: {
  searchParams: Promise<{ queue?: string }>;
}) {
  return (
    <Suspense
      fallback={<LoadingDisplay variant="mobile" label="Loading queue..." />}
    >
      <JoinQueueLoader searchParams={searchParams} />
    </Suspense>
  );
}
