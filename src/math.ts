export type Range = readonly [number, number];

export const between = ([min, max]: Range) => min + Math.random() * (max - min);

export const lerp = ([min, max]: Range, t: number) => min + (max - min) * t;

export const jitter = (value: number, amount: number) => value * (1 - amount + Math.random() * amount * 2);

export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export function backOut(t: number) {
  const c = 1.7;
  const u = t - 1;
  return 1 + (c + 1) * u * u * u + c * u * u;
}
