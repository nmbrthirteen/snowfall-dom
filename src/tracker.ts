import { createCap, regrow, type Cap } from "./caps";
import { SNOW, type SnowTone } from "./config";
import { localX, toWorld, worldPoint, type Surface } from "./geometry";
import {
  beginPass,
  edgeTone,
  isRejected,
  placementOf,
  rejectSurface,
  surfaceInfo,
  visibleSpans,
} from "./surfaces";

type Found = {
  rect: DOMRect;
  radius: number;
  angle: number;
  scale: number;
  tone: SnowTone;
  frozen: boolean;
  pinned: boolean;
  live: boolean;
};

const MAX_SURFACES = 60;
const IDENTITY = { angle: 0, scale: 1, flat: true } as const;

function placementFor(el: Element, rect: DOMRect) {
  if (
    el instanceof HTMLElement &&
    Math.abs(rect.width - el.offsetWidth) < 0.5 &&
    Math.abs(rect.height - el.offsetHeight) < 0.5
  ) {
    return IDENTITY;
  }
  return placementOf(el);
}

export function refreshSpans(s: Surface) {
  const spans = visibleSpans(s.el, s.cap.span, (along) => toWorld(s, localX(s, along), -s.halfH + 2), "move");
  s.spans = spans;
  return spans?.length !== 0;
}

export function createTracker(selector: string) {
  const maxSlope = (SNOW.maxSlope * Math.PI) / 180;
  let surfaces = new Map<Element, Surface>();
  const candidates = new Set<Element>();
  const observed = new WeakSet<Element>();
  const caps = new WeakMap<Element, Cap>();
  const spin = new WeakMap<Element, { angle: number; score: number }>();
  const settled = new WeakSet<Element>();
  let steadiness = new WeakMap<Element, { w: number; h: number; count: number }>();
  let domChanged = true;

  const visibility = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) candidates.add(entry.target);
        else candidates.delete(entry.target);
      }
    },
    { rootMargin: SNOW.trackMargin },
  );
  const mutations = new MutationObserver(() => {
    domChanged = true;
  });

  const rescan = () => {
    domChanged = false;
    for (const el of document.querySelectorAll(selector)) {
      if (observed.has(el)) continue;
      observed.add(el);
      visibility.observe(el);
    }
  };

  const capFor = (el: Element, span: number, frozenFace: number) => {
    const existing = caps.get(el);
    if (existing && Math.abs(existing.span - span) < 4 && (existing.frost !== null) === frozenFace > 0) return existing;
    const cap = createCap(span, frozenFace);
    caps.set(el, cap);
    return cap;
  };

  const isSteady = (el: Element, rect: DOMRect) => {
    const last = steadiness.get(el);
    const same = last && Math.abs(last.w - rect.width) < 1 && Math.abs(last.h - rect.height) < 1;
    const count = same ? last.count + 1 : 0;
    steadiness.set(el, { w: rect.width, h: rect.height, count });
    return count >= SNOW.settleChecks;
  };

  const find = (height: number, next: Map<Element, Surface>) => {
    const found = new Map<Element, Found>();
    for (const el of candidates) {
      if (!el.isConnected) {
        candidates.delete(el);
        continue;
      }
      const info = surfaceInfo(el);
      if (!info) {
        if (isRejected(el)) {
          visibility.unobserve(el);
          candidates.delete(el);
        }
        continue;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width < SNOW.minSurfaceWidth || rect.height < SNOW.minSurfaceHeight) continue;
      if (rect.bottom < 0 || rect.top > height || rect.top < 4) continue;

      const { angle, scale, flat } = placementFor(el, rect);
      const last = spin.get(el);
      const turned = flat && last ? Math.abs(last.angle - angle) > 0.02 : false;
      const score = (last?.score ?? 0) * 0.8 + (turned ? 1 : 0);
      spin.set(el, { angle, score });
      if (score > 3) {
        rejectSurface(el);
        caps.delete(el);
        continue;
      }
      const shownBefore = surfaces.get(el);
      if (!flat && shownBefore && !shownBefore.leaving) {
        next.set(el, { ...shownBefore, flat: false, misses: 0 });
        continue;
      }
      if (!flat || Math.abs(angle) > maxSlope) continue;
      const tone = edgeTone(el, info, rect);
      if (!tone) continue;
      found.set(el, {
        rect,
        radius: info.radius,
        angle,
        scale,
        tone,
        frozen: info.frozen,
        pinned: info.pinned,
        live: angle !== 0 || scale !== 1 || score > 0.1,
      });
    }
    return found;
  };

  const isCovered = (el: Element, f: Found, found: Map<Element, Found>) => {
    for (let p = el.parentElement, depth = 0; p && depth < 8; p = p.parentElement, depth++) {
      const parent = found.get(p);
      const gap = parent ? f.rect.top - parent.rect.top : Infinity;
      if (gap > -3 && gap < SNOW.nestedGap) return true;
    }
    return false;
  };

  const surfaceFor = (el: Element, f: Found): Surface | null => {
    const scale = f.scale || 1;
    const halfW = (el instanceof HTMLElement ? el.offsetWidth : f.rect.width / scale) / 2;
    const halfH = (el instanceof HTMLElement ? el.offsetHeight : f.rect.height / scale) / 2;
    const inset = Math.max(6, Math.min(f.radius, halfH, halfW) * 0.8);
    const previous = surfaces.get(el);
    const shown = previous && !previous.leaving;
    if (!shown && !settled.has(el) && !isSteady(el, f.rect)) return null;
    if ("checkVisibility" in el && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) {
      return null;
    }
    const cx = f.rect.left + f.rect.width / 2;
    const cy = f.rect.top + f.rect.height / 2;
    const span = halfW * 2 - inset * 2;
    const cos = Math.cos(f.angle);
    const sin = Math.sin(f.angle);
    const spans = visibleSpans(
      el,
      span,
      (along) => worldPoint(cx, cy, cos, sin, scale, along - (halfW - inset), -halfH + 2),
      "measure",
    );
    if (spans?.length === 0) return null;
    return {
      el,
      cx,
      cy,
      prevCx: previous?.cx ?? cx,
      prevCy: previous?.cy ?? cy,
      halfW,
      halfH,
      scale,
      angle: f.angle,
      cos,
      sin,
      inset,
      live: f.live,
      flat: true,
      tone: f.tone,
      cap: capFor(el, span, f.frozen ? halfH * 2 : 0),
      alpha: previous?.alpha ?? 0,
      leaving: false,
      misses: 0,
      pageX: cx + window.scrollX,
      pageY: cy + window.scrollY,
      movedAt: previous?.movedAt ?? 0,
      spans,
      pinned: f.pinned,
    };
  };

  return {
    surfaces: () => surfaces,
    settled,

    start() {
      rescan();
      mutations.observe(document.body, { childList: true, subtree: true });
    },

    markChanged() {
      domChanged = true;
    },

    measure(elapsed: number, level: number, height: number) {
      if (domChanged) rescan();
      beginPass();
      const next = new Map<Element, Surface>();
      const found = find(height, next);
      for (const [el, f] of found) {
        if (isCovered(el, f, found)) continue;
        const surface = surfaceFor(el, f);
        if (!surface) continue;
        regrow(surface.cap, elapsed, level);
        next.set(el, surface);
        if (next.size >= MAX_SURFACES) break;
      }
      for (const [el, s] of surfaces) {
        if (next.has(el)) continue;
        if (!s.leaving && el.isConnected && s.misses < 1) next.set(el, { ...s, misses: s.misses + 1 });
        else if (s.alpha > 0) next.set(el, { ...s, leaving: true });
      }
      surfaces = next;
    },

    place(s: Surface, now: number) {
      const rect = s.el.getBoundingClientRect();
      s.prevCx = s.cx;
      s.prevCy = s.cy;
      s.cx = rect.left + rect.width / 2;
      s.cy = rect.top + rect.height / 2;
      const pageX = s.cx + window.scrollX;
      const pageY = s.cy + window.scrollY;
      if (Math.abs(pageX - s.pageX) > 0.5 || Math.abs(pageY - s.pageY) > 0.5) s.movedAt = now;
      s.pageX = pageX;
      s.pageY = pageY;
      if (!s.live) {
        const w = s.halfW * 2 * s.scale;
        const h = s.halfH * 2 * s.scale;
        if (Math.abs(rect.width - w) < 0.5 && Math.abs(rect.height - h) < 0.5) return;
        s.live = true;
        s.movedAt = now;
      }
      if (s.el instanceof HTMLElement) {
        s.halfW = s.el.offsetWidth / 2;
        s.halfH = s.el.offsetHeight / 2;
      }
      const { angle, scale, flat } = placementFor(s.el, rect);
      if (Math.abs(angle - s.angle) > 0.003 || Math.abs((scale || 1) - s.scale) > 0.003) s.movedAt = now;
      s.flat = flat && Math.abs(angle) <= maxSlope;
      s.scale = scale || 1;
      s.angle = angle;
      s.cos = Math.cos(angle);
      s.sin = Math.sin(angle);
    },

    reset() {
      steadiness = new WeakMap();
      for (const [el, s] of surfaces) {
        if (!el.isConnected) surfaces.delete(el);
        else s.leaving = true;
      }
    },

    dispose() {
      visibility.disconnect();
      mutations.disconnect();
    },
  };
}

export type Tracker = ReturnType<typeof createTracker>;
