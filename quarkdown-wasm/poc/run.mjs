// Loads the compiled web build, compiles sample.qd, prints timing and the HTML.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const dist = process.argv[2];
const entry = readdirSync(dist).find(f => f.endsWith('.mjs') && !f.includes('uninstantiated'));
const t0 = performance.now();
const mod = await import(join(process.cwd(), dist, entry));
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
