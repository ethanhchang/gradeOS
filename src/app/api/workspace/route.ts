import { NextResponse } from "next/server";
import { prisma } from "@/lib/database/client";
import { clearAll, loadWorkspace, saveWorkspace } from "@/lib/database/repository";
import { integrityErrors, persistedSchema } from "@/lib/validation/workspace";
import type { AppSettings, Workspace } from "@/types/domain";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 25 * 1024 * 1024;

export async function GET() {
  try {
    const data = await loadWorkspace(prisma);
    return NextResponse.json({ data });
  } catch {
    return NextResponse.json({ error: "Could not read the local database. Run `npm run db:migrate`." }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX_BYTES) return NextResponse.json({ error: "Payload too large." }, { status: 413 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }
  const parsed = persistedSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed.", issues: parsed.error.issues.slice(0, 10).map((i) => `${i.path.join(".")}: ${i.message}`) }, { status: 422 });
  }
  const errs = integrityErrors(parsed.data.workspace);
  if (errs.length) return NextResponse.json({ error: "Integrity check failed.", issues: errs }, { status: 422 });
  try {
    await saveWorkspace(prisma, parsed.data.workspace as Workspace, parsed.data.settings as AppSettings);
    return NextResponse.json({ ok: true, savedAt: new Date().toISOString() });
  } catch {
    return NextResponse.json({ error: "Could not write to the local database." }, { status: 500 });
  }
}

export async function DELETE() {
  await clearAll(prisma);
  return NextResponse.json({ ok: true });
}
