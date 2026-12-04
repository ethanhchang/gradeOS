"use client";
import { useEffect, useRef, useState } from "react";

/** Minimal fixed-row-height virtualized list (no dependency). */
export function VirtualList<T>({ items, rowHeight, height, render, overscan = 8, ariaLabel }: { items: T[]; rowHeight: number; height: number; render: (item: T, index: number) => React.ReactNode; overscan?: number; ariaLabel?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(0);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = 0;
    setTop(0);
  }, [items.length]);
  const start = Math.max(0, Math.floor(top / rowHeight) - overscan);
  const end = Math.min(items.length, Math.ceil((top + height) / rowHeight) + overscan);
  return (
    <div ref={ref} role="list" aria-label={ariaLabel} className="relative overflow-y-auto scrollbar-thin" style={{ height }} onScroll={(e) => setTop(e.currentTarget.scrollTop)}>
      <div style={{ height: items.length * rowHeight, position: "relative" }}>
        {items.slice(start, end).map((it, i) => (
          <div key={start + i} role="listitem" style={{ position: "absolute", top: (start + i) * rowHeight, height: rowHeight, left: 0, right: 0 }}>
            {render(it, start + i)}
          </div>
        ))}
      </div>
    </div>
  );
}
