import { SNOW } from "./config";
import { between } from "./math";

type Piece = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  angle: number;
  spin: number;
  flip: number;
  flipRate: number;
  color: string;
  age: number;
  life: number;
};

const CFG = SNOW.confetti;

export function createConfetti() {
  let pieces: Piece[] = [];

  return {
    pop(x: number, y: number) {
      for (let i = 0; i < CFG.count; i++) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 0.9;
        const speed = between(CFG.speed);
        pieces.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          w: between(CFG.size),
          h: between(CFG.size) * 0.5,
          angle: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 12,
          flip: Math.random() * Math.PI * 2,
          flipRate: 6 + Math.random() * 8,
          color: CFG.colors[i % CFG.colors.length],
          age: 0,
          life: between(CFG.life),
        });
      }
    },

    update(dt: number, scrollDelta: number) {
      if (pieces.length === 0) return;
      const drag = Math.exp(-CFG.drag * dt);
      for (const p of pieces) {
        p.age += dt;
        p.vx *= drag;
        p.vy = p.vy * drag + CFG.gravity * dt;
        p.x += p.vx * dt + Math.sin(p.flip) * 20 * dt;
        p.y += p.vy * dt - scrollDelta;
        p.angle += p.spin * dt;
        p.flip += p.flipRate * dt;
      }
      pieces = pieces.filter((p) => p.age < p.life);
    },

    draw(ctx: CanvasRenderingContext2D) {
      for (const p of pieces) {
        const fade = Math.min(1, (p.life - p.age) / (p.life * 0.3));
        ctx.globalAlpha = fade;
        ctx.fillStyle = p.color;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.scale(1, Math.cos(p.flip));
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    },

    clear() {
      pieces = [];
    },
  };
}
