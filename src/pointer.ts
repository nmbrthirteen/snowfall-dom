import { SNOW } from "./config";
import type { Surface } from "./geometry";
import type { Snowballs } from "./snowball-loader";

export type PointerState = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  travel: number;
  at: number;
  active: boolean;
  moved: boolean;
};

type PointerDeps = {
  snowballs: () => Snowballs;
  surfaces: () => Map<Element, Surface>;
  onMove: () => void;
};

const INTERACTIVE = [
  "a",
  "button",
  "input",
  "select",
  "textarea",
  "label",
  "summary",
  "[contenteditable]",
  "[tabindex]:not([tabindex='-1'])",
  ...["button", "link", "tab", "menuitem", "option", "checkbox", "radio", "switch", "combobox", "slider"].map(
    (role) => `[role='${role}']`,
  ),
].join(",");

const RELEASE_EVENTS = ["pointerup", "pointercancel", "blur", "contextmenu"] as const;

export function createPointer({ snowballs, surfaces, onMove }: PointerDeps) {
  const state: PointerState = { x: 0, y: 0, vx: 0, vy: 0, travel: 0, at: 0, active: false, moved: false };
  const originalCursor = document.documentElement.style.cursor;
  let cursor = "";
  let pendingGrab: { x: number; y: number } | null = null;

  const setCursor = (value: string) => {
    if (value === cursor) return;
    cursor = value;
    document.documentElement.style.cursor = value || originalCursor;
  };

  const release = () => {
    pendingGrab = null;
    if (!snowballs().holding()) return;
    snowballs().release(state);
    setCursor("");
  };

  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType === "touch") return;
    onMove();
    if (event.buttons === 0) release();
    if (pendingGrab && Math.hypot(event.clientX - pendingGrab.x, event.clientY - pendingGrab.y) > SNOW.snowball.dragToGrab) {
      if (snowballs().grab(pendingGrab.x, pendingGrab.y, surfaces())) setCursor("grabbing");
      pendingGrab = null;
    }
    const now = performance.now();
    if (state.active) {
      const dx = event.clientX - state.x;
      const dy = event.clientY - state.y;
      const dt = Math.max((now - state.at) / 1000, 1 / 240);
      state.travel += Math.hypot(dx, dy);
      state.vx += (dx / dt - state.vx) * 0.35;
      state.vy += (dy / dt - state.vy) * 0.35;
    }
    state.x = event.clientX;
    state.y = event.clientY;
    state.at = now;
    state.active = true;
    state.moved = true;
  };

  const onPointerLeave = () => {
    state.active = false;
    state.travel = 0;
    state.vx = state.vy = 0;
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType === "touch" || event.button !== 0 || event.ctrlKey) return;
    if (event.target instanceof Element && event.target.closest(INTERACTIVE)) return;
    if (!snowballs().canGrab(event.clientX, event.clientY, surfaces())) return;
    event.preventDefault();
    pendingGrab = { x: event.clientX, y: event.clientY };
  };

  return {
    state,
    setCursor,
    release,

    decay(dt: number, now: number) {
      if (now - state.at <= 60) return;
      state.vx *= 1 - Math.min(1, dt * 8);
      state.vy *= 1 - Math.min(1, dt * 8);
    },

    refreshCursor() {
      if (state.moved && !snowballs().holding()) {
        setCursor(snowballs().canGrab(state.x, state.y, surfaces()) ? "grab" : "");
      }
      state.moved = false;
    },

    listen(on: boolean) {
      if (on) {
        window.addEventListener("pointermove", onPointerMove, { passive: true });
        window.addEventListener("pointerdown", onPointerDown);
        for (const type of RELEASE_EVENTS) window.addEventListener(type, release);
        document.documentElement.addEventListener("pointerleave", onPointerLeave);
        return;
      }
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      for (const type of RELEASE_EVENTS) window.removeEventListener(type, release);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
    },
  };
}
