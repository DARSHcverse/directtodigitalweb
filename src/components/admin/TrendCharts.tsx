"use client";

import { useEffect, useRef, useState, useTransition, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Odometer } from "@/components/Odometer";
import * as charts from "@/lib/charts";
import { RANGE_COOKIE, RANGES, type Range } from "@/lib/admin/trend-buckets";

/** Saved for the server, which reads it to open on the same range next time. */
function rememberRange(r: Range) {
  document.cookie = `${RANGE_COOKIE}=${r}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
}
import type { Trends } from "@/lib/admin/trends";

const RANGE_LABEL: Record<Range, string> = { "30": "30 days", "90": "90 days", "365": "12 months" };
const RANGE_PHRASE: Record<Range, string> = { "30": "in the last 30 days", "90": "in the last 90 days", "365": "in the last 12 months" };

const gbp0 = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 });
const gbpAxis = (v: number) => (v >= 1000 ? `£${+(v / 1000).toFixed(1)}k` : gbp0.format(v));
const count = (v: number) => String(Math.round(v));

/** Bucket labels: short for the axis, long for tooltips and tables. */
function labelsFor(buckets: string[], grain: Trends["grain"]) {
  const at = (b: string) => new Date(`${b}T12:00:00Z`);
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" });
  if (grain === "month") {
    return { short: buckets.map((b) => fmt({ month: "short" }).format(at(b))), long: buckets.map((b) => fmt({ month: "long", year: "numeric" }).format(at(b))) };
  }
  const short = buckets.map((b) => fmt({ day: "numeric", month: "short" }).format(at(b)));
  const long =
    grain === "week"
      ? buckets.map((b) => `Week of ${fmt({ day: "numeric", month: "long" }).format(at(b))}`)
      : buckets.map((b) => fmt({ weekday: "long", day: "numeric", month: "long" }).format(at(b)));
  return { short, long };
}

/** Draws once mounted, and again only when the box's width changes. */
function usePlot(draw: ((box: HTMLDivElement, card: HTMLElement) => void) | null, deps: unknown[]) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    const card = el?.closest("figure");
    if (!el || !card || !draw) return;
    let width = -1;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      draw(el, card);
    });
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return box;
}

function ChartCard({
  title,
  sub,
  wide,
  empty,
  emptyText,
  head,
  rows,
  draw,
  deps,
}: {
  title: string;
  sub: ReactNode;
  wide?: boolean;
  empty: boolean;
  emptyText: string;
  head: [string, string];
  rows: [string, string][];
  draw: (box: HTMLDivElement, card: HTMLElement) => void;
  deps: unknown[];
}) {
  const [table, setTable] = useState(false);
  const plot = usePlot(empty || table ? null : draw, [empty, table, ...deps]);
  return (
    <figure className={`viz-card rounded-xl border border-edge bg-surface shadow-sm ${wide ? "lg:col-span-2" : ""}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-base font-bold text-navy-text">{title}</h3>
        {empty ? null : (
          <button
            type="button"
            onClick={() => setTable((t) => !t)}
            aria-pressed={table}
            className="min-h-8 rounded-md px-2 text-sm font-semibold text-muted underline decoration-edge-strong underline-offset-4 hover:text-navy-text"
          >
            {table ? "Chart" : "Table"}
          </button>
        )}
      </div>
      <p className="mt-0.5 mb-3 text-sm text-faint">{sub}</p>
      {empty ? (
        <p className="viz-empty">{emptyText}</p>
      ) : table ? (
        <div className="viz-tablebox">
          <table className="viz-table">
            <thead>
              <tr>
                <th scope="col">{head[0]}</th>
                <th scope="col">{head[1]}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([a, b]) => (
                <tr key={a}>
                  <td>{a}</td>
                  <td>{b}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div ref={plot} className="viz-plot" />
      )}
    </figure>
  );
}

/**
 * The dashboard's trends: enquiries per day/week/month, money paid in as a
 * running total, and where enquiries come from. One range control above
 * everything it scopes; while a new range loads the old charts stay, dimmed,
 * so nothing jumps. Every chart has a table view with the same numbers.
 */
export function TrendCharts({ trends }: { trends: Trends }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const t = trends;
  const { short, long } = labelsFor(t.buckets, t.grain);
  const running = t.paid.reduce<number[]>((acc, v) => [...acc, (acc.at(-1) ?? 0) + v], []);
  const index = RANGES.indexOf(t.range);

  function choose(r: Range) {
    if (r === t.range) return;
    rememberRange(r);
    startTransition(() => router.replace(`${pathname}?range=${r}`, { scroll: false }));
  }
  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const i = (index + step + RANGES.length) % RANGES.length;
    refs.current[i]?.focus();
    choose(RANGES[i]!);
  }

  const phrase = RANGE_PHRASE[t.range];
  return (
    <section aria-labelledby="trends" className="mt-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="trends" className="text-xl font-extrabold text-navy-text">
          Trends
        </h2>
        <div
          role="radiogroup"
          aria-label="Date range"
          onKeyDown={onKey}
          className="seg-lens-group grid grid-cols-3 text-sm font-semibold"
          style={{ "--seg-i": index } as CSSProperties}
        >
          <span className="seg-lens" aria-hidden="true" />
          {RANGES.map((r, i) => (
            <button
              key={r}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={r === t.range}
              tabIndex={r === t.range ? 0 : -1}
              onClick={() => choose(r)}
              className={`relative z-10 min-h-8 rounded-md px-3.5 transition-colors ${r === t.range ? "text-ink" : "text-faint hover:text-ink"}`}
            >
              {RANGE_LABEL[r]}
            </button>
          ))}
        </div>
      </div>

      <div className={`grid grid-cols-[minmax(0,1fr)] gap-4 transition-opacity lg:grid-cols-2 ${pending ? "opacity-55" : ""}`} aria-busy={pending || undefined}>
        <ChartCard
          wide
          title="Enquiries"
          sub={
            <>
              <Odometer value={String(t.totals.enquiries)} id="trend-enquiries" mode="mount" className="font-bold text-ink" /> {phrase}
            </>
          }
          empty={t.totals.enquiries === 0}
          emptyText="No enquiries in this range."
          head={[t.grain === "day" ? "Day" : t.grain === "week" ? "Week" : "Month", "Enquiries"]}
          rows={long.map((l, i) => [l, count(t.enquiries[i]!)])}
          deps={[t]}
          draw={(box, card) =>
            charts.columns(box, card, {
              labels: short,
              long,
              values: t.enquiries,
              fmt: (v) => `${count(v)} ${v === 1 ? "enquiry" : "enquiries"}`,
              axisFmt: count,
              summary: `Enquiries per ${t.grain}, ${t.totals.enquiries} ${phrase}.`,
            })
          }
        />
        <ChartCard
          title="Paid in"
          sub={
            <>
              <Odometer value={gbp0.format(t.totals.paid)} id="trend-paid" mode="mount" className="font-bold text-ink" /> {phrase}
            </>
          }
          empty={t.totals.paid === 0}
          emptyText="Nothing paid in this range."
          head={[t.grain === "day" ? "Day" : t.grain === "week" ? "Week" : "Month", "Paid"]}
          rows={long.map((l, i) => [l, gbp0.format(t.paid[i]!)])}
          deps={[t]}
          draw={(box, card) =>
            charts.line(box, card, {
              labels: short,
              long: long.map((l) => `Total paid by ${l.replace(/^Week of /, "the week of ")}`),
              values: running,
              fmt: (v) => gbp0.format(v),
              axisFmt: gbpAxis,
              summary: `Money paid in, running total, ${gbp0.format(t.totals.paid)} ${phrase}.`,
            })
          }
        />
        <ChartCard
          title="Where enquiries come from"
          sub={<>By tracked link, campaign or referring site, {phrase}</>}
          empty={t.sources.length === 0}
          emptyText="No enquiries in this range."
          head={["Source", "Enquiries"]}
          rows={t.sources.map((s) => [s.name, count(s.count)])}
          deps={[t]}
          draw={(box, card) =>
            charts.ranked(box, card, {
              items: t.sources,
              fmt: count,
              summary: `Enquiries by source ${phrase}: ${t.sources.map((s) => `${s.name} ${s.count}`).join(", ")}.`,
            })
          }
        />
      </div>
    </section>
  );
}
