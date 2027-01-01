"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  Building2,
  Filter,
  Flame,
  Layers,
  PlusCircle,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import {
  INTERNSHIP_CATEGORIES,
  SOURCE_PLATFORMS,
  WORK_MODES,
  type AutoSyncStatus,
  type Internship,
  type InternshipListResponse,
} from "@/types/internship";
import { InternshipCard } from "@/components/InternshipCard";
import { InternshipModal } from "@/components/InternshipModal";

const SAVED_STORAGE_KEY = "internlk_saved_ids_v1";

const POPULAR_CHIPS = [
  "Software Engineering",
  "Full Stack",
  "QA & Automation",
  "Data & AI",
  "DevOps & Cloud",
  "UI/UX Design",
  "Cybersecurity",
  "Mobile Development",
];

interface InternshipExplorerProps {
  initialData: InternshipListResponse;
  autoSync: AutoSyncStatus;
}

export function InternshipExplorer({ initialData, autoSync }: InternshipExplorerProps) {
  const [data, setData] = useState<InternshipListResponse>(initialData);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [workMode, setWorkMode] = useState("");
  const [source, setSource] = useState("");
  const [location, setLocation] = useState("");
  const [sort, setSort] = useState<"newest" | "deadline" | "popular">("newest");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);

  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [savedOnly, setSavedOnly] = useState(false);
  const [selectedInternship, setSelectedInternship] = useState<Internship | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SAVED_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setSavedIds(parsed.filter((x): x is string => typeof x === "string"));
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleSave = useCallback((id: string) => {
    setSavedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        window.localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const fetchInternships = useCallback(
    async (opts: {
      q: string;
      category: string;
      workMode: string;
      source: string;
      location: string;
      sort: "newest" | "deadline" | "popular";
      page: number;
    }) => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (opts.q.trim()) params.set("q", opts.q.trim());
        if (opts.category) params.set("category", opts.category);
        if (opts.workMode) params.set("workMode", opts.workMode);
        if (opts.source) params.set("source", opts.source);
        if (opts.location) params.set("location", opts.location);
        params.set("sort", opts.sort);
        params.set("page", String(opts.page));
        params.set("pageSize", "12");

        const res = await fetch(`/api/internships?${params.toString()}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const json = (await res.json()) as InternshipListResponse;
          setData(json);
        }
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // Debounced live fetch when filters change
  useEffect(() => {
    const isInitialDefault =
      !query && !category && !workMode && !source && !location && sort === "newest" && page === 1;
    if (isInitialDefault) {
      setData(initialData);
      return;
    }

    const timer = setTimeout(() => {
      void fetchInternships({
        q: query,
        category,
        workMode,
        source,
        location,
        sort,
        page,
      });
    }, 220);

    return () => clearTimeout(timer);
  }, [query, category, workMode, source, location, sort, page, fetchInternships, initialData]);

  const handleTrackApply = useCallback((internship: Internship) => {
    void fetch(`/api/internships/${encodeURIComponent(internship.id)}/click`, {
      method: "POST",
      keepalive: true,
    });
  }, []);

  const clearAllFilters = () => {
    setQuery("");
    setCategory("");
    setWorkMode("");
    setSource("");
    setLocation("");
    setSort("newest");
    setSavedOnly(false);
    setPage(1);
  };

  const hasActiveFilters = Boolean(
    query || category || workMode || source || location || savedOnly
  );

  const displayedItems = useMemo(() => {
    if (!savedOnly) return data.items;
    return data.items.filter((item) => savedIds.includes(item.id));
  }, [data.items, savedOnly, savedIds]);

  const availableLocations = useMemo(() => {
    const base = new Set(["Colombo", "Kandy", "Remote", "Malabe", "Galle"]);
    Object.keys(data.facets.locations).forEach((loc) => {
      const city = loc.split(",")[0]?.trim();
      if (city) base.add(city);
    });
    return Array.from(base).sort();
  }, [data.facets.locations]);

  return (
    <div>
      {/* Hero Banner */}
      <section className="hero-mesh relative overflow-hidden text-white">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3.5 py-1 text-xs font-semibold text-emerald-200">
                <Sparkles className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                All Sri Lanka IT Internships &bull; One Unified Hub
              </div>
              <div
                data-testid="autosync-badge"
                className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-500/15 px-3 py-1 text-xs font-semibold text-sky-200"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Auto-Updated Every {autoSync.intervalHours}h
              </div>
            </div>
            <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-white sm:text-5xl leading-tight">
              Launch Your Sri Lankan{" "}
              <span className="bg-gradient-to-r from-emerald-300 via-teal-200 to-sky-300 bg-clip-text text-transparent">
                Tech Internship
              </span>{" "}
              Faster
            </h1>
            <p className="mt-4 text-base sm:text-lg leading-relaxed text-slate-300">
              We aggregate IT internships from Sri Lankan company career pages, Rooster, TopJobs,
              LinkedIn, and ATS boards—cleaned with AI so you can filter effortlessly and redirect
              straight to the original site to apply.
            </p>
          </div>

          {/* Search Bar */}
          <div className="mt-7 max-w-3xl">
            <div className="flex flex-col sm:flex-row gap-2.5 rounded-2xl bg-white/10 p-2 backdrop-blur-md ring-1 ring-white/20">
              <label htmlFor="hero-search" className="sr-only">
                Search internships by title, skill, or company
              </label>
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="hero-search"
                  data-testid="search-input"
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search React, Python, QA, WSO2, Colombo, Remote..."
                  className="w-full rounded-xl bg-white py-3 pl-11 pr-4 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                />
              </div>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(true)}
                data-testid="mobile-filter-trigger"
                className="inline-flex lg:hidden items-center justify-center gap-2 rounded-xl bg-white/15 px-4 py-3 text-sm font-semibold text-white ring-1 ring-white/20 hover:bg-white/25"
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                Filters
              </button>
              <Link
                href="/submit"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-slate-950 shadow-sm transition hover:bg-emerald-400"
              >
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
                Share a Role
              </Link>
            </div>

            {/* Quick Category Chips */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-400">Popular:</span>
              {POPULAR_CHIPS.map((chip) => {
                const active = category === chip;
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => {
                      setCategory(active ? "" : chip);
                      setPage(1);
                    }}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                      active
                        ? "bg-emerald-400 text-slate-950"
                        : "bg-white/10 text-slate-200 hover:bg-white/20"
                    }`}
                  >
                    {chip}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Platform Stats */}
          <div className="mt-9 grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 max-w-4xl">
            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3.5 backdrop-blur-xs">
              <div className="flex items-center gap-2 text-emerald-300 text-xs font-semibold">
                <Flame className="h-4 w-4" aria-hidden="true" />
                Active Openings
              </div>
              <p className="mt-1 text-2xl font-extrabold text-white" data-testid="stat-active">
                {data.stats.activeCount}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3.5 backdrop-blur-xs">
              <div className="flex items-center gap-2 text-sky-300 text-xs font-semibold">
                <Building2 className="h-4 w-4" aria-hidden="true" />
                Tech Companies
              </div>
              <p className="mt-1 text-2xl font-extrabold text-white">
                {data.stats.companyCount}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3.5 backdrop-blur-xs">
              <div className="flex items-center gap-2 text-indigo-300 text-xs font-semibold">
                <Layers className="h-4 w-4" aria-hidden="true" />
                Sources Synced
              </div>
              <p className="mt-1 text-2xl font-extrabold text-white">
                {data.stats.sourceCount}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3.5 backdrop-blur-xs">
              <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                New This Week
              </div>
              <p className="mt-1 text-2xl font-extrabold text-white">
                {data.stats.newThisWeek}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Area */}
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
          {/* Desktop Sidebar Filters */}
          <aside className="hidden lg:block lg:col-span-3">
            <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Filter className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  Filter Internships
                </h2>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-700"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    Reset
                  </button>
                )}
              </div>

              {/* Saved toggle */}
              <button
                type="button"
                onClick={() => setSavedOnly((prev) => !prev)}
                data-testid="saved-only-toggle"
                className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition ${
                  savedOnly
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <Bookmark className={`h-4 w-4 ${savedOnly ? "fill-emerald-600 text-emerald-600" : ""}`} />
                  Saved Internships
                </span>
                <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-slate-700 shadow-2xs">
                  {savedIds.length}
                </span>
              </button>

              {/* Category */}
              <div>
                <label htmlFor="filter-category" className="block text-xs font-bold text-slate-700 mb-1.5">
                  IT Specialization
                </label>
                <select
                  id="filter-category"
                  data-testid="filter-category"
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                >
                  <option value="">All IT Categories</option>
                  {INTERNSHIP_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat} ({data.facets.categories[cat] ?? 0})
                    </option>
                  ))}
                </select>
              </div>

              {/* Work Mode */}
              <div>
                <span className="block text-xs font-bold text-slate-700 mb-2">Work Mode</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {WORK_MODES.map((mode) => {
                    const active = workMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        data-testid={`workmode-${mode.toLowerCase()}`}
                        onClick={() => {
                          setWorkMode(active ? "" : mode);
                          setPage(1);
                        }}
                        className={`rounded-xl border px-2 py-2 text-xs font-semibold transition ${
                          active
                            ? "border-emerald-500 bg-emerald-600 text-white"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {mode}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Source Platform */}
              <div>
                <label htmlFor="filter-source" className="block text-xs font-bold text-slate-700 mb-1.5">
                  Job Source
                </label>
                <select
                  id="filter-source"
                  value={source}
                  onChange={(e) => {
                    setSource(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                >
                  <option value="">All Platforms</option>
                  {SOURCE_PLATFORMS.map((src) => (
                    <option key={src} value={src}>
                      {src} ({data.facets.sources[src] ?? 0})
                    </option>
                  ))}
                </select>
              </div>

              {/* Location */}
              <div>
                <label htmlFor="filter-location" className="block text-xs font-bold text-slate-700 mb-1.5">
                  Location
                </label>
                <select
                  id="filter-location"
                  value={location}
                  onChange={(e) => {
                    setLocation(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                >
                  <option value="">Anywhere in Sri Lanka</option>
                  {availableLocations.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </aside>

          {/* Job Results Column */}
          <div className="lg:col-span-9">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  {savedOnly ? "Your Saved Internships" : "Open IT Internships in Sri Lanka"}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5" data-testid="results-count">
                  Showing {displayedItems.length} of{" "}
                  {savedOnly ? displayedItems.length : data.total} verified opportunities
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSavedOnly((prev) => !prev)}
                  className={`inline-flex lg:hidden items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                    savedOnly
                      ? "border-emerald-400 bg-emerald-50 text-emerald-700"
                      : "border-slate-200 bg-white text-slate-700"
                  }`}
                >
                  <Bookmark className="h-3.5 w-3.5" />
                  Saved ({savedIds.length})
                </button>

                <label htmlFor="sort-select" className="sr-only">
                  Sort internships
                </label>
                <select
                  id="sort-select"
                  data-testid="sort-select"
                  value={sort}
                  onChange={(e) => {
                    setSort(e.target.value as "newest" | "deadline" | "popular");
                    setPage(1);
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="newest">Sort: Newest First</option>
                  <option value="deadline">Sort: Closing Soon</option>
                  <option value="popular">Sort: Most Applied</option>
                </select>
              </div>
            </div>

            {/* Active Filter Pills */}
            {hasActiveFilters && (
              <div className="mb-4 flex flex-wrap items-center gap-2">
                {query && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-200/80 px-3 py-1 text-xs font-semibold text-slate-800">
                    Search: &ldquo;{query}&rdquo;
                    <button type="button" onClick={() => setQuery("")} aria-label="Clear search">
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
                {category && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                    {category}
                    <button type="button" onClick={() => setCategory("")} aria-label="Clear category">
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
                {workMode && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold text-sky-800">
                    {workMode}
                    <button type="button" onClick={() => setWorkMode("")} aria-label="Clear work mode">
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
                {source && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-800">
                    {source}
                    <button type="button" onClick={() => setSource("")} aria-label="Clear source">
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
                {location && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
                    {location}
                    <button type="button" onClick={() => setLocation("")} aria-label="Clear location">
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="text-xs font-semibold text-slate-500 underline hover:text-slate-800"
                >
                  Clear all
                </button>
              </div>
            )}

            {/* Cards Grid */}
            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
                  >
                    <div className="h-12 w-3/4 rounded-xl bg-slate-100" />
                    <div className="mt-4 h-4 w-full rounded bg-slate-100" />
                    <div className="mt-2 h-4 w-2/3 rounded bg-slate-100" />
                  </div>
                ))}
              </div>
            ) : displayedItems.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
                <p className="text-base font-bold text-slate-900">
                  No internships match your current filters
                </p>
                <p className="mt-1.5 text-sm text-slate-500">
                  Try widening your search, clearing filters, or submit an opening you spotted on
                  LinkedIn or a company site.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Reset Filters
                  </button>
                  <Link
                    href="/submit"
                    className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                  >
                    Submit an Internship
                  </Link>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {displayedItems.map((internship) => (
                  <InternshipCard
                    key={internship.id}
                    internship={internship}
                    saved={savedIds.includes(internship.id)}
                    onToggleSave={toggleSave}
                    onSelect={setSelectedInternship}
                    onTrackApply={handleTrackApply}
                  />
                ))}
              </div>
            )}

            {/* Pagination */}
            {!savedOnly && data.totalPages > 1 && (
              <div className="mt-8 flex items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 disabled:opacity-40 hover:bg-slate-50"
                >
                  Previous
                </button>
                <span className="px-3 text-xs font-semibold text-slate-600">
                  Page {data.page} of {data.totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= data.totalPages}
                  onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 disabled:opacity-40 hover:bg-slate-50"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Mobile Filter Drawer */}
      {mobileFiltersOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Filter internships"
          data-testid="mobile-filter-drawer"
          onClick={() => setMobileFiltersOpen(false)}
        >
          <div
            className="h-full w-full max-w-xs overflow-y-auto bg-white p-5 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">Filters</h2>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                aria-label="Close filters"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label htmlFor="m-cat" className="block text-xs font-bold text-slate-700 mb-1.5">
                IT Specialization
              </label>
              <select
                id="m-cat"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
              >
                <option value="">All IT Categories</option>
                {INTERNSHIP_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-xs font-bold text-slate-700 mb-2">Work Mode</span>
              <div className="grid grid-cols-3 gap-1.5">
                {WORK_MODES.map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setWorkMode(workMode === mode ? "" : mode);
                      setPage(1);
                    }}
                    className={`rounded-xl border py-2 text-xs font-semibold ${
                      workMode === mode
                        ? "border-emerald-500 bg-emerald-600 text-white"
                        : "border-slate-200 text-slate-700"
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="m-src" className="block text-xs font-bold text-slate-700 mb-1.5">
                Job Source
              </label>
              <select
                id="m-src"
                value={source}
                onChange={(e) => {
                  setSource(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
              >
                <option value="">All Platforms</option>
                {SOURCE_PLATFORMS.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="m-loc" className="block text-xs font-bold text-slate-700 mb-1.5">
                Location
              </label>
              <select
                id="m-loc"
                value={location}
                onChange={(e) => {
                  setLocation(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
              >
                <option value="">Anywhere in Sri Lanka</option>
                {availableLocations.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-2 flex gap-2">
              <button
                type="button"
                onClick={clearAllFilters}
                className="flex-1 rounded-xl border border-slate-200 py-2.5 text-xs font-semibold text-slate-700"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white"
              >
                Show Results
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      <InternshipModal
        internship={selectedInternship}
        saved={selectedInternship ? savedIds.includes(selectedInternship.id) : false}
        onClose={() => setSelectedInternship(null)}
        onToggleSave={toggleSave}
        onTrackApply={handleTrackApply}
      />
    </div>
  );
}
