import { optionsFromDataset } from "./dataset.js";
import { createSnowfall, isSnowSeason, type Snowfall } from "./index.js";

type GlobalApi = {
  createSnowfall: typeof createSnowfall;
  isSnowSeason: typeof isSnowSeason;
  instance: Snowfall | null;
};

declare global {
  interface Window {
    SnowfallDOM?: GlobalApi;
  }
}

const script = Array.from(document.scripts).find((element) => element.src === import.meta.url);

const api: GlobalApi = { createSnowfall, isSnowSeason, instance: null };

window.SnowfallDOM = api;

if (script && !script.hasAttribute("data-manual")) {
  api.instance = createSnowfall(optionsFromDataset(script.dataset));
}
