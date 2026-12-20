import React, { Suspense } from "react";
import { connection } from "next/server";
import { IPadDisplayClient } from "@/components/IPadDisplayClient";
import { LoadingDisplay } from "@/components/LoadingDisplay";
import { getQueueState } from "@/lib/queue-service";

async function IPadDisplayLoader() {
  await connection();
  const initialData = await getQueueState(null);
  return <IPadDisplayClient initialData={initialData} />;
}

export default function IPadSplitDisplayPage() {
  return (
    <Suspense
      fallback={<LoadingDisplay variant="ipad" label="Syncing live display..." />}
    >
      <IPadDisplayLoader />
    </Suspense>
  );
}
