// Quarkdown (test): a side pane that lays out the open note as a Quarkdown book, slides or plain page, updated as you type.
import { ItemView, MarkdownView, Modal, Plugin, debounce, getFrontMatterInfo } from 'obsidian';
import { importObject } from 'QD_DIST/quarkdown-quarkdown-wasm.import-object.mjs';
import wasmBytes from 'QD_DIST/quarkdown-quarkdown-wasm.wasm';
import assets from 'qd-assets';
import CODES from './codes.js';

const VIEW = 'quarkdown-preview';
const LAYOUTS = [['paged', 'Book'], ['plain', 'Plain'], ['slides', 'Slides']];
const SIZES = [['', 'Note\'s size'], ['A5', 'A5'], ['A4', 'A4'], ['LETTER', 'Letter']];
// Quarkdown's default look (latex layout, paperwhite colours), as the CLI uses when a note sets no theme.
// In dark Obsidian the screen uses Quarkdown's darko colours and print (Export PDF) keeps paperwhite. Paged.js drops screen-only
// blocks and applies print-only ones everywhere, so both blocks carry its pagedjs-ignore marker and the browser picks by media.
// shortcut: a note's own .theme is not read yet; expose it from the engine when themes matter.
const css = (p) => assets[p] ?? '';
const themeCss = (dark) => css('theme/global.css') + css('theme/layout/latex/latex.css') + (dark
  ? `@media screen, pagedjs-ignore {${css('theme/color/darko/darko.css')}body.quarkdown-paged{background-color:#18191b}}@media not screen, pagedjs-ignore {${css('theme/color/paperwhite/paperwhite.css')}}`
  : css('theme/color/paperwhite/paperwhite.css'));

// Same options the generated loader uses; instantiated async because large sync compiles are blocked on the main thread.
async function loadEngine() {
  const { instance } = await WebAssembly.instantiate(wasmBytes, importObject, { builtins: ['js-string'], importedStringConstants: "'" });
  return instance.exports;
}

// Runs inside the preview frame: reports the page count once layout is done, keeps the scroll position across updates.
const FRAME_SCRIPT = `<script>(() => {
  const count = () => document.querySelectorAll('.pagedjs_page').length || document.querySelectorAll('.reveal .slides > section').length;
  // Book pages wider than the pane are centred, which cuts off their left side; shrink them to fit instead. Print gets full size.
  const fit = () => {
    const pages = document.querySelector('.pagedjs_pages'), page = document.querySelector('.pagedjs_page');
    if (!pages || !page) return;
    pages.style.zoom = '';
    const z = Math.min(1, (innerWidth - 24) / page.offsetWidth);
    pages.style.zoom = z < 1 ? String(z) : '';
  };
  // The parent cannot reach into this walled-off frame, so Export PDF asks it to print itself.
  addEventListener('message', (e) => { if (e.source === parent && e.data?.qd === 'print') print(); });
  // Links would load the website in place of the book: web links open in the browser, in-page links scroll, others do nothing.
  addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href]');
    if (!a || a.getAttribute('href').startsWith('#')) return;
    e.preventDefault();
    if (/^https?:/i.test(a.href)) parent.postMessage({ qd: 'open', url: a.href }, '*');
  });
  addEventListener('beforeprint', () => { const p = document.querySelector('.pagedjs_pages'); if (p) p.style.zoom = ''; });
  addEventListener('afterprint', fit);
  let last = -1, same = 0, tries = 0;
  const t = setInterval(() => {
    const n = count();
    same = n === last ? same + 1 : 0; last = n;
    // Books wait for isReady(), the engine's own done signal (its PDF export waits on it), because page splitting can pause long
    // enough to fake a steady count. Slides and plain pages use the steady count (isReady stayed false for slides in the hidden test).
    const book = document.body.classList.contains('quarkdown-paged') && window.isReady;
    const done = book ? window.isReady() && same >= 1 : same >= 3 && (n > 0 || tries > 10);
    if (done || ++tries > (book ? 600 : 60)) {
      clearInterval(t);
      fit();
      addEventListener('resize', fit);
      scrollTo(0, window.qdScroll || 0);
      parent.postMessage({ qd: 'ready', pages: n }, '*');
    }
  }, 150);
  addEventListener('scroll', () => parent.postMessage({ qd: 'scroll', y: scrollY }, '*'), { passive: true });
})();</script>`;

// Turns the engine's page into one self-contained document: linked scripts and styles are replaced by their bundled text.
// Only the engine's own scripts get the nonce: those in the head before the sidebar template (which holds rendered headings),
// and its slides settings script, matched only in its fixed shape. Script a note writes never runs.
function selfContained(page, scrollY, dark) {
  const esc = (s) => s.replace(/<\/(script|style)/gi, '<\\/$1');
  const nonce = crypto.randomUUID().replace(/-/g, '');
  const csp = `default-src 'none'; script-src 'nonce-${nonce}' 'strict-dynamic'; style-src 'unsafe-inline' https:; font-src data: https:; img-src data: blob: https: http:; connect-src https:; frame-src https:; media-src data: blob: https:`;
  if (!/<body[\s>]/.test(page)) throw new Error('the engine returned a page without a body');
  const cut = page.search(/<template[\s>]|<body[\s>]/);
  // The engine's one inline <style> holds a note's font names unescaped; a "</style" in one must not close it and let script in.
  // CSS has no use for "<" there, so each becomes its CSS escape.
  let top = page.slice(0, cut);
  const s = top.indexOf('<style>') + 7, e = top.lastIndexOf('</style>');
  if (s > 6 && e > s) top = top.slice(0, s) + top.slice(s, e).replace(/</g, '\\3c ') + top.slice(e);
  // Nonce the engine's own tags first, then inline the bundled text, so library code is never rewritten.
  const head = top
    .replace('capabilities.mermaid = true;', '')
    .replace(/<script(?=[\s>])/g, `<script nonce="${nonce}"`)
    .replace(/<head>/, `<head><meta http-equiv="Content-Security-Policy" content="${csp}">`)
    .replace(/<link href="\.\/([^"]+)" rel="stylesheet">/g, (_, p) =>
      `<style>${esc(p === 'theme/theme.css' ? themeCss(dark) : assets[p] ?? '')}</style>`)
    .replace(/<script nonce="\w+" src="\.\/([^"]+)"( defer(="true")?)?><\/script>/g, (_, p) => {
      if (!(p in assets)) console.warn('Quarkdown (test): not bundled, skipped', p);
      return `<script nonce="${nonce}">${esc(assets[p] ?? '')}</script>`;
    });
  return head + page.slice(cut)
    .replace(/<script([^>]*)>(window\.slidesConfig = \{(?:\w+: (?:true|false|'[\w-]+'),)*\};)<\/script>/, `<script nonce="${nonce}"$1>$2</script>`)
    .replace('</body>', `<script nonce="${nonce}">window.qdScroll = ${scrollY | 0}</script>${FRAME_SCRIPT.replace('<script>', `<script nonce="${nonce}">`)}</body>`);
}

// True when the engine's page has something to see: text, a picture, table, rule, checkbox or styled box. Parsing never runs the page's scripts.
function hasContent(page) {
  const body = new DOMParser().parseFromString(page, 'text/html').body;
  body.querySelectorAll('script, template, style').forEach((e) => e.remove());
  return !!(body.textContent.trim() || body.querySelector('img, svg, video, canvas, iframe, table, hr, input, [style]'));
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
    this.foot = bar.createDiv({ cls: 'qd-foot', text: 'Open a note to see it laid out.' });
    const sel = bar.createEl('select', { cls: 'dropdown', attr: { 'aria-label': 'Page size' } });
    for (const [id, label] of SIZES) sel.createEl('option', { text: label, value: id });
    sel.onchange = () => { this.size = sel.value; this.update(); };
    const pdf = bar.createEl('button', { text: 'Export PDF', cls: 'mod-cta' });
    pdf.onclick = () => this.frame?.contentWindow?.postMessage({ qd: 'print' }, '*');
    this.stage = root.createDiv('qd-stage');
    this.blank = this.stage.createDiv('qd-blank');
    this.blank.hide();

    this.registerDomEvent(window, 'message', (e) => {
      if (e.data?.qd === 'scroll' && e.source === this.frame?.contentWindow) this.scrollY = e.data.y;
      if (e.data?.qd === 'ready' && e.source === this.pending?.contentWindow) this.swap(e.data.pages);
      // A long book finishes after the 10 s fallback showed it; correct the page count then.
      else if (e.data?.qd === 'ready' && e.source === this.frame?.contentWindow) this.counted(e.data.pages);
      if (e.data?.qd === 'open' && e.source === this.frame?.contentWindow && /^https?:/i.test(e.data.url)) window.open(e.data.url);
    });
    this.registerEvent(this.app.workspace.on('active-leaf-change', () => this.follow()));
    this.registerEvent(this.app.workspace.on('file-open', () => this.follow()));
    this.registerEvent(this.app.workspace.on('editor-change', (_, info) => { if (info.file === this.file) this.render(); }));
    this.registerEvent(this.app.vault.on('modify', (f) => { if (f === this.file) this.render(); }));
    // Switching Obsidian between light and dark redraws the preview in the matching colours.
    this.registerEvent(this.app.workspace.on('css-change', () => { if (this.dark !== document.body.hasClass('theme-dark')) this.update(); }));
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
    const started = performance.now(), seq = this.seq = (this.seq ?? 0) + 1;
    let page;
    try {
      const { compilePage } = await this.plugin.engine;
      // The note's properties are Obsidian's, not the book's; a note with nothing else gets a message, not a blank white page.
      const note = await this.source();
      if (seq !== this.seq) return; // a newer update (another note, newer text) started while this one waited
      const fm = getFrontMatterInfo(note);
      const src = fm.exists ? note.slice(fm.contentStart) : note;
      if (!src.trim()) return this.nothing('This note is empty.', 'Empty note');
      page = compilePage(src, this.layout, this.size);
      // A note of only setting codes (title, author, page size) lays out as blank white pages; say why instead.
      if (!hasContent(page)) return this.nothing('Nothing prints yet. Codes like Title and Author only set the book\'s details. Add some text, or the Cover page code from the codes window.', 'Nothing to print');
      this.blank.hide();
      // Nothing is on screen yet (first view, or after a message), so say it is coming rather than show an empty pane.
      if (!this.frame) this.status('Laying out…');
    } catch (err) {
      // An older layout still in progress must not replace the error with stale pages.
      clearTimeout(this.fallback);
      this.pending?.remove();
      this.pending = null;
      this.blank.hide();
      this.status(`Could not lay out this note: ${err?.message ?? err}`);
      return;
    }
    this.compileMs = Math.round(performance.now() - started);
    // Lay out in a hidden frame and swap it in when ready, so the pane never flashes blank while typing.
    this.pending?.remove();
    const frame = this.stage.createEl('iframe', { cls: 'qd-frame is-pending', attr: { sandbox: 'allow-scripts allow-modals', title: 'Book preview' } });
    this.dark = document.body.hasClass('theme-dark');
    frame.srcdoc = selfContained(page, this.scrollY, this.dark);
    this.pending = frame;
    clearTimeout(this.fallback);
    this.fallback = setTimeout(() => this.pending === frame && this.swap(0), 10000);
  }

  // Shows a message in place of the preview.
  nothing(message, status) {
    clearTimeout(this.fallback);
    this.pending?.remove();
    this.frame?.remove();
    this.pending = this.frame = null;
    this.blank.setText(message);
    this.blank.show();
    this.status(status);
  }

  swap(pages) {
    clearTimeout(this.fallback);
    const frame = this.pending;
    if (!frame) return;
    this.frame?.remove();
    frame.removeClass('is-pending');
    this.frame = frame;
    this.pending = null;
    this.counted(pages);
  }

  counted(pages) {
    const what = (this.layout === 'slides' ? 'slide' : 'page') + (pages === 1 ? '' : 's');
    this.status(`${pages ? `${pages} ${what} · ` : ''}updated as you type`, `${this.file.basename} · compiled in ${this.compileMs} ms`);
  }

  // The status line is one line in the top bar; hovering shows the full text.
  status(text, hover = text) {
    this.foot.setText(text);
    this.foot.setAttr('title', hover);
  }
}

// The style codes window: search or browse common Quarkdown codes; picking one inserts it at the cursor and keeps the window open.
const ALL_CODES = CODES.flatMap(([cat, items]) => items.map(([name, desc, code, tag, inline]) => ({ cat, name, desc, code, tag, inline })));

class CodesModal extends Modal {
  constructor(app, editor) {
    super(app);
    this.editor = editor;
    this.cat = CODES[0][0];
    this.sel = 0;
    this.shown = [];
  }

  onOpen() {
    this.modalEl.addClass('qd-codes');
    const head = this.contentEl.createDiv('qd-codes-head');
    head.createEl('h2', { text: 'Quarkdown codes' });
    this.q = head.createEl('input', { type: 'search', attr: { placeholder: 'Search, e.g. page number, footnote, two columns', 'aria-label': 'Search codes' } });
    const body = this.contentEl.createDiv('qd-codes-body');
    this.cats = body.createDiv('qd-codes-cats');
    this.list = body.createDiv('qd-codes-list');
    const foot = this.contentEl.createDiv('qd-codes-foot');
    for (const [keys, what] of [[['↑', '↓'], 'move'], [['Enter'], 'insert at cursor'], [['Esc'], 'close']]) {
      const s = foot.createSpan();
      keys.forEach((k) => { s.createEl('kbd', { text: k }); s.appendText(' '); });
      s.appendText(what);
    }
    foot.createSpan({ text: 'Shortcut can be changed in Settings › Hotkeys' });

    this.q.addEventListener('input', () => { this.sel = 0; this.draw(); this.list.scrollTop = 0; });
    this.scope.register([], 'ArrowDown', () => this.move(1));
    this.scope.register([], 'ArrowUp', () => this.move(-1));
    // A focused topic or Insert button handles its own Enter.
    this.scope.register([], 'Enter', () => { if (document.activeElement?.tagName === 'BUTTON') return; this.insert(this.sel); return false; });
    this.draw();
    this.q.focus();
  }

  move(by) {
    this.sel = Math.max(0, Math.min(this.shown.length - 1, this.sel + by));
    this.draw();
    this.list.querySelector('.is-selected')?.scrollIntoView({ block: 'nearest' });
    return false;
  }

  draw() {
    const q = this.q.value.trim().toLowerCase();
    this.shown = ALL_CODES.filter((i) => q ? `${i.name} ${i.desc} ${i.code}`.toLowerCase().includes(q) : i.cat === this.cat);
    this.sel = Math.min(this.sel, Math.max(this.shown.length - 1, 0));
    this.cats.empty();
    for (const [cat, items] of CODES) {
      const b = this.cats.createEl('button', { cls: !q && cat === this.cat ? 'is-active' : '' });
      b.createSpan({ text: cat });
      b.createEl('small', { text: String(q ? this.shown.filter((i) => i.cat === cat).length : items.length) });
      b.onclick = () => { this.cat = cat; this.q.value = ''; this.sel = 0; this.draw(); this.list.scrollTop = 0; };
    }
    const top = this.list.scrollTop;
    this.list.empty();
    if (!this.shown.length) this.list.createDiv({ cls: 'qd-codes-empty', text: 'No codes match. Try another word.' });
    this.shown.forEach((i, n) => {
      const row = this.list.createDiv({ cls: `qd-code${n === this.sel ? ' is-selected' : ''}${i === this.added ? ' is-added' : ''}` });
      const name = row.createEl('b', { text: i.name });
      if (i.tag) name.createSpan({ cls: 'qd-code-tag', text: i.tag });
      row.createEl('button', { cls: 'qd-code-insert', text: i === this.added ? 'Added ✓' : 'Insert' });
      if (i.desc) row.createEl('p', { text: i.desc });
      row.createEl('pre', { text: i.code });
      row.onclick = (e) => { if (e.detail > 1 || !getSelection().isCollapsed) return; this.sel = n; this.insert(n); };
    });
    this.list.scrollTop = top;
  }

  // Puts the code at the cursor (selected text is kept) and leaves the cursor after it. Block codes go on their own lines,
  // with the blank lines Quarkdown needs around blocks such as <<<, and never inside the note's properties.
  insert(n) {
    const item = this.shown[n];
    if (!item) return;
    const ed = this.editor;
    let at = ed.getCursor('to');
    let text = item.code;
    const end = ed.getLine(0) === '---' ? [...Array(ed.lineCount()).keys()].find((l) => l > 0 && ed.getLine(l) === '---') : undefined;
    if (end !== undefined && at.line <= end) at = end + 1 < ed.lineCount() ? { line: end + 1, ch: 0 } : { line: end, ch: 3 };
    if (item.inline && at.ch === 3 && at.line === end) text = `\n${text}`;
    if (!item.inline) {
      const prevBlank = at.line === 0 || ed.getLine(at.line - 1).trim() === '';
      text = `${at.ch > 0 ? '\n\n' : prevBlank ? '' : '\n'}${text}\n\n`;
    }
    ed.replaceRange(text, at);
    ed.setCursor(ed.offsetToPos(ed.posToOffset(at) + text.length));
    // The window covers the note, so the button itself confirms the insert.
    this.added = item;
    this.draw();
    clearTimeout(this.addedTimer);
    // Only the label changes back, so a selection or focused button in the window is not disturbed.
    this.addedTimer = setTimeout(() => {
      this.added = null;
      const row = this.list.querySelector('.is-added');
      row?.removeClass('is-added');
      row?.querySelector('.qd-code-insert')?.setText('Insert');
    }, 2500);
  }

  onClose() { clearTimeout(this.addedTimer); }
}

module.exports = class QuarkdownTest extends Plugin {
  onload() {
    this.engine = loadEngine();
    this.engine.catch((err) => console.error('Quarkdown (test): engine failed to load', err));
    this.registerView(VIEW, (leaf) => new PreviewView(leaf, this));
    this.addRibbonIcon('book-open', 'Toggle book preview', () => this.toggle());
    // Default hotkeys Cmd/Ctrl+Shift+K and Cmd/Ctrl+Shift+B; changeable in Settings > Hotkeys.
    this.addCommand({ id: 'open-style-codes', name: 'Insert a style code', hotkeys: [{ modifiers: ['Mod', 'Shift'], key: 'K' }], editorCallback: (editor) => new CodesModal(this.app, editor).open() });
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
