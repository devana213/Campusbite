import React, { Suspense } from "react";
import { CanteenClient } from "@/components/canteen/CanteenClient";

export default function CanteenPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-slate-500">
          Loading Smart Canteen...
        </div>
      }
    >
      <CanteenClient />
    </Suspense>
  );
}
