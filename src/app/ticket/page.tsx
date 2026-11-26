import React, { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { RomanticFrame } from "@/components/RomanticFrame";
import { TicketLiveClient } from "@/components/TicketLiveClient";

export default function TicketPage() {
  return (
    <Suspense
      fallback={
        <RomanticFrame variant="mobile">
          <main className="mx-auto flex min-h-dvh w-full max-w-md items-center justify-center px-5">
            <div className="romantic-card flex flex-col items-center rounded-3xl p-10 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-[#9E1B32]" />
              <p className="mt-3 font-serif text-lg italic text-[#5B2E3C]">
                Loading your ticket...
              </p>
            </div>
          </main>
        </RomanticFrame>
      }
    >
      <TicketLiveClient />
    </Suspense>
  );
}
