import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { optionsFromDataset } from "../src/dataset";

const warn = spyOn(console, "warn").mockImplementation(() => undefined);

afterEach(() => warn.mockClear());

describe("optionsFromDataset", () => {
  test("reads every supported attribute", () => {
    const options = optionsFromDataset({
      flakes: "80",
      speed: "1.5",
      zIndex: "500",
      startDelay: "1200",
      interactive: "false",
      accumulate: "",
      respectReducedMotion: "true",
      color: "#ffffff",
      selector: ".card",
      season: "12-01..01-06",
      togglePosition: "top-right",
      stopLabel: "Stop",
      startLabel: "Start",
    });
    expect(options).toEqual({
      flakes: 80,
      speed: 1.5,
      zIndex: 500,
      startDelay: 1200,
      interactive: false,
      accumulate: true,
      respectReducedMotion: true,
      color: "#ffffff",
      selector: ".card",
      season: { start: [12, 1], end: [1, 6] },
      toggle: { position: "top-right", labels: { stop: "Stop", start: "Start" } },
    });
    expect(warn).not.toHaveBeenCalled();
  });

  test("uses the default season keyword", () => {
    expect(optionsFromDataset({ season: "default" }).season).toEqual({ start: [12, 1], end: [1, 6] });
  });

  test("turns the snowman off", () => {
    expect(optionsFromDataset({ snowman: "false" })).toEqual({ snowman: false });
  });

  test("turns the toggle off", () => {
    expect(optionsFromDataset({ toggle: "false" }).toggle).toBe(false);
  });

  test("leaves options empty when no attributes are set", () => {
    expect(optionsFromDataset({})).toEqual({});
  });

  test("warns and skips bad values", () => {
    const options = optionsFromDataset({
      flakes: "-3",
      zIndex: "high",
      interactive: "nope",
      season: "winter",
      togglePosition: "middle",
    });
    expect(options.flakes).toBeUndefined();
    expect(options.zIndex).toBeUndefined();
    expect(options.interactive).toBeUndefined();
    expect(options.season).toBeUndefined();
    expect(options.toggle).toBeUndefined();
    expect(Object.keys(options)).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(5);
  });
});

describe("snowman attributes", () => {
  test("customizes the laugh and confetti", () => {
    expect(
      optionsFromDataset({ laughWords: "HO, HO HO,", laughColors: "#ff0000,#00ff00", confettiColors: "#ffffff" }).snowman,
    ).toEqual({
      laugh: { words: ["HO", "HO HO"], colors: ["#ff0000", "#00ff00"] },
      confetti: { colors: ["#ffffff"] },
    });
  });

  test("turns the laugh and confetti off on their own", () => {
    expect(optionsFromDataset({ laugh: "false", confetti: "false" }).snowman).toEqual({ laugh: false, confetti: false });
  });

  test("ignores customizations when the snowman is off", () => {
    expect(optionsFromDataset({ snowman: "false", laughWords: "HO" }).snowman).toBe(false);
  });
});
