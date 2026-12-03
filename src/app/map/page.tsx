import React, { Suspense } from "react";
import { CampusMapClient } from "@/components/map/CampusMapClient";

export default function MapPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-slate-500">
          Loading Ettimadai Campus Map...
        </div>
      }
    >
      <CampusMapClient />
    </Suspense>
  );
}
