"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";

/** The last value each odometer showed, so a changed figure rolls from it. */
const lastShown = new Map<string, string>();

const isDigit = (c: string) => c >= "0" && c <= "9";
const zeros = (text: string) => text.replace(/\d/g, "0");
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Layout effects warn during server rendering; this file only renders
// static markup there, so the plain effect stands in on the server.
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Rolling numbers (DESIGN.md UI D). Each digit is a column of 0-9 that rolls
 * to its value; symbols such as £ , % : stay still. Screen readers get the
 * plain text.
 *
 * - "view" (public pages): the server renders the real figure, so search
 *   engines, no-JS visitors and the first paint all see it and nothing
 *   shifts. Figures below the fold are wound back to zero and roll as they
 *   scroll into view; anything already on screen at load stays put rather
 *   than flickering.
 * - "mount" (admin): rolls on arrival, from the last value shown under the
 *   same id (from zero the first time), so a changed total visibly moves.
 */
export function Odometer({
  value,
  id,
  mode = "view",
  className,
}: {
  value: string;
  /** Stable key for "roll from the last value". Defaults to the value. */
  id?: string;
  mode?: "view" | "mount";
  className?: string;
}) {
  const key = id ?? value;
  const ref = useRef<HTMLSpanElement>(null);
  // "mount" starts from zeros on both server and client, so hydration
  // matches; "view" starts on the real figure.
  const [from, setFrom] = useState(() => (mode === "mount" ? zeros(value) : value));
  const [rolled, setRolled] = useState(mode === "view");

  useIsoLayoutEffect(() => {
    if (reduced()) {
      setFrom(value);
      setRolled(true);
      lastShown.set(key, value);
      return;
    }
    if (mode === "mount") {
      setFrom(lastShown.get(key) ?? zeros(value));
      setRolled(false);
      lastShown.set(key, value);
      // Two frames: one to paint the start position, one to roll.
      let r2 = 0;
      const r1 = requestAnimationFrame(() => {
        r2 = requestAnimationFrame(() => setRolled(true));
      });
      return () => {
        cancelAnimationFrame(r1);
        cancelAnimationFrame(r2);
      };
    }
    const el = ref.current;
    if (!el || el.getBoundingClientRect().top < window.innerHeight) return;
    setFrom(zeros(value));
    setRolled(false);
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        requestAnimationFrame(() => setRolled(true));
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [value, key, mode]);

  const chars = [...value];
  const before = [...from];
  return (
    <span ref={ref} className={["odo-wrap", className].filter(Boolean).join(" ")}>
      <span className="sr-only">{value}</span>
      <span className="odo" aria-hidden="true">
        {chars.map((c, i) => {
          if (!isDigit(c)) {
            return (
              <span key={i} className="odo-d">
                {c}
              </span>
            );
          }
          const fromRight = chars.length - i;
          const p = before[before.length - fromRight];
          const start = p && isDigit(p) ? Number(p) : 0;
          const at = rolled ? Number(c) : start;
          return (
            <span key={i} className="odo-d">
              <span
                className={rolled ? "odo-s" : "odo-s odo-still"}
                style={
                  {
                    transform: `translateY(${-at * 1.15}em)`,
                    transitionDelay: `${(fromRight - 1) * 55}ms`,
                  } as CSSProperties
                }
              >
                {"0123456789".split("").map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
