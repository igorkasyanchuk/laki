// Markdown to a tree the file preview renders as React nodes (never HTML): headings (# and underlined), paragraphs,
// lists (nested, tasks), fenced code, quotes, tables, rules; inline code, bold, italic, strike, links, images, breaks;
// math by Pandoc's dollar rules ($x$ inline: no space just inside, no digit right after the closing one, so "$5 and $10"
// stays text; $$…$$ a formula, a block when it has its own lines); with html, the HTML GitHub's own bodies use
// (dependabot's, release notes, READMEs: fromHtml), into the same tree.
// ponytail: GitHub's common subset, not CommonMark's every corner (reference links, footnotes: shown as text; an HTML
// table: its cells as text); add one when a real README needs it
export type Inline = string | { t: 'math'; tex: string; display?: boolean } | { t: 'code'; text: string } | { t: 'b' | 'i' | 's'; kids: Inline[] } | { t: 'a'; href: string; kids: Inline[] } | { t: 'img'; src: string; alt: string } | { t: 'br' }
export type Align = 'left' | 'center' | 'right' | ''
export type Block =
  | { t: 'h'; level: number; inl: Inline[] }
  | { t: 'p'; inl: Inline[] }
  | { t: 'code'; lang: string; text: string; open?: true /* its fence not closed (an answer still being written) */ }
  | { t: 'math'; tex: string } // $$ … $$ on lines of its own: a formula's card
  | { t: 'quote'; blocks: Block[] }
  | { t: 'list'; ordered: boolean; start: number; items: { task?: boolean; blocks: Block[] }[] }
  | { t: 'table'; align: Align[]; head: Inline[][]; rows: Inline[][][] }
  | { t: 'hr' }
  | { t: 'details'; open: boolean; summary: Inline[]; blocks: Block[] }

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([^`\s]*)/
const HEADING = /^ {0,3}(#{1,6})(?:\s+(.*?))?\s*$/
const RULE = /^ {0,3}([-*_])(\s*\1){2,}\s*$/
const QUOTE = /^ {0,3}>/
const LIST = /^(\s*)([-*+]|\d{1,9}[.)])(?:\s+(.*)|$)/
const DELIM = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/
const MATH_OPEN = /^ {0,3}\$\$/
const indentOf = (l: string) => l.length - l.trimStart().length
// math as written: what a formula KaTeX can't read shows, and what copying it gives
export const texOf = (x: { tex: string; display?: boolean }, block = false) => (block || x.display ? `$$${x.tex}$$` : `$${x.tex}$`)
const starts = (l: string) => FENCE.test(l) || HEADING.test(l) || RULE.test(l) || QUOTE.test(l) || LIST.test(l) || l[0] === NUL

// html: GitHub's own text (a PR's body and comments, a repo's .md files), its HTML read as GitHub shows it; else (what
// people and agents say) a tag stays text, as typed
export function markdown(src: string, html = false): Block[] {
  const md = src.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').replace(/\0/g, '')
  return parse((html ? fromHtml(md) : md).split('\n'))
}

// ---------- GitHub's HTML: its tags as Markdown, outside fenced code; <details> and <blockquote> as NUL marker lines
// that parse() reads as blocks (src has no NUL of its own). Comments, scripts and styles go whole; entities are
// decoded (punctuation escaped, so &lt;b&gt; stays text)
const NUL = '\0'
const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', mdash: '—', ndash: '–', hellip: '…', copy: '©' }
const decode = (s: string, md = true) =>
  s.replace(/&(#x[\da-f]{1,6}|#\d{1,7}|[a-z]+);/gi, (e, n: string) => {
    const c = n[0] !== '#' ? ENT[n.toLowerCase()] : (x => (x > 0 && x < 0x110000 ? String.fromCodePoint(x) : undefined))(/x/i.test(n[1]) ? parseInt(n.slice(2), 16) : +n.slice(1))
    return c === undefined ? e : md && /[\\`*_~[\]<>]/.test(c) ? `\\${c}` : c // only what inline() would read as a mark: & or " stay as they are (a URL's)
  })
const attr = (attrs: string, name: string) => decode(attrs.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))?.slice(1).find(x => x !== undefined) ?? '', false)
const plain = (html: string) => decode(html.replace(/<[^>]*>/g, ''), false) // a <code>'s or <pre>'s text
const ticks = (t: string) => !t.trim() ? t : (f => `${f}${/^`|`$/.test(t) ? ` ${t} ` : t}${f}`)('`'.repeat(Math.max(0, ...(t.match(/`+/g) ?? []).map(x => x.length)) + 1))
const link = (u: string) => u.trim().replace(/[\s()<>]/g, c => `%${c.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase()}`) // whole inside (…)
function fromHtml(src: string): string {
  if (!/[<&]/.test(src)) return src
  const out: string[] = []
  let chunk: string[] = []
  let fence = ''
  const flush = () => chunk.length && (out.push(htmlMd(chunk.join('\n'))), (chunk = []))
  for (const l of src.split('\n')) {
    const m = l.match(FENCE)
    if (fence) (out.push(l), l.trimStart().startsWith(fence) && (fence = ''))
    else if (m) flush(), (fence = m[1]), out.push(l)
    else chunk.push(l)
  }
  flush()
  return out.join('\n')
}
// tags it knows: as Markdown below, or gone with their text kept; any other stays text as written (Vec<String> in prose)
const DROP = new Set('span sup sub small big u ins mark abbr cite font center picture source section article header footer nav thead tbody tfoot caption figure figcaption dl input label time var samp q g-emoji'.split(' '))
function htmlMd(s: string): string {
  const kept: string[] = [] // code spans, as they are: no tag or entity of theirs is read
  const keep = (t: string) => `\x01${kept.push(t) - 1}\x01`
  s = s
    .replace(/\x01/g, '')
    .replace(/(`+)(?!`)(?:(?!\n[ \t]*\n)[\s\S])*?[^`]\1(?!`)/g, keep) // within a paragraph: a stray ` never takes the HTML after it
    .replace(/<!--[\s\S]*?(?:-->|$)/g, '')
    .replace(/<(script|style|template)\b[\s\S]*?(?:<\/\1\s*>|$)/gi, '')
    .replace(/<pre\b[^>]*>([\s\S]*?)<\/pre\s*>/gi, (_, b: string) => (t => (f => `\n\n${f}\n${t}\n${f}\n\n`)('`'.repeat(Math.max(3, ...(t.match(/`+/g) ?? []).map(x => x.length + 1)))))(plain(b).replace(/^\n|\n$/g, '')))
    .replace(/<(code|kbd|tt)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi, (_, _t, b: string) => keep(ticks(plain(b).replace(/\n/g, ' '))))
    .replace(/<summary\b[^>]*>([\s\S]*?)<\/summary\s*>/gi, (_, b: string) => `\n${NUL}summary ${b.replace(/\s*\n\s*/g, ' ').trim()}\n`)
  const lists: { ordered: boolean; n: number }[] = []
  const links: string[] = []
  const TAG = /<(\/?)([a-z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>|&(?:#x[\da-f]{1,6}|#\d{1,7}|[a-z]+);/gi
  const out = s.replace(TAG, (m, close: string, name?: string, attrs = '') => {
    if (!name) return decode(m)
    const tag = name.toLowerCase()
    const h = tag.match(/^h([1-6])$/)
    if (h) return close ? '\n\n' : `\n\n${'#'.repeat(+h[1])} `
    if (tag === 'a') {
      if (!close) return (u => (links.push(u), u ? '[' : ''))(attr(attrs, 'href'))
      return (u => (u ? `](${link(u)})` : ''))(links.pop())
    }
    if (tag === 'img') return (u => (u ? `![${attr(attrs, 'alt').replace(/[[\]]/g, '')}](${link(u)})` : ''))(attr(attrs, 'src'))
    if (tag === 'b' || tag === 'strong') return '**'
    if (tag === 'i' || tag === 'em') return '*'
    if (tag === 's' || tag === 'del' || tag === 'strike') return '~~'
    if (tag === 'br') return '<br>'
    if (tag === 'hr') return '\n\n---\n\n'
    if (tag === 'ul' || tag === 'ol') return close ? (lists.pop(), lists.length ? '\n' : '\n\n') : (lists.push({ ordered: tag === 'ol', n: 0 }), '\n')
    if (tag === 'li') return close ? '' : (l => `\n${'    '.repeat(Math.max(0, lists.length - 1))}${l?.ordered ? `${++l.n}.` : '-'} `)(lists.at(-1))
    if (['p', 'div', 'tr', 'table', 'dt', 'dd'].includes(tag)) return lists.length ? ' ' : '\n\n' // in a list item: its line goes on
    if (tag === 'td' || tag === 'th') return ' '
    if (tag === 'blockquote') return close ? `\n${NUL}/quote\n\n` : `\n\n${NUL}quote\n`
    if (tag === 'details') return close ? `\n${NUL}/details\n\n` : `\n\n${NUL}details${/\bopen\b/i.test(attrs) ? ' open' : ''}\n`
    return DROP.has(tag) ? '' : m
  })
  return out.replace(/\x01(\d+)\x01/g, (_, n: string) => kept[+n])
}

function parse(lines: string[]): Block[] {
  const out: Block[] = []
  let i = 0
  while (i < lines.length) {
    const l = lines[i]
    let m: RegExpMatchArray | null
    if (!l.trim()) {
      i++
    } else if (l[0] === NUL) {
      // fromHtml's <details> or <blockquote> to its close (nested ones counted); a stray close or summary: nothing
      const kind = l.slice(1).split(' ')[0]
      i++
      if (kind !== 'details' && kind !== 'quote') continue
      const body: string[] = []
      let summary = ''
      for (let depth = 1; i < lines.length; i++) {
        const k = lines[i][0] === NUL ? lines[i].slice(1).split(' ')[0] : ''
        if (k === kind) depth++
        else if (k === `/${kind}` && !--depth) break
        if (kind === 'details' && depth === 1 && k === 'summary' && !summary) summary = lines[i].slice(9).trim() || ' '
        else body.push(lines[i])
      }
      i++
      out.push(kind === 'quote' ? { t: 'quote', blocks: parse(body) } : { t: 'details', open: / open$/.test(l), summary: inline(summary.trim() || 'Details'), blocks: parse(body) })
    } else if ((m = l.match(FENCE))) {
      const fence = m[1]
      const pad = indentOf(l)
      const body: string[] = []
      for (i++; i < lines.length && !lines[i].trimStart().startsWith(fence); i++) body.push(lines[i].slice(Math.min(pad, indentOf(lines[i]))))
      const open = i >= lines.length
      i++
      out.push({ t: 'code', lang: m[2].toLowerCase(), text: body.join('\n'), ...(open && { open: true as const }) })
    } else if (MATH_OPEN.test(l) && mathBlock(lines, i)) {
      const [, tex, next] = mathBlock(lines, i)!
      out.push({ t: 'math', tex })
      i = next
    } else if ((m = l.match(HEADING))) {
      out.push({ t: 'h', level: m[1].length, inl: inline((m[2] ?? '').replace(/\s+#+$/, '')) })
      i++
    } else if (RULE.test(l)) {
      out.push({ t: 'hr' })
      i++
    } else if (QUOTE.test(l)) {
      const body: string[] = []
      while (i < lines.length && lines[i].trim() && (QUOTE.test(lines[i]) || !starts(lines[i]))) body.push(lines[i++].replace(/^ {0,3}> ?/, ''))
      out.push({ t: 'quote', blocks: parse(body) })
    } else if ((m = l.match(LIST))) {
      const [ind, ordered] = [m[1].length, /\d/.test(m[2])]
      const same = (x?: string) => (n => !!n && n[1].length === ind && /\d/.test(n[2]) === ordered)(x?.match(LIST))
      const items: { task?: boolean; blocks: Block[] }[] = []
      while (i < lines.length) {
        if (!lines[i].trim()) {
          // a blank between items keeps the list going
          let j = i
          while (j < lines.length && !lines[j].trim()) j++
          if (!same(lines[j])) break
          i = j
        }
        const n = lines[i].match(LIST)
        if (!n || !same(lines[i])) break
        const pad = ind + n[2].length + 1
        const body = [n[3] ?? '']
        for (i++; i < lines.length; i++) {
          const x = lines[i]
          if (!x.trim()) {
            let j = i
            while (j < lines.length && !lines[j].trim()) j++
            if (j === lines.length || indentOf(lines[j]) <= ind) break
            body.push('')
          } else if (indentOf(x) > ind) body.push(x.slice(Math.min(pad, indentOf(x))))
          else if (starts(x) || !body.at(-1)?.trim()) break
          else body.push(x.trim()) // a paragraph's next line, not indented
        }
        const task = body[0].match(/^\[([ xX])\]\s+(.*)$/)
        if (task) body[0] = task[2]
        items.push({ task: task ? task[1] !== ' ' : undefined, blocks: parse(body) })
      }
      out.push({ t: 'list', ordered, start: ordered ? parseInt(m[2]) : 1, items })
    } else if (l.includes('|') && DELIM.test(lines[i + 1] ?? '') && lines[i + 1].includes('-') && cells(lines[i + 1]).length === cells(l).length) {
      const align = cells(lines[i + 1]).map((c): Align => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : c.startsWith(':') ? 'left' : ''))
      const head = cells(l).map(inline)
      const rows: Inline[][][] = []
      for (i += 2; i < lines.length && lines[i].trim() && lines[i].includes('|'); i++) rows.push(cells(lines[i]).map(inline))
      out.push({ t: 'table', align, head, rows })
    } else {
      const para: string[] = []
      let level = 0
      for (; i < lines.length && lines[i].trim(); i++) {
        if (para.length && /^ {0,3}(=+|-+)\s*$/.test(lines[i])) {
          level = lines[i].trim()[0] === '=' ? 1 : 2 // underlined: a heading
          i++
          break
        }
        if (para.length && starts(lines[i])) break
        para.push(lines[i].trim())
      }
      const inl = inline(para.join('\n'))
      out.push(level ? { t: 'h', level, inl } : { t: 'p', inl })
    }
  }
  return out
}

// $$ at a line's start to the $$ that ends a line, no blank line between (Pandoc's): [, its TeX, the next line's index];
// else (none, or text after the closing one) a paragraph's, its $$…$$ inline
function mathBlock(lines: string[], i: number): [string, string, number] | null {
  const body: string[] = []
  for (let j = i; j < lines.length && lines[j].trim(); j++) {
    body.push(lines[j])
    const all = body.join('\n').trim()
    const end = all.indexOf('$$', 2)
    if (end < 0) continue
    const tex = all.slice(2, end).trim()
    return end === all.length - 2 && tex ? ['', tex, j + 1] : null
  }
  return null
}

// a table row's cells: | a | b | (the outer bars optional, \| a bar in a cell)
function cells(row: string) {
  return row
    .trim()
    .replace(/^\|/, '')
    .replace(/(?<!\\)\|$/, '')
    .split(/(?<!\\)\|/)
    .map(c => c.trim().replace(/\\\|/g, '|'))
}

export function inline(s: string): Inline[] {
  const out: Inline[] = []
  let text = ''
  const push = (x: Inline, n: number) => {
    if (text) out.push(text)
    text = ''
    out.push(x)
    i += n
  }
  let i = 0
  while (i < s.length) {
    const c = s[i]
    const rest = s.slice(i)
    const prev = s[i - 1] ?? ''
    let m: RegExpMatchArray | null
    if (c === '\\' && s[i + 1] === '\n') push({ t: 'br' }, 2)
    else if (c === '\\' && /[!-/:-@[-`{-~]/.test(s[i + 1] ?? '')) (text += s[i + 1]), (i += 2)
    else if (c === '`' && (m = rest.match(/^(`+)(?!`)([\s\S]*?[^`])\1(?!`)/))) push({ t: 'code', text: m[2].replace(/\n/g, ' ').replace(/^ ([\s\S]*) $/, '$1') }, m[0].length)
    else if (c === '$' && (m = rest.match(/^\$\$((?:\\[\s\S]|[^\\$])+?)\$\$/)) && m[1].trim()) push({ t: 'math', tex: m[1].trim(), display: true }, m[0].length)
    else if (c === '$' && (m = rest.match(/^\$(?=[^\s$])((?:\\[\s\S]|[^\\$])*?[^\s\\$])\$(?!\d)/))) push({ t: 'math', tex: m[1] }, m[0].length) // Pandoc's: "$5 and $10" stays text
    else if ((c === '[' || (c === '!' && s[i + 1] === '[')) && (m = rest.match(/^!?\[((?:[^[\]\\]|\\.|\[[^\]]*\])*)\]\(\s*<?([^\s)>]*)>?(?:\s+["'][^"']*["'])?\s*\)/)))
      push(c === '!' ? { t: 'img', src: m[2], alt: m[1] } : { t: 'a', href: m[2], kids: inline(m[1]) }, m[0].length)
    else if (c === '<' && (m = rest.match(/^<((?:https?|laki):\/\/[^\s>]+|mailto:[^\s>]+)>/))) push({ t: 'a', href: m[1], kids: [m[1].replace(/^mailto:/, '')] }, m[0].length)
    else if (c === '<' && (m = rest.match(/^<br\s*\/?>/i))) push({ t: 'br' }, m[0].length)
    else if ((c === 'h' || c === 'l') && !/\w/.test(prev) && (m = rest.match(/^(?:https?|laki):\/\/[^\s<]*[^\s<.,:;"')\]*_~]/))) push({ t: 'a', href: m[0], kids: [m[0]] }, m[0].length) // laki://: in the app
    else if (c === '*' && (m = rest.match(/^\*\*\*(?=\S)([\s\S]*?\S)\*\*\*/))) push({ t: 'b', kids: [{ t: 'i', kids: inline(m[1]) }] }, m[0].length)
    else if ((c === '*' || (c === '_' && !/\w/.test(prev))) && (m = rest.match(c === '*' ? /^\*\*(?=\S)([\s\S]*?\S)\*\*/ : /^__(?=\S)([\s\S]*?\S)__(?!\w)/))) push({ t: 'b', kids: inline(m[1]) }, m[0].length)
    else if ((c === '*' || (c === '_' && !/\w/.test(prev))) && (m = rest.match(c === '*' ? /^\*(?=[^\s*])([\s\S]*?[^\s*])\*(?!\*)/ : /^_(?=[^\s_])([\s\S]*?[^\s_])_(?!\w)/))) push({ t: 'i', kids: inline(m[1]) }, m[0].length)
    else if (c === '~' && (m = rest.match(/^~~(?=\S)([\s\S]*?\S)~~/))) push({ t: 's', kids: inline(m[1]) }, m[0].length)
    else if (c === '\n') {
      // two spaces before it: a line break; else a space
      if (/ {2}$/.test(text)) (text = text.trimEnd()), push({ t: 'br' }, 1)
      else (text += ' '), i++
    } else (text += c), i++
  }
  if (text) out.push(text)
  return out
}

// #10: PR and issue numbers in an answer's text (Reader's; never in code or a link: the caller's): owner/repo#12, #812
// and "PR 812", "PRs 812 and 815", "issue 12" on the workspace's repo (none: only owner/repo#12). A PR named so goes to
// /pull/, else /issues/ (GitHub, and ghCard, send a PR's on). "PR 12, 2024" (a date after a comma) stays text, and so
// does a site's example.com/docs#3 (an owner has no dots)
export type GhRef = { text: string; href: string }
const REFS = /(?<![\w&#/.-])(?:([\w-]+\/[\w.-]+)?#([1-9]\d{0,6})(?![\w-])|\b(PRs?|pull requests?|issues?)\s+(#?[1-9]\d{0,6}(?:(?:\s*,\s*(?:and\s+|or\s+)?|\s+(?:and|or|&)\s+)#?[1-9]\d{0,6})*)(?![\w-]))/gi
export const REF_HINT = /#[1-9]|\b(?:PRs?|pull requests?|issues?)\s+#?[1-9]/i
export function ghRefs(s: string, repo?: string): (string | GhRef)[] {
  const out: (string | GhRef)[] = []
  let at = 0
  const ref = (text: string, n: string, r: string | undefined, pull: boolean, i: number) => {
    if (!r) return
    out.push(s.slice(at, i), { text, href: `https://github.com/${r}/${pull ? 'pull' : 'issues'}/${n}` })
    at = i + text.length
  }
  for (const m of s.matchAll(REFS)) {
    if (m[2]) ref(m[0], m[2], m[1] ?? repo, false, m.index)
    else if (!/,\s*(?:19|20)\d\d(?!\d)/.test(m[4])) {
      const pull = !/^issue/i.test(m[3])
      const from = m.index + m[0].length - m[4].length
      for (const n of m[4].matchAll(/#?([1-9]\d{0,6})/g)) ref(n[0], n[1], repo, pull, from + n.index)
    }
  }
  out.push(s.slice(at))
  return out.filter(x => x !== '')
}

// ---------- as HTML text (a shared tab's page, the UI kit's markdown element): every string escaped (the tree holds no
// HTML); links http(s) and mailto only
export const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const url = (u: string) => (/^(https?:|mailto:)/i.test(u) ? esc(u) : '')
const TAG = { b: 'strong', i: 'em', s: 's' } as const
function inl(xs: Inline[]): string {
  return xs
    .map(x => {
      if (typeof x === 'string') return esc(x)
      if (x.t === 'math') return esc(texOf(x)) // as written: no KaTeX in a page of text
      if (x.t === 'code') return `<code>${esc(x.text)}</code>`
      if (x.t === 'br') return '<br>'
      if (x.t === 'img') return url(x.src) ? `<img src="${url(x.src)}" alt="${esc(x.alt)}" loading="lazy" referrerpolicy="no-referrer">` : esc(x.alt)
      if (x.t === 'a') return url(x.href) ? `<a href="${url(x.href)}" target="_blank" rel="noopener noreferrer nofollow">${inl(x.kids)}</a>` : inl(x.kids)
      return `<${TAG[x.t]}>${inl(x.kids)}</${TAG[x.t]}>`
    })
    .join('')
}
const al = (a: string) => (a ? ` class="${a}"` : '') // a class: the page's CSP has no inline styles
function html(bs: Block[]): string {
  return bs
    .map(b => {
      switch (b.t) {
        case 'h':
          return `<h${b.level}>${inl(b.inl)}</h${b.level}>`
        case 'p':
          return `<p>${inl(b.inl)}</p>`
        case 'code':
          return `<pre><code>${esc(b.text)}</code></pre>`
        case 'math':
          return `<p>${esc(texOf(b, true))}</p>`
        case 'quote':
          return `<blockquote>${html(b.blocks)}</blockquote>`
        case 'hr':
          return '<hr>'
        case 'details':
          return `<details${b.open ? ' open' : ''}><summary>${inl(b.summary)}</summary>${html(b.blocks)}</details>`
        case 'list': {
          const tag = b.ordered ? 'ol' : 'ul'
          const items = b.items.map(i => `<li>${i.task === undefined ? '' : `<input type="checkbox" disabled${i.task ? ' checked' : ''}> `}${html(i.blocks)}</li>`).join('')
          return `<${tag}${b.ordered && b.start !== 1 ? ` start="${b.start}"` : ''}>${items}</${tag}>`
        }
        case 'table':
          return `<div class="tw"><table><thead><tr>${b.head.map((c, k) => `<th${al(b.align[k])}>${inl(c)}</th>`).join('')}</tr></thead><tbody>${b.rows.map(r => `<tr>${r.map((c, k) => `<td${al(b.align[k])}>${inl(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
      }
    })
    .join('')
}

export const markdownHtml = (src: string) => html(markdown(src))
// Copy a table (MarkdownView's MdTable): a cell's words (a link's, code's text, a picture's alt), then the whole table
// as Markdown (| escaped), CSV (a cell with a comma, a quote or a line break quoted, its quotes doubled) or HTML (one
// table, its cells escaped as inl does, aligned inline: what Mail, Docs or Word paste as a table). test/markdown.test.ts
export type Table = Extract<Block, { t: 'table' }>
export const cellText = (c: Inline[]): string => c.map(x => (typeof x === 'string' ? x : x.t === 'math' ? texOf(x) : x.t === 'code' ? x.text : x.t === 'img' ? x.alt : x.t === 'br' ? ' ' : cellText(x.kids))).join('').replace(/\s+/g, ' ').trim()
export function tableAs(b: Table, as: 'md' | 'csv' | 'html'): string {
  const rows = [b.head, ...b.rows].map(r => b.head.map((_, i) => r[i] ?? []))
  if (as === 'csv') return rows.map(r => r.map(c => (t => (/[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t))(cellText(c))).join(',')).join('\n')
  if (as === 'md') {
    const line = (r: string[]) => `| ${r.join(' | ')} |`
    const rule = b.head.map((_, i) => ({ left: ':---', center: ':---:', right: '---:' })[b.align[i] as string] ?? '---')
    const [head, ...body] = rows.map(r => r.map(c => cellText(c).replace(/\|/g, '\\|')))
    return [line(head), line(rule), ...body.map(line)].join('\n')
  }
  const st = (i: number) => (b.align[i] ? ` style="text-align:${b.align[i]}"` : '')
  return `<table><thead><tr>${rows[0].map((c, i) => `<th${st(i)}>${inl(c)}</th>`).join('')}</tr></thead><tbody>${rows.slice(1).map(r => `<tr>${r.map((c, i) => `<td${st(i)}>${inl(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`
}
// a line break kept as one (chat-like: a card's words as written): a <br> at a line's end (inline's own; a backslash
// would end up in a link the line ends with), not in a fence, on a heading or table row, nor before a line that starts
// a block (a list item, a quote…)
const STARTS = /^\s*([-*+]\s|\d+[.)]\s|#|>|\||```|~~~|[-=]{2,}\s*$)/ // the last: a heading's underline
export function lineBreaks(src: string) {
  let fence = false
  return src
    .split('\n')
    .map((l, i, all) => {
      if (/^\s*(```|~~~)/.test(l)) return (fence = !fence), l
      const next = all[i + 1]
      return !fence && l.trim() && next?.trim() && !STARTS.test(next) && !/^\s*(#|\|)/.test(l) && !/(\\| {2})$/.test(l) ? `${l}<br>` : l // a backslash or two spaces: a break already (`\<br>` would show the tag)
    })
    .join('\n')
}
// a picture as its link: a page that loads nothing from elsewhere (a shared tab's, a card on screen)
export const imgsAsLinks = (h: string) => h.replace(/<img src="([^"]*)" alt="([^"]*)"[^>]*>/g, (_, src, alt) => `<a href="${src}" target="_blank" rel="noopener noreferrer nofollow">${alt || src}</a>`)

// X18, V22: a paragraph that is only a link, an image or a path in backticks (a line of its own), or a bare absolute
// path (as code): what it points at, and which; whoever draws a chat (a bot's) may show it as a card
// V22: a paragraph that is only pictures or videos (Markdown images, links or backticked paths, each a file by its
// extension, never a URL): their refs, in order; a path inside a sentence isn't one (undefined)
export const MEDIA_REF = /\.(png|jpe?g|webp|gif|svg|mp4|webm|mov)$/i
export function mediaRefs(inl: Inline[]): string[] | undefined {
  const parts = inl.filter(x => (typeof x === 'string' ? x.trim() : x.t !== 'br'))
  const refs = parts.map(x => (typeof x === 'string' ? '' : x.t === 'img' ? x.src : x.t === 'a' ? x.href : x.t === 'code' ? x.text.trim() : ''))
  return refs.length && refs.every(r => MEDIA_REF.test(r) && !/^[a-z][\w+.-]*:(?!\/\/\/)/i.test(r)) ? refs : undefined
}
// pictures and videos a chat's answer names among its words (an absolute path or file:///: backticked, a link, bare), each
// once, MEDIA_NAMED at most: a row of them under it (Ai.tsx). Not a paragraph of them alone that MarkdownView draws in
// place (LoneP: mediaRefs), but a list item's first one, drawn as its line
const MEDIA_NAMED = 6
const MEDIA_PATH = /(?<![\w/.:@-])(?:file:\/\/)?\/(?:[\w@.+-]+\/)*[\w@.+-]+\.(?:png|jpe?g|webp|gif|svg|mp4|webm|mov)(?![\w/])/gi
export function mediaNamed(tree: Block[]): string[] {
  const out = new Set<string>()
  const add = (r: string) => void (/^(file:\/\/)?\//i.test(r) && MEDIA_REF.test(r) && out.add(r.replace(/^file:\/\//i, '')))
  const inline = (xs: Inline[]): void =>
    xs.forEach(x => (typeof x === 'string' ? [...x.matchAll(MEDIA_PATH)].forEach(m => add(m[0])) : x.t === 'code' ? add(x.text.trim()) : x.t === 'img' ? add(x.src) : x.t === 'a' ? (add(x.href), inline(x.kids)) : 'kids' in x ? inline(x.kids) : undefined))
  const blocks = (bs: Block[]): void =>
    bs.forEach(b => {
      if (b.t === 'p') return void (mediaRefs(b.inl) || inline(b.inl))
      if (b.t === 'h') inline(b.inl)
      if (b.t === 'quote' || b.t === 'details') blocks(b.blocks)
      if (b.t === 'table') [b.head, ...b.rows].flat().forEach(inline)
      if (b.t === 'list') b.items.forEach(({ blocks: [first, ...more] }) => (first?.t === 'p' ? (inline(first.inl), blocks(more)) : blocks([first, ...more].filter(Boolean))))
    })
  blocks(tree)
  return [...out].slice(0, MEDIA_NAMED)
}
export function loneRef(inl: Inline[]): { ref: string; as: 'a' | 'img' | 'code' } | undefined {
  const parts = inl.filter(x => typeof x !== 'string' || x.trim())
  const x = parts.length === 1 ? parts[0] : undefined
  if (typeof x === 'string') return /^(file:\/\/)?\/\S+$/.test(x.trim()) ? { ref: x.trim(), as: 'code' } : undefined
  if (!x) return undefined
  if (x.t === 'a') return { ref: x.href, as: 'a' }
  if (x.t === 'img') return { ref: x.src, as: 'img' }
  if (x.t === 'code') return { ref: x.text.trim(), as: 'code' }
  return undefined
}

// L1: Markdown as BlockNote's blocks, for a note or a To-dos line written by Laki AI or a bot (laki_notes: Notes.tsx
// and TodoList.tsx draw blocks): a line each, a heading (#–###), a checklist, bullet or numbered item, else a paragraph.
// ponytail: plain text in each (bold, links and code inline stay as typed; nesting flat); BlockNote's own parser is the
// renderer's, so a richer note is one the user writes there
export function noteBlocks(md: string) {
  const props = { textColor: 'default', backgroundColor: 'default', textAlignment: 'left' }
  const block = (type: string, text: string, more: object = {}) => ({ id: crypto.randomUUID(), type, props: { ...props, ...more }, content: text ? [{ type: 'text', text, styles: {} }] : [], children: [] })
  return md
    .split('\n')
    .filter(l => l.trim())
    .map(l => {
      let m: RegExpExecArray | null
      if ((m = /^(#{1,3})\s+(.*)$/.exec(l))) return block('heading', m[2].trim(), { level: m[1].length })
      if ((m = /^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/.exec(l))) return block('checkListItem', m[2].trim(), { checked: m[1] !== ' ' })
      if ((m = /^\s*[-*+]\s+(.*)$/.exec(l))) return block('bulletListItem', m[1].trim())
      if ((m = /^\s*\d+[.)]\s+(.*)$/.exec(l))) return block('numberedListItem', m[1].trim())
      return block('paragraph', l.trim())
    })
}

// L1: To-dos' items (laki_notes' done, notes.ts todoListSave's tick): a checklist item whose text has the words gets checked; its line in the Markdown too
type NoteBlock = { type?: string; props?: Record<string, unknown>; content?: unknown; children?: NoteBlock[] }
const blockText = (c: unknown): string => (Array.isArray(c) ? c.map(x => (x && typeof x === 'object' ? (String((x as { text?: unknown }).text ?? '') || blockText((x as { content?: unknown }).content)) : '')).join('') : '')
export function todoTick(l: { blocks: NoteBlock[]; md: string }, words: string, checked: boolean) {
  const w = words.trim().toLowerCase()
  if (!w) throw new Error('done: words of the line to tick')
  let hit: string | undefined
  const walk = (bs: NoteBlock[]): NoteBlock[] => bs.map(b => (hit === undefined && b.type === 'checkListItem' && !!b.props?.checked !== checked && blockText(b.content).toLowerCase().includes(w) ? ((hit = blockText(b.content)), { ...b, props: { ...b.props, checked } }) : { ...b, children: walk(b.children ?? []) }))
  const blocks = walk(l.blocks)
  if (hit === undefined) throw new Error(`no ${checked ? 'open' : 'ticked'} item with “${words.trim()}” in To-dos`)
  const lines = l.md.split('\n')
  const plain = (x: string) => x.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').toLowerCase() // a link's words, its URL out
  const at = lines.findIndex(x => (checked ? /^\s*[-*+]\s+\[ \]\s/ : /^\s*[-*+]\s+\[[xX]\]\s/).test(x) && plain(x).includes(w)) // the one in the state it leaves
  if (at >= 0) lines[at] = lines[at].replace(/\[[ xX]\]/, checked ? '[x]' : '[ ]')
  return { blocks, md: lines.join('\n'), item: hit }
}
