import { expect, test } from "bun:test";
import { createCapSprites } from "../src/sprites";

test("piles past the viewport edge cannot widen the page", () => {
  const style: Partial<CSSStyleDeclaration> = {};
  const layer = { style, setAttribute() {}, remove() {} };
  const original = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { createElement: () => layer, body: { appendChild() {} } },
  });
  try {
    createCapSprites(1).dispose();
  } finally {
    if (original) Object.defineProperty(globalThis, "document", original);
    else Reflect.deleteProperty(globalThis, "document");
  }
  expect(style).toMatchObject({ width: "100%", overflowX: "clip", overflowY: "visible" });
});
