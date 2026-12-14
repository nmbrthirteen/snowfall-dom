import type { SnowfallOptions, SnowmanOptions } from "./index";
import { DEFAULT_SEASON, parseSeason } from "./season";
import type { TogglePosition } from "./toggle";

const POSITIONS: ReadonlyArray<TogglePosition> = ["bottom-left", "bottom-right", "top-left", "top-right"];
const NUMBERS = [
  ["flakes", "flakes"],
  ["speed", "speed"],
  ["zIndex", "z-index"],
  ["startDelay", "start-delay"],
] as const;
const BOOLEANS = [
  ["interactive", "interactive"],
  ["accumulate", "accumulate"],
  ["snowman", "snowman"],
  ["respectReducedMotion", "respect-reduced-motion"],
] as const;

function warn(attribute: string, value: string, expected: string) {
  console.warn(`snowfall-dom: ignored data-${attribute}="${value}", expected ${expected}`);
}

function toNumber(raw: string, attribute: string): number | undefined {
  const value = Number(raw);
  if (raw.trim() !== "" && Number.isFinite(value) && value >= 0) return value;
  warn(attribute, raw, "a non-negative number");
}

function toBoolean(raw: string, attribute: string): boolean | undefined {
  if (raw === "" || raw === "true") return true;
  if (raw === "false") return false;
  warn(attribute, raw, '"true" or "false"');
}

function toList(raw: string | undefined) {
  const items = raw?.split(",").map((item) => item.trim()).filter(Boolean);
  return items?.length ? items : undefined;
}

function toSnowman(data: DOMStringMap): SnowmanOptions | null {
  const laugh = data.laugh === undefined ? undefined : toBoolean(data.laugh, "laugh");
  const confetti = data.confetti === undefined ? undefined : toBoolean(data.confetti, "confetti");
  const words = toList(data.laughWords);
  const laughColors = toList(data.laughColors);
  const confettiColors = toList(data.confettiColors);
  if (laugh === undefined && confetti === undefined && !words && !laughColors && !confettiColors) return null;
  const figure: SnowmanOptions = {};
  if (laugh === false) figure.laugh = false;
  else if (words || laughColors) figure.laugh = { words, colors: laughColors };
  if (confetti === false) figure.confetti = false;
  else if (confettiColors) figure.confetti = { colors: confettiColors };
  return figure;
}

function toSeason(raw: string) {
  if (raw === "default") return DEFAULT_SEASON;
  try {
    return parseSeason(raw);
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    warn("season", raw, '"default" or "MM-DD..MM-DD"');
  }
}

function readKeys<K extends keyof SnowfallOptions>(
  data: DOMStringMap,
  entries: ReadonlyArray<readonly [K, string]>,
  parse: (raw: string, attribute: string) => SnowfallOptions[K] | undefined,
  options: SnowfallOptions,
) {
  for (const [key, attribute] of entries) {
    const raw = data[key];
    if (raw === undefined) continue;
    const value = parse(raw, attribute);
    if (value !== undefined) options[key] = value;
  }
}

export function optionsFromDataset(data: DOMStringMap): SnowfallOptions {
  const options: SnowfallOptions = {};
  readKeys(data, NUMBERS, toNumber, options);
  readKeys(data, BOOLEANS, toBoolean, options);
  const figure = options.snowman === false ? null : toSnowman(data);
  if (figure) options.snowman = figure;
  if (data.color) options.color = data.color;
  if (data.selector) options.selector = data.selector;
  const season = data.season === undefined ? undefined : toSeason(data.season);
  if (season) options.season = season;

  const position = data.togglePosition;
  const place = POSITIONS.find((p) => p === position);
  if (position !== undefined && !place) warn("toggle-position", position, POSITIONS.join(", "));
  if (data.toggle !== undefined && toBoolean(data.toggle, "toggle") === false) options.toggle = false;
  else if (place || data.stopLabel || data.startLabel) {
    options.toggle = { position: place, labels: { stop: data.stopLabel, start: data.startLabel } };
  }
  return options;
}
