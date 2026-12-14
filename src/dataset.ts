import type { SnowfallOptions } from "./index";
import { DEFAULT_SEASON, parseSeason } from "./season";
import type { TogglePosition } from "./toggle";

const POSITIONS: ReadonlyArray<TogglePosition> = ["bottom-left", "bottom-right", "top-left", "top-right"];
const NUMBERS = [
  ["flakes", "flakes"],
  ["zIndex", "z-index"],
  ["startDelay", "start-delay"],
] as const;
const BOOLEANS = [
  ["interactive", "interactive"],
  ["accumulate", "accumulate"],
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

function toSeason(raw: string) {
  if (raw === "default") return DEFAULT_SEASON;
  try {
    return parseSeason(raw);
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    warn("season", raw, '"default" or "MM-DD..MM-DD"');
  }
}

export function optionsFromDataset(data: DOMStringMap): SnowfallOptions {
  const options: SnowfallOptions = {};
  for (const [key, attribute] of NUMBERS) {
    const value = data[key] === undefined ? undefined : toNumber(data[key], attribute);
    if (value !== undefined) options[key] = value;
  }
  for (const [key, attribute] of BOOLEANS) {
    const value = data[key] === undefined ? undefined : toBoolean(data[key], attribute);
    if (value !== undefined) options[key] = value;
  }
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
  }  return options;
}
