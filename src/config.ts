export const SNOW_CANDIDATE_SELECTOR = [
  "[data-snow-catch]",
  "[data-snow-frozen]",
  "section",
  "article",
  "aside",
  "footer",
  "div",
  "a",
  "button",
  "img",
  "video",
  "li",
].join(",");

export const SNOW_IGNORE_SELECTOR = "[data-snow-ignore]";

export const SNOW_FROZEN_ATTRIBUTE = "data-snow-frozen";

export const CAP_STEP = 2;

type Range = [number, number];

function defaults() {
  return {
    snowman: true,
    flakesDesktop: 60,
    flakesMobile: 30,
    radius: [0.8, 2.8] as Range,
    bokeh: { depth: 0.9, scale: 1.7, alpha: 0.55 },
    fallSpeed: [12, 36] as Range,
    swayAmplitude: [5, 18] as Range,
    opacity: [0.25, 0.8] as Range,
    wind: { base: 4, gust: 10, period: 23 },
    color: "#fffbf8",
    tones: {
      dark: {
        highlight: "#ffffff",
        body: "#fffbf8",
        shade: "#d5dee8",
        shadow: "rgba(0, 0, 0, 0.3)",
        outline: "transparent",
        ice: "rgba(214, 232, 255, 0.35)",
        glaze: "rgba(240, 249, 255, 0.92)",
        glazeDeep: "rgba(150, 200, 240, 0.8)",
        rime: "rgba(255, 255, 255, 0.95)",
      },
      light: {
        highlight: "#ffffff",
        body: "#f3f6fa",
        shade: "#b4c4d6",
        shadow: "rgba(30, 45, 70, 0.35)",
        outline: "rgba(105, 128, 158, 0.55)",
        ice: "rgba(150, 182, 220, 0.6)",
        glaze: "rgba(236, 245, 255, 0.95)",
        glazeDeep: "rgba(105, 155, 215, 0.9)",
        rime: "rgba(150, 185, 225, 0.9)",
      },
    },
    buildUp: { from: 0.35, seconds: 150 },
    minSurfaceWidth: 64,
    minSurfaceHeight: 24,
    scrollParallax: [0.12, 0.45] as Range,
    scrollEase: 6,
    remeasureMs: 300,
    settleChecks: 2,
    routeQuietMs: 1400,
    nestedGap: 32,
    trackMargin: "150px 0px",
    cap: {
      minHeight: 4,
      maxHeight: 22,
      initialFill: [0.3, 0.55] as Range,
      regrowLevel: [0.5, 0.85] as Range,
      regrowSeconds: 15,
      spread: 5,
      growth: 0.6,
      icicleMinSpan: 140,
      fadeIn: 0.5,
      fadeBack: 0.12,
      fadeOut: 0.35,
      stillMs: 200,
    },
    swirl: { radius: 90, push: 4, decay: 1.6 },
    maxSlope: 35,
    brush: {
      radius: 14,
      minSpeed: 1400,
      strength: 0.35,
      maxPuffs: 160,
      gravity: 320,
      redeposit: 0.5,
    },
    snowball: {
      max: 8,
      startRadius: 4,
      maxRadius: 140,
      screenShare: 0.22,
      gather: 1,
      grabReach: 12,
      dragToGrab: 6,
      throwSpeed: 600,
      gravity: 900,
      friction: 1.3,
      restitution: 0.3,
      grip: 0.25,
      landSpeed: 260,
      shoveSpeed: 220,
      maxShove: 10,
      splatSpeed: 900,
      sturdyRadius: 16,
      shatter: 1.5,
      splatPuffs: 90,
      lift: { scale: 0.08, stiffness: 320, damping: 20, shadow: "rgba(0, 0, 0, 0.35)" },
      edgeScroll: { zone: 80, speed: 1200 },
      carry: { stiffness: 650, damping: 50, pressThrough: 120, climb: 0.6 },
      squash: { land: 0.18, stiffness: 420, damping: 13 },
      iceGrip: 0.06,
      iceTilt: 0.35,
      highlight: "#ffffff",
      body: "#f8fbfd",
      shade: "#e1e9f3",
      deepShade: "#b4c5da",
      mottle: "rgba(150, 170, 195, 0.1)",
      bounce: "rgba(235, 243, 252, 0.55)",
      sheen: "rgba(255, 255, 255, 0.9)",
      contactShadow: "rgba(30, 45, 70, 0.28)",
      outline: "rgba(105, 128, 158, 0.3)",
      snowman: {
        coal: "#1f1f24",
        wood: "#6b4a2b",
        carrot: "#f28c28",
        carrotShade: "#c9661a",
        hat: "#1f1f24",
        hatBand: "#b8322e",
        hatShine: "rgba(255, 255, 255, 0.12)",
        scarf: "#c8423b",
        scarfShade: "#9e2f2a",
        tongue: "#e0566b",
        tear: "#7cc4f2",
      },
    },
    confetti: {
      enabled: true,
      count: 70,
      colors: ["#e63946", "#f4a261", "#2a9d8f", "#457b9d", "#fffbf8", "#f2c94c"],
      speed: [260, 560] as Range,
      size: [5, 9] as Range,
      gravity: 520,
      drag: 1.8,
      life: [1.8, 3] as Range,
    },
    laughter: {
      enabled: true,
      start: 1100,
      fit: 4200,
      chuckle: 1800,
      chuckleEvery: 7000,
      rate: 5,
      every: 260,
      life: 1.6,
      minSize: 14,
      maxSize: 34,
      words: ["HA", "HA!", "HAHA", "HAHAHA", "HA HA", "LOL", "HEHE", "BWAHAHA"],
      colors: ["#e63946", "#2a9d8f", "#457b9d", "#fffbf8"],
      outline: "#070707",
      font: "",
    },
  };
}

export type SnowConfig = ReturnType<typeof defaults>;

export type SnowTone = keyof SnowConfig["tones"];

export type DeepPartial<T> = T extends readonly unknown[]
  ? T
  : T extends object
    ? { [K in keyof T]?: DeepPartial<T[K]> }
    : T;

export const SNOW: SnowConfig = defaults();

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function assignDeep(target: Record<string, unknown>, source: Record<string, unknown>) {
  for (const [key, value] of Object.entries(source)) {
    if (value === undefined || !(key in target)) continue;
    const current = target[key];
    if (isRecord(current)) {
      if (isRecord(value)) assignDeep(current, value);
      continue;
    }
    if (Array.isArray(current)) {
      if (Array.isArray(value) && value.length > 0) target[key] = [...value];
      continue;
    }
    if (typeof value === typeof current) target[key] = value;
  }
}

export function configure(...overrides: Array<Record<string, unknown>>) {
  assignDeep(SNOW, defaults());
  for (const layer of overrides) assignDeep(SNOW, layer);
}
