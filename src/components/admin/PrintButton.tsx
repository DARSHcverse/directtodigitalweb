"use client";

/** Opens the browser print dialogue, where "Save as PDF" produces the file
 *  sent to the client. */
export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="rounded-full border border-edge-strong px-5 py-2.5 text-sm font-bold text-navy-text transition bg-surface shadow-sm hover:bg-surface-2"
    >
      Print / PDF
    </button>
  );
}
