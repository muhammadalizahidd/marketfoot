"use client";

import { useState } from "react";

/**
 * Open/closed state of the rows of an expandable data table.
 * Rows open and close one by one; the arrow in the table header opens every row, or closes them all once all are open (client, 28 Nov).
 */
export function useExpandSet<K>(keys: K[], initial: K[] = []) {
  const [open, setOpen] = useState<Set<K>>(() => new Set(initial));
  const allOpen = keys.length > 0 && keys.every((key) => open.has(key));
  return {
    isOpen: (key: K) => open.has(key),
    toggle: (key: K) => setOpen((current) => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next; }),
    allOpen,
    toggleAll: () => setOpen(allOpen ? new Set() : new Set(keys)),
  };
}
