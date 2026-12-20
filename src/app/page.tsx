import React, { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { IPadDisplayClient } from "@/components/IPadDisplayClient";
import { LoadingDisplay } from "@/components/LoadingDisplay";
import { getQueueState, QueueRuleError } from "@/lib/queue-service";

async function IPadDisplayLoader({
  searchParams,
}: {
  searchParams: Promise<{ queue?: string }>;
}) {
  await connection();
  const resolved = await searchParams;
  const slug = resolved?.queue?.trim() || null;

  try {
    const initialData = await getQueueState(null, slug ? { slug } : undefined);
    return <IPadDisplayClient initialData={initialData} />;
  } catch (error) {
    if (error instanceof QueueRuleError && error.status === 404) {
      notFound();
    }
    throw error;
  }
}

export default function IPadSplitDisplayPage({
  searchParams,
}: {
  searchParams: Promise<{ queue?: string }>;
}) {
  return (
    <Suspense
      fallback={<LoadingDisplay variant="ipad" label="Syncing live display..." />}
    >
      <IPadDisplayLoader searchParams={searchParams} />
    </Suspense>
  );
}
