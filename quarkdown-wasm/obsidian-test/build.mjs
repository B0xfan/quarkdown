// Bundles the plugin, the wasm engine and Quarkdown's page assets into one main.js.
// Usage: node build.mjs <engine dist folder> <out folder> <quarkdown-html build/install folder>
// ESBUILD may point at an installed esbuild when this folder has no node_modules.
const { build } = await import(process.env.ESBUILD ?? 'esbuild');
import { resolve, join } from 'node:path';
import { copyFileSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
const [dist, out, install] = process.argv.slice(2).map((p) => resolve(p));
if (!install) throw new Error('missing the quarkdown-html build/install folder argument');
// Text assets the page links to (theme CSS, runtime script, libraries), keyed by their path in the page.
// Mermaid is left out: it is large and the plugin turns it off.
const assets = Object.fromEntries(readdirSync(install, { recursive: true })
  .filter((p) => /\.(css|js)$/.test(p) && !p.includes('mermaid'))
  .map((p) => [p.split('\\').join('/'), readFileSync(join(install, p), 'utf8')]));
for (const must of ['script/quarkdown.min.js', 'theme/global.css', 'theme/layout/latex/latex.css', 'theme/color/paperwhite/paperwhite.css']) {
  if (!(must in assets)) throw new Error('asset missing: ' + must);
}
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
    name: 'qd-assets',
    setup(b) {
      b.onResolve({ filter: /^qd-assets$/ }, () => ({ path: 'qd-assets', namespace: 'qd-assets' }));
      b.onLoad({ filter: /.*/, namespace: 'qd-assets' }, () => ({ contents: JSON.stringify(assets), loader: 'json' }));
    },
  }, {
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
