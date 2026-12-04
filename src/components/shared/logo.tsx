import { cn } from "@/lib/utils";

export function Logo({ className, withText = true }: { className?: string; withText?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <svg viewBox="0 0 32 32" className="size-6 shrink-0" aria-hidden>
        <rect width="32" height="32" rx="8" className="fill-primary" />
        <path d="M9 20.5 13.5 15l3.5 3 6-7.5" stroke="white" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <circle cx="23" cy="10.5" r="1.8" fill="#5eead4" />
      </svg>
      {withText && <span className="text-[15px] font-semibold tracking-tight">GradeOS</span>}
    </span>
  );
}
