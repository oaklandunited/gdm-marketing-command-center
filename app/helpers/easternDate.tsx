/**
 * Calendar date (YYYY-MM-DD) in America/New_York, offset by a number of days
 * from `from` (default now). Used for every Zernio date range so periods line
 * up with Gregg's business day, not UTC.
 */
export function easternDate(offsetDays = 0, from: Date = new Date()): string {
  const shifted = new Date(from.getTime() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(shifted);
}