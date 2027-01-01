// A diff's pieces that the side panel's Changes and Review and the full review (FullReview.tsx) share: the diff read
// into each file's lines, a file's lines drawn in one column or two, a line's comment box, an image's before and
// after, Revert's picked lines, GitHub's Viewed boxes, and review threads with their suggestions.
import { viewedMarks } from './ghViewed'
import { ImageCompare } from './ImageCompare'
import { imageSides, type Moved, movedBlocks, prFirst, seedOf } from './text'
import { matchesIn, stepTo, ticksOf } from './findText'
import { Fragment, lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type HTMLAttributes, type KeyboardEvent as KeyEvent, type MouseEvent, type ReactNode, type RefObject } from 'react'
import { Folded } from './MarkdownView'
import { ago, Avatar } from './Info'
import { type Gap, gapsOf, linesAt, type MapKind, type MapMark, marksOf, reviewedLines, sameLines, blocksOf, inSpan, type Span, spanOf, splitRows, type Suggestion, suggestionOf, type WordSpans, wordDiff, isPage } from './text'
import { closeTo, escapes, Icon, IconButton, type MenuItem, openFrom, useMenu, act, Seg } from './ui'
import { askScope, denyOf, diffCounts, explainWhat, askKey, letsSecret, notable, secretText } from '../../shared/ask'
import { inPaths } from '../../shared/paths'
import { isTestPath } from '../../shared/walk'
import { ATTACH, attachments, forGitHub } from '../../shared/reviewNotes'
import { forAgent } from './suggest'
import { keepFile } from './PromptInput'
import { api as daemon, bridge } from './api'
import { cloudVoice, useVoice, voiceStart, voiceStop } from './voice'
import { still } from './motion'
import { type LineAt, lineAt, lineDraft, lineDrafts, lineDraftSet } from './lineDraft'
import type { FileContent, PanelApi, PRFiles, Thread } from './SidePanel'
import type { Annotation, Annotations, Ask, AskExplained } from '../../shared/types'
import { diffPath } from '../../shared/diffPath'
import { codesOf, HIDDEN, hiddenIn } from '../../shared/types'

const DraftReply = lazy(() => import('./ThreadDrafts').then(m => ({ default: m.DraftReply }))) // F102: seldom there

// what load gives, again every few seconds while the window is in front, and on reload(). R153: the same as what's here (by
// its JSON, or load, given that, says { same }): nothing drawn again
export function useLoad<T>(load: (was?: T) => Promise<T>, key: string, every: number) {
  const [d, setD] = useState<T | null>(null)
  const [err, setErr] = useState('')
  const [n, setN] = useState(0)
  const f = useRef(load)
  f.current = load
  const has = useRef<{ d: T; json: string } | undefined>(undefined)
  useEffect(() => ((has.current = undefined), setD(null)), [key])
  useEffect(() => {
    let alive = true
    const put = (x: T) => {
      setErr('')
      if (x && typeof x === 'object' && 'same' in x && has.current) return
      const json = JSON.stringify(x) ?? ''
      if (has.current?.json === json) return
      has.current = { d: x, json }
      setD(x)
    }
    const go = () => f.current(has.current?.d).then(x => alive && put(x), e => alive && setErr(String(e?.message ?? e)))
    go()
    const t = setInterval(() => !document.hidden && go(), every)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [key, n, every])
  return [d, err, () => setN(x => x + 1)] as const
}

// which changes a diff shows (Changes', the full review's): the branch's (against its base, with what isn't committed
// yet), only what isn't committed (against HEAD: a worktree's; a folder's own Branch is that already), or the PR's
// (gh pr diff; a linked PR's first, or one that came to a workspace changing nothing of its own: `empty` as it was when
// the PR first showed, so a file saved meanwhile doesn't flip it, nor does its own PR, opened after its commits). Branch or Uncommitted is kept per view (store), the PR's for this look only
export type Scope = 'branch' | 'uncommitted' | 'pr' | 'turn' | 'since' // turn: an agent's last turn's changes (turns.ts turnDiff); since: from your last review (R11, reviewDiff)
export const turnNext: { on: boolean; n?: number } = { on: false } // the Reader's card's Review: Changes opens on This turn; n: a kept turn's (F1: the strip's Show its changes)
export function useScope(store: string, pr: boolean, linked: boolean, worktree: boolean, turn = false, empty?: boolean, local = false) {
  const was = useRef<boolean | undefined>(undefined)
  if (was.current === undefined && pr && empty !== undefined) was.current = empty // its stat and its PR may come after the view opens
  const [whole, setWhole] = useState<boolean | null>(null) // null: as linked says (its PR may come after the view opens)
  const [head, setHead] = useState(() => localStore(store) === 'uncommitted')
  const [inTurn, setInTurn] = useState<'' | 'turn' | 'since'>(() => (turn && ((t => ((turnNext.on = false), t))(turnNext.on)) ? 'turn' : '')) // never kept: the Reader's card's Review picks it (turnNext as it opens, else the laki-scope event); since: Since I reviewed, picked here
  const scope: Scope = turn && inTurn === 'turn' ? 'turn' : inTurn === 'since' ? 'since' : prFirst(pr, whole, linked || !!was.current, local) ? 'pr' : worktree && head ? 'uncommitted' : 'branch'
  const set = (s: Scope) => (setInTurn(s === 'turn' || s === 'since' ? s : ''), s !== 'turn' && s !== 'since' && (setWhole(s === 'pr'), s !== 'pr' && (setHead(s === 'uncommitted'), localStore(store, s))))
  return [scope, set] as const
}
// the api as Uncommitted reads and reverts: against HEAD
export const atHead = <T extends PanelApi>(api: T, on: boolean): T =>
  on ? { ...api, changes: (_u, n, p, have) => api.changes(true, n, p, have), read: (p, base) => api.read(p, base, true), ...(api.lock && { lock: (p: string, m: boolean) => api.lock!(p, m, true) }), undoHunk: (p, h, l, then) => api.undoHunk(p, h, l, then, true), undoFile: (p, then) => api.undoFile(p, then, true) } : api
// the switch: Branch (its words: branch), Uncommitted (a worktree's), PR #n
// since: how many files changed since your last review (R11; 0 or none: no button)
export function ScopeSeg({ scope, onScope, pr, worktree, branch = 'Branch', turn, since }: { scope: Scope; onScope: (s: Scope) => void; pr?: { number: number; forge?: 'gitlab' }; worktree: boolean; branch?: string; turn?: boolean; since?: number }) {
  if (!pr && !worktree && !turn && !since) return null
  return (
    <Seg
      label="Which changes"
      at={scope}
      onPick={onScope}
      items={[
        { id: 'branch', label: branch, tip: "This workspace's changes: its branch against its base, and what isn't committed" },
        ...(worktree ? [{ id: 'uncommitted' as const, label: 'Uncommitted', tip: "Only what isn't committed yet: the files against the last commit (HEAD)" }] : []),
        ...(pr && pr.forge !== 'gitlab' ? [{ id: 'pr' as const, label: `PR #${pr.number}`, tip: `All of PR #${pr.number}, as GitHub has it (gh pr diff)` }] : []),
        ...(turn ? [{ id: 'turn' as const, label: 'This turn', tip: "Only what the agent's last turn changed (its card under the Reader's last answer)" }] : []),
        ...(since || scope === 'since' ? [{ id: 'since' as const, label: `Since I reviewed${since ? ` · ${since} file${since === 1 ? '' : 's'}` : ''}`, tip: 'What changed since you last reviewed: sent your comments, posted a review or viewed the last file' }] : []),
      ]}
    />
  )
}

// localStorage, or nothing (a private window, blocked storage)
// Hide tests (Changes, Review): test files (walk.ts isTestPath) out of the list, each project's choice kept here
// (laki.hideTests: project → true); n: how many it hides, all: only tests changed (the list says so, Show tests)
const HIDE_TESTS = 'laki.hideTests'
// a switch each project keeps its own of in this window's storage (key: project → true)
function useProjectOn(key: string, project: string | undefined) {
  const [on, setOn] = useState(() => !!project && (JSON.parse(localStore(key) || '{}') as Record<string, boolean>)[project] === true)
  const pick = (v: boolean) => {
    setOn(v)
    if (!project) return
    const all = JSON.parse(localStore(key) || '{}') as Record<string, boolean>
    if (v) all[project] = true
    else delete all[project]
    localStore(key, JSON.stringify(all))
  }
  return { on, pick }
}
export function useHideTests(project: string | undefined, files: { path: string }[]) {
  const { on, pick } = useProjectOn(HIDE_TESTS, project)
  const n = files.filter(f => isTestPath(f.path)).length
  const hides = on && n > 0
  return { on, pick, n, hides, all: hides && n === files.length, keep: <T extends { path: string }>(f: T) => !hides || !isTestPath(f.path) }
}
export function HideTests({ h }: { h: ReturnType<typeof useHideTests> }) {
  if (!h.n) return null
  return (
    <button type="button" className={`link small sp-tests ${h.on ? 'on' : ''}`} aria-pressed={h.on} data-tip={h.on ? `${h.n} test file${h.n === 1 ? '' : 's'} hidden · click: show them` : 'Hide test files (*.test.*, *.spec.*, test/, spec/, __tests__/): the product code first; kept for this project'} onClick={() => h.pick(!h.on)}>
      {h.on ? `${h.n} test${h.n === 1 ? '' : 's'} hidden` : 'Hide tests'}
    </button>
  )
}
export const OnlyTests = ({ h }: { h: ReturnType<typeof useHideTests> }) =>
  h.all ? (
    <div className="muted small pad">
      Only tests changed ({h.n}).{' '}
      <button type="button" className="link small" onClick={() => h.pick(false)}>
        Show tests
      </button>
    </div>
  ) : null
// F6: a monorepo project's folders (project.paths) first, in Changes and Review: what changed outside them (the root's
// lock file, another package) is a click away, Whole repo, and counted beside it; each project's choice kept
const WHOLE = 'laki.wholeRepo'
export function useInPaths(project: string | undefined, paths: string[] | undefined, files: { path: string }[]) {
  const { on: whole, pick } = useProjectOn(WHOLE, project)
  const mine = (p: string) => !paths?.length || inPaths(paths, p)
  const n = files.filter(f => !mine(f.path)).length
  const hides = !whole && n > 0
  return { whole, pick, n, hides, all: hides && n === files.length, where: (l => (l.length > 3 ? `${l[0]} and ${l.length - 1} more folders` : l.join(', ')))(paths ?? []), keep: <T extends { path: string }>(f: T) => !hides || mine(f.path) }
}
// a line over the list, not a button in the head: the side panel's has no room for one, and files hidden must say so
export const OutsideLine = ({ h }: { h: ReturnType<typeof useInPaths> }) => {
  const files = `${h.n} changed file${h.n === 1 ? '' : 's'}`
  return h.n ? (
    <div className="muted small pad">
      {h.whole ? `The whole repo: ${files} outside ${h.where} too.` : h.all ? `Nothing changed in ${h.where}; ${files} elsewhere.` : `${files} outside ${h.where} hidden.`}{' '}
      <button type="button" className="link small" data-tip="Kept for this project" onClick={() => h.pick(!h.whole)}>
        {h.whole ? `Only ${h.where}` : 'Whole repo'}
      </button>
    </div>
  ) : null
}

// Hide whitespace (Changes, Review): git diff -w for each project's diffs (files.ts diff's noSpace; laki.hideSpace:
// project → true), the head's toggle or ⌘K's item (laki-hide-space tells every diff on screen). A file whose changes
// are all whitespace is in the list (git's numstat), not in the text: spaceOnly. Revert of a hunk or picked lines is
// off then (useRevert's noSpace): a whitespace change shows as its new text, so the lines aren't the file's
const HIDE_SPACE = 'laki.hideSpace'
export const spaceOn = (project?: string) => !!project && (JSON.parse(localStore(HIDE_SPACE) || '{}') as Record<string, boolean>)[project] === true
export function hideSpaceSet(project: string, v: boolean) {
  const all = JSON.parse(localStore(HIDE_SPACE) || '{}') as Record<string, boolean>
  if (v) all[project] = true
  else delete all[project]
  localStore(HIDE_SPACE, JSON.stringify(all))
  window.dispatchEvent(new Event('laki-hide-space'))
}
export function useHideSpace(project?: string) {
  const [on, setOn] = useState(() => spaceOn(project))
  useEffect(() => {
    const f = () => setOn(spaceOn(project))
    f()
    addEventListener('laki-hide-space', f)
    return () => removeEventListener('laki-hide-space', f)
  }, [project])
  return { on, pick: (v: boolean) => project && hideSpaceSet(project, v) }
}
export const HideSpace = ({ h }: { h: ReturnType<typeof useHideSpace> }) => <IconButton icon="alignLeft" title={h.on ? 'Whitespace hidden (git diff -w): show it' : 'Hide whitespace: changes of indents and spaces only (git diff -w); kept for this project'} on={h.on} onClick={() => h.pick(!h.on)} />
export const spaceless = <T extends PanelApi>(api: T, on: boolean): T =>
  on ? { ...api, changes: (u, _n, p, have) => api.changes(u, true, p, have), turnChanges: n => api.turnChanges(n, true), ...(api.sinceChanges && { sinceChanges: () => api.sinceChanges!(true) }), ...(api.commitChanges && { commitChanges: (sha: string) => api.commitChanges!(sha, true) }) } : api
export const spaceOnly = (on: boolean, byFile: Map<string, FileDiff>, f: { path: string; status: string; add?: number; del?: number }) => on && f.status[0] === 'M' && (f.add ?? 0) + (f.del ?? 0) > 0 && !byFile.has(f.path)
export const SpaceOnly = ({ open }: { open: () => void }) => (
  <button type="button" className="link small muted pad" data-tip="Its changes are all whitespace (hidden): open the file" onClick={open}>
    whitespace only
  </button>
)
const SPACE_TIP = "Off while whitespace is hidden: these lines aren't the file's as it is"
// Generated files (files.ts genMark: a lock file, or .gitattributes' linguist-generated): Review folds each to its row
// with Show, Changes' Expand all leaves them shut; one shown stays so in memory, the head's Show generated or ⌘K's item
// (laki-show-generated) opens them all
export function useGenerated(files: { path: string; gen?: true }[]) {
  const [all, setAll] = useState(false)
  useEffect(() => {
    const f = () => setAll(true)
    addEventListener('laki-show-generated', f)
    return () => removeEventListener('laki-show-generated', f)
  }, [])
  const gens = useMemo(() => new Set(files.filter(f => f.gen).map(f => f.path)), [files])
  return { all, setAll, gens, folds: (p: string) => !all && gens.has(p) }
}
export const ShowGenerated = ({ g }: { g: ReturnType<typeof useGenerated> }) =>
  g.gens.size ? (
    <button type="button" className={`link small sp-tests ${g.all ? 'on' : ''}`} aria-pressed={g.all} data-tip={g.all ? 'Fold generated files again' : `${g.gens.size} generated file${g.gens.size === 1 ? '' : 's'} folded (lock files, linguist-generated in .gitattributes): open them all`} onClick={() => g.setAll(!g.all)}>
      {g.all ? 'Fold generated' : 'Show generated'}
    </button>
  ) : null
export const GenTag = () => <span className="muted small" data-tip="A lock file, or one .gitattributes marks linguist-generated">generated</span>

export function localStore(k: string, v?: string) {
  try {
    if (v === undefined) return localStorage.getItem(k)
    localStorage.setItem(k, v)
  } catch {}
  return null
}

// what to read with care (walk.ts riskOf's words, or the model's): the Review tab's files and steps, the Ship sheet's files
export const RiskMark = ({ risk, cls }: { risk: string[]; cls: string }) => (
  <span className={cls} role="img" aria-label={`Read with care: ${risk.join(', ')}`} data-tip={`Read with care: ${risk.join(', ')}`}>
    <Icon name="alertCircle" size={12} />
  </span>
)
export const parentOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '')
export const sizeText = (n: number) => (n < 1024 ? `${n} B` : n < 1 << 20 ? `${(n / 1024).toFixed(1)} KB` : `${(n / (1 << 20)).toFixed(1)} MB`)

// the diff of one file, without its header lines
const fileOf = (l: string) => diffPath(l) ?? ''

// a diff line with its line numbers: old (the base's) and new (the branch's); a hunk header has neither. hunk: which
// of the file's hunks it's in, at: its index in that hunk's body (the hunk header has none); ctx: an unchanged line from
// around the hunks the full review's expand shows (no hunk, no comments)
export type DiffLine = { text: string; old?: number; new?: number; hunk?: number; at?: number; ctx?: boolean }
// a file's diff lines and its hunks' raw text (the @@ line and its body, as Revert sends it); cut: the diff's size cap
// ran into it
export type FileDiff = { lines: DiffLine[]; hunks: string[]; cut?: boolean }
const CUT = '\n… (cut)'
export const changeLine = (l: DiffLine) => (l.old === undefined) !== (l.new === undefined) // a + or - line
export const sameLine = (a: DiffLine, b: DiffLine) => a.old === b.old && a.new === b.new && a.text === b.text
export const NO_DIFF: FileDiff = { lines: [{ text: '(no text diff: binary, or past the size cap)' }], hunks: [] }

// the daemon's diff (diff, prDiff) as each file's lines
export function diffByFile(text: string) {
  const m = new Map<string, FileDiff>()
  let cur: FileDiff | null = null
  let old = 0
  let now = 0
  let last = ''
  let at = 0 // a line's index in its hunk's body
  for (const l of (text.endsWith(CUT) ? text.slice(0, -CUT.length) : text).split('\n')) {
    const h = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(l)
    const hunk = cur ? cur.hunks.length - 1 : -1
    if (l.startsWith('diff --git ')) m.set((last = fileOf(l)), (cur = { lines: [], hunks: [] }))
    else if (!cur || (hunk < 0 && !h)) continue // its header: index, ---, +++, new file, rename… (a body line can start with --- too)
    else if (h) (old = +h[1]), (now = +h[2]), (at = 0), cur.hunks.push(l), cur.lines.push({ text: l, hunk: hunk + 1 })
    else {
      cur.hunks[hunk] += '\n' + l
      if (l[0] === '+') cur.lines.push({ text: l, new: now++, hunk, at: at++ })
      else if (l[0] === '-') cur.lines.push({ text: l, old: old++, hunk, at: at++ })
      else if (l[0] === ' ') cur.lines.push({ text: l, old: old++, new: now++, hunk, at: at++ })
      else cur.lines.push({ text: l, hunk, at: at++ }) // \ No newline at end of file
    }
  }
  const lastOne = m.get(last)
  if (text.endsWith(CUT) && lastOne) lastOne.cut = true // its hunks may be whole only in part: no Revert but the file's
  return m
}

// a line's class: a hunk header, an added or taken out line, one a click comments on
export const lineClass = (l: DiffLine, picked = false) => `dl ${l.text.startsWith('@@') ? 'dl-hunk' : l.new === undefined && l.old !== undefined ? 'dl-del' : l.old === undefined && l.new !== undefined ? 'dl-add' : ''}${(l.old ?? l.new) !== undefined ? ' dl-line' : ''}${picked ? ' picked' : ''}`

// a file's lines: one column (with their - and +), or two (the base's on the left, the branch's on the right, without
// them; a context line is both). row: a line's own props (its clicks); head: a hunk header's contents; after: what goes
// under a line (its comment box, a review's threads); gutter: before a line's text (the full review's blame), side: the
// column it's in (both: one column)
// the change map (Changes, the Review tab): a strip at the scroller's right edge, each hunk's place in all of it
// (--add, --del, both as two halves), your comments not sent yet (--waiting) and the review's threads (--hunk), a frame
// where you are; a click or a drag goes there. Measured from the DOM (a ResizeObserver, changes under it, each in one
// frame); none while it all fits, in a window under 600px or on a phone (a coarse pointer)
const MAP_PICK: [string, MapKind][] = [['.fr-inline', 'note'], ['.fr-thread', 'thread']]
// a hunk's place: from its head (.dl-hunk) to its last row before the next head, and what's in it
function hunkSpans(el: HTMLElement, top: (n: Element) => { top: number; h: number }) {
  const out: { top: number; h: number; kind: MapKind | 'both' }[] = []
  // or from the first row of a long file's drawn block after one that isn't (its head is in there: U125)
  for (const head of el.querySelectorAll('.dl-hunk, .near-box + .dl-block:not(.near-box) > :first-child:not(.dl-hunk)')) {
    let add = head.classList.contains('dl-add')
    let del = head.classList.contains('dl-del')
    let last: Element = head
    const next = (n: Element) => n.nextElementSibling ?? (n.parentElement?.classList.contains('dl-block') ? (n.parentElement.nextElementSibling?.firstElementChild ?? null) : null) // on in a long file's next block (one not drawn: marked by itself)
    for (let n = next(head); n && !n.classList.contains('dl-hunk'); n = next(n)) {
      add ||= n.classList.contains('dl-add')
      del ||= n.classList.contains('dl-del')
      last = n
    }
    if (!add && !del) continue
    const a = top(head)
    const b = top(last)
    out.push({ top: a.top, h: b.top + b.h - a.top, kind: add && del ? 'both' : add ? 'add' : 'del' })
  }
  return out
}
// R14: a file's rows drawn only near the screen (NEAR_MARGIN above and below), else a box as tall as they were (an estimate
// by its lines until they're first drawn), marked whole on the change map (data-map: its kind). A 20,000-line diff draws
// a few files' rows, and a scroll or a click redraws only those; the browser's scroll anchoring keeps what you look at
// still as a box above turns into rows. on: drawn wherever it is (a line gone to, find's matches). first: drawn from the
// start (the top files: no empty frame before the observer says)
export const NEAR_MARGIN = '150% 0px'
export const ROW_H = 17.4 // a diff row's px at the default size: the estimate's
// Frosted: a file's diff opens and closes on the soft spring (looks/frosted.css .diff-fold: its rows from 0fr), kept
// drawn while it closes; elsewhere, or with motion off (still()), at once: shut, it's gone (data-shut hides it meanwhile)
const FOLD_MS = 400 // --t-spring-soft's 350, and a little
export function Fold({ open, children }: { open: boolean; children: ReactNode }) {
  const [kept, setKept] = useState(open)
  const [grow, setGrow] = useState(false) // opened by a click, not drawn open: only then it grows (a page of open files doesn't)
  if (open && !kept) (setKept(true), setGrow(true))
  useEffect(() => {
    if (open) return
    if (document.documentElement.dataset.look !== 'frosted' || still()) return void setKept(false)
    const t = setTimeout(() => setKept(false), FOLD_MS)
    return () => clearTimeout(t)
  }, [open])
  if (!open && !kept) return null
  return (
    <div className="diff-fold" data-shut={open ? undefined : ''} data-grow={grow ? '' : undefined}>
      <div className="diff-fold-in">{children}</div>
    </div>
  )
}
// span, head: a block of a long file (DiffRows, U125): its line numbers and whether a hunk begins in it, on its box while
// it isn't drawn, for openRows; holds: whether a word (lower case) is in it; no root: the scroller it's in
export function Near({ root, lines, map, on, first, span, head, holds, children }: { root?: RefObject<HTMLElement | null>; lines: number; map?: MapKind | 'both'; on?: boolean; first?: boolean; span?: Span; head?: boolean; holds?: (word: string) => boolean; children: () => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [held, setHeld] = useState(false) // asked for (openRows): drawn from then on
  const has = useRef(holds)
  has.current = holds
  const [near, setNear] = useState(!!first)
  const h = useRef(0)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return setNear(true)
    const open = (e: Event) => ((word?: string) => (!word || has.current?.(word)) && setHeld(true))((e as CustomEvent).detail)
    el.addEventListener('laki-near', open)
    // your selection over a long file: its blocks stay, and the ones between come, so a copy has it all
    const picked = () => (s => s && !s.isCollapsed && s.containsNode(el, true) && setHeld(true))(getSelection())
    if (span) document.addEventListener('selectionchange', picked)
    const io = new IntersectionObserver(
      es => {
        const e = es[es.length - 1] // the newest: a fast scroll can bring out and back in at once
        if (!e.isIntersecting && span && el.querySelector('textarea, input:not([type="checkbox"])')) return // a comment you're writing in it: it stays
        if (!e.isIntersecting && el.firstChild) h.current = el.offsetHeight // as tall as it was: the box keeps its place
        setNear(e.isIntersecting)
      },
      { root: root ? root.current : scrollerOf(el), rootMargin: NEAR_MARGIN },
    )
    io.observe(el)
    return () => (io.disconnect(), el.removeEventListener('laki-near', open), document.removeEventListener('selectionchange', picked))
  }, [])
  const drawn = near || on || held
  return (
    <div ref={ref} className={[span && 'dl-block', !drawn && 'near-box'].filter(Boolean).join(' ') || undefined} style={drawn ? undefined : { height: h.current || Math.round(lines * ROW_H + (span ? 0 : 44)) }} data-map={drawn ? undefined : map} data-span={drawn || !span ? undefined : span.join()} data-head={drawn || !head ? undefined : ''}>
      {drawn ? children() : null}
    </div>
  )
}
const scrollerOf = (el: Element) => {
  for (let p = el.parentElement; p; p = p.parentElement) if (p.scrollHeight > p.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(p).overflowY)) return p
  return null
}
// U125: the blocks of long files under el not drawn yet, told to draw (React does, a moment later: look again): the one
// with that line, or each with find's word. How many were told
export function openRows(el: Element | null | undefined, side?: 'old' | 'new', n?: number, word?: string) {
  const shut = [...(el?.querySelectorAll<HTMLElement>('[data-span]') ?? [])].filter(b => n === undefined || !side || inSpan(b.dataset.span!.split(',').map(Number) as Span, side, n))
  for (const b of shut) b.dispatchEvent(new CustomEvent('laki-near', { detail: word }))
  return shut.length
}
export const capture = (el: Element, id: number) => {
  try {
    el.setPointerCapture(id)
  } catch {} // a pointer already gone (a synthetic one): its move just isn't followed
}
export function ChangeMap({ at }: { at: RefObject<HTMLElement | null> }) {
  const [m, setM] = useState<{ marks: MapMark[]; left: number; top: number; h: number; frame: [number, number] } | null>(null)
  const drag = useRef(false)
  useEffect(() => {
    const el = at.current
    if (!el) return
    let raf = 0
    const measure = () => {
      raf = 0
      const { scrollHeight: total, clientHeight: h } = el
      if (total <= h + 1 || innerWidth < 600 || matchMedia('(pointer: coarse)').matches) return setM(null), el.classList.remove('cmap-on')
      el.classList.add('cmap-on')
      const box = el.getBoundingClientRect()
      // inside a file the browser skips now (.sp-change's content-visibility, off screen): its file's box. Asking for the
      // element itself lays that file out, again on every ask: 228 such were 740 ms a measure on a 19,000-line diff
      // A comment there (point) marks its file's top, not all of it
      const at = (n: Element, point = false) => {
        const seen = n.checkVisibility?.({ contentVisibilityAuto: true }) ?? true
        const r = (seen ? n : (n.closest('.sp-change') ?? n)).getBoundingClientRect()
        return { top: r.top - box.top + el.scrollTop, h: seen || !point ? r.height : 0 }
      }
      const spans = [...hunkSpans(el, at), ...[...el.querySelectorAll<HTMLElement>('[data-map]')].map(n => ({ ...at(n), kind: n.dataset.map as MapKind | 'both' })), ...MAP_PICK.flatMap(([q, kind]) => [...el.querySelectorAll(q)].map(n => ({ ...at(n, true), kind })))] // [data-map]: a file not drawn now (Near), marked whole
      setM({ marks: marksOf(spans, total, h), left: el.offsetLeft + el.clientLeft + el.clientWidth, top: el.offsetTop + el.clientTop, h, frame: [(el.scrollTop / total) * h, (h / total) * h] })
    }
    const soon = () => void (raf ||= requestAnimationFrame(measure))
    const scrolled = () => setM(v => v && { ...v, frame: [(el.scrollTop / el.scrollHeight) * v.h, (el.clientHeight / el.scrollHeight) * v.h] })
    const ro = new ResizeObserver(soon)
    ro.observe(el)
    const mo = new MutationObserver(soon)
    mo.observe(el, { childList: true, subtree: true })
    el.addEventListener('scroll', scrolled, { passive: true })
    soon()
    return () => (cancelAnimationFrame(raf), ro.disconnect(), mo.disconnect(), el.removeEventListener('scroll', scrolled), el.classList.remove('cmap-on'))
  }, [at])
  if (!m) return null
  const go = (e: { clientY: number; currentTarget: HTMLElement }) => {
    const el = at.current
    if (!el) return
    const y = e.clientY - e.currentTarget.getBoundingClientRect().top
    el.scrollTop = (y / m.h) * el.scrollHeight - el.clientHeight / 2
  }
  return (
    <div
      className="cmap"
      aria-hidden
      style={{ left: m.left, top: m.top, height: m.h }}
      onPointerDown={e => (capture(e.currentTarget, e.pointerId), (drag.current = true), go(e))}
      onPointerMove={e => drag.current && go(e)}
      onPointerUp={() => (drag.current = false)}
      onPointerCancel={() => (drag.current = false)}
    >
      {m.marks.map((k, i) => <i key={i} className={`cmap-${k.kind}`} style={{ top: k.y, height: k.h }} />)}
      <b style={{ top: m.frame[0], height: Math.max(m.frame[1], 6) }} />
    </div>
  )
}
export type Side = 'old' | 'new' | 'both'
// V28: the whole diff's moved blocks (text.ts movedBlocks) for DiffRows, from Changes and Review: muted, the first line of
// each saying where the other half is, a click goes there
// generated files left out: a lock file's shuffled thousands would be all of it
export const movedIn = (byFile: Map<string, FileDiff>, files: { path: string; gen?: true }[] = []) => (gen => movedBlocks([...byFile].filter(([p]) => !gen.has(p))))(new Set(files.filter(f => f.gen).map(f => f.path)))
export type MovedAt = { at: Map<DiffLine, Moved>; go: (m: Moved) => void }
// word marks (text.ts wordDiff): in each hunk, a run of deleted lines and the run of added lines right after it, paired
// by index up to the shorter, WORD_PAIRS a file at most; a pair too different (or too long) gets none
const WORD_PAIRS = 200
export function wordMarks(lines: DiffLine[]) {
  const m = new Map<DiffLine, WordSpans>()
  let pairs = 0
  for (let i = 0; i < lines.length && pairs < WORD_PAIRS; ) {
    const del: DiffLine[] = []
    const add: DiffLine[] = []
    while (i < lines.length && lines[i].new === undefined && lines[i].old !== undefined && !lines[i].ctx) del.push(lines[i++])
    while (i < lines.length && lines[i].old === undefined && lines[i].new !== undefined && !lines[i].ctx && lines[i].hunk === del[0]?.hunk) add.push(lines[i++])
    if (!del.length || !add.length) {
      if (!del.length && !add.length) i++
      continue
    }
    for (let k = 0; k < Math.min(del.length, add.length) && pairs < WORD_PAIRS; k++, pairs++) {
      const w = wordDiff(del[k].text.slice(1), add[k].text.slice(1))
      if (w && [...w.old, ...w.new].some(s => s[1])) m.set(del[k], w.old).set(add[k], w.new) // identical: nothing to mark
    }
  }
  return m
}
// a line's + or − (its first character), a span of its own: Diff style Quiet colors it alone
const sign = (text: string) => <span className="dl-mk">{text[0]}</span>
// S46: a line with characters you wouldn't see, each as a chip with its code in its place (out of a copy); none: undefined
export const hiddenChips = (text: string): ReactNode => {
  const at = hiddenIn(text)
  if (!at.length) return undefined
  let from = 0
  return (
    <>
      {at.map((x, i) => {
        const before = text.slice(from, x.at)
        from = x.at + x.text.length
        const codes = codesOf(x.text)
        return <Fragment key={i}>{before}<span className="ask-hidden" style={{ userSelect: 'none' }} title={`A character you wouldn't see (${codes.slice(0, 200)}): the line may not say what it looks like`}>{codes.length > 40 ? `${codes.slice(0, 40)}…` : codes}</span></Fragment>
      })}
      {text.slice(from)}
    </>
  )
}
const marked = (spans: WordSpans, add: boolean) => spans.map(([t, on], i) => (on ? <mark key={i} className={add ? 'wd wd-add' : 'wd wd-del'}>{t}</mark> : t))
// T18: two columns or one, every diff's (laki.diffSplit), its key (Settings › Keys' diffSplit: keydown.ts' event), and
// one column whatever was picked while its room (the element room is given) is under 900px: the toggle says why
const SPLIT_MIN = 900
// one choice for every diff on screen (the Review tab's and the side panel's at once): set here, told to each
const splitSubs = new Set<(on: boolean) => void>()
const splitSet = (on: boolean) => (localStore('laki.diffSplit', on ? 'split' : 'unified'), splitSubs.forEach(f => f(on)))
let splitKey = false
export function useSplit() {
  const [picked, setPicked] = useState(() => localStore('laki.diffSplit') === 'split')
  const [el, room] = useState<HTMLElement | null>(null)
  const [wide, setWide] = useState(true)
  useEffect(() => {
    if (!el) return
    const ro = new ResizeObserver(() => setWide(el.clientWidth >= SPLIT_MIN))
    ro.observe(el)
    return () => ro.disconnect()
  }, [el])
  useEffect(() => {
    // the key's event, flipped once whatever the number of diffs listening
    if (!splitKey) (splitKey = true), addEventListener('laki-diff-split', () => splitSet(localStore('laki.diffSplit') !== 'split'))
    splitSubs.add(setPicked)
    return () => void splitSubs.delete(setPicked)
  }, [])
  return { split: picked && wide, picked, wide, pick: splitSet, room }
}
export function SplitToggle({ s }: { s: ReturnType<typeof useSplit> }) {
  const title = s.picked && !s.wide ? 'One column here: two need 900px of room' : s.picked ? 'One column: the changes in one' : 'Two columns: before and after side by side'
  return <IconButton icon={s.split ? 'unsplit' : 'splitRight'} title={title} on={s.picked} onClick={() => s.pick(!s.picked)} keyId="diffSplit" />
}

// keep: a line whose block is always drawn, a long file's too (U125): one with a comment, a note, the box you write in
export function DiffRows({ fd, split, cls, row, head, after, gutter, nums = true, moved, keep }: { moved?: MovedAt; keep?: (l: DiffLine) => boolean; fd: FileDiff; split: boolean; cls: (l: DiffLine) => string; row: (l: DiffLine) => HTMLAttributes<HTMLDivElement>; head: (l: DiffLine) => ReactNode; after?: (l: DiffLine) => ReactNode; gutter?: (l: DiffLine, side: Side) => ReactNode; nums?: boolean }) {
  // the line numbers, as GitHub's (one column: old and new; two: each side's), as wide as the file's biggest; then the
  // + a commentable line (.dl-line) shows on hover: a click anywhere on it opens the box
  const w = nums ? `${String(fd.lines.reduce((m, l) => Math.max(m, l.old ?? 0, l.new ?? 0), 0)).length}ch` : ''
  const words = useMemo(() => wordMarks(fd.lines), [fd])
  const num = (n?: number) => <span className="dl-n" style={{ width: w }}>{n ?? ''}</span>
  const numbers = (l: DiffLine, side: Side) =>
    nums && (
      <>
        {side !== 'new' && num(l.old)}
        {side !== 'old' && num(l.new)}
        <span className="dl-plus" aria-hidden />
      </>
    )
  const line = (l: DiffLine, more = '', side: Side = 'both') => (m => (
    <div className={`${cls(l)}${more}${m ? ' dl-moved' : ''}`} data-moved={m?.head ? `${m.id}${m.to ? 'old' : 'new'}` : undefined} {...row(l)} {...(more && { 'data-side': side, onPointerDownCapture: (e: MouseEvent<HTMLDivElement>) => void (e.currentTarget.closest<HTMLElement>('.split')!.dataset.pick = side) })}>
      {l.text.startsWith('@@') ? head(l) : (
        <>
          {gutter?.(l, side)}
          {numbers(l, side)}
          {((s, odd) => (s && !odd ? <>{more ? '' : sign(l.text)}{marked(s, l.old === undefined)}</> : more ? odd ?? (l.text.slice(1) || ' ') : l.text ? <>{sign(l.text)}{odd ?? l.text.slice(1)}</> : ' '))(m ? undefined : words.get(l), hiddenChips(l.text.slice(1)))}
          {m?.head && (
            <button type="button" className="dl-moved-to" data-tip="These lines are there, the same: go to them" onMouseDown={e => e.stopPropagation()} onMouseUp={e => e.stopPropagation()} onClick={e => (e.stopPropagation(), moved!.go(m))}>
              Moved {m.to ? 'to' : 'from'} {m.file}:{m.line}
            </button>
          )}
        </>
      )}
    </div>
  ))(moved?.at.get(l))
  // U125: a long file in blocks, each drawn as it comes near; words and moved lines are the whole file's
  const pairs = useMemo(() => (split ? splitRows(fd.lines) : undefined), [fd, split])
  const cuts = useMemo(() => (pairs ? blocksOf(pairs, r => !!r.full?.text.startsWith('@@')) : blocksOf(fd.lines, l => l.text.startsWith('@@'))), [fd, pairs])
  const blocks = (draw: (from: number, to: number) => ReactNode, linesIn: (from: number, to: number) => DiffLine[]) =>
    cuts.length < 2 ? draw(0, (pairs ?? fd.lines).length) : cuts.map(([from, to], i) => {
      const ls = linesIn(from, to)
      const add = ls.some(l => l.old === undefined && l.new !== undefined)
      const del = ls.some(l => l.new === undefined && l.old !== undefined)
      return (
        <Near key={i} first={!i} on={!!keep && ls.some(keep)} lines={to - from} span={spanOf(ls)} head={ls.some(l => l.text.startsWith('@@'))} holds={w => ls.some(l => l.text.toLowerCase().includes(w))} map={add && del ? 'both' : add ? 'add' : del ? 'del' : undefined}>
          {() => draw(from, to)}
        </Near>
      )
    })
  if (!pairs)
    return blocks((from, to) => fd.lines.slice(from, to).map((l, i) => (
      <Fragment key={from + i}>
        {line(l)}
        {after?.(l)}
      </Fragment>
    )), (from, to) => fd.lines.slice(from, to))
  // T18: a cell says its side; a press in one picks it (its grid's data-pick), so a selection copies that side alone
  const cell = (side: Side, l?: DiffLine) => (l ? line(l, ' dl-cell', side) : <div className="dl dl-none" data-side={side} />)
  return blocks((from, to) => pairs.slice(from, to).map((r, i) => (
    <Fragment key={from + i}>
      {r.full ? <div className={`${cls(r.full)} dl-full`}>{r.full.text.startsWith('@@') ? head(r.full) : r.full.text || ' '}</div> : (
        <>
          {cell('old', r.left)}
          {cell('new', r.right)}
        </>
      )}
      {after && [...new Set([r.full, r.left, r.right])].map((l, j) => l && <Fragment key={j}>{after(l)}</Fragment>)}
    </Fragment>
  )), (from, to) => pairs.slice(from, to).flatMap(r => [r.full, r.left, r.right !== r.left ? r.right : undefined].filter(l => l !== undefined)))
}

// P6: the workspace's extensions' notes on diff lines, read again as they change (annotAt); by file, then new-side line
export type Annot = Annotation & { widget: string; name: string }
export function useAnnots(api: Pick<PanelApi, 'annots' | 'annotAt'>) {
  const [groups, setGroups] = useState<Annotations>([])
  useEffect(() => {
    let live = true
    if (!api.annots) return setGroups([])
    api.annots().then(g => live && setGroups(g), () => {})
    return () => void (live = false)
  }, [api.annotAt])
  return useMemo(() => {
    const by = new Map<string, Map<number, Annot[]>>()
    for (const g of groups)
      for (const a of g.items) {
        const f = by.get(a.file) ?? (by.set(a.file, new Map()), by.get(a.file)!)
        f.set(a.line, [...(f.get(a.line) ?? []), { ...a, widget: g.widget, name: g.name }])
      }
    return by
  }, [groups])
}
// a line's notes (its new side's number), the worst level first: the line's class and the rows under it
export const NO_ANNOTS = new Map<string, Map<number, Annot[]>>()
export const annotsOn = (by: Map<string, Map<number, Annot[]>>, path: string, l: DiffLine) => (l.new !== undefined && !l.text.startsWith('@@') ? (by.get(path)?.get(l.new) ?? []) : [])
const LEVELS = { error: 0, warn: 1, info: 2 }
export const annotClass = (as: Annot[]) => (as.length ? ` dl-annot ${[...as].sort((a, b) => LEVELS[a.level] - LEVELS[b.level])[0].level}` : '')
export function AnnotRows({ as, add }: { as: Annot[]; add?: (a: Annot) => void }) {
  if (!as.length) return null
  return (
    <div className="dl-annots">
      {[...as].sort((a, b) => a.name.localeCompare(b.name) || LEVELS[a.level] - LEVELS[b.level]).map((a, i) => (
        <div key={i} className={`dl-annot-row ${a.level}`}>
          <Icon name={a.level === 'info' ? 'info' : 'alertCircle'} size={11} />
          <b>{a.name}</b>
          <span className="dl-annot-text">
            {a.text}
            {a.fix && <span className="muted"> · {a.fix}</span>}
          </span>
          {add && <button type="button" className="link small" title="Add it to your comments, to send to the agent with them" onClick={() => add(a)}>Add to comments</button>}
        </div>
      ))}
    </div>
  )
}

// an approval's diff (Ask.diff, permDiff's ' ', '-', '+' lines): red and green, its first 8 lines, Expand for the rest
// a menu choice on a button (Needs you, the Reader, the ask bar): one that grants a standing permission (askScope) has
// its words on the first line and the rule it grants on its own in the mono font, whole and wrapping (past 4 lines it
// scrolls in the button), a broad one in the warning color with what it covers in words. choiceProps: the button's
// class, and its whole text as title and accessible name
export function Choice({ text, n, agent }: { text: string; n?: ReactNode; agent?: string }) {
  const s = askScope(text, agent)
  if (!s) return <>{n}{text}</>
  return (
    <span className="choice">
      <span className="choice-label">{n}{s.label}</span>
      <span className="choice-rule mono">{s.rule}</span>
      {s.plain && <span className="choice-plain">{s.plain}</span>}
    </span>
  )
}
// ask: one with a secret in it (X1): the choices that let it through are drawn as a danger
export const choiceProps = (text: string, agent?: string, ask?: Ask) => ({ ...(s => s && { 'aria-label': text, title: text, 'data-scope': s.broad ? 'broad' : 'exact' })(askScope(text, agent)), ...(letsSecret(ask, text) && { 'data-risk': 'secret' }) })
// X1: over an ask's choices: what in it looks like a secret, masked
export const AskSecretStrip = ({ ask }: { ask?: Ask }) => (t => t && <div className="ask-secret" role="note"><Icon name="alertCircle" size={13} /> <span>{t}</span></div>)(secretText(ask))

// "No, and say why" (Needs you's card, the Reader's ask, the ask bar; not notifications): the note button beside the
// choice that says no (shared/ask.ts denyOf: the agent's own "tell it what to do differently", else a last No), ⌥-click
// or a long press on that choice, or N on the card, opens a line under the choices; ⏎ answers with that choice and sends
// the words (answer's say: typed into the agent's own box, or a message once it took the answer), Esc closes it; its
// Deny with no words is the plain no. on(o): a choice button's handlers; beside(o, button): that button with the note's
// next to it, when it's the no. bare: Allow / Deny with no menu read (Needs you's): its Deny, answer's n 0
// notes (C48; Needs you, the Reader): *Add a note* under the choices opens the same line for any answer: with words in it
// each choice that may carry them (ask.ts notable) says so and sends them, the others are off with why; ⏎ there answers
// nothing by itself. A question that changed meanwhile, or an answer that failed: nothing went, the words stay
const BARE = { n: 0, label: 'Deny' }
const DIGIT_MS = 400
export function useSayWhy(ask: Ask | undefined, answer: (n: number, label: string, say?: string, note?: true) => void | Promise<boolean>, bare = false, notes = false) {
  const [open, setOpen] = useState<'no' | 'note' | false>(false)
  const [text, setText] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const long = useRef(false)
  const no = bare ? (daemon.answerOnly ? undefined : BARE) : ask ? denyOf(ask) : undefined // at answer only its words go with a no its menu shows (rpcGates.ts saysNo)
  const clear = () => clearTimeout(timer.current)
  useEffect(() => clear, [])
  const which = ask && `${bare}\n${ask.question ?? ''}\n${ask.what ?? ''}\n${ask.options.map(o => o.label).join('\n')}`
  const words = notes && open ? text.trim() : ''
  useEffect(() => void ((words && open === 'note') || (setOpen(false), setText(''))), [which]) // another question now: a no's words were for the last one, and ⏎ would send them with its no
  const send = (n: number, label: string, say?: string) => {
    const had = text
    setOpen(false), setText('')
    void Promise.resolve(answer(n, label, say || undefined, say && notes ? true : undefined)).then(ok => ok === false && say && (setText(had), setOpen('note'))) // didn't go: kept as a note, which ⏎ sends nowhere
  }
  const may = (o: { label: string }) => !words || notable(ask, o.label)
  const on = (o: { n: number; label: string }) => ({
    'data-n': o.n,
    onClick: (e: MouseEvent) => {
      if (long.current && ((long.current = false), e.detail && no && o.n === no.n)) return // a long press's own release (a key's click, detail 0, after one let go elsewhere: answers; another choice's click: answers)
      if (no && o.n === no.n && e.altKey) return void setOpen('no')
      send(o.n, o.label, words)
    },
    ...(words && { 'aria-label': `${o.label}, with the note` }),
    ...(!may(o) && { disabled: true, 'data-tip': 'This one takes no note: clear it first' }),
    ...(no && o.n === no.n && {
      'aria-keyshortcuts': 'N',
      onPointerDown: () => ((long.current = false), clear(), (timer.current = setTimeout(() => ((long.current = true), setOpen('no')), 500))),
      onPointerUp: clear,
      onPointerLeave: clear,
    }),
  })
  const key = (e: KeyEvent) => !!no && !open && !e.metaKey && !e.ctrlKey && !e.altKey && (e.key === 'n' || e.key === 'N') && (e.preventDefault(), setOpen('no'), true)
  const box = open && (open === 'note' || no) ? <SayWhy label={open === 'no' ? no!.label : undefined} text={text} setText={setText} onSend={t => send(no!.n, no!.label, t)} onClose={() => (setOpen(false), setText(''))} />
    : notes && ask && !bare && ask.options.some(o => notable(ask, o.label)) ? <button type="button" className="link small opt-add" onClick={e => (e.stopPropagation(), setOpen('note'))}>Add a note</button>
    : null
  const beside = (o: { n: number }, button: ReactNode): ReactNode => {
    const w = words && may(ask?.options.find(x => x.n === o.n) ?? { label: 'No' }) ? <span className="muted small opt-with">with the note</span> : null
    if (!no || o.n !== no.n) return w ? <span key={o.n} className="opt-no">{button}{w}</span> : button
    return (
      <span key={o.n} className="opt-no">
        {button}
        {w}
        <button type="button" className="opt-note" aria-expanded={open === 'no'} aria-label="No, with a note" data-tip="No, with a note: it gets your words with the no, and goes on from there (N)" onClick={() => setOpen(x => (x === 'no' ? false : 'no'))}>
          <Icon name="message" size={13} />
        </button>
      </span>
    )
  }
  // a card's 1–9 (U178: ask.ts askKey): answered, or its button lit for a ⏎; true: the key was one. Not held down, nor in the
  // first DIGIT_MS of a question: a digit you were typing as it came answers nothing
  const came = useRef({ which, at: 0 })
  if (came.current.which !== which || !came.current.at) came.current = { which, at: performance.now() }
  const digit = (e: KeyEvent, agent?: string) => {
    if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest('input, textarea, [contenteditable]')) return false
    const k = askKey(ask, agent, e.key)
    if (!k) return false
    e.preventDefault()
    if (e.repeat || performance.now() - came.current.at < DIGIT_MS) return true
    if ('light' in k) return (e.currentTarget as HTMLElement).querySelector<HTMLElement>(`[data-n="${k.light}"]`)?.focus(), true
    const o = ask!.options.find(o => o.n === k.answer)!
    return may(o) && send(o.n, o.label, words), true
  }
  return { no, on, key, box, beside, digit }
}
// label: the no it sends with (none: C48's note, for whichever answer is picked above)
function SayWhy({ label, text, setText, onSend, onClose }: { label?: string; text: string; setText: (text: string) => void; onSend: (text: string) => void; onClose: () => void }) {
  return (
    <div className="say-why" onClick={e => e.stopPropagation()}>
      <input
        autoFocus
        aria-label={label ? `${label}: say why` : 'A note with your answer'}
        placeholder={label ? 'Why not, or what to do instead (optional)' : 'A note: then pick an answer above, and it goes with it'}
        maxLength={daemon.answerOnly ? 500 : undefined}
        value={text}
        onChange={e => setText(e.target.value)}
        onKeyDown={e => {
          e.stopPropagation() // the card's 1–9 and N are its own
          if (e.key === 'Escape') e.preventDefault(), onClose()
          else if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.preventDefault(), label && text.trim() && onSend(text.trim())
        }}
      />
      {label && (
        <button type="button" data-tip={text.trim() ? 'Says no and sends your words (⏎)' : 'Says no, with no words'} onClick={() => onSend(text.trim())}>
          Deny
        </button>
      )}
    </div>
  )
}

// an MCP tool's ask: each argument on a row of its own, two lines of it till Show all (shown when one is cut there); one with a character you
// wouldn't see (HIDDEN: a direction mark, a zero-width space) says so, as it reads as something it isn't (no Yes on
// the notification or the island for it either)
export const argHidden = (a: { name: string; value: string }) => HIDDEN.test(a.name + a.value)
export function AskArgs({ ask }: { ask: Ask }) {
  const [all, setAll] = useState(false)
  const args = ask.args ?? []
  const head = ask.what?.match(/^(.+?: \S+)/)?.[1] // server: tool, before its JSON
  const dl = useRef<HTMLDListElement>(null)
  const [cut, setCut] = useState(false) // a value past its two lines: by what's drawn, the card's width
  useLayoutEffect(() => {
    const d = dl.current
    if (!d || all) return
    const check = () => setCut([...d.querySelectorAll('dd')].some(x => x.scrollHeight > x.clientHeight + 1))
    check()
    const ro = new ResizeObserver(check)
    ro.observe(d)
    return () => ro.disconnect()
  }, [args, all])
  const long = all || cut
  return (
    <div className="ask-args" onClick={e => e.stopPropagation()}>
      {head && <div className="mono small muted">{head}</div>}
      <dl ref={dl} className={all ? 'all' : undefined}>
        {args.map((a, i) => (
          <Fragment key={i /* a name cut at 100 may repeat */}>
            <dt>{a.name}</dt>
            <dd>
              {a.value || <span className="muted">(empty)</span>}
              {argHidden(a) && <span className="ask-hidden" data-tip="It has characters you wouldn't see (a direction mark, a zero-width space): read it in its tab">hidden characters</span>}
            </dd>
          </Fragment>
        ))}
      </dl>
      {long && (
        <button type="button" className="link small" onClick={() => setAll(o => !o)}>
          {all ? 'Show less' : 'Show all'}
        </button>
      )}
    </div>
  )
}

// claude's several questions on one card (Ask.steps): ← and →, which one of how many, how many answered and skipped
// (one behind the current with no answer), Skip (→ with no answer, as its own TUI skips one: it decides that one
// itself) and each skipped one's Change (← back to it, a key each 60 ms apart: a TUI reads a burst as one key). Its tabs unread (an older daemon): the line as before
export function AskSteps({ ask, keys }: { ask: Ask; keys: (data: string) => void }) {
  const qs = ask.qs ?? []
  const cur = ask.cur
  const review = cur !== undefined && cur >= qs.length
  const skipped = cur === undefined ? [] : qs.flatMap((q, i) => (i < cur && !q.done ? [i] : []))
  const done = qs.filter(q => q.done).length
  const where = review ? 'Your answers' : cur !== undefined ? `${cur + 1} of ${qs.length}` : `${qs.length} questions`
  return (
    <div className="ask-steps small" onClick={e => e.stopPropagation()}>
      <span className="ask-steps-nav">
        <button type="button" className="link" aria-label="The question before" onClick={() => keys('\x1b[D')}>←</button>
        <span>{qs.length ? `${where} · ${done} answered${skipped.length ? `, ${skipped.length} skipped` : ''}` : 'One of several questions: ← → go between them, your answers stay'}</span>
        <button type="button" className="link" aria-label="The next question" onClick={() => keys('\x1b[C')}>→</button>
        {qs.length > 0 && !review && (
          <button type="button" className="link" data-tip="No answer to this one: on to the next (it decides this one itself)" onClick={() => keys('\x1b[C')}>
            Skip
          </button>
        )}
      </span>
      {skipped.map(i => (
        <span key={i} className="ask-skipped">
          Skipped: {qs[i].label}
          <button type="button" className="link" onClick={() => Array.from({ length: cur! - i }, (_, k) => setTimeout(() => keys('\x1b[D'), k * 60))}>
            Change
          </button>
        </span>
      ))}
    </div>
  )
}

// a Bash ask's whole command, its lines as written, when its line isn't all of it ("cut short" past the 2,000
// characters it carries), and the folder it runs in, amber when that's outside the workspace (permOf's cmd, cwd, out)
export function AskCmd({ ask }: { ask: Ask }) {
  if (!ask.cmd && !ask.cwd) return null
  return (
    <div className="ask-cmd" onClick={e => e.stopPropagation()}>
      {ask.cmd && <pre>{hiddenChips(ask.cmd) ?? ask.cmd}</pre>}
      <div className="small muted">
        {ask.cwd && (
          <span className={ask.out ? 'ask-out' : undefined} data-tip={ask.out ? 'The folder it runs in is outside this workspace' : 'The folder it runs in'}>
            in <span className="mono">{ask.cwd === '.' ? 'the workspace' : ask.cwd}</span>{ask.out && ': outside this workspace'}
          </span>
        )}
        {ask.cut && <span className="ask-out" data-tip="The command is longer than 2,000 characters: read the rest in its tab">{ask.cwd && ' · '}cut short</span>}
      </div>
    </div>
  )
}

export function AskDiff({ diff }: { diff: string }) {
  const [open, setOpen] = useState(false)
  const lines = diff.split('\n')
  return (
    <div className="ask-diff">
      <pre>
        {(open ? lines : lines.slice(0, 8)).map((l, i) => (
          <div key={i} className={l[0] === '+' ? 'dl-add' : l[0] === '-' ? 'dl-del' : l[0] === '…' ? 'muted' : undefined}>
            {l[0] === '+' || l[0] === '-' ? <>{sign(l)}{hiddenChips(l.slice(1)) ?? l.slice(1)}</> : l || ' '}
          </div>
        ))}
      </pre>
      {lines.length > 8 && (
        <button type="button" className="link small" onClick={() => setOpen(o => !o)}>
          {open ? 'Collapse' : `Expand: ${lines.length - 8} more lines`}
        </button>
      )}
    </div>
  )
}

// the bar under the terminal (App's ask-bar): a +N −M chip in it opens AskDiff over it (its terminal shows one too)
// explain (a command ask's ?: useExplain) gives the bar its button, and its line over the bar
export function AskWrap({ diff, tab, agent, ask, explain, children }: { diff?: string; tab?: string; agent?: string; ask?: Ask; explain?: () => Promise<AskExplained>; children: (chip: ReactNode, why: ReactNode) => ReactNode }) {
  const [open, setOpen] = useState(false)
  const x = useExplain(tab ?? '', ask, explain, agent)
  if (!diff && !x.button) return <>{children(null, null)}</>
  const { add, del } = diff ? diffCounts(diff) : { add: 0, del: 0 }
  const chip = diff && (
    <button type="button" className="ask-chip mono" aria-expanded={open} data-tip={open ? 'Hide the change' : 'Show the change it asks to make'} onClick={() => setOpen(o => !o)}>
      <span className="add">+{add}</span> <span className="del">−{del}</span>
    </button>
  )
  return (
    <div className="ask-wrap">
      {open && diff && <AskDiff diff={diff} />}
      {x.line}
      {children(chip, x.button)}
    </div>
  )
}

// the ? on a command ask (claude's Bash) and E on its card: Laki AI's plain words for what it will do (the daemon's
// askExplain, kept per command), a shimmer line while it reads it. Only on the click or the key: it never runs on its
// own, answers nothing and moves no choice or focus. explain: none (Laki AI off, an older daemon): no button. Kept here
// per tab and ask, so the ask bar, the Reader and Needs you show the same line
const explained = new Map<string, AskExplained | { err: string } | 'loading'>()
export function useExplain(tab: string, ask: Ask | undefined, explain?: () => Promise<AskExplained>, agent?: string) {
  const [, redo] = useState(0)
  useEffect(() => {
    const f = () => redo(n => n + 1)
    addEventListener('laki-explained', f)
    return () => removeEventListener('laki-explained', f)
  }, [])
  const k = `${tab}\n${ask?.what ?? ''}`
  const can = !!explain && !!ask && typeof explainWhat(ask, ' ', agent) !== 'string' // a command, another agent's menu, a bigger change; never claude's question
  const got = can ? explained.get(k) : undefined
  const go = () => {
    if (!can || (got && !(typeof got === 'object' && 'err' in got))) return // asked once: its line stays; a failure asks again
    explained.set(k, 'loading')
    dispatchEvent(new Event('laki-explained'))
    explain!().then(
      r => void explained.set(k, r),
      (e: Error) => void explained.set(k, { err: e.message }),
    ).finally(() => dispatchEvent(new Event('laki-explained')))
  }
  const button = can ? (
    <button type="button" className="ask-explain" aria-label="What will this do?" aria-keyshortcuts="E" data-tip="What will this do? Laki AI says it in a line (E)" onClick={e => (e.stopPropagation(), go())}>
      ?
    </button>
  ) : null
  const line = !got ? null : got === 'loading' ? (
    <div className="ask-explained muted ai-shimmer" aria-busy="true">Laki AI is reading the {ask?.tool && ask.tool !== 'Bash' ? 'change' : 'command'}…</div>
  ) : 'err' in got ? (
    <div className="ask-explained err">{got.err}</div>
  ) : (
    <div className="ask-explained" role="note">
      {got.does}
      {got.undo === 'no' && <span className="danger"> Can't be undone.</span>}
      {got.outside && <span className="warn"> Reaches outside this workspace.</span>}
      {got.cut && <span className="danger"> Not the whole command was read.</span>}
    </div>
  )
  const key = (e: KeyEvent) => can && !e.metaKey && !e.ctrlKey && !e.altKey && (e.key === 'e' || e.key === 'E') && (e.preventDefault(), go(), true)
  return { button, line, key }
}

export const MORE = 20 // an expand arrow's lines
// a file's expanded lines: key, the diff they're for; lines, the file (none yet: read on the first click); up, each
// hunk's lines shown above it; down, those after the last hunk; err, why it couldn't be read
type Ctx = { key: string; lines?: string[]; up: Record<number, number>; down: number; err?: string }
// expand arrows, as GitHub's: the unchanged lines around a file's hunks (Changes and the full review), read once from
// read: the worktree's file (what the diff's new side is), or the PR head's for the PR's diff. ok: a file that has any
// (not an image, nor added, taken out or untracked); keyOf: the diff they're for (another: as new)
export function useExpand(read: (p: string) => Promise<FileContent>, ok: (p: string, fd: FileDiff) => boolean, keyOf: (p: string, fd: FileDiff) => string) {
  const [ctx, setCtx] = useState<Record<string, Ctx>>({})
  const ctxOf = (p: string, fd: FileDiff): Ctx => (k => (ctx[p]?.key === k ? ctx[p] : { key: k, up: {}, down: 0 }))(keyOf(p, fd)) // the diff moved: as new
  const can = (p: string, fd: FileDiff) => ok(p, fd) && !!fd.hunks.length
  const gapsFor = (p: string, fd: FileDiff): Gap[] => gapsOf(fd.hunks.map(h => h.split('\n', 1)[0]), ctxOf(p, fd).lines?.length ?? Infinity)
  const more = (p: string, fd: FileDiff, where: number | 'down', n: number) => {
    const c = ctxOf(p, fd)
    const grow = (x: Ctx): Ctx => (where === 'down' ? { ...x, down: x.down + n } : { ...x, up: { ...x.up, [where]: (x.up[where] ?? 0) + n } })
    const now = (m: Record<string, Ctx>) => (m[p]?.key === c.key ? m[p] : c) // two clicks before a render: both count
    if (c.lines) return setCtx(m => ({ ...m, [p]: grow(now(m)) }))
    read(p).then(
      fc => {
        // cut: its first 512 KB only, so a hunk past them has no lines to show
        if (fc.text === undefined || fc.lossy || fc.cut) throw new Error(fc.text === undefined ? 'not a text file' : fc.cut ? 'the file is over 512 KB' : 'not UTF-8 text')
        const lines = fc.text.split(/\r?\n/)
        if (lines.at(-1) === '') lines.pop()
        setCtx(m => ({ ...m, [p]: grow({ ...now(m), lines, err: undefined }) }))
      },
      (e: Error) => setCtx(m => ({ ...m, [p]: { ...c, err: String(e?.message ?? e) } })),
    )
  }
  // a file's lines with the expanded ones: below each hunk's header, the gap's last lines; after the last hunk, the next
  const expanded = (p: string, fd: FileDiff): FileDiff => {
    const c = ctxOf(p, fd)
    if (!c.lines || !can(p, fd)) return fd
    const gaps = gapsFor(p, fd)
    const at = (n: number, g: Gap): DiffLine => ({ text: ` ${c.lines![n - 1]}`, old: n + g.shift, new: n, ctx: true })
    const out: DiffLine[] = []
    for (const l of fd.lines) {
      out.push(l)
      const g = l.text.startsWith('@@') && l.hunk !== undefined ? gaps[l.hunk] : undefined
      if (g) for (let n = Math.max(g.from, g.to - (c.up[l.hunk!] ?? 0) + 1); n <= g.to; n++) out.push(at(n, g))
    }
    const t = gaps.at(-1)!
    for (let n = t.from; n <= Math.min(t.to, t.from + c.down - 1); n++) out.push(at(n, t))
    return { ...fd, lines: out }
  }
  // the lines still hidden above a hunk (h) or after the last ('down'); Infinity: the file isn't read yet
  const hidden = (p: string, fd: FileDiff, h: number | 'down') => {
    const gaps = gapsFor(p, fd)
    const g = h === 'down' ? gaps.at(-1) : gaps[h]
    const c = ctxOf(p, fd)
    return g ? Math.max(0, g.to - g.from + 1 - (h === 'down' ? c.down : (c.up[h] ?? 0))) : 0
  }
  const expander = (p: string, fd: FileDiff, h: number | 'down') => {
    const n = can(p, fd) ? hidden(p, fd, h) : 0
    if (!n) return null
    const up = h !== 'down'
    const tip = n === Infinity ? `More of the file ${up ? 'above' : 'below'}, if there is any` /* not read yet */ : n <= MORE ? `The ${n} line${n === 1 ? '' : 's'} ${up ? 'above' : 'below'}` : `${MORE} more of the ${n} lines ${up ? 'above' : 'below'} · ⇧-click: all of them`
    const err = ctxOf(p, fd).err
    return (
      <button type="button" className={`fr-expand ${up ? '' : 'down'}`} data-tip={err ? `Can't show the file: ${err}` : tip} onClick={e => (e.stopPropagation(), more(p, fd, h, e.shiftKey ? Infinity : MORE))} onMouseDown={e => e.stopPropagation()}>
        <Icon name={up ? 'chevronUp' : 'chevron'} size={12} />
        {n !== Infinity && <span>{n}</span>}
      </button>
    )
  }
  return { expanded, expander }
}

// U345: the open comment box of a diff: its line and its text, kept in lineDraft.ts as it's typed. toggle: a click on a
// line (the open one again: closed); box: CommentBox's own props: onClose keeps the text, onDone (sent) and onCancel (its
// toast's Undo brings it back) drop it; drafts: the marks of the closed ones on a line, and the ones whose line is gone
const LineDrafts = lazy(() => import('./LineDrafts'))
const SuggestButton = lazy(() => import('./SuggestButton'))
type LineBox = { path: string; line: DiffLine; from?: number; text: string }
export function useLineBox(api: PanelApi) {
  const ws = api.ws ?? ''
  const [at, setAt] = useState<LineBox | null>(null)
  const [, redraw] = useState(0)
  const is = (a: LineBox | null, path: string, line: DiffLine, from?: number) => a?.path === path && sameLine(a.line, line) && a.from === from
  const show = (path: string, line: DiffLine, from?: number): LineBox => ({ path, line, from, text: lineDraft(lineAt(ws, path, line, from)) })
  const drop = (a: LineAt) => (lineDraftSet(a, ''), redraw(n => n + 1))
  const on = (l: DiffLine, d: LineAt) => !l.text.startsWith('@@') && (d.side === 'LEFT' ? l.old : l.new) === d.line && (d.side === 'RIGHT' || l.new === undefined)
  const shut = (a: LineBox) => setAt(x => (is(x, a.path, a.line, a.from) ? null : x))
  const spot = at && lineAt(ws, at.path, at.line, at.from)
  return {
    at,
    close: () => setAt(null),
    toggle: (path: string, line: DiffLine, from?: number) => setAt(a => (is(a, path, line, from) ? null : show(path, line, from))),
    has: (path: string) => (ds => (ds.length ? (l: DiffLine) => ds.some(d => on(l, d)) : undefined))(lineDrafts(ws, path)),
    marks: (path: string, l: DiffLine) => lineDrafts(ws, path).filter(d => on(l, d) && !is(at, path, l, d.from)).map(d => <Suspense key={`${d.side}${d.from ?? ''}`} fallback={null}><LineDrafts d={d} onOpen={() => setAt(show(path, l, d.from))} onDrop={() => drop(d)} /></Suspense>),
    lost: (path: string, lines: DiffLine[]) => lineDrafts(ws, path).filter(d => !lines.some(l => on(l, d)) && !(at && spot!.line === d.line && at.path === path)).map(d => <Suspense key={`${d.side}${d.line}-${d.from ?? ''}`} fallback={null}><LineDrafts d={d} onDrop={() => drop(d)} /></Suspense>),
    box: at && {
      ...at,
      setText: (text: string) => (lineDraftSet(spot!, text), setAt(a => (a && is(a, at.path, at.line, at.from) ? { ...a, text } : a))),
      onClose: () => shut(at),
      onDone: () => (lineDraft(spot!) === at.text && drop(spot!), shut(at)),
      onCancel: () => (drop(spot!), shut(at), at.text.trim() && api.undoToast?.('Comment dropped', () => (lineDraftSet(spot!, at.text), setAt(at)))),
    },
  }
}
// a comment on one diff line (or lines: from), as it was when the box opened: to the PR on GitHub, or to the
// workspace's agent; onAdd (the full review's): onto its list of comments instead. The text lives in the caller
// (useLineBox): a refresh can move the line, and the box with it.
export function CommentBox({ path, line, from, text, setText, pr, api, fd, onAdd, onClose, onDone, onCancel }: NonNullable<ReturnType<typeof useLineBox>['box']> & { pr?: number; api: PanelApi; fd?: FileDiff /* its file's: Suggest (F265); none of one the size cap cut, its last line may be half */; onAdd?: () => void }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const n = line.new ?? line.old!
  const where = from ? `lines ${from}-${n}` : `line ${n}`
  const go = (f: () => Promise<unknown>) => {
    if (busy || !text.trim()) return
    setBusy(true)
    setErr('')
    f().then(onDone, e => (setErr(String(e?.message ?? e)), setBusy(false)))
  }
  const toPR = () => pr && go(() => api.comment({ path, line: n, startLine: from, side: line.new === undefined ? 'LEFT' : 'RIGHT', body: forGitHub(text) }))
  // a pasted or dropped picture or file: kept by the daemon (imageSave, fileSave), its path a 📎 line of the comment
  const [keeping, setKeeping] = useState(0)
  const latest = useRef(text) // what's typed now: each path goes onto it, not onto the text as the drop found it
  latest.current = text
  const attach = (fs: File[]) => {
    if (!fs.length) return false
    setKeeping(k => k + fs.length)
    for (const f of fs)
      void keepFile(f, (data, ext) => daemon.call<string>('imageSave', { data, ext, ws: api.ws }), (data, name) => daemon.call<string>('fileSave', { data, name, ws: api.ws }))
        .then(r => setText((latest.current = `${latest.current.replace(/\s+$/, '')}\n${ATTACH}${r.path}`.replace(/^\n/, ''))), e => setErr(`${f.name}: ${(e as Error).message}`))
        .finally(() => setKeeping(k => k - 1))
    return true
  }
  const files = attachments(text)
  // to an agent of the workspace: the focused one first, another from the ▾ (agents: the workspace's live agent tabs)
  const [to, setTo] = useState(api.agents[0]?.id)
  const agent = api.agents.find(a => a.id === to) ?? api.agents[0]
  const [menu, openMenu] = useMenu()
  const toAgent = (tab = agent?.id) => go(() => api.toAgent(`About ${path}, line ${n}${line.new === undefined ? ' (removed)' : ''}: \`${line.text.slice(1).trim()}\`\n\n${forAgent({ path, line: n, startLine: from, side: line.new === undefined ? 'LEFT' : 'RIGHT', body: text })}`, true, tab))
  const add = () => text.trim() && onAdd!()
  // the mic, as the Reader's: Voice's cloud records into the box (its words and vocabulary; a click starts, the next
  // writes it down there), else macOS dictation in the app
  const box = useRef<HTMLTextAreaElement>(null)
  const voice = useVoice()
  const cloud = cloudVoice()
  const dictate = !cloud && bridge?.dictate ? () => (box.current?.focus(), setTimeout(() => bridge!.dictate!(), 150)) : undefined
  const mic = (cloud || dictate) && (
    <button
      type="button"
      className={`ib dl-mic${cloud && voice.phase !== 'idle' ? ` voice-${voice.phase}` : ''}`}
      aria-label={cloud && voice.phase === 'listening' ? 'Stop and insert' : 'Dictate'}
      data-tip={cloud ? (voice.phase === 'listening' ? 'Stop and insert; Esc drops it' : 'Dictate: tap, talk, then tap again') : 'Dictate (macOS dictation)'}
      disabled={cloud && voice.phase === 'writing'}
      onMouseDown={e => e.preventDefault() /* the box keeps the focus */}
      onClick={cloud ? () => (voice.phase === 'listening' ? voiceStop() : (box.current?.focus(), void voiceStart())) : dictate}
    >
      <Icon name="mic" />
    </button>
  )
  const sendButton = (
    <span className="split">
      <button disabled={busy || !text.trim()} onClick={() => toAgent()} data-tip={agent ? `When its turn ends: ${agent.name}` : 'When its turn ends'}>
        Send to {agent?.name ?? 'the agent'}
      </button>
      {api.agents.length > 1 && <IconButton icon="chevron" title="Another agent of this workspace" disabled={busy} onClick={e => openMenu(e, api.agents.map(a => ({ label: a.name, icon: 'send', hint: a.id === agent?.id ? '✓' : undefined, run: () => setTo(a.id) }) as MenuItem))} />}
    </span>
  )
  return (
    <div className="dl-comment" onClick={e => e.stopPropagation()} onMouseUp={e => e.stopPropagation()}>
      <textarea
        ref={box}
        autoFocus
        rows={3}
        value={text}
        placeholder={`A comment on ${where} · ⌘⏎ ${onAdd ? 'adds it to the review' : pr ? 'posts it' : 'sends it to the agent'}`}
        onChange={e => setText(e.target.value)}
        onPaste={e => attach([...e.clipboardData.files]) && e.preventDefault()}
        onDragOver={e => e.dataTransfer.types.includes('Files') && e.preventDefault()}
        onDrop={e => attach([...e.dataTransfer.files]) && e.preventDefault()}
        onKeyDown={e => {
          e.stopPropagation() // the full review's keys: not while typing
          if (e.key === 'Escape') onClose()
          else if (e.key === 'Enter' && e.metaKey) onAdd ? add() : pr ? toPR() : agent && toAgent()
        }}
      />
      {(files.length > 0 || keeping > 0) && (
        <div className="dl-files">
          {files.map(f => (
            <span key={f} className="chip dl-file" data-tip={f}>
              <Icon name={/\.(png|jpe?g|gif|webp)$/i.test(f) ? 'image' : 'file'} size={12} /> {f.split('/').pop()}
              <button type="button" className="x" aria-label={`Remove ${f.split('/').pop()}`} onClick={() => setText(text.split('\n').filter(l => l !== `${ATTACH}${f}`).join('\n'))}>
                ×
              </button>
            </span>
          ))}
          {keeping > 0 && <span className="muted small">Keeping {keeping}…</span>}
          {pr && files.length > 0 && <span className="muted small">to the agent only: GitHub gets the words</span>}
        </div>
      )}
      {err && <div className="warn small">{err}</div>}
      <div className="row">
        {onAdd ? (
          <>
            <button className="primary" disabled={!text.trim()} onClick={add}>
              Add to the review
            </button>
            {!!api.agents.length && sendButton}
          </>
        ) : (
          <>
            {pr ? (
              <button className="primary" disabled={busy || !text.trim()} onClick={toPR}>
                Comment on PR #{pr}
              </button>
            ) : (
              <span className="muted small">No PR yet</span>
            )}
            {api.agents.length ? sendButton : <span className="muted small">No agent running here</span>}
          </>
        )}
        <span className="grow" />
        {fd && !fd.cut && <Suspense fallback={null}><SuggestButton diff={fd.lines} line={line} from={from} text={text} box={box} /></Suspense>}
        {mic}
        <button className="link small" onClick={onCancel}>
          Cancel
        </button>
      </div>
      {menu}
    </div>
  )
}

// an image the changes touched, before and after in ImageCompare (one side alone when it's new or gone; a renamed one's
// before is its old path's), each with its size in pixels and bytes; a click shows it full size. An SVG is an <img> too: never markup in the page
export const IMAGE = /\.(png|jpe?g|gif|webp|svg)$/i
export function ImageDiff({ api, path, status, old }: { api: PanelApi; path: string; status: string; old?: string }) {
  const [sides, setSides] = useState<[string, FileContent | string][]>([])
  const [zoom, setZoom] = useState<string | null>(null)
  useEffect(() => {
    const at = imageSides({ path, status, old })
    const want: [string, Promise<FileContent> | null][] = [
      ['before', at.before === undefined ? null : api.read(at.before, true)],
      ['after', at.after === undefined ? null : api.read(at.after)],
    ]
    let live = true
    Promise.all(want.filter(([, p]) => p).map(([label, p]) => p!.then(c => [label, c] as [string, FileContent], e => [label, (e as Error).message] as [string, string]))).then(r => live && setSides(r))
    return () => void (live = false)
  }, [path, status, old])
  const both = sides.length === 2 ? sides.map(([, c]) => (typeof c === 'string' ? undefined : c)) : []
  const [a, b] = both
  useEffect(() => {
    if (!zoom) return
    const f = (e: KeyboardEvent) => e.key === 'Escape' && (e.stopPropagation(), closeTo(() => setZoom(null)))
    window.addEventListener('keydown', f, true)
    return () => window.removeEventListener('keydown', f, true)
  }, [zoom])
  return (
    <div className="img-diff">
      {!sides.length && <span className="muted small pad">Loading…</span>}
      {a?.image && b?.image ? (
        <ImageCompare key={path} src={[a.image, b.image]} notes={[sizeText(a.size), sizeText(b.size)]} first="side" onZoom={(img, src) => openFrom(img, () => setZoom(src))} />
      ) : (
        sides.map(([label, c]) => <ImageSide key={label} label={label} c={c} onZoom={setZoom} />)
      )}
      {zoom && (
        <div role="presentation" className="img-zoom" data-zoom onClick={() => closeTo(() => setZoom(null))} data-tip="Click or Esc to close">
          <img src={zoom} alt={path} />
        </div>
      )}
    </div>
  )
}

function ImageSide({ label, c, onZoom }: { label: string; c: FileContent | string; onZoom: (src: string) => void }) {
  const [px, setPx] = useState('')
  if (typeof c === 'string' || !c.image)
    return (
      <figure className="img-side">
        <span className="muted small">{typeof c === 'string' ? c : `too big to show (${sizeText(c.size)})`}</span>
        <figcaption className="muted small">{label}</figcaption>
      </figure>
    )
  return (
    <figure className="img-side">
      <img src={c.image} alt={label} onLoad={e => setPx(`${e.currentTarget.naturalWidth}×${e.currentTarget.naturalHeight} · `)} {...act(e => openFrom(e.currentTarget, () => onZoom(c.image!)))} />
      <figcaption className="muted small">
        {label} · {px}
        {sizeText(c.size)}
      </figcaption>
    </figure>
  )
}

// lines picked for Revert (⌥-click, ⇧-click a range): one hunk's, by their index in its body; last: where ⇧ starts
type Picks = { path: string; hunk: number; text: string; at: number[]; last: number }

// Revert: a hunk, picked lines or a whole file back to the base (PanelApi's undoHunk, undoFile: Undo in the toast).
// off: the PR's diff, which needn't be the worktree's; reset: what drops the picks (another workspace, another diff)
export function useRevert(api: PanelApi, byFile: Map<string, FileDiff>, off: boolean, reload: () => void, reset: string, noSpace = false) { // noSpace: Hide whitespace on: no hunk or line Revert (SPACE_TIP)
  // a refresh that changes their hunk drops them
  const [picks, setPicks] = useState<Picks | null>(null)
  useEffect(() => setPicks(p => (p && byFile.get(p.path)?.hunks[p.hunk] === p.text ? p : null)), [byFile])
  useEffect(() => setPicks(null), [reset])
  useEffect(() => {
    if (!picks) return
    // Esc drops them, before a terminal with the keyboard gets it (its agent would stop)
    const f = (e: KeyboardEvent) => escapes(e) && (e.stopPropagation(), e.preventDefault(), setPicks(null)) // not a dialog's (Revert's ask): it keeps them
    window.addEventListener('keydown', f, true)
    return () => window.removeEventListener('keydown', f, true)
  }, [!!picks])
  // ⌥-click toggles a + or - line, ⇧-click picks the range from the last pick (one hunk's: another's starts over)
  const pickLine = (path: string, l: DiffLine, range: boolean) => {
    const text = byFile.get(path)?.hunks[l.hunk!]
    if (text === undefined || l.at === undefined) return
    setPicks(p => {
      const here = p && p.path === path && p.hunk === l.hunk ? p : null
      if (!here || !range) {
        const at = here?.at.includes(l.at!) ? here.at.filter(x => x !== l.at) : [...(here?.at ?? []), l.at!]
        return at.length ? { path, hunk: l.hunk!, text, at, last: l.at! } : null
      }
      const [a, b] = [Math.min(here.last, l.at!), Math.max(here.last, l.at!)]
      const span = (byFile.get(path)?.lines ?? []).filter(x => x.hunk === l.hunk && x.at !== undefined && x.at >= a && x.at <= b && changeLine(x)).map(x => x.at!)
      return { ...here, at: [...new Set([...here.at, ...span])], last: l.at! }
    })
  }
  const picked = (path: string, l: DiffLine) => !!picks && picks.path === path && picks.hunk === l.hunk && l.at !== undefined && picks.at.includes(l.at)
  const [busy, setBusy] = useState(false)
  const revert = (f: () => Promise<boolean>) => {
    if (busy) return
    setBusy(true)
    f().then(done => done && setPicks(null), () => {}).finally(() => setBusy(false)) // a no keeps the picks
  }
  const revertHunk = (path: string, hunk: number) => {
    const text = byFile.get(path)?.hunks[hunk]
    if (text !== undefined) revert(() => api.undoHunk(path, text, undefined, reload))
  }
  const revertPicks = () => picks && revert(() => api.undoHunk(picks.path, picks.text, [...picks.at].sort((a, b) => a - b), reload))
  const revertFile = (path: string) => revert(() => api.undoFile(path, reload))
  // a ⌥- or ⇧-click on a + or - line picks it; true: it did
  const onPick = (path: string, l: DiffLine, e: MouseEvent) => {
    if (!(e.altKey || e.shiftKey) || off || noSpace || !changeLine(l) || byFile.get(path)?.cut) return false
    pickLine(path, l, e.shiftKey)
    return true
  }
  // ⌥ and ⇧ pick lines: no text selection meanwhile
  const noSelect = (e: MouseEvent) => (e.altKey || e.shiftKey) && !off && !noSpace && e.preventDefault()
  // Prompt? (a hunk header's, Laki AI on): the sentence of yours that asked for this change (PanelApi's promptBlame,
  // the workspace's first agent's chat), under the header; its Revise & send fix: a correction to that agent naming the
  // file and lines (toAgent: when its turn ends). A second click closes it
  const [blame, setBlame] = useState<{ path: string; hunk: number; text: string; tab: string; got?: { quote?: string } | { err: string }; fix: string } | null>(null)
  useEffect(() => setBlame(null), [reset])
  const askBlame = (path: string, hunk: number) => {
    const text = byFile.get(path)?.hunks[hunk]
    const tab = api.agents[0]?.id
    if (text === undefined || !tab || !api.promptBlame) return
    if (blame?.path === path && blame.hunk === hunk && blame.text === text) return setBlame(null)
    setBlame({ path, hunk, text, tab, fix: '' })
    const got = (g: { quote?: string } | { err: string }) => setBlame(b => (b && b.path === path && b.hunk === hunk && b.text === text ? { ...b, got: g } : b))
    api.promptBlame(path, text, tab).then(got, (e: Error) => got({ err: e.message }))
  }
  const blameBox = (path: string, l: DiffLine) => {
    const b = blame
    if (!b || b.path !== path || b.hunk !== l.hunk || !l.text.startsWith('@@') || byFile.get(path)?.hunks[b.hunk] !== b.text) return null // its hunk changed since (the agent at work): gone
    const quote = b.got && 'quote' in b.got ? b.got.quote : undefined
    const send = () => {
      const m = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(b.text)
      const n = m ? Number(m[2] ?? 1) : 0
      const where = m ? (n > 1 ? `, lines ${m[1]}–${Number(m[1]) + n - 1}` : `, line ${m[1]}`) : ''
      void api.toAgent(`In ${path}${where}${quote ? ` (what you changed for my “${quote}”)` : ''}: ${b.fix.trim()}`, false, b.tab).then(() => setBlame(null), () => {})
    }
    return (
      <div className="dl-blame">
        {!b.got ? <span className="muted">Laki AI is reading your messages…</span> : 'err' in b.got ? <span className="err">{b.got.err}</span> : quote ? <blockquote>“{quote}”</blockquote> : <span className="muted">None of your messages to the agent asks for this change</span>}
        {b.got && !('err' in b.got) && (
          <form onSubmit={e => (e.preventDefault(), b.fix.trim() && send())}>
            <input value={b.fix} placeholder={quote ? 'Revise it: what it should do instead' : 'What it should do instead'} aria-label="Revise" onChange={e => setBlame(x => x && { ...x, fix: e.target.value })} />
            <button type="submit" className="primary" disabled={!b.fix.trim()}>
              Revise & send fix
            </button>
          </form>
        )}
      </div>
    )
  }
  // a hunk header's Prompt? and Revert
  const hunkHead = (path: string, l: DiffLine, cut?: boolean) => (
    <>
      <span>{l.text || ' '}</span>
      {api.promptBlame && api.agents.length > 0 && l.hunk !== undefined && (
        <button type="button" className={`dl-prompt${blame?.path === path && blame.hunk === l.hunk && byFile.get(path)?.hunks[l.hunk!] === blame.text ? ' on' : ''}`} aria-expanded={blame?.path === path && blame.hunk === l.hunk && byFile.get(path)?.hunks[l.hunk!] === blame.text} data-tip="Which of your messages asked for this change (Laki AI)" onClick={e => (e.stopPropagation(), askBlame(path, l.hunk!))}>
          Prompt?
        </button>
      )}
      {!off && !cut && l.hunk !== undefined && (
        <button type="button" className={`dl-revert${noSpace ? ' off' : ''}`} disabled={busy} aria-disabled={noSpace || undefined} data-tip={noSpace ? SPACE_TIP : 'Take this hunk back to the base: Undo is in the toast'} onClick={e => (e.stopPropagation(), noSpace || revertHunk(path, l.hunk!))}>
          Revert
        </button>
      )}
    </>
  )
  const bar = picks && (
    <div className="dl-picks" role="status">
      <span>
        {picks.at.length} line{picks.at.length === 1 ? '' : 's'} picked
      </span>
      <button type="button" className="primary" disabled={busy} onClick={revertPicks}>
        Revert these
      </button>
      <button type="button" className="link small" onClick={() => setPicks(null)}>
        Esc
      </button>
    </div>
  )
  return { picked, onPick, noSelect, hunkHead, blameBox, revertFile, bar }
}

// Viewed, as on GitHub's Files changed: each file of the PR's viewerViewedState (VIEWED, UNVIEWED, DISMISSED: viewed,
// then changed by a commit); none for a file the PR hasn't. mine: ticks made here until GitHub's next answer has them
export function useGhViewed(api: PanelApi, ws: string, pr?: number) {
  const [gh, , reload] = useLoad<PRFiles | null>(pr ? api.prFiles : () => Promise.resolve(null), `${ws}#${pr ?? ''}`, 60000)
  const marks = useRef(viewedMarks()).current // R100: a failed call never undoes a newer click
  const [mine, setMine] = useState<Record<string, string>>({})
  useEffect(() => setMine({}), [ws])
  // kept until GitHub's answer has them (one asked for before the tick doesn't); looked at again once they're sent: the same
  // answer again draws nothing (useLoad), so a tick taken back would stay over what GitHub says later
  const now = useRef(gh)
  now.current = gh
  const settle = () => setMine(m => Object.fromEntries(Object.entries(m).filter(([p, v]) => now.current?.files[p] !== v)))
  useEffect(settle, [gh])
  const [err, setErr] = useState('')
  const viewedOf = (p: string): string | undefined => mine[p] ?? gh?.files[p]
  const line = useRef(Promise.resolve()) // every mark's calls in one line: a later click's never lands before an earlier one's
  // shown at once, sent one after another (a folder's at a time: GitHub's limits); a failure puts back the ones not sent
  // ponytail: a call per file (GitHub's markFileAsViewed takes one path), so a few hundred take a minute or two
  const mark = (ps: string[], on: boolean) => {
    if (!gh || !ps.length) return
    const was = Object.fromEntries(ps.map(p => [p, viewedOf(p)!]))
    const state = on ? 'VIEWED' : 'UNVIEWED'
    const seen = marks.mark(ps)
    setMine(m => ({ ...m, ...Object.fromEntries(ps.map(p => [p, state])) }))
    setErr('')
    let sent = 0
    line.current = ps
      .reduce((chain, p) => chain.then(() => api.setViewed(p, on, gh.id)).then(() => void sent++), line.current)
      .catch(e => (setMine(m => ({ ...m, ...marks.back(ps.slice(sent), seen, was) })), setErr(String(e?.message ?? e)), reload())) // then GitHub's own, read again
      .then(settle)
  }
  return { viewedOf, mark, err }
}

// a file's page on the repo's site (PanelApi's web): at the base branch, or at the branch as pushed; line: a diff
// line's numbers, the base's for the one, the branch's for the other. webItems: in a submenu
export const webSub = (api: PanelApi, path: string, base: string, branch?: string, line?: { old?: number; new?: number }): MenuItem[] =>
  api.web
    ? [
        { label: `At ${base.replace(/^origin\//, '')}`, icon: 'gitBranch', sub: `the base branch on origin${line?.old ? `, line ${line.old}` : ''}`, run: () => api.web!(path, 'base', line?.old) },
        { label: `At ${branch || 'this branch'}`, icon: 'gitBranch', sub: `as pushed to origin${line?.new ? `, line ${line.new}` : ''}`, run: () => api.web!(path, 'branch', line?.new) },
      ]
    : []
export const webItems = (api: PanelApi, path: string, base: string, branch?: string, line?: { old?: number; new?: number }): MenuItem[] => [
  ...(canPage(api, path) ? [{ label: 'View as page', icon: 'globe', sub: 'as it is in the worktree now', run: () => api.page!(path) } as MenuItem] : []),
  ...(api.web ? [{ label: 'Open on remote', icon: 'externalLink', items: webSub(api, path, base, branch, line) } as MenuItem] : []),
]
// View as page: an HTML file there is a local worktree for
// ponytail: Open in the browser there is your default one; a ⌘-click into Laki's own Browser if its devtools are wanted
export const canPage = (api: PanelApi, path: string) => !!api.page && isPage(path)

// a thread's key across refreshes: where it is and when it began (the daemon gives no id)
export const threadKey = (t: Thread) => `${t.path}:${t.line ?? ''}:${t.comments[0]?.at ?? t.comments[0]?.body.slice(0, 40)}`

// a thread's suggestion as an edit: lines on the new file's side whose hunk shows them (what the review saw: Apply
// needs the file's lines there to be those still)
const editOf = (t: Thread, lines?: string[]): Suggestion | null => {
  if (!lines || t.side !== 'RIGHT' || !t.line || !t.hunk) return null
  const start = t.startLine ?? t.line
  const seen = reviewedLines(t.hunk, t.line - start + 1)
  return seen && { start, end: t.line, seen, lines }
}

export type ApplyProps = { text?: string; pending?: Suggestion[]; busy?: boolean; onApply?: (edits: Suggestion[]) => void } // an open thread's: its file now, the file's suggestions still to apply

// the open threads' suggestions (each one's newest), the files they're on read as they are now, and Apply: what a
// ThreadCard of an open thread takes (props(t))
export function useSuggestions(api: PanelApi, open: Thread[], ws: string, threads: unknown) {
  const edits = new Map<string, Suggestion[]>()
  for (const t of open) {
    const e = !t.outdated && editOf(t, t.comments.map(c => suggestionOf(c.body)).filter(x => !!x).at(-1)?.lines)
    if (e) edits.set(t.path, [...(edits.get(t.path) ?? []), e])
  }
  const [texts, setTexts] = useState<Record<string, string | undefined>>({})
  const [n, setN] = useState(0) // after an Apply and its Undo: read again
  const [busy, setBusy] = useState(false)
  useEffect(() => setTexts({}), [ws])
  const files = [...edits.keys()].join('\n')
  useEffect(() => {
    let alive = true
    for (const f of files ? files.split('\n') : []) api.read(f).then(c => alive && setTexts(x => ({ ...x, [f]: c.text })), () => {})
    return () => {
      alive = false
    }
  }, [files, threads, n])
  const pending = (path: string) => (edits.get(path) ?? []).filter(e => texts[path] === undefined || sameLines(linesAt(texts[path]!, e.start, e.end), e.seen))
  const apply = (path: string, es: Suggestion[]) => {
    setBusy(true)
    api
      .apply(path, es, () => setN(x => x + 1))
      .catch(() => {})
      .finally(() => setBusy(false))
  }
  return (t: Thread): ApplyProps => ({ text: texts[t.path], pending: pending(t.path), busy, onApply: es => apply(t.path, es) })
}

// a review thread: where (a click shows the file at that line; noHead: drawn at its line already), then each comment
// as Markdown, a suggestion as a diff
// a comment's copy button, at the end of its head (shown on hover, styles.css): its Markdown as written
export function CopyComment({ text }: { text: string }) {
  const [done, setDone] = useState(false)
  return <IconButton icon={done ? 'check' : 'copy'} className="sp-copy" title={done ? 'Copied' : 'Copy the comment'} onClick={() => void navigator.clipboard.writeText(text).then(() => (setDone(true), setTimeout(() => setDone(false), 1500)), () => {})} />
}

// acts: Reply, Resolve and Unresolve on GitHub (the side panel's; head: the PR's head commit, Fixed in's), done after each
export function ThreadCard({ t, api, noHead, acts, reload, ...a }: { t: Thread; api: PanelApi; noHead?: boolean; acts?: { head?: string; done: () => void }; reload?: () => void } & ApplyProps) {
  return (
    <div className={`sp-thread${t.resolved ? ' resolved' : ''}`}>
      {!noHead && (
        <button className="sp-thread-head" onClick={() => api.preview(t.path, t.line)} data-tip="Show the file at this line">
          <Icon name="file" />
          <span className="sp-thread-path">
            {t.path}
            {t.line ? `:${t.line}` : ''}
          </span>
          {t.outdated && <span className="tag">outdated</span>}
        </button>
      )}
      {t.comments.map((c, j) => (
        <div key={j} className="sp-comment">
          <div className="sp-comment-by">
            <Avatar login={c.author} size={16} />
            <b>{c.author}</b>
            {c.at && <span className="muted">{ago(c.at)}</span>}
            <CopyComment text={c.body} />
          </div>
          {(s =>
            s ? (
              <>
                {s.rest && <Folded text={s.rest} lines={10} html />}
                <Suggested t={t} lines={s.lines} {...a} />
              </>
            ) : (
              <Folded text={c.body} lines={10} html />
            ))(suggestionOf(c.body))}
        </div>
      ))}
      {api.drafts && !t.resolved && <Suspense fallback={null}><DraftReply t={t} at={api.drafts} done={acts?.done ?? reload} /></Suspense>}
      {acts && t.id && api.threadReply && api.threadResolve && <ThreadActs id={t.id} resolved={t.resolved} head={acts.head} api={api} done={acts.done} />}
    </div>
  )
}

// a thread's Reply… (a box: Reply, Reply and resolve), Resolve, and Fixed in <head> (that reply and resolve in one
// click); a resolved one's Unresolve. Each posts as you on GitHub, then the threads load again
function ThreadActs({ id, resolved, head, api, done }: { id: string; resolved: boolean; head?: string; api: PanelApi; done: () => void }) {
  const [box, setBox] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const go = (f: () => Promise<unknown>) => {
    setBusy(true)
    setErr('')
    f().then(
      () => (setBox(false), setText(''), done()),
      (e: Error) => setErr(e.message),
    ).finally(() => setBusy(false))
  }
  const fixed = head ? `Fixed in ${head.slice(0, 7)}.` : ''
  if (resolved)
    return (
      <span className="row-buttons sp-thread-acts">
        <button type="button" className="ghost sm" disabled={busy} data-tip="Open it again on GitHub" onClick={() => go(() => api.threadResolve!(id, false))}>
          Unresolve
        </button>
        {err && <span className="warn small">{err}</span>}
      </span>
    )
  return (
    <div className="sp-thread-acts">
      {box ? (
        <>
          <textarea rows={2} value={text} autoFocus placeholder="Reply on GitHub, as you" aria-label="Reply" onChange={e => setText(e.target.value)} onKeyDown={e => (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && text.trim() && go(() => api.threadReply!(id, text)), e.key === 'Escape' && (e.preventDefault(), e.stopPropagation(), setBox(false)))} />
          <span className="row-buttons">
            <button type="button" className="sm" disabled={busy || !text.trim()} data-tip="⌘↩" onClick={() => go(() => api.threadReply!(id, text))}>
              Reply
            </button>
            <button type="button" className="ghost sm" disabled={busy || !text.trim()} onClick={() => go(() => api.threadResolve!(id, true, text))}>
              Reply and resolve
            </button>
            <button type="button" className="ghost sm" disabled={busy} onClick={() => setBox(false)}>
              Cancel
            </button>
          </span>
        </>
      ) : (
        <span className="row-buttons">
          <button type="button" className="ghost sm" disabled={busy} onClick={() => setBox(true)}>
            <Icon name="reply" /> Reply…
          </button>
          <span className="grow" />
          {fixed && (
            <button type="button" className="ghost sm" disabled={busy} data-tip={`Replies "${fixed}" and resolves it`} onClick={() => go(() => api.threadResolve!(id, true, fixed))}>
              {fixed.slice(0, -1)}
            </button>
          )}
          <button type="button" className="sm" disabled={busy} data-tip="Resolve it on GitHub" onClick={() => go(() => api.threadResolve!(id, true))}>
            <Icon name="check" /> Resolve
          </button>
        </span>
      )}
      {err && <span className="warn small">{err}</span>}
    </div>
  )
}

// a comment's suggestion: the file's lines now (else what the review saw) and the suggested ones; Apply while they're
// as the review saw them (an open thread, not outdated, on the new file's side), Apply all with the file's others
export function Suggested({ t, lines, text, pending = [], busy, onApply }: { t?: Thread /* none: a comment of yours, not posted (F265) */; lines: string[] } & ApplyProps) {
  const e = t && !t.outdated && onApply ? editOf(t, lines) : null
  const now = e && text !== undefined ? linesAt(text, e.start, e.end) : null
  const state = !e ? '' : !now || sameLines(now, e.seen) ? 'apply' : sameLines(now, lines) ? 'applied' : 'changed'
  const was = (state === 'changed' ? now : e?.seen) ?? []
  return (
    <div className="sp-sugg">
      <div className="sp-diff">
        {was.map((l, i) => (
          <div key={`-${i}`} className="dl dl-del">
            -{l}
          </div>
        ))}
        {lines.map((l, i) => (
          <div key={`+${i}`} className="dl dl-add">
            +{l}
          </div>
        ))}
        {!lines.length && <div className="dl muted">(the lines go)</div>}
      </div>
      {state === 'apply' && (
        <span className="row-buttons">
          <button type="button" disabled={busy} data-tip="Put it in the file: Undo is in the toast; nothing is committed" onClick={() => onApply!([e!])}>
            Apply
          </button>
          {pending.length > 1 && (
            <button type="button" className="link small" disabled={busy} onClick={() => onApply!(pending)}>
              Apply all {pending.length} in {t!.path.slice(t!.path.lastIndexOf('/') + 1)}
            </button>
          )}
        </span>
      )}
      {state === 'applied' && <span className="muted small">Applied: it goes in with your next commit</span>}
      {state === 'changed' && <span className="muted small">Changed since the review: these lines aren't what it saw</span>}
    </div>
  )
}

// ⌘F in a diff (Changes, the full review): App sends 'laki-find' to the [data-find] the pointer was in last (the full
// review's when it's shown). Its words found in the lines' text (not their numbers or buttons), marked with the CSS
// Custom Highlight API: nothing in the diff is redrawn. ⏎ next, ⇧⏎ previous, Esc closes; found again as files open and
// close. A folded file's lines aren't drawn: unfold opens the ones that match first. ponytail: a match within one line's text only
const FIND_MAX = 2000
let finding: object | null = null // the bar whose marks the highlights are: the last to search (Changes' and the review's share them)
// unfold: the folded files whose lines have the words opened, so they're drawn and found (two characters at least: one
// would open nearly every file)
// far (U309: a review draws only some of the files that match): a step out of a file, with the one its next match drawn is in: the
// file to draw and go to instead; its marks are waited for (FAR_MS), and one with none after all is passed over. note: after the count
const FAR_MS = 1500
const fileOfRange = (r: Range) => {
  for (let p = r.startContainer.parentElement; p; p = p.parentElement) {
    const h = p.querySelector<HTMLElement>(':scope > [data-file]')
    if (h) return h.dataset.file
  }
}
export function DiffFind({ at, within = at, unfold, onWord, what = 'the diff', far, note, older }: { older?: { says: string; run: () => void } /* U303: more above, not read yet */; far?: (from: string, to: string, dir: 1 | -1, has?: (file: string) => boolean /* a mark in it */) => string | undefined; note?: string; at: RefObject<HTMLElement | null>; within?: RefObject<HTMLElement | null>; unfold?: (word: string) => void; onWord?: (word: string) => void; what?: string /* the field's words: Find in … */ }) {
  const [seq, setSeq] = useState(0) // 0: closed; each ⌘F: focused again
  const [q, setQ] = useState('')
  const [hit, setHit] = useState({ i: 0, n: 0 })
  const inp = useRef<HTMLInputElement>(null)
  const back = useRef<Element | null>(null) // what had the focus before the bar: Esc gives it back
  const ranges = useRef<Range[]>([])
  const cur = useRef(0)
  const me = useRef({}).current
  const unmark = () => finding === me && (CSS.highlights?.delete('laki-find'), CSS.highlights?.delete('laki-find-on'), (finding = null))
  useEffect(() => {
    const el = at.current
    const f = () => {
      if (document.activeElement !== inp.current) back.current = document.activeElement
      setSeq(n => n + 1)
    }
    el?.addEventListener('laki-find', f)
    return () => el?.removeEventListener('laki-find', f)
  }, [])
  // each ⌘F: focused, with the page's selection in what it searches as the query (seedOf: one line, 1,000 characters)
  const seeded = useRef('') // the seed set, to select once it's the field's value
  useLayoutEffect(() => {
    if (!seq) return
    const sel = window.getSelection()
    const s = sel?.anchorNode && within.current?.contains(sel.anchorNode) ? seedOf(sel.toString()) : ''
    if (s && s !== q) (seeded.current = s), setQ(s)
    inp.current?.focus()
    inp.current?.select()
  }, [seq])
  useLayoutEffect(() => void (seeded.current && seeded.current === q && ((seeded.current = ''), inp.current?.select())), [q])
  const want = useRef<{ file: string; dir: 1 | -1; left: number; t: ReturnType<typeof setTimeout> } | null>(null)
  const drop = () => (clearTimeout(want.current?.t), (want.current = null))
  const wait = (file: string, dir: 1 | -1, left: number) => {
    drop()
    want.current = { file, dir, left, t: setTimeout(() => {
      search(false) // drawn with nothing changed on the page: no observer said so
      const next = want.current && left > 0 ? far?.(file, '', dir) : undefined
      if (want.current) next ? wait(next, dir, left - 1) : drop()
    }, FAR_MS) }
  }
  const step = (dir: 1 | -1) => {
    const all = ranges.current
    const [from, to] = [all[cur.current], all[stepTo(cur.current + dir, all.length)]].map(r => r && fileOfRange(r))
    const has = (file: string) => (s => !!s && all.some(r => s.contains(r.startContainer)))(within.current?.querySelector(`[data-file="${CSS.escape(file)}"]`)?.parentElement)
    const inside = from === to && cur.current + dir >= 0 && cur.current + dir < all.length
    const file = far && from && to && !inside && all.length < FIND_MAX /* cut off there: round what it has, as without far */ ? far(from, to, dir, has) : undefined
    file ? wait(file, dir, 20) : (drop(), show(cur.current + dir))
  }
  const show = (i: number, scroll = true) => {
    const all = ranges.current
    cur.current = stepTo(i, all.length)
    setHit({ i: cur.current, n: all.length })
    if (finding !== me) return
    CSS.highlights?.delete('laki-find-on')
    const r = all[cur.current]
    if (!r) return
    CSS.highlights?.set('laki-find-on', new Highlight(r))
    if (!scroll) return
    const el = r.startContainer.parentElement
    for (let d = el?.closest<HTMLDetailsElement>('details:not([open])'); d; d = d.parentElement?.closest<HTMLDetailsElement>('details:not([open])')) if (el!.closest('summary')?.parentElement !== d) d.open = true // folded there: opened
    el?.scrollIntoView({ block: 'center' })
  }
  const search = (scroll: boolean) => {
    const el = within.current
    const all: Range[] = []
    const word = q.toLowerCase()
    if (seq && word && el) {
      openRows(el, undefined, undefined, word) // a long file's rows not drawn yet: found as they come (the observer below)
      // what's drawn only (never a transcript's JSON): a line number, a button, a field or the bar itself left out
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: t => (t.parentElement?.closest('.dl-n, .diff-find, button, input, textarea, .dl-blame') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) })
      const nodes: Node[] = []
      for (let t = walk.nextNode(); t; t = walk.nextNode()) nodes.push(t)
      for (const [n, j] of matchesIn(nodes.map(t => t.textContent ?? ''), word, FIND_MAX)) {
        const r = new Range()
        r.setStart(nodes[n], j)
        r.setEnd(nodes[n], j + word.length)
        all.push(r)
      }
    }
    const was = ranges.current[cur.current]
    ranges.current = all
    // more files drawn, or fewer, before it: the same match stays the one in front
    const same = was ? all.findIndex(r => r.startContainer === was.startContainer && r.startOffset === was.startOffset) : -1
    if (same >= 0) cur.current = same
    if (seq && word) finding = me
    else unmark()
    if (finding === me) CSS.highlights?.delete('laki-find'), all.length && CSS.highlights?.set('laki-find', new Highlight(...all))
    if (want.current) {
      const w = want.current
      const there = (r: Range) => fileOfRange(r) === w.file
      const i = w.dir > 0 ? all.findIndex(there) : all.findLastIndex(there)
      if (i >= 0) return drop(), show(i)
      if (all.length >= FIND_MAX) return drop(), show(w.dir > 0 ? 0 : all.length - 1) // cut off before that file: waiting brings nothing
      scroll = false
    }
    show(Math.min(cur.current, Math.max(0, all.length - 1)), scroll)
    remeasure()
  }
  useEffect(() => {
    drop()
    cur.current = 0
    ranges.current = []
    search(true)
    if (seq && q.length > 1) unfold?.(q.toLowerCase())
    onWord?.(seq && q.length > 1 ? q.toLowerCase() : '') // '': the bar closed or the word gone (FullReview lets its files go)
  }, [q, seq > 0])
  // files opened, folded or read again: the same words found again, where it was
  useEffect(() => {
    const el = within.current
    if (!seq || !q || !el) return
    let t: ReturnType<typeof setTimeout>
    const mine = (n: Node) => !!(n.nodeType === Node.ELEMENT_NODE ? (n as Element) : n.parentElement)?.closest('.diff-find-at') // the bar's own count: not the diff
    const mo = new MutationObserver(m => m.some(x => !mine(x.target)) && (clearTimeout(t), (t = setTimeout(() => search(!ranges.current.length), 250)))) // none before (all folded): to the first
    mo.observe(el, { childList: true, subtree: true, characterData: true })
    return () => (mo.disconnect(), clearTimeout(t))
  }, [seq > 0, q])
  useEffect(() => () => (drop(), void unmark()), [])
  // U369: a tick for each hit beside the scrollbar, measured after a search or a resize, never on a scroll or a step
  // ponytail: what's drawn only, as the count: a hit in a file or a message not on the page yet has none till it is
  const [ticks, setTicks] = useState<ReturnType<typeof ticksOf>>([])
  const bar = useRef<HTMLDivElement>(null)
  const tick = useRef<ReturnType<typeof setTimeout>>(undefined)
  const measure = () => {
    let el = bar.current?.parentElement
    while (el && !/auto|scroll/.test(getComputedStyle(el).overflowY)) el = el.parentElement
    if (!el || !ranges.current.length) return setTicks(t => (t.length ? [] : t))
    const top = el.getBoundingClientRect().top - el.scrollTop
    setTicks(el.scrollHeight > el.clientHeight ? ticksOf(ranges.current.map(r => r.getBoundingClientRect().top - top), el.scrollHeight, el.clientHeight) : [])
  }
  const remeasure = () => (clearTimeout(tick.current), (tick.current = setTimeout(measure, 60))) // typing goes first
  useEffect(() => {
    if (!seq || !within.current) return
    const ro = new ResizeObserver(remeasure)
    ro.observe(within.current)
    return () => (ro.disconnect(), clearTimeout(tick.current))
  }, [seq > 0])
  if (!seq) return null
  const close = () => (setSeq(0), setQ(''), unmark(), back.current instanceof HTMLElement && back.current.isConnected && back.current.focus({ preventScroll: true }))
  return (
    <div className="diff-find-at" ref={bar}>
    {!!ticks.length && !!hit.n && (
      <div className="find-ticks" aria-hidden role="presentation" onMouseDown={e => e.preventDefault() /* the field keeps the focus: ⏎, Esc */} onClick={e => (i => i && (drop(), show(Number(i))))((e.target as HTMLElement).dataset.hit)}>
        {ticks.map(t => <i key={t.y} data-hit={t.hits[0]} className={t.hits.includes(hit.i) ? 'on' : undefined} style={{ top: t.y }} />)}
      </div>
    )}
    <div className="find diff-find">
      <input
        ref={inp}
        value={q}
        placeholder={`Find in ${what}`}
        spellCheck={false}
        aria-label={`Find in ${what}`}
        onChange={e => setQ(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter') e.preventDefault(), step(e.shiftKey ? -1 : 1)
          else if (e.key === 'Escape') e.preventDefault(), e.stopPropagation(), close()
        }}
      />
      <span className="find-count">{!q ? '' : hit.n ? `${hit.i + 1}/${hit.n}${hit.n >= FIND_MAX ? '+' : ''}` : 'no results'}</span>
      {!!note && !!hit.n && <span className="find-note muted small">{note}</span>}
      {older && !!q && <span className="find-note muted small">{older.says} · <button type="button" className="link" onClick={older.run}>Search earlier</button></span>}
      <button title="Previous (⇧⏎)" onClick={() => step(-1)}>↑</button>
      <button title="Next (⏎)" onClick={() => step(1)}>↓</button>
      <button title="Close (esc)" onClick={close}>×</button>
    </div>
    </div>
  )
}
