// Compiles every top-level wiki page with the web build; reports pass/fail and time. Exits 1 if any page fails.
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
const dist = process.argv[2], docs = process.argv[3];
const entry = JSON.parse(readFileSync(join(dist, 'package.json'), 'utf8')).main;
const mod = await import(resolve(dist, entry));
// The docs build prepends _setup.qd (shared helper functions) to every page; do the same.
const setup = readFileSync(join(docs, '_setup.qd'), 'utf8') + '\n\n';
let ok = 0, withErrors = 0, fail = 0, errKinds = {}, t0 = performance.now(), slowest = 0;
for (const f of readdirSync(docs).filter(f => f.endsWith('.qd') && f !== '_setup.qd')) {
  const src = setup + readFileSync(join(docs, f), 'utf8');
  let kind = null;
  try {
    const s = performance.now();
    const html = mod.compile(src);
    slowest = Math.max(slowest, performance.now() - s);
    if (html.length === 0) kind = 'empty output';
    else if (html.includes('class="box error"')) withErrors++;
  } catch (e) {
    kind = String(e?.message ?? e).split('\n')[0].slice(0, 110);
  }
  if (kind === null) ok++; else { fail++; (errKinds[kind] ??= []).push(f); }
}
// Inline error boxes here are mostly files the in-memory test cannot supply (images, CSS, includes).
console.log(`pages ok ${ok} (${withErrors} with inline error boxes), failed ${fail}, total ${Math.round(performance.now() - t0)} ms, slowest page ${Math.round(slowest)} ms`);
for (const [k, v] of Object.entries(errKinds)) console.log('-', k, '=>', v.join(', '));
if (fail > 0 || ok === 0) process.exitCode = 1;
