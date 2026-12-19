/**
 * Small, dependency-free SVG charts (DESIGN.md UI E), ported from charts.js.
 *
 * Columns (amount per bucket), a line (a running total) and ranked bars. The
 * same rules everywhere: thin marks with 4px rounded data-ends, hairline
 * solid gridlines, text in text colours (never the series colour), one
 * selective label, a tooltip on hover AND on keyboard focus (arrow keys move
 * along the chart). Colours come from CSS variables, so the charts follow
 * light and dark without being redrawn.
 *
 * Labels can come from visitors (lead sources), so all text goes in with
 * textContent, never innerHTML. Browser-only: call after the box is mounted.
 */

const NS = "http://www.w3.org/2000/svg";
const PLOT_H = 168;
const AXIS_H = 24;
const PAD_T = 14;
const LEFT = 48;
const RIGHT = 14;

type Attrs = Record<string, string | number | null | undefined>;

function s<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Attrs, parent?: Element): SVGElementTagNameMap[K] {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) if (attrs[k] != null) n.setAttribute(k, String(attrs[k]));
  if (parent) parent.append(n);
  return n;
}

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string | null, text?: string | null): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

/** 0, then 3-5 clean steps up to at least max. */
export function niceTicks(max: number): number[] {
  if (!(max > 0)) return [0, 1];
  const raw = max / 4;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((st) => st >= raw) ?? 10 * mag;
  const out: number[] = [];
  for (let v = 0; v < max + step * 0.999; v += step) out.push(+v.toFixed(10));
  return out;
}

/** A column with a 4px rounded top and a square foot on the baseline. */
function columnPath(x: number, y: number, w: number, hgt: number): string {
  if (hgt <= 0) return "";
  const r = Math.min(4, w / 2, hgt);
  return `M${x},${y + hgt}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + hgt}Z`;
}

/** Horizontal: square at the left baseline, rounded at the tip. */
function barPath(x: number, y: number, w: number, hgt: number): string {
  if (w <= 0) return "";
  const r = Math.min(4, hgt / 2, w);
  return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + hgt - r}Q${x + w},${y + hgt} ${x + w - r},${y + hgt}H${x}Z`;
}

/** One tooltip per chart card: value first (strong), what it is second. */
function tooltip(card: HTMLElement) {
  let tip = card.querySelector<HTMLElement>(".viz-tip");
  if (!tip) {
    tip = h("div", "viz-tip");
    tip.hidden = true;
    card.append(tip);
  }
  const t = tip;
  return {
    show(x: number, y: number, value: string, label: string) {
      t.replaceChildren(h("strong", null, value), h("span", null, label));
      t.hidden = false;
      const cw = card.clientWidth;
      const tw = t.offsetWidth;
      t.style.left = `${Math.max(4, Math.min(cw - tw - 4, x - tw / 2))}px`;
      t.style.top = `${Math.max(4, y - t.offsetHeight - 10)}px`;
    },
    hide() {
      t.hidden = true;
    },
  };
}

/** The chart is one tab stop; arrow keys move along it and show the tooltip. */
function keyboard(svg: SVGSVGElement, n: number, focusAt: (i: number) => void, blur: () => void) {
  let i = -1;
  svg.setAttribute("tabindex", "0");
  svg.addEventListener("keydown", (e) => {
    if (!n) return;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") i = Math.min(n - 1, i + 1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") i = Math.max(0, i < 0 ? n - 1 : i - 1);
    else if (e.key === "Home") i = 0;
    else if (e.key === "End") i = n - 1;
    else return;
    e.preventDefault();
    focusAt(i);
  });
  svg.addEventListener("focus", () => {
    i = n - 1;
    focusAt(i);
  });
  svg.addEventListener("blur", () => {
    i = -1;
    blur();
  });
}

function frame(box: HTMLElement, summary: string) {
  const w = Math.max(240, box.clientWidth);
  const H = PAD_T + PLOT_H + AXIS_H;
  const svg = s("svg", { class: "viz", width: w, height: H, viewBox: `0 0 ${w} ${H}`, role: "img", "aria-label": summary });
  box.replaceChildren(svg);
  return { svg, w, plotW: w - LEFT - RIGHT };
}

function yAxis(svg: SVGSVGElement, w: number, ticks: number[], fmt: (v: number) => string) {
  const top = ticks[ticks.length - 1]!;
  const y = (v: number) => PAD_T + PLOT_H - (v / top) * PLOT_H;
  const g = s("g", { class: "viz-grid" }, svg);
  for (const t of ticks) {
    s("line", { x1: LEFT, x2: w - RIGHT, y1: y(t), y2: y(t) }, g);
    s("text", { x: LEFT - 8, y: y(t) + 4, "text-anchor": "end", class: "viz-axis" }, g).textContent = fmt(t);
  }
  return y;
}

function xLabels(svg: SVGSVGElement, xs: number[], labels: string[]) {
  const span = xs[xs.length - 1]! - xs[0]!;
  const every = Math.ceil(labels.length / Math.max(2, Math.floor(span / 64 + 1)));
  labels.forEach((l, i) => {
    if ((labels.length - 1 - i) % every) return; // always label the latest
    s("text", { x: xs[i], y: PAD_T + PLOT_H + 17, "text-anchor": "middle", class: "viz-axis" }, svg).textContent = l;
  });
}

type Series = {
  labels: string[];
  long: string[];
  values: number[];
  fmt: (v: number) => string;
  axisFmt?: (v: number) => string;
  summary: string;
};

/** Columns: one value per bucket. */
export function columns(box: HTMLElement, card: HTMLElement, o: Series) {
  const { svg, w, plotW } = frame(box, o.summary);
  const y = yAxis(svg, w, niceTicks(Math.max(...o.values)), o.axisFmt ?? o.fmt);
  const n = o.values.length;
  const band = plotW / n;
  const bw = Math.max(3, Math.min(24, band - 4));
  const xs = o.values.map((_, i) => LEFT + band * i + band / 2);
  const tip = tooltip(card);
  const bars = o.values.map((v, i) =>
    s("path", { class: "viz-col", d: columnPath(xs[i]! - bw / 2, y(v), bw, PAD_T + PLOT_H - y(v)) }, svg),
  );
  s("line", { class: "viz-base", x1: LEFT, x2: w - RIGHT, y1: PAD_T + PLOT_H, y2: PAD_T + PLOT_H }, svg);
  xLabels(svg, xs, o.labels);
  const show = (i: number) => {
    bars.forEach((b, j) => b.classList.toggle("on", j === i));
    tip.show(xs[i]! + box.offsetLeft, Math.min(y(o.values[i]!), PAD_T + PLOT_H - 4) + box.offsetTop, o.fmt(o.values[i]!), o.long[i]!);
  };
  const hide = () => {
    bars.forEach((b) => b.classList.remove("on"));
    tip.hide();
  };
  o.values.forEach((_, i) => {
    // The hit target is the whole band, not just the bar.
    const hit = s("rect", { class: "viz-hit", x: LEFT + band * i, y: PAD_T, width: band, height: PLOT_H }, svg);
    hit.addEventListener("pointerenter", () => show(i));
    hit.addEventListener("pointerleave", hide);
  });
  keyboard(svg, n, show, hide);
}

/** A line with a soft area wash: a running total, labelled at its end. */
export function line(box: HTMLElement, card: HTMLElement, o: Series) {
  const { svg, w, plotW } = frame(box, o.summary);
  const y = yAxis(svg, w, niceTicks(Math.max(1, ...o.values)), o.axisFmt ?? o.fmt);
  const n = o.values.length;
  const step = n > 1 ? plotW / (n - 1) : 0;
  const xs = o.values.map((_, i) => LEFT + (n > 1 ? step * i : plotW / 2));
  const pts = o.values.map((v, i) => `${xs[i]!.toFixed(1)},${y(v).toFixed(1)}`);
  s("path", { class: "viz-area", d: `M${xs[0]},${y(0)}L${pts.join("L")}L${xs[n - 1]},${y(0)}Z` }, svg);
  s("line", { class: "viz-base", x1: LEFT, x2: w - RIGHT, y1: PAD_T + PLOT_H, y2: PAD_T + PLOT_H }, svg);
  s("path", { class: "viz-line", d: `M${pts.join("L")}` }, svg);
  xLabels(svg, xs, o.labels);
  const last = o.values[n - 1]!;
  s("circle", { class: "viz-dot", cx: xs[n - 1], cy: y(last), r: 4 }, svg);
  s("text", { class: "viz-end", x: xs[n - 1]! - 8, y: y(last) - 10, "text-anchor": "end" }, svg).textContent = o.fmt(last);
  const cross = s("line", { class: "viz-cross", y1: PAD_T, y2: PAD_T + PLOT_H, visibility: "hidden" }, svg);
  const hover = s("circle", { class: "viz-dot", r: 4, visibility: "hidden" }, svg);
  const tip = tooltip(card);
  const show = (i: number) => {
    cross.setAttribute("x1", String(xs[i]));
    cross.setAttribute("x2", String(xs[i]));
    cross.setAttribute("visibility", "visible");
    hover.setAttribute("cx", String(xs[i]));
    hover.setAttribute("cy", String(y(o.values[i]!)));
    hover.setAttribute("visibility", "visible");
    tip.show(xs[i]! + box.offsetLeft, y(o.values[i]!) + box.offsetTop, o.fmt(o.values[i]!), o.long[i]!);
  };
  const hide = () => {
    cross.setAttribute("visibility", "hidden");
    hover.setAttribute("visibility", "hidden");
    tip.hide();
  };
  const hit = s("rect", { class: "viz-hit", x: LEFT - 6, y: PAD_T, width: plotW + 12, height: PLOT_H }, svg);
  hit.addEventListener("pointermove", (e) => {
    // The crosshair snaps to the nearest bucket.
    const r = svg.getBoundingClientRect();
    const x = (e.clientX - r.left) * (w / r.width);
    show(Math.max(0, Math.min(n - 1, Math.round((x - LEFT) / (step || 1)))));
  });
  hit.addEventListener("pointerleave", hide);
  keyboard(svg, n, show, hide);
}

/** Ranked horizontal bars, largest first; "Other" in muted grey. */
export function ranked(
  box: HTMLElement,
  card: HTMLElement,
  o: { items: { name: string; count: number }[]; fmt: (v: number) => string; summary: string },
) {
  const rowH = 30;
  const bh = 14;
  const labelW = Math.min(170, Math.max(90, box.clientWidth * 0.36));
  const w = Math.max(240, box.clientWidth);
  const hgt = o.items.length * rowH + 4;
  const svg = s("svg", { class: "viz", width: w, height: hgt, viewBox: `0 0 ${w} ${hgt}`, role: "img", "aria-label": o.summary });
  box.replaceChildren(svg);
  const max = Math.max(1, ...o.items.map((d) => d.count));
  const room = w - labelW - 48;
  const tip = tooltip(card);
  const rows = o.items.map((d, i) => {
    const y0 = i * rowH + (rowH - bh) / 2;
    const bw = Math.max(2, (d.count / max) * room);
    s("text", { class: "viz-label", x: labelW - 10, y: y0 + bh - 2, "text-anchor": "end" }, svg).textContent =
      d.name.length > 22 ? `${d.name.slice(0, 21)}…` : d.name;
    const bar = s("path", { class: d.name === "Other" ? "viz-col muted" : "viz-col", d: barPath(labelW, y0, bw, bh) }, svg);
    s("text", { class: "viz-end", x: labelW + bw + 6, y: y0 + bh - 2 }, svg).textContent = o.fmt(d.count);
    return { bar, y: y0, bw };
  });
  s("line", { class: "viz-base", x1: labelW, x2: labelW, y1: 0, y2: hgt }, svg);
  const show = (i: number) => {
    rows.forEach((r, j) => r.bar.classList.toggle("on", j === i));
    tip.show(labelW + rows[i]!.bw / 2 + box.offsetLeft, rows[i]!.y + box.offsetTop, o.fmt(o.items[i]!.count), o.items[i]!.name);
  };
  const hide = () => {
    rows.forEach((r) => r.bar.classList.remove("on"));
    tip.hide();
  };
  o.items.forEach((_, i) => {
    const hit = s("rect", { class: "viz-hit", x: 0, y: i * rowH, width: w, height: rowH }, svg);
    hit.addEventListener("pointerenter", () => show(i));
    hit.addEventListener("pointerleave", hide);
  });
  keyboard(svg, o.items.length, show, hide);
}
