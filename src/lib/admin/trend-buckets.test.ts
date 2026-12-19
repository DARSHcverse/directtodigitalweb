// Run: node --experimental-strip-types --test src/lib/admin/trend-buckets.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, bucketOf, bucketSum, bucketsFor, ranked, sourceOf, ukDay } from "./trend-buckets.ts";

test("UK day: an instant just after midnight BST belongs to the UK date, not the UTC one", () => {
  // 2026-06-30 23:30 UTC is 00:30 on 1 July in London.
  assert.equal(ukDay("2026-06-30T23:30:00Z"), "2026-07-01");
  // In winter London is on UTC.
  assert.equal(ukDay("2026-12-31T23:30:00Z"), "2026-12-31");
});

test("calendar steps cross both clock changes without drifting", () => {
  assert.equal(addDays("2026-03-28", 1), "2026-03-29"); // clocks go forward
  assert.equal(addDays("2026-03-29", 1), "2026-03-30");
  assert.equal(addDays("2026-10-24", 1), "2026-10-25"); // clocks go back
  assert.equal(addDays("2026-10-25", 1), "2026-10-26");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(addDays("2028-03-01", -1), "2028-02-29"); // leap year
});

test("weeks start on Monday; months on the 1st", () => {
  assert.equal(bucketOf("2026-12-19", "week"), "2026-12-14"); // Saturday -> Monday
  assert.equal(bucketOf("2026-12-14", "week"), "2026-12-14"); // Monday stays
  assert.equal(bucketOf("2026-12-20", "week"), "2026-12-14"); // Sunday -> previous Monday
  assert.equal(bucketOf("2026-12-19", "month"), "2026-12-01");
});

test("30 days is 30 daily buckets ending today, even across a clock change", () => {
  const b = bucketsFor("30", "2026-11-10");
  assert.equal(b.length, 30);
  assert.equal(b[0], "2026-10-12");
  assert.equal(b.at(-1), "2026-11-10");
  assert.equal(new Set(b).size, 30);
});

test("90 days is weekly from the Monday on or before the start; 12 months ends this month", () => {
  const w = bucketsFor("90", "2026-12-19");
  assert.equal(w[0], bucketOf(addDays("2026-12-19", -89), "week"));
  assert.equal(w.at(-1), "2026-12-14");
  const m = bucketsFor("365", "2026-02-10");
  assert.equal(m.length, 12);
  assert.equal(m[0], "2025-03-01");
  assert.equal(m.at(-1), "2026-02-01");
});

test("bucketSum counts and sums into the right buckets and ignores the out-of-range", () => {
  const rows = [
    { at: "2026-12-19T09:00:00Z", v: 100 },
    { at: "2026-12-19T23:30:00Z", v: 50 }, // still the 19th in winter
    { at: "2026-12-18T10:00:00Z", v: 25 },
    { at: "2026-01-01T10:00:00Z", v: 999 }, // outside 30 days
  ];
  const counts = bucketSum(rows, "30", "2026-12-19", (r) => ukDay(r.at));
  assert.deepEqual(counts.values.slice(-2), [1, 2]);
  assert.equal(counts.values.reduce((a, b) => a + b, 0), 3);
  const money = bucketSum(rows, "30", "2026-12-19", (r) => ukDay(r.at), (r) => r.v);
  assert.deepEqual(money.values.slice(-2), [25, 150]);
  const none = bucketSum([], "90", "2026-12-19", () => null);
  assert.ok(none.values.every((v) => v === 0));
});

test("source prefers ref, then UTM, then the referring site, else Direct", () => {
  assert.equal(sourceOf({ ref: "flyer", utm_source: "google" }), "flyer");
  assert.equal(sourceOf({ utm_source: "facebook" }), "facebook");
  assert.equal(sourceOf({ referrer: "https://www.google.co.uk/search?q=x" }), "google.co.uk");
  assert.equal(sourceOf({ referrer: "not a url" }), "Direct");
  assert.equal(sourceOf({}), "Direct");
});

test("ranked keeps the top six and folds the rest into Other", () => {
  const names = ["a", "a", "a", "b", "b", "c", "d", "e", "f", "g", "h"];
  const r = ranked(names);
  assert.equal(r.length, 7);
  assert.deepEqual(r[0], { name: "a", count: 3 });
  assert.deepEqual(r.at(-1), { name: "Other", count: 2 });
  assert.equal(ranked(["a", "b", "c"]).length, 3);
});
