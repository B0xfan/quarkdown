// Quarkdown (test): a side pane that lays out the open note as a Quarkdown book, slides or plain page, updated as you type.
import { ItemView, MarkdownView, Plugin, debounce } from 'obsidian';
import { importObject } from 'QD_DIST/quarkdown-quarkdown-wasm.import-object.mjs';
import wasmBytes from 'QD_DIST/quarkdown-quarkdown-wasm.wasm';
import assets from 'qd-assets';

const VIEW = 'quarkdown-preview';
const LAYOUTS = [['paged', 'Book'], ['plain', 'Plain'], ['slides', 'Slides']];
const SIZES = [['', 'Note\'s size'], ['A5', 'A5'], ['A4', 'A4'], ['LETTER', 'Letter']];
// Quarkdown's default look (latex layout, paperwhite colours), as the CLI uses when a note sets no theme.
// shortcut: a note's own .theme is not read yet; expose it from the engine when themes matter.
const THEME_CSS = ['theme/global.css', 'theme/layout/latex/latex.css', 'theme/color/paperwhite/paperwhite.css']
  .map((p) => assets[p] ?? '').join('\n');

// Same options the generated loader uses; instantiated async because large sync compiles are blocked on the main thread.
async function loadEngine() {
  const { instance } = await WebAssembly.instantiate(wasmBytes, importObject, { builtins: ['js-string'], importedStringConstants: "'" });
  return instance.exports;
}

// Runs inside the preview frame: reports the page count once layout settles, keeps the scroll position across updates.
const FRAME_SCRIPT = `<script>(() => {
  const count = () => document.querySelectorAll('.pagedjs_page').length || document.querySelectorAll('.reveal .slides > section').length;
  let last = -1, same = 0, tries = 0;
  const t = setInterval(() => {
    const n = count();
    same = n === last ? same + 1 : 0; last = n;
    if ((same >= 3 && (n > 0 || tries > 10)) || ++tries > 60) {
      clearInterval(t);
      scrollTo(0, window.qdScroll || 0);
      parent.postMessage({ qd: 'ready', pages: n }, '*');
    }
  }, 150);
  addEventListener('scroll', () => parent.postMessage({ qd: 'scroll', y: scrollY }, '*'), { passive: true });
})();</script>`;

// Turns the engine's page into one self-contained document: linked scripts and styles are replaced by their bundled text.
function selfContained(page, scrollY) {
  const esc = (s) => s.replace(/<\/(script|style)/gi, '<\\/$1');
  return page
    .replace(/<link rel="stylesheet" href="\.\/([^"]+)">/g, (_, p) =>
      `<style>${esc(p === 'theme/theme.css' ? THEME_CSS : assets[p] ?? '')}</style>`)
    .replace(/<script src="\.\/([^"]+)"( defer(="true")?)?><\/script>/g, (_, p) => {
      if (!(p in assets)) console.warn('Quarkdown (test): not bundled, skipped', p);
      return `<script>${esc(assets[p] ?? '')}</script>`;
    })
    .replace('capabilities.mermaid = true;', '')
    .replace('</body>', `<script>window.qdScroll = ${scrollY | 0}</script>${FRAME_SCRIPT}</body>`);
}

class PreviewView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.layout = 'paged';
    this.size = '';
    this.scrollY = 0;
    this.file = null;
    this.render = debounce(() => this.update(), 500, true);
  }
  getViewType() { return VIEW; }
  getDisplayText() { return 'Book preview'; }
  getIcon() { return 'book-open'; }

  async onOpen() {
    const root = this.contentEl;
    root.empty();
    root.addClass('qd-pane');
    const bar = root.createDiv('qd-bar');
    const seg = bar.createDiv('qd-seg');
    for (const [id, label] of LAYOUTS) {
      const b = seg.createEl('button', { text: label, cls: id === this.layout ? 'is-on' : '' });
      b.onclick = () => {
        this.layout = id;
        seg.querySelectorAll('button').forEach((x) => x.toggleClass('is-on', x === b));
        this.scrollY = 0;
        this.update();
      };
    }
    const sel = bar.createEl('select', { cls: 'dropdown', attr: { 'aria-label': 'Page size' } });
    for (const [id, label] of SIZES) sel.createEl('option', { text: label, value: id });
    sel.onchange = () => { this.size = sel.value; this.update(); };
    const pdf = bar.createEl('button', { text: 'Export PDF', cls: 'mod-cta' });
    pdf.onclick = () => this.frame?.contentWindow?.print();
    this.stage = root.createDiv('qd-stage');
    this.foot = root.createDiv({ cls: 'qd-foot', text: 'Open a note to see it laid out.' });

    this.registerDomEvent(window, 'message', (e) => {
      if (e.data?.qd === 'scroll' && e.source === this.frame?.contentWindow) this.scrollY = e.data.y;
      if (e.data?.qd === 'ready' && e.source === this.pending?.contentWindow) this.swap(e.data.pages);
    });
    this.registerEvent(this.app.workspace.on('active-leaf-change', () => this.follow()));
    this.registerEvent(this.app.workspace.on('editor-change', (_, info) => { if (info.file === this.file) this.render(); }));
    this.registerEvent(this.app.vault.on('modify', (f) => { if (f === this.file) this.render(); }));
    this.follow();
  }

  // Tracks the most recently active note; clicking into this pane keeps the last one.
  follow() {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view?.file || view.file === this.file) return;
    this.file = view.file;
    this.scrollY = 0;
    this.update();
  }

  async source() {
    const open = this.app.workspace.getLeavesOfType('markdown').map((l) => l.view).find((v) => v.file === this.file);
    return open ? open.editor.getValue() : this.app.vault.cachedRead(this.file);
  }

  async update() {
    if (!this.file) return;
    const started = performance.now();
    let page;
    try {
      const { compilePage } = await this.plugin.engine;
      page = compilePage(await this.source(), this.layout, this.size);
    } catch (err) {
      this.foot.setText(`Could not lay out this note: ${err?.message ?? err}`);
      return;
    }
    this.compileMs = Math.round(performance.now() - started);
    // Lay out in a hidden frame and swap it in when ready, so the pane never flashes blank while typing.
    this.pending?.remove();
    const frame = this.stage.createEl('iframe', { cls: 'qd-frame is-pending', attr: { sandbox: 'allow-scripts allow-modals', title: 'Book preview' } });
    frame.srcdoc = selfContained(page, this.scrollY);
    this.pending = frame;
    clearTimeout(this.fallback);
    this.fallback = setTimeout(() => this.pending === frame && this.swap(0), 10000);
  }

  swap(pages) {
    clearTimeout(this.fallback);
    const frame = this.pending;
    if (!frame) return;
    this.frame?.remove();
    frame.removeClass('is-pending');
    this.frame = frame;
    this.pending = null;
    const what = this.layout === 'slides' ? 'slides' : 'pages';
    this.foot.setText(`${this.file.basename}${pages ? ` · ${pages} ${what}` : ''} · updated as you type (compiled in ${this.compileMs} ms)`);
  }
}

module.exports = class QuarkdownTest extends Plugin {
  onload() {
    this.engine = loadEngine();
    this.engine.catch((err) => console.error('Quarkdown (test): engine failed to load', err));
    this.registerView(VIEW, (leaf) => new PreviewView(leaf, this));
    this.addRibbonIcon('book-open', 'Toggle book preview', () => this.toggle());
    // Default Cmd/Ctrl+Shift+B; changeable in Settings > Hotkeys.
    this.addCommand({ id: 'toggle-book-preview', name: 'Toggle book preview', hotkeys: [{ modifiers: ['Mod', 'Shift'], key: 'B' }], callback: () => this.toggle() });
  }

  // Opens the preview beside the current note, or closes it when it is already open.
  async toggle() {
    const open = this.app.workspace.getLeavesOfType(VIEW);
    if (open.length) return open.forEach((l) => l.detach());
    const file = this.app.workspace.getActiveViewOfType(MarkdownView)?.file;
    const leaf = this.app.workspace.getLeaf('split', 'vertical');
    await leaf.setViewState({ type: VIEW, active: false });
    // The new pane may already be the active leaf, so hand it the note that was open.
    if (file && leaf.view instanceof PreviewView && !leaf.view.file) { leaf.view.file = file; leaf.view.update(); }
  }
};
