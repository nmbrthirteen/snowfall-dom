import type { Cap } from "./caps";
import type { SnowTone } from "./config";

export type Surface = {
  el: Element;
  cx: number;
  cy: number;
  prevCx: number;
  prevCy: number;
  halfW: number;
  halfH: number;
  scale: number;
  angle: number;
  cos: number;
  sin: number;
  inset: number;
  live: boolean;
  flat: boolean;
  tone: SnowTone;
  cap: Cap;
  alpha: number;
  leaving: boolean;
  misses: number;
  pageX: number;
  pageY: number;
  movedAt: number;
  spans: ReadonlyArray<readonly [number, number]> | null;
  pinned: boolean;
};

export function toWorld(s: Surface, lx: number, ly: number): [number, number] {
  return [s.cx + (lx * s.cos - ly * s.sin) * s.scale, s.cy + (lx * s.sin + ly * s.cos) * s.scale];
}

export function toLocal(s: Surface, x: number, y: number, cx = s.cx, cy = s.cy): [number, number] {
  const dx = x - cx;
  const dy = y - cy;
  return [(dx * s.cos + dy * s.sin) / s.scale, (-dx * s.sin + dy * s.cos) / s.scale];
}

export const capX = (s: Surface, lx: number) => lx + s.halfW - s.inset;
export const localX = (s: Surface, along: number) => along - (s.halfW - s.inset);

export const isAlongShown = (s: Surface, along: number) =>
  !s.spans || s.spans.some(([from, to]) => along >= from && along <= to);

export const holdsSnow = (s: Surface) => !s.leaving && s.flat && s.alpha > 0.5;
