import { createSnowfall, type Snowfall, type SnowfallOptions, type TogglePosition } from "../src/index";

const CDN = "https://cdn.jsdelivr.net/npm/snowfall-dom/dist/cdn/snowfall.js";
const POSITIONS: ReadonlyArray<TogglePosition> = ["bottom-left", "bottom-right", "top-left", "top-right"];

function field<T extends HTMLElement>(id: string, type: new () => T): T {
  const element = document.getElementById(id);
  if (!(element instanceof type)) throw new Error(`demo: missing #${id}`);
  return element;
}

const flakes = field("flakes", HTMLInputElement);
const flakesValue = field("flakes-value", HTMLOutputElement);
const color = field("color", HTMLInputElement);
const position = field("position", HTMLSelectElement);
const accumulate = field("accumulate", HTMLInputElement);
const interactive = field("interactive", HTMLInputElement);
const snippet = field("snippet", HTMLPreElement);
const copy = field("copy", HTMLButtonElement);

let snowfall: Snowfall | null = null;

function readOptions(): SnowfallOptions {
  const place = POSITIONS.find((p) => p === position.value);
  return {
    flakes: Number(flakes.value),
    color: color.value,
    accumulate: accumulate.checked,
    interactive: interactive.checked,
    toggle: place ? { position: place, remember: false } : false,
  };
}

function embedCode(options: SnowfallOptions): string {
  const attributes = [`type="module"`, `src="${CDN}"`];
  if (options.flakes !== 60) attributes.push(`data-flakes="${options.flakes}"`);
  if (options.color !== "#fffbf8") attributes.push(`data-color="${options.color}"`);
  if (!options.accumulate) attributes.push(`data-accumulate="false"`);
  if (!options.interactive) attributes.push(`data-interactive="false"`);
  if (options.toggle === false) attributes.push(`data-toggle="false"`);
  else if (options.toggle && options.toggle !== true && options.toggle.position !== "bottom-left") {
    attributes.push(`data-toggle-position="${options.toggle.position}"`);
  }
  return `<script\n  ${attributes.join("\n  ")}\n></script>`;
}

function apply() {
  const options = readOptions();
  flakesValue.value = flakes.value;
  snippet.textContent = embedCode(options);
  snowfall?.destroy();
  snowfall = createSnowfall({ ...options, persist: false });
}

field("controls", HTMLFormElement).addEventListener("change", apply);
flakes.addEventListener("input", () => {
  flakesValue.value = flakes.value;
});
copy.addEventListener("click", async () => {
  await navigator.clipboard.writeText(snippet.textContent ?? "");
  copy.textContent = "Copied";
  setTimeout(() => {
    copy.textContent = "Copy embed code";
  }, 1500);
});

apply();
