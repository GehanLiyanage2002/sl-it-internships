"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  KeyRound,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  XCircle,
} from "lucide-react";
import type { AutoSyncStatus, Internship, SyncLogEntry } from "@/types/internship";

interface AdminPayload {
  items: Internship[];
  syncLogs: SyncLogEntry[];
  autoSync: AutoSyncStatus;
  integrations: {
    geminiConfigured: boolean;
    geminiModel: string;
    jsearchConfigured: boolean;
  };
}

export default function AdminPage() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [data, setData] = useState<AdminPayload | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [verifyingLinks, setVerifyingLinks] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    const res = await fetch("/api/admin/internships", { cache: "no-store" });
    if (res.status === 401) {
      setAuthenticated(false);
      return;
    }
    if (res.ok) {
      const json = (await res.json()) as AdminPayload;
      setData(json);
      setAuthenticated(true);
    }
  }, []);

  useEffect(() => {
    const check = async () => {
      try {
        const res = await fetch("/api/admin/login", { cache: "no-store" });
        const json = await res.json();
        if (json.authenticated) {
          await loadAdminData();
        }
      } finally {
        setCheckingAuth(false);
      }
    };
    void check();
  }, [loadAdminData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const json = await res.json();
      if (!res.ok) {
        setAuthError(json.error || "Invalid credentials.");
        return;
      }
      setPassword("");
      await loadAdminData();
    } catch {
      setAuthError("Network error while signing in.");
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/admin/login", { method: "DELETE" });
    setAuthenticated(false);
    setData(null);
  };

  const handleVerifyLinks = async () => {
    setVerifyingLinks(true);
    setActionMessage(null);
    try {
      const res = await fetch("/api/admin/verify-links", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setActionMessage(json.error || "Link verification failed.");
        return;
      }
      const r = json.report;
      setActionMessage(
        `Link audit complete: checked ${r.checked}, verified live ${r.verifiedLive}, auto-archived ${r.archivedBroken} broken & ${r.archivedExpired} expired.`
      );
      await loadAdminData();
    } finally {
      setVerifyingLinks(false);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    setActionMessage(null);
    try {
      const res = await fetch("/api/admin/sync", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setActionMessage(json.error || "Sync failed.");
        return;
      }
      const s = json.summary as SyncLogEntry;
      setActionMessage(
        `Sync finished: fetched ${s.totalFetched}, added ${s.totalInserted}, updated ${s.totalUpdated}, skipped ${s.totalSkipped}.`
      );
      await loadAdminData();
    } finally {
      setSyncing(false);
    }
  };

  const handleUpdate = async (
    id: string,
    patch: { status?: Internship["status"]; featured?: boolean }
  ) => {
    const res = await fetch(`/api/admin/internships/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      setActionMessage("Listing updated.");
      await loadAdminData();
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/admin/internships/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setActionMessage("Listing deleted.");
      await loadAdminData();
    }
  };

  if (checkingAuth) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center text-sm text-slate-500">
        Checking session...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white">
            <KeyRound className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-2xl font-extrabold text-slate-900">Admin Console</h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Sign in to moderate community submissions, inspect API keys status, and trigger live
            job aggregation syncs.
          </p>

          <form onSubmit={handleLogin} className="mt-6 space-y-4" data-testid="admin-login-form">
            {authError && (
              <div
                role="alert"
                data-testid="admin-login-error"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700"
              >
                {authError}
              </div>
            )}

            <div>
              <label htmlFor="admin-password" className="block text-xs font-bold text-slate-700 mb-1.5">
                Admin Password
              </label>
              <input
                id="admin-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter ADMIN_SECRET from .env.local"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <button
              type="submit"
              disabled={loggingIn}
              data-testid="admin-login-btn"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 py-2.5 text-sm font-bold text-white hover:bg-emerald-600 disabled:opacity-50 transition"
            >
              {loggingIn && <Loader2 className="h-4 w-4 animate-spin" />}
              Sign In
            </button>
          </form>

          <p className="mt-5 text-xs text-slate-500">
            Session uses an HMAC-signed <code>HttpOnly</code>, <code>SameSite=Strict</code> cookie
            with timing-safe verification and login rate limiting.
          </p>
        </div>
      </div>
    );
  }

  const pendingItems = data?.items.filter((i) => i.status === "pending") ?? [];
  const otherItems = data?.items.filter((i) => i.status !== "pending") ?? [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            Admin &amp; Aggregator Console
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Moderate submissions, run multi-source syncs, and monitor Gemini AI parsing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={verifyingLinks}
            onClick={handleVerifyLinks}
            data-testid="verify-links-btn"
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 transition"
          >
            <ShieldCheck className={`h-4 w-4 ${verifyingLinks ? "animate-pulse" : ""}`} />
            {verifyingLinks ? "Checking Links..." : "Verify All Links"}
          </button>
          <button
            type="button"
            disabled={syncing}
            onClick={handleSync}
            data-testid="run-sync-btn"
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50 transition"
          >
            <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Syncing Sources..." : "Run Live Sync"}
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </div>

      {actionMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
        >
          {actionMessage}
        </div>
      )}

      {/* Integration & Auto-Sync Status Cards */}
      {data && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5" data-testid="admin-autosync-card">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                24h Auto-Sync
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                <Clock className="h-3 w-3" /> Every {data.autoSync.intervalHours}h
              </span>
            </div>
            <p className="mt-2 text-xs text-slate-600">
              Last sync:{" "}
              <strong className="text-slate-900">
                {data.autoSync.lastSyncAt
                  ? new Date(data.autoSync.lastSyncAt).toLocaleString()
                  : "Scheduled on boot"}
              </strong>
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Next check: {new Date(data.autoSync.nextSyncAt).toLocaleString()}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Google Gemini AI
              </span>
              {data.integrations.geminiConfigured ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                  <Sparkles className="h-3 w-3" /> Active
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                  <ShieldAlert className="h-3 w-3" /> Fallback Mode
                </span>
              )}
            </div>
            <p className="mt-2 text-sm text-slate-600">
              {data.integrations.geminiConfigured
                ? `Using ${data.integrations.geminiModel} to classify & extract skills.`
                : "Set GEMINI_API_KEY in .env.local to enable Gemini AI classification (currently using rule-based parser)."}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                LinkedIn / Google Jobs API
              </span>
              {data.integrations.jsearchConfigured ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                  <ShieldCheck className="h-3 w-3" /> Connected
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
                  Optional
                </span>
              )}
            </div>
            <p className="mt-2 text-sm text-slate-600">
              {data.integrations.jsearchConfigured
                ? "JSearch API connected for automated LinkedIn & Google Jobs syncing."
                : "Add JSEARCH_API_KEY in .env.local to automatically pull LinkedIn & Google Jobs listings."}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Moderation Queue
            </span>
            <p className="mt-2 text-3xl font-extrabold text-slate-900" data-testid="pending-count">
              {pendingItems.length}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Pending review &bull; {otherItems.filter((i) => i.status === "active").length} active
              live listings
            </p>
          </div>
        </div>
      )}

      {/* Pending Submissions Queue */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-extrabold text-slate-900">
          Pending Community Submissions ({pendingItems.length})
        </h2>
        {pendingItems.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No pending submissions right now.</p>
        ) : (
          <div className="mt-4 divide-y divide-slate-100">
            {pendingItems.map((item) => (
              <div
                key={item.id}
                data-testid={`pending-item-${item.id}`}
                className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <p className="font-bold text-slate-900">
                    {item.title}{" "}
                    <span className="font-normal text-slate-500">at {item.company}</span>
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {item.category} &bull; {item.workMode} &bull; {item.location} &bull; Source:{" "}
                    {item.sourcePlatform}
                  </p>
                  <a
                    href={item.applyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline break-all"
                  >
                    {item.applyUrl}
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    data-testid={`approve-btn-${item.id}`}
                    onClick={() => handleUpdate(item.id, { status: "active" })}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => handleUpdate(item.id, { status: "rejected" })}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    aria-label="Delete listing"
                    className="rounded-xl p-2 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Active & Archived Listings */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-extrabold text-slate-900">
          All Listings ({otherItems.length})
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                <th className="py-2.5 pr-4">Role &amp; Company</th>
                <th className="py-2.5 pr-4">Source</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 pr-4">Clicks</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {otherItems.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="py-3 pr-4">
                    <div className="font-semibold text-slate-900">{item.title}</div>
                    <div className="text-xs text-slate-500">
                      {item.company} &bull; {item.location}
                    </div>
                  </td>
                  <td className="py-3 pr-4 text-xs text-slate-600">{item.sourcePlatform}</td>
                  <td className="py-3 pr-4">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        item.status === "active"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {item.status}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-xs font-semibold text-slate-700">{item.clicks}</td>
                  <td className="py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleUpdate(item.id, { featured: !item.featured })}
                        title="Toggle Featured"
                        className={`rounded-lg p-1.5 ${
                          item.featured
                            ? "bg-amber-50 text-amber-600"
                            : "text-slate-400 hover:bg-slate-100"
                        }`}
                      >
                        <Star className={`h-4 w-4 ${item.featured ? "fill-amber-500" : ""}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdate(item.id, {
                            status: item.status === "active" ? "archived" : "active",
                          })
                        }
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        {item.status === "active" ? "Archive" : "Activate"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        aria-label="Delete listing"
                        className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Sync History */}
      {data && data.syncLogs.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-extrabold text-slate-900">Recent Sync Logs</h2>
          <div className="mt-4 space-y-3">
            {data.syncLogs.map((log) => (
              <div
                key={log.id}
                className="rounded-xl border border-slate-100 bg-slate-50 p-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-slate-800">
                  <span>
                    Sync #{log.id} ({log.triggerSource}) &bull;{" "}
                    {new Date(log.startedAt).toLocaleString()}
                  </span>
                  <span>
                    Fetched: {log.totalFetched} | Added: {log.totalInserted} | Updated:{" "}
                    {log.totalUpdated} | Skipped: {log.totalSkipped}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {log.details.map((d, idx) => (
                    <div key={idx} className="rounded-lg bg-white p-2.5 border border-slate-200/70">
                      <p className="font-bold text-slate-800">{d.sourceName}</p>
                      {d.error ? (
                        <p className="text-rose-600 mt-0.5">Error: {d.error}</p>
                      ) : (
                        <p className="text-slate-600 mt-0.5">
                          Fetched {d.fetched} &bull; Matched {d.matched} &bull; +{d.inserted} new
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
