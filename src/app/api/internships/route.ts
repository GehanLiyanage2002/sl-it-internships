import { NextRequest, NextResponse } from "next/server";
import { listInternships } from "@/lib/db";
import { internshipQuerySchema } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const parsed = internshipQuerySchema.safeParse({
    q: searchParams.get("q") ?? undefined,
    category: searchParams.get("category") ?? undefined,
    workMode: searchParams.get("workMode") ?? undefined,
    source: searchParams.get("source") ?? undefined,
    location: searchParams.get("location") ?? undefined,
    sort: searchParams.get("sort") ?? undefined,
    page: searchParams.get("page") ?? undefined,
    pageSize: searchParams.get("pageSize") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid query parameters.",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const response = listInternships(parsed.data);
  return NextResponse.json(response, {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
