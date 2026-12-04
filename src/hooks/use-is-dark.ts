"use client";
import { useEffect, useState } from "react";
import { useTheme } from "next-themes";

export function useIsDark(): boolean {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted ? resolvedTheme === "dark" : true;
}
