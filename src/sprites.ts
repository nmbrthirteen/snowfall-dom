import { capBox, capImage } from "./caps";
import type { Surface } from "./geometry";

type Sprite = {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  angle: number;
  scale: number;
  size: string;
  clip: string;
  opacity: string;
};

export function createCapSprites(zIndex: number) {
  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  layer.setAttribute("data-snow-ignore", "");
  Object.assign(layer.style, {
    position: "absolute",
    left: "0",
    top: "0",
    width: "0",
    height: "0",
    pointerEvents: "none",
    zIndex: String(zIndex),
  });
  document.body.appendChild(layer);
  const sprites = new Map<Element, Sprite>();
  let originX = 0;
  let originY = 0;

  const adopt = (el: Element, canvas: HTMLCanvasElement) => {
    const old = sprites.get(el);
    if (old?.canvas === canvas) return old;
    old?.canvas.remove();
    Object.assign(canvas.style, { position: "absolute", left: "0", top: "0", transformOrigin: "0 0" });
    layer.appendChild(canvas);
    const sprite: Sprite = { canvas, x: NaN, y: NaN, angle: NaN, scale: NaN, size: "", clip: "", opacity: "" };
    sprites.set(el, sprite);
    return sprite;
  };

  return {
    begin() {
      const rect = layer.getBoundingClientRect();
      originX = rect.left + window.scrollX;
      originY = rect.top + window.scrollY;
    },

    sync(s: Surface, dpr: number) {
      const canvas = capImage(s.cap, dpr, s.tone);
      const sprite = adopt(s.el, canvas);
      const box = capBox(s.cap);
      const style = canvas.style;

      const size = `${box.width}x${box.height}`;
      if (size !== sprite.size) {
        sprite.size = size;
        sprite.x = NaN;
        style.width = `${box.width}px`;
        style.height = `${box.height}px`;
      }
      const clip = s.spans
        ? `path("${s.spans
            .map(([from, to]) => `M${(box.pad + from).toFixed(1)} 0H${(box.pad + to).toFixed(1)}V${box.height}H${(box.pad + from).toFixed(1)}Z`)
            .join("")}")`
        : "none";
      if (clip !== sprite.clip) {
        sprite.clip = clip;
        style.clipPath = clip;
      }

      const x = s.pageX - originX;
      const y = s.pageY - originY;
      const still =
        Math.abs(x - sprite.x) <= 0.5 &&
        Math.abs(y - sprite.y) <= 0.5 &&
        Math.abs(s.angle - sprite.angle) <= 0.002 &&
        Math.abs(s.scale - sprite.scale) <= 0.002;
      const moved = !still;
      if (moved) {
        sprite.x = x;
        sprite.y = y;
        sprite.angle = s.angle;
        sprite.scale = s.scale;
        const ox = -s.halfW + s.inset + box.x;
        const oy = -s.halfH + box.y;
        style.transform =
          `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${s.angle.toFixed(4)}rad) ` +
          `scale(${s.scale.toFixed(4)}) translate(${ox.toFixed(1)}px, ${oy.toFixed(1)}px)`;
      }
      const opacity = s.alpha.toFixed(2);
      if (opacity !== sprite.opacity) {
        sprite.opacity = opacity;
        style.opacity = opacity;
      }
    },

    prune(live: ReadonlyMap<Element, Surface>) {
      for (const [el, sprite] of sprites) {
        if (live.has(el)) continue;
        sprite.canvas.remove();
        sprites.delete(el);
      }
    },

    setHidden(hidden: boolean) {
      layer.style.display = hidden ? "none" : "";
    },

    dispose() {
      layer.remove();
      sprites.clear();
    },
  };
}
