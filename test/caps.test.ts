import { beforeAll, describe, expect, test } from "bun:test";
import { addSnow, capHeightAt, createCap, regrow } from "../src/caps";

beforeAll(() => {
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { createElement: () => ({ width: 0, height: 0 }) },
  });
});

const total = (heights: Float32Array) => heights.reduce((sum, h) => sum + h, 0);

describe("snow caps", () => {
  test("start partly filled and never above their limits", () => {
    const cap = createCap(300);
    expect(cap.heights.length).toBe(151);
    for (let i = 0; i < cap.heights.length; i++) {
      expect(cap.heights[i]).toBeGreaterThanOrEqual(0);
      expect(cap.heights[i]).toBeLessThanOrEqual(cap.limits[i]);
    }
    expect(cap.peak).toBe(18);
  });

  test("taper to nothing at both ends", () => {
    const cap = createCap(300);
    expect(cap.limits[0]).toBeLessThan(0.01);
    expect(cap.limits[cap.limits.length - 1]).toBeLessThan(0.01);
    expect(cap.limits[75]).toBeGreaterThan(10);
  });

  test("addSnow piles up locally and clamps to the limit", () => {
    const cap = createCap(300);
    cap.heights.fill(0);
    cap.dirty = false;
    addSnow(cap, 150, 1000);
    expect(capHeightAt(cap, 150)).toBeCloseTo(cap.limits[75], 5);
    expect(capHeightAt(cap, 10)).toBe(0);
    expect(cap.dirty).toBe(true);
  });

  test("negative snow brushes it off without going below zero", () => {
    const cap = createCap(300);
    const removed = addSnow(cap, 150, -1000);
    expect(removed).toBeGreaterThan(0);
    expect(capHeightAt(cap, 150)).toBe(0);
  });

  test("regrow fills toward the target level in one-second batches", () => {
    const cap = createCap(300);
    cap.heights.fill(0);
    regrow(cap, 0.5, 0.8);
    expect(total(cap.heights)).toBe(0);
    regrow(cap, 60, 0.8);
    const target = total(cap.limits) * 0.8;
    expect(total(cap.heights)).toBeGreaterThan(target * 0.95);
    expect(total(cap.heights)).toBeLessThanOrEqual(target + 0.001);
  });

  test("frozen caps hold no snow", () => {
    const cap = createCap(200, 120);
    expect(cap.frost).not.toBeNull();
    expect(total(cap.limits)).toBe(0);
    addSnow(cap, 100, 50);
    expect(total(cap.heights)).toBe(0);
  });

  test("reads zero outside the cap", () => {
    const cap = createCap(100);
    expect(capHeightAt(cap, -20)).toBe(0);
    expect(capHeightAt(cap, 500)).toBe(0);
  });
});
