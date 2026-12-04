"use client";
import { useRef, useState } from "react";
import { FileUp } from "lucide-react";
import { cn } from "@/lib/utils";

export function Dropzone({ accept, onFile, label, hint, busy }: { accept: string; onFile: (f: File) => void; label: string; hint: string; busy?: boolean }) {
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        const f = e.dataTransfer.files[0];
        if (f) onFile(f);
      }}
      className={cn("relative flex flex-col items-center justify-center rounded-lg border border-dashed px-6 py-12 text-center transition-colors", drag ? "border-primary bg-primary/5" : "border-input hover:border-subtle", busy && "pointer-events-none opacity-60")}
    >
      <FileUp className={cn("size-6", drag ? "text-primary" : "text-subtle")} />
      <p className="mt-3 text-sm font-medium">{label}</p>
      <p className="mt-1 max-w-md text-xs text-muted-foreground">{hint}</p>
      <button type="button" onClick={() => input.current?.click()} className="mt-4 rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted">
        {busy ? "Reading…" : "Choose file"}
      </button>
      <input
        ref={input}
        type="file"
        accept={accept}
        className="sr-only"
        aria-label={label}
        data-testid="file-input"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = "";
        }}
      />
    </div>
  );
}
