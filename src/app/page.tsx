import React, { Suspense } from "react";
import { connection } from "next/server";
import { IPadDisplayClient } from "@/components/IPadDisplayClient";
import { getQueueState } from "@/lib/queue-service";

async function IPadDisplayLoader() {
  await connection();
  const initialData = await getQueueState(null);
  return <IPadDisplayClient initialData={initialData} />;
}

export default function IPadSplitDisplayPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-neutral-50 text-sm text-neutral-500">
          Loading display...
        </div>
      }
    >
      <IPadDisplayLoader />
    </Suspense>
  );
}
