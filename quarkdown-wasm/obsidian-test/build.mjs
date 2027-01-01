// Bundles the plugin, the wasm engine and Quarkdown's page assets into one main.js.
// Usage: node build.mjs <engine dist folder> <out folder> <quarkdown-html build/install folder>
// ESBUILD may point at an installed esbuild when this folder has no node_modules.
const { build } = await import(process.env.ESBUILD ?? 'esbuild');
import { resolve, join, dirname } from 'node:path';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
const [dist, out, install] = process.argv.slice(2).map((p) => resolve(p));
if (!install) throw new Error('missing the quarkdown-html build/install folder argument');
// The preview frame has no base address, so Paged.js crashes on any relative url() in a stylesheet.
// Inline relative @imports, pack .woff2/.woff fonts as data URLs, and blank every other relative link (other font formats, missing files).
function selfContainedCss(file, seen = new Set()) {
  if (seen.has(file)) return '';
  seen.add(file);
  const dir = dirname(file);
  const local = (u) => !/^(data:|https?:|#)/.test(u);
  return readFileSync(file, 'utf8')
    .replace(/@import\s+(?:url\()?\s*["']?([^"')\s]+)["']?\s*\)?[^;]*;/g, (m, u) => local(u) ? selfContainedCss(join(dir, u.split('?')[0]), seen) : m)
    .replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/g, (m, _, u) => {
      if (!local(u)) return m;
      const path = join(dir, u.split(/[?#]/)[0]);
      const font = path.match(/\.(woff2?)$/)?.[1];
      if (font && existsSync(path)) return `url(data:font/${font};base64,${readFileSync(path).toString('base64')})`;
      return 'url(data:,)';
    });
}
// Text assets the page links to (theme CSS, runtime script, libraries), keyed by their path in the page.
// Mermaid is left out: it is large and the plugin turns it off. Only the themes the preview uses are kept (see themeCss in main.src.js).
const THEMES = ['theme/global.css', 'theme/layout/latex/latex.css', 'theme/color/paperwhite/paperwhite.css', 'theme/color/darko/darko.css'];
const assets = Object.fromEntries(readdirSync(install, { recursive: true })
  .map((p) => p.split('\\').join('/'))
  .filter((p) => /\.(css|js)$/.test(p) && !p.includes('mermaid') && (!p.startsWith('theme/') || THEMES.includes(p)) && statSync(join(install, p)).isFile())
  .map((p) => [p, p.endsWith('.css') ? selfContainedCss(join(install, p)) : readFileSync(join(install, p), 'utf8')]));
for (const [p, css] of Object.entries(assets)) {
  if (p.endsWith('.css') && /url\(\s*(?!["']?(?:data:|https?:|#))|@import\s+(?!(?:url\()?\s*["']?https?:)/.test(css)) throw new Error('relative link left in ' + p);
}
for (const must of ['script/quarkdown.min.js', ...THEMES]) {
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
