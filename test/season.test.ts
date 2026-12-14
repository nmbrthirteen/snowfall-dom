import { describe, expect, test } from "bun:test";
import { isSnowSeason, parseSeason, type SnowSeason } from "../src/season";

const on = (month: number, day: number) => new Date(2026, month - 1, day);

describe("isSnowSeason", () => {
  const winter: SnowSeason = { start: [11, 25], end: [1, 10] };

  test("wraps the new year and includes both ends", () => {
    expect(isSnowSeason(on(11, 24), winter)).toBe(false);
    expect(isSnowSeason(on(11, 25), winter)).toBe(true);
    expect(isSnowSeason(on(12, 31), winter)).toBe(true);
    expect(isSnowSeason(on(1, 1), winter)).toBe(true);
    expect(isSnowSeason(on(1, 10), winter)).toBe(true);
    expect(isSnowSeason(on(1, 11), winter)).toBe(false);
    expect(isSnowSeason(on(7, 1), winter)).toBe(false);
  });

  test("handles a season inside one year", () => {
    const march: SnowSeason = { start: [3, 1], end: [3, 31] };
    expect(isSnowSeason(on(2, 28), march)).toBe(false);
    expect(isSnowSeason(on(3, 15), march)).toBe(true);
    expect(isSnowSeason(on(4, 1), march)).toBe(false);
  });

  test("defaults to Dec 1 to Jan 6", () => {
    expect(isSnowSeason(on(11, 30))).toBe(false);
    expect(isSnowSeason(on(12, 1))).toBe(true);
    expect(isSnowSeason(on(1, 6))).toBe(true);
    expect(isSnowSeason(on(1, 7))).toBe(false);
  });

  test("rejects impossible dates", () => {
    expect(() => isSnowSeason(on(1, 1), { start: [13, 1], end: [1, 1] })).toThrow(RangeError);
    expect(() => isSnowSeason(on(1, 1), { start: [12, 0], end: [1, 1] })).toThrow(RangeError);
  });
});

describe("parseSeason", () => {
  test("reads MM-DD..MM-DD and its separators", () => {
    expect(parseSeason("12-01..01-06")).toEqual({ start: [12, 1], end: [1, 6] });
    expect(parseSeason("11-25 to 1-10")).toEqual({ start: [11, 25], end: [1, 10] });
    expect(parseSeason(" 3-1,3-31 ")).toEqual({ start: [3, 1], end: [3, 31] });
  });

  test("throws on bad input", () => {
    expect(() => parseSeason("winter")).toThrow(SyntaxError);
    expect(() => parseSeason("13-01..01-06")).toThrow(RangeError);
  });
});
