// A formatted paste (a web page, Google Docs, Word, Outlook, Notion, Slack) as Markdown: the clipboard's HTML read node by
// node, its bold, italic, strikethrough, links, code, headings, quotes, tables and lists (nested ones too) kept.
// Pure: over the little of a DOM node it needs (paste.ts gives it DOMParser's; test/md-paste.test.ts a small one)
export type N = { nodeType: number; nodeName: string; textContent: string | null; childNodes: ArrayLike<N>; getAttribute?(name: string): string | null }
type Run = { t: string; b?: boolean; i?: boolean; s?: boolean; code?: boolean; href?: string }
type Marks = Omit<Run, 't'>
type Out = { t: string; tight?: boolean; near?: boolean } // a block; tight: a line of its own (a div), no blank line between two such; near: right under the one before

const BLOCK = new Set('ADDRESS ARTICLE ASIDE BLOCKQUOTE BODY CENTER DD DETAILS DIV DL DT FIGCAPTION FIGURE FOOTER FORM H1 H2 H3 H4 H5 H6 HEADER HR LI MAIN NAV OL P PRE SECTION SUMMARY TABLE TBODY TD TFOOT TH THEAD TR UL'.split(' '))
const SKIP = new Set('SCRIPT STYLE TEMPLATE NOSCRIPT HEAD TITLE META LINK SVG BUTTON'.split(' '))
const tag = (n: N) => n.nodeName.toUpperCase()
const kids = (n: N) => Array.from(n.childNodes).filter(c => c.nodeType === 3 || (c.nodeType === 1 && !SKIP.has(tag(c))))
const attr = (n: N, k: string) => n.getAttribute?.(k) ?? ''
const css = (n: N, k: string) => [...attr(n, 'style').matchAll(/([\w-]+)\s*:\s*([^;]+)/g)].findLast(m => m[1].toLowerCase() === k)?.[2].trim().toLowerCase() ?? ''
const isList = (n: N) => tag(n) === 'UL' || tag(n) === 'OL'
// Docs wraps its paragraphs in a <b>: an inline element around blocks is only their container
const blocky = (n: N): boolean => n.nodeType === 1 && (BLOCK.has(tag(n)) || kids(n).some(blocky))
const mono = (family: string) => /mono(?!type)|courier|consolas|menlo|monaco|\bcode\b/.test(family.split(',')[0])

// an element's marks on top of its parent's: its tag's, then its style's (Docs and Word say bold by style only)
function marksOf(n: N, m: Marks): Marks {
  const k = tag(n)
  const out = { ...m }
  if (k === 'B' || k === 'STRONG') out.b = true
  if (k === 'I' || k === 'EM' || k === 'CITE') out.i = true
  if (k === 'S' || k === 'DEL' || k === 'STRIKE') out.s = true
  if (k === 'CODE' || k === 'KBD' || k === 'SAMP' || k === 'TT' || mono(css(n, 'font-family'))) out.code = true
  const weight = css(n, 'font-weight')
  if (weight) out.b = weight.startsWith('bold') || Number.parseInt(weight) >= 600
  const slant = css(n, 'font-style')
  if (slant) out.i = slant.startsWith('italic') || slant.startsWith('oblique')
  if (/line-through/.test(css(n, 'text-decoration') + css(n, 'text-decoration-line'))) out.s = true
  if (k === 'A') (h => /^(https?:|mailto:)/i.test(h) && (out.href = h))(attr(n, 'href').trim())
  return out
}

function runs(n: N, m: Marks, out: Run[]) {
  if (n.nodeType === 3) return void out.push({ ...m, t: (n.textContent ?? '').replace(/[\s ]+/g, ' ') })
  const k = tag(n)
  if (k === 'BR') return void out.push({ t: '\n' })
  if (k === 'INPUT') return void (attr(n, 'type') === 'checkbox' && out.push({ t: n.getAttribute?.('checked') !== null ? '[x] ' : '[ ] ' }))
  const mine = marksOf(n, m)
  for (const c of kids(n)) runs(c, mine, out)
}

const same = (a: Run, b: Run) => !!a.b === !!b.b && !!a.i === !!b.i && !!a.s === !!b.s && !!a.code === !!b.code && a.href === b.href
const around = (t: string, f: (core: string) => string) => (m => (m[2] ? m[1] + f(m[2]) + m[3] : t))(/^(\s*)([\s\S]*?)(\s*)$/.exec(t)!) // marks hug the words, never a space
const ticks = (t: string) => (f => (t.startsWith('`') || t.endsWith('`') ? `${f} ${t} ${f}` : f + t + f))('`'.repeat(Math.max(0, ...[...t.matchAll(/`+/g)].map(x => x[0].length)) + 1))
const marked = (r: Run) => around(r.t, t => (w => (r.s ? `~~${w}~~` : w))(((w: string) => (r.b && r.i ? `***${w}***` : r.b ? `**${w}**` : r.i ? `*${w}*` : w))(r.code ? ticks(t) : t)))
function inlineMd(all: Run[], head = false) {
  const list: Run[] = []
  for (const r of all) {
    const was = list.at(-1)
    const now = head ? { ...r, b: false } : r
    // a space between two bold words is bold or not by the app: never a reason to close and open again
    if (was && (same(was, now) || (!now.t.trim() && now.t !== '\n' && was.t !== '\n' && !was.code))) was.t += now.t
    else if (now.t) list.push({ ...now })
  }
  let md = ''
  for (let i = 0; i < list.length; i++) {
    const href = list[i].href
    let j = i
    while (href && list[j + 1]?.href === href) j++
    const part = list.slice(i, j + 1)
    const words = part.map(r => r.t).join('')
    md += !href ? marked(list[i]) : around(words, t => (t === href || `${t}/` === href || `mailto:${t}` === href ? t : `[${part.map(r => marked(r.code ? r : { ...r, t: r.t.replace(/(?<!\\)[[\]]/g, '\\$&') })).join('').trim()}](${href.replace(/[()\s]/g, encodeURIComponent)})`))
    i = j
  }
  return md.replace(/ *\n */g, '\n').replace(/ {2,}/g, ' ').trim()
}

const indent = (t: string, by: string) => t.replace(/\n(?=[^\n])/g, `\n${by}`)
const join = (all: Out[]) => all.reduce((s, b, i) => (!i ? b.t : `${s}${b.near || (b.tight && all[i - 1].tight) ? '\n' : '\n\n'}${b.t}`), '').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '')

// a list's items; a list in a list (Docs) goes under the item before it, as one in an item does
function list(n: N, m: Marks): string {
  const ordered = tag(n) === 'OL'
  let at = Number.parseInt(attr(n, 'start')) || 1
  const lines: string[] = []
  for (const c of kids(n)) {
    if (c.nodeType === 3) continue
    if (isList(c)) {
      const under = list(c, m)
      if (under) lines.push(`  ${ordered ? ' ' : ''}${indent(under, ordered ? '   ' : '  ')}`)
      continue
    }
    const mark = ordered ? `${at++}. ` : '- '
    const done = attr(c, 'aria-checked')
    const body = join(blocks(c, m).map(b => (/^(- |\d+\. )/.test(b.t) ? { ...b, near: true } : b)))
    lines.push(`${mark}${done ? (done === 'true' ? '[x] ' : '[ ] ') : ''}${indent(body, ' '.repeat(mark.length))}`.trimEnd())
  }
  return lines.join('\n')
}
// Slack writes a nested list as one beside the list, its depth on it
const depth = (n: N) => Number.parseInt(attr(n, 'data-indent') || attr(kids(n).find(c => tag(c) === 'LI') ?? n, 'data-stringify-indent')) || 0

const find = (n: N, want: (x: N) => boolean): N[] => kids(n).flatMap(c => (c.nodeType !== 1 ? [] : want(c) ? [c] : find(c, want)))
function table(n: N, m: Marks): Out[] {
  const rows = find(n, x => tag(x) === 'TR').map(r => kids(r).filter(c => tag(c) === 'TD' || tag(c) === 'TH'))
  const wide = Math.max(0, ...rows.map(r => r.length))
  if (rows.length < 2 || wide < 2 || attr(n, 'role') === 'presentation') return rows.flat().flatMap(c => blocks(c, m)) // a mail's layout, not data
  const cell = (c?: N) => (c ? join(blocks(c, m)).replace(/\s*\n\s*/g, ' ').replace(/\|/g, '\\|') : '')
  const line = (r: N[]) => `| ${Array.from({ length: wide }, (_, i) => cell(r[i])).join(' | ')} |`
  return [{ t: [line(rows[0]), `|${' --- |'.repeat(wide)}`, ...rows.slice(1).map(line)].join('\n') }]
}

// Word's list item: a paragraph that says its level, its bullet or number in a span of its own
const wordItem = (n: N) => Number(/mso-list:[^;]*\blevel(\d)/i.exec(attr(n, 'style'))?.[1] ?? 0)
const isMarker = (n: N) => /mso-list:\s*ignore/i.test(attr(n, 'style'))

function block(n: N, m: Marks): Out[] {
  const k = tag(n)
  const mine = BLOCK.has(k) ? marksOf(n, m) : m // an inline wrapper around blocks (Docs' <b>) marks nothing
  if (k === 'HR') return [{ t: '---' }]
  if (/^H[1-6]$/.test(k)) {
    const all: Run[] = []
    for (const c of kids(n)) runs(c, mine, all)
    return (t => (t ? [{ t: `${'#'.repeat(Number(k[1]))} ${t}` }] : []))(inlineMd(all, true).replace(/\n/g, ' '))
  }
  if (k === 'PRE') {
    const t = code(n).replace(/^\n+|\s+$/g, '')
    const fence = '`'.repeat(Math.max(3, ...[...t.matchAll(/`+/g)].map(x => x[0].length + 1)))
    const lang = [n, ...kids(n)].map(x => /\b(?:language|lang)-([\w+#-]+)/.exec(attr(x, 'class'))?.[1]).find(Boolean) ?? ''
    return t ? [{ t: `${fence}${lang}\n${t}\n${fence}` }] : []
  }
  if (k === 'BLOCKQUOTE') return (t => (t ? [{ t: t.split('\n').map(l => `> ${l}`.trimEnd()).join('\n') }] : []))(join(blocks(n, mine)))
  if (isList(n)) return (t => (t ? [{ t: (by => by + indent(t, by))('  '.repeat(depth(n))) }] : []))(list(n, mine))
  if (k === 'TABLE') return table(n, mine)
  const level = wordItem(n)
  if (level) {
    const mark = find(n, isMarker)[0]?.textContent?.trim() ?? ''
    const t = join(blocks(n, mine))
    return [{ t: `${'  '.repeat(level - 1)}${/^\w{1,4}[.)]/.test(mark) ? `${Number.parseInt(mark) || 1}.` : '-'} ${t}`, tight: true }]
  }
  const inside = blocks(n, mine)
  return k === 'DIV' && !kids(n).some(blocky) ? (inside.length ? inside.map(b => ({ ...b, tight: true })) : [{ t: '', tight: true }]) : inside // a div: a line; an empty one, a blank line
}
// a code block's text as it's laid out
const code = (n: N): string => (n.nodeType === 3 ? (n.textContent ?? '') : tag(n) === 'BR' ? '\n' : kids(n).map(c => code(c) + (tag(c) === 'DIV' ? '\n' : '')).join(''))

function blocks(n: N, m: Marks): Out[] {
  const out: Out[] = []
  let line: Run[] = []
  let deep: number | undefined // the block before, a list: its depth
  const flush = () => {
    const t = inlineMd(line)
    if (t) out.push({ t }), (deep = undefined)
    line = []
  }
  for (const c of kids(n)) {
    if (isMarker(c)) continue
    if (!blocky(c)) {
      runs(c, m, line)
      continue
    }
    flush()
    const more = block(c, m)
    const d = isList(c) ? depth(c) : undefined
    if (more[0] && d !== undefined && deep !== undefined && (d || deep)) more[0].near = true // Slack's nested list: right under the one before, and back out of it
    if (more.length) deep = d
    out.push(...more)
  }
  flush()
  return out
}

const letters = (t: string) => t.normalize('NFKC').replace(/[^\p{L}]+/gu, '')
const said = (n: N): string => (n.nodeType === 3 ? (n.textContent ?? '') : kids(n).map(said).join(''))
// every word of it is code (an editor's copy, a terminal's): its plain text is what was meant
const allCode = (n: N, m: Marks = {}): boolean =>
  kids(n).every(c => (c.nodeType === 3 ? !c.textContent?.trim() || !!m.code : tag(c) === 'PRE' || /^pre/.test(css(c, 'white-space')) && mono(css(c, 'font-family')) || allCode(c, marksOf(c, m))))
// U51: the page's own chrome on a copy: an icon or a label for the eye alone (aria-hidden: a heading's anchor, a code
// block's copy icon), a button (its words may be in the plain text or not; never in the Markdown), and an emoji drawn as
// a picture (Slack's, Notion's, GitHub's), whose alt is its text when the plain text has it
const EMOJI = /^(:[\w+-]{1,40}:|[^\p{L}\p{N}]{0,12}\p{Extended_Pictographic}[^\p{L}\p{N}]{0,12})$/u
type Keep = { aria: boolean; button: boolean; emoji?: string /* the plain text: an alt in it */ }
const prune = (n: N, o: Keep): N => ({
  nodeType: n.nodeType,
  nodeName: n.nodeName,
  textContent: n.textContent,
  getAttribute: k => n.getAttribute?.(k) ?? null,
  childNodes: Array.from(n.childNodes).flatMap((c): N[] => {
    if (c.nodeType !== 1) return [c]
    if (!o.aria && attr(c, 'aria-hidden') === 'true') return []
    if (tag(c) === 'BUTTON') return o.button ? [{ ...prune(c, o), nodeName: 'SPAN' }] : []
    if (tag(c) === 'IMG') return (alt => (o.emoji !== undefined && EMOJI.test(alt) && o.emoji.includes(alt) ? [{ nodeType: 3, nodeName: '#text', textContent: alt, childNodes: [] }] : []))(attr(c, 'alt').trim())
    return [prune(c, o)]
  }),
})
// a clipboard's body as Markdown; undefined: paste its plain text (nothing formatted, code only, a spreadsheet's cells,
// or words that aren't the plain text's)
const onlyTable = (n: N): boolean => (l => l.length === 1 && l[0].nodeType === 1 && (tag(l[0]) === 'TABLE' || onlyTable(l[0])))(kids(n).filter(c => said(c).trim()))
export function mdOf(body: N, plain: string): string | undefined {
  if (allCode(body) || (onlyTable(body) && plain.includes('\t'))) return undefined
  // the reading whose words are the plain text's: with the emoji it has, its chrome left out, else kept. None: something
  // in it isn't seen (a hidden span), so its plain text is pasted
  const want = letters(plain)
  const reads = [false, true].flatMap(aria => [plain, undefined].map(emoji => ({ aria, emoji })))
  const is = (o: Keep) => letters(said(prune(body, o))) === want
  const o = reads.find(o => is({ ...o, button: false }) || is({ ...o, button: true }))
  if (!o) return undefined
  const md = join(blocks(prune(body, { ...o, button: false }), {}))
  const bare = (t: string) => t.replace(/\s+/g, '')
  return md && bare(md) !== bare(plain) ? md : undefined
}
