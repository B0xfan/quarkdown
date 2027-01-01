// Quarkdown (test): renders ```quarkdown code blocks with the Quarkdown engine compiled to WebAssembly.
import { Plugin, sanitizeHTMLToDom } from 'obsidian';
import { importObject } from 'QD_DIST/quarkdown-quarkdown-wasm.import-object.mjs';
import wasmBytes from 'QD_DIST/quarkdown-quarkdown-wasm.wasm';

// Same options the generated loader uses; instantiated async because large sync compiles are blocked on the main thread.
async function loadEngine() {
  const { instance } = await WebAssembly.instantiate(wasmBytes, importObject, { builtins: ['js-string'], importedStringConstants: "'" });
  return instance.exports;
}

module.exports = class QuarkdownTest extends Plugin {
  onload() {
    const started = performance.now();
    this.engine = loadEngine().then((e) => {
      this.loadMs = Math.round(performance.now() - started);
      return e;
    });
    this.engine.catch((err) => console.error('Quarkdown (test): engine failed to load', err));
    this.registerMarkdownCodeBlockProcessor('quarkdown', async (source, el) => {
      el.addClass('quarkdown-test');
      try {
        const { compile } = await this.engine;
        const t = performance.now();
        const html = compile(source);
        el.appendChild(sanitizeHTMLToDom(html));
        el.createDiv({ cls: 'quarkdown-test-footer', text: `Quarkdown (test): compiled in ${Math.round(performance.now() - t)} ms, engine loaded in ${this.loadMs} ms` });
      } catch (err) {
        el.createDiv({ cls: 'quarkdown-test-error', text: `Quarkdown (test) could not compile this block: ${err?.message ?? err}` });
      }
    });
  }
};
