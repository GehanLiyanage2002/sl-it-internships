import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { listAdminInternships, listSyncLogs } from "@/lib/db";
import { isGeminiConfigured } from "@/lib/aggregator/gemini";
import { getAutoSyncStatus } from "@/lib/aggregator/scheduler";
import type { InternshipStatus } from "@/types/internship";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!isAdminAuthenticated(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const statusParam = searchParams.get("status");
  const validStatuses: InternshipStatus[] = ["active", "pending", "rejected", "archived"];
  const status = validStatuses.includes(statusParam as InternshipStatus)
    ? (statusParam as InternshipStatus)
    : undefined;

  const items = listAdminInternships(status);
  const syncLogs = listSyncLogs(8);

  return NextResponse.json(
    {
      items,
      syncLogs,
      autoSync: getAutoSyncStatus(),
      integrations: {
        geminiConfigured: isGeminiConfigured(),
        geminiModel: process.env.GEMINI_MODEL || "gemini-2.5-flash",
        jsearchConfigured: Boolean(process.env.JSEARCH_API_KEY?.trim()),
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
