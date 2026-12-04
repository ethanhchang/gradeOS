import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      "flex h-8 w-full rounded-md border border-input bg-transparent px-2.5 text-sm tabular placeholder:text-subtle transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0 focus-visible:border-transparent disabled:opacity-50 aria-[invalid=true]:border-grade-f",
      className,
    )}
    {...props}
  />
));
Input.displayName = "Input";

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn("flex min-h-[64px] w-full rounded-md border border-input bg-transparent px-2.5 py-2 text-sm placeholder:text-subtle focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0", className)}
    {...props}
  />
));
Textarea.displayName = "Textarea";

const CHEVRON = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23888' stroke-width='2'><path d='m6 9 6 6 6-6'/></svg>")`;

export const NativeSelect = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(({ className, children, style, ...props }, ref) => (
  <select
    ref={ref}
    style={{ backgroundImage: CHEVRON, backgroundSize: 14, backgroundPosition: "right 8px center", backgroundRepeat: "no-repeat", ...style }}
    className={cn(
      "h-8 w-full appearance-none rounded-md border border-input bg-card pl-2.5 pr-7 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0 disabled:opacity-50 [&>option]:bg-popover",
      className,
    )}
    {...props}
  >
    {children}
  </select>
));
NativeSelect.displayName = "NativeSelect";
