/**
 * The admin's once-a-day opening. A cookie holds the UK date of the last
 * wake on this browser; when it is not today, the opening is due. A cookie
 * rather than localStorage so the server can decide before the first paint.
 */
export const WAKE_COOKIE = "twc-woke";

/** Today's date in the UK, as YYYY-MM-DD. */
export function londonDay(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(date);
}
