// Loads the compiled web build, compiles sample.qd, prints timing and the HTML.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const dist = process.argv[2];
const entry = JSON.parse(readFileSync(join(dist, 'package.json'), 'utf8')).main;
const t0 = performance.now();
const mod = await import(resolve(dist, entry));
const t1 = performance.now();
const source = readFileSync(new URL('./sample.qd', import.meta.url), 'utf8');
const html = mod.compile(source);
const t2 = performance.now();
mod.compile(source);
const t3 = performance.now();
writeFileSync('poc-output.html', html);
console.log(`load ${Math.round(t1 - t0)} ms | first compile ${Math.round(t2 - t1)} ms | second compile ${Math.round(t3 - t2)} ms`);
console.log(html);
for (const must of ['<h1', 'Hi John', 'two plus three is 5', 'Item 3', 'Functions and conditions work', '<table']) {
  if (!html.includes(must)) { console.error('MISSING: ' + must); process.exitCode = 1; }
}
// Endless recursion must become an inline error box, not crash the whole compile.
const rec = mod.compile('.function {loop}\n    n:\n    .loop {.n}\n\nbefore\n\n.loop {1}\n\nafter');
if (!rec.includes('class="box error"') || !rec.includes('after')) { console.error('RECURSION not contained'); process.exitCode = 1; }
// A system font name is left to the browser instead of failing as a missing file.
if (mod.compile('.font {Arial}\n\nHello').includes('class="box error"')) { console.error('SYSTEM FONT failed'); process.exitCode = 1; }
// Full page: the caller's type and page size override the document's (the sample declares plain).
const page = mod.compilePage(source, 'paged', '');
writeFileSync('poc-page.html', page);
for (const must of ['new PagedDocument()', 'pagedjs/paged.polyfill.js', 'theme/theme.css', 'Hi John']) {
  if (!page.includes(must)) { console.error('PAGE MISSING: ' + must); process.exitCode = 1; }
}
if (!mod.compilePage('.doctype {plain}\n\nHello', 'slides', '').includes('new SlidesDocument()')) { console.error('FORCED TYPE ignored'); process.exitCode = 1; }
if (!mod.compilePage('Hello', '', '').includes('new PagedDocument()')) { console.error('DEFAULT not paged'); process.exitCode = 1; }
if (!mod.compilePage('Hello', '', 'A5').includes('148')) { console.error('PAGE SIZE ignored'); process.exitCode = 1; }
