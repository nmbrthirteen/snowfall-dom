import { SNOW } from "./config";
import { backOut } from "./math";

const CFG = SNOW.laughter;

type Ha = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  tilt: number;
  wobble: number;
  text: string;
  color: string;
  age: number;
  life: number;
};

export function laughAt(elapsed: number) {
  const t = elapsed - CFG.start;
  if (t < 0) return 0;
  if (t < CFG.fit) return Math.min(1, t / 150, (CFG.fit - t) / 600);
  const beat = (t - CFG.fit) % CFG.chuckleEvery;
  return beat < CFG.chuckle ? Math.sin((Math.PI * beat) / CFG.chuckle) * 0.8 : 0;
}

export function haBeat(now: number) {
  return Math.abs(Math.sin((now / 1000) * Math.PI * CFG.rate));
}

export function createLaughter() {
  let has: Ha[] = [];
  const lastHa = new WeakMap<object, number>();
  let side = 1;
  let font = "";

  return {
    tick(face: object, x: number, y: number, r: number, laugh: number, now: number) {
      if (laugh < 0.35) return;
      const last = lastHa.get(face) ?? 0;
      if (now - last < CFG.every / laugh) return;
      lastHa.set(face, now);
      side = -side;
      has.push({
        x: x + side * r * (0.7 + Math.random() * 0.3),
        y: y - r * 0.2,
        vx: side * (30 + Math.random() * 50),
        vy: -(110 + Math.random() * 70),
        size: Math.min(CFG.maxSize, Math.max(CFG.minSize, r * 0.42)) * (0.8 + Math.random() * 0.4),
        tilt: side * (0.08 + Math.random() * 0.18),
        wobble: Math.random() * Math.PI * 2,
        text: CFG.words[Math.floor(Math.random() * CFG.words.length)],
        color: CFG.colors[Math.floor(Math.random() * CFG.colors.length)],
        age: 0,
        life: CFG.life,
      });
    },

    update(dt: number, scrollDelta: number) {
      if (has.length === 0) return;
      for (const ha of has) {
        ha.age += dt;
        ha.vx *= Math.exp(-1.5 * dt);
        ha.x += ha.vx * dt;
        ha.y += ha.vy * dt - scrollDelta;
        ha.wobble += dt * 9;
      }
      has = has.filter((ha) => ha.age < ha.life);
    },

    draw(ctx: CanvasRenderingContext2D) {
      if (has.length === 0) return;
      if (!font) {
        const family = CFG.font || getComputedStyle(document.body).getPropertyValue("--snowfall-font").trim();
        font = family || "system-ui, sans-serif";
      }
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      for (const ha of has) {
        const grow = backOut(Math.min(1, ha.age / 0.28));
        const fade = Math.min(1, (ha.life - ha.age) / (ha.life * 0.35));
        ctx.globalAlpha = fade;
        ctx.save();
        ctx.translate(ha.x, ha.y);
        ctx.rotate(ha.tilt + Math.sin(ha.wobble) * 0.12);
        ctx.scale(grow, grow);
        ctx.font = `900 ${ha.size}px ${font}`;
        ctx.lineWidth = Math.max(3, ha.size * 0.22);
        ctx.strokeStyle = CFG.outline;
        ctx.strokeText(ha.text, 0, 0);
        ctx.fillStyle = ha.color;
        ctx.fillText(ha.text, 0, 0);
        ctx.restore();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    },

    clear() {
      has = [];
      font = "";
    },
  };
}
