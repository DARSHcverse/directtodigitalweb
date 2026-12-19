import "server-only";
import { serviceClient } from "@/lib/db/server";
import {
  bucketSum,
  grainOf,
  rangeStart,
  ranked,
  sourceOf,
  ukDay,
  type Grain,
  type Range,
} from "@/lib/admin/trend-buckets";

export type Trends = {
  range: Range;
  grain: Grain;
  buckets: string[];
  enquiries: number[];
  /** Money paid in per bucket (by the date it was paid). */
  paid: number[];
  sources: { name: string; count: number }[];
  totals: { enquiries: number; paid: number };
};

/**
 * The dashboard's chart data for one range. Read-only, and only real rows:
 * an empty range comes back as zeros, which the charts show as an empty state.
 */
export async function getTrends(range: Range): Promise<Trends> {
  const db = serviceClient();
  const today = ukDay(new Date());
  const startDay = rangeStart(range, today);
  // A day of slack before the UK start, so a lead at 00:30 BST is not missed;
  // bucketing by UK date then drops anything earlier.
  const since = new Date(`${startDay}T00:00:00Z`);
  since.setUTCDate(since.getUTCDate() - 1);

  const [leads, invoices] = await Promise.all([
    // select("*") so this works whether or not the source columns
    // (migration 0009) are present: missing ones read as undefined.
    db.from("leads").select("*").is("deleted_at", null).gte("created_at", since.toISOString()),
    db
      .from("invoices")
      .select("total, paid_on")
      .is("deleted_at", null)
      .eq("status", "paid")
      .gte("paid_on", startDay),
  ]);

  if (leads.error) console.error("[admin] trends leads:", leads.error.message);
  if (invoices.error) console.error("[admin] trends invoices:", invoices.error.message);

  type LeadRow = { created_at: string; ref?: string | null; utm_source?: string | null; referrer?: string | null };
  const leadRows = ((leads.data ?? []) as LeadRow[]).filter((l) => ukDay(l.created_at) >= startDay);
  const paidRows = (invoices.data ?? []) as { total: number | string; paid_on: string | null }[];

  const enquiries = bucketSum(leadRows, range, today, (l) => ukDay(l.created_at));
  const paid = bucketSum(paidRows, range, today, (i) => i.paid_on?.slice(0, 10) ?? null, (i) => Number(i.total) || 0);

  return {
    range,
    grain: grainOf(range),
    buckets: enquiries.buckets,
    enquiries: enquiries.values,
    paid: paid.values,
    sources: ranked(leadRows.map(sourceOf)),
    totals: {
      enquiries: enquiries.values.reduce((a, b) => a + b, 0),
      paid: paid.values.reduce((a, b) => a + b, 0),
    },
  };
}
