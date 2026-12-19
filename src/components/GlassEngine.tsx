"use client";

import { useEffect } from "react";

/**
 * Starts the liquid glass engine once the page is hydrated and idle.
 *
 * The engine adds canvases inside React-rendered buttons, so it must never
 * run before hydration, and it is not needed for the first paint, so it waits
 * for an idle moment and arrives as its own small chunk. Until then (and for
 * good, without WebGL2 or with Save-Data on) the controls keep their flat CSS
 * look, which is complete on its own.
 */
export function GlassEngine() {
  useEffect(() => {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) return;
    let cancelled = false;
    const run = () => {
      import("@/lib/glass").then(({ startGlass, glassStats }) => {
        if (cancelled) return;
        startGlass();
        (window as Window & { __glassStats?: typeof glassStats }).__glassStats = glassStats;
      });
    };
    const idle = window.requestIdleCallback
      ? window.requestIdleCallback(run, { timeout: 2500 })
      : window.setTimeout(run, 1200);
    return () => {
      cancelled = true;
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
    };
  }, []);
  return null;
}
