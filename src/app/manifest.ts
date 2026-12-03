import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CampusBite — Amrita Coimbatore",
    short_name: "CampusBite",
    description:
      "Your Campus. Your Food. Your Earnings. Smart canteen ordering, QuickBite pickup slots, and student marketplaces for Amrita Vishwa Vidyapeetham, Ettimadai.",
    start_url: "/",
    display: "standalone",
    background_color: "#F8FAFC",
    theme_color: "#FF6B00",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
