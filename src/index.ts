import { configure, SNOW_CANDIDATE_SELECTOR, type DeepPartial, type SnowConfig } from "./config";
import { startSnowfall, type Engine, type ScrollAdapter, type Ticker } from "./engine";
import { assertSeason, isSnowSeason, type SnowSeason } from "./season";
import { forgetSurfaces } from "./surfaces";
import { createToggle, readStopped, type ToggleOptions } from "./toggle";

export { DEFAULT_SEASON, isSnowSeason, parseSeason, type MonthDay, type SnowSeason } from "./season";
export { SNOW_CANDIDATE_SELECTOR as DEFAULT_SELECTOR } from "./config";
export type { DeepPartial, SnowConfig } from "./config";
export type { ScrollAdapter, Ticker } from "./engine";
export type { ToggleOptions, TogglePosition } from "./toggle";

export type SnowfallOptions = {
  zIndex?: number;
  flakes?: number | { desktop: number; mobile: number };
  color?: string;
  interactive?: boolean;
  accumulate?: boolean;
  selector?: string;
  season?: SnowSeason | false;
  respectReducedMotion?: boolean;
  startDelay?: number;
  persist?: boolean;
  ticker?: Ticker;
  scroll?: ScrollAdapter;
  config?: DeepPartial<SnowConfig>;
  toggle?: boolean | ToggleOptions;
};

export type Snowfall = {
  readonly running: boolean;
  pause(): void;
  resume(): void;
  reset(): void;
  refresh(): void;
  destroy(): void;
};

const PERSIST_KEY = "snowfall-dom:started-at";

let current: Snowfall | null = null;

function frameTicker(): Ticker {
  let frame = 0;
  let callback: (() => void) | null = null;
  const loop = () => {
    if (!callback) return;
    frame = requestAnimationFrame(loop);
    callback();
  };
  return {
    add(next) {
      callback = next;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(loop);
    },
    remove() {
      callback = null;
      cancelAnimationFrame(frame);
    },
  };
}

const windowScroll: ScrollAdapter = {
  get: () => window.scrollY,
  by: (delta) => window.scrollBy(0, delta),
};

function assertCount(label: string, value: number) {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`snowfall-dom: ${label} must be a non-negative number, got ${value}`);
  }
}

function overlayCanvas(zIndex: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.setAttribute("data-snow-ignore", "");
  Object.assign(canvas.style, {
    position: "fixed",
    inset: "0",
    width: "100%",
    height: "100%",
    pointerEvents: "none",
    zIndex: String(zIndex),
  });
  document.body.appendChild(canvas);
  return canvas;
}

function resolveConfig(options: SnowfallOptions): DeepPartial<SnowConfig> {
  const { flakes, color } = options;
  const counts =
    flakes === undefined
      ? {}
      : typeof flakes === "number"
        ? { flakesDesktop: flakes, flakesMobile: Math.round(flakes / 2) }
        : { flakesDesktop: flakes.desktop, flakesMobile: flakes.mobile };
  return { ...options.config, ...counts, ...(color ? { color } : {}) };
}

const inert: Snowfall = {
  running: false,
  pause() {},
  resume() {},
  reset() {},
  refresh() {},
  destroy() {},
};

export function createSnowfall(options: SnowfallOptions = {}): Snowfall {
  if (typeof window === "undefined" || typeof document === "undefined") return inert;

  const zIndex = options.zIndex ?? 1000;
  assertCount("zIndex", zIndex);
  if (typeof options.flakes === "number") assertCount("flakes", options.flakes);
  else if (options.flakes) {
    assertCount("flakes.desktop", options.flakes.desktop);
    assertCount("flakes.mobile", options.flakes.mobile);
  }
  if (options.startDelay !== undefined) assertCount("startDelay", options.startDelay);
  if (options.season) assertSeason(options.season);

  current?.destroy();

  const persistKey = options.persist === false ? null : PERSIST_KEY;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const respectMotion = options.respectReducedMotion !== false;
  let canvas: HTMLCanvasElement | null = null;
  let engine: Engine | null = null;
  let paused = false;
  let destroyed = false;
  let firstStart = true;
  const toggleOptions: ToggleOptions | null =
    options.toggle === false ? null : typeof options.toggle === "object" ? options.toggle : {};
  let stoppedByVisitor = toggleOptions ? readStopped(toggleOptions.remember !== false) : false;
  let toggle: ReturnType<typeof createToggle> | null = null;

  const eligible = () =>
    !destroyed &&
    (!respectMotion || !reducedMotion.matches) &&
    (!options.season || isSnowSeason(new Date(), options.season));

  const allowed = () => eligible() && !stoppedByVisitor;

  const start = () => {
    canvas ??= overlayCanvas(zIndex);
    configure(resolveConfig(options));
    engine = startSnowfall(canvas, {
      ticker: options.ticker ?? frameTicker(),
      scroll: options.scroll ?? windowScroll,
      interactive: options.interactive !== false,
      accumulate: options.accumulate !== false,
      selector: options.selector ?? SNOW_CANDIDATE_SELECTOR,
      zIndex,
      quietMs: firstStart ? (options.startDelay ?? 0) : 0,
      persistKey,
    });
    firstStart = false;
    if (engine && paused) engine.pause();
  };

  const stop = () => {
    engine?.stop();
    engine = null;
    forgetSurfaces();
    configure();
  };

  const sync = () => {
    if (allowed() && !engine && document.body) start();
    else if (!allowed() && engine) stop();
    if (toggleOptions && eligible() && !toggle && document.body) {
      toggle = createToggle(toggleOptions, zIndex, stoppedByVisitor, (stopped) => {
        stoppedByVisitor = stopped;
        sync();
      });
    } else if (toggle && !eligible()) {
      toggle.dispose();
      toggle = null;
    }
  };

  const instance: Snowfall = {
    get running() {
      return engine !== null && !paused;
    },
    pause() {
      paused = true;
      engine?.pause();
    },
    resume() {
      paused = false;
      engine?.resume();
    },
    reset() {
      engine?.reset();
    },
    refresh() {
      engine?.refresh();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      stop();
      toggle?.dispose();
      toggle = null;
      reducedMotion.removeEventListener("change", sync);
      document.removeEventListener("DOMContentLoaded", sync);
      canvas?.remove();
      canvas = null;
      if (current === instance) current = null;
    },
  };

  current = instance;
  reducedMotion.addEventListener("change", sync);
  if (document.body) sync();
  else document.addEventListener("DOMContentLoaded", sync, { once: true });
  return instance;
}
