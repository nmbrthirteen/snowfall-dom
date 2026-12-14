import { SNOW } from "./config";
import type { Dot } from "./flakes";

type Puff = { x: number; y: number; vx: number; vy: number; r: number; age: number; life: number };

export type Settle = (x: number, prevY: number, y: number, amount: number) => boolean;

export function createPuffs(dot: Dot) {
  const puffs: Puff[] = [];

  return {
    burst(x: number, y: number, count: number, kick = 0, size = 1) {
      const room = Math.min(count, SNOW.brush.maxPuffs - puffs.length);
      for (let i = 0; i < room; i++) {
        puffs.push({
          x: x + (Math.random() - 0.5) * 6 * size,
          y: y + (Math.random() - 0.5) * 4 * size,
          vx: kick + (Math.random() - 0.5) * 90 * size,
          vy: -40 - Math.random() * 90 * size,
          r: (0.8 + Math.random() * 1.4) * size,
          age: 0,
          life: 0.6 + Math.random() * 0.6,
        });
      }
    },

    sprinkle(x: number, y: number) {
      if (puffs.length >= SNOW.brush.maxPuffs) return false;
      puffs.push({
        x: x + (Math.random() - 0.5) * 8,
        y,
        vx: (Math.random() - 0.5) * 20,
        vy: 30 + Math.random() * 40,
        r: 0.8 + Math.random() * 1.2,
        age: 0,
        life: 0.5 + Math.random() * 0.3,
      });
      return true;
    },

    update(dt: number, scrollDelta: number, settle: Settle) {
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i];
        p.age += dt;
        if (p.age > p.life) {
          puffs.splice(i, 1);
          continue;
        }
        const prevY = p.y;
        p.vy += SNOW.brush.gravity * dt;
        p.vx *= 1 - 2 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt - scrollDelta;
        if (p.vy > 0 && settle(p.x, prevY, p.y, p.r * SNOW.brush.redeposit)) {
          puffs.splice(i, 1);
          continue;
        }
        dot(p.x, p.y, p.r, 0.9 * (1 - p.age / p.life));
      }
    },
  };
}

export type Puffs = ReturnType<typeof createPuffs>;
