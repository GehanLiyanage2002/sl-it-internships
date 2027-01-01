"use client";

import { useEffect } from "react";
import {
  Bookmark,
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe,
  MapPin,
  ShieldCheck,
  Wallet,
  X,
} from "lucide-react";
import type { Internship } from "@/types/internship";
import { formatRelativeDate } from "@/components/InternshipCard";

interface InternshipModalProps {
  internship: Internship | null;
  saved: boolean;
  onClose: () => void;
  onToggleSave: (id: string) => void;
  onTrackApply: (internship: Internship) => void;
}

export function InternshipModal({
  internship,
  saved,
  onClose,
  onToggleSave,
  onTrackApply,
}: InternshipModalProps) {
  useEffect(() => {
    if (!internship) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [internship, onClose]);

  if (!internship) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="internship-modal-title"
      data-testid="internship-detail-modal"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white p-6 sm:p-7 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-700">
              <span>{internship.company}</span>
              {internship.verified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  Verified
                </span>
              )}
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-indigo-700">
                <Globe className="h-3 w-3" aria-hidden="true" />
                {internship.sourcePlatform}
              </span>
            </div>
            <h2
              id="internship-modal-title"
              className="mt-1.5 text-xl sm:text-2xl font-extrabold text-slate-900"
            >
              {internship.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Key Metadata Grid */}
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-2xl border border-slate-100 bg-slate-50 p-4 text-xs">
          <div>
            <span className="text-slate-500 block">Location</span>
            <span className="mt-0.5 inline-flex items-center gap-1 font-semibold text-slate-900">
              <MapPin className="h-3.5 w-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
              {internship.location}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Work Mode</span>
            <span className="mt-0.5 font-semibold text-slate-900 block">
              {internship.workMode}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Duration</span>
            <span className="mt-0.5 inline-flex items-center gap-1 font-semibold text-slate-900">
              <Clock className="h-3.5 w-3.5 text-sky-600 shrink-0" aria-hidden="true" />
              {internship.duration || "6 Months"}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Allowance / Stipend</span>
            <span className="mt-0.5 inline-flex items-center gap-1 font-semibold text-slate-900">
              <Wallet className="h-3.5 w-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
              {internship.stipend || "Not disclosed"}
            </span>
          </div>
        </div>

        {/* Summary */}
        <div className="mt-5">
          <h3 className="text-sm font-bold text-slate-900">Role Overview</h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            {internship.summary}
          </p>
        </div>

        {/* Requirements */}
        {internship.requirements.length > 0 && (
          <div className="mt-5">
            <h3 className="text-sm font-bold text-slate-900">What Employers Look For</h3>
            <ul className="mt-2 space-y-2 text-sm text-slate-600">
              {internship.requirements.map((req, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                  <span>{req}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Skills */}
        {internship.skills.length > 0 && (
          <div className="mt-5">
            <h3 className="text-sm font-bold text-slate-900">Key Technologies &amp; Skills</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {internship.skills.map((skill) => (
                <span
                  key={skill}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700"
                >
                  {skill}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Safe Redirect Transparency Box */}
        <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs text-emerald-950">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                {internship.trustedDomain
                  ? "Verified Trusted Employer / Portal Link"
                  : "Direct External Application"}
              </p>
              <p className="mt-0.5 text-emerald-900/80">
                Clicking below opens the original posting on{" "}
                <strong className="font-semibold">
                  {internship.companyDomain || internship.sourcePlatform}
                </strong>{" "}
                in a new tab. Posted {formatRelativeDate(internship.postedAt)}
                {internship.deadline ? ` • Closing date: ${internship.deadline}` : ""}
                {internship.httpStatus ? ` • Link status: HTTP ${internship.httpStatus} Live` : ""}.
              </p>
            </div>
          </div>
        </div>

        {/* Footer Buttons */}
        <div className="mt-6 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
          <button
            type="button"
            onClick={() => onToggleSave(internship.id)}
            className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
              saved
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            <Bookmark className={`h-4 w-4 ${saved ? "fill-emerald-600" : ""}`} />
            {saved ? "Saved to Bookmarks" : "Save for Later"}
          </button>

          <a
            href={internship.applyUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onTrackApply(internship)}
            data-testid="modal-apply-button"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-700"
          >
            <CalendarClock className="h-4 w-4 hidden" aria-hidden="true" />
            Apply on Original Site
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>
      </div>
    </div>
  );
}
