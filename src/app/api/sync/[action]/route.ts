import { NextResponse } from "next/server";
import { syncSession } from "@/lib/sync/playwright-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ action: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const { action } = await ctx.params;
  if (action !== "status") return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ status: syncSession.status() });
}

export async function POST(_req: Request, ctx: Ctx) {
  const { action } = await ctx.params;
  switch (action) {
    case "start":
      return NextResponse.json({ status: await syncSession.start() });
    case "import":
      return NextResponse.json({ status: await syncSession.importNow() });
    case "take":
      return NextResponse.json({ report: syncSession.takeReport(), status: syncSession.status() });
    case "cancel":
      return NextResponse.json({ status: await syncSession.cancel() });
    case "disconnect":
      return NextResponse.json({ status: await syncSession.disconnect() });
    default:
      return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
}
