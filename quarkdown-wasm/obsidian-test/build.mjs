// Bundles the plugin and the wasm engine into one main.js. Usage: node build.mjs <engine dist folder> <out folder>
// ESBUILD may point at an installed esbuild when this folder has no node_modules.
const { build } = await import(process.env.ESBUILD ?? 'esbuild');
import { resolve, join } from 'node:path';
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
const [dist, out] = process.argv.slice(2).map((p) => resolve(p));
const here = new URL('.', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
await build({
  entryPoints: [join(here, 'main.src.js')],
  outfile: join(out, 'main.js'),
  bundle: true, format: 'cjs', platform: 'browser', target: 'es2022', minify: true,
  external: ['obsidian'],
  loader: { '.wasm': 'binary' },
  alias: { QD_DIST: dist, 'hayagriva-wasm': join(here, 'hayagriva-stub.js') },
  nodePaths: [join(dist, 'node_modules')],
  logLevel: 'warning',
  plugins: [{
    // The engine only uses its in-memory file system, so drop kotlinx-io's Node module loads (they need top-level await and do not exist on mobile).
    name: 'no-node-modules',
    setup(b) {
      b.onLoad({ filter: /import-object\.mjs$/ }, async ({ path }) => {
        const src = readFileSync(path, 'utf8');
        const contents = src.replace(/\(\(typeof process !== 'undefined'\) && \(process\.release\.name === 'node'\)\) \? await import\([^)]*'node:[a-z]+'\) : null/g, 'null');
        if (contents.includes('await import')) throw new Error('unexpected top-level import left in ' + path);
        return { contents, loader: 'js' };
      });
    },
  }],
});
for (const f of ['manifest.json', 'styles.css']) copyFileSync(join(here, f), join(out, f));
