import type { ReactNode } from "react";
import { Button } from "@/components/Button";
import { cn } from "@/lib/cn";

export type SendState = "idle" | "working" | "done" | "failed";

/**
 * The primary submit for a form: Send -> Working -> Done (DESIGN.md UI C).
 *
 * The arrow becomes a spinning ring while the request is out, then a drawn
 * tick for a moment before the success panel opens; a failure shakes the
 * button once. The label changes with the state so screen readers hear it,
 * and aria-busy marks the wait. It is also the page's amber glass control.
 */
export function SendButton({
  state,
  label,
  workingLabel = "Sending…",
  doneLabel = "Sent",
  failCount = 0,
  className,
}: {
  state: SendState;
  label: ReactNode;
  workingLabel?: string;
  doneLabel?: string;
  /** Bumped on each failure so the shake replays. */
  failCount?: number;
  className?: string;
}) {
  const busy = state === "working" || state === "done";
  return (
    <Button
      // A new key on each failure restarts the shake animation.
      key={state === "failed" ? `failed-${failCount}` : "send"}
      type="submit"
      variant="primary"
      disabled={busy}
      aria-busy={state === "working" || undefined}
      data-state={state}
      data-glass="amber"
      className={cn("gap-2.5", className)}
    >
      <span>{state === "working" ? workingLabel : state === "done" ? doneLabel : label}</span>
      <span className="send-icon" aria-hidden="true">
        <svg className="s-go" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12h13M13 6l6 6-6 6" />
        </svg>
        <svg className="s-think" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <path d="M12 3a9 9 0 1 0 9 9" />
        </svg>
        <svg className="s-done" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </span>
    </Button>
  );
}
