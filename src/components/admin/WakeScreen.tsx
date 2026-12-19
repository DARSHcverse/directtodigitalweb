"use client";

import Image from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Odometer } from "@/components/Odometer";
import { SlideToConfirm } from "@/components/admin/SlideToConfirm";
import { WAKE_COOKIE, londonDay } from "@/lib/admin/wake";

/** A clock as an external store: the current minute, ticking every 10s. */
function subscribeClock(cb: () => void) {
  const t = window.setInterval(cb, 10_000);
  return () => window.clearInterval(t);
}
const minuteNow = () => Math.floor(Date.now() / 60_000);
// On the server there is no visitor clock yet: the time rolls in on arrival.
const noMinute = () => null;

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function greeting(hour: number): string {
  if (hour < 5) return "You're up late";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  if (hour < 22) return "Good evening";
  return "Good night";
}

/**
 * The once-a-day opening for the admin (DESIGN.md UI D): the brand's navy
 * sky, a glass card with the time rolling into place, a greeting, and
 * "slide to wake". Sliding clears the sky from the knob outward.
 *
 * Whether it is due is decided on the server from a cookie (see AdminShell),
 * so it is in the first paint rather than flashing in, and the admin behind
 * it is inert until it goes. The cookie is per browser, so each device gets
 * its own opening each day.
 */
export function WakeScreen({ name, tagline }: { name: string; tagline: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(true);
  // The time is the visitor's own, so it is filled in after hydration.
  const minute = useSyncExternalStore(subscribeClock, minuteNow, noMinute);
  const now = minute === null ? null : new Date(minute * 60_000);

  useEffect(() => {
    if (window.matchMedia("(hover: hover)").matches) {
      box.current?.querySelector<HTMLElement>(".sc-knob")?.focus();
    }
  }, []);

  function finish() {
    document.querySelector("[data-wake-inert]")?.removeAttribute("inert");
    setOpen(false);
    document.getElementById("admin-main")?.focus({ preventScroll: true });
  }

  async function wake() {
    document.cookie = `${WAKE_COOKIE}=${londonDay()}; path=/; max-age=${60 * 60 * 48}; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
    const el = box.current;
    const knob = el?.querySelector(".sc-knob")?.getBoundingClientRect();
    if (!el || !knob || reduced() || !el.animate) {
      if (el?.animate) await el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220 }).finished.catch(() => {});
      finish();
      return;
    }
    const x = knob.left + knob.width / 2;
    const y = knob.top + knob.height / 2;
    const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));

    // A ring of the brand colours spreads from the knob while the sky
    // clears from the inside out.
    const ring = document.createElement("div");
    ring.className = "wake-ripple";
    ring.setAttribute("aria-hidden", "true");
    ring.style.left = `${x}px`;
    ring.style.top = `${y}px`;
    document.body.append(ring);
    ring.animate(
      [{ transform: "scale(1)", opacity: 1 }, { transform: `scale(${(far * 2.4) / 40})`, opacity: 0 }],
      { duration: 1100, easing: "cubic-bezier(.2,.7,.2,1)" },
    ).onfinish = () => ring.remove();
    el.querySelector(".wake-card")?.animate(
      [{ transform: "none", opacity: 1 }, { transform: "scale(1.08)", opacity: 0 }],
      { duration: 520, easing: "ease-in", fill: "forwards" },
    );
    el.style.setProperty("--wake-x", `${x}px`);
    el.style.setProperty("--wake-y", `${y}px`);
    el.classList.add("opening");
    await el
      .animate([{ "--wake-r": "-90px" }, { "--wake-r": `${Math.ceil(far * 1.1)}px` }], {
        duration: 950,
        easing: "cubic-bezier(.55,0,.25,1)",
        fill: "forwards",
      })
      .finished.catch(() => {});
    finish();
  }

  if (!open) return null;

  const time = now ? now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "00:00";
  return (
    <div ref={box} className="wake" role="dialog" aria-modal="true" aria-labelledby="wake-hi">
      <div className="wake-sky" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <div className="wake-card">
        <Image className="wake-logo" src="/TradeIcon-dark.png" alt="" width={88} height={88} priority />
        <p className="wake-time" aria-hidden="true">
          <Odometer value={time} id="wake-time" mode="mount" />
        </p>
        <p className="wake-date">
          {now ? now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }) : "\u00a0"}
        </p>
        <h1 className="wake-hi" id="wake-hi">
          {now ? `${greeting(now.getHours())}, ${name}.` : `Hello, ${name}.`}
        </h1>
        <p className="wake-tag">{tagline}</p>
        <form action={wake}>
          <SlideToConfirm label="Slide to wake" workingLabel="Good to go" />
        </form>
      </div>
    </div>
  );
}
