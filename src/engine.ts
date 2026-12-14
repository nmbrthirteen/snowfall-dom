import { addSnow, capHeightAt, drawCap } from "./caps";
import { SNOW } from "./config";
import { createDot, createFlakes } from "./flakes";
import { capX, holdsSnow, isAlongShown, localX, toLocal, toWorld, type Surface } from "./geometry";
import { lerp } from "./math";
import { createPointer, type PointerState } from "./pointer";
import { createPuffs, type Puffs } from "./puffs";
import { createSnowballLoader } from "./snowball-loader";
import { createCapSprites } from "./sprites";
import { readItem, writeItem } from "./storage";
import { createTracker, refreshSpans } from "./tracker";

export type Ticker = {
  add(callback: () => void): void;
  remove(callback: () => void): void;
};

export type ScrollAdapter = {
  get(): number;
  by(delta: number): void;
};

export type EngineOptions = {
  ticker: Ticker;
  scroll: ScrollAdapter;
  interactive: boolean;
  accumulate: boolean;
  selector: string;
  zIndex: number;
  quietMs: number;
  persistKey: string | null;
};

export type Engine = {
  pause(): void;
  resume(): void;
  reset(): void;
  refresh(): void;
  stop(): void;
};

type Landing = { target: Float32Array; t: number };

const CLIP_REACH = 64;
const LAND_SECONDS = 0.5;

function visitStart(key: string | null): number {
  const now = Date.now();
  if (!key) return now;
  const stored = Number(readItem("sessionStorage", key));
  if (stored > 0 && stored <= now) return stored;
  writeItem("sessionStorage", key, String(now));
  return now;
}

function crumble(s: Surface, puffs: Puffs) {
  const kick = Math.sin(s.angle) * 80;
  for (let along = 0; along <= s.cap.span; along += 8) {
    const h = capHeightAt(s.cap, along);
    if (h < 0.5 || !isAlongShown(s, along)) continue;
    const [x, y] = toWorld(s, localX(s, along), -s.halfH - h / 2);
    puffs.burst(x, y, Math.min(4, Math.round(h * 0.7)), kick);
  }
  s.cap.heights.fill(0);
  s.cap.dirty = true;
}

function sprinkleOnto(s: Surface, puffs: Puffs) {
  const limit = Math.min(puffs.room(), 24);
  let sprinkled = 0;
  for (let along = 6; along < s.cap.span && sprinkled < limit; along += 18) {
    if (!isAlongShown(s, along)) continue;
    const [x, y] = toWorld(s, localX(s, along), -s.halfH - 14 - Math.random() * 18);
    puffs.sprinkle(x, y);
    sprinkled++;
  }
}

function brush(pointer: PointerState, surfaces: Map<Element, Surface>, puffs: Puffs) {
  const { radius, strength, minSpeed } = SNOW.brush;
  const speed = Math.hypot(pointer.vx, pointer.vy);
  const travel = pointer.travel;
  pointer.travel = 0;
  if (speed < minSpeed) return;
  const amount = Math.min(6, travel * strength * Math.min(1, (speed - minSpeed) / minSpeed));
  for (const s of surfaces.values()) {
    if (!holdsSnow(s)) continue;
    const [lx, ly] = toLocal(s, pointer.x, pointer.y);
    const along = capX(s, lx);
    if (along < -radius || along > s.cap.span + radius) continue;
    const top = -s.halfH - capHeightAt(s.cap, along);
    if (ly < top - radius || ly > -s.halfH + radius * 0.5) continue;
    const removed = addSnow(s.cap, along, -amount, radius * 0.7);
    const [x, y] = toWorld(s, lx, top);
    puffs.burst(x, y, Math.round(removed), pointer.vx * 0.25);
  }
}

function settleOn(surfaces: Map<Element, Surface>, x: number, prevY: number, y: number, amount: number) {
  for (const s of surfaces.values()) {
    if (!holdsSnow(s)) continue;
    const reach = (s.halfW + s.halfH + SNOW.cap.maxHeight) * s.scale;
    if (x < s.cx - reach || x > s.cx + reach || y < s.cy - reach || y > s.cy + reach) continue;
    const [lx, ly] = toLocal(s, x, y);
    const along = capX(s, lx);
    if (along <= 0 || along >= s.cap.span || !isAlongShown(s, along)) continue;
    const edge = -s.halfH - capHeightAt(s.cap, along);
    const [, prevLy] = toLocal(s, x, prevY, s.prevCx, s.prevCy);
    if (prevLy < edge && ly >= edge) {
      addSnow(s.cap, along, amount);
      return true;
    }
  }
  return false;
}

function drawCaps(ctx: CanvasRenderingContext2D, s: Surface, dpr: number) {
  ctx.globalAlpha = s.alpha;
  ctx.save();
  ctx.translate(s.cx, s.cy);
  ctx.rotate(s.angle);
  ctx.scale(s.scale, s.scale);
  if (s.spans) {
    ctx.beginPath();
    for (const [from, to] of s.spans) {
      ctx.rect(-s.halfW + s.inset + from, -s.halfH - CLIP_REACH, to - from, CLIP_REACH * 2);
    }
    ctx.clip();
  }
  drawCap(ctx, s.cap, -s.halfW + s.inset, -s.halfH, dpr, s.tone);
  ctx.restore();
}

export function startSnowfall(canvas: HTMLCanvasElement, options: EngineOptions): Engine | null {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const { ticker, scroll: pageScroll, interactive, accumulate } = options;
  const startedAt = visitStart(options.persistKey);
  const coarsePointer = window.matchMedia("(pointer: coarse)");
  const sprites = accumulate && coarsePointer.matches ? createCapSprites(options.zIndex) : null;
  const dot = createDot(ctx, SNOW.color);
  const flakes = createFlakes(dot);
  const puffs = createPuffs(dot);
  const tracker = createTracker(options.selector);
  const snowballs = createSnowballLoader(interactive);
  const pointer = createPointer({
    snowballs: snowballs.get,
    surfaces: tracker.surfaces,
    onMove: snowballs.load,
  });
  const crumbled = new WeakSet<Element>();
  const landing = new Map<Element, Landing>();

  let width = 0;
  let height = 0;
  let dpr = 1;
  let wasScrolling = false;
  let lastScroll = pageScroll.get();
  let scrollVelocity = 0;
  let lastMeasure = 0;
  let lastFrame = performance.now();
  let lastActivity = 0;
  let path = location.pathname;
  let quietUntil = options.quietMs > 0 ? performance.now() + options.quietMs : 0;
  let running = false;

  const intensity = () => {
    const { from, seconds } = SNOW.buildUp;
    const elapsed = (Date.now() - startedAt) / 1000;
    return from + (1 - from) * Math.min(1, elapsed / seconds);
  };

  const settle = (x: number, prevY: number, y: number, amount: number) =>
    accumulate && settleOn(tracker.surfaces(), x, prevY, y, amount);

  const land = (x: number, prevY: number, y: number, r: number) =>
    snowballs.get().absorb(x, y, r) || (y > prevY && settle(x, prevY, y, r * SNOW.cap.growth));

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = document.documentElement.clientWidth;
    height = document.documentElement.clientHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const s of tracker.surfaces().values()) s.cap.dirty = true;
    lastMeasure = 0;
    flakes.resize(width, height, intensity());
  };

  const reset = (now: number) => {
    quietUntil = Math.max(quietUntil, now + SNOW.routeQuietMs);
    tracker.reset();
    snowballs.get().clear();
    pointer.setCursor("");
  };

  const buildUp = (el: Element, s: Surface, dt: number) => {
    const build = landing.get(el);
    if (!build) return;
    build.t = Math.min(1, build.t + dt / LAND_SECONDS);
    const k = 1 - (1 - build.t) ** 3;
    for (let i = 0; i < build.target.length; i++) s.cap.heights[i] = build.target[i] * k;
    s.cap.dirty = true;
    if (build.t === 1) landing.delete(el);
  };

  const updateCaps = (now: number, dt: number) => {
    const surfaces = tracker.surfaces();
    const touch = coarsePointer.matches;
    for (const [el, s] of surfaces) {
      const movedBefore = s.movedAt;
      if (s.el.isConnected) tracker.place(s, now);
      if (!touch && s.movedAt !== movedBefore && !s.leaving) refreshSpans(s);
      const moving = touch && now - s.movedAt < SNOW.cap.stillMs;
      const hide = s.leaving || !s.flat || moving;

      const lost = (s.leaving && s.el.isConnected) || !s.flat;
      if (lost && s.alpha > 0.3 && !crumbled.has(el)) {
        crumbled.add(el);
        crumble(s, puffs);
        if (s.leaving) s.alpha = 0;
      } else if (!lost) crumbled.delete(el);

      if (!hide && !touch && s.alpha === 0 && s.cap.heights.some((h) => h > 0.5)) {
        landing.set(el, { target: s.cap.heights.slice(), t: 0 });
        s.cap.heights.fill(0);
        s.cap.dirty = true;
        sprinkleOnto(s, puffs);
        s.alpha = 1;
      }
      if (hide) landing.delete(el);
      else buildUp(el, s, dt);
      const fadeIn = tracker.settled.has(el) ? SNOW.cap.fadeBack : SNOW.cap.fadeIn;
      const rate = dt / (hide ? SNOW.cap.fadeOut : fadeIn);
      s.alpha = hide ? Math.max(0, s.alpha - rate) : Math.min(1, s.alpha + rate);
      if (s.alpha === 1) tracker.settled.add(el);
      if (s.leaving && s.alpha === 0) {
        surfaces.delete(el);
        s.cap.image.width = 0;
        s.cap.dirty = true;
      }
    }
  };

  const edgeScroll = (dt: number) => {
    const { y, active } = pointer.state;
    if (!snowballs.get().holding() || !active) return;
    const { zone, speed } = SNOW.snowball.edgeScroll;
    const reach = y < zone ? y - zone : y > height - zone ? y - (height - zone) : 0;
    if (reach !== 0) pageScroll.by(Math.max(-1, Math.min(1, reach / zone)) * speed * dt);
  };

  const tick = () => {
    const now = performance.now();
    const dt = Math.min((now - lastFrame) / 1000, 0.05);
    lastFrame = now;
    if (dt <= 0) return;

    const scroll = pageScroll.get();
    const scrollDelta = scroll - lastScroll;
    lastScroll = scroll;
    if (Math.abs(scrollDelta) > height) scrollVelocity = 0;
    else scrollVelocity += (scrollDelta / dt - scrollVelocity) * (1 - Math.exp(-SNOW.scrollEase * dt));
    pointer.decay(dt, now);

    if (location.pathname !== path) {
      path = location.pathname;
      reset(now);
    }
    if (scrollDelta !== 0 || pointer.state.travel > 0) lastActivity = now;
    if (wasScrolling && scrollDelta === 0) lastMeasure = 0;
    wasScrolling = scrollDelta !== 0;
    const interval = now - lastActivity < 1000 ? SNOW.remeasureMs : SNOW.remeasureMs * 3;
    if (accumulate && now > quietUntil && now - lastMeasure > interval) {
      const elapsed = lastMeasure ? (now - lastMeasure) / 1000 : 0;
      lastMeasure = now;
      const { from } = SNOW.buildUp;
      tracker.measure(elapsed, lerp(SNOW.cap.regrowLevel, (intensity() - from) / (1 - from)), height);
    }

    updateCaps(now, dt);
    const surfaces = tracker.surfaces();
    if (pointer.state.active && pointer.state.travel >= 1 && !snowballs.get().holding()) {
      brush(pointer.state, surfaces, puffs);
    }
    snowballs.get().update(dt, surfaces, pointer.state, scrollDelta, { width, height }, puffs.burst);
    edgeScroll(dt);
    pointer.refreshCursor();

    ctx.clearRect(0, 0, width, height);
    sprites?.begin();
    for (const s of surfaces.values()) {
      if (sprites && !s.pinned) sprites.sync(s, dpr);
      else if (s.alpha > 0) drawCaps(ctx, s, dpr);
    }
    sprites?.prune(surfaces);
    snowballs.get().draw(ctx, now);
    flakes.update({ dt, seconds: now / 1000, height, scrollVelocity, intensity: intensity(), pointer: pointer.state, land });
    puffs.update(dt, scrollDelta, settle);
    ctx.globalAlpha = 1;
  };

  const pause = () => {
    if (!running) return;
    running = false;
    pointer.release();
    ticker.remove(tick);
    ctx.clearRect(0, 0, width, height);
    sprites?.setHidden(true);
  };

  const resume = () => {
    if (running) return;
    running = true;
    lastFrame = performance.now();
    lastScroll = pageScroll.get();
    lastMeasure = 0;
    sprites?.setHidden(false);
    ticker.add(tick);
  };

  resize();
  if (accumulate) tracker.start();
  window.addEventListener("resize", resize);
  if (interactive) pointer.listen(true);
  resume();

  return {
    pause,
    resume,
    reset: () => reset(performance.now()),
    refresh: () => {
      quietUntil = Math.min(quietUntil, performance.now() + SNOW.remeasureMs);
      tracker.markChanged();
      lastMeasure = 0;
    },
    stop: () => {
      snowballs.dispose();
      pause();
      sprites?.dispose();
      tracker.dispose();
      pointer.setCursor("");
      window.removeEventListener("resize", resize);
      if (interactive) pointer.listen(false);
    },
  };
}
