import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Full pills that lift under the pointer. Amber is the one primary action;
 *  the rest are quiet surface buttons with a hairline edge (DESIGN.md .btn). */
const base =
  "lift inline-flex min-h-12 items-center justify-center rounded-full px-6 py-3 text-base font-bold no-underline " +
  "disabled:pointer-events-none disabled:opacity-60";

const variants = {
  primary: "bg-amber text-on-amber shadow-sm hover:bg-amber-deep",
  navy: "bg-navy text-white hover:bg-navy-deep",
  secondary:
    "border border-edge-strong bg-surface text-navy-text shadow-sm hover:bg-surface-2",
  onDark:
    "border border-white/30 bg-white/5 text-white hover:border-white/60 hover:bg-white/10",
} as const;

type Variant = keyof typeof variants;

export function ButtonLink({
  href,
  variant = "secondary",
  className,
  children,
}: {
  href: string;
  variant?: Variant;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={cn(base, variants[variant], className)}>
      {children}
    </Link>
  );
}

export function Button({
  variant = "secondary",
  className,
  children,
  ...props
}: ComponentProps<"button"> & { variant?: Variant }) {
  return (
    <button className={cn(base, variants[variant], className)} {...props}>
      {children}
    </button>
  );
}
