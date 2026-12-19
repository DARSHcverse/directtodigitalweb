"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { useFormStatus } from "react-dom";

const ARROW = "M5 12h13M13 6l6 6-6 6";
const RING = "M12 3a9 9 0 1 0 9 9";

/**
 * Slide to confirm (DESIGN.md UI C), for actions that cannot be taken back:
 * issuing an invoice (it is numbered and emailed) or deleting a record.
 *
 * Place it inside the <form> whose action it confirms. Sliding to the end
 * submits that form; letting go early springs back. Keyboard: focus the knob,
 * Right Arrow steps a quarter and End completes; Left, Home or Escape reset.
 * If the action finishes and this control is still on the page (the server
 * refused), it springs back so it can be tried again.
 */
export function SlideToConfirm({
  label,
  tone = "navy",
  workingLabel = "Working…",
  className,
}: {
  label: string;
  tone?: "navy" | "danger";
  /** Shown on the track once confirmed, while the action runs. */
  workingLabel?: string;
  className?: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ start: number; from: number } | null>(null);
  const [x, setX] = useState(0);
  const [back, setBack] = useState(false);
  const [sent, setSent] = useState(false);
  const [dragging, setDragging] = useState(false);
  const { pending } = useFormStatus();
  const wasPending = useRef(false);

  // How far the knob can travel, measured rather than read during render.
  const [room, setRoom] = useState(1);
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const measure = () => setRoom(Math.max(1, el.clientWidth - (knob.current?.offsetWidth ?? 0) - 6));
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, []);
  const max = () => room;
  const clamp = (v: number) => Math.min(room, Math.max(0, v));
  const p = Math.min(1, x / room);

  const springBack = () => {
    setBack(true);
    setX(0);
    window.setTimeout(() => setBack(false), 520);
  };

  const complete = () => {
    if (sent) return;
    setX(max());
    setSent(true);
    track.current?.closest("form")?.requestSubmit();
  };

  // Still here after the action settled: it did not go through. Reset.
  useEffect(() => {
    if (pending) {
      wasPending.current = true;
      return;
    }
    if (wasPending.current) {
      wasPending.current = false;
      setSent(false);
      springBack();
    }
  }, [pending]);

  const working = sent || pending;

  const onDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (working) return;
    drag.current = { start: e.clientX, from: x };
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    setBack(false);
  };
  const onMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (drag.current) setX(clamp(drag.current.from + e.clientX - drag.current.start));
  };
  const onUp = () => {
    if (!drag.current) return;
    drag.current = null;
    setDragging(false);
    if (x >= max() * 0.94) complete();
    else springBack();
  };
  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (working) return;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = clamp(x + max() / 4);
      if (next >= max()) complete();
      else setX(next);
    } else if (["ArrowLeft", "ArrowDown", "Home", "Escape"].includes(e.key)) {
      e.preventDefault();
      springBack();
    } else if (e.key === "End") {
      e.preventDefault();
      complete();
    } else if (e.key === "Enter" || e.key === " ") {
      // A slider has no click action; stop Enter submitting the form.
      e.preventDefault();
    }
  };

  const pct = Math.round(p * 100);
  return (
    <div
      ref={track}
      data-tone={tone}
      className={["slide-confirm", back && "back", dragging && "dragging", working && "working", className]
        .filter(Boolean)
        .join(" ")}
      style={{ "--x": `${x}px`, "--p": p.toFixed(3) } as CSSProperties}
    >
      <span className="sc-fill" />
      <span className="sc-label">{working ? workingLabel : label}</span>
      <button
        ref={knob}
        type="button"
        role="slider"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-valuetext={working ? "Confirmed, working" : `${pct} percent`}
        className="sc-knob"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={onKey}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={working ? RING : ARROW} />
        </svg>
      </button>
    </div>
  );
}
