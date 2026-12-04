"use client";
import { useEffect, useRef, useState } from "react";
import { Bookmark, Copy, MousePointerClick, ShieldCheck, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { bookmarkletHref } from "@/lib/import/bookmarklet";

/** One-click import from the student's own signed-in Infinite Campus tab. */
export function BookmarkImport() {
  const link = useRef<HTMLAnchorElement>(null);
  const [href, setHref] = useState("");
  const [showPhone, setShowPhone] = useState(false);

  useEffect(() => {
    const h = bookmarkletHref(window.location.origin);
    setHref(h);
    // React blocks javascript: URLs in JSX, so set the bookmark's address directly.
    link.current?.setAttribute("href", h);
  }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(href);
      toast.success("Bookmark code copied");
    } catch {
      toast.error("Couldn't copy. Select the code below and copy it manually.");
      setShowPhone(true);
    }
  };

  return (
    <Card className="space-y-4 p-5 text-sm">
      <div>
        <h3 className="flex items-center gap-2 font-medium"><Bookmark className="size-4 text-primary" /> Import with the GradeOS bookmark</h3>
        <p className="mt-1 text-muted-foreground">Sign in to Infinite Campus as usual, then click a bookmark. It reads your grades from that tab and sends them here — every class, category and weight.</p>
      </div>

      <ol className="space-y-3">
        <li className="flex flex-wrap items-center gap-2">
          <span className="grid size-5 place-items-center rounded-full bg-muted text-2xs font-medium">1</span>
          <span>Drag this button to your bookmarks bar:</span>
          <a
            ref={link}
            draggable
            onClick={(e) => { e.preventDefault(); toast.info("Drag this button to your bookmarks bar, then click it while you're on Infinite Campus."); }}
            className="inline-flex cursor-grab items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground shadow-sm active:cursor-grabbing"
          >
            <Bookmark className="size-3.5" /> GradeOS Import
          </a>
        </li>
        <li className="flex items-start gap-2">
          <span className="grid size-5 shrink-0 place-items-center rounded-full bg-muted text-2xs font-medium">2</span>
          <span>Sign in at <span className="font-medium">classlink.srvusd.net</span> and open Infinite Campus.</span>
        </li>
        <li className="flex items-start gap-2">
          <span className="grid size-5 shrink-0 place-items-center rounded-full bg-muted text-2xs font-medium">3</span>
          <span className="flex items-center gap-1">Click <MousePointerClick className="size-3.5" /> <span className="font-medium">GradeOS Import</span> in your bookmarks bar. GradeOS opens with a preview of your classes to confirm.</span>
        </li>
      </ol>

      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => setShowPhone((v) => !v)}><Smartphone /> On a phone or iPad</Button>
        <Button size="sm" variant="ghost" onClick={() => void copy()}><Copy /> Copy bookmark code</Button>
      </div>

      {showPhone && (
        <div className="space-y-2 rounded-md border border-border p-3 text-xs text-muted-foreground">
          <ol className="list-decimal space-y-1 pl-4">
            <li>Tap <span className="font-medium text-foreground">Copy bookmark code</span> above.</li>
            <li>In Safari, bookmark any page (Share → Add Bookmark) and name it “GradeOS Import”.</li>
            <li>Open your bookmarks, tap Edit, choose that bookmark, and replace its address with the copied code.</li>
            <li>Open Infinite Campus in Safari (not the Campus app), then open the bookmark from the bookmarks menu.</li>
          </ol>
          <textarea readOnly aria-label="Bookmark code" value={href} onFocus={(e) => e.currentTarget.select()} className="h-16 w-full resize-none rounded border border-border bg-transparent p-1.5 font-mono text-2xs" />
        </div>
      )}

      <p className="flex items-start gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-grade-a" />
        The bookmark runs only in your own signed-in tab and reads what Infinite Campus already shows you. GradeOS never sees your password, and your grades go straight to this page, not to any server. If the hand-off is blocked, the bookmark downloads a file you can import on the JSON tab.
      </p>
    </Card>
  );
}
