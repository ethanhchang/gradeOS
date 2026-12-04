"use client";
import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

export function ThemeToggle({ collapsed }: { collapsed?: boolean }) {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const opts = [
    { v: "light", icon: Sun, label: "Light theme" },
    { v: "dark", icon: Moon, label: "Dark theme" },
    { v: "system", icon: Monitor, label: "System theme" },
  ];
  if (collapsed) {
    const next = theme === "dark" ? "light" : theme === "light" ? "system" : "dark";
    const Cur = opts.find((o) => o.v === theme)?.icon ?? Moon;
    return (
      <button onClick={() => setTheme(next)} className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={`Switch theme (current: ${theme})`}>
        {mounted && <Cur className="size-4" />}
      </button>
    );
  }
  return (
    <div role="radiogroup" aria-label="Theme" className="flex rounded-md border border-border p-0.5">
      {opts.map((o) => (
        <button
          key={o.v}
          role="radio"
          aria-checked={mounted && theme === o.v}
          aria-label={o.label}
          onClick={() => setTheme(o.v)}
          className={cn("grid h-6 flex-1 place-items-center rounded-[5px] text-muted-foreground transition-colors", mounted && theme === o.v ? "bg-muted text-foreground" : "hover:text-foreground")}
        >
          <o.icon className="size-3.5" />
        </button>
      ))}
    </div>
  );
}
