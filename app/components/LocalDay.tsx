"use client";

/**
 * A timestamp shown as a long date ("December 8, 2026") in the reader's own time zone.
 * The server renders it in UTC; the browser corrects it, so a review just after midnight
 * shows the reader's date, not the server's.
 */
export function LocalDay({ iso }: { iso: string }) {
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
    </time>
  );
}

/**
 * A stored time ("Dec 8, 2026, 2:05 PM") in the reader's own time zone, the same way: the server's text is replaced by the
 * browser's without a hydration error. Every stored time on screen uses this or LocalDay.
 */
export function LocalTime({ iso, timeOnly = false }: { iso: string; timeOnly?: boolean }) {
  const d = new Date(iso);
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {timeOnly ? d.toLocaleTimeString("en-US") : d.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}
    </time>
  );
}
