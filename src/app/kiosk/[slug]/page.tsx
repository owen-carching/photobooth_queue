import React, { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { IPadDisplayClient } from "@/components/IPadDisplayClient";
import { LoadingDisplay } from "@/components/LoadingDisplay";
import { getQueueState, QueueRuleError } from "@/lib/queue-service";

async function KioskBySlugLoader({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await connection();
  const { slug } = await params;

  try {
    const initialData = await getQueueState(null, { slug });
    return <IPadDisplayClient initialData={initialData} />;
  } catch (error) {
    if (error instanceof QueueRuleError && error.status === 404) {
      notFound();
    }
    throw error;
  }
}

export default function KioskSlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={<LoadingDisplay variant="ipad" label="Syncing live display..." />}
    >
      <KioskBySlugLoader params={params} />
    </Suspense>
  );
}
