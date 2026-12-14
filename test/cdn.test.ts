import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { buildCdn, privateProperties } from "../scripts/build-cdn";
import { SNOW } from "../src/config";

test("minification preserves configuration keys and dynamic spring lookups", () => {
  const keys = new Set(["x", "y", "vx", "vy", "lift", "liftV", "stretch", "stretchV"]);
  function collect(value: unknown) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return;
    for (const [key, child] of Object.entries(value)) {
      keys.add(key);
      collect(child);
    }
  }
  collect(SNOW);
  expect([...keys].filter((key) => privateProperties.test(key))).toEqual([]);
});

test("the CDN entry loads snowballs lazily and imports the final hashed chunks", async () => {
  const files = await buildCdn();
  const scanner = new Bun.Transpiler({ loader: "js" });
  const entry = files.get("snowfall.js");
  if (!entry) throw new Error("Missing CDN entry");
  const snowballs = scanner.scanImports(entry).filter(({ path }) => path.startsWith("./snowballs-"));
  expect(snowballs.map(({ kind }) => kind)).toEqual(["dynamic-import"]);

  for (const [name, code] of files) {
    if (name !== "snowfall.js") {
      const hash = createHash("sha256").update(code).digest("hex").slice(0, 8);
      expect(name.endsWith(`-${hash}.js`)).toBe(true);
      expect(name).not.toMatch(/-[A-Z0-9]{8}-[a-f0-9]{8}\.js$/);
    }
    for (const { path } of scanner.scanImports(code)) {
      expect(files.has(path.replace(/^\.\//, ""))).toBe(true);
    }
  }
});
