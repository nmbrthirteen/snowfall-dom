import { SNOW } from "./config";
import { between, jitter, lerp } from "./math";
import type { PointerState } from "./pointer";

type Flake = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  depth: number;
  r: number;
  alpha: number;
  speed: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
};

export type Dot = (x: number, y: number, r: number, alpha: number) => void;

export type FlakeFrame = {
  dt: number;
  seconds: number;
  height: number;
  scrollVelocity: number;
  intensity: number;
  pointer: PointerState;
  land: (x: number, prevY: number, y: number, r: number) => boolean;
};

const SPRITE_SIZE = 32;
const SPRITE_SCALE = 3;

function createSprite(color: string): HTMLCanvasElement {
  const sprite = document.createElement("canvas");
  sprite.width = sprite.height = SPRITE_SIZE;
  const c = sprite.getContext("2d");
  if (!c) return sprite;
  const half = SPRITE_SIZE / 2;
  const gradient = c.createRadialGradient(half, half, 0, half, half, half);
  gradient.addColorStop(0, color);
  gradient.addColorStop(0.3, color);
  gradient.addColorStop(0.55, "rgba(255, 251, 248, 0.35)");
  gradient.addColorStop(0.75, "rgba(0, 0, 0, 0.08)");
  gradient.addColorStop(1, "transparent");
  c.fillStyle = gradient;
  c.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
  return sprite;
}

export function createDot(ctx: CanvasRenderingContext2D, color: string): Dot {
  const sprite = createSprite(color);
  return (x, y, r, alpha) => {
    const size = r * SPRITE_SCALE;
    ctx.globalAlpha = alpha;
    ctx.drawImage(sprite, x - size / 2, y - size / 2, size, size);
  };
}

function windAt(seconds: number) {
  const { base, gust, period } = SNOW.wind;
  return (
    base +
    gust * Math.sin((seconds / period) * Math.PI * 2) * (0.6 + 0.4 * Math.sin((seconds / (period * 0.37)) * Math.PI * 2))
  );
}

function swirl(f: Flake, x: number, pointer: PointerState, dt: number) {
  if (!pointer.active) return;
  const { radius, push } = SNOW.swirl;
  const dx = x - pointer.x;
  const dy = f.y - pointer.y;
  const d = Math.hypot(dx, dy);
  if (d >= radius || d < 0.5) return;
  const speed = Math.hypot(pointer.vx, pointer.vy);
  if (speed < 20) return;
  const k = (1 - d / radius) ** 2 * (0.3 + 0.7 * f.depth);
  const outward = Math.min(speed, 600) * 0.25;
  f.vx += (pointer.vx * 0.5 + (dx / d) * outward) * k * push * dt;
  f.vy += (pointer.vy * 0.5 + (dy / d) * outward) * k * push * dt;
}

export function createFlakes(dot: Dot) {
  let flakes: Flake[] = [];
  let active = 0;
  let width = 0;

  const spawn = (y: number): Flake => {
    const depth = Math.random() ** 1.6;
    const bokeh = depth > SNOW.bokeh.depth;
    return {
      x: Math.random() * width,
      y,
      vx: 0,
      vy: 0,
      depth,
      r: jitter(lerp(SNOW.radius, depth), 0.15) * (bokeh ? SNOW.bokeh.scale : 1),
      alpha: jitter(lerp(SNOW.opacity, depth), 0.15) * (bokeh ? SNOW.bokeh.alpha : 1),
      speed: jitter(lerp(SNOW.fallSpeed, depth), 0.2),
      swayAmp: between(SNOW.swayAmplitude),
      swayFreq: 0.2 + Math.random() * 0.3,
      phase: Math.random() * Math.PI * 2,
    };
  };

  return {
    resize(nextWidth: number, height: number, intensity: number) {
      const widthChanged = nextWidth !== width;
      width = nextWidth;
      if (!widthChanged) return;
      const count = width < 768 ? SNOW.flakesMobile : SNOW.flakesDesktop;
      flakes = Array.from({ length: count }, () => spawn(Math.random() * height));
      active = Math.round(count * intensity);
    },

    update({ dt, seconds, height, scrollVelocity, intensity, pointer, land }: FlakeFrame) {
      const wind = windAt(seconds);
      const target = Math.round(flakes.length * intensity);
      for (; active < target; active++) flakes[active] = spawn(-10);

      const drag = Math.exp(-SNOW.swirl.decay * dt);
      for (let i = 0; i < active; i++) {
        const f = flakes[i];
        const prevY = f.y;
        f.vx *= drag;
        f.vy *= drag;
        f.y += (f.speed + f.vy - scrollVelocity * lerp(SNOW.scrollParallax, f.depth)) * dt;
        f.x += (wind * (0.4 + 0.6 * f.depth) + f.vx) * dt;
        if (f.x > width + 20) f.x -= width + 40;
        else if (f.x < -20) f.x += width + 40;
        const x = f.x + Math.sin(seconds * f.swayFreq + f.phase) * f.swayAmp;
        swirl(f, x, pointer, dt);

        if (land(x, prevY, f.y, f.r) || f.y > height + 10) {
          flakes[i] = spawn(-10);
          continue;
        }
        if (f.y < -10) {
          flakes[i] = spawn(height + 10);
          continue;
        }
        dot(x, f.y, f.r, f.alpha);
      }
    },
  };
}
