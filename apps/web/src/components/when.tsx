"use client";

// A date and time in the viewer's own time zone, with the zone named ("20 Dec 2026, 5:15 pm GMT+8").
// The server renders it in its own zone (UTC on Vercel) and the browser re-renders it in the
// viewer's; the text differs by design, so the mismatch warning is switched off for this element.

const format = (date: Date) =>
  new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);

export function When({ date }: { date: Date | string }) {
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  return (
    <time dateTime={d.toISOString()} suppressHydrationWarning>
      {format(d)}
    </time>
  );
}
