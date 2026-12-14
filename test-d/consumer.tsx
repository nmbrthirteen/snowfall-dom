import { createSnowfall, DEFAULT_SEASON, type SnowfallOptions, type SnowSeason } from "snowfall-dom";
import { Snowfall } from "snowfall-dom/react";
import "snowfall-dom/global";

const season: SnowSeason = DEFAULT_SEASON;

const options: SnowfallOptions = {
  color: "white",
  flakes: { desktop: 150, mobile: 75 },
  season,
  config: { color: "#ffffff" },
  toggle: false,
  respectReducedMotion: true,
};

const snow = createSnowfall(options);
snow.running satisfies boolean;
snow.pause();
snow.resume();
snow.reset();
snow.refresh();
snow.destroy();

export const App = () => (
  <Snowfall {...options} flakes={100} paused={false} onReady={(instance) => instance.running satisfies boolean} />
);

window.SnowfallDOM?.instance?.pause();
window.SnowfallDOM?.instance?.resume();
