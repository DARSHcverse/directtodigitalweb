/**
 * Liquid glass engine (DESIGN.md UI B), ported from the reference glass.js.
 *
 * Two layers, both optional and both safe to lose:
 *  1. GLASS SKINS  `data-glass` on a button: one shared, hidden WebGL2 canvas
 *     draws a rounded glass lens under it, which swells under the pointer,
 *     catches a highlight that follows it, and has a bright rim with a touch
 *     of colour fringing. Springs (damping ratio 0.42) animate hover and
 *     press; when nothing moves it draws nothing, so the GPU sits idle.
 *  2. LIVE REFRACTION  `data-glass-live="<depth>"` on a floating bar: in
 *     Chromium browsers an SVG displacement map, used as a backdrop filter,
 *     bends what scrolls underneath at the bar's edges. Safari and Firefox
 *     keep the frosted CSS glass instead.
 *
 * Without WebGL2 the buttons keep their normal flat look. Under reduced motion
 * the glass is still drawn but nothing springs. Loaded after hydration (see
 * GlassEngine), because it adds a canvas inside React-rendered elements.
 *
 * Inspired by Liquid Glass UI (MIT, github.com/bilalgursen/liquid-glass).
 */

type Rgba = [number, number, number, number];
type Spring = { x: number; v: number; to: number };
type Item = {
  el: HTMLElement;
  skin: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  swell: Spring;
  press: Spring;
  px: Spring;
  py: Spring;
  dirty: boolean;
  mo: MutationObserver;
};

const root = document.documentElement;
const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
const DPR = () => Math.min(window.devicePixelRatio || 1, 2);
const isDark = () => {
  const t = root.getAttribute("data-theme");
  return t === "dark" || (t !== "light" && darkQuery.matches);
};

// ------------------------------------------------------------ colour helpers
const probe = document.createElement("canvas").getContext("2d");

/** Any CSS colour -> [r, g, b, a] in 0..1 (the 2D canvas normalises it). */
function rgba(css: string, fallback: Rgba): Rgba {
  if (!css || !probe) return fallback;
  probe.fillStyle = "#000";
  probe.fillStyle = css.trim();
  const s = String(probe.fillStyle);
  if (s.startsWith("#")) {
    return [parseInt(s.slice(1, 3), 16) / 255, parseInt(s.slice(3, 5), 16) / 255, parseInt(s.slice(5, 7), 16) / 255, 1];
  }
  const m = s.match(/[\d.]+/g);
  return m ? [+m[0]! / 255, +m[1]! / 255, +m[2]! / 255, m[3] === undefined ? 1 : +m[3]] : fallback;
}
const varOf = (el: Element, name: string) => getComputedStyle(el).getPropertyValue(name).trim();

// ------------------------------------------------------------ 1. glass skins
const VERT = `#version 300 es
in vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uSize; uniform float uRadius; uniform float uDpr;
uniform vec4 uTint; uniform vec3 uBehind; uniform vec4 uLine;
uniform vec2 uPointer; uniform float uBump; uniform float uPress; uniform float uDark; uniform float uRefract;
out vec4 o;
float sdBox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float heightAt(vec2 p) {
  float d = sdBox(p, uSize * 0.5, uRadius);
  float w = min(min(uSize.x, uSize.y) * 0.42, 15.0);
  float t = clamp(-d / w, 0.0, 1.0);
  float h = sqrt(max(1.0 - (1.0 - t) * (1.0 - t), 0.0));
  vec2 dp = p - (uPointer - uSize * 0.5);
  float br = min(uSize.x, uSize.y) * 0.6;
  return h + uBump * 0.45 * exp(-dot(dp, dp) / (br * br));
}
vec3 behind(vec2 q) {
  vec2 g = abs(fract(q / 7.0) - 0.5);
  float line = smoothstep(0.42, 0.5, max(g.x, g.y));
  return mix(uBehind, uLine.rgb, line * uLine.a);
}
void main() {
  vec2 fc = gl_FragCoord.xy / uDpr;
  vec2 p = vec2(fc.x - uSize.x * 0.5, (uSize.y - fc.y) - uSize.y * 0.5);
  float d = sdBox(p, uSize * 0.5, uRadius);
  float alpha = clamp(0.5 - d * uDpr, 0.0, 1.0);
  if (alpha <= 0.0) { o = vec4(0.0); return; }
  float e = 0.75;
  float hx = heightAt(p + vec2(e, 0.0)) - heightAt(p - vec2(e, 0.0));
  float hy = heightAt(p + vec2(0.0, e)) - heightAt(p - vec2(0.0, e));
  float k = min(uSize.x, uSize.y) * 0.32;
  vec3 n = normalize(vec3(-hx * k, -hy * k, 1.0));
  vec2 off = n.xy * uRefract * (1.0 + uPress * 0.6);
  vec3 col = vec3(behind(p + off * 0.9).r, behind(p + off).g, behind(p + off * 1.12).b);
  col = mix(col, uTint.rgb, uTint.a);
  vec2 lp = (uPointer - uSize * 0.5) / max(uSize, vec2(1.0));
  vec3 L = normalize(mix(vec3(-0.35, -0.75, 0.9), vec3(lp.x * 1.6, lp.y * 1.6 - 0.4, 0.9), clamp(uBump, 0.0, 1.0)));
  float spec = pow(max(dot(n, normalize(L + vec3(0.0, 0.0, 1.0))), 0.0), 30.0) * mix(0.16, 0.85, clamp(uBump, 0.0, 1.0));
  float fres = pow(max(1.0 - n.z, 0.0), 1.6);
  float lit = clamp(dot(normalize(n.xy + 1e-4), -normalize(L.xy + 1e-4)) * 0.5 + 0.5, 0.0, 1.0);
  col += vec3(1.0) * spec * mix(0.55, 0.32, uDark);
  col += vec3(1.0) * fres * lit * mix(0.32, 0.16, uDark);
  col *= 1.0 - fres * (1.0 - lit) * mix(0.10, 0.28, uDark);
  float ring = smoothstep(1.2, 0.0, abs(d + 0.7));
  col = mix(col, vec3(1.0), ring * mix(0.42, 0.16, uDark));
  o = vec4(clamp(col, 0.0, 1.0) * alpha, alpha);
}`;

const UNIFORMS = ["uSize", "uRadius", "uDpr", "uTint", "uBehind", "uLine", "uPointer", "uBump", "uPress", "uDark", "uRefract"] as const;

let gl: WebGL2RenderingContext | null = null;
let glCanvas: HTMLCanvasElement | null = null;
const U = {} as Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;

// Hand the main thread back between setup steps, so a tap during start-up is
// never stuck behind context creation or shader compilation.
const yieldTask = () => new Promise<void>((r) => setTimeout(r, 0));

const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;

/**
 * Ask a worker which renderer this device has. Starting the first GPU context
 * can block for over half a second where there is no usable GPU; in a worker
 * that wait never touches the page. Resolves null when it cannot tell.
 */
function probeRenderer(): Promise<string | null> {
  if (typeof OffscreenCanvas === "undefined" || typeof Worker === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const src = `onmessage=()=>{let n="none";try{const g=new OffscreenCanvas(1,1).getContext("webgl2");if(g){const d=g.getExtension("WEBGL_debug_renderer_info");n=String(g.getParameter(d?d.UNMASKED_RENDERER_WEBGL:g.RENDERER));const l=g.getExtension("WEBGL_lose_context");if(l)l.loseContext()}}catch(e){}postMessage(n)}`;
      const url = URL.createObjectURL(new Blob([src], { type: "text/javascript" }));
      const w = new Worker(url);
      let settled = false;
      const done = (v: string | null) => {
        if (settled) return;
        settled = true;
        w.terminate();
        URL.revokeObjectURL(url);
        resolve(v);
      };
      w.onmessage = (e) => done(String(e.data));
      w.onerror = () => done(null);
      setTimeout(() => done(null), 4000);
      w.postMessage(0);
    } catch {
      resolve(null);
    }
  });
}

async function initGL(): Promise<boolean> {
  const probed = await probeRenderer();
  if (probed === "none" || (probed && SOFTWARE.test(probed))) return false;
  await yieldTask();
  glCanvas = document.createElement("canvas");
  glCanvas.width = glCanvas.height = 8;
  gl = glCanvas.getContext("webgl2", { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false, alpha: true });
  if (!gl) return false;
  const g = gl;
  // A software renderer (no usable GPU) draws every frame on the CPU and
  // compiles shaders slowly on the main thread: keep the flat look there.
  const dbg = g.getExtension("WEBGL_debug_renderer_info");
  const renderer = String(g.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : g.RENDERER));
  if (SOFTWARE.test(renderer)) {
    g.getExtension("WEBGL_lose_context")?.loseContext();
    gl = null;
    return false;
  }
  await yieldTask();
  const sh = (type: number, src: string) => {
    const s = g.createShader(type)!;
    g.shaderSource(s, src);
    g.compileShader(s);
    return s;
  };
  const vs = sh(g.VERTEX_SHADER, VERT);
  const fs = sh(g.FRAGMENT_SHADER, FRAG);
  const prog = g.createProgram();
  g.attachShader(prog, vs);
  g.attachShader(prog, fs);
  g.linkProgram(prog);
  // Reading LINK_STATUS straight away blocks until the driver has compiled
  // everything. Where the browser compiles in the background, wait for it.
  const par = g.getExtension("KHR_parallel_shader_compile");
  if (par) {
    const until = performance.now() + 5000;
    while (!g.getProgramParameter(prog, par.COMPLETION_STATUS_KHR)) {
      if (g.isContextLost() || performance.now() > until) return false;
      await new Promise((r) => setTimeout(r, 16));
    }
  } else {
    await yieldTask();
  }
  if (!g.getProgramParameter(prog, g.LINK_STATUS)) {
    throw new Error(g.getShaderInfoLog(vs) || g.getShaderInfoLog(fs) || g.getProgramInfoLog(prog) || "link");
  }
  g.useProgram(prog);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
  const loc = g.getAttribLocation(prog, "a");
  g.enableVertexAttribArray(loc);
  g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0);
  for (const n of UNIFORMS) U[n] = g.getUniformLocation(prog, n);
  glCanvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    disable();
  });
  return true;
}

const items = new Map<HTMLElement, Item>();
let raf = 0;
let last = 0;
let frames = 0;
let enabled = false;

// Damping ratio 0.42: a quick swell with one soft overshoot.
const K = 190;
const C = 2 * 0.42 * Math.sqrt(K);
function spring(s: Spring, dt: number): boolean {
  const a = -K * (s.x - s.to) - C * s.v;
  s.v += a * dt;
  s.x += s.v * dt;
  if (Math.abs(s.x - s.to) < 0.003 && Math.abs(s.v) < 0.01) {
    s.x = s.to;
    s.v = 0;
    return false;
  }
  return true;
}

function paint(it: Item) {
  if (!gl || !glCanvas) return;
  const el = it.el;
  const w = el.clientWidth;
  const h = el.clientHeight;
  if (!w || !h) return;
  const dpr = DPR();
  const W = Math.ceil(w * dpr);
  const H = Math.ceil(h * dpr);
  if (glCanvas.width < W || glCanvas.height < H) {
    glCanvas.width = Math.max(glCanvas.width, W);
    glCanvas.height = Math.max(glCanvas.height, H);
  }
  const cs = getComputedStyle(el);
  const tint = rgba(varOf(el, "--lg-tint"), [1, 1, 1, 0.3]);
  const behind = rgba(varOf(el, "--lg-behind") || varOf(root, "--color-surface"), [1, 1, 1, 1]);
  const line = rgba(varOf(el, "--lg-line"), [0, 0, 0, 0]);
  const radius = Math.min(parseFloat(cs.borderTopLeftRadius) || 12, Math.min(w, h) / 2);
  gl.viewport(0, 0, W, H);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.uniform2f(U.uSize, w, h);
  gl.uniform1f(U.uRadius, radius);
  gl.uniform1f(U.uDpr, dpr);
  gl.uniform4f(U.uTint, tint[0], tint[1], tint[2], tint[3]);
  gl.uniform3f(U.uBehind, behind[0], behind[1], behind[2]);
  gl.uniform4f(U.uLine, line[0], line[1], line[2], line[3]);
  gl.uniform2f(U.uPointer, it.px.x, it.py.x);
  gl.uniform1f(U.uBump, it.swell.x);
  gl.uniform1f(U.uPress, it.press.x);
  gl.uniform1f(U.uDark, isDark() ? 1 : 0);
  gl.uniform1f(U.uRefract, Math.min(w, h) * 0.22);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  if (it.skin.width !== W || it.skin.height !== H) {
    it.skin.width = W;
    it.skin.height = H;
  }
  it.ctx.clearRect(0, 0, W, H);
  it.ctx.drawImage(glCanvas, 0, glCanvas.height - H, W, H, 0, 0, W, H);
  frames++;
  const s = 1 + it.swell.x * 0.045 - it.press.x * 0.06;
  el.style.transform = reducedQuery.matches || Math.abs(s - 1) < 0.0005 ? "" : `scale(${s.toFixed(4)})`;
}

function tick(t: number) {
  raf = 0;
  const dt = Math.min(0.033, last ? (t - last) / 1000 : 0.016);
  last = t;
  let busy = false;
  for (const it of items.values()) {
    if (!it.el.isConnected) {
      forget(it);
      continue;
    }
    let moving = false;
    const springs = [it.swell, it.press, it.px, it.py];
    if (reducedQuery.matches) {
      for (const s of springs) {
        s.x = s.to;
        s.v = 0;
      }
    } else {
      for (const s of springs) moving = spring(s, dt) || moving;
    }
    if (moving || it.dirty) {
      paint(it);
      it.dirty = false;
    }
    busy = busy || moving;
  }
  if (busy) raf = requestAnimationFrame(tick);
  else last = 0;
}

function wake() {
  if (enabled && !raf) raf = requestAnimationFrame(tick);
}

const resize = new ResizeObserver((entries) => {
  for (const e of entries) {
    const it = items.get(e.target as HTMLElement);
    if (it) it.dirty = true;
  }
  wake();
});

function forget(it: Item) {
  resize.unobserve(it.el);
  it.mo.disconnect();
  items.delete(it.el);
}

function skin(el: HTMLElement) {
  if (!enabled || items.has(el)) return;
  const c = document.createElement("canvas");
  c.className = "lg-skin";
  c.setAttribute("aria-hidden", "true");
  el.prepend(c);
  el.classList.add("lg-el");
  const mk = (v: number): Spring => ({ x: v, v: 0, to: v });
  const it: Item = {
    el,
    skin: c,
    ctx: c.getContext("2d")!,
    swell: mk(0),
    press: mk(0),
    px: mk(el.clientWidth * 0.3),
    py: mk(0),
    dirty: true,
    // A state change (pressed, disabled) changes the tint: repaint once.
    mo: new MutationObserver(() => {
      it.dirty = true;
      wake();
    }),
  };
  items.set(el, it);
  const at = (e: PointerEvent) => {
    const r = el.getBoundingClientRect();
    const z = r.width / (el.clientWidth || 1);
    it.px.to = (e.clientX - r.left) / z;
    it.py.to = (e.clientY - r.top) / z;
  };
  el.addEventListener("pointerenter", (e) => {
    at(e);
    it.px.x = it.px.to;
    it.py.x = it.py.to;
    it.swell.to = 1;
    wake();
  });
  el.addEventListener("pointermove", (e) => {
    at(e);
    wake();
  });
  el.addEventListener("pointerleave", () => {
    it.swell.to = 0;
    it.press.to = 0;
    it.px.to = el.clientWidth * 0.3;
    it.py.to = 0;
    wake();
  });
  el.addEventListener("pointerdown", () => {
    it.press.to = 1;
    wake();
  });
  for (const ev of ["pointerup", "pointercancel"] as const) {
    el.addEventListener(ev, () => {
      it.press.to = 0;
      wake();
    });
  }
  el.addEventListener("focus", () => {
    if (!it.swell.to) {
      it.swell.to = 0.6;
      wake();
    }
  });
  el.addEventListener("blur", () => {
    if (!el.matches(":hover")) {
      it.swell.to = 0;
      wake();
    }
  });
  resize.observe(el);
  it.mo.observe(el, { attributes: true, attributeFilter: ["class", "aria-pressed", "aria-expanded", "disabled"] });
  wake();
}

function repaintAll() {
  for (const it of items.values()) it.dirty = true;
  wake();
}

function disable() {
  enabled = false;
  for (const it of items.values()) {
    it.skin.remove();
    it.el.classList.remove("lg-el");
    it.el.style.transform = "";
    forget(it);
  }
  root.classList.remove("lg");
}

// ------------------------------------------------------------ 2. live refraction
const svgNS = "http://www.w3.org/2000/svg";
let defs: SVGDefsElement | null = null;
let fid = 0;
const live = new WeakSet<HTMLElement>();
const uaData = (navigator as Navigator & { userAgentData?: { brands?: { brand: string }[] } }).userAgentData;
const chromium = !!uaData?.brands?.some((b) => /Chromium/.test(b.brand));

/**
 * R and G hold how far to bend each pixel: strongest at the rim, none in the
 * middle. Written straight into a 24-bit BMP rather than through a canvas:
 * the first canvas draw on a phone without a usable GPU can block for a
 * third of a second, and this needs no encoder at all.
 */
function displacementMap(w: number, h: number, r: number, bevel: number): Blob {
  const row = (w * 3 + 3) & ~3;
  const buf = new ArrayBuffer(54 + row * h);
  const v = new DataView(buf);
  v.setUint16(0, 0x4d42, true); // "BM"
  v.setUint32(2, buf.byteLength, true);
  v.setUint32(10, 54, true); // pixel data offset
  v.setUint32(14, 40, true); // BITMAPINFOHEADER
  v.setInt32(18, w, true);
  v.setInt32(22, h, true); // positive: rows run bottom to top
  v.setUint16(26, 1, true);
  v.setUint16(28, 24, true);
  v.setUint32(34, row * h, true);
  const d = new Uint8Array(buf);
  for (let y = 0; y < h; y++) {
    const base = 54 + (h - 1 - y) * row;
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - w / 2;
      const py = y + 0.5 - h / 2;
      const qx = Math.abs(px) - w / 2 + r;
      const qy = Math.abs(py) - h / 2 + r;
      const dist = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
      const t = Math.min(Math.max(-dist / bevel, 0), 1);
      const strength = Math.pow(1 - t, 2.2);
      let nx = 0;
      let ny = 0;
      if (qx > 0 && qy > 0) {
        const l = Math.hypot(qx, qy) || 1;
        nx = (Math.sign(px) * qx) / l;
        ny = (Math.sign(py) * qy) / l;
      } else if (qx > qy) nx = Math.sign(px);
      else ny = Math.sign(py);
      const i = base + x * 3; // BMP stores blue, green, red
      d[i] = 128;
      d[i + 1] = Math.round(128 - ny * strength * 127);
      d[i + 2] = Math.round(128 - nx * strength * 127);
    }
  }
  return new Blob([buf], { type: "image/bmp" });
}

function liquid(el: HTMLElement, depth: number) {
  if (live.has(el)) return;
  live.add(el);
  // Publish the bar's height so content can leave room for it (--<id>-h).
  const publish = () => {
    if (el.id && el.parentElement) el.parentElement.style.setProperty(`--${el.id}-h`, `${el.clientHeight}px`);
  };
  if (!chromium) {
    new ResizeObserver(publish).observe(el);
    publish();
    return;
  }
  if (!defs) {
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("width", "0");
    svg.setAttribute("height", "0");
    svg.style.position = "absolute";
    defs = document.createElementNS(svgNS, "defs");
    svg.append(defs);
    document.body.append(svg);
  }
  const id = `lg-refract-${++fid}`;
  const f = document.createElementNS(svgNS, "filter");
  f.setAttribute("id", id);
  f.setAttribute("color-interpolation-filters", "sRGB");
  const img = document.createElementNS(svgNS, "feImage");
  img.setAttribute("result", "map");
  img.setAttribute("preserveAspectRatio", "none");
  const disp = document.createElementNS(svgNS, "feDisplacementMap");
  disp.setAttribute("in", "SourceGraphic");
  disp.setAttribute("in2", "map");
  disp.setAttribute("xChannelSelector", "R");
  disp.setAttribute("yChannelSelector", "G");
  disp.setAttribute("scale", String(depth));
  f.append(img, disp);
  defs.append(f);
  let key = "";
  let href = "";
  const update = () => {
    publish();
    const w = Math.round(el.clientWidth);
    const h = Math.round(el.clientHeight);
    if (!w || !h || `${w}x${h}` === key) return;
    key = `${w}x${h}`;
    const r = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, Math.min(w, h) / 2);
    const s = Math.min(1, 640 / Math.max(w, h)); // a small map, stretched: cheap to build
    if (href) URL.revokeObjectURL(href);
    href = URL.createObjectURL(
      displacementMap(Math.max(8, Math.round(w * s)), Math.max(8, Math.round(h * s)), r * s, Math.max(10, Math.min(w, h) * 0.45) * s),
    );
    img.setAttribute("href", href);
    for (const a of ["x", "y"]) {
      img.setAttribute(a, "0");
      f.setAttribute(a, "0");
    }
    img.setAttribute("width", String(w));
    img.setAttribute("height", String(h));
    f.setAttribute("filterUnits", "userSpaceOnUse");
    f.setAttribute("primitiveUnits", "userSpaceOnUse");
    f.setAttribute("width", String(w));
    f.setAttribute("height", String(h));
  };
  new ResizeObserver(update).observe(el);
  update();
  el.style.setProperty("--lg-backdrop", `url(#${id})`);
  el.classList.add("lg-live");
}

// ------------------------------------------------------------ start
function scan(node: ParentNode) {
  node.querySelectorAll<HTMLElement>("[data-glass]").forEach(skin);
  node.querySelectorAll<HTMLElement>("[data-glass-live]").forEach((el) => liquid(el, Number(el.dataset.glassLive) || 24));
}

let started = false;

export function startGlass() {
  if (started) return;
  started = true;
  if (chromium) root.classList.add("lg-chromium");
  // Refraction needs no WebGL, so it starts now; skins wait for the GPU.
  scan(document);
  initGL()
    .catch((e) => {
      console.warn("Glass: WebGL2 unavailable, using the flat look.", e);
      return false;
    })
    .then((ok) => {
      enabled = ok;
      if (!ok) return;
      root.classList.add("lg");
      document.querySelectorAll<HTMLElement>("[data-glass]").forEach(skin);
    });
  // React mounts and unmounts glass elements as people navigate.
  new MutationObserver((records) => {
    for (const r of records) {
      r.addedNodes.forEach((n) => {
        if (!(n instanceof HTMLElement)) return;
        if (n.matches("[data-glass]")) skin(n);
        if (n.matches("[data-glass-live]")) liquid(n, Number(n.dataset.glassLive) || 24);
        scan(n);
      });
    }
  }).observe(document.body, { childList: true, subtree: true });
  new MutationObserver(repaintAll).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  darkQuery.addEventListener("change", repaintAll);
}

/** For the quality gates: proves the engine is idle when nothing moves. */
export function glassStats() {
  return { enabled, chromium, items: items.size, frames, running: !!raf };
}
