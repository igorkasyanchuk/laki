// Markdown as React nodes (markdown.ts' tree: nothing in it is HTML), for a file's preview, a PR's description and
// review comments; links open in the browser. A ```mermaid block is a diagram: mermaid's SVG (securityLevel strict:
// its labels are text, no scripts or links), the library loaded the first time one shows. Math ($x$, $$…$$: markdown.ts)
// is KaTeX's, loaded the first time a formula shows
import { createContext, Fragment, memo, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { openExternal } from './api'
import { highlight } from './highlight'
import { BARE_PATH, canRun, pathAt, proposalOf, runText, sealed, userParts, wholePage } from './text'
import { Icon, type IconName, keep, load, type MenuItem, useMenu, useNear, ZoomPic } from './ui'
import { type Block, ghRefs, type Inline, loneRef, mediaRefs, markdown, REF_HINT, type Table, tableAs, texOf } from '../../shared/markdown'
import type { GhRef } from '../../shared/markdown'
import { usePeek } from './LinkPeek'
import { hexOf } from './color'
import { type PeekKind, peekOf, type PeekText } from './peek'
import { picHost, picLoad, useWebPic } from './webPics'
import { type RunTo, runTargets } from './links'

// a Markdown file as the page it's written to be (markdown.ts' tree, as React nodes: nothing in it is HTML); links
// open in the browser, images show as links (a preview fetches nothing)
// html: GitHub's text or a repo's file, its HTML (<details>, <a>, <ul>…) read as GitHub shows it (markdown.ts)
// chat: an agent's or Laki AI's answer (Reader, the AI page, Side chat): a ```diff block there is a change it proposes,
// drawn as a diff (Proposal); in a file or a PR's text it stays code
// memo: drawn again only as its text changes, not with the page around it (Laki AI's thread at each key typed in its
// box, the Reader's 400 messages at each read: every code block highlighted again)
export const Markdown = memo(function Markdown({ src, html, chat }: { src: string; html?: boolean; chat?: boolean }) {
  const tree = useMemo(() => markdown(src, html), [src, html])
  const tos = useMemo(() => (chat ? runTargets(tree) : undefined), [tree, chat])
  const md = <div className="md">{tree.map(mdBlock)}</div>
  return chat ? <InChat.Provider value><RunTos.Provider value={tos}>{md}</RunTos.Provider></InChat.Provider> : md
})
const InChat = createContext(false)
const RunTos = createContext<Map<Block, RunTo> | undefined>(undefined) // U355: where each shell block of the message runs
// a ```laki-ui block (UI kit JSON): drawn by whoever provides it (the Reader, a chat's Message: UiBlock.tsx), else as
// code; F15: one whose fence isn't closed yet (an answer still being written), a muted line, not half a JSON
export const UiBlocks = createContext<((json: string) => React.ReactNode) | undefined>(undefined)
const UiFence = ({ text, open }: { text: string; open?: boolean }) => {
  const draw = useContext(UiBlocks)
  return draw ? open ? <p className="muted small">drawing…</p> : draw(text) : <Code text={text} lang="json" />
}

// X18, V22: a paragraph that is only a link, an image or a path in backticks (markdown.ts loneRef): whoever provides it (a
// bot's chat) may draw it as a card (a page, a picture); it gets the paragraph as it would be drawn, to fall back to
export const LoneRefs = createContext<((r: { ref: string; as: 'a' | 'img' | 'code' }, p: React.ReactNode) => React.ReactNode) | undefined>(undefined)
// V22: a paragraph of pictures or videos alone (markdown.ts mediaRefs): whoever provides it (a chat: ChatMedia.tsx) draws
// them; it gets the paragraph as it would be drawn, for what it may not show
export const ChatMedia = createContext<((refs: string[], p: React.ReactNode) => React.ReactNode) | undefined>(undefined)
function LoneP({ inl }: { inl: Inline[] }) {
  const draw = useContext(LoneRefs)
  const media = useContext(ChatMedia)
  const p = <p>{inl.map(mdInline)}</p>
  const refs = media && mediaRefs(inl)
  if (refs) return media(refs, p)
  const r = draw && loneRef(inl)
  return r ? draw(r, p) : p
}

// F6: a chat's shell block run in a terminal of the workspace: whoever provides it (the Reader) types it there, no Enter
// (same: ⌥-click, into a shell tab that's there instead of a new one; to: where the message's link before it points,
// U355, name: its workspace's). here: a workspace is open, for a block no link names one for
export type RunIn = { run: (text: string, same?: boolean, to?: RunTo) => unknown; name: (to: RunTo) => string | undefined; here: boolean }
export const RunCode = createContext<RunIn | undefined>(undefined)
// #8: a path in a chat's answer (in backticks, a relative link, or bare in prose) that is a file of the workspace: a link
// with the file's icon; a click opens it in the app at its line, ⌘-click in the editor. Whoever provides it (the Reader)
// knows the files: has gives the path in the workspace, or nothing
export const FileRefs = createContext<{ has: (p: string) => string | undefined; open: (path: string, line?: number, editor?: boolean) => void; tip?: string /* what a click and ⌘-click do there */; peek?: (path: string, kind: PeekKind) => Promise<PeekText | undefined | null> /* U165: its hover card's */ } | undefined>(undefined)
// a file's icon by what it is, before its name in an answer
const KINDS: [RegExp, IconName][] = [[/\.(png|jpe?g|gif|webp|svg|avif|heic|ico)$/i, 'fileImage'], [/\.(mp4|webm|mov|m4v)$/i, 'film'], [/\.(md|markdown|mdx|txt|pdf|docx?|rtf)$/i, 'fileText'], [/\.(csv|tsv|xlsx?)$/i, 'table'], [/\.(zip|t?gz|tar|dmg|7z)$/i, 'fileZip'], [/\.(tsx?|jsx?|mjs|cjs|py|rb|go|rs|java|kt|swift|c|h|cc|cpp|cs|php|sh|zsh|sql|css|scss|html?|vue|svelte|json|ya?ml|toml)$/i, 'fileCode']]
const fileKind = (path: string): IconName => KINDS.find(([re]) => re.test(path))?.[1] ?? 'file'
function FileRef({ text, kids, code }: { text: string; kids?: React.ReactNode; code?: boolean }) {
  const refs = useContext(FileRefs)
  const at = pathAt(text)
  const path = at && refs?.has(at.path)
  const shown = kids ?? (code ? <code>{text}</code> : text)
  // U165: a Markdown file, a text or a picture: its card on a hover (no card for the rest, .env's among them: its path's tip)
  const kind = path && refs?.peek ? peekOf(path) : undefined
  const [bare, setBare] = useState(false) // nothing to show after all
  const tip = refs?.tip ?? 'click: open it here · ⌘-click: in your editor'
  const open = () => path && refs!.open(path, at!.line)
  const { on, card } = usePeek(kind && path ? (x, y) => ({ uri: path, x, y, read: () => refs!.peek!(path, kind) }) : undefined, { onOpen: open, onFile: open, says: 'click to open', onNone: () => setBare(true) })
  if (!path) return kids ? <a data-tip={text} onClick={e => e.preventDefault()}>{kids}</a> : <>{shown}</> // a relative link: shown, not followed
  return (
    <>
      <a className="md-file" href="#" data-tip={kind && !bare ? undefined : `${path}${at.line ? `:${at.line}` : ''} · ${tip}`} {...on} onClick={e => (e.preventDefault(), refs!.open(path, at.line, e.metaKey))}>
        <Icon name={fileKind(path)} size={11} />
        {shown}
      </a>
      {card}
    </>
  )
}
// prose with its bare paths (one with a /) as links
function Prose({ text }: { text: string }) {
  const refs = useContext(FileRefs)
  if (!refs) return <>{text}</>
  const out: React.ReactNode[] = []
  let at = 0
  for (const m of text.matchAll(BARE_PATH)) {
    out.push(text.slice(at, m.index), <FileRef key={m.index} text={m[0]} />)
    at = m.index + m[0].length
  }
  out.push(text.slice(at))
  return <>{out}</>
}
// #10: an answer's PR and issue numbers (markdown.ts ghRefs) as links to GitHub with its hover card (LinkPeek), where
// the Reader says the workspace's repo ({} with none: owner/repo#12 only); off in a link's words and everywhere else
export const GhRepo = createContext<{ repo?: string } | undefined>(undefined)
function Refs({ text }: { text: string }) {
  const gh = useContext(GhRepo)
  const parts = gh ? ghRefs(text, gh.repo) : [text]
  return <>{parts.map((p, i) => (typeof p !== 'string' ? <GhLink key={i} r={p} /> : p.includes('/') ? <Prose key={i} text={p} /> : p))}</>
}
function GhLink({ r }: { r: GhRef }) {
  const { on, card } = usePeek((x, y) => ({ uri: r.href, x, y }))
  return (
    <>
      <a className="md-ref" href={r.href} {...on} onClick={e => (e.preventDefault(), openExternal(r.href))}>
        {r.text}
      </a>
      {card}
    </>
  )
}
// a formula: KaTeX's HTML (trust off: no \href, \url or \html* commands, so nothing in it links or runs), the TeX as
// written while it loads or when KaTeX can't read it (its error the tip). katex/contrib/copy-tex: a selection copied
// with formulas in it gives their $TeX$. ponytail: every font format KaTeX's CSS names is bundled (woff2 is all Electron
// reads); and Notes' and Specs' editors (BlockNote) show $x$ as typed
let katex: Promise<typeof import('katex').default> | undefined
const loadKatex = () => (katex ??= Promise.all([import('katex'), import('katex/dist/katex.min.css'), import('katex/contrib/copy-tex')]).then(([k]) => k.default))
function MathTex({ tex, display, block }: { tex: string; display?: boolean; block?: boolean }) {
  const [out, setOut] = useState<{ html?: string; err?: string }>({})
  useEffect(() => {
    let live = true
    const fail = (e: unknown) => live && setOut({ err: (e as Error).message })
    void loadKatex().then(k => {
      if (!live) return
      try {
        setOut({ html: k.renderToString(tex, { displayMode: !!(display || block), throwOnError: true, trust: false, strict: 'ignore', maxSize: 50, maxExpand: 500 }) })
      } catch (e) {
        fail(e)
      }
    }, fail)
    return () => void (live = false)
  }, [tex, display, block])
  const raw = texOf({ tex, display }, block)
  if (!out.html) return <span className={`md-math-raw${out.err ? ' bad' : ''}`} data-tip={out.err ? `Not drawn: ${out.err}` : undefined}>{raw}</span>
  return <span className={display ? 'md-math-d' : 'md-math-i'} dangerouslySetInnerHTML={{ __html: out.html }} />
}
// $$…$$ on lines of its own: a card that scrolls sideways when it's wide, with Copy LaTeX
function MathBlock({ tex }: { tex: string }) {
  const [copied, setCopied] = useState('')
  const copy = () => void navigator.clipboard.writeText(tex).then(() => (setCopied('ok'), setTimeout(() => setCopied(''), 1500)), () => (setCopied('no'), setTimeout(() => setCopied(''), 2000)))
  return (
    <div className="md-math">
      <div className="md-math-body">
        <MathTex tex={tex} block />
      </div>
      <button type="button" className="md-table-copy" aria-label={copied === 'no' ? 'Not copied: the clipboard refused' : copied ? 'Copied' : 'Copy LaTeX'} data-tip={copied === 'no' ? 'Not copied: the clipboard refused' : 'Copy LaTeX'} onClick={copy}>
        <Icon name={copied === 'no' ? 'x' : copied ? 'check' : 'copy'} size={12} />
      </button>
    </div>
  )
}
// U164: a chat's code with its long lines wrapped: one choice for every block of this window, kept
const wrap = { on: load('laki.codeWrap', false), heard: new Set<() => void>() }
const wrapSet = (on: boolean) => ((wrap.on = on), keep('laki.codeWrap', on), wrap.heard.forEach(f => f()))
const wrapHear = (f: () => void) => (wrap.heard.add(f), () => void wrap.heard.delete(f))
function Code({ text, lang, of }: { text: string; lang?: string; of?: Block }) {
  const wrapped = useSyncExternalStore(wrapHear, () => wrap.on)
  const chat = useContext(InChat)
  const run = useContext(RunCode)
  const tos = useContext(RunTos)
  const to = of && tos?.get(of)
  const toName = to && run?.name(to)
  const [copied, setCopied] = useState(false)
  const [shown, setShown] = useState(false) // a whole page's or a Markdown block's: its preview instead of the code
  const pre = (
    <pre>
      <code>
        {highlight(`x.${lang || 'txt'}`, text).map((l, i) => (
          <Fragment key={i}>
            {i > 0 && '\n'}
            {l.map(([c, t], j) => (c ? <span key={j} className={c}>{t}</span> : t))}
          </Fragment>
        ))}
      </code>
    </pre>
  )
  if (!chat) return pre
  const n = text.replace(/\n$/, '').split('\n').length
  const page = (lang === 'html' || lang === 'htm') && wholePage(text)
  const doc = /^(md|markdown)$/i.test(lang ?? '') && !!text.trim()
  // a chat's block: a head with its language and lines, Copy (a check a moment after) and Run; a whole HTML page or a
  // Markdown text (release notes, a README's draft), Code | Preview, the code first; Copy is the code's either way
  return (
    <div className={wrapped ? 'md-code wrapped' : 'md-code'}>
      <div className="md-code-head">
        <span className="md-code-lang">{lang || 'text'}</span>
        <span className="muted">
          {n} line{n === 1 ? '' : 's'}
        </span>
        <span className="grow" />
        {(page || doc) && (
          <span className="seg md-code-seg">
            <button type="button" className={shown ? '' : 'on'} aria-pressed={!shown} onClick={() => setShown(false)}>
              Code
            </button>
            <button type="button" className={shown ? 'on' : ''} aria-pressed={shown} data-tip={page ? 'The page drawn here: no scripts, and it loads nothing by itself' : 'The text as it reads, its Markdown drawn'} onClick={() => setShown(true)}>
              Preview
            </button>
          </span>
        )}
        {run && (to || run.here) && canRun(lang, text) && (
          <button type="button" className="link small md-run" data-tip={to ? `Typed in ${toName ?? to.ws}, which the message links to: press ⏎ there to run it` : 'A new shell tab with it typed: press ⏎ there to run it. ⌥-click: into the last shell tab'} onClick={e => run.run(runText(text), e.altKey, to)}>
            ▷ Run{toName && ` in ${toName}`}
          </button>
        )}
        {!((page || doc) && shown) && (
          <button type="button" className="link small" aria-pressed={wrapped} data-tip="Long lines on several rows, in every code block of the chats" onClick={() => wrapSet(!wrapped)}>
            Wrap
          </button>
        )}
        <button type="button" className="link small md-copy" aria-label={copied ? 'Copied' : 'Copy the code'} onClick={() => void navigator.clipboard.writeText(text).then(() => (setCopied(true), setTimeout(() => setCopied(false), 1500)), () => {})}>
          <Icon name={copied ? 'check' : 'copy'} size={12} /> {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      {page && shown ? <iframe className="md-code-page" title="The page's preview" sandbox="" srcDoc={sealed(text)} /> : doc && shown ? <DocShown text={text} /> : pre}
    </div>
  )
}
// a Markdown block drawn, as a file's preview is: what's in it is text to read, not the chat's (its own code has no Run,
// a diff isn't a change it proposes, a laki-ui block stays code)
const DocShown = ({ text }: { text: string }) => (
  <InChat.Provider value={false}>
    <UiBlocks.Provider value={undefined}>
      <div className="md-code-doc">
        <Markdown src={text} html />
      </div>
    </UiBlocks.Provider>
  </InChat.Provider>
)
// a ```diff block in a chat: red and green lines, each file's name, the numbers its @@ heads give (text.ts' proposalOf);
// nothing is applied: it's what the agent proposes. Elsewhere, or not a diff, plain code
function DiffBlock({ text, lang }: { text: string; lang: string }) {
  const chat = useContext(InChat)
  const lines = useMemo(() => (chat ? proposalOf(text) : null), [chat, text])
  if (!lines) return <Code text={text} lang={lang} />
  const w = `${String(lines.reduce((m, l) => Math.max(m, l.old ?? 0, l.new ?? 0), 0)).length}ch`
  const nums = lines.some(l => l.old !== undefined || l.new !== undefined)
  const files = lines.filter(l => l.kind === 'file')
  return (
    <div className="md-diff">
      <div className="md-diff-head">
        <span className="md-diff-tag">Proposal</span>
        {files.length === 1 && <span className="md-diff-file">{files[0].text}</span>}
        <span className="md-diff-says">not applied</span>
      </div>
      <div className="sp-diff">
        {lines.map((l, i) =>
          l.kind === 'file' ? (
            files.length > 1 && (
              <div key={i} className="dl md-diff-name">
                {l.text}
              </div>
            )
          ) : (
            <div key={i} className={`dl${l.kind === 'add' ? ' dl-add' : l.kind === 'del' ? ' dl-del' : l.kind === 'hunk' ? ' dl-hunk' : ''}`}>
              {nums && l.kind !== 'hunk' && (
                <>
                  <span className="dl-n" style={{ width: w }}>{l.old ?? ''}</span>
                  <span className="dl-n" style={{ width: w }}>{l.new ?? ''}</span>
                </>
              )}
              {l.kind === 'hunk' ? l.text : `${l.kind === 'add' ? '+' : l.kind === 'del' ? '-' : ' '}${l.text}`}
            </div>
          ),
        )}
      </div>
    </div>
  )
}

// Outline (Go to heading…): a rendered Markdown page's headings as a menu's items, under the menu's filter box. Read
// from the page, not the source (a raw <h2> counts, and the scroll lands on the one picked), each indented by its level
export function outlineItems(root: Element | null | undefined): MenuItem[] {
  const hs = [...(root?.querySelectorAll('.md :is(h1, h2, h3, h4, h5, h6)') ?? [])].filter(h => h.textContent?.trim())
  if (!hs.length) return [{ head: 'No headings' }]
  const top = Math.min(...hs.map(h => Number(h.tagName[1])))
  return [{ filter: 'Go to heading…' }, ...hs.map(h => ({ label: '\u00a0\u00a0\u00a0'.repeat(Number(h.tagName[1]) - top) + h.textContent!.trim(), run: () => h.scrollIntoView({ block: 'start' }) }))]
}

// V111: your own message in the Reader: as you typed it, only its code drawn as the answers' is, with no Run (text.ts
// userParts). memo: a long paste is read once, not with each read of the chat
export const UserText = memo(function UserText({ text }: { text: string }) {
  const parts = useMemo(() => userParts(text), [text])
  return (
    <InChat.Provider value>
      <RunCode.Provider value={undefined}>
        {parts.map((p, i) => ('text' in p ? <Fragment key={i}>{linkify(p.text)}</Fragment> : 'lang' in p ? <div key={i} className="md rd-you-code"><Code text={p.code} lang={p.lang} /></div> : <code key={i}>{linkify(p.code)}</code>))}
      </RunCode.Provider>
    </InChat.Provider>
  )
})

// plain text with its web addresses as links that open in the browser (Reader's messages and steps), laki:// ones in
// the app; an address ends before the punctuation after it, as markdown.ts' bare ones do
const URL_IN = /\b(?:https?|laki):\/\/[^\s<>"'`]*[^\s<>"'`.,:;!?)\]}*_~]/g
export function linkify(s: string): React.ReactNode[] {
  const out: React.ReactNode[] = []
  let at = 0
  for (const m of s.matchAll(URL_IN)) {
    out.push(s.slice(at, m.index), webLink(m[0], m.index, m[0]))
    at = m.index + m[0].length
  }
  out.push(s.slice(at))
  return out
}
// a web link; where the chat pins links (the Reader: PinLink), a pin beside it on hover keeps it first in its
// workspace's Links (linkPin)
export const PinLink = createContext<((url: string, title: string) => void) | undefined>(undefined)
// a picture from another site in an answer: a box that says where it's from, the picture at a click (webPics.ts), in
// the link it's in too (a badge: the click loads it, the next one follows the link). Elsewhere (a file's preview, a PR's
// text), and one Laki can't load (http, an older daemon): its link, as before
function WebPic({ src, alt }: { src: string; alt: string }) {
  const pic = useWebPic(src)
  const chat = useContext(InChat)
  const linked = useContext(InLink)
  const [gone, setGone] = useState('') // the address it failed at
  const url = chat && gone !== pic.src ? pic.src : ''
  if (!url) return linked ? <>🖼 {alt || 'image'}</> : <WebLink href={src} kids={`🖼 ${alt || 'image'}`} title={alt} />
  if (pic.on) return <img className="md-pic" src={url} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={() => setGone(url)} />
  return (
    <button type="button" className="md-pic-ask" data-tip={src} onClick={e => (e.preventDefault(), e.stopPropagation(), picLoad(src))}>
      <Icon name="image" size={12} /> Load picture · {picHost(src)}{alt && <span className="md-pic-alt">{alt}</span>}
    </button>
  )
}
const InLink = createContext(false)
function WebLink({ href, kids, title }: { href: string; kids: React.ReactNode; title?: string }) {
  const pin = useContext(PinLink)
  const chat = useContext(InChat)
  const a = (
    <a href={href} data-tip={href} onClick={e => (e.preventDefault(), openExternal(href))}>
      {chat && /^https?:/i.test(href) && <Icon name="globe" size={11} />}
      {kids}
    </a>
  )
  if (!pin || !/^https?:\/\//i.test(href)) return a
  return (
    <span className="md-web">
      {a}
      <button type="button" className="md-pin" aria-label="Pin to this workspace's Links" data-tip="Pin to this workspace's Links: first there, one click to open" onClick={() => pin(href, title ?? '')}>
        <Icon name="pin" size={11} />
      </button>
    </span>
  )
}
const webLink = (href: string, k: number, kids: React.ReactNode, title?: string) => <WebLink key={k} href={href} kids={kids} title={title} />
const plain = (xs: Inline[]): string => xs.map(x => (typeof x === 'string' ? x : x.t === 'code' ? x.text : 'kids' in x ? plain(x.kids) : '')).join('')

// Markdown in a few lines (a PR's description, a review comment), Show more for the rest
export function Folded({ text, lines, html }: { text: string; lines: number; html?: boolean }) {
  const el = useRef<HTMLDivElement>(null)
  const [whole, setWhole] = useState(false)
  const [long, setLong] = useState(false) // taller than the fold
  useLayoutEffect(() => {
    const d = el.current
    if (!d || whole) return
    const fit = () => setLong(d.scrollHeight > d.clientHeight + 2)
    fit()
    const ro = new ResizeObserver(fit) // the panel's width
    ro.observe(d)
    return () => ro.disconnect()
  }, [text, whole])
  return (
    <div className="folded">
      <div ref={el} className={whole ? 'fold-body' : `fold-body fold${long ? ' cut' : ''}`} style={{ '--lines': lines } as React.CSSProperties}>
        <Markdown src={text} html={html} />
      </div>
      {(long || whole) && (
        <button className="link fold-more" aria-expanded={whole} onClick={() => setWhole(!whole)}>
          {whole ? 'Show less' : 'Show more'}
        </button>
      )}
    </div>
  )
}
// A chart is an <img> of mermaid's SVG, not the SVG in the page: a brainstorm's 50 charts inline were 18,000 elements,
// laid out again as each next chart measured its text (a mind map: 0.45 s on an empty page, 1.6 s with them; the app
// stuck for a minute). Drawn as it nears the screen, one at a time with the app's keys and clicks between (a page left
// meanwhile: its turn skipped), kept by its text and theme (the files' poll, the page opened again: no drawing)
let mermaid: Promise<typeof import('mermaid').default> | undefined
let drawn = 0
let theme = ''
let turn: Promise<unknown> = Promise.resolve()
type Pic = { k: string; src: string; w?: number }
const pics = new Map<string, Pic>() // ponytail: the newest 200, a few MB at most
const GONE = new Error('gone')
// an <img> has no web fonts or CSS variables: mermaid measures its labels in the font the picture then draws them in
const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif'
function draw(k: string, text: string, dark: boolean, live: () => boolean): Promise<Pic> {
  const next = turn
    .then(() => new Promise(r => setTimeout(r)))
    .then(async () => {
      const had = pics.get(k)
      if (had) return had
      if (!live()) throw GONE
      const m = await (mermaid ??= import('mermaid').then(m => m.default))
      if (theme !== k[0]) m.initialize({ startOnLoad: false, securityLevel: 'strict', suppressErrorRendering: true /* else its error drawing stays in <body> */, theme: dark ? 'dark' : 'default', fontFamily: FONT }), (theme = k[0])
      const { svg } = await m.render(`mermaid-${++drawn}`, text)
      // its width: max-width (it scales down to fit, never up), else its viewBox's
      const w = Number(svg.match(/max-width:\s*([\d.]+)px/)?.[1] ?? svg.match(/viewBox="[-\d.]+ [-\d.]+ ([\d.]+)/)?.[1]) || undefined
      const pic = { k, src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, w }
      pics.set(k, pic)
      if (pics.size > 200) pics.delete(pics.keys().next().value!)
      return pic
    })
  turn = next.catch(() => {})
  return next
}
function Mermaid({ text }: { text: string }) {
  const dark = document.documentElement.style.colorScheme !== 'light' // the theme's (applyTheme sets it; styles.css' :root is dark), not getComputedStyle: a whole-window restyle at each chart's draw
  const k = `${dark ? 'd' : 'l'}${text}`
  const [pic, setPic] = useState<Pic>()
  const [err, setErr] = useState('')
  const [at, near] = useNear()
  const shown = pics.get(k) ?? (pic?.k === k ? pic : undefined)
  useEffect(() => {
    if (shown || !near) return
    let live = true
    draw(k, text, dark, () => live).then(p => live && (setPic(p), setErr('')), e => live && e !== GONE && setErr(String(e?.message ?? e).split('\n')[0]))
    return () => void (live = false)
  }, [k, near])
  // ui.tsx ZoomPic; its corner drags the box taller (CSS resize) to see more at that scale
  if (shown) return <ZoomPic src={shown.src} w={shown.w} alt={`A ${text.trim().split(/\s/)[0]} diagram`} className="mermaid" tip="⌘-scroll or pinch: zoom · drag: move · double click: zoom in, or fit · its corner: taller" />
  return (
    <div ref={at}>
      <pre>
        <code>{text}</code>
      </pre>
      {err && <div className="warn small">Mermaid can't draw it: {err}</div>}
    </div>
  )
}

// K4: an extension's diagram elements (the UI kit's .k-diagram, its code in a <pre>, already sanitized), drawn as a
// chart above in the theme's colors: its variables as mermaid's base theme (a directive before the code). One that
// can't be drawn keeps its code, the error as its tip
function themeLine(dark: boolean) {
  const cs = getComputedStyle(document.documentElement)
  const v = (k: string, or: string) => cs.getPropertyValue(k).trim() || or
  const x = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })
  if (!x) return ''
  const bg = v('--panel', dark ? '#161a21' : '#ffffff')
  const c = (k: string, or: string) => hexOf(x, bg, v(k, or))
  const fg = c('--fg', dark ? '#d5d9e3' : '#1f2328')
  const vars = { darkMode: dark, background: c('--panel', bg), primaryColor: c('--hover', bg), primaryBorderColor: c('--accent', '#7aa2f7'), primaryTextColor: fg, secondaryColor: c('--sel', bg), tertiaryColor: c('--bg', bg), lineColor: c('--muted', '#7f8798'), textColor: fg, noteTextColor: fg, fontFamily: FONT }
  return `%%{init: ${JSON.stringify({ theme: 'base', themeVariables: vars })}}%%\n`
}
export function diagramsIn(root: ParentNode, live: () => boolean) {
  const els = [...root.querySelectorAll<HTMLElement>('.k-diagram')]
  if (!els.length) return
  const dark = document.documentElement.style.colorScheme !== 'light'
  const head = themeLine(dark)
  for (const el of els) {
    const code = el.querySelector('code')?.textContent?.trim()
    if (!code) continue
    const text = head + code
    draw(`${dark ? 'd' : 'l'}${text}`, text, dark, live).then(
      p => {
        if (!live() || !el.isConnected) return
        const img = Object.assign(new Image(), { src: p.src, alt: `A ${code.split(/\s/)[0]} diagram` })
        if (p.w) img.width = p.w
        el.replaceChildren(img)
      },
      e => e !== GONE && (el.title = `Mermaid can't draw it: ${String(e?.message ?? e).split('\n')[0]}`),
    )
  }
}

function mdBlock(b: Block, k: number): React.ReactNode {
  switch (b.t) {
    case 'h': {
      const H = `h${b.level}` as 'h1'
      return <H key={k}>{b.inl.map(mdInline)}</H>
    }
    case 'p':
      return <LoneP key={k} inl={b.inl} />
    case 'hr':
      return <hr key={k} />
    case 'quote':
      return <blockquote key={k}>{b.blocks.map(mdBlock)}</blockquote>
    case 'details':
      return (
        <details key={k} open={b.open || undefined}>
          <summary>{b.summary.map(mdInline)}</summary>
          {b.blocks.map(mdBlock)}
        </details>
      )
    case 'math':
      return <MathBlock key={k} tex={b.tex} />
    case 'code':
      if (b.lang === 'mermaid') return <Mermaid key={k} text={b.text} />
      if (b.lang === 'laki-ui') return <UiFence key={k} text={b.text} open={b.open} />
      if (b.lang === 'diff' || b.lang === 'patch') return <DiffBlock key={k} text={b.text} lang={b.lang} />
      return <Code key={k} text={b.text} lang={b.lang} of={b} />
    case 'list': {
      const items = b.items.map((it, i) => {
        const box = it.task !== undefined && <input key="box" type="checkbox" checked={it.task} readOnly />
        const [first, ...more] = it.blocks
        return (
          <li key={i} className={it.task !== undefined ? 'task' : undefined}>
            {/* one paragraph: a tight list's line, no paragraph's margins; a task's box goes in its first line */}
            {first?.t !== 'p' ? (
              [box, ...it.blocks.map(mdBlock)]
            ) : more.length ? (
              <>
                <p>
                  {box}
                  {first.inl.map(mdInline)}
                </p>
                {more.map(mdBlock)}
              </>
            ) : (
              [box, ...first.inl.map(mdInline)]
            )}
          </li>
        )
      })
      return b.ordered ? (
        <ol key={k} start={b.start}>
          {items}
        </ol>
      ) : (
        <ul key={k}>{items}</ul>
      )
    }
    case 'table':
      return <MdTable key={k} b={b} />
  }
}
// a table, with a copy menu on hover (shared/markdown.ts tableAs): Markdown, CSV (Numbers, a sheet), HTML (a real table
// in Mail, Docs, Notion or Word; its words as plain text beside it)
function MdTable({ b }: { b: Table }) {
  const chat = useContext(InChat) // U164: a tall one scrolls in its own box there, its header in sight
  const [menu, openMenu] = useMenu()
  const [copied, setCopied] = useState('')
  const copy = (as: 'md' | 'csv' | 'html') => {
    const done = () => (setCopied(as), setTimeout(() => setCopied(''), 1500))
    const text = tableAs(b, as === 'html' ? 'md' : as)
    const put = as === 'html' ? navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([tableAs(b, 'html')], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]) : navigator.clipboard.writeText(text)
    void put.then(done, () => (setCopied('no'), setTimeout(() => setCopied(''), 2000))) // the clipboard refused (a page without its permission)
  }
  return (
    <div className={chat ? 'md-table in-chat' : 'md-table'}>
      <button type="button" className="md-table-copy" aria-label={copied === 'no' ? 'Not copied: the clipboard refused' : copied ? 'Copied' : 'Copy the table'} data-tip={copied === 'no' ? 'Not copied: the clipboard refused' : 'Copy the table: Markdown, CSV or HTML'} onClick={e => openMenu(e, [{ label: 'Copy as Markdown', icon: 'copy', run: () => copy('md') }, { label: 'Copy as CSV', icon: 'copy', tip: 'For Numbers or a spreadsheet', run: () => copy('csv') }, { label: 'Copy as HTML', icon: 'copy', tip: 'Pastes as a table in Mail, Docs, Notion or Word', run: () => copy('html') }], 'right')}>
        <Icon name={copied === 'no' ? 'x' : copied ? 'check' : 'copy'} size={12} />
      </button>
      <table>
        <thead>
          <tr>
            {b.head.map((c, i) => (
              <th key={i} style={{ textAlign: b.align[i] || undefined }}>
                {c.map(mdInline)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {b.rows.map((r, i) => (
            <tr key={i}>
              {b.head.map((_, j) => (
                <td key={j} style={{ textAlign: b.align[j] || undefined }}>
                  {(r[j] ?? []).map(mdInline)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {menu}
    </div>
  )
}
function mdInline(x: Inline, k: number): React.ReactNode {
  if (typeof x === 'string') return REF_HINT.test(x) ? <Refs key={k} text={x} /> : x.includes('/') ? <Prose key={k} text={x} /> : x
  switch (x.t) {
    case 'math':
      return <MathTex key={k} tex={x.tex} display={x.display} />
    case 'code': // a web address in backticks: a link still; a file's path: its link where the chat knows the files
      return /^(?:https?|laki):\/\/\S+$/.test(x.text) ? webLink(x.text, k, <code>{x.text}</code>) : pathAt(x.text) ? <FileRef key={k} text={x.text} code /> : <code key={k}>{x.text}</code>
    case 'b':
      return <strong key={k}>{x.kids.map(mdInline)}</strong>
    case 'i':
      return <em key={k}>{x.kids.map(mdInline)}</em>
    case 's':
      return <del key={k}>{x.kids.map(mdInline)}</del>
    case 'br':
      return <br key={k} />
    case 'a':
    case 'img': {
      const href = x.t === 'a' ? x.href : x.src
      const web = /^(https?:|mailto:|laki:)/i.test(href) // a relative one is a file of the repo: opened where the chat knows the files, else shown, not followed; laki://: in the app
      // a link's own words: no file links in them (a click would open the file, then follow this link too)
      const kids = x.t === 'a' ? <FileRefs.Provider value={undefined}><GhRepo.Provider value={undefined}><InLink.Provider value>{x.kids.map(mdInline)}</InLink.Provider></GhRepo.Provider></FileRefs.Provider> : `🖼 ${x.alt || 'image'}`
      if (x.t === 'img' && /^https?:/i.test(href)) return <WebPic key={k} src={href} alt={x.alt} />
      if (!web && x.t === 'a' && pathAt(href)) return <FileRef key={k} text={href} kids={kids} />
      if (web) return webLink(href, k, kids, x.t === 'a' ? plain(x.kids) : x.alt)
      return (
        <a key={k} href={web ? href : undefined} data-tip={href} onClick={e => (e.preventDefault(), web && openExternal(href))}>
          {kids}
        </a>
      )
    }
  }
}

