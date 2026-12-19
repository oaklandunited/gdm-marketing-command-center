import { useMemo, useState } from "react";
import { Link } from "react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "../components/Button";
import { Popover, PopoverContent, PopoverTrigger } from "../components/Popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/Select";
import { useCalendar } from "../helpers/useCalendar";
import { useComposerOptions } from "../helpers/useComposerOptions";
import { easternParts } from "../helpers/easternParts";
import { platformLabel } from "../helpers/platformLabel";
import type { CalendarItem } from "../endpoints/calendar_GET.schema";
import styles from "./calendar.module.css";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function statusInfo(item: CalendarItem) {
  if (item.kind === "zernio") {
    if (item.status === "failed") return { label: "Failed", className: styles.failed };
    if (item.status === "published") return { label: "Published", className: styles.published };
    return { label: "Scheduled", className: styles.scheduled };
  }
  if (item.status === "pending_approval") return { label: "Waiting for approval", className: styles.pending };
  if (item.status === "failed") return { label: "Failed to schedule", className: styles.failed };
  if (item.status === "scheduled") return { label: "Scheduled", className: styles.scheduled };
  return { label: "Draft", className: styles.draft };
}

const timeOf = (value: Date) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }).format(new Date(value));

export default function CalendarPage() {
  const today = easternParts(new Date()).date;
  const [month, setMonth] = useState(today.slice(0, 7));
  const [brand, setBrand] = useState("all");
  const calendar = useCalendar({ month, brand });
  const options = useComposerOptions();

  const days = useMemo(() => {
    const [y, m] = month.split("-").map(Number);
    const first = new Date(Date.UTC(y, m - 1, 1));
    const start = new Date(first.getTime() - first.getUTCDay() * 86_400_000);
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start.getTime() + i * 86_400_000);
      return { key: d.toISOString().slice(0, 10), day: d.getUTCDate(), inMonth: d.getUTCMonth() === m - 1 };
    });
  }, [month]);

  const byDay = useMemo(() => {
    const map = new Map<string, CalendarItem[]>();
    for (const item of calendar.data?.items ?? []) {
      const key = easternParts(new Date(item.scheduledFor)).date;
      map.set(key, [...(map.get(key) ?? []), item]);
    }
    return map;
  }, [calendar.data]);

  const [y, m] = month.split("-").map(Number);
  const monthLabel = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1)));
  const total = calendar.data?.items.filter((item) => item.scheduledFor && easternParts(new Date(item.scheduledFor)).date.startsWith(month)).length ?? 0;

  return (
    <div className={styles.page}>
      <title>Calendar | Command Center</title>
      <header className={styles.header}>
        <div className={styles.monthNav}>
          <Button variant="outline" size="icon-sm" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month">
            <ChevronLeft className={styles.icon} />
          </Button>
          <h1 className={styles.title}>{monthLabel}</h1>
          <Button variant="outline" size="icon-sm" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Next month">
            <ChevronRight className={styles.icon} />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setMonth(today.slice(0, 7))}>Today</Button>
          <span className={styles.mono}>{total} post{total === 1 ? "" : "s"}</span>
        </div>
        <div className={styles.controls}>
          <div className={styles.legend}>
            <span className={`${styles.legendItem} ${styles.scheduled}`}>Scheduled</span>
            <span className={`${styles.legendItem} ${styles.pending}`}>Waiting</span>
            <span className={`${styles.legendItem} ${styles.draft}`}>Draft</span>
            <span className={`${styles.legendItem} ${styles.failed}`}>Failed</span>
          </div>
          <Select value={brand} onValueChange={setBrand}>
            <SelectTrigger className={styles.brandSelect} aria-label="Brand">
              <SelectValue placeholder="All brands" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All brands</SelectItem>
              {options.data?.brands.map((option) => (
                <SelectItem key={option.slug} value={option.slug}>{option.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </header>

      {calendar.error && <div className={styles.error}>Couldn't load the calendar: {calendar.error.message}</div>}

      <div className={`${styles.grid} ${calendar.isFetching ? styles.refreshing : ""}`}>
        {WEEKDAYS.map((weekday) => (
          <div key={weekday} className={styles.weekday}>{weekday}</div>
        ))}
        {days.map((cell) => {
          const items = byDay.get(cell.key) ?? [];
          return (
            <div key={cell.key} className={`${styles.cell} ${cell.inMonth ? "" : styles.outside} ${cell.key === today ? styles.today : ""}`}>
              <div className={styles.dayNum}>{cell.day}</div>
              <div className={styles.items}>
                {items.slice(0, 4).map((item) => {
                  const info = statusInfo(item);
                  return (
                    <Popover key={item.key}>
                      <PopoverTrigger asChild>
                        <button type="button" className={`${styles.item} ${info.className}`}>
                          <span className={styles.chip} style={{ background: item.brandColor }} />
                          <span className={styles.itemTime}>{timeOf(item.scheduledFor)}</span>
                          <span className={styles.itemText}>{item.content?.split("\n")[0] || item.brandName}</span>
                        </button>
                      </PopoverTrigger>
                      <PopoverContent align="start" className={styles.popover}>
                        <div className={styles.popHead}>
                          <span className={styles.chip} style={{ background: item.brandColor }} />
                          <strong>{item.brandName}</strong>
                          <span className={styles.mono}>{info.label}</span>
                        </div>
                        <div className={styles.mono}>
                          {new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "long", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(item.scheduledFor))}
                          {item.platforms.length > 0 ? ` · ${item.platforms.map(platformLabel).join(", ")}` : ""}
                        </div>
                        <p className={styles.popText}>{item.content || "Media post"}</p>
                        {item.kind === "draft" && (
                          <Button asChild size="sm" variant="outline">
                            <Link to="/approvals">Open Approvals</Link>
                          </Button>
                        )}
                      </PopoverContent>
                    </Popover>
                  );
                })}
                {items.length > 4 && <span className={styles.more}>+{items.length - 4} more</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}