"use client";

import React, { useState } from "react";
import { ShieldCheck, FileText, Trash2, CheckCircle2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { Badge, Button, Card } from "@/components/ui/primitives";

export default function LegalPage() {
  const { user, toast } = useApp();
  const [reason, setReason] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const handleDataDeletionRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast.error("Please sign in to submit an account data deletion request.");
      return;
    }
    const res = await fetch("/api/student/extras", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "submit_complaint",
        subject: "Account Data Deletion Request",
        description:
          reason || `User ${user.email} requested full account data deletion.`,
      }),
    });
    if (res.ok) {
      setSubmitted(true);
      toast.success("Data deletion request logged for admin processing.");
    }
  };

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <Badge variant="orange">Pilot Legal &amp; Compliance Drafts</Badge>
        <h1 className="mt-2 text-2xl font-extrabold text-slate-900">
          CampusBite Terms, Privacy &amp; Partner Guidelines
        </h1>
        <p className="mt-1 text-xs text-slate-500">
          Draft legal texts for Amrita Vishwa Vidyapeetham, Coimbatore pilot
          review. Must be reviewed and approved by campus administration before
          public launch.
        </p>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <FileText className="h-4 w-4 text-[#FF6B00]" />
            Student Terms of Use
          </h2>
          <ul className="mt-3 space-y-2 text-xs text-slate-600">
            <li>• CampusBite accounts are restricted to institutional emails.</li>
            <li>• QuickBite pickup slots must be collected within the slot window.</li>
            <li>• Hostel sellers operate on a strictly pickup-only basis.</li>
            <li>• Prototype UPI payments do not process real money until Razorpay production activation.</li>
          </ul>
        </Card>

        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Privacy &amp; Location Policy
          </h2>
          <ul className="mt-3 space-y-2 text-xs text-slate-600">
            <li>• Hostel sellers never store or expose personal phone numbers.</li>
            <li>• Exact hostel pickup spots are shared only with a buyer whose order is accepted.</li>
            <li>• Delivery partner GPS is scoped strictly to the active order and deleted upon completion/cancellation.</li>
          </ul>
        </Card>

        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <ShieldCheck className="h-4 w-4 text-blue-600" />
            Delivery Partner Terms
          </h2>
          <ul className="mt-3 space-y-2 text-xs text-slate-600">
            <li>• Partners must verify campus ID before going online.</li>
            <li>• Tamper-evident seal numbers and handover OTPs are required at pickup/drop.</li>
            <li>• Tampering reports immediately suspend partner access pending admin review.</li>
          </ul>
        </Card>
      </div>

      <Card className="max-w-xl p-5">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Trash2 className="h-4 w-4 text-red-600" />
          Request Account &amp; Data Deletion
        </h2>
        {submitted ? (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4" />
            Your data deletion ticket has been submitted to Super Admin.
          </div>
        ) : (
          <form onSubmit={handleDataDeletionRequest} className="mt-3 space-y-3">
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Optional note for data deletion request..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <Button type="submit" variant="danger" size="sm">
              Submit Data Deletion Request
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}
