import { expect, test } from "bun:test";
import { getEventListeners } from "node:events";
import { SNOW } from "../src/config";
import { isAlongShown } from "../src/geometry";
import { createSnowfall } from "../src/index";
import { createPointer } from "../src/pointer";
import { createSnowballs } from "../src/snowballs";
import { createTracker, refreshSpans } from "../src/tracker";

class Card {
  isConnected = true;
  offsetWidth = 212;
  offsetHeight = 60;
  visible = true;
  shownAt = (x: number) => x >= 0 && x <= this.offsetWidth;
  checkVisibility = () => this.visible;
  contains = (node: unknown) => node === this;
  getBoundingClientRect = () => ({ left: 0, top: 100, bottom: 160, width: this.offsetWidth, height: this.offsetHeight });
  getAnimations = () => [];
  hasAttribute = (name: string) => name === "data-snow-catch";
  closest = () => null;
}

function page() {
  const card = new Card();
  const root = Object.assign(new EventTarget(), { style: { cursor: "auto" }, clientWidth: 800, clientHeight: 600 });
  const view = Object.assign(new EventTarget(), {
    scrollX: 0,
    scrollY: 0,
    matchMedia: () => Object.assign(new EventTarget(), { matches: false }),
  });
  const canvas = {
    style: {},
    setAttribute() {},
    remove() {},
    getContext: () => ({
      setTransform() {},
      clearRect() {},
      createRadialGradient: () => ({ addColorStop() {} }),
      fillRect() {},
      getImageData: () => ({ data: [0, 0, 0, 255] }),
    }),
  };
  const doc = Object.assign(new EventTarget(), {
    documentElement: root,
    body: { appendChild() {} },
    createElement: () => canvas,
    querySelectorAll: () => [card],
    elementFromPoint: (x: number) => (card.shownAt(x) ? card : null),
  });
  class Observer {
    observe() {}
    disconnect() {}
  }
  const globals = {
    window: view,
    document: doc,
    location: { pathname: "/" },
    Element: Card,
    HTMLElement: Card,
    getComputedStyle: () => ({ opacity: "1", filter: "none", pointerEvents: "auto", colorScheme: "normal" }),
    IntersectionObserver: class extends Observer {
      constructor(private notify: (entries: { target: Card; isIntersecting: boolean }[]) => void) {
        super();
      }
      observe() {
        this.notify([{ target: card, isIntersecting: true }]);
      }
    },
    MutationObserver: Observer,
  };
  const originals = new Map<string, PropertyDescriptor | undefined>();
  for (const [key, value] of Object.entries(globals)) {
    originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, value });
  }
  return {
    view,
    root,
    card,
    [Symbol.dispose]() {
      for (const [key, original] of originals) {
        if (original) Object.defineProperty(globalThis, key, original);
        else Reflect.deleteProperty(globalThis, key);
      }
    },
  };
}

test("only running, interactive snowfall handles pointer events", () => {
  using fixture = page();
  const { view, root } = fixture;
  const listeners = () => ["pointerdown", "pointermove", "pointerup"].map((name) => getEventListeners(view, name).length);
  const options = { toggle: false, persist: false, accumulate: false, ticker: { add() {}, remove() {} } };
  const snow = createSnowfall(options);
  try {
    expect(listeners()).toEqual([1, 1, 1]);
    snow.pause();
    snow.pause();
    expect(listeners()).toEqual([0, 0, 0]);
    expect(getEventListeners(root, "pointerleave")).toHaveLength(0);
    snow.resume();
    snow.resume();
    expect(listeners()).toEqual([1, 1, 1]);
  } finally {
    snow.destroy();
  }
  expect(listeners()).toEqual([0, 0, 0]);
  const passive = createSnowfall({ ...options, interactive: false });
  try {
    passive.pause();
    passive.resume();
    expect(listeners()).toEqual([0, 0, 0]);
  } finally {
    passive.destroy();
  }
});

function trackCard() {
  const tracker = createTracker("[data-snow-catch]");
  tracker.start();
  const measure = () => {
    tracker.measure(0, 1, 600);
    return tracker.surfaces().values().next().value;
  };
  for (let i = 0; i < SNOW.settleChecks; i++) measure();
  return { tracker, measure, [Symbol.dispose]: tracker.dispose };
}

test("moving under a header clips the covered snow and restores it on return", () => {
  using fixture = page();
  using tracked = trackCard();
  const surface = tracked.measure();
  if (!surface) throw new Error("Expected a visible card");
  expect(surface.spans).toBeNull();
  fixture.card.shownAt = (x) => x < 50 || x > 162;
  expect(refreshSpans(surface)).toBe(true);
  expect(isAlongShown(surface, 10)).toBe(true);
  expect(isAlongShown(surface, 100)).toBe(false);
  expect(isAlongShown(surface, 190)).toBe(true);
  fixture.card.shownAt = () => false;
  expect(refreshSpans(surface)).toBe(false);
  expect(surface.spans).toEqual([]);
  expect(isAlongShown(surface, 10)).toBe(false);
  fixture.card.shownAt = () => true;
  expect(refreshSpans(surface)).toBe(true);
  expect(surface.spans).toBeNull();
  expect(isAlongShown(surface, 100)).toBe(true);
});

test("a new card needs a visible interior point before snow settles", () => {
  using fixture = page();
  fixture.card.shownAt = (x) => x < 50 || x > 162;
  using tracked = trackCard();
  expect(tracked.measure()).toBeUndefined();
  fixture.card.shownAt = (x) => x < 70;
  const surface = tracked.measure();
  if (!surface) throw new Error("Expected the left part of the card");
  expect(isAlongShown(surface, 10)).toBe(true);
  expect(isAlongShown(surface, 100)).toBe(false);
});

test("a card can settle while its parent is invisible", () => {
  using fixture = page();
  fixture.card.visible = false;
  using tracked = trackCard();
  expect(tracked.measure()).toBeUndefined();
  fixture.card.visible = true;
  expect(tracked.measure()).toBeDefined();
});

test("disabling pointer input restores the cursor and lets presses through over snow", () => {
  using fixture = page();
  using tracked = trackCard();
  const surface = tracked.measure();
  if (!surface) throw new Error("Expected a visible card");
  surface.alpha = 1;
  surface.cap.heights.fill(8);
  const balls = createSnowballs();
  const pointer = createPointer({ snowballs: () => balls, surfaces: tracked.tracker.surfaces, onMove() {} });
  const send = (type: string, buttons: number, clientX = 106) => {
    const event = Object.assign(new Event(type, { cancelable: true }), { button: 0, buttons, clientX, clientY: 98 });
    fixture.view.dispatchEvent(event);
    return event.defaultPrevented;
  };
  pointer.listen(true);
  send("pointermove", 0);
  pointer.refreshCursor();
  expect(fixture.root.style.cursor).toBe("grab");
  expect(send("pointerdown", 1)).toBe(true);
  pointer.listen(false);
  expect(send("pointerdown", 1)).toBe(false);
  expect(fixture.root.style.cursor).toBe("auto");
  expect(pointer.state.active).toBe(false);
  pointer.listen(true);
  send("pointermove", 1, 130);
  expect(balls.holding()).toBe(false);
  expect(send("pointerdown", 1)).toBe(true);
  send("pointermove", 1, 130);
  expect(balls.holding()).toBe(true);
  pointer.listen(false);
  expect(balls.holding()).toBe(false);
  expect(fixture.root.style.cursor).toBe("auto");
});
