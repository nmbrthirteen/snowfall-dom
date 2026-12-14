import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const BUDGET = { initial: 16_000, lazy: 9_000 };
const dir = join(import.meta.dir, "..", "dist", "cdn");

const gzip = (file: string) => Bun.gzipSync(readFileSync(join(dir, file)), { level: 9 }).length;
const staticImports = (file: string) =>
  [...readFileSync(join(dir, file), "utf8").matchAll(/(?:from|import)\s*"\.\/([\w-]+\.js)"/g)].map((m) => m[1]);

const initial = new Set<string>(["snowfall.js"]);
for (const file of initial) for (const dep of staticImports(file)) initial.add(dep);
const lazy = readdirSync(dir).filter((file) => file.endsWith(".js") && !initial.has(file));

const initialBytes = [...initial].reduce((sum, file) => sum + gzip(file), 0);
const lazyBytes = lazy.reduce((sum, file) => sum + gzip(file), 0);
const kb = (bytes: number) => `${(bytes / 1000).toFixed(1)} KB`;

console.log(`initial ${kb(initialBytes)} gzip (budget ${kb(BUDGET.initial)}): ${[...initial].join(", ")}`);
console.log(`lazy    ${kb(lazyBytes)} gzip (budget ${kb(BUDGET.lazy)}): ${lazy.join(", ")}`);

if (initialBytes > BUDGET.initial || lazyBytes > BUDGET.lazy) {
  console.error("Size budget exceeded.");
  process.exit(1);
}
