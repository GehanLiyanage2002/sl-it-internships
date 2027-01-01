import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { deleteInternship, updateInternshipAdmin } from "@/lib/db";
import { adminPatchSchema } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isAdminAuthenticated(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!id || !/^[a-zA-Z0-9_-]{4,64}$/.test(id)) {
    return NextResponse.json({ error: "Invalid internship ID." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = adminPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid update fields.", details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const updated = updateInternshipAdmin(id, parsed.data);
  if (!updated) {
    return NextResponse.json({ error: "Internship not found." }, { status: 404 });
  }

  return NextResponse.json({ internship: updated });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isAdminAuthenticated(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!id || !/^[a-zA-Z0-9_-]{4,64}$/.test(id)) {
    return NextResponse.json({ error: "Invalid internship ID." }, { status: 400 });
  }

  const deleted = deleteInternship(id);
  if (!deleted) {
    return NextResponse.json({ error: "Internship not found." }, { status: 404 });
  }

  return NextResponse.json({ deleted: true, id });
}
