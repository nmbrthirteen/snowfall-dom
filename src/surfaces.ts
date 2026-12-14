import { SNOW_FROZEN_ATTRIBUTE, SNOW_IGNORE_SELECTOR, type SnowTone } from "./config";

type EdgeKind = "media" | "fill" | "border";

export type SurfaceInfo = {
  radius: number;
  kind: EdgeKind;
  frozen: boolean;
  pinned: boolean;
};

export type Placement = {
  angle: number;
  scale: number;
  flat: boolean;
};

const MEDIA = new Set(["IMG", "VIDEO"]);

function alphaOf(color: string): number {
  if (!color || color === "transparent") return 0;
  const slash = color.match(/\/\s*([\d.]+)(%?)\s*\)$/);
  if (slash) return Number(slash[1]) / (slash[2] ? 100 : 1);
  const rgba = color.match(/^rgba\((?:[^,]+,){3}\s*([\d.]+)\)$/);
  if (rgba) return Number(rgba[1]);
  return 1;
}

const rgbCache = new Map<string, readonly [number, number, number]>();
let probe: CanvasRenderingContext2D | null = null;

function toRgb(color: string): readonly [number, number, number] {
  const cached = rgbCache.get(color);
  if (cached) return cached;
  probe ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  let rgb: readonly [number, number, number] = [0, 0, 0];
  if (probe) {
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = color;
    probe.fillRect(0, 0, 1, 1);
    const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
    rgb = [r, g, b];
  }
  rgbCache.set(color, rgb);
  return rgb;
}

function contrast(a: string, b: string): number {
  const [r1, g1, b1] = toRgb(a);
  const [r2, g2, b2] = toRgb(b);
  return Math.abs(r1 - r2) + Math.abs(g1 - g2) + Math.abs(b1 - b2);
}

function isLight(color: string): boolean {
  const [r, g, b] = toRgb(color);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b >= 128;
}

const resolved = new Map<Element, string>();

export function beginPass() {
  resolved.clear();
}

function backgroundBehind(node: Element | null): string {
  if (!node) return "rgb(0, 0, 0)";
  const known = resolved.get(node);
  if (known) return known;
  const own = getComputedStyle(node).backgroundColor;
  const color = alphaOf(own) >= 0.5 ? own : backgroundBehind(node.parentElement);
  resolved.set(node, color);
  return color;
}

function isEffectLayer(el: Element): boolean {
  for (let node: Element | null = el; node && node !== document.body; node = node.parentElement) {
    const filter = getComputedStyle(node).filter;
    if (filter !== "none" && filter !== "blur(0px)") return true;
    const loops = node
      .getAnimations()
      .some((a) => a.playState === "running" && a.effect?.getComputedTiming().iterations === Infinity);
    if (loops) return true;
  }
  return false;
}

function isPinned(el: Element): boolean {
  for (let node: Element | null = el; node && node !== document.body; node = node.parentElement) {
    const position = getComputedStyle(node).position;
    if (position === "fixed" || position === "sticky") return true;
  }
  return false;
}

function edgeKind(el: Element, style: CSSStyleDeclaration): EdgeKind | null {
  if (MEDIA.has(el.tagName) || el.hasAttribute("data-snow-catch")) return "media";
  if (style.backgroundImage.includes("url(")) return "media";
  if (alphaOf(style.backgroundColor) >= 0.5) return "fill";
  if (parseFloat(style.borderTopWidth) >= 1 && alphaOf(style.borderTopColor) >= 0.15) return "border";
  return null;
}

let cache = new WeakMap<Element, SurfaceInfo | null>();

export function forgetSurfaces() {
  cache = new WeakMap();
  resolved.clear();
}

export function surfaceInfo(el: Element): SurfaceInfo | null {
  const cached = cache.get(el);
  if (cached !== undefined) return cached;
  const style = getComputedStyle(el);
  if (style.visibility === "hidden" || Number(style.opacity) < 0.5) return null;
  const kind = edgeKind(el, style);
  const info =
    kind && !el.closest(SNOW_IGNORE_SELECTOR) && !isEffectLayer(el)
      ? {
          radius: parseFloat(style.borderTopLeftRadius) || 0,
          kind,
          frozen: el.hasAttribute(SNOW_FROZEN_ATTRIBUTE),
          pinned: isPinned(el),
        }
      : null;
  cache.set(el, info);
  return info;
}

export function rejectSurface(el: Element) {
  cache.set(el, null);
}

export function isRejected(el: Element): boolean {
  return cache.get(el) === null;
}

const MAX_OUTLINED_HEIGHT = 120;

function colorAbove(el: Element, rect: DOMRect): string | null {
  const y = rect.top - 2;
  if (y < 0) return null;
  const hit = document.elementFromPoint(rect.left + rect.width / 2, y);
  return hit && !el.contains(hit) ? backgroundBehind(hit) : null;
}

export function edgeTone(el: Element, info: SurfaceInfo, rect: DOMRect): SnowTone | null {
  if (info.kind === "border" && rect.height > MAX_OUTLINED_HEIGHT) return null;
  const backdrop = backgroundBehind(el.parentElement);
  const tone: SnowTone = isLight(backdrop) ? "light" : "dark";
  if (info.kind === "media") return tone;
  const style = getComputedStyle(el);
  const edge = info.kind === "fill" ? style.backgroundColor : style.borderTopColor;
  if (info.kind === "fill" && alphaOf(edge) < 0.5) return null;
  const needed = info.kind === "fill" || tone === "dark" ? 40 : 120;
  if (contrast(edge, backdrop) <= needed) return null;
  const above = colorAbove(el, rect);
  return above && contrast(edge, above) <= needed ? null : tone;
}

const ANGLE_UNITS: Record<string, number> = {
  deg: Math.PI / 180,
  rad: 1,
  turn: Math.PI * 2,
  grad: Math.PI / 200,
};

function parseAngle(value: string): number {
  const match = value.match(/(-?[\d.]+)(deg|rad|turn|grad)/);
  return match ? Number(match[1]) * ANGLE_UNITS[match[2]] : 0;
}

const TILT_EPSILON = 0.01;

export function placementOf(el: Element): Placement {
  let angle = 0;
  let scale = 1;
  let flat = true;
  for (let node: Element | null = el; node && node !== document.body; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (style.transform !== "none") {
      const m = new DOMMatrixReadOnly(style.transform);
      if (
        !m.is2D &&
        (Math.abs(m.m13) > TILT_EPSILON ||
          Math.abs(m.m23) > TILT_EPSILON ||
          Math.abs(m.m31) > TILT_EPSILON ||
          Math.abs(m.m32) > TILT_EPSILON)
      ) {
        flat = false;
      }
      angle += Math.atan2(m.b, m.a);
      scale *= Math.hypot(m.a, m.b);
    }
    if (style.rotate !== "none") {
      const parts = style.rotate.trim().split(/\s+/);
      const axis = parts.slice(0, -1).join(" ");
      if (axis === "" || axis === "z" || axis === "0 0 1") angle += parseAngle(parts[parts.length - 1]);
      else flat = false;
    }
    if (style.scale !== "none") scale *= Number.parseFloat(style.scale) || 1;
  }
  return { angle, scale, flat };
}

const SPAN_STEP = 6;

const hitTestable = (el: Element) => getComputedStyle(el).pointerEvents !== "none";

export function visibleSpans(
  el: Element,
  span: number,
  pointAt: (along: number) => readonly [number, number],
): Array<[number, number]> {
  if (!hitTestable(el)) return [[0, span]];
  const shownAt = (along: number) => {
    const [x, y] = pointAt(along);
    const hit = document.elementFromPoint(x, y);
    return hit !== null && el.contains(hit);
  };
  const quick = [0, 0.25, 0.5, 0.75, 1].map((t) => shownAt(t * span));
  if (quick.every(Boolean)) return [[0, span]];
  if (!quick.some(Boolean)) return [];
  const spans: Array<[number, number]> = [];
  const steps = Math.max(1, Math.ceil(span / SPAN_STEP));
  let start = -1;
  let previous = 0;
  for (let i = 0; i <= steps; i++) {
    const along = (i / steps) * span;
    const shown = shownAt(along);
    const boundary = i === 0 ? 0 : (previous + along) / 2;
    if (shown && start < 0) start = boundary;
    if (!shown && start >= 0) {
      spans.push([start, boundary]);
      start = -1;
    }
    previous = along;
  }
  if (start >= 0) spans.push([start, span]);
  return spans;
}

export function isEdgeShown(el: Element, points: ReadonlyArray<readonly [number, number]>): boolean {
  if ("checkVisibility" in el && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) {
    return false;
  }
  if (!hitTestable(el)) return true;
  for (const [x, y] of points) {
    const hit = document.elementFromPoint(x, y);
    if (hit && el.contains(hit)) return true;
  }
  return false;
}
