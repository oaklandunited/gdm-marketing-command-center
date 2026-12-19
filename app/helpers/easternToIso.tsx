// Converts a wall-clock date and time in America/New_York to a UTC instant.
// date: YYYY-MM-DD, time: HH:MM (24h). Handles daylight saving time.
export function easternToIso(date: string, time: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const asIfUtc = Date.UTC(year, month - 1, day, hour, minute);
  const easternWallClock = (ms: number) => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).formatToParts(new Date(ms));
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  };
  let utc = asIfUtc - (easternWallClock(asIfUtc) - asIfUtc);
  const check = easternWallClock(utc) - utc;
  if (asIfUtc - check !== utc) utc = asIfUtc - check;
  return new Date(utc);
}