/**
 * Calendar bucketing for the dashboard charts. Pure functions with no
 * imports, so they can be tested directly with node --test.
 *
 * Everything is keyed by UK calendar date (YYYY-MM-DD in Europe/London), and
 * dates are stepped with calendar arithmetic on those strings rather than by
 * adding 24 hours to a timestamp, so the clock changes never make a bucket
 * drift by an hour or skip a day.
 */

export const RANGES = ["30", "90", "365"] as const;
/** Remembers the dashboard's chosen range on this browser. */
export const RANGE_COOKIE = "twc-trend-range";
export type Range = (typeof RANGES)[number];
export type Grain = "day" | "week" | "month";

export function isRange(v: unknown): v is Range {
  return typeof v === "string" && (RANGES as readonly string[]).includes(v);
}

/** Daily for a month, weekly for a quarter, monthly for a year. */
export const grainOf = (range: Range): Grain => (range === "30" ? "day" : range === "90" ? "week" : "month");

const ukDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" });

/** The UK calendar date of an instant, as YYYY-MM-DD. */
export function ukDay(instant: Date | string): string {
  return ukDate.format(typeof instant === "string" ? new Date(instant) : instant);
}

/** Calendar arithmetic on a YYYY-MM-DD string (done at UTC noon: no DST). */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The bucket a UK date belongs to: the day, its Monday, or the 1st of its month. */
export function bucketOf(day: string, grain: Grain): string {
  if (grain === "day") return day;
  if (grain === "month") return `${day.slice(0, 7)}-01`;
  const dow = new Date(`${day}T12:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(day, -((dow + 6) % 7));
}

/** Every bucket from the start of the range up to and including today. */
export function bucketsFor(range: Range, today: string): string[] {
  const grain = grainOf(range);
  if (grain === "month") {
    const out: string[] = [];
    let y = Number(today.slice(0, 4));
    let m = Number(today.slice(5, 7));
    for (let i = 0; i < 12; i++) {
      out.unshift(`${y}-${String(m).padStart(2, "0")}-01`);
      m -= 1;
      if (m === 0) {
        m = 12;
        y -= 1;
      }
    }
    return out;
  }
  const first = bucketOf(addDays(today, -(Number(range) - 1)), grain);
  const step = grain === "day" ? 1 : 7;
  const out: string[] = [];
  for (let b = first; b <= today; b = addDays(b, step)) out.push(b);
  return out;
}

/** The first UK date the range covers: everything on or after it counts. */
export function rangeStart(range: Range, today: string): string {
  return bucketsFor(range, today)[0]!;
}

/** Sum values into the range's buckets; anything outside the range is ignored. */
export function bucketSum<T>(
  rows: T[],
  range: Range,
  today: string,
  dayOf: (row: T) => string | null,
  valueOf: (row: T) => number = () => 1,
): { buckets: string[]; values: number[] } {
  const grain = grainOf(range);
  const buckets = bucketsFor(range, today);
  const index = new Map(buckets.map((b, i) => [b, i]));
  const values = buckets.map(() => 0);
  for (const row of rows) {
    const day = dayOf(row);
    if (!day || day > today) continue;
    const i = index.get(bucketOf(day, grain));
    if (i !== undefined) values[i]! += valueOf(row);
  }
  return { buckets, values };
}

/** Where an enquiry came from: a tracked ref, a UTM source, the referring site, or direct. */
export function sourceOf(lead: { ref?: string | null; utm_source?: string | null; referrer?: string | null }): string {
  const ref = lead.ref?.trim() || lead.utm_source?.trim();
  if (ref) return ref;
  if (lead.referrer) {
    try {
      return new URL(lead.referrer).hostname.replace(/^www\./, "");
    } catch {
      // Not a URL: fall through to direct.
    }
  }
  return "Direct";
}

/** Count by name, largest first, the tail folded into "Other" past `top`. */
export function ranked(names: string[], top = 6): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
  const sorted = [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  if (sorted.length <= top + 1) return sorted;
  const rest = sorted.slice(top).reduce((sum, r) => sum + r.count, 0);
  return [...sorted.slice(0, top), { name: "Other", count: rest }];
}
