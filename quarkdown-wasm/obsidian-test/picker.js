// Style shortcuts: Ctrl+T (text), Ctrl+L (layout), Ctrl+D (document), or a dot on an empty line, open a list of settings in plain
// words; picking one and then its value writes or updates the matching Quarkdown code line, so nothing has to be looked up.
import { EditorSuggest, SuggestModal } from 'obsidian';

const FONTS = ['Lora', 'Merriweather', 'EB Garamond', 'Libre Baskerville', 'Crimson Pro', 'Source Serif 4', 'Playfair Display',
  'Inter', 'Poppins', 'Open Sans', 'Roboto', 'Lato', 'Montserrat', 'Nunito'];
// Quarkdown's own heading sizes (h1 2.5em, h2 1.7em, h3 1.4em) times a factor; a .css rule overrides them (checked in the preview).
const HEADINGS = [['Smaller', 0.8], ['Normal', 1], ['Larger', 1.2], ['Much larger', 1.45]];
const MARGINS = [['Narrow', '1.5cm'], ['Normal', '2cm'], ['Wide', '2.5cm']];
const NUMBERS = [['Bottom center', 'bottomcenter'], ['Bottom outside corner', 'bottomoutsidecorner'], ['None', '']];
const CSS_MARK = '    /* Heading size: ';
const slug = (n) => n.toLowerCase().replace(' ', '-');
// The .css block whose first inner line is this list's mark.
const OUR_CSS = (ed) => ({ test: (s, l) => /^\.css\s*$/.test(s) && l + 1 < ed.lineCount() && ed.getLine(l + 1).startsWith(CSS_MARK) });
const COVER = '.center {.text {.docname} size:{huge}}\n\n.center {.docauthor}';

// Puts a code at the cursor (selected text is kept) and leaves the cursor after it. Block codes go on their own lines,
// with the blank lines Quarkdown needs around blocks such as <<<, and never inside the note's properties.
export function insertCode(ed, code, inline) {
  let at = ed.getCursor('to');
  let text = code;
  const end = propsEnd(ed);
  if (end >= 0 && at.line <= end) at = end + 1 < ed.lineCount() ? { line: end + 1, ch: 0 } : { line: end, ch: 3 };
  if (inline && at.ch === 3 && at.line === end) text = `\n${text}`;
  if (!inline) {
    const prevBlank = at.line === 0 || ed.getLine(at.line - 1).trim() === '';
    text = `${at.ch > 0 ? '\n\n' : prevBlank ? '' : '\n'}${text}\n\n`;
  }
  ed.replaceRange(text, at);
  ed.setCursor(ed.offsetToPos(ed.posToOffset(at) + text.length));
}

// Last line of the note's properties block, or -1.
function propsEnd(ed) {
  if (ed.getLine(0) !== '---') return -1;
  for (let l = 1; l < ed.lineCount(); l++) if (ed.getLine(l) === '---') return l;
  return -1;
}

const SETTING = /^\.(doc\w+|font|pageformat|pagemargin|css|theme|autopagebreak|numbering)\b/;
const indented = (s) => /^( {4}|\t)/.test(s);
const blockEnd = (ed, l) => { let e = l; while (e + 1 < ed.lineCount() && indented(ed.getLine(e + 1))) e++; return e; };
// First line matching re, skipping examples inside ``` or ~~~ code blocks.
function find(ed, re) {
  let fence = false;
  for (let l = propsEnd(ed) + 1; l < ed.lineCount(); l++) {
    const s = ed.getLine(l);
    if (/^\s*(```|~~~)/.test(s)) fence = !fence;
    else if (!fence && re.test(s, l)) return l;
  }
  return -1;
}
// New setting lines go after the settings at the top of the note (Title must come before a Cover page that prints it).
function headerEnd(ed) {
  let at = propsEnd(ed) + 1;
  for (let l = at; l < ed.lineCount(); l++) {
    const s = ed.getLine(l);
    // A setting's indented lines (such as the page number line) belong to it.
    if (SETTING.test(s) || (indented(s) && at > propsEnd(ed) + 1)) at = l + 1;
    else if (s.trim()) break;
  }
  return at;
}
// Replaces the block (a line plus its indented lines) matching re, or adds it to the settings; null removes it.
function setBlock(ed, re, text) {
  const l = find(ed, re);
  if (l >= 0) {
    const e = blockEnd(ed, l);
    const to = e + 1 < ed.lineCount() ? { line: e + 1, ch: 0 } : { line: e, ch: ed.getLine(e).length };
    const from = text === null && e + 1 >= ed.lineCount() && l > 0 ? { line: l - 1, ch: ed.getLine(l - 1).length } : { line: l, ch: 0 };
    ed.replaceRange(text === null ? '' : text + (e + 1 < ed.lineCount() ? '\n' : ''), from, to);
    return;
  }
  if (text === null) return;
  const at = headerEnd(ed);
  if (at >= ed.lineCount()) return ed.replaceRange(`${ed.getValue() && !ed.getValue().endsWith('\n') ? '\n' : ''}${text}\n`, { line: ed.lastLine(), ch: ed.getLine(ed.lastLine()).length });
  const next = ed.getLine(at);
  const add = `${text}\n${next.trim() && !SETTING.test(next) ? '\n' : ''}`;
  const cur = ed.getCursor();
  ed.replaceRange(add, { line: at, ch: 0 });
  // A cursor at the insert point would stay in front of the new line, so the next typing would join it.
  if (cur.line === at && cur.ch === 0) ed.setCursor({ line: at + add.split('\n').length - 1, ch: 0 });
}
const FONT = /^\.font\b/;
const fontLine = (ed) => { const l = find(ed, FONT); return l >= 0 ? ed.getLine(l) : '.font'; };
const param = (line, name) => line.match(new RegExp(`\\b${name}:\\{(?:GoogleFonts:)?([^}]*)\\}`))?.[1];
const withParam = (line, name, v) => param(line, name) !== undefined ? line.replace(new RegExp(`\\b${name}:\\{[^}]*\\}`), `${name}:{${v}}`) : `${line} ${name}:{${v}}`;
const mainFont = (line) => line.match(/^\.font\s+\{(?:GoogleFonts:)?([^}]*)\}/)?.[1];
const arg = (ed, re) => { const l = find(ed, re); return l >= 0 ? ed.getLine(l).match(/\{(.*)\}/)?.[1] : undefined; };
const fontList = (now) => FONTS.map((f) => ({ label: f, hint: f === now ? 'now' : '', value: f, font: f }));

// [name, list, current value, choices, write]. A choice is { label, hint, value, font? }; free lists also take what is typed.
const SETTINGS = [
  { name: 'Text size', group: 't', now: (ed) => param(fontLine(ed), 'size') ?? 'theme default',
    values: (ed) => [9, 10, 11, 12, 13, 14, 16, 18].map((n) => ({ label: `${n} pt`, hint: `${n}pt` === param(fontLine(ed), 'size') ? 'now' : n === 11 ? 'usual book size' : '', value: `${n}pt` })),
    apply: (ed, v) => setBlock(ed, FONT, withParam(fontLine(ed), 'size', v)) },
  { name: 'Heading size', group: 't', now: (ed) => { const l = find(ed, OUR_CSS(ed)); const m = l >= 0 ? ed.getLine(l + 1).slice(CSS_MARK.length).split(' ')[0] : ''; return HEADINGS.find(([n]) => slug(n) === m)?.[0] ?? 'Normal'; },
    values: () => HEADINGS.map(([n]) => ({ label: n, hint: '', value: n })),
    // Only the .css block this list wrote is replaced; one written by hand is left alone. Normal removes it.
    apply: (ed, v) => {
      const f = HEADINGS.find(([n]) => n === v)[1];
      const rule = (h, s) => `    ${h} { font-size: ${+(s * f).toFixed(2)}em; }`;
      setBlock(ed, OUR_CSS(ed), f === 1 ? null : ['.css', `${CSS_MARK}${slug(v)} */`, rule('h1', 2.5), rule('h2', 1.7), rule('h3', 1.4)].join('\n'));
    } },
  { name: 'Text font', group: 't', now: (ed) => mainFont(fontLine(ed)) ?? 'theme default', free: 'Google font', values: (ed) => fontList(mainFont(fontLine(ed))),
    apply: (ed, v) => setBlock(ed, FONT, fontLine(ed).replace(/^\.font(\s+\{[^}]*\})?/, `.font {GoogleFonts:${v}}`)) },
  { name: 'Heading font', group: 't', now: (ed) => param(fontLine(ed), 'heading') ?? 'same as text', free: 'Google font', values: (ed) => fontList(param(fontLine(ed), 'heading')),
    apply: (ed, v) => setBlock(ed, FONT, withParam(fontLine(ed), 'heading', `GoogleFonts:${v}`)) },
  { name: 'Page size', group: 'l', now: (ed) => param(pageLine(ed), 'size') ?? 'A4',
    values: () => [['A5', 'paperback'], ['B5', 'large paperback'], ['A4', 'document'], ['Letter', 'US document']].map(([n, h]) => ({ label: n, hint: h, value: n })),
    apply: (ed, v) => setBlock(ed, PAGE, withParam(pageLine(ed), 'size', v)) },
  { name: 'Margins', group: 'l', now: (ed) => MARGINS.find(([, c]) => c === param(pageLine(ed), 'margin'))?.[0] ?? param(pageLine(ed), 'margin') ?? 'theme default',
    values: () => MARGINS.map(([n, c]) => ({ label: n, hint: c, value: c })),
    apply: (ed, v) => setBlock(ed, PAGE, withParam(pageLine(ed), 'margin', v)) },
  { name: 'Page numbers', group: 'l', now: (ed) => { const l = find(ed, OUR_NUMBERS(ed)); return l >= 0 ? NUMBERS.find(([, p]) => p && ed.getLine(l).includes(`{${p}}`))?.[0] : 'None'; },
    values: () => NUMBERS.map(([n, p]) => ({ label: n, hint: '', value: p })),
    apply: (ed, v) => setBlock(ed, OUR_NUMBERS(ed), v ? `.pagemargin {${v}}\n    .currentpage / .totalpages` : null) },
  { name: 'New page', group: 'l', now: () => 'start the next page here', run: (ed) => { belowSettings(ed); insertCode(ed, '<<<'); } },
  { name: 'Title', group: 'd', now: (ed) => arg(ed, /^\.docname\b/) ?? 'not set', free: 'title', values: (ed) => current(arg(ed, /^\.docname\b/)),
    apply: (ed, v) => setBlock(ed, /^\.docname\b/, `.docname {${v}}`) },
  { name: 'Author', group: 'd', now: (ed) => arg(ed, /^\.docauthor\b/) ?? 'not set', free: 'author', values: (ed) => current(arg(ed, /^\.docauthor\b/)),
    apply: (ed, v) => setBlock(ed, /^\.docauthor\b/, `.docauthor {${v}}`) },
  { name: 'Cover page', group: 'd', now: () => 'title and author, centered', run: (ed) => { belowSettings(ed); insertCode(ed, COVER); } },
];
const PAGE = /^\.pageformat\b/;
// A bottom page margin whose only line is the page counter; a hand-written footer is left alone.
const OUR_NUMBERS = (ed) => ({ test: (s, l) => /^\.pagemargin\s+\{bottom(center|outsidecorner)\}\s*$/.test(s) && l + 1 < ed.lineCount() && ed.getLine(l + 1).trim() === '.currentpage / .totalpages' && (l + 2 >= ed.lineCount() || !indented(ed.getLine(l + 2))) });
// Page breaks and the cover go where the cursor is, but never above or inside the settings at the top.
const belowSettings = (ed) => { const h = headerEnd(ed); if (ed.getCursor().line < h) ed.setCursor(h < ed.lineCount() ? { line: h, ch: 0 } : { line: ed.lastLine(), ch: ed.getLine(ed.lastLine()).length }); };
const pageLine = (ed) => { const l = find(ed, PAGE); return l >= 0 ? ed.getLine(l) : '.pageformat'; };
const current = (v) => v ? [{ label: v, hint: 'now', value: v }] : [];
export const GROUPS = { t: 'Text', l: 'Layout', d: 'Document' };

// Opens under the cursor like a dropdown, with Obsidian's own search and keys.
class Pick extends SuggestModal {
  constructor(app, ed, title, items, choose, free) {
    super(app);
    Object.assign(this, { ed, items, choose, free });
    this.setPlaceholder(free ? `${title}: pick or type a ${free}` : `${title}: pick one`);
    this.setInstructions([{ command: '↑↓', purpose: 'move' }, { command: '↵', purpose: 'pick' }, { command: 'esc', purpose: 'close' }]);
    this.modalEl.addClass('qd-pick');
    const c = ed.cm?.coordsAtPos?.(ed.cm.state.selection.main.head);
    if (c) {
      this.containerEl.addClass('qd-pick-at');
      this.modalEl.style.left = `${Math.max(8, Math.min(c.left, innerWidth - 380))}px`;
      this.modalEl.style.top = `${Math.min(c.bottom + 6, innerHeight - 360)}px`;
    }
  }
  getSuggestions(q) {
    const s = q.trim().toLowerCase();
    const hits = this.items.filter((i) => i.label.toLowerCase().includes(s));
    // What is typed (a title, author or any Google font) can be used as is, even when the list matches part of it.
    const typed = q.trim().replace(/[{}]/g, '');
    if (!this.free || !typed) return hits;
    // A typed title or author comes first and keeps its capitals; a typed font only wins when no listed font matches.
    const words = this.free !== 'Google font';
    if (words ? !hits.some((i) => i.label === typed) : !hits.some((i) => i.label.toLowerCase() === s)) hits[words ? 'unshift' : 'push']({ label: `Use “${typed}”`, hint: '', value: typed });
    return hits;
  }
  renderSuggestion(i, el) {
    el.addClass('qd-pick-row');
    const b = el.createSpan({ text: i.label });
    if (i.font) b.style.fontFamily = `"${i.font}", var(--font-text)`;
    if (i.hint) el.createEl('small', { text: i.hint });
  }
  onChooseSuggestion(i) { this.choose(i); }
}

// Shows the settings of one list (or all of them); picking one shows its values, then writes the code.
export function openPicker(app, ed, group) {
  const items = SETTINGS.filter((s) => !group || s.group === group).map((s) => ({ label: s.name, hint: s.now(ed), value: s }));
  new Pick(app, ed, group ? GROUPS[group] : 'Style', items, (i) => pickValue(app, ed, i.value)).open();
}
function pickValue(app, ed, s) {
  if (s.run) return s.run(ed);
  new Pick(app, ed, s.name, s.values(ed), (i) => s.apply(ed, i.value), s.free).open();
}

// A dot alone at the start of a line lists every setting; typing letters after it narrows the list, and the list closes when
// nothing matches, so typing a real code such as .center is never interrupted.
export class DotSuggest extends EditorSuggest {
  onTrigger(cursor, ed) {
    const line = ed.getLine(cursor.line);
    const m = /^\.([a-z ]*)$/i.exec(line);
    if (!m || cursor.ch !== line.length || cursor.line <= propsEnd(ed)) return null;
    return { start: { line: cursor.line, ch: 0 }, end: cursor, query: m[1] };
  }
  getSuggestions(ctx) {
    const q = ctx.query.trim().toLowerCase();
    return SETTINGS.filter((s) => s.name.toLowerCase().split(' ').some((w) => w.startsWith(q)) || s.name.toLowerCase().startsWith(q));
  }
  renderSuggestion(s, el) {
    el.addClass('qd-pick-row');
    el.createSpan({ text: s.name });
    el.createEl('small', { text: `${GROUPS[s.group]} · ${s.now(this.context.editor)}` });
  }
  selectSuggestion(s) {
    const { editor: ed, start, end } = this.context;
    ed.replaceRange('', start, end);
    this.close();
    pickValue(this.app, ed, s);
  }
}
