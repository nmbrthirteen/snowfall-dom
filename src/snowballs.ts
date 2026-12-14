import { addSnow, capHeightAt, isIce } from "./caps";
import { CAP_STEP, SNOW } from "./config";
import { createConfetti } from "./confetti";
import { capX, holdsSnow, localX, toLocal, toWorld, type Surface } from "./geometry";
import { createLaughter, laughAt } from "./laughter";
import { clamp } from "./math";
import { drawBall } from "./snowball-paint";
import { createLook, type Ball, type Burst, type Pointer } from "./snowball-model";

type Bounds = { width: number; height: number };

const CFG = SNOW.snowball;
const STEP = CAP_STEP;
const MAX_THROW = 2200;
const LEDGE_SLOP = 4;

const isShown = (el: Element) => !("checkVisibility" in el) || el.checkVisibility();

let radiusLimit: number = CFG.maxRadius;

function grow(ball: Ball, area: number) {
  ball.r = Math.min(radiusLimit, Math.sqrt(ball.r * ball.r + Math.max(0, area) / Math.PI));
}

function keepInside(ball: Ball, { width, height }: Bounds, vertical: boolean) {
  ball.x = ball.r * 2 > width ? width / 2 : clamp(ball.x, ball.r, width - ball.r);
  if (vertical) ball.y = ball.r * 2 > height ? height / 2 : clamp(ball.y, ball.r, height - ball.r);
}

function scoop(ball: Ball, s: Surface, along: number, depth: number, sigma: number) {
  if (depth <= 0) return;
  const removed = addSnow(s.cap, along, -depth, sigma);
  grow(ball, removed * STEP * s.scale * s.scale * CFG.gather);
}

function snowAt(x: number, y: number, surfaces: Map<Element, Surface>) {
  for (const s of surfaces.values()) {
    if (!holdsSnow(s)) continue;
    const [lx, ly] = toLocal(s, x, y);
    const along = capX(s, lx);
    if (along < 0 || along > s.cap.span) continue;
    const depth = capHeightAt(s.cap, along);
    if (depth < 1) continue;
    const top = -s.halfH - depth;
    if (ly >= top - CFG.grabReach / s.scale && ly <= -s.halfH + 1) return { s, along };
  }
  return null;
}

type Contact = { nx: number; ny: number; depth: number; onTop: boolean; along: number };

function contact(ball: Ball, s: Surface): Contact | null {
  const rl = ball.r / s.scale;
  const [lx, ly] = toLocal(s, ball.x, ball.y);
  if (Math.abs(lx) > s.halfW + rl || Math.abs(ly) > s.halfH + rl + SNOW.cap.maxHeight) return null;
  const along = capX(s, lx);
  const snow = along >= 0 && along <= s.cap.span ? capHeightAt(s.cap, along) : 0;
  const top = -s.halfH - snow;
  const px = clamp(lx, -s.halfW, s.halfW);
  const py = clamp(ly, top, s.halfH);
  let nx = lx - px;
  let ny = ly - py;
  const d = Math.hypot(nx, ny);
  let depth: number;
  if (d > 1e-3) {
    if (d >= rl) return null;
    nx /= d;
    ny /= d;
    depth = rl - d;
  } else {
    const faces = [lx + s.halfW, s.halfW - lx, ly - top, s.halfH - ly];
    const nearest = faces.indexOf(Math.min(...faces));
    [nx, ny] = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ][nearest];
    depth = faces[nearest] + rl;
  }
  return {
    nx: nx * s.cos - ny * s.sin,
    ny: nx * s.sin + ny * s.cos,
    depth: depth * s.scale,
    onTop: ny < -0.7,
    along: clamp(along, 0, s.cap.span),
  };
}

const pushedAt = new WeakMap<Element, number>();
function shove(el: Element, dx: number, dy: number) {
  const now = performance.now();
  if ((pushedAt.get(el) ?? 0) > now - 250) return;
  pushedAt.set(el, now);
  el.animate(
    [{ translate: "0px 0px" }, { translate: `${dx}px ${dy}px` }, { translate: "0px 0px" }],
    { duration: 420, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)", composite: "add" },
  );
}

export function createSnowballs() {
  let balls: Ball[] = [];
  let held: Ball | null = null;
  const confetti = createConfetti();
  const laughter = createLaughter();

  const seat = (ball: Ball, s: Surface) => {
    const ly = -s.halfH - capHeightAt(s.cap, ball.along) - ball.r / s.scale;
    [ball.x, ball.y] = toWorld(s, localX(s, ball.along), ly);
  };

  const land = (ball: Ball, impact: number, nx = 0, ny = -1) => {
    ball.heading = Math.atan2(ny, nx);
    ball.stretch = -Math.min(1, impact / (CFG.landSpeed * 2)) * CFG.squash.land;
    ball.stretchV = 0;
  };

  const free = (ball: Ball, vx: number, vy: number) => {
    ball.mode = "free";
    ball.el = null;
    ball.base = null;
    ball.vx = clamp(vx, -MAX_THROW, MAX_THROW);
    ball.vy = clamp(vy, -MAX_THROW, MAX_THROW);
  };

  const ballAt = (x: number, y: number) => {
    for (let i = balls.length - 1; i >= 0; i--) {
      const b = balls[i];
      if (Math.hypot(b.x - x, b.y - y) <= b.r + 6) return b;
    }
    return null;
  };

  const gatherFrom = (ball: Ball, s: Surface, along: number, moved: number) => {
    if (moved < 0.2) return;
    const depth = Math.min(capHeightAt(s.cap, along), 0.6 + moved * 0.12);
    scoop(ball, s, along, depth, Math.max(2, (ball.r * 0.6) / s.scale));
  };

  const hasRider = (ball: Ball) => balls.some((b) => b.base === ball);

  const shift = (ball: Ball, dx: number, dy: number, surfaces: Map<Element, Surface>) => {
    const s = ball.mode === "rolling" && ball.el ? surfaces.get(ball.el) : undefined;
    if (s) {
      const along = ball.along + (dx * s.cos + dy * s.sin) / s.scale;
      if (along >= 0 && along <= s.cap.span) {
        ball.along = along;
        seat(ball, s);
        return;
      }
      free(ball, 0, 0);
    }
    if (ball.mode === "parked" && dy < -0.5) free(ball, 0, 0);
    ball.x += dx;
    ball.y += dy;
  };

  const aboutToStack = (top: Ball, below: Ball, dx: number, dy: number) =>
    top.mode === "carried" && dy > 0 && Math.abs(dx) < below.r * 0.7 && isPlanted(below) && !hasRider(below);

  const separate = (surfaces: Map<Element, Surface>) => {
    const weight = (ball: Ball) => (ball.mode === "carried" || ball.mode === "stacked" ? 0 : 1 / (ball.r * ball.r));
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < balls.length; i++) {
        for (let j = i + 1; j < balls.length; j++) {
          const a = balls[i];
          const b = balls[j];
          if (a.r <= 0 || b.r <= 0 || a.base === b || b.base === a) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.hypot(dx, dy);
          const overlap = a.r + b.r - d;
          if (overlap <= 0.1) continue;
          if (aboutToStack(a, b, dx, dy) || aboutToStack(b, a, -dx, -dy)) continue;
          let wa = weight(a);
          let wb = weight(b);
          if (wa + wb === 0) {
            if (a.mode === "carried") wa = 1;
            else if (b.mode === "carried") wb = 1;
            else continue;
          }
          const nx = d > 1e-3 ? dx / d : 1;
          const ny = d > 1e-3 ? dy / d : 0;
          shift(a, -nx * overlap * (wa / (wa + wb)), -ny * overlap * (wa / (wa + wb)), surfaces);
          shift(b, nx * overlap * (wb / (wa + wb)), ny * overlap * (wb / (wa + wb)), surfaces);
        }
      }
    }
  };

  const isPlanted = (ball: Ball) =>
    ball.mode === "stacked" ||
    ball.mode === "parked" ||
    (ball.mode === "rolling" && Math.abs(ball.v) < 20) ||
    (ball.mode === "free" && Math.hypot(ball.vx, ball.vy) < 40);

  const stackOn = (ball: Ball, base: Ball) => {
    ball.mode = "stacked";
    ball.base = base;
    ball.el = null;
    ball.vx = ball.vy = 0;
  };

  const mass = (ball: Ball) => ball.r ** 3;

  const velocityOf = (ball: Ball, surfaces: Map<Element, Surface>): [number, number] => {
    if (ball.mode === "rolling") {
      const s = ball.el ? surfaces.get(ball.el) : undefined;
      return s ? [ball.v * s.scale * s.cos, ball.v * s.scale * s.sin] : [0, 0];
    }
    if (ball.mode === "stacked") return [0, 0];
    return [ball.vx, ball.vy];
  };

  const push = (ball: Ball, jx: number, jy: number, surfaces: Map<Element, Surface>) => {
    if (ball.mode === "rolling") {
      const s = ball.el ? surfaces.get(ball.el) : undefined;
      if (s) ball.v += (jx * s.cos + jy * s.sin) / s.scale;
      return;
    }
    if (ball.mode === "parked") free(ball, ball.vx, ball.vy);
    ball.vx += jx;
    ball.vy += jy;
  };

  const collide = (ball: Ball, other: Ball, surfaces: Map<Element, Surface>, burst: Burst) => {
    const dx = ball.x - other.x;
    const dy = ball.y - other.y;
    const d = Math.hypot(dx, dy);
    const reach = ball.r + other.r;
    if (d >= reach || d < 1e-3) return;
    const nx = dx / d;
    const ny = dy / d;
    const fixed = other === held || other.mode === "stacked";
    const share = fixed ? 1 : mass(other) / (mass(ball) + mass(other));
    ball.x += nx * (reach - d) * share;
    ball.y += ny * (reach - d) * share;
    if (!fixed) {
      other.x -= nx * (reach - d) * (1 - share);
      other.y -= ny * (reach - d) * (1 - share);
    }
    const [bvx, bvy] = velocityOf(ball, surfaces);
    const [ovx, ovy] = velocityOf(other, surfaces);
    const closing = -((bvx - ovx) * nx + (bvy - ovy) * ny);
    if (closing <= 0) return;
    const j = (1 + CFG.restitution) * closing;
    push(ball, j * share * nx, j * share * ny, surfaces);
    if (!fixed) push(other, -j * (1 - share) * nx, -j * (1 - share) * ny, surfaces);
    land(ball, closing * share, nx, ny);
    const cx = other.x + nx * other.r;
    const cy = other.y + ny * other.r;
    crack(ball, closing, cx, cy, 0, burst);
    if (other !== held) crack(other, closing, cx, cy, 0, burst);
  };

  const bounceOffBalls = (ball: Ball, surfaces: Map<Element, Surface>, burst: Burst) => {
    for (const other of balls) {
      if (other === ball || other.base === ball || other.r <= 0 || ball.r <= 0) continue;
      const dx = ball.x - other.x;
      const dy = ball.y - other.y;
      if (Math.hypot(dx, dy) >= ball.r + other.r) continue;
      if (other !== held && dy < 0 && Math.abs(dx) < other.r * 0.7 && isPlanted(other) && !hasRider(other)) {
        stackOn(ball, other);
        return;
      }
      collide(ball, other, surfaces, burst);
    }
  };

  const strength = (ball: Ball) => CFG.splatSpeed * clamp(Math.sqrt(CFG.sturdyRadius / Math.max(1, ball.r)), 0.6, 1.6);

  const splat = (ball: Ball, x: number, y: number, kick: number, burst: Burst) => {
    const count = Math.min(CFG.splatPuffs, Math.round(ball.r * 3));
    burst(x, y, count, kick, clamp(ball.r / 8, 1, 2.5));
    ball.r = 0;
    return "splat" as const;
  };

  const crack = (ball: Ball, impact: number, x: number, y: number, kick: number, burst: Burst) => {
    const limit = strength(ball);
    if (impact <= limit) return null;
    if (impact > limit * CFG.shatter) return splat(ball, x, y, kick, burst);
    const lost = clamp(0.15 + (0.35 * (impact - limit)) / (limit * (CFG.shatter - 1)), 0.15, 0.5);
    burst(x, y, Math.round(ball.r * 3 * lost), kick, clamp(ball.r / 10, 1, 2));
    ball.r *= Math.sqrt(1 - lost);
    return "chip" as const;
  };

  const strike = (ball: Ball, nx: number, ny: number, x: number, y: number, burst: Burst) => {
    const vn = ball.vx * nx + ball.vy * ny;
    if (vn >= 0) return null;
    const impact = -vn;
    const tx = ball.vx - vn * nx;
    const ty = ball.vy - vn * ny;
    const broken = crack(ball, impact, x, y, tx * 0.12, burst);
    if (broken === "splat") return broken;
    const e = CFG.restitution * (1 - 0.5 * Math.min(1, impact / strength(ball)));
    const slide = Math.hypot(tx, ty);
    const drag = slide > 1e-3 ? Math.max(0, 1 - (CFG.grip * (1 + e) * impact) / slide) : 0;
    ball.vx = tx * drag - e * vn * nx;
    ball.vy = ty * drag - e * vn * ny;
    land(ball, impact, nx, ny);
    return broken ?? ("bounce" as const);
  };

  const hitSurfaces = (ball: Ball, surfaces: Map<Element, Surface>, burst: Burst, prevX: number, prevY: number) => {
    for (const s of surfaces.values()) {
      if (s.leaving || !s.flat || s.alpha < 0.5) continue;
      const hit = contact(ball, s);
      if (!hit || !hit.onTop) continue;
      const centerAlong = capX(s, toLocal(s, ball.x, ball.y)[0]);
      if (centerAlong < 0 || centerAlong > s.cap.span) continue;
      const rl = ball.r / s.scale;
      const [plx, ply] = toLocal(s, prevX, prevY, s.prevCx, s.prevCy);
      const along = capX(s, plx);
      const snow = along >= 0 && along <= s.cap.span ? capHeightAt(s.cap, along) : 0;
      if (ply + rl > -s.halfH - snow + LEDGE_SLOP) continue;
      ball.x += hit.nx * hit.depth;
      ball.y += hit.ny * hit.depth;
      const vn = ball.vx * hit.nx + ball.vy * hit.ny;
      if (vn >= 0) continue;
      const impact = -vn;
      const momentum = impact * (ball.r / CFG.sturdyRadius) ** 2;
      if (momentum > CFG.shoveSpeed) {
        const kick = Math.min(CFG.maxShove, momentum / 90);
        shove(s.el, -hit.nx * kick, -hit.ny * kick);
      }
      if (impact > CFG.shoveSpeed) {
        const knocked = Math.min(capHeightAt(s.cap, hit.along), impact / 120);
        const removed = addSnow(s.cap, hit.along, -knocked, Math.max(3, ball.r / s.scale));
        burst(ball.x, ball.y + ball.r, Math.round(removed));
      }
      const before = ball.r;
      const result = strike(ball, hit.nx, hit.ny, ball.x - hit.nx * ball.r, ball.y - hit.ny * ball.r, burst);
      if (result === "splat" || result === "chip") {
        const lost = result === "splat" ? before : before - ball.r;
        addSnow(s.cap, hit.along, (lost * 0.7) / s.scale, before / s.scale);
      }
      if (result === "splat") return;
      if (impact < CFG.landSpeed) {
        ball.mode = "rolling";
        ball.el = s.el;
        ball.along = hit.along;
        ball.v = (ball.vx * s.cos + ball.vy * s.sin) / s.scale;
        seat(ball, s);
        return;
      }
    }
  };

  const hitEdges = (ball: Ball, { width, height }: Bounds, dt: number, burst: Burst) => {
    if (ball.x - ball.r < 0) {
      ball.x = Math.min(ball.r, width / 2);
      if (strike(ball, 1, 0, 0, ball.y, burst) === "splat") return "splat";
    } else if (ball.x + ball.r > width) {
      ball.x = Math.max(width - ball.r, width / 2);
      if (strike(ball, -1, 0, width, ball.y, burst) === "splat") return "splat";
    }
    if (ball.y - ball.r < 0 && ball.vy < 0) {
      ball.y = ball.r;
      if (strike(ball, 0, 1, ball.x, 0, burst) === "splat") return "splat";
    }
    if (ball.y + ball.r >= height) {
      ball.y = height - ball.r;
      if (ball.vy > 60) {
        if (strike(ball, 0, -1, ball.x, height, burst) === "splat") return "splat";
      } else {
        ball.vy = 0;
      }
      ball.vx *= Math.exp(-CFG.friction * 2 * dt);
      ball.spin += (ball.vx * dt) / ball.r;
      return "floor";
    }
    return null;
  };

  const findSnowmen = (burst: Burst) => {
    const before = new Map(balls.map((b) => [b, `${b.role}${b.flipped}`]));
    for (const b of balls) {
      b.role = 0;
      b.flipped = false;
    }
    for (const head of balls) {
      const body = head.base;
      const foot = body?.base;
      if (!body || !foot || foot.base || head.mode !== "stacked" || body.mode !== "stacked") continue;
      const flipped = head.r > foot.r;
      foot.role = flipped ? 3 : 1;
      body.role = 2;
      head.role = flipped ? 1 : 3;
      const now = performance.now();
      for (const part of [foot, body, head]) {
        part.flipped = flipped;
        if (before.get(part) !== `${part.role}${part.flipped}`) part.builtAt = now;
      }
      if (!head.crowned) {
        head.crowned = true;
        burst(head.x, head.y - head.r, 40);
        confetti.pop(head.x, head.y - head.r);
      }
    }
  };

  return {
    canGrab: (x: number, y: number, surfaces: Map<Element, Surface>) =>
      ballAt(x, y) !== null || snowAt(x, y, surfaces) !== null,

    holding: () => held !== null,

    grab(x: number, y: number, surfaces: Map<Element, Surface>) {
      const existing = ballAt(x, y);
      if (existing) {
        for (const b of balls) if (b.base === existing) free(b, 0, 0);
        if (existing.mode !== "free") existing.vx = existing.vy = 0;
        if (existing.mode !== "rolling") existing.el = null;
        existing.mode = "carried";
        existing.base = null;
        held = existing;
        return true;
      }
      const spot = snowAt(x, y, surfaces);
      if (!spot) return false;
      if (balls.length >= CFG.max) {
        const spare = balls.findIndex((b) => b.role === 0);
        balls.splice(spare === -1 ? 0 : spare, 1);
      }
      const ball: Ball = {
        x,
        y,
        r: CFG.startRadius,
        spin: 0,
        mode: "carried",
        el: spot.s.el,
        along: spot.along,
        v: 0,
        vx: 0,
        vy: 0,
        base: null,
        role: 0,
        builtAt: 0,
        flipped: false,
        crowned: false,
        look: createLook(),
        lift: 0,
        liftV: 0,
        stretch: 0,
        stretchV: 0,
        heading: 0,
      };
      scoop(ball, spot.s, spot.along, capHeightAt(spot.s.cap, spot.along), 4);
      balls.push(ball);
      held = ball;
      return true;
    },

    release(pointer: Pointer) {
      if (!held) return;
      const fling = Math.hypot(pointer.vx, pointer.vy) >= CFG.throwSpeed;
      if (fling) free(held, held.vx, held.vy);
      else free(held, 0, 0);
      held = null;
    },

    absorb(x: number, y: number, r: number) {
      for (const b of balls) {
        if (Math.hypot(b.x - x, b.y - y) > b.r) continue;
        grow(b, Math.PI * r * r * CFG.gather);
        return true;
      }
      return false;
    },

    clear() {
      balls = [];
      held = null;
      confetti.clear();
      laughter.clear();
    },

    update(
      dt: number,
      surfaces: Map<Element, Surface>,
      pointer: Pointer,
      scrollDelta: number,
      bounds: Bounds,
      burst: Burst,
    ) {
      radiusLimit = Math.min(CFG.maxRadius, Math.min(bounds.width, bounds.height) * CFG.screenShare);
      for (const ball of balls) {
        ball.r = Math.min(ball.r, radiusLimit);
        const target = ball.mode === "carried" ? 1 : 0;
        ball.liftV += (CFG.lift.stiffness * (target - ball.lift) - CFG.lift.damping * ball.liftV) * dt;
        ball.lift += ball.liftV * dt;
        ball.stretchV += (-CFG.squash.stiffness * ball.stretch - CFG.squash.damping * ball.stretchV) * dt;
        ball.stretch += ball.stretchV * dt;
        const prevX = ball.x;
        const prevY = ball.y;

        if (ball.mode === "carried") {
          const { stiffness, damping } = CFG.carry;
          const steps = Math.max(1, Math.ceil(dt * 120));
          const h = dt / steps;
          for (let k = 0; k < steps; k++) {
            ball.vx += (stiffness * (pointer.x - ball.x) - damping * ball.vx) * h;
            ball.vy += (stiffness * (pointer.y - ball.y) - damping * ball.vy) * h;
            ball.x += ball.vx * h;
            ball.y += ball.vy * h;
          }
          let rolled: { s: Surface; along: number } | null = null;
          for (const s of surfaces.values()) {
            if (!holdsSnow(s)) continue;
            const hit = contact(ball, s);
            if (!hit || !hit.onTop || isIce(s.cap, hit.along)) continue;
            const rl = ball.r / s.scale;
            const resting = ball.el === s.el;
            if (!resting && hit.depth > Math.max(LEDGE_SLOP, ball.r * CFG.carry.climb)) continue;
            const [, pointerLy] = toLocal(s, pointer.x, pointer.y);
            const rest = -s.halfH - capHeightAt(s.cap, hit.along) - rl;
            if (pointerLy > rest + Math.max(rl * 1.5, CFG.carry.pressThrough / s.scale)) continue;
            ball.x += hit.nx * hit.depth;
            ball.y += hit.ny * hit.depth;
            const vn = ball.vx * hit.nx + ball.vy * hit.ny;
            if (vn < 0) {
              ball.vx -= vn * hit.nx;
              ball.vy -= vn * hit.ny;
            }
            rolled = { s, along: hit.along };
            break;
          }
          ball.el = rolled ? rolled.s.el : null;
          const freeX = ball.x;
          const freeY = ball.y;
          keepInside(ball, bounds, true);
          if (ball.x !== freeX) ball.vx = 0;
          if (ball.y !== freeY) ball.vy = 0;
          if (rolled) {
            const { s, along } = rolled;
            const dx = ball.x - prevX - (s.cx - s.prevCx);
            const dy = ball.y - prevY - (s.cy - s.prevCy);
            gatherFrom(ball, s, along, Math.hypot(dx, dy));
            ball.spin += (dx * s.cos + dy * s.sin) / ball.r;
          }
          for (const other of balls) {
            if (other === ball || other.r <= 0 || other.mode === "stacked" || other.mode === "carried") continue;
            collide(other, ball, surfaces, burst);
          }
          continue;
        }

        if (ball.mode === "stacked") {
          const base = ball.base;
          if (!base || !balls.includes(base) || base.mode === "carried" || base.r <= 0) {
            free(ball, 0, 0);
          } else {
            ball.x = base.x;
            ball.y = base.y - base.r - ball.r * 0.8;
            continue;
          }
        }

        if (ball.mode === "rolling") {
          const s = ball.el ? surfaces.get(ball.el) : undefined;
          if (!s || s.leaving || !s.flat) {
            if (ball.el?.isConnected && isShown(ball.el)) ball.y -= scrollDelta;
            else free(ball, 0, 0);
          } else {
            const icy = isIce(s.cap, ball.along);
            let pull = (CFG.gravity * s.sin) / s.scale;
            if (icy) {
              const half = s.cap.span / 2;
              const off = (ball.along - half) / half;
              const lean = Math.abs(off) < 0.05 ? (ball.v < 0 ? -0.05 : 0.05) : off;
              pull += CFG.gravity * CFG.iceTilt * lean;
            }
            ball.v += pull * dt;
            ball.v *= Math.exp(-CFG.friction * (icy ? CFG.iceGrip : 1) * dt);
            const from = ball.along;
            const next = from + ball.v * dt;
            if (next < 0 || next > s.cap.span) {
              const speed = ball.v * s.scale;
              free(ball, speed * s.cos, speed * s.sin);
            } else {
              ball.along = next;
              if (!icy) {
                if (Math.abs(ball.v) > 15) gatherFrom(ball, s, next, Math.abs(next - from) * s.scale);
                ball.spin += ((next - from) * s.scale) / ball.r;
              }
              seat(ball, s);
            }
          }
        }

        if (ball.mode === "free") {
          ball.vy += CFG.gravity * dt;
          ball.x += ball.vx * dt;
          ball.y += ball.vy * dt;
          ball.spin += (ball.vx * dt) / ball.r;
          const edge = hitEdges(ball, bounds, dt, burst);
          if (edge === "splat") continue;
          const onFloor = edge === "floor";
          if (!onFloor) ball.y -= scrollDelta;
          hitSurfaces(ball, surfaces, burst, prevX, prevY);
          if (ball.mode === "free" && ball.r > 0) bounceOffBalls(ball, surfaces, burst);
          if (onFloor && ball.vy === 0 && Math.abs(ball.vx) < 12) ball.mode = "parked";
        }

        if (ball.mode === "parked") {
          ball.y -= scrollDelta;
          keepInside(ball, bounds, false);
        }
      }
      separate(surfaces);
      balls = balls.filter((b) => b.r >= 1);
      if (held && !balls.includes(held)) held = null;
      findSnowmen(burst);
      const now = performance.now();
      for (const ball of balls) {
        if (ball.role !== 3) continue;
        laughter.tick(ball, ball.x, ball.y, ball.r, laughAt(now - ball.builtAt), now);
      }
      confetti.update(dt, scrollDelta);
      laughter.update(dt, scrollDelta);
    },

    draw(ctx: CanvasRenderingContext2D, now: number) {
      const order = [...balls].sort((a, b) => b.y - a.y);
      for (const ball of order) drawBall(ctx, ball, now);
      confetti.draw(ctx);
      laughter.draw(ctx);
      ctx.globalAlpha = 1;
    },
  };
}
