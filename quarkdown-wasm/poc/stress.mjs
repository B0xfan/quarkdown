// Compiles every top-level wiki page with the web build; reports pass/fail and time.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const dist = process.argv[2], docs = process.argv[3];
const mod = await import(join(process.cwd(), dist, 'quarkdown-quarkdown-wasm.mjs'));
let ok = 0, fail = 0, errKinds = {}, total = 0, t0 = performance.now(), biggest = 0;
for (const f of readdirSync(docs).filter(f => f.endsWith('.qd'))) {
  const src = readFileSync(join(docs, f), 'utf8');
  try {
    const s = performance.now();
    const html = mod.compile(src);
    biggest = Math.max(biggest, performance.now() - s);
    if (html.length > 0) ok++; else { fail++; errKinds['empty output'] = (errKinds['empty output'] || 0) + 1; }
    total += html.length;
  } catch (e) {
    fail++;
    const k = String(e?.message ?? e).split('\n')[0].slice(0, 110);
    errKinds[k] = (errKinds[k] || []).concat(f);
  }
}
console.log(`pages ok ${ok}, failed ${fail}, total ${Math.round(performance.now() - t0)} ms, slowest page ${Math.round(biggest)} ms`);
for (const [k, v] of Object.entries(errKinds)) console.log('-', k, '=>', Array.isArray(v) ? v.join(', ') : v);
