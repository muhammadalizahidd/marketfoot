"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Refreshes the page's server data at `at` (a club freeze, a kickoff), so players grey out on time on a page left open.
 * One timer, no polling; the server re-renders with the next instant, which schedules the next refresh.
 */
export function RefreshAt({ at }: { at: string | null }) {
  const router = useRouter();
  useEffect(() => {
    if (!at) return;
    const delay = new Date(at).getTime() - Date.now() + 2_000;
    // setTimeout caps at ~24.8 days; anything that far away is picked up by a later visit anyway.
    if (delay > 2_000_000_000) return;
    const timer = window.setTimeout(() => router.refresh(), Math.max(0, delay));
    return () => window.clearTimeout(timer);
  }, [at, router]);
  return null;
}
