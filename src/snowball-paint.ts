import { SNOW } from "./config";
import { haBeat, laughAt } from "./laughter";
import { backOut, clamp } from "./math";
import { OUTLINE_SAMPLES, type Ball } from "./snowball-model";

const CFG = SNOW.snowball;

export function drawBall(ctx: CanvasRenderingContext2D, ball: Ball, now: number) {
  const laugh = ball.role > 0 ? laughAt(now - ball.builtAt) : 0;
  if (laugh > 0) {
    const lag = (3 - ball.role) * 0.6;
    const shakeX = Math.sin(now / 38 + lag) * ball.r * 0.05 * laugh;
    const hop = -haBeat(now + lag * 60) * ball.r * 0.06 * laugh;
    ctx.save();
    ctx.translate(shakeX, hop);
    paintStretched(ctx, ball, now, laugh);
    ctx.restore();
    return;
  }
  paintStretched(ctx, ball, now, 0);
}

function paintStretched(ctx: CanvasRenderingContext2D, ball: Ball, now: number, laugh: number) {
  if (ball.stretch < 0.005) {
    paintBall(ctx, ball, now, laugh);
    return;
  }
  const { x, y, heading, stretch } = ball;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heading);
  ctx.scale(1 + stretch, 1 - stretch * 0.6);
  ctx.rotate(-heading);
  ctx.translate(-x, -y);
  paintBall(ctx, ball, now, laugh);
  ctx.restore();
}

function paintBall(ctx: CanvasRenderingContext2D, ball: Ball, now: number, laugh: number) {
  const { x, y, spin, role, look } = ball;
  const lift = clamp(ball.lift, 0, 1);
  const r = ball.r * (1 + CFG.lift.scale * ball.lift);
  const rough = clamp(0.5 / Math.sqrt(r), 0.012, 0.035);
  const at = (a: number, d: number): [number, number] => [x + Math.cos(a + spin) * d * r, y + Math.sin(a + spin) * d * r];

  const resting = ball.mode === "rolling" || ball.mode === "parked" || ball.mode === "stacked";
  if (resting && lift < 0.98) {
    const shadow = ctx.createRadialGradient(x, y + r * 0.95, 0, x, y + r * 0.95, r * 0.85);
    shadow.addColorStop(0, CFG.contactShadow);
    shadow.addColorStop(1, "rgba(30, 45, 70, 0)");
    ctx.globalAlpha = 1 - lift;
    ctx.fillStyle = shadow;
    ctx.save();
    ctx.translate(x, y + r * 0.95);
    ctx.scale(1, 0.2);
    ctx.translate(-x, -(y + r * 0.95));
    ctx.fillRect(x - r, y + r * 0.95 - r, r * 2, r * 2);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  const shape = new Path2D();
  for (let k = 0; k <= OUTLINE_SAMPLES; k++) {
    const i = k % OUTLINE_SAMPLES;
    const [px, py] = at((i / OUTLINE_SAMPLES) * Math.PI * 2, 1 + look.outline[i] * rough);
    if (k === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  }
  shape.closePath();

  const body = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x + r * 0.05, y + r * 0.08, r * 1.05);
  body.addColorStop(0, CFG.highlight);
  body.addColorStop(0.5, CFG.body);
  body.addColorStop(0.82, CFG.shade);
  body.addColorStop(1, CFG.deepShade);
  ctx.globalAlpha = 1;
  ctx.fillStyle = body;
  if (lift > 0.01) {
    ctx.shadowColor = CFG.lift.shadow;
    ctx.shadowBlur = (6 + r * 0.3) * lift;
    ctx.shadowOffsetY = (3 + r * 0.15) * lift;
  }
  ctx.fill(shape);
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  ctx.save();
  ctx.clip(shape);
  if (r > 6) {
    for (const patch of look.patches) {
      const [px, py] = at(patch.a, patch.d);
      const pr = r * patch.s;
      const mottle = ctx.createRadialGradient(px, py, 0, px, py, pr);
      mottle.addColorStop(0, CFG.mottle);
      mottle.addColorStop(1, "rgba(150, 170, 195, 0)");
      ctx.fillStyle = mottle;
      ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
    }
  }
  const bounce = ctx.createRadialGradient(x + r * 0.35, y + r * 1.1, r * 0.2, x + r * 0.35, y + r * 1.1, r * 0.75);
  bounce.addColorStop(0, CFG.bounce);
  bounce.addColorStop(1, "rgba(235, 243, 252, 0)");
  ctx.fillStyle = bounce;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  const sheen = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, 0, x - r * 0.35, y - r * 0.4, r * 0.55);
  sheen.addColorStop(0, CFG.sheen);
  sheen.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = sheen;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();

  if (r > 5) {
    const seconds = now / 1000;
    ctx.fillStyle = CFG.highlight;
    for (const sparkle of look.sparkles) {
      const [sx, sy] = at(sparkle.a, sparkle.d);
      const lit = (x - sx) * 0.7 + (y - sy) * 0.7;
      if (lit <= 0) continue;
      const glint = Math.max(0, Math.sin(seconds * sparkle.rate + sparkle.phase));
      if (glint < 0.6) continue;
      ctx.globalAlpha = (glint - 0.6) * 2.5 * Math.min(1, lit / (r * 0.4));
      const size = Math.max(0.6, r * 0.035);
      ctx.beginPath();
      ctx.moveTo(sx, sy - size * 2);
      ctx.lineTo(sx + size * 0.4, sy);
      ctx.lineTo(sx, sy + size * 2);
      ctx.lineTo(sx - size * 0.4, sy);
      ctx.closePath();
      ctx.moveTo(sx - size * 2, sy);
      ctx.lineTo(sx, sy + size * 0.4);
      ctx.lineTo(sx + size * 2, sy);
      ctx.lineTo(sx, sy - size * 0.4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  ctx.strokeStyle = CFG.outline;
  ctx.lineWidth = 0.5;
  ctx.stroke(shape);

  const elapsed = now - ball.builtAt;
  if (role === 2 || role === 3) {
    ctx.save();
    if (ball.flipped) {
      ctx.translate(x, y);
      ctx.rotate(Math.PI);
      ctx.translate(-x, -y);
    }
    if (role === 2) drawTorso(ctx, x, y, r, elapsed, laugh * Math.sin(now / 70));
    else drawHead(ctx, x, y, r, elapsed, laugh, haBeat(now));
    ctx.restore();
  }
}

const POP_MS = 320;

function pop(elapsed: number, delay: number) {
  const t = clamp((elapsed - delay) / POP_MS, 0, 1);
  return t === 0 ? 0 : backOut(t);
}

function grown(ctx: CanvasRenderingContext2D, k: number, px: number, py: number, paint: () => void) {
  if (k <= 0) return;
  ctx.save();
  ctx.translate(px, py);
  ctx.scale(k, k);
  ctx.translate(-px, -py);
  paint();
  ctx.restore();
}

function disc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.6, r), 0, Math.PI * 2);
  ctx.fill();
}

const SNOWMAN = CFG.snowman;

function drawTorso(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, elapsed: number, flail: number) {
  ctx.fillStyle = SNOWMAN.coal;
  [-0.35, 0, 0.35].forEach((k, i) => {
    const by = y + k * r;
    grown(ctx, pop(elapsed, 420 + i * 70), x, by, () => disc(ctx, x, by, r * 0.08));
  });

  const reach = clamp((elapsed - 560) / 380, 0, 1);
  if (reach <= 0) return;
  const ease = 1 - (1 - reach) ** 3;
  ctx.strokeStyle = SNOWMAN.wood;
  ctx.lineWidth = Math.max(1, r * 0.07);
  ctx.lineCap = "round";
  for (const side of [-1, 1]) {
    const sx = x + side * r * 0.85;
    const sy = y - r * 0.15;
    const swing = side * flail * 0.45;
    const ex = sx + (side * r * 0.95 * Math.cos(swing) + r * 0.6 * Math.sin(swing)) * ease;
    const ey = sy + (side * r * 0.95 * Math.sin(swing) - r * 0.6 * Math.cos(swing)) * ease;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    if (reach > 0.7) {
      const fx = sx + (ex - sx) * 0.7;
      const fy = sy + (ey - sy) * 0.7;
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + side * r * 0.12, fy - r * 0.32);
    }
    ctx.stroke();
  }
}

function drawHead(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  elapsed: number,
  laugh: number,
  beat: number,
) {
  const laughing = laugh > 0.15;
  const neck = y + r * 0.86;
  grown(ctx, pop(elapsed, 300), x, neck, () => {
    ctx.fillStyle = SNOWMAN.scarf;
    ctx.beginPath();
    ctx.roundRect(x - r * 0.88, neck - r * 0.15, r * 1.76, r * 0.3, r * 0.15);
    ctx.fill();
    ctx.save();
    ctx.translate(x + r * 0.42, neck);
    ctx.rotate(-0.18);
    ctx.beginPath();
    ctx.roundRect(-r * 0.14, 0, r * 0.28, r * 0.78, r * 0.06);
    ctx.fill();
    ctx.fillStyle = SNOWMAN.scarfShade;
    for (const k of [0.25, 0.5]) ctx.fillRect(-r * 0.14, r * 0.78 * k, r * 0.28, r * 0.06);
    ctx.restore();
    ctx.fillStyle = SNOWMAN.scarfShade;
    for (const k of [-0.5, 0, 0.5]) ctx.fillRect(x + k * r - r * 0.04, neck - r * 0.15, r * 0.08, r * 0.3);
  });

  for (const [i, side] of [-1, 1].entries()) {
    const ex = x + side * r * 0.3;
    const ey = y - r * 0.15;
    if (laughing) {
      drawSquint(ctx, ex, ey, r, side, laugh);
      continue;
    }
    grown(ctx, pop(elapsed, i * 60), ex, ey, () => {
      ctx.fillStyle = SNOWMAN.coal;
      disc(ctx, ex, ey, r * 0.095);
      ctx.fillStyle = CFG.highlight;
      disc(ctx, ex + r * 0.03, ey - r * 0.03, r * 0.03);
    });
  }

  const noseX = x - r * 0.02;
  const noseY = y + r * 0.06;
  grown(ctx, pop(elapsed, 130), noseX, noseY, () => {
    ctx.fillStyle = SNOWMAN.carrot;
    ctx.beginPath();
    ctx.moveTo(noseX, noseY - r * 0.1);
    ctx.quadraticCurveTo(noseX + r * 0.42, noseY - r * 0.04, noseX + r * 0.78, noseY + r * 0.09);
    ctx.quadraticCurveTo(noseX + r * 0.4, noseY + r * 0.11, noseX, noseY + r * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = SNOWMAN.carrotShade;
    ctx.lineWidth = Math.max(0.6, r * 0.025);
    for (const k of [0.25, 0.5]) {
      const sx = noseX + r * 0.78 * k;
      ctx.beginPath();
      ctx.moveTo(sx, noseY - r * 0.07 * (1 - k));
      ctx.lineTo(sx + r * 0.03, noseY + r * 0.08 * (1 - k * 0.4));
      ctx.stroke();
    }
  });

  if (laughing) drawLaughingMouth(ctx, x, y, r, laugh * (0.35 + 0.65 * beat));
  else drawSmile(ctx, x, y, r, elapsed);

  drawHat(ctx, x, y, r, elapsed);
}

function drawSmile(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, elapsed: number) {
  ctx.fillStyle = SNOWMAN.coal;
  for (let k = -2; k <= 2; k++) {
    const sx = x + k * r * 0.16;
    const sy = y + r * (0.47 - Math.abs(k) * 0.07);
    grown(ctx, pop(elapsed, 200 + (k + 2) * 35), sx, sy, () => disc(ctx, sx, sy, r * 0.05));
  }
}

function drawSquint(ctx: CanvasRenderingContext2D, ex: number, ey: number, r: number, side: number, laugh: number) {
  ctx.strokeStyle = SNOWMAN.coal;
  ctx.lineWidth = Math.max(1.2, r * 0.07);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(ex - r * 0.12, ey + r * 0.04);
  ctx.quadraticCurveTo(ex, ey - r * 0.12, ex + r * 0.12, ey + r * 0.04);
  ctx.stroke();
  if (laugh < 0.5) return;
  const tx = ex + side * r * 0.16;
  const ty = ey + r * 0.12;
  const tr = r * 0.05;
  ctx.globalAlpha = Math.min(1, (laugh - 0.5) * 4);
  ctx.fillStyle = SNOWMAN.tear;
  ctx.beginPath();
  ctx.moveTo(tx, ty - tr * 1.8);
  ctx.quadraticCurveTo(tx + tr, ty - tr * 0.2, tx + tr, ty);
  ctx.arc(tx, ty, tr, 0, Math.PI);
  ctx.quadraticCurveTo(tx - tr, ty - tr * 0.2, tx, ty - tr * 1.8);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawLaughingMouth(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, open: number) {
  const top = y + r * 0.28;
  const half = r * 0.34;
  const depth = r * (0.1 + 0.28 * open);
  const mouth = new Path2D();
  mouth.moveTo(x - half, top);
  mouth.lineTo(x + half, top);
  mouth.bezierCurveTo(x + half, top + depth * 1.3, x - half, top + depth * 1.3, x - half, top);
  mouth.closePath();
  ctx.fillStyle = SNOWMAN.coal;
  ctx.fill(mouth);
  ctx.save();
  ctx.clip(mouth);
  ctx.fillStyle = SNOWMAN.tongue;
  ctx.beginPath();
  ctx.ellipse(x, top + depth, half * 0.55, depth * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = CFG.highlight;
  ctx.fillRect(x - half, top, half * 2, Math.max(1, r * 0.06));
  ctx.restore();
}

function drawHat(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, elapsed: number) {
  const hat = pop(elapsed, 720);
  if (hat <= 0) return;
  const brimY = y - r * 0.8 - (1 - Math.min(1, hat)) * r * 0.9;
  ctx.save();
  ctx.translate(x, brimY);
  ctx.rotate(-0.12);
  ctx.globalAlpha = Math.min(1, hat);
  ctx.fillStyle = SNOWMAN.hat;
  ctx.beginPath();
  ctx.roundRect(-r * 0.5, -r * 0.9, r, r * 0.9, r * 0.06);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.84, r * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = SNOWMAN.hatBand;
  ctx.fillRect(-r * 0.5, -r * 0.3, r, r * 0.16);
  ctx.fillStyle = SNOWMAN.hatShine;
  ctx.fillRect(-r * 0.42, -r * 0.84, r * 0.1, r * 0.52);
  ctx.restore();
}
