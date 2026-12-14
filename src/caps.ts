import { CAP_STEP, SNOW, type SnowConfig, type SnowTone } from "./config";

type Icicle = { x: number; length: number; width: number };
type Drop = Icicle & { drip: boolean; lean: number };
type Frost = {
  from: number;
  to: number;
  crust: Float32Array;
  curtain: Drop[];
  grains: Array<{ x: number; lift: number; r: number }>;
  glints: Array<{ at: number; length: number }>;
  reach: number;
};

export type Cap = {
  heights: Float32Array;
  icicles: Icicle[];
  frost: Frost | null;
  limits: Float32Array;
  span: number;
  peak: number;
  pending: number;
  tone: SnowTone;
  dirty: boolean;
  image: HTMLCanvasElement;
  hang: number;
};

const STEP = CAP_STEP;
const PAD = 4;
const HANG = 10;
const FROZEN_HANG = 28;

const taper = (t: number) => Math.sin(Math.PI * t) ** 0.3;

export function createCap(span: number, frozenFace = 0): Cap {
  const count = Math.max(2, Math.ceil(span / STEP) + 1);
  const peak = Math.min(SNOW.cap.maxHeight, Math.max(SNOW.cap.minHeight, span * 0.06));
  const [minFill, maxFill] = SNOW.cap.initialFill;
  const fill = minFill + Math.random() * (maxFill - minFill);
  const waves = Array.from({ length: 3 }, (_, i) => ({
    freq: (i + 1) * (1.5 + Math.random() * 2),
    phase: Math.random() * Math.PI * 2,
    amp: 0.18 / (i + 1),
  }));
  const frost = frozenFace > 0 ? createFrost(span, frozenFace) : null;
  const heights = new Float32Array(count);
  const limits = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    let lumps = 1;
    for (const w of waves) lumps += w.amp * Math.sin(t * w.freq * Math.PI * 2 + w.phase);
    limits[i] = frost ? 0 : peak * taper(t) * lumps;
    heights[i] = limits[i] * fill;
  }
  const icicles: Icicle[] = [];
  if (!frost && span >= SNOW.cap.icicleMinSpan) {
    const count = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i++) {
      const t = i === 2 ? 0.35 + Math.random() * 0.3 : i === 0 ? 0.06 + Math.random() * 0.14 : 0.8 + Math.random() * 0.14;
      icicles.push({ x: t * span, length: 4 + Math.random() * 6, width: 1.6 + Math.random() * 1.2 });
    }
  }
  return {
    heights,
    icicles,
    frost,
    limits,
    span,
    peak,
    pending: 0,
    tone: "dark",
    dirty: true,
    image: document.createElement("canvas"),
    hang: frost ? Math.min(FROZEN_HANG, frost.reach + 4) : HANG,
  };
}

function createFrost(span: number, face: number): Frost {
  const from = 0;
  const to = span;
  const reach = Math.min(FROZEN_HANG - 4, face * 0.45);
  const crust = new Float32Array(Math.max(2, Math.ceil(span / STEP) + 1));
  const phase = Math.random() * Math.PI * 2;
  for (let i = 0; i < crust.length; i++) {
    const t = i / (crust.length - 1);
    const edge = Math.min(1, Math.min(t, 1 - t) * 8);
    crust[i] = (1.8 + 0.9 * Math.sin(t * 7 + phase) ** 2 + Math.random() * 0.4) * edge;
  }
  const count = Math.max(2, Math.min(6, Math.round(span / 40)));
  const curtain: Drop[] = [];
  for (let i = 0; i < count; i++) {
    const x = span * (0.12 + 0.76 * ((i + 0.2 + Math.random() * 0.6) / count));
    const long = i === Math.floor(count / 2) || Math.random() < 0.2;
    curtain.push({
      x,
      length: reach * (long ? 0.8 + Math.random() * 0.2 : 0.3 + Math.random() * 0.35),
      width: 1.6 + Math.random() * 1.4,
      drip: long && Math.random() < 0.6,
      lean: (Math.random() - 0.5) * 1.2,
    });
  }
  const grains = Array.from({ length: Math.round(span / 2.5) }, () => ({
    x: Math.random() * span,
    lift: Math.random() * 1.4,
    r: 0.35 + Math.random() * 0.5,
  }));
  const glints = Array.from({ length: 2 + Math.floor(Math.random() * 2) }, () => ({
    at: 0.1 + Math.random() * 0.7,
    length: 4 + Math.random() * 10,
  }));
  return { from, to, reach, crust, curtain, grains, glints };
}

export function isIce(cap: Cap, along: number) {
  return cap.frost !== null && along >= cap.frost.from && along <= cap.frost.to;
}

type Palette = SnowConfig["tones"][SnowTone];

function drawIcicle(ctx: CanvasRenderingContext2D, drop: Drop, top: number, palette: Palette) {
  const { x, length, width, lean } = drop;
  const tipX = x + lean;
  const tip = top + length;
  const body = ctx.createLinearGradient(x - width, 0, x + width, 0);
  body.addColorStop(0, palette.glaze);
  body.addColorStop(0.4, palette.ice);
  body.addColorStop(1, palette.glazeDeep);
  ctx.fillStyle = body;
  const cone = new Path2D();
  cone.moveTo(x - width, top);
  cone.bezierCurveTo(x - width * 0.7, top + length * 0.35, tipX - width * 0.2, tip - length * 0.25, tipX, tip);
  cone.bezierCurveTo(tipX + width * 0.2, tip - length * 0.25, x + width * 0.7, top + length * 0.35, x + width, top);
  ctx.fill(cone);
  if (palette.outline !== "transparent") {
    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = 0.5;
    ctx.stroke(cone);
  }
  ctx.strokeStyle = palette.highlight;
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(x - width * 0.55, top + 0.5);
  ctx.quadraticCurveTo(x - width * 0.35, top + length * 0.4, tipX - width * 0.1, top + length * 0.75);
  ctx.stroke();
  if (drop.drip) {
    const drip = ctx.createRadialGradient(tipX - 0.4, tip + 1.6, 0.1, tipX, tip + 2, 1.4);
    drip.addColorStop(0, palette.highlight);
    drip.addColorStop(1, palette.glazeDeep);
    ctx.fillStyle = drip;
    ctx.beginPath();
    ctx.arc(tipX, tip + 2, 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawIce(ctx: CanvasRenderingContext2D, frost: Frost, base: number, palette: Palette) {
  const from = PAD + frost.from;
  const to = PAD + frost.to;
  const last = frost.crust.length - 1;
  const xAt = (i: number) => from + (i / last) * (to - from);
  const crustAt = (x: number) => frost.crust[Math.max(0, Math.min(last, Math.round(((x - from) / (to - from)) * last)))];

  for (const drop of frost.curtain) drawIcicle(ctx, { ...drop, x: PAD + drop.x }, base - 0.5, palette);

  const crust = new Path2D();
  crust.moveTo(from, base + 0.8);
  for (let i = 0; i <= last; i++) crust.lineTo(xAt(i), base - frost.crust[i]);
  crust.lineTo(to, base + 0.8);
  crust.closePath();
  const fill = ctx.createLinearGradient(0, base - 3, 0, base + 0.8);
  fill.addColorStop(0, palette.glaze);
  fill.addColorStop(1, palette.glazeDeep);
  ctx.fillStyle = fill;
  ctx.fill(crust);
  if (palette.outline !== "transparent") {
    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = 0.5;
    ctx.stroke(crust);
  }

  ctx.fillStyle = palette.rime;
  ctx.beginPath();
  for (const grain of frost.grains) {
    const x = from + grain.x;
    const y = base - crustAt(x) - grain.lift + 0.4;
    ctx.moveTo(x + grain.r, y);
    ctx.arc(x, y, grain.r, 0, Math.PI * 2);
  }
  ctx.fill();

  ctx.beginPath();
  for (const glint of frost.glints) {
    const start = Math.round(glint.at * last);
    const end = Math.min(last, start + Math.max(1, Math.round((glint.length / (to - from)) * last)));
    ctx.moveTo(xAt(start), base - frost.crust[start] + 1);
    for (let i = start + 1; i <= end; i++) ctx.lineTo(xAt(i), base - frost.crust[i] + 1);
  }
  ctx.strokeStyle = palette.highlight;
  ctx.lineWidth = 0.7;
  ctx.lineCap = "round";
  ctx.stroke();
  ctx.lineCap = "butt";
}

export function addSnow(cap: Cap, localX: number, amount: number, sigma: number = SNOW.cap.spread) {
  const center = localX / STEP;
  const reach = Math.ceil((sigma * 3) / STEP);
  const from = Math.max(0, Math.floor(center - reach));
  const to = Math.min(cap.heights.length - 1, Math.ceil(center + reach));
  let changed = 0;
  for (let i = from; i <= to; i++) {
    const d = (i - center) * STEP;
    const before = cap.heights[i];
    const next = before + amount * Math.exp(-(d * d) / (2 * sigma * sigma));
    cap.heights[i] = Math.max(0, Math.min(cap.limits[i], next));
    changed += Math.abs(cap.heights[i] - before);
  }
  if (changed > 0.01) cap.dirty = true;
  return changed;
}

const MIN_VISIBLE = 0.3;
const REGROW_BATCH = 1;

export function regrow(cap: Cap, seconds: number, level: number) {
  cap.pending += seconds;
  if (cap.pending < REGROW_BATCH) return;
  const k = 1 - Math.exp(-cap.pending / SNOW.cap.regrowSeconds);
  cap.pending = 0;
  let grown = 0;
  for (let i = 0; i < cap.heights.length; i++) {
    const target = cap.limits[i] * level;
    if (cap.heights[i] >= target) continue;
    const step = (target - cap.heights[i]) * k;
    cap.heights[i] += step;
    grown = Math.max(grown, step);
  }
  if (grown > 0.05) cap.dirty = true;
}

export function capHeightAt(cap: Cap, localX: number): number {
  const i = Math.round(localX / STEP);
  return i < 0 || i >= cap.heights.length ? 0 : cap.heights[i];
}

function render(cap: Cap, dpr: number) {
  const { heights, image } = cap;
  const palette = SNOW.tones[cap.tone];
  const w = cap.span + PAD * 2;
  const h = cap.peak + PAD + cap.hang;
  const pw = Math.ceil(w * dpr);
  const ph = Math.ceil(h * dpr);
  if (image.width !== pw || image.height !== ph) {
    image.width = pw;
    image.height = ph;
  }
  const ctx = image.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const base = cap.peak + PAD;
  const last = heights.length - 1;
  cap.dirty = false;
  let deepest = 0;
  for (let i = 0; i <= last; i++) deepest = Math.max(deepest, heights[i]);
  if (deepest < MIN_VISIBLE && !cap.frost) return;

  const shown = (i: number) => (heights[i] < MIN_VISIBLE ? 0 : heights[i]);
  const floor = base + 0.5;
  const drift = new Path2D();
  drift.moveTo(PAD, base - shown(0));
  for (let i = 1; i < last; i++) {
    const x = PAD + i * STEP;
    drift.quadraticCurveTo(x, base - shown(i), x + STEP / 2, base - (shown(i) + shown(i + 1)) / 2);
  }
  drift.lineTo(PAD + last * STEP, base - shown(last));
  for (let i = last; i >= 0; i--) drift.lineTo(PAD + i * STEP, base + Math.min(0.5, shown(i)));
  drift.closePath();

  const shade = ctx.createLinearGradient(0, PAD, 0, floor);
  shade.addColorStop(0, palette.highlight);
  shade.addColorStop(0.55, palette.body);
  shade.addColorStop(1, palette.shade);
  ctx.fillStyle = shade;
  ctx.shadowColor = palette.shadow;
  ctx.shadowBlur = 3;
  ctx.shadowOffsetY = 1;
  ctx.fill(drift);
  ctx.shadowColor = "transparent";

  if (cap.frost) drawIce(ctx, cap.frost, base, palette);

  if (palette.outline !== "transparent") {
    ctx.beginPath();
    for (let i = 0; i < last; i++) {
      if (heights[i] < MIN_VISIBLE && heights[i + 1] < MIN_VISIBLE) continue;
      ctx.moveTo(PAD + i * STEP, base - heights[i]);
      ctx.lineTo(PAD + (i + 1) * STEP, base - heights[i + 1]);
    }
    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = 0.75;
    ctx.stroke();
  }

  for (const icicle of cap.icicles) {
    const i = Math.round(icicle.x / STEP);
    const grown = Math.max(0, heights[i] / cap.limits[i] - 0.4) / 0.6;
    if (grown <= 0) continue;
    const x = PAD + icicle.x;
    const length = Math.min(HANG - 1, icicle.length * grown);
    const ice = ctx.createLinearGradient(0, base, 0, base + length);
    ice.addColorStop(0, palette.highlight);
    ice.addColorStop(1, palette.ice);
    ctx.fillStyle = ice;
    ctx.beginPath();
    ctx.moveTo(x - icicle.width, floor - 0.5);
    ctx.quadraticCurveTo(x - icicle.width * 0.3, base + length * 0.6, x, base + length);
    ctx.quadraticCurveTo(x + icicle.width * 0.3, base + length * 0.6, x + icicle.width, floor - 0.5);
    ctx.closePath();
    ctx.fill();
  }
}

export function capImage(cap: Cap, dpr: number, tone: SnowTone) {
  if (cap.tone !== tone) {
    cap.tone = tone;
    cap.dirty = true;
  }
  if (cap.dirty) render(cap, dpr);
  return cap.image;
}

export function capBox(cap: Cap) {
  return { x: -PAD, y: -cap.peak - PAD, width: cap.span + PAD * 2, height: cap.peak + PAD + cap.hang, pad: PAD };
}

export function drawCap(
  ctx: CanvasRenderingContext2D,
  cap: Cap,
  left: number,
  base: number,
  dpr: number,
  tone: SnowTone,
) {
  const image = capImage(cap, dpr, tone);
  const box = capBox(cap);
  ctx.drawImage(image, left + box.x, base + box.y, box.width, box.height);
}
