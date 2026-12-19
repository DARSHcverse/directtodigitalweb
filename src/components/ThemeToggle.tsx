"use client";

import { useCallback, useRef, useSyncExternalStore, type KeyboardEvent } from "react";
import { cn } from "@/lib/cn";

type Theme = "system" | "light" | "dark";

const KEY = "twc-theme";

/**
 * Reads the stored choice. Anything unrecognised means "follow the system",
 * which is also what an absent key means.
 */
function stored(): Theme {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

/**
 * Subscribes to theme changes. localStorage fires `storage` in *other* tabs
 * only, so a local change dispatches its own event — that keeps a second
 * toggle (header and mobile drawer are both mounted) in step with the first.
 */
function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener("twc-theme-change", cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener("twc-theme-change", cb);
  };
}

/** What a choice looks like right now: "system" resolves through the OS. */
function resolve(t: Theme): "light" | "dark" {
  if (t !== "system") return t;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function current(): "light" | "dark" {
  const pinned = document.documentElement.getAttribute("data-theme");
  return pinned === "light" || pinned === "dark" ? pinned : resolve("system");
}

function apply(next: Theme) {
  try {
    if (next === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, next);
  } catch {
    // Private browsing can refuse storage. The choice still applies to this
    // page; it just will not be remembered.
  }
  const root = document.documentElement;
  if (next === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", next);
  window.dispatchEvent(new Event("twc-theme-change"));
}

/**
 * The brand's colour wave: a blurred sweep of navy and amber washes over the
 * page from the control that was pressed, and the theme swaps underneath it
 * while the page is covered. Skipped when the visible theme does not change
 * and under reduced motion.
 */
function switchWithWave(next: Theme, from: HTMLElement | null) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (resolve(next) === current() || reduced || !document.body.animate) {
    apply(next);
    return;
  }
  const r = from?.getBoundingClientRect() ?? { left: innerWidth - 40, top: 20, width: 0, height: 0 };
  const wave = document.createElement("div");
  wave.className = "theme-wave";
  wave.setAttribute("aria-hidden", "true");
  document.body.append(wave);
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  wave.style.transformOrigin = `${x + innerWidth * 0.2}px ${y + innerHeight * 0.2}px`;
  const anim = wave.animate(
    [
      { opacity: 0, transform: "scale(.15) rotate(-40deg)" },
      { opacity: 0.92, transform: "scale(1.1) rotate(0deg)", offset: 0.45 },
      { opacity: 0, transform: "scale(1.6) rotate(30deg)" },
    ],
    { duration: 900, easing: "cubic-bezier(.4,0,.2,1)" },
  );
  window.setTimeout(() => apply(next), 400);
  anim.onfinish = () => wave.remove();
  anim.oncancel = () => wave.remove();
}

const sun = (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="4.2" stroke="currentColor" strokeWidth="1.8" />
    <path
      d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M18.8 5.2l-1.4 1.4M6.6 17.4l-1.4 1.4"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);
const moon = (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" aria-hidden="true">
    <path
      d="M20 14.2A8.2 8.2 0 0 1 9.8 4a8.4 8.4 0 1 0 10.2 10.2Z"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
  </svg>
);
const monitor = (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" aria-hidden="true">
    <rect x="2.8" y="4" width="18.4" height="12.4" rx="1.8" stroke="currentColor" strokeWidth="1.8" />
    <path d="M8.5 20h7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

const options: { key: Theme; label: string; icon: React.ReactNode }[] = [
  { key: "system", label: "Auto", icon: monitor },
  { key: "light", label: "Light", icon: sun },
  { key: "dark", label: "Dark", icon: moon },
];

/**
 * Auto / Light / Dark as one segmented control, with a glass lens that
 * springs to the chosen option.
 *
 * Auto is kept as an explicit option: once someone picks a side there is
 * otherwise no way back to following the OS. The CSS does the work —
 * `data-theme` on <html> pins a palette and its absence falls through to the
 * prefers-color-scheme media query. ThemeScript applies the saved value
 * before first paint so there is no flash.
 *
 * It is a radio group, so arrow keys move the choice and only the chosen
 * option is a tab stop.
 */
export function ThemeToggle({ className }: { className?: string }) {
  // The server snapshot is "system", which keeps the server and first-paint
  // markup identical; the real value arrives on hydration.
  const theme = useSyncExternalStore(subscribe, stored, () => "system" as Theme);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const index = options.findIndex((o) => o.key === theme);

  const choose = useCallback((next: Theme, from: HTMLElement | null) => {
    if (next === stored()) return;
    switchWithWave(next, from);
  }, []);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const i = (index + step + options.length) % options.length;
    const target = refs.current[i] ?? null;
    target?.focus();
    choose(options[i]!.key, target);
  };

  return (
    <div
      role="radiogroup"
      aria-label="Colour theme"
      onKeyDown={onKey}
      className={cn("seg-lens-group grid grid-cols-3", className)}
      style={{ "--seg-i": index } as React.CSSProperties}
    >
      <span className="seg-lens" aria-hidden="true" />
      {options.map((o, i) => {
        const active = theme === o.key;
        return (
          <button
            key={o.key}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            onClick={(e) => choose(o.key, e.currentTarget)}
            title={`${o.label} theme`}
            className={cn(
              "relative z-10 inline-flex min-h-8 items-center justify-center rounded-md px-2.5 transition-colors",
              active ? "text-ink" : "text-faint hover:text-ink",
            )}
          >
            {o.icon}
            <span className="sr-only">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
