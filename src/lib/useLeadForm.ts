"use client";

import { useState } from "react";
import type { LeadInput } from "@/lib/lead";
import { readAttribution } from "@/lib/attribution";
import { track } from "@/lib/analytics";
import type { SendState } from "@/components/SendButton";

type Status = {
  loading: boolean;
  success: string | null;
  error: string | null;
  /** The send button's Send -> Working -> Done -> (Failed) state. */
  phase: SendState;
  /** Counts failures, so the button's shake replays each time. */
  fails: number;
};

const IDLE: Status = { loading: false, success: null, error: null, phase: "idle", fails: 0 };

/** How long the tick shows before the success panel opens. */
const DONE_MS = 700;

/** Shared submit logic for the contact, quote and booking forms. */
export function useLeadForm<T extends Record<string, string>>(initial: T) {
  const [form, setForm] = useState<T>(initial);
  const [status, setStatus] = useState<Status>(IDLE);

  /** Set one field directly, for controls that are not DOM inputs. */
  function setField(name: string, value: string) {
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  function handleChange(
    event: React.ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >,
  ) {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  async function submit(
    lead: Omit<LeadInput, "companyWebsite">,
    honeypot: string,
    successMessage: string,
  ) {
    setStatus((s) => ({ ...s, loading: true, success: null, error: null, phase: "working" }));
    try {
      const res = await fetch("/api/lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // Source travels with every form, so contact and booking enquiries
        // are attributed as well as quotes.
        body: JSON.stringify({
          ...readAttribution(),
          ...lead,
          companyWebsite: honeypot,
        }),
      });

      const data: unknown = await res.json().catch(() => null);

      if (!res.ok) {
        const message =
          data && typeof data === "object" && "error" in data
            ? String((data as { error: unknown }).error)
            : "Something went wrong. Please try again.";
        throw new Error(message);
      }

      // A moment of "done" on the button, then the caller opens its success
      // panel. Skipped for people who have asked for less motion.
      setStatus((s) => ({ ...s, loading: false, phase: "done" }));
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        await new Promise((resolve) => setTimeout(resolve, DONE_MS));
      }
      setStatus((s) => ({ ...s, success: successMessage, error: null, phase: "idle" }));
      // Recorded only if the visitor accepted analytics. No personal data.
      track("generate_lead", {
        form: lead.kind,
        ...(lead.trade ? { trade: lead.trade } : {}),
      });
      setForm(initial);
      return true;
    } catch (err) {
      setStatus((s) => ({
        ...s,
        loading: false,
        success: null,
        error: err instanceof Error ? err.message : "Something went wrong.",
        phase: "failed",
        fails: s.fails + 1,
      }));
      return false;
    }
  }

  return { form, setForm, status, handleChange, submit, setField};
}
