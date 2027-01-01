"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  Sparkles,
  Wand2,
} from "lucide-react";
import {
  INTERNSHIP_CATEGORIES,
  SOURCE_PLATFORMS,
  WORK_MODES,
  type InternshipCategory,
  type SourcePlatform,
  type WorkMode,
} from "@/types/internship";

export default function SubmitInternshipPage() {
  const [rawPaste, setRawPaste] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [extractMessage, setExtractMessage] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [company, setCompany] = useState("");
  const [category, setCategory] = useState<InternshipCategory>("Software Engineering");
  const [workMode, setWorkMode] = useState<WorkMode>("Hybrid");
  const [location, setLocation] = useState("Colombo, Sri Lanka");
  const [sourcePlatform, setSourcePlatform] = useState<SourcePlatform>("Company Careers");
  const [applyUrl, setApplyUrl] = useState("");
  const [summary, setSummary] = useState("");
  const [skillsInput, setSkillsInput] = useState("");
  const [stipend, setStipend] = useState("");
  const [duration, setDuration] = useState("6 Months");
  const [deadline, setDeadline] = useState("");
  const [submittedBy, setSubmittedBy] = useState("");
  const [websiteHp, setWebsiteHp] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleAiExtract = async () => {
    if (rawPaste.trim().length < 30) {
      setExtractMessage("Please paste at least 30 characters of a job post first.");
      return;
    }
    setExtracting(true);
    setExtractMessage(null);
    try {
      const res = await fetch("/api/submissions/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: rawPaste, applyUrl }),
      });
      const json = await res.json();
      if (!res.ok) {
        setExtractMessage(json.error || "Could not extract job details.");
        return;
      }
      const ext = json.extracted;
      if (ext.title) setTitle(ext.title);
      if (ext.company) setCompany(ext.company);
      if (ext.category) setCategory(ext.category);
      if (ext.workMode) setWorkMode(ext.workMode);
      if (ext.location) setLocation(ext.location);
      if (ext.summary) setSummary(ext.summary);
      if (Array.isArray(ext.skills) && ext.skills.length > 0) {
        setSkillsInput(ext.skills.join(", "));
      }
      if (ext.stipend) setStipend(ext.stipend);
      if (ext.duration) setDuration(ext.duration);
      if (ext.deadline) setDeadline(ext.deadline);

      setExtractMessage(
        json.usedGemini
          ? "Auto-filled using Google Gemini AI! Please review before submitting."
          : "Auto-filled using smart parser! Please review before submitting."
      );
    } catch {
      setExtractMessage("Network error while extracting details.");
    } finally {
      setExtracting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setFieldErrors({});
    setSuccessMsg(null);

    const skills = skillsInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12);

    try {
      const res = await fetch("/api/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          company,
          category,
          workMode,
          location,
          sourcePlatform,
          applyUrl,
          summary,
          skills,
          stipend: stipend || null,
          duration: duration || null,
          deadline: deadline || null,
          submittedBy: submittedBy || null,
          website_hp: websiteHp,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Submission failed. Please check the form.");
        if (json.fieldErrors) setFieldErrors(json.fieldErrors);
        return;
      }

      setSuccessMsg(json.message || "Internship submitted for verification!");
      setTitle("");
      setCompany("");
      setApplyUrl("");
      setSummary("");
      setSkillsInput("");
      setStipend("");
      setDeadline("");
      setRawPaste("");
    } catch {
      setError("Network error while submitting. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-emerald-600"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Internships
      </Link>

      <div className="mt-4">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
          Submit an IT Internship in Sri Lanka
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Found an internship on LinkedIn, TopJobs, Rooster, or a company website? Share the
          official link below. All submissions are verified for safety before appearing live.
        </p>
      </div>

      {/* AI Auto-fill Card */}
      <div className="mt-6 rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/70 to-sky-50/70 p-5">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <Sparkles className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          Optional: AI Smart Auto-Fill
        </div>
        <p className="mt-1 text-xs text-slate-600">
          Paste a raw job posting from LinkedIn or a company page and let our parser (powered by
          Gemini AI when configured) extract the role, skills, and summary automatically.
        </p>
        <textarea
          rows={3}
          value={rawPaste}
          onChange={(e) => setRawPaste(e.target.value)}
          placeholder="Paste the job title, company, and description here..."
          className="mt-3 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={extracting}
            onClick={handleAiExtract}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-50 transition"
          >
            {extracting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Wand2 className="h-3.5 w-3.5" />
            )}
            Auto-Fill Form
          </button>
          {extractMessage && (
            <span className="text-xs font-medium text-emerald-800">{extractMessage}</span>
          )}
        </div>
      </div>

      {/* Main Submission Form */}
      <form
        onSubmit={handleSubmit}
        noValidate
        data-testid="submission-form"
        className="mt-6 space-y-5 rounded-2xl border border-slate-200 bg-white p-6 sm:p-7 shadow-xs"
      >
        {successMsg && (
          <div
            role="status"
            data-testid="submission-success"
            className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"
          >
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" />
            <div>
              <p className="font-bold">Submission Received</p>
              <p className="mt-0.5">{successMsg}</p>
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            data-testid="submission-error"
            className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-800"
          >
            {error}
          </div>
        )}

        {/* Anti-spam honeypot field — hidden from humans */}
        <div className="hidden" aria-hidden="true">
          <label htmlFor="website_hp">Leave blank</label>
          <input
            id="website_hp"
            name="website_hp"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={websiteHp}
            onChange={(e) => setWebsiteHp(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="sub-title" className="block text-xs font-bold text-slate-700 mb-1.5">
              Internship Title *
            </label>
            <input
              id="sub-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Software Engineering Intern"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
            {fieldErrors.title && (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.title[0]}</p>
            )}
          </div>

          <div>
            <label htmlFor="sub-company" className="block text-xs font-bold text-slate-700 mb-1.5">
              Company Name *
            </label>
            <input
              id="sub-company"
              required
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="e.g. WSO2, IFS, 99x"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
            {fieldErrors.company && (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.company[0]}</p>
            )}
          </div>
        </div>

        <div>
          <label htmlFor="sub-apply-url" className="block text-xs font-bold text-slate-700 mb-1.5">
            Original Apply URL (HTTPS) *
          </label>
          <input
            id="sub-apply-url"
            type="url"
            required
            value={applyUrl}
            onChange={(e) => setApplyUrl(e.target.value)}
            placeholder="https://company.com/careers/software-intern"
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          />
          {fieldErrors.applyUrl && (
            <p className="mt-1 text-xs text-rose-600" data-testid="applyUrl-error">
              {fieldErrors.applyUrl[0]}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="sub-category" className="block text-xs font-bold text-slate-700 mb-1.5">
              IT Category *
            </label>
            <select
              id="sub-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as InternshipCategory)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
            >
              {INTERNSHIP_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sub-workmode" className="block text-xs font-bold text-slate-700 mb-1.5">
              Work Mode *
            </label>
            <select
              id="sub-workmode"
              value={workMode}
              onChange={(e) => setWorkMode(e.target.value as WorkMode)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
            >
              {WORK_MODES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sub-source" className="block text-xs font-bold text-slate-700 mb-1.5">
              Original Source *
            </label>
            <select
              id="sub-source"
              value={sourcePlatform}
              onChange={(e) => setSourcePlatform(e.target.value as SourcePlatform)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
            >
              {SOURCE_PLATFORMS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="sub-location" className="block text-xs font-bold text-slate-700 mb-1.5">
              Location *
            </label>
            <input
              id="sub-location"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Colombo, Sri Lanka"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="sub-stipend" className="block text-xs font-bold text-slate-700 mb-1.5">
              Stipend / Allowance
            </label>
            <input
              id="sub-stipend"
              value={stipend}
              onChange={(e) => setStipend(e.target.value)}
              placeholder="e.g. LKR 45,000 / month"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="sub-deadline" className="block text-xs font-bold text-slate-700 mb-1.5">
              Closing Date
            </label>
            <input
              id="sub-deadline"
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="sub-skills" className="block text-xs font-bold text-slate-700 mb-1.5">
            Skills / Tech Stack (comma-separated)
          </label>
          <input
            id="sub-skills"
            value={skillsInput}
            onChange={(e) => setSkillsInput(e.target.value)}
            placeholder="React, TypeScript, Node.js, PostgreSQL"
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="sub-summary" className="block text-xs font-bold text-slate-700 mb-1.5">
            Role Summary *
          </label>
          <textarea
            id="sub-summary"
            required
            rows={4}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Briefly describe what the intern will build or learn..."
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          />
          {fieldErrors.summary && (
            <p className="mt-1 text-xs text-rose-600">{fieldErrors.summary[0]}</p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="sub-duration" className="block text-xs font-bold text-slate-700 mb-1.5">
              Duration
            </label>
            <input
              id="sub-duration"
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              placeholder="e.g. 6 Months"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="sub-by" className="block text-xs font-bold text-slate-700 mb-1.5">
              Your Name or Email (Optional)
            </label>
            <input
              id="sub-by"
              value={submittedBy}
              onChange={(e) => setSubmittedBy(e.target.value)}
              placeholder="HR Team / Student Name"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-t border-slate-100 pt-5">
          <p className="flex items-center gap-1.5 text-xs text-slate-500">
            <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
            Protected by URL validation, rate limiting &amp; admin review.
          </p>
          <button
            type="submit"
            disabled={submitting}
            data-testid="submit-internship-btn"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50 transition"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Submit for Review
          </button>
        </div>
      </form>
    </div>
  );
}
