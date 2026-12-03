// Survey Validation Data — 135 Students (Amrita Vishwa Vidyapeetham, Coimbatore)
// Note: These findings reflect the 135-student survey sample and should not be generalized
// as representative of every student on campus.

export const SURVEY_VALIDATION = {
  sampleSize: 135,
  disclaimer:
    "Based on a campus survey of 135 student respondents at Amrita Coimbatore. Findings reflect the surveyed sample and are not claimed as representative of the entire student population.",
  keyFindings: [
    {
      label: "Long canteen queues",
      percentage: 86.7,
      detail: "Reported facing long queues at campus canteens",
    },
    {
      label: "Food unavailable after ordering",
      percentage: 71.9,
      detail: "Experienced items becoming unavailable after reaching counter/ordering",
    },
    {
      label: "Prefer advance ordering & pickup",
      percentage: 87.4,
      detail: "Preferred advance time-slot booking to skip queues",
    },
    {
      label: "Want real-time availability",
      percentage: 95.6,
      detail: "Wanted live stock and menu availability updates",
    },
    {
      label: "Interested in night snack sellers",
      percentage: 80.7,
      detail: "Expressed interest in ordering from verified night snack vendors",
    },
    {
      label: "Would definitely/probably use app",
      percentage: 91.1,
      detail: "Indicated they would definitely or probably use CampusBite",
    },
    {
      label: "Insufficient tables & chairs",
      percentage: 66.7,
      detail: "Reported insufficient canteen seating during peak hours",
    },
    {
      label: "Excessive waiting time",
      percentage: 65.9,
      detail: "Reported excessive waiting time for food preparation & pickup",
    },
    {
      label: "High food prices concern",
      percentage: 43.0,
      detail: "Identified high food prices / extra charges as a problem",
    },
  ],
  convenienceFeeBreakdown: {
    total: 135,
    willing: 50,
    dependsOnAmount: 63,
    unwilling: 22,
  },
  deliveryPartnerBreakdown: {
    nonEmptyResponses: 48,
    dependsOnPayment: 22,
    maybe: 10,
    no: 14,
    yesDefinitely: 1,
    other: 1,
  },
} as const;

export const AMRITA_CAMPUS_CENTER = {
  name: "Amrita Vishwa Vidyapeetham, Coimbatore (Ettimadai Campus)",
  // General Ettimadai campus center coordinate for initial Google Maps viewport
  lat: 10.9027,
  lng: 76.9006,
  defaultZoom: 16,
} as const;

export const ORDER_STATUS_LABELS: Record<string, { label: string; color: string }> = {
  pending: { label: "Order Placed", color: "bg-amber-100 text-amber-800 border-amber-200" },
  accepted: { label: "Accepted", color: "bg-blue-100 text-blue-800 border-blue-200" },
  preparing: { label: "Preparing", color: "bg-orange-100 text-orange-800 border-orange-200" },
  ready: { label: "Ready for Pickup", color: "bg-emerald-100 text-emerald-800 border-emerald-200" },
  picked_up: { label: "Picked Up", color: "bg-indigo-100 text-indigo-800 border-indigo-200" },
  out_for_delivery: { label: "Out for Delivery", color: "bg-violet-100 text-violet-800 border-violet-200" },
  delivered: { label: "Completed", color: "bg-green-100 text-green-800 border-green-200" },
  cancelled: { label: "Cancelled", color: "bg-red-100 text-red-800 border-red-200" },
};

export const TABLE_TIME_SLOTS = [
  "11:45 AM – 12:15 PM",
  "12:15 PM – 12:45 PM",
  "12:45 PM – 01:15 PM",
  "01:15 PM – 01:45 PM",
  "04:30 PM – 05:00 PM",
  "07:30 PM – 08:00 PM",
] as const;
