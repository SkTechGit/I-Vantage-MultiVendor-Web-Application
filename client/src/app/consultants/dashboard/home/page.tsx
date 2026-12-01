"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  consultantsApi,
  ConsultantProfilePrivate,
  ConsultantNotificationItem,
} from "@/lib/consultants.api";
import {
  Building2,
  ListChecks,
  Mail,
  Phone,
  ShieldCheck,
  Loader2,
  ArrowRight,
  Clock,
} from "lucide-react";

export default function ConsultantDashboardHomePage() {
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<ConsultantProfilePrivate | null>(null);
  const [notifications, setNotifications] = useState<ConsultantNotificationItem[]>([]);
  const [metrics, setMetrics] = useState({
    assignedProperties: 0,
    liveListings: 0,
    openLeads: 0,
    capacityTarget: 10,
  });

  useEffect(() => {
    consultantsApi
      .getMyOverview()
      .then((res) => {
        setProfile(res.profile);
        setNotifications(res.recentNotifications || []);
        setMetrics(res.metrics);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="py-16 flex items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-[#1E5BFF]" />
        <span>Loading your Consultant Overview...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Greeting Banner */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#1E5BFF]">
            Welcome Back
          </span>
          <h2 className="text-2xl font-black text-[#0A1F66] mt-0.5">
            {profile?.fullName || "i-VC Advisor"}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            {profile?.headline || "Manage your public consultant profile and assigned portfolio."}
          </p>
        </div>

        <Link
          href="/consultants/dashboard/profile"
          className="inline-flex items-center gap-2 rounded-xl bg-[#0A1F66] hover:bg-[#1E5BFF] text-white text-xs sm:text-sm font-bold px-4 py-2.5 transition shrink-0"
        >
          <span>Manage My Profile</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: "Assigned Properties",
            value: metrics.assignedProperties,
            hint: `Target capacity: ${metrics.capacityTarget}`,
            icon: Building2,
          },
          {
            label: "Live Listings",
            value: metrics.liveListings,
            hint: "Active workspace listings",
            icon: ListChecks,
          },
          {
            label: "Open Enquiries",
            value: metrics.openLeads,
            hint: "Client assistance pipeline",
            icon: Mail,
          },
          {
            label: "Profile Visibility",
            value: profile?.publicVisible ? "LIVE" : profile?.status || "DRAFT",
            hint:
              profile?.status === "PUBLISHED" && profile?.publicVisible
                ? "Visible on /consultants"
                : "Awaiting admin publish",
            icon: ShieldCheck,
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">{card.label}</span>
                <Icon className="h-4 w-4 text-[#1E5BFF]" />
              </div>
              <p className="text-2xl font-black text-[#0A1F66]">{card.value}</p>
              <p className="text-[11px] text-slate-500">{card.hint}</p>
            </div>
          );
        })}
      </div>

      {/* Official Assigned Contact Card + Recent Notifications */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
          <h3 className="text-base font-black text-[#0A1F66]">Official Assigned Contact</h3>
          <p className="text-xs text-slate-500">
            Official workspace phone and email assigned by i-VANTAGE Admin for client enquiries.
          </p>

          <div className="pt-2 space-y-2 text-sm">
            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <Phone className="h-4 w-4 text-[#1E5BFF]" />
              <span className="font-semibold text-slate-800">
                {profile?.officialPhone ? `+91 ${profile.officialPhone}` : "Not yet assigned"}
              </span>
            </div>
            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <Mail className="h-4 w-4 text-[#1E5BFF]" />
              <span className="font-semibold text-slate-800">
                {profile?.officialEmail || "Not yet assigned"}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Public visibility:{" "}
              <strong className={profile?.contactPublicApproved ? "text-emerald-700" : "text-slate-700"}>
                {profile?.contactPublicApproved
                  ? "Approved for public display"
                  : "Pending Admin Approval (Company Default shown)"}
              </strong>
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
          <h3 className="text-base font-black text-[#0A1F66]">Recent Alerts</h3>
          {notifications.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No recent notifications.</p>
          ) : (
            <div className="space-y-2.5">
              {notifications.map((n) => (
                <div
                  key={n._id}
                  className="p-3 rounded-xl border border-slate-100 bg-slate-50/70 space-y-1"
                >
                  <p className="text-xs font-bold text-slate-900">{n.title}</p>
                  <p className="text-xs text-slate-600">{n.message}</p>
                  <p className="text-[10px] text-slate-400 flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {new Date(n.createdAt).toLocaleString("en-IN")}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
