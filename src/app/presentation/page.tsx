"use client";

import React from "react";
import Link from "next/link";
import {
  BarChart3,
  CheckCircle2,
  Clock,
  Bike,
  Layers,
  MapPin,
  Store,
  Cpu,
  Rocket,
  AlertCircle,
} from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { SURVEY_VALIDATION } from "@/lib/constants";

export default function PresentationPage() {
  const { keyFindings, convenienceFeeBreakdown, deliveryPartnerBreakdown } =
    SURVEY_VALIDATION;

  return (
    <div className="space-y-6">
      {/* Hero */}
      <Card className="border-orange-200 bg-gradient-to-br from-[#FF6B00] to-amber-500 p-6 text-white">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <Badge variant="slate">Hackathon Presentation &amp; Research</Badge>
            <h1 className="mt-2 text-2xl font-extrabold sm:text-3xl">
              CampusBite — Amrita Vishwa Vidyapeetham, Coimbatore
            </h1>
            <p className="mt-1 text-sm text-orange-50">
              Your Campus. Your Food. Your Earnings. A student-powered campus
              food ordering, QuickBite advance booking, satellite navigation, and
              local commerce ecosystem.
            </p>
          </div>
          <Link href="/canteen">
            <Button variant="outline" className="bg-white text-[#FF6B00]">
              Try Live Prototype
            </Button>
          </Link>
        </div>
      </Card>

      {/* Problem Statement */}
      <Card className="p-6">
        <h2 className="text-lg font-extrabold text-slate-900">
          1. Campus Problem Statement (Ettimadai)
        </h2>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {[
            "1. Long queues at college canteens during peak break hours.",
            "2. Food items becoming unavailable after students reach the counter or place an order.",
            "3. Lack of real-time menu and transparent price updates.",
            "4. Limited food options, especially late at night.",
            "5. Insufficient canteen seating capacity.",
            "6. Hidden or unclear parcel and takeaway charges.",
            "7. Difficulty locating hostel shops, night vendors, and festival stalls.",
            "8. Conventional delivery apps do not serve internal campus buildings.",
            "9. Students are reluctant to pay expensive commercial delivery charges.",
            "10. Student runners are unmotivated to deliver for tiny payouts without batching.",
          ].map((item) => (
            <div
              key={item}
              className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700"
            >
              {item}
            </div>
          ))}
        </div>
      </Card>

      {/* Survey Validation (135 Students) */}
      <Card className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
            <BarChart3 className="h-5 w-5 text-[#FF6B00]" />
            2. User Research &amp; Survey Validation (n ={" "}
            {SURVEY_VALIDATION.sampleSize} Students)
          </h2>
          <Badge variant="orange">Sample Size: 135 Respondents</Badge>
        </div>

        <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{SURVEY_VALIDATION.disclaimer}</span>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {keyFindings.map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-slate-200 p-4"
            >
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-extrabold text-[#FF6B00]">
                  {stat.percentage}%
                </span>
                <span className="text-[11px] font-semibold text-slate-400">
                  n=135 sample
                </span>
              </div>
              <div className="mt-1 text-sm font-bold text-slate-900">
                {stat.label}
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-[#FF6B00]"
                  style={{ width: `${stat.percentage}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-slate-500">{stat.detail}</p>
            </div>
          ))}
        </div>

        {/* Convenience Fee & Delivery Partner Breakdown */}
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs">
            <h3 className="text-sm font-bold text-slate-900">
              Convenience Fee Willingness (n = {convenienceFeeBreakdown.total})
            </h3>
            <ul className="mt-2 space-y-1.5 text-slate-700">
              <li>
                • <strong>{convenienceFeeBreakdown.willing}</strong> respondents
                willing to pay a small convenience fee
              </li>
              <li>
                • <strong>{convenienceFeeBreakdown.dependsOnAmount}</strong>{" "}
                said willingness depends on the fee amount
              </li>
              <li>
                • <strong>{convenienceFeeBreakdown.unwilling}</strong> did not
                want to pay a convenience fee
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs">
            <h3 className="text-sm font-bold text-slate-900">
              Delivery Partner Interest (n ={" "}
              {deliveryPartnerBreakdown.nonEmptyResponses} non-empty responses)
            </h3>
            <ul className="mt-2 space-y-1.5 text-slate-700">
              <li>
                • <strong>{deliveryPartnerBreakdown.dependsOnPayment}</strong>{" "}
                would consider delivery depending on payment
              </li>
              <li>
                • <strong>{deliveryPartnerBreakdown.maybe}</strong> said maybe •{" "}
                <strong>{deliveryPartnerBreakdown.yesDefinitely}</strong> said
                yes definitely
              </li>
              <li>
                • <strong>{deliveryPartnerBreakdown.no}</strong> said no •{" "}
                <strong>{deliveryPartnerBreakdown.other}</strong> gave another
                response
              </li>
            </ul>
          </div>
        </div>
      </Card>

      {/* 6 Major Innovations */}
      <Card className="p-6">
        <h2 className="text-lg font-extrabold text-slate-900">
          3. Six Core Innovations
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              icon: Bike,
              title: "1. Campus-Specific Student Delivery",
              desc: "Peer-to-peer delivery inside Ettimadai hostels and blocks with atomic single-winner claiming.",
            },
            {
              icon: Layers,
              title: "2. Affordable Group Batch Delivery",
              desc: "Automatic batching combines nearby hostel orders so students pay less while runners earn ₹17–₹34+ per trip.",
            },
            {
              icon: Clock,
              title: "3. QuickBite Advance Slot Booking",
              desc: "Movie-ticket style capped pickup time slots with unique QR verification at express counters.",
            },
            {
              icon: CheckCircle2,
              title: "4. Real-Time Canteen Stock Sync",
              desc: "Live SSE / Supabase Realtime stock updates prevent overselling and disappointed counter visits.",
            },
            {
              icon: MapPin,
              title: "5. Satellite Campus Navigation",
              desc: "Google Maps satellite view with admin-verified campus coordinates and live order-scoped GPS tracking.",
            },
            {
              icon: Store,
              title: "6. Student-Operated Local Marketplace",
              desc: "Verified hostel snack sellers, late-night vendors, and Anokha festival food stalls in one app.",
            },
          ].map((inn) => {
            const Icon = inn.icon;
            return (
              <div
                key={inn.title}
                className="rounded-2xl border border-slate-200 p-4"
              >
                <Icon className="h-6 w-6 text-[#FF6B00]" />
                <h3 className="mt-2 text-sm font-bold text-slate-900">
                  {inn.title}
                </h3>
                <p className="mt-1 text-xs text-slate-600">{inn.desc}</p>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Tech Stack & Impact */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-6">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
            <Cpu className="h-5 w-5 text-[#FF6B00]" />
            4. Technology Stack &amp; Architecture
          </h2>
          <ul className="mt-3 space-y-2 text-xs text-slate-700">
            <li>
              <strong>Frontend:</strong> Next.js 16 (App Router), React,
              TypeScript, Tailwind CSS, Lucide Icons, QR Code generation
            </li>
            <li>
              <strong>Backend &amp; Security:</strong> Next.js API Routes, Zod
              validation, server-side price calculation, atomic locks/RPCs
            </li>
            <li>
              <strong>Database &amp; Realtime:</strong> Supabase PostgreSQL +
              RLS + Realtime + Storage (with local persistent demo fallback)
            </li>
            <li>
              <strong>Mapping:</strong> Google Maps JavaScript API (Satellite
              imagery, Directions, Browser Geolocation)
            </li>
          </ul>
        </Card>

        <Card className="p-6">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
            <Rocket className="h-5 w-5 text-emerald-600" />
            5. Campus Impact &amp; Future Scope
          </h2>
          <ul className="mt-3 space-y-2 text-xs text-slate-700">
            <li>
              • Cuts canteen counter congestion via capped QuickBite pickup
              slots &amp; table reservations.
            </li>
            <li>
              • Creates micro-income &amp; gamified rewards for student runners
              without leaving campus.
            </li>
            <li>
              • Empowers student entrepreneurs during hostel evenings and
              campus festivals.
            </li>
            <li>
              • <strong>Future Scope:</strong> Official Amrita SSO login,
              verified UPI payment gateway (Razorpay), smart kitchen display
              tablets, and multi-campus expansion.
            </li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
