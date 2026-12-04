"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowRight, FileCode2, Link2, Lock, ShieldCheck, Sparkles, HardDrive, Grid3x3, Target, FlaskConical, Upload } from "lucide-react";
import { HOSTED } from "@/lib/hosted";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/shared/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { useWorkspace } from "@/stores/workspace-store";

const FEATURES = [
  { icon: FlaskConical, title: "What-if engine", body: "Override any score or add hypothetical assignments. Every change recalculates instantly." },
  { icon: Grid3x3, title: "2D grade heatmap", body: "See every outcome of two assignments at once, with letter-grade boundaries." },
  { icon: Target, title: "Target planner", body: "Find the exact score you need — or learn that a target is out of reach, and why." },
];

export default function Landing() {
  const router = useRouter();
  const hasData = useWorkspace((s) => s.workspace.courses.length > 0);
  const hydrated = useWorkspace((s) => s.hydrated);
  const loadDemo = useWorkspace((s) => s.loadDemo);

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-0 [background:radial-gradient(60%_50%_at_50%_0%,hsl(var(--primary)/0.12),transparent_70%)]" />
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.35] [background-image:linear-gradient(hsl(var(--border))_1px,transparent_1px),linear-gradient(90deg,hsl(var(--border))_1px,transparent_1px)] [background-size:48px_48px] [mask-image:radial-gradient(70%_60%_at_50%_0%,black,transparent)]" />
      <header className="relative mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <Logo />
        <div className="flex items-center gap-3">
          <div className="w-28"><ThemeToggle /></div>
          {hydrated && hasData && (
            <Button variant="outline" size="sm" asChild>
              <Link href="/dashboard">Open dashboard <ArrowRight /></Link>
            </Button>
          )}
        </div>
      </header>

      <main className="relative mx-auto max-w-6xl px-6 pb-24 pt-16 sm:pt-24">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }} className="mx-auto max-w-2xl text-center">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-border bg-card/70 px-3 py-1 text-xs text-muted-foreground">
            <span className="size-1.5 rounded-full bg-grade-a" /> Built for SRVUSD Infinite Campus
          </div>
          <h1 className="text-balance text-4xl font-semibold tracking-tight sm:text-5xl">Know exactly where your grades stand — and where they could go.</h1>
          <p className="mx-auto mt-5 max-w-xl text-balance text-base text-muted-foreground">
            GradeOS imports your Infinite Campus grades, reproduces each class&apos;s grading math, and lets you simulate any outcome with real-time what-if analysis.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-2.5 sm:flex-row">
            <Button size="lg" asChild>
              {HOSTED ? <Link href="/import?method=connect"><FileCode2 /> Import my grades</Link> : <Link href="/import?method=connect"><Link2 /> Connect Infinite Campus</Link>}
            </Button>
            <Button size="lg" variant="outline" asChild>
              {HOSTED ? <Link href="/import?method=json"><Upload /> Restore a backup</Link> : <Link href="/import?method=html"><FileCode2 /> Import HTML</Link>}
            </Button>
            <Button
              size="lg"
              variant="ghost"
              onClick={() => {
                if (!hasData || useWorkspace.getState().workspace.isDemo || confirm("Replace your current data with demo data? Your imported grades will be removed from this device.")) {
                  loadDemo();
                  router.push("/dashboard");
                }
              }}
            >
              <Sparkles /> Try demo data
            </Button>
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1, duration: 0.5 }} className="mx-auto mt-20 grid max-w-4xl gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="bg-card p-5">
              <f.icon className="size-5 text-primary" />
              <h3 className="mt-3 text-sm font-semibold">{f.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{f.body}</p>
            </div>
          ))}
        </motion.div>

        <section aria-labelledby="privacy" className="mx-auto mt-10 max-w-4xl rounded-xl border border-border bg-card/60 p-5">
          <h2 id="privacy" className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="size-4 text-grade-a" /> Private by design</h2>
          <ul className="mt-3 grid gap-3 text-sm text-muted-foreground sm:grid-cols-3">
            <li className="flex gap-2"><HardDrive className="mt-0.5 size-4 shrink-0" /> {HOSTED ? "Grades are stored only in this browser on this device — never on a server. Nothing is sent to third parties." : "Grades are stored locally on this computer in a SQLite database and your browser. Nothing is sent to third parties."}</li>
            <li className="flex gap-2"><Lock className="mt-0.5 size-4 shrink-0" /> {HOSTED ? "GradeOS never asks for your school password. You save your grades page from Infinite Campus yourself and import the file." : "You sign in to ClassLink and Microsoft yourself. GradeOS never sees or stores your password or MFA codes."}</li>
            <li className="flex gap-2"><ShieldCheck className="mt-0.5 size-4 shrink-0" /> Delete everything at any time from Settings. GradeOS is an independent tool, not affiliated with SRVUSD or Infinite Campus.</li>
          </ul>
        </section>
      </main>
    </div>
  );
}
