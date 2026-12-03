import React, { Suspense } from "react";
import { ExploreClient } from "@/components/explore/ExploreClient";

export default function ExplorePage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-slate-500">
          Loading Campus Marketplaces...
        </div>
      }
    >
      <ExploreClient />
    </Suspense>
  );
}
