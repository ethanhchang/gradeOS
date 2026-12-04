import { NextResponse } from "next/server";
import { z } from "zod";
import { parseHtml, MAX_HTML_BYTES } from "@/lib/import/html-parser";
import { parseCsvText } from "@/lib/import/csv-parser";
import { parseJsonText } from "@/lib/import/json-parser";
import { prisma } from "@/lib/database/client";
import { storeRawImport } from "@/lib/database/repository";

export const runtime = "nodejs";

const bodySchema = z.object({
  kind: z.enum(["html", "csv", "json"]),
  filename: z.string().max(260).optional(),
  content: z.string().max(MAX_HTML_BYTES),
  storeRaw: z.boolean().optional(),
  studentId: z.string().max(128).optional(),
});

export async function POST(req: Request) {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX_HTML_BYTES * 1.2) return NextResponse.json({ error: "File too large (15 MB max)." }, { status: 413 });
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Invalid import request (file may exceed 15 MB)." }, { status: 422 });
  const { kind, content, filename, storeRaw, studentId } = parsed.data;
  if (filename && !/\.(html?|csv|json|txt)$/i.test(filename)) {
    return NextResponse.json({ error: "Unsupported file type." }, { status: 415 });
  }
  const report = kind === "html" ? parseHtml(content) : kind === "csv" ? parseCsvText(content) : parseJsonText(content);
  if (storeRaw && studentId && report.stats.assignments > 0) {
    await storeRawImport(prisma, studentId, kind, filename, content).catch(() => undefined);
  }
  return NextResponse.json({ report });
}
