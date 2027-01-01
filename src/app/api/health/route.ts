import { NextResponse } from "next/server";
import { listInternships } from "@/lib/db";
import { isGeminiConfigured } from "@/lib/aggregator/gemini";
import { getAutoSyncStatus } from "@/lib/aggregator/scheduler";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = listInternships({ page: 1, pageSize: 1 });
    return NextResponse.json({
      status: "ok",
      timestamp: new Date().toISOString(),
      activeInternships: data.stats.activeCount,
      autoSync: getAutoSyncStatus(),
      integrations: {
        geminiConfigured: isGeminiConfigured(),
        jsearchConfigured: Boolean(process.env.JSEARCH_API_KEY?.trim()),
      },
    });
  } catch {
    return NextResponse.json(
      { status: "error", message: "Database health check failed." },
      { status: 500 }
    );
  }
}
