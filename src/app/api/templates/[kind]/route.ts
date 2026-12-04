import { CSV_TEMPLATE, HTML_TEMPLATE, JSON_TEMPLATE } from "@/lib/import/templates";

export const runtime = "nodejs";

const FILES: Record<string, { body: string; type: string; name: string }> = {
  csv: { body: CSV_TEMPLATE + "\n", type: "text/csv", name: "gradeos-template.csv" },
  json: { body: JSON_TEMPLATE, type: "application/json", name: "gradeos-template.json" },
  html: { body: HTML_TEMPLATE, type: "text/plain", name: "gradeos-template.html" },
};

export async function GET(_req: Request, ctx: { params: Promise<{ kind: string }> }) {
  const { kind } = await ctx.params;
  const f = FILES[kind];
  if (!f) return new Response("Not found", { status: 404 });
  return new Response(f.body, {
    headers: { "Content-Type": `${f.type}; charset=utf-8`, "Content-Disposition": `attachment; filename="${f.name}"` },
  });
}
