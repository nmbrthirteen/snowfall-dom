import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { beginPass, edgeTone, type SurfaceInfo } from "../src/surfaces";

const MEDIA: SurfaceInfo = { radius: 0, kind: "media", frozen: false, pinned: false };
const RECT = { left: 0, top: 100, width: 200, height: 40, right: 200, bottom: 140 } as DOMRect;

let scheme = "normal";
let prefersDark = false;
const saved = new Map<string, PropertyDescriptor | undefined>();

function stub(name: string, value: unknown) {
  saved.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
}

function fakeCanvas() {
  let fill = "";
  return {
    getContext: () => ({
      set fillStyle(value: string) {
        fill = value;
      },
      clearRect: () => undefined,
      fillRect: () => undefined,
      getImageData: () => ({ data: (fill.match(/\d+/g) ?? ["0", "0", "0"]).slice(0, 3).map(Number) }),
    }),
  };
}

const root = { parentElement: null };
const wrapper = { parentElement: null };
const glass = { parentElement: wrapper };

beforeEach(() => {
  scheme = "normal";
  prefersDark = false;
  stub("document", { documentElement: root, createElement: fakeCanvas });
  stub("window", { matchMedia: () => ({ matches: prefersDark }) });
  stub("getComputedStyle", (node: unknown) =>
    node === root ? { colorScheme: scheme } : { backgroundColor: "rgba(0, 0, 0, 0)" },
  );
  beginPass();
});

afterEach(() => {
  for (const [name, descriptor] of saved) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
  saved.clear();
});

const toneOf = () => edgeTone(glass as unknown as Element, MEDIA, RECT);

describe("tone on a page with no solid background", () => {
  test("uses the light palette by default, like the browser's white canvas", () => {
    expect(toneOf()).toBe("light");
  });

  test("uses the dark palette when the page declares a dark color scheme", () => {
    scheme = "dark";
    expect(toneOf()).toBe("dark");
  });

  test("follows the system preference when the page allows both schemes", () => {
    scheme = "light dark";
    prefersDark = true;
    expect(toneOf()).toBe("dark");
    beginPass();
    prefersDark = false;
    expect(toneOf()).toBe("light");
  });
});
