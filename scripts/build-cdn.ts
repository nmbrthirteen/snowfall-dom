import { createHash } from "node:crypto";
import { basename } from "node:path";
import { build } from "esbuild";
import { minify } from "terser";

const PRIVATE_NAMES = `
  absorb active age along amp angle begin builtAt burst canGrab canvas crowned
  crust curtain cx cy dirty dispose draw drip el flip flipRate flipped freq frost
  frozen glints grab grains halfH halfW hang heading heights holding icicles image
  inSpan intensity kind lean leaving limits listen live look markChanged measure
  misses mode moved movedAt nx ny onMove onTop pageX pageY patches peak pending
  persistKey phase pinned place pointer prevCx prevCy prune quietMs refreshCursor
  release role score scrollVelocity setCursor setHidden settled snowballs span spans
  sparkles spin sprinkle state surfaces swayAmp swayFreq sync tilt tone travel
  update wobble
`;

const OUT_DIR = "dist/cdn";
const ENTRY = "snowfall.js";
export const privateProperties = new RegExp(`^(${PRIVATE_NAMES.trim().split(/\s+/).join("|")})$`);

export async function buildCdn(): Promise<Map<string, string>> {
  const { outputFiles, metafile } = await build({
    entryPoints: ["src/auto.ts"],
    entryNames: "snowfall",
    outdir: OUT_DIR,
    bundle: true,
    format: "esm",
    splitting: true,
    target: "es2020",
    minify: true,
    write: false,
    metafile: true,
    mangleProps: privateProperties,
  });

  const sources = new Map(outputFiles.map((file) => [basename(file.path), file.text]));
  const names = new Map<string, string>();
  const output = new Map<string, string>();

  async function emit(path: string): Promise<string> {
    const existing = names.get(path);
    if (existing) return existing;

    const name = basename(path);
    let source = sources.get(name);
    if (!source) throw new Error(`Missing or circular CDN import at ${path}`);
    sources.delete(name);
    for (const dependency of metafile.outputs[path].imports) {
      const specifier = `"./${basename(dependency.path)}"`;
      if (!source.includes(specifier)) throw new Error(`Cannot resolve ${specifier} in ${name}`);
      source = source.replaceAll(specifier, `"./${await emit(dependency.path)}"`);
    }

    const { code } = await minify(source, {
      module: true,
      ecma: 2020,
      compress: { passes: 2, inline: false, hoist_funs: true, pure_getters: false },
      format: { quote_style: 2 },
    });
    if (!code) throw new Error(`Terser returned no code for ${name}`);

    const hash = createHash("sha256").update(code).digest("hex").slice(0, 8);
    const filename = name === ENTRY ? ENTRY : name.replace(/-[A-Z0-9]{8}\.js$/, `-${hash}.js`);
    names.set(path, filename);
    output.set(filename, code);
    return filename;
  }

  await emit(`${OUT_DIR}/${ENTRY}`);
  return output;
}

if (import.meta.main) {
  for (const [name, code] of await buildCdn()) await Bun.write(`${OUT_DIR}/${name}`, code);
}
