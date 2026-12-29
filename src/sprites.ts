import { CAP_PAD, capImage } from "./caps";
import { mountLayer } from "./dom";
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
  const layer = mountLayer("div", {
    position: "absolute",
    left: "0",
    top: "0",
    width: "100%",
    height: "0",
    overflowX: "clip",
    overflowY: "visible",
    pointerEvents: "none",
    zIndex: String(zIndex),
  });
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
      const { width, height, peak } = s.cap;
      const style = canvas.style;

      const size = `${width}x${height}`;
      if (size !== sprite.size) {
        sprite.size = size;
        sprite.x = NaN;
        style.width = `${width}px`;
        style.height = `${height}px`;
      }
      const clip = s.spans
        ? `path("${s.spans
            .map(([from, to]) => {
              const l = (CAP_PAD + from).toFixed(1);
              const r = (CAP_PAD + to).toFixed(1);
              return `M${l} 0H${r}V${height}H${l}Z`;
            })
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
      if (!still) {
        sprite.x = x;
        sprite.y = y;
        sprite.angle = s.angle;
        sprite.scale = s.scale;
        const ox = -s.halfW + s.inset - CAP_PAD;
        const oy = -s.halfH - peak - CAP_PAD;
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
