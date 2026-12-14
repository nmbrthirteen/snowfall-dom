export type Mode = "carried" | "free" | "rolling" | "stacked" | "parked";

export type Role = 0 | 1 | 2 | 3;

export type Look = {
  outline: Float32Array;
  patches: Array<{ a: number; d: number; s: number }>;
  sparkles: Array<{ a: number; d: number; phase: number; rate: number }>;
};

export const OUTLINE_SAMPLES = 28;

export function createLook(): Look {
  const raw = Array.from({ length: OUTLINE_SAMPLES }, () => Math.random() * 2 - 1);
  const outline = new Float32Array(OUTLINE_SAMPLES);
  for (let k = 0; k < OUTLINE_SAMPLES; k++) {
    const prev = raw[(k + OUTLINE_SAMPLES - 1) % OUTLINE_SAMPLES];
    const next = raw[(k + 1) % OUTLINE_SAMPLES];
    outline[k] = (prev + raw[k] * 2 + next) / 4;
  }
  const patches = Array.from({ length: 7 }, () => ({
    a: Math.random() * Math.PI * 2,
    d: Math.sqrt(Math.random()) * 0.7,
    s: 0.25 + Math.random() * 0.25,
  }));
  const sparkles = Array.from({ length: 6 }, () => ({
    a: Math.random() * Math.PI * 2,
    d: 0.2 + Math.random() * 0.65,
    phase: Math.random() * Math.PI * 2,
    rate: 1.5 + Math.random() * 2.5,
  }));
  return { outline, patches, sparkles };
}

export type Ball = {
  x: number;
  y: number;
  r: number;
  spin: number;
  mode: Mode;
  el: Element | null;
  along: number;
  v: number;
  vx: number;
  vy: number;
  base: Ball | null;
  role: Role;
  builtAt: number;
  flipped: boolean;
  crowned: boolean;
  look: Look;
  lift: number;
  liftV: number;
  stretch: number;
  stretchV: number;
  heading: number;
};

export type Pointer = { x: number; y: number; vx: number; vy: number; active: boolean };
export type Burst = (x: number, y: number, count: number, kick?: number, size?: number) => void;
