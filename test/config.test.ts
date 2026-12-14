import { afterEach, describe, expect, test } from "bun:test";
import { configure, SNOW } from "../src/config";

afterEach(() => configure());

describe("configure", () => {
  test("merges nested overrides and keeps the rest", () => {
    configure({ flakesDesktop: 90, snowball: { snowman: { carrot: "#ff0000" } } });
    expect(SNOW.flakesDesktop).toBe(90);
    expect(SNOW.snowball.snowman.carrot).toBe("#ff0000");
    expect(SNOW.snowball.snowman.coal).toBe("#1f1f24");
    expect(SNOW.flakesMobile).toBe(30);
  });

  test("keeps nested objects in place so module references stay live", () => {
    const confetti = SNOW.confetti;
    configure({ confetti: { count: 5 } });
    expect(SNOW.confetti).toBe(confetti);
    expect(confetti.count).toBe(5);
  });

  test("replaces arrays and copies them", () => {
    const colors = ["#111111", "#222222"];
    configure({ confetti: { colors } });
    expect(SNOW.confetti.colors).toEqual(colors);
    expect(SNOW.confetti.colors).not.toBe(colors);
  });

  test("ignores empty arrays, wrong types and unknown keys", () => {
    const before = [...SNOW.laughter.words];
    configure({ laughter: { words: [] }, flakesDesktop: "many", nope: 1, cap: "flat" });
    expect(SNOW.laughter.words).toEqual(before);
    expect(SNOW.flakesDesktop).toBe(60);
    expect("nope" in SNOW).toBe(false);
    expect(typeof SNOW.cap).toBe("object");
  });

  test("turns the snowman off and back on", () => {
    configure({ snowman: false });
    expect(SNOW.snowman).toBe(false);
    configure();
    expect(SNOW.snowman).toBe(true);
  });

  test("resets to defaults between runs", () => {
    configure({ color: "#000000", wind: { base: 40 } });
    configure();
    expect(SNOW.color).toBe("#fffbf8");
    expect(SNOW.wind.base).toBe(4);
  });
});
