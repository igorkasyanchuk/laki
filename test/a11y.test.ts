// R13: every <button> in the renderer has a name a screen reader can say: its text, or aria-label / title /
// aria-labelledby when it holds only an icon (data-tip is the pointer's, not a name). IconButton takes a title by its type.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const dir = join(import.meta.dirname, '../src/renderer/src')

// the opening tag that starts at `from` ("<button"): where it ends (after its >), and whether it closes itself
function tagEnd(s: string, from: number) {
  let depth = 0
  let quote = ''
  for (let i = from; i < s.length; i++) {
    const c = s[i]
    if (quote) quote = c === quote ? '' : quote
    else if (depth === 0 && (c === '"' || c === "'")) quote = c
    else if (c === '{') depth++
    else if (c === '}') depth--
    else if (c === '>' && depth === 0 && s[i - 1] !== '=') return { end: i + 1, self: s[i - 1] === '/' }
  }
  throw new Error('no end of tag')
}
export function unnamed(src: string) {
  const out: number[] = []
  for (const m of src.matchAll(/<button\b/g)) {
    const { end, self } = tagEnd(src, m.index)
    const attrs = src.slice(m.index, end)
    if (/\b(aria-label|aria-labelledby|title)=/.test(attrs) || /\{\.\.\./.test(attrs)) continue // named, or its props spread in
    const close = self ? end : src.indexOf('</button>', end)
    const inner = self ? '' : src.slice(end, close).replace(/<(Icon|Glyph|ProjectMark)\b[^>]*\/>/g, '').replace(/<span className="(btn-spin|glyph[^"]*)"[^>]*\/>/g, '')
    if (!/\balt=/.test(inner) && !/[A-Za-z{]/.test(inner.replace(/<\/?[a-z][^>]*>/g, ''))) out.push(src.slice(0, m.index).split('\n').length)
  }
  return out
}

test('unnamed: an icon-only button is found, a named or worded one is not', () => {
  assert.deepEqual(unnamed('<button onClick={() => a > b}><Icon name="x" /></button>'), [1])
  assert.deepEqual(unnamed('<button data-tip="Close"><Icon name="x" /></button>'), [1])
  assert.deepEqual(unnamed('<button aria-label="Close"><Icon name="x" /></button>\n<button>Save</button>\n<button>{label}</button>\n<button className="dot" />'), [4])
})

test('every button in the renderer has a name', () => {
  const bad = readdirSync(dir).filter(f => f.endsWith('.tsx')).flatMap(f => unnamed(readFileSync(join(dir, f), 'utf8')).map(l => `${f}:${l}`))
  assert.deepEqual(bad, [])
})

// U11: a click on something that isn't a control (a div, a span, a row, a cell, a picture): a role of its own, or ui.tsx'
// act (a button to the keyboard and a screen reader); a handler that only stops the click going on doesn't count
export function mute(src: string) {
  const out: number[] = []
  for (const m of src.matchAll(/<(div|span|li|section|b|p|img|label|td|tr|svg|aside|h\d)\b/g)) {
    const { end } = tagEnd(src, m.index)
    const attrs = src.slice(m.index, end)
    const on = attrs.match(/\bonClick=\{([\s\S]{0,60})/)
    if (!on || /\brole=|\{\.\.\.(act|press)\(/.test(attrs)) continue
    if (/^\s*\(?e\)?\s*=>\s*\(?e\.stopPropagation\(\)\)?\s*\}/.test(on[1]) || /^\s*stop\s*\}/.test(on[1])) continue
    out.push(src.slice(0, m.index).split('\n').length)
  }
  return out
}

test('mute: a clicked div is found; one with a role, act, or a stopPropagation only is not', () => {
  assert.deepEqual(mute('<div onClick={() => go()}>x</div>\n<div role="button" onClick={go}>x</div>\n<div {...act(go)}>x</div>\n<span onClick={e => e.stopPropagation()}>x</span>'), [1])
})

test('every clicked element in the renderer is a control to the keyboard too', () => {
  const bad = readdirSync(dir).filter(f => f.endsWith('.tsx')).flatMap(f => mute(readFileSync(join(dir, f), 'utf8')).map(l => `${f}:${l}`))
  assert.deepEqual(bad, [])
})

// ui.tsx Num: a rolling number reads as its plain value (aria-label, and a visually hidden copy), its moving columns
// hidden from a screen reader
test('Num exposes its value as a name; its rolling columns are aria-hidden', () => {
  const ui = readFileSync(join(dir, 'ui.tsx'), 'utf8')
  const num = ui.slice(ui.indexOf('export function Num('), ui.indexOf('\n}\n', ui.indexOf('export function Num(')))
  assert.match(num, /<span className=\{`num-roll[^>]*aria-label=\{text\}>/, 'its root named by the value')
  assert.match(num, /<span className="num-sr">\{text\}<\/span>/, 'and the value as text')
  assert.match(num, /<span className="num-cols" aria-hidden>/, 'the columns hidden')
})

test("U179: the workflow editor's own ⌘Z is never the last archive's: it marks itself, and keydown.ts (before it, in the capture phase) looks", () => {
  const src = (f: string) => readFileSync(new URL(`../src/renderer/src/${f}`, import.meta.url), 'utf8')
  assert.match(src('Workflows.tsx'), /className="wf-editor" data-own-undo=/)
  assert.match(src('ui.tsx'), /ownUndo = \(\) => !!document\.querySelector\('[^']*\[data-own-undo\]/)
  assert.match(src('keydown.ts'), /k === 'z'[^\n]*!ownUndo\(\)/)
  // an Undo that drops its promise says Undone when it was refused, and the next ⌘Z takes back something older (recent.ts)
  for (const f of ['App.tsx', 'WsRemove.tsx', 'PanelApis.tsx', 'Sidebar.tsx', 'Body.tsx', 'Board.tsx', 'Workflows.tsx', 'ExtCfg.tsx']) assert.doesNotMatch(src(f), /(?:toast|done)\([^\n]*, \(\) => void (?:queueSave|redo|restore|Promise\.all|api\.add|(?:api\.)?call\('(?:wsTrashRestore|wsRestore|flowRestore|widgetRestore|leftoverBack|fileWrite|hunkRedo|queueSet))/, f)
  for (const f of ['PanelApis.tsx', 'NewWindow.tsx']) assert.match(src(f), /fileOps: [^\n]*redo: \(id, then\) => (?!void)/, `${f}: a delete's Undo (fileActs.ts)`)
})

test("U181: each page with a filter marks it for ⌘F (keydown.ts), and names the key that's bound", () => {
  for (const page of ['PageFilter' /* the Board's and Bird view's */, 'Bots', 'Workflows', 'Specs', 'Notes']) {
    const src = readFileSync(new URL(`../src/renderer/src/${page}.tsx`, import.meta.url), 'utf8')
    assert.equal(src.match(/<input[^>]*data-page-find[^>]*placeholder=\{keyTip\(/g)?.length, 1, page)
  }
})

// U193: a <button> whose class turns 'on' by a state says that state too: pressed, current, expanded… (IconButton's `on`
// and `page` do it, and Seg's group). Left out: one whose words say it. This list may only get shorter
const ONLY_COLOR = ['JsonView.tsx jt-copy'] // Copied: a flash for a second, said by its icon
function silent(src: string) {
  const out: string[] = []
  for (const m of src.matchAll(/<button\b/g)) {
    const tag = src.slice(m.index, tagEnd(src, m.index).end)
    const cls = /className=\{[\s\S]*/.exec(tag)?.[0] ?? ''
    if (/\?\s*['"`](?:[\w-]+ )*on['"` ]|\?\s*' on'|&& ' ?on'/.test(cls) && !/\baria-(pressed|current|selected|checked|expanded|haspopup)=|\brole=/.test(tag)) out.push(/className=\{[`'"]?([\w-]*)/.exec(tag)?.[1] ?? '')
  }
  return out
}
test("U193: silent: a toggle that only changes color is found; one that says its state, or whose menu opens, isn't", () => {
  assert.deepEqual(silent("<button className={x ? 'on' : ''} onClick={go}>A</button>"), ['x'])
  assert.deepEqual(silent("<button className={`tab ${x ? 'on' : ''}`}>A</button>"), ['tab'])
  assert.deepEqual(silent("<button className={x ? 'on' : ''} aria-pressed={x}>A</button><button className={`b ${x ? 'on' : ''}`} aria-haspopup=\"menu\">B</button><button className=\"on\">C</button>"), [])
})
test('U193: no button in the renderer shows its state by its color alone', () => {
  const found = readdirSync(dir).filter(f => f.endsWith('.tsx')).flatMap(f => silent(readFileSync(join(dir, f), 'utf8')).map(c => `${f} ${c}`))
  assert.deepEqual(found, ONLY_COLOR, 'say it: aria-pressed (IconButton `on`, Seg), aria-current (`page`) or aria-expanded; one gone: take it off the list')
})

test('U183: the sidebar’s list and the Files tab are trees with the same keys', () => {
  const src = (f: string) => readFileSync(join(dir, f), 'utf8')
  assert.match(src('Sidebar.tsx'), /role="tree" aria-label="Workspaces"[^\n]*treeKey\(e\)/)
  assert.match(src('FilesTab.tsx'), /className="sp-body sp-tree"\s+role="tree"[\s\S]{0,1500}treeKey\(e, \{/)
  assert.match(src('FilesTab.tsx'), /tabIndex: p === stop \? 0 : -1, 'aria-level': level, 'aria-selected': p === sel, 'aria-expanded': open/)
})

test('U304: a spec, a bot’s chat, Laki AI and a run’s page each have ⌘F’s find bar, by their own words', () => {
  for (const [f, what] of [['Specs.tsx', '`this ${p.kind}`'], ['Bots.tsx', '"this chat"'], ['Ai.tsx', '"this chat"'], ['Workflows.tsx', '"this run"']]) {
    const src = readFileSync(join(dir, f), 'utf8')
    assert.equal(src.split('data-find="page"').length, 2, f)
    assert.ok(new RegExp(`data-find="page">\\s*<DiffFind at=\\{\\w+\\} what=\\{?${what.replace(/[`${}.]/g, '\\$&')}`).test(src), f)
  }
  assert.match(readFileSync(join(dir, 'Workflows.tsx'), 'utf8'), /className="wf-log-find" data-page-find/)
})
