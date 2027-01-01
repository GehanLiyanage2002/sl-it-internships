"use client";

import {
  Bookmark,
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe,
  MapPin,
  Sparkles,
  Wallet,
} from "lucide-react";
import type { Internship } from "@/types/internship";

interface InternshipCardProps {
  internship: Internship;
  saved: boolean;
  onToggleSave: (id: string) => void;
  onSelect: (internship: Internship) => void;
  onTrackApply: (internship: Internship) => void;
}

const AVATAR_GRADIENTS = [
  "from-emerald-500 to-teal-600",
  "from-sky-500 to-indigo-600",
  "from-violet-500 to-purple-600",
  "from-amber-500 to-orange-600",
  "from-rose-500 to-pink-600",
  "from-cyan-500 to-blue-600",
];

function getAvatarGradient(company: string): string {
  let hash = 0;
  for (let i = 0; i < company.length; i++) {
    hash = (hash * 31 + company.charCodeAt(i)) % AVATAR_GRADIENTS.length;
  }
  return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length];
}

function getInitials(company: string): string {
  const words = company.trim().split(/\s+/);
  if (words.length >= 2) {
    return `${words[0][0] ?? ""}${words[1][0] ?? ""}`.toUpperCase();
  }
  return company.slice(0, 2).toUpperCase();
}

export function formatRelativeDate(iso: string): string {
  const diffMs = Date.now() - Date.parse(iso);
  if (!Number.isFinite(diffMs) || diffMs < 0) return "Just now";
  const days = Math.floor(diffMs / (24 * 60 * 60 * 1000));
  if (days === 0) return "Today";
  if (days === 1) return "1d ago";
  if (days < 7) return `${days}d ago`;
  const weeks = Math.floor(days / 7);
  return `${weeks}w ago`;
}

export function getDaysLeft(deadline: string | null): number | null {
  if (!deadline) return null;
  const target = Date.parse(deadline);
  if (!Number.isFinite(target)) return null;
  return Math.ceil((target - Date.now()) / (24 * 60 * 60 * 1000));
}

function workModeBadgeStyle(mode: Internship["workMode"]): string {
  switch (mode) {
    case "Remote":
      return "bg-emerald-50 text-emerald-700 ring-emerald-600/20";
    case "Hybrid":
      return "bg-sky-50 text-sky-700 ring-sky-600/20";
    default:
      return "bg-amber-50 text-amber-800 ring-amber-600/20";
  }
}

export function InternshipCard({
  internship,
  saved,
  onToggleSave,
  onSelect,
  onTrackApply,
}: InternshipCardProps) {
  const daysLeft = getDaysLeft(internship.deadline);
  const closingSoon = daysLeft !== null && daysLeft >= 0 && daysLeft <= 10;
  const visibleSkills = internship.skills.slice(0, 4);
  const extraSkills = Math.max(0, internship.skills.length - visibleSkills.length);

  return (
    <article
      data-testid="internship-card"
      className="group relative flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-lg hover:shadow-slate-900/5"
    >
      <div>
        {/* Top Row: Company Avatar + Title + Save */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${getAvatarGradient(
                internship.company
              )} text-sm font-extrabold text-white shadow-sm`}
              aria-hidden="true"
            >
              {getInitials(internship.company)}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-slate-600 truncate">
                  {internship.company}
                </span>
                {internship.verified && (
                  <CheckCircle2
                    className="h-3.5 w-3.5 shrink-0 text-emerald-500"
                    aria-label="Verified listing"
                  />
                )}
                {internship.featured && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 ring-1 ring-inset ring-amber-500/20">
                    <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                    Featured
                  </span>
                )}
              </div>
              <h3 className="mt-1 text-base font-bold leading-snug text-slate-900 group-hover:text-emerald-700 transition-colors">
                <button
                  type="button"
                  onClick={() => onSelect(internship)}
                  className="text-left focus:outline-none focus-visible:underline"
                >
                  {internship.title}
                </button>
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onToggleSave(internship.id)}
            aria-label={saved ? "Remove from saved internships" : "Save internship"}
            aria-pressed={saved}
            data-testid={`save-btn-${internship.id}`}
            className={`shrink-0 rounded-xl p-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
              saved
                ? "bg-emerald-50 text-emerald-600"
                : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            }`}
          >
            <Bookmark className={`h-4 w-4 ${saved ? "fill-emerald-600" : ""}`} />
          </button>
        </div>

        {/* Metadata Pills */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-semibold ring-1 ring-inset ${workModeBadgeStyle(
              internship.workMode
            )}`}
          >
            {internship.workMode}
          </span>
          <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700">
            {internship.category}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 font-medium text-indigo-700">
            <Globe className="h-3 w-3" aria-hidden="true" />
            {internship.sourcePlatform}
          </span>
          {internship.trustedDomain && internship.verified && (
            <span
              data-testid="verified-live-pill"
              className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20"
            >
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              Verified Live
            </span>
          )}
        </div>

        {/* Summary */}
        <p className="mt-3 text-sm leading-relaxed text-slate-600 line-clamp-2">
          {internship.summary}
        </p>

        {/* Location & Stipend */}
        <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            {internship.location}
          </span>
          {internship.stipend && (
            <span className="inline-flex items-center gap-1 font-medium text-slate-700">
              <Wallet className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
              {internship.stipend}
            </span>
          )}
          {internship.duration && (
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              {internship.duration}
            </span>
          )}
        </div>

        {/* Skills */}
        {visibleSkills.length > 0 && (
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            {visibleSkills.map((skill) => (
              <span
                key={skill}
                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700"
              >
                {skill}
              </span>
            ))}
            {extraSkills > 0 && (
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                +{extraSkills}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span>Posted {formatRelativeDate(internship.postedAt)}</span>
          {closingSoon && daysLeft !== null && (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 font-semibold text-rose-700">
              <CalendarClock className="h-3 w-3" aria-hidden="true" />
              {daysLeft === 0 ? "Closes today" : `${daysLeft}d left`}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSelect(internship)}
            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
          >
            Details
          </button>
          <a
            href={internship.applyUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onTrackApply(internship)}
            data-testid={`apply-link-${internship.id}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700"
          >
            Apply
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>
    </article>
  );
}
