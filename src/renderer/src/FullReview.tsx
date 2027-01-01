// The full review (settings.fullReview, on unless false: Settings › Pull requests): the tab bar's Review tab, first (⌘1) while a git workspace has
// changes. Three columns, the edges between them dragged (kept on this Mac): the files (a filter, words or a glob like
// spec/**, whose matches one click marks viewed; each a Viewed box: the PR's on GitHub, else this Mac's by the file's
// diff, so a change unticks it), every file's diff (one column or two, all folded or unfolded at once, Revert as in
// Changes, blame: the base's commits for lines taken out, the branch's for the rest; the PR's open threads at their lines
// with Apply), and the comments, hidden to a strip at the right edge: yours, kept on this Mac by workspace until they're
// sent (to an agent of the workspace as one message, or on the PR as one review: prReview), and everyone's on GitHub
// (the threads, open and resolved, a click goes to the line; the conversation and the reviews' summaries). A click on a
// line comments on it, a drag over lines on the range; a comment whose line is no longer in the diff says outdated. A
// file's (or a line's) right click: blame, the file on the repo's site (the base's or the branch's), Mark viewed by
// folder, Open in, Revert, Pin. Pinned files (kept on this Mac by workspace) go first in both lists. A hunk's arrows show
// the unchanged lines above it, the file's end those below (GitHub's expand: the worktree's file, read on the first
// click); the PR's own description is the comments column's PR tab. Read again as the workspace's stat moves.
// Keys: j/k the next or last file, v Viewed, b blame, p pin, c a comment (the line under the mouse, else the file's
// first change), ⌘⏎ sends to the agent.
import { lockReadable } from '../../shared/overlap'
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type HTMLAttributes, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { still } from './motion'
import { haptic } from './haptic'
import type { AgentNote, Blame, PR, TabView } from '../../shared/types'
import { Glyph } from './Glyph'
import { agentNotesBy, forGitHub, type ReviewNote } from '../../shared/reviewNotes'
import { forAgent } from './suggest'
import { hunkKey, REST, risksOf, startOf, type Walk, walkDoc, walkSpoken } from '../../shared/walk'
import { hush, utter } from './say'
import { globTest } from '../../shared/widgetWords'
import { Suggested, useLineBox, GenTag, openRows, movedIn, ShowGenerated, useGenerated, HideSpace, SpaceOnly, spaceless, spaceOnly, useHideSpace, HideTests, OnlyTests, useHideTests, OutsideLine, useInPaths, SplitToggle, useSplit, type Annot, AnnotRows, annotClass, annotsOn, NO_ANNOTS, useAnnots, atHead, canPage, ChangeMap, changeLine, CommentBox, CopyComment, DiffFind, useExpand, diffByFile, type DiffLine, Fold, Near, type FileDiff, IMAGE, ImageDiff, lineClass, localStore, NO_DIFF, parentOf, RiskMark, sameLine, ScopeSeg, type Side, ThreadCard, threadKey, useGhViewed, useLoad, useRevert, useScope, useSuggestions, webItems, webSub } from './Diff'
import { ago, Avatar } from './Info'
import { DiffOrMd, RenderedToggle, useRendered } from './MdDiff'
import { Folded, Markdown } from './MarkdownView'
import { LockCard, type PanelApi, type TextFound, type Thread } from './SidePanel'
import { type SymbolAsk, SymbolPop, symbolUnder } from './SymbolPop'
import { Ghosts, Edge, Icon, IconButton, keep as store, load, type MenuItem, Num, useMenu, act, askText, ScrollEdge, Seg } from './ui'
import { draftKeep, draftOf, draftSend, sendingOf } from './paneDraft'
import { findFar, findWindow } from './findText'
import { fileTree, findHits, hunkNext, loadedNow, prName, prNo, reviewList, reviewMap, said as sayFail, suggestionOf } from './text'
import './review.css'
import { NARROW } from './AppParts'
import { holdAt, reviewAt, reviewPlaces } from './places'
import { reviewFile } from './reviewFile'
import { ReviewMap } from './ReviewMap'
import { CovTotal, useCoverage, useDiffCov } from './Covered'
import { type Finish, FinishReview } from './FinishReview'
import { OpinionButton } from './Opinion'
import type { OpinionKept, OpinionResult } from './Opinion'

const SendDrafts = lazy(() => import('./ThreadDrafts').then(m => ({ default: m.SendDrafts }))) // F102: seldom there

export type { ReviewNote } // sent ones carry when, to which tab, and what its turn did (shared/reviewNotes.ts)
// the PR's conversation, everyone's: a comment, or a review's summary (state: APPROVED, CHANGES_REQUESTED, COMMENTED)
export type Talk = { author: string; body: string; at: string; url?: string; state?: string }
export type ReviewApi = PanelApi & {
  send: (tab: string, text: string) => Promise<unknown>
  post: (comments: Omit<ReviewNote, 'id' | 'quote'>[]) => Promise<unknown> // prReview
  finish?: Pick<Finish, 'approve'> & { send: (o: Parameters<Finish['send']>[0], comments: Omit<ReviewNote, 'id' | 'quote'>[]) => ReturnType<Finish['send']> } // F264: with a verdict (none: an older daemon: Post on #n)
  threadsAll: () => Promise<Thread[]> // the PR's review threads with everyone's comments (prThreads all)
  talk: () => Promise<Talk[]> // prTalk
  say: (body: string) => Promise<unknown> // prSay: a comment on the conversation, as you
  find?: (name: string) => Promise<TextFound> // F27: a name in the workspace's files (fileSearch, whole word, its case)
  blame: (path: string, side: 'old' | 'new', uncommitted?: boolean) => Promise<Blame> // old: at the base, or HEAD (uncommitted)
  notesGet: () => Promise<{ notes: ReviewNote[]; at?: number }> // R10: the daemon's copy of the unsent comments (at: none, never set there)
  notesSet: (notes: ReviewNote[]) => Promise<unknown>
  mark: () => Promise<unknown> // R11: Since I reviewed starts here (reviewMark)
  walk?: (uncommitted: boolean, o?: { again?: boolean; kept?: boolean }) => Promise<Walk | null> // R13: reviewSteps (none: an older daemon)
  walkOff?: string // why Walk through can't ask (Laki AI is off)
  opinionAreas?: boolean /* U373: it takes areas */; opinion?: (uncommitted: boolean, rest?: boolean, areas?: string[]) => Promise<OpinionResult> // Second opinion (none: an older daemon)
  opinionLast?: (sent?: number[]) => Promise<OpinionKept | null> // its last one, kept (none: before API 280)
}

const NOTES = 'laki.reviewNotes' // each workspace's comments not sent yet: a cache of the daemon's (R10: reviewNotesGet), drawn at once
const VIEWED = 'laki.reviewed' // each workspace's files viewed here: path → its diff's hash
const FILES_W = 'laki.reviewFilesW' // the files' column's width
const NOTES_W = 'laki.reviewNotesW' // the comments' column's width
const FOLD_MS = 300 // U64: a viewed file's row folding out of Unviewed (review.css .fr-fold)
// U63: a line's comment box off the diff's flow, so its rows never move as you type: in the comments column level with its
// line (a portal; it follows the diff's scroll), or with the column folded a popover of the menus' glass under the line;
// a thin mark on the line (.fr-cmark, no height). The box itself is Diff.tsx' CommentBox: its c key, voice and keys as ever
function CommentPop({ notes, children }: { notes: HTMLElement | null; children: ReactNode }) {
  const mark = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<{ top: number; left?: number } | null>(null)
  useLayoutEffect(() => {
    const scroller = mark.current?.closest('.fr-diff')
    const place = () => {
      const r = mark.current?.getBoundingClientRect()
      if (!r) return
      if (notes) return setAt({ top: Math.max(0, r.top - notes.getBoundingClientRect().top + notes.scrollTop - 24) })
      setAt({ top: Math.max(8, Math.min(r.bottom + 4, innerHeight - 240)), left: Math.max(8, Math.min(r.left + 56, innerWidth - 420)) })
    }
    place()
    scroller?.addEventListener('scroll', place, { passive: true })
    addEventListener('resize', place)
    return () => (scroller?.removeEventListener('scroll', place), removeEventListener('resize', place))
  }, [notes])
  return (
    <>
      <div ref={mark} className="fr-cmark" aria-hidden />
      {at && createPortal(<div className={`fr-cpop${notes ? ' in' : ''}`} style={at}>{children}</div>, notes ?? document.body)}
    </>
  )
}
const DIFF_MIN = 480 // U6: the diff's least width
const HEAD_MIN = 720 // under it the head's count is +a −d alone
const NOTES_OFF = 'laki.reviewNotesOff' // true: the comments hidden to a strip
const UNVIEWED = 'laki.reviewUnviewed' // true: only the files not viewed yet
const FILES_OFF = 'laki.reviewFilesOff' // true: the files hidden to a strip, likewise
const SIDE = 'laki.reviewSide' // the comments' column: yours (mine), the PR's description (pr), GitHub's (gh) or the agent's (agent)
const PINS = 'laki.reviewPins' // each workspace's pinned files, in the order pinned
const WALK_SEEN = 'laki.reviewWalkSeen' // each workspace's Walk through: its hash and the steps viewed
const FILES_INIT = 220
const NOTES_INIT = 300
const STRIP = 28 // a hidden column's strip: the files', the comments'
const readAll = <T,>(k: string) => load<Record<string, T>>(k, {})
const keepFor = <T,>(k: string, ws: string, v: T | undefined) => store(k, { ...readAll<T>(k), [ws]: v }) // undefined: dropped by JSON
const hash = (s: string) => {
  let h = 5381
  for (let i = 0; i < s.length; i++) h = (h * 33) ^ s.charCodeAt(i)
  return (h >>> 0).toString(36)
}
const numOf = (l: DiffLine, side: 'LEFT' | 'RIGHT') => (side === 'LEFT' ? l.old : l.new)
// a sent comment's chip: what its turn did
const NOTE_SAID = { sent: 'sent', changed: 'changed here', unchanged: 'not changed' } as const
const NOTE_TIP = { sent: 'Sent to the agent: its turn hasn\'t ended yet', changed: 'Its turn changed these lines', unchanged: 'Its turn left these lines as they were' } as const
const where = (n: Pick<ReviewNote, 'path' | 'line' | 'startLine' | 'side'>) => `${n.path}:${n.startLine ? `${n.startLine}-` : ''}${n.line}${n.side === 'LEFT' ? ' (taken out)' : ''}`
// the comments as one message to an agent
export const reviewText = (notes: ReviewNote[]) =>
  [`A review of your changes: ${notes.length} comment${notes.length === 1 ? '' : 's'}. Address each, then say what you changed.`, ...notes.map(n => `${where(n)} \`${n.quote.slice(1).trim()}\`\n${forAgent(n)}`)].join('\n\n')
// a folder's files and its folders, the deepest first
const foldersOf = (p: string) => {
  const out: string[] = []
  for (let x = parentOf(p); x; x = parentOf(x)) out.push(x)
  return out
}
// a commit's time in the blame: how long ago within a month, else its month
const when = (s: number) => (Date.now() / 1000 - s < 30 * 86400 ? ago(s * 1000) : new Date(s * 1000).toLocaleDateString(undefined, { month: 'short', year: '2-digit' }))
const STATES: Record<string, [string, string]> = { APPROVED: ['approved', 'good'], CHANGES_REQUESTED: ['changes requested', 'bad'], COMMENTED: ['reviewed', ''], DISMISSED: ['dismissed', ''] }

type Blamed = { key: string; old?: Blame | string; new?: Blame | string } // key: the diff it was read for; a string: why there's none

// U2: the review's keys, as its Keys popover lists them (the handler: onKey)
const REVIEW_KEYS: [string, string][] = [['j', 'Next file'], ['k', 'Previous file'], [']', 'Next change'], ['[', 'Previous change'], ['v', 'Mark the file viewed'], ['b', 'Blame'], ['p', 'Pin the file to the top'], ['c', 'Comment on the line under the mouse'], ['u', 'Next added lines no test ran'], ['⇧U', 'Previous added lines no test ran'], ['Space', "Quick Look the file (on its row too)"], ['⌘⏎', 'Send the comments to the agent; none, every file viewed: review the next workspace'], ['⇧⏎', "This workspace's next step (Open PR, Push, Merge…): its Ship sheet, to look before it goes"]]
// next: the workspace to review after this one (shared/nextStep.ts reviewQueue: App's), its bar once every file is viewed
// (asked only then: the queue walks every workspace)
type Next = { name: string; files?: number; pr: string; more: number; key?: string; go: () => void } // files: its diff's, once scanned
type Unpushed = { commits: number; dirty: number } // U2: what Ship would push that the PR hasn't
export function FullReview({ ws, unpushed, project, base, branch, pr, linked, empty, worktree, api: wsApi, stat, notesAt, caps, onOpen, onTight, next, primary, phone, conflicts, agents = [], onAnswer }: { phone?: () => void /* Continue on phone */;
  conflicts?: number /* files merging the base in conflicts in (Stat's) */; ws: string; unpushed?: Unpushed; project?: string; notesAt?: number; caps?: boolean; base: string; branch?: string; pr?: Pick<PR, 'number' | 'url' | 'title' | 'body' | 'author' | 'base' | 'head' | 'forge' | 'conflict' | 'mine'>; linked?: boolean; empty?: boolean; worktree: boolean; api: ReviewApi; stat: string; onOpen: (url: string) => void; onTight?: () => void; next?: () => Next | undefined; primary?: () => { label: string; run: () => void } | undefined; agents?: TabView[] /* the workspace's agent tabs: the Agent tab */; onAnswer?: (tab: string, n: number) => Promise<unknown> }) { // primary: the workspace's Ship sheet primary (Body: shipPrimary), in the head always, the bar too once all are viewed
  const [scope, setScope] = useScope('laki.reviewScope', !!pr && pr.forge !== 'gitlab', !!linked, worktree, false, empty, !!(unpushed?.commits || unpushed?.dirty)) // Diff.tsx: Branch, Uncommitted, PR #n (U2: Branch while it has work the PR hasn't)
  const all = scope === 'pr'
  const unc = scope === 'uncommitted'
  const hs = useHideSpace(project) // Hide whitespace: kept for the project, Changes' too; not the PR's (gh's diff)
  const noSpace = hs.on && !all && !!wsApi.noSpaceOk
  const api = atHead(spaceless(wsApi, noSpace), unc) // its reads and reverts against HEAD
  const [d, err, reload] = useLoad(all ? api.prChanges : was => api.changes(undefined, undefined, undefined, was?.sig ?? ''), `${ws}#${scope}#${noSpace ? 'w' : ''}`, all ? 60000 : 15000)
  const first = useRef(true)
  useEffect(() => (first.current ? void (first.current = false) : reload()), [stat]) // its files moved: read again, the scroll and comments kept
  // U1: a file whose diff the load left out (past 100 new files, cut by the size cap): never viewed till Load diff reads
  // it alone (loaded). R153: kept as the changes move, and read again then (text.ts loadedNow)
  const [loaded, setLoaded] = useState<Map<string, FileDiff>>(new Map())
  const omitted = useMemo(() => new Set(all ? [] : [...(d?.omitted?.untracked ?? []), ...(d?.omitted?.truncated ?? [])]), [d, all])
  const unloaded = (p: string) => omitted.has(p) && !loaded.has(p)
  const loadDiff = (p: string) => void api.changes(undefined, undefined, p).then(r => setLoaded(m => (fd => (m.get(p)?.hunks.join('\n') === fd.hunks.join('\n') ? m : new Map(m).set(p, fd)))(diffByFile(r.diff).get(p) ?? NO_DIFF)), (e: Error) => setLoadErr(`${p}: ${e.message}`))
  const [loadErr, setLoadErr] = useState('')
  useEffect(() => {
    const here = loadedNow([...loaded.keys()], d?.files ?? [], omitted)
    if (here.length < loaded.size) setLoaded(m => new Map([...m].filter(([p]) => here.includes(p))))
    here.forEach(loadDiff)
  }, [d])
  const byFile = useMemo(() => (m => (loaded.forEach((fd, p) => m.set(p, fd)), m))(diffByFile(d?.diff ?? '')), [d, loaded])
  const moved = useMemo(() => movedIn(byFile, d?.files), [byFile])
  const files = d?.files ?? []
  const rv = useRevert(api, byFile, all, reload, `${ws}#${scope}`, noSpace)
  const sp = useSplit() // T18: one column under 900px
  const split = sp.split
  const baseName = d?.base ?? base

  // the filter: words, or a glob (* or ?) as an extension's match takes it (a pattern without / is the file's name)
  const [q, setQ] = useState('')
  const filterBox = useRef<HTMLInputElement>(null)
  const query = q.trim()
  const matches = useMemo(() => (/[*?]/.test(query) ? globTest(query) : (p: string) => p.toLowerCase().includes(query.toLowerCase())), [query])
  // pinned files first, in the order pinned; one no longer in the diff stays pinned for when it's back
  const [pins, setPinsNow] = useState<string[]>(() => readAll<string[]>(PINS)[ws] ?? [])
  const pin = (p: string, on?: boolean) =>
    setPinsNow(ps => {
      const next = (on ?? !ps.includes(p)) ? [...ps.filter(x => x !== p), p] : ps.filter(x => x !== p) // ps: a second p before the render toggles back
      keepFor(PINS, ws, next.length ? next : undefined)
      return next
    })
  // the files column by folder (text.ts fileTree; the pinned ones first, as they are), the last one picked (laki.diffTree,
  // Changes' too; unset: a tree here). In a tree the diffs and j/k go in its order, folders' files together
  const [tree, setTree] = useState(() => localStore('laki.diffTree') !== 'list')
  const pickTree = (on: boolean) => (setTree(on), localStore('laki.diffTree', on ? 'tree' : 'list'))
  // Read with care: riskOf's words per file from the diff itself (no model, no call), a mark after its name; the chip
  // narrows the list to them as the filter does (per window, not kept)
  const risks = useMemo(() => risksOf(d?.diff ?? ''), [d?.diff])
  const nCare = files.filter(f => risks.has(f.path)).length
  const [care, setCare] = useState(false)
  const careOn = care && nCare > 0
  const ip = useInPaths(project, wsApi.paths, files) // F6: the project's own folders first, Changes' too
  const ht = useHideTests(project, files.filter(ip.keep)) // Hide tests: kept for the project, Changes' too
  // find's word (DiffFind's onWord; '': the bar closed): each file's count of it, a number on its row; Matching files
  // only narrows the list to those, as the filter does (per window, not kept; the bar closed: every file again)
  const [findWord, setFindWord] = useState('')
  const hits = useMemo(() => findHits(files.map(f => ({ path: f.path, hunks: byFile.get(f.path)?.hunks })), findWord), [findWord, files, byFile])
  const [findOnly, setFindOnly] = useState(false)
  const findOn = findOnly && !!findWord
  const narrowed = !!query || careOn || ip.hides || ht.hides || findOn
  const matched = useMemo(() => {
    const ls = files.filter(f => matches(f.path) && (!careOn || risks.has(f.path)) && (!findOn || hits.has(f.path)) && ip.keep(f) && ht.keep(f))
    const at = (p: string) => pins.indexOf(p)
    const rest = ls.filter(f => at(f.path) < 0)
    return [...ls.filter(f => at(f.path) >= 0).sort((a, b) => at(a.path) - at(b.path)), ...(tree ? fileTree(rest).flatMap(r => ('file' in r ? [r.file] : [])) : rest)]
  }, [files, matches, pins, tree, careOn, risks, ip.hides, ip.where, ht.hides, findOn, hits])
  const [dirsShut, setDirsShut] = useState<Set<string>>(new Set())
  const shutDir = (d: string) => setDirsShut(o => (o.has(d) ? (o.delete(d), new Set(o)) : new Set(o.add(d))))

  // Viewed: GitHub's for a file of the PR, else this Mac's while its diff is the one ticked
  const gh = useGhViewed(api, ws, pr?.number)
  const [local, setLocal] = useState<Record<string, string>>(() => readAll<Record<string, string>>(VIEWED)[ws] ?? {})
  const hashes = useMemo(() => new Map(files.map(f => [f.path, hash(byFile.get(f.path)?.hunks.join('\n') ?? f.status)])), [byFile, files])
  const hashOf = (p: string) => hashes.get(p) ?? ''
  const viewed = (p: string) => (gh.viewedOf(p) !== undefined ? gh.viewedOf(p) === 'VIEWED' : !unloaded(p) && local[p] === hashOf(p))
  const [flip, setFlip] = useState<Set<string>>(new Set()) // folded or not, against what Viewed (or generated) says
  const gn = useGenerated(files) // a generated file folds to its row with Show; Show generated opens them all
  const folded = (p: string) => viewed(p) || gn.folds(p)
  useEffect(() => setFlip(s => new Set([...s].filter(p => !gn.gens.has(p)))), [gn.all])
  const shown = (p: string) => folded(p) === flip.has(p)
  // Unviewed: only the files not viewed yet (the filter's among them); one just marked stays a frame, then the next
  // takes its place
  const [only, setOnly] = useState(() => load(UNVIEWED, false))
  const pickOnly = (on: boolean) => (setOnly(on), store(UNVIEWED, on))
  const [leaving, setLeaving] = useState<ReadonlySet<string>>(new Set())
  const listed = reviewList(matched, viewed, only, leaving)
  const lastPin = listed.filter(f => pins.includes(f.path)).at(-1)?.path
  const setShown = (ps: string[], open: boolean) =>
    setFlip(s => {
      const n = new Set(s)
      for (const p of ps) folded(p) === open ? n.add(p) : n.delete(p)
      return n
    })
  // U64: one marked viewed on a wide window goes on to the next not viewed (a phone's thumb bar does it there); with
  // Unviewed on its row folds out of the list (.fr-fold, FOLD_MS), else it keeps a moment's tint (fr-just); Motion: None
  // or Reduce motion, at once
  const [just, setJust] = useState('')
  const mark = (ps: string[], on: boolean, at = here) => {
    const i = listed.findIndex(f => f.path === at)
    const to = on && ps.includes(at ?? '') && (only || (!narrow && ps.length === 1)) ? (listed.slice(i + 1).find(f => !ps.includes(f.path) && !viewed(f.path)) ?? listed.slice(0, i).findLast(f => !ps.includes(f.path) && !viewed(f.path))) : undefined
    if (only && on) {
      setLeaving(new Set(ps))
      setTimeout(() => setLeaving(new Set()), still() ? 0 : FOLD_MS)
    } else if (to) setJust(ps[0]), setTimeout(() => setJust(j => (j === ps[0] ? '' : j)), 400)
    if (to) requestAnimationFrame(() => go(to.path))
    if (on && files.length && files.every(f => ps.includes(f.path) || viewed(f.path))) void wsApi.mark().catch(() => {}) // R11: the last one viewed: a review done
    setFlip(s => new Set([...s].filter(p => !ps.includes(p))))
    gh.mark(ps.filter(p => gh.viewedOf(p) !== undefined && viewed(p) !== on), on)
    const mine = ps.filter(p => gh.viewedOf(p) === undefined && !(on && unloaded(p))) // U1: never one unread
    if (mine.length)
      setLocal(l => {
        const next = { ...l }
        for (const p of mine) {
          if (on) next[p] = hashOf(p)
          else delete next[p]
        }
        keepFor(VIEWED, ws, Object.keys(next).length ? next : undefined)
        return next
      })
  }
  const nViewed = files.filter(f => viewed(f.path)).length
  const listedViewed = listed.length > 0 && listed.every(f => viewed(f.path))
  const inFolder = (dir: string) => files.filter(f => f.path.startsWith(`${dir}/`)).map(f => f.path)

  // R13: Walk through: the diff in steps by Laki AI (the daemon's reviewSteps, kept by the diff's hash: read back as the
  // tab opens or the diff changes, with no call). The files column shows the steps (Files | Steps goes back); a picked
  // step shows only its changes; a step viewed marks its files viewed once every step with a change of theirs is
  const [walk, setWalk] = useState<Walk | null>(null)
  const [walking, setWalking] = useState(false)
  const [walkErr, setWalkErr] = useState('')
  const [stepsOn, setStepsOn] = useState(true)
  const [step, setStep] = useState<number | null>(null)
  const [seenSteps, setSeenSteps] = useState<number[]>([])
  const walkOk = !!wsApi.walk && !all
  const walkWhy = all ? "Walk through reads the branch's changes: pick Branch" : wsApi.walkOff
  const walkScope = useRef(scope) // an answer for a scope left meanwhile is dropped
  walkScope.current = scope
  const walkSet = (w: Walk, open = false) => {
    setWalk(w)
    setStep(null)
    if (open) setStepsOn(true) // asked: the steps; a kept one read again keeps Files | Steps as it was
    setSeenSteps((x => (x?.hash === w.hash && x.at === w.at ? x.seen : []))(readAll<{ hash: string; at: number; seen: number[] }>(WALK_SEEN)[ws])) // Again: the same diff, other steps
  }
  const walkAsk = (again = false) => {
    const at = scope
    setWalking(true)
    setWalkErr('')
    wsApi.walk!(unc, { again }).then(
      w => (setWalking(false), walkScope.current === at && w && (walkSet(w, true), hideFiles(false))), // the steps are in the files column: unfolded
      e => (setWalking(false), walkScope.current === at && setWalkErr((e as Error).message)),
    )
  }
  // the diff's changes as the walk names them (a file with none: start 0); one not in the walk, or gone: it's stale
  const nowKeys = useMemo(() => new Set([...byFile].flatMap(([p, fd]) => (fd.hunks.length ? fd.hunks.map(h => hunkKey({ file: p, start: startOf(h) })) : [hunkKey({ file: p, start: 0 })]))), [byFile])
  const walkKeys = walk?.steps.flatMap(x => x.hunks.map(hunkKey)) ?? []
  const stale = !!walk && !!d && (walkKeys.length !== nowKeys.size || walkKeys.some(k => !nowKeys.has(k)))
  useEffect(() => (setWalk(null), setWalkErr('')), [scope]) // another scope's changes: none until its kept one is read
  useEffect(() => {
    if (!walkOk) return void setWalk(null)
    let on = true
    wsApi.walk!(unc, { kept: true }).then(w => on && w && walkSet(w), () => {})
    return () => void (on = false)
  }, [scope, walkOk, stale ? hash(d?.diff ?? '') : ''])
  const picked = walk && step !== null ? walk.steps[step] : undefined
  const stepFiles = picked ? [...new Set(picked.hunks.map(h => h.file))].flatMap(p => files.filter(f => f.path === p)) : []
  // a file's lines in the picked step: only its changes there (the hunks' indices kept: Revert's and the expander's)
  const inStep = (path: string, fd: FileDiff): FileDiff => {
    if (!picked) return fd
    const want = new Set(picked.hunks.filter(h => h.file === path).map(h => h.start))
    const keep = new Set(fd.hunks.flatMap((h, i) => (want.has(startOf(h)) ? [i] : [])))
    return keep.size ? { ...fd, lines: fd.lines.filter(l => l.hunk === undefined || keep.has(l.hunk)) } : fd
  }
  const pickStep = (i: number | null) => {
    setStep(i)
    if (i === null || !walk) return
    setShown([...new Set(walk.steps[i].hunks.map(h => h.file))], true)
    requestAnimationFrame(() => body.current?.scrollTo({ top: 0 }))
  }
  // ▶ Play: the steps read aloud (walk.ts walkSpoken: written for listening; say.ts utter: a voice of their language),
  // each picked as it's read, the next as one ends; Pause holds the voice, ⏮ ⏭ go a step, a click on a step reads that
  // one; the steps asked again, the tab closed or the last read: it stops. Whatever else Laki was saying stops first
  const [reading, setReading] = useState<{ i: number; paused: boolean } | null>(null)
  const voice = useRef<SpeechSynthesisUtterance>(undefined)
  const readStop = () => ((voice.current = undefined), speechSynthesis.cancel(), setReading(null))
  const readStep = (i: number) => {
    if (!walk || i < 0 || i >= walk.steps.length) return readStop()
    hush()
    pickStep(i)
    const u = (voice.current = utter(walkSpoken(walk.steps[i], i, walk.steps.filter(x => !x.rest).length)))
    u.onend = () => voice.current === u && readStep(i + 1)
    u.onerror = () => void (voice.current === u && ((voice.current = undefined), setReading(null))) // its error, or another voice cut it off (ours never: voice.current moved first): stopped, theirs goes on
    setReading({ i, paused: false })
    speechSynthesis.speak(u)
  }
  const readPause = () => reading && (reading.paused ? speechSynthesis.resume() : speechSynthesis.pause(), setReading({ ...reading, paused: !reading.paused }))
  useEffect(() => {
    setReading(null)
    return () => void (voice.current && ((voice.current = undefined), speechSynthesis.cancel()))
  }, [walk])
  const seeStep = (i: number, on: boolean) => {
    if (!walk) return
    const next = on ? [...new Set([...seenSteps, i])] : seenSteps.filter(x => x !== i)
    setSeenSteps(next)
    keepFor(WALK_SEEN, ws, { hash: walk.hash, at: walk.at, seen: next })
    const mine = [...new Set(walk.steps[i].hunks.map(h => h.file))].filter(p => files.some(f => f.path === p))
    const ps = on ? mine.filter(p => !viewed(p) && walk.steps.every((x, j) => next.includes(j) || !x.hunks.some(h => h.file === p))) : [] // unticked: the step alone (a file viewed stays: yours, GitHub's)
    if (ps.length) mark(ps, true)
  }

  // the PR's review threads, everyone's: the open ones at their lines (the PR's side as the diff has it), all of them in
  // the comments' GitHub list; and its conversation
  const [threads, thErr, thReload] = useLoad<Thread[] | null>(pr ? api.threadsAll : () => Promise.resolve(null), `${ws}#${pr?.number ?? ''}`, 60000)
  const said = (threads ?? []).filter(t => t.comments.length)
  const live = said.filter(t => !t.resolved)
  const open = live.filter(t => !t.outdated)
  const resolved = said.filter(t => t.resolved)
  const props = useSuggestions(api, open, ws, threads)
  const threadsAt = (path: string, l: DiffLine) => open.filter(t => t.path === path && t.line !== undefined && numOf(l, t.side ?? 'RIGHT') === t.line && (t.side === 'LEFT' ? l.new === undefined : l.new !== undefined))
  const [talk, talkErr, talkAgain] = useLoad<Talk[] | null>(pr ? api.talk : () => Promise.resolve(null), `${ws}#${pr?.number ?? ''}`, 60000)
  const [reply, setReply] = useState(() => localStore(`laki.reviewReply.${ws}`) ?? '') // the conversation's box: kept as it's typed, until it's sent
  const [replying, setReplying] = useState(false)
  const keepReply = (t: string) => (setReply(t), localStore(`laki.reviewReply.${ws}`, t))
  const sayIt = () => {
    if (!reply.trim() || replying) return
    setReplying(true)
    const sent = reply
    api.say(sent).then(() => (setReply(r => (r === sent ? (localStore(`laki.reviewReply.${ws}`, ''), '') : r)), talkAgain()), () => {}).finally(() => setReplying(false)) // what's typed meanwhile stays
  }
  const ghN = live.length + (talk?.length ?? 0)

  // blame, a file at a time: the base's for its old lines, the worktree's for its new ones
  // ponytail: not in the PR's diff (this worktree needn't be the PR's head); blame at the PR's head commit when asked
  const [blamed, setBlamed] = useState<Set<string>>(new Set())
  const [blames, setBlames] = useState<Record<string, Blamed>>({})
  // a commit moves stat, not the diff: its lines aren't 'not committed' any more; its old side is the base's or HEAD's
  const blameKey = (p: string) => `${hashOf(p)}#${stat}#${unc}`
  const readBlame = (p: string) => {
    const st = files.find(f => f.path === p)?.status[0]
    const key = blameKey(p)
    const get = (side: 'old' | 'new') => api.blame(p, side, unc).then(b => b, (e: Error) => String(e?.message ?? e))
    void Promise.all([st === 'A' || st === '?' ? undefined : get('old'), st === 'D' ? undefined : get('new')]).then(([o, n]) => setBlames(b => ({ ...b, [p]: { key, old: o, new: n } })))
  }
  const blame = (p: string, on = !blamed.has(p)) => {
    if (all || IMAGE.test(p)) return
    setBlamed(s => new Set(on ? [...s, p] : [...s].filter(x => x !== p)))
    if (!on) return
    setShown([p], true)
    if (blames[p]?.key !== blameKey(p)) readBlame(p)
  }
  useEffect(() => {
    for (const p of blamed) if (blames[p] && blames[p].key !== blameKey(p)) readBlame(p) // its diff or its commits moved (a stat change reads the diff again: then)
  }, [byFile])
  const blameWhy = (p: string) => {
    const b = blames[p]
    if (!b) return 'blame…'
    const why = [b.old, b.new].filter(x => typeof x === 'string')
    return why.length ? `blame: ${[...new Set(why)].join(', ')}` : ''
  }
  // a line's commit at the start of each run of lines from the same one; on the side the column shows (one column: the
  // branch's, the base's for a line taken out)
  const gutterOf = (p: string, fd: FileDiff) => {
    const b = blames[p]
    if (all || !blamed.has(p)) return undefined
    const at = (l: DiffLine, side: Side) => {
      const s = side === 'both' ? (l.new !== undefined ? 'new' : 'old') : side
      const n = s === 'new' ? l.new : l.old
      const bl = b?.[s]
      return n !== undefined && typeof bl === 'object' ? bl.commits[bl.lines[n - 1]] : undefined
    }
    // the rows that start a run, in each column as it's drawn (one column: every line; two: the old side's, the new
    // side's), a hunk starting over
    const starts = { both: new Set<DiffLine>(), old: new Set<DiffLine>(), new: new Set<DiffLine>() }
    for (const side of ['both', 'old', 'new'] as const) {
      let prev: unknown = null
      for (const l of fd.lines) {
        if (l.text.startsWith('@@')) prev = null
        else if (side === 'both' || (side === 'old' ? l.old : l.new) !== undefined) {
          const c = at(l, side)?.sha
          if (c !== prev) starts[side].add(l)
          prev = c
        }
      }
    }
    return (l: DiffLine, side: Side) => {
      const c = at(l, side)
      if (!c) return <span className="dl-blame" />
      const zero = /^0+$/.test(c.sha)
      const again = !starts[side].has(l)
      return (
        <span
          className={`dl-blame ${zero ? 'mine' : ''}`}
          data-tip={zero ? 'Not committed yet' : `${c.sha.slice(0, 8)} · ${c.author} · ${new Date(c.at * 1000).toLocaleString()} · ${c.summary} · click: copy its id`}
          onMouseDown={e => e.stopPropagation()}
          {...act(e => (e.stopPropagation(), zero || void sayFail(navigator.clipboard.writeText(c.sha), 'Not copied')))}
        >
          {again ? '' : zero ? 'not committed' : `${c.author.split(/\s+/)[0]} · ${when(c.at)}`}
        </span>
      )
    }
  }

  // expand arrows: the unchanged lines around the hunks, from the worktree's file (what the diff's new side is), or for
  // the PR's diff the PR head's (prFile: this worktree needn't be at it); not an image or a file added or taken out
  const readOf = (p: string) => (all ? api.prFile(p, d?.head) : api.read(p)) // the diff's new side: the worktree's file, or the PR head's (U2: the one this diff is of)
  const rendered = useRendered() // #3: a Markdown file as it reads (MdDiff.tsx)
  const xp = useExpand(readOf, p => !IMAGE.test(p) && !/^[AD?]/.test(files.find(f => f.path === p)?.status ?? 'A'), p => `${all}#${hashOf(p)}`)

  // the comments, kept until sent
  // R10: the daemon keeps them (another window, the phone, a cleared cache see the same); this window's copy draws them at
  // once, moves in once (a daemon that never had them), and each change goes there 400 ms after the last (and as it closes)
  const [notes, setNotesNow] = useState<ReviewNote[]>(() => readAll<ReviewNote[]>(NOTES)[ws] ?? [])
  const notesOut = useRef<{ t?: ReturnType<typeof setTimeout>; next?: ReviewNote[]; touched?: boolean }>({})
  const notesFlush = () => {
    const o = notesOut.current
    clearTimeout(o.t)
    if (o.next) void wsApi.notesSet(o.next).catch(() => {}) // an older daemon: the cache still has them
    o.next = undefined
  }
  useEffect(() => {
    let on = true
    wsApi.notesGet().then(
      r => {
        if (!on || notesOut.current.touched) return // changed meanwhile: that goes there instead
        if (r.at !== undefined) return void (setNotesNow(r.notes), keepFor(NOTES, ws, r.notes.length ? r.notes : undefined))
        const mine = readAll<ReviewNote[]>(NOTES)[ws] ?? []
        if (mine.length) void wsApi.notesSet(mine).catch(() => {})
      },
      () => {},
    )
    return () => ((on = false), notesFlush())
  }, [ws])
  // a comment added from the Files preview (Body's laki-note): into this window's copy, which the next save writes whole
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ ws: string; note: ReviewNote }>).detail
      if (d?.ws === ws) setNotes(ns => (ns.some(n => n.id === d.note.id) ? ns : [...ns, d.note]))
    }
    addEventListener('laki-note', on)
    return () => removeEventListener('laki-note', on)
  }, [ws])
  // a sent comment's turn ended (the daemon's reviewNotesTurn): what it found, onto this window's copy
  useEffect(() => {
    if (!notesAt) return
    let on = true
    wsApi.notesGet().then(r => {
      if (!on) return
      const by = new Map(r.notes.map(n => [n.id, n]))
      setNotesNow(ns => (next => (keepFor(NOTES, ws, next.length ? next : undefined), next))(ns.map(n => (d => (d && d.sentAt === n.sentAt && d.state !== n.state ? { ...n, state: d.state, turn: d.turn, hunk: d.hunk } : n))(by.get(n.id)))))
    }, () => {})
    return () => void (on = false)
  }, [notesAt])
  const setNotes = (f: (n: ReviewNote[]) => ReviewNote[]) =>
    setNotesNow(n => {
      const next = f(n)
      keepFor(NOTES, ws, next.length ? next : undefined)
      const o = notesOut.current
      clearTimeout(o.t)
      Object.assign(o, { next, touched: true, t: setTimeout(notesFlush, 400) })
      return next
    })
  const outdated = (n: ReviewNote) => !!d && !(byFile.get(n.path)?.lines ?? []).some(l => numOf(l, n.side) === n.line && l.text === n.quote)
  const lb = useLineBox(wsApi)
  const at = lb.at
  const [editing, setEditing] = useState<string | null>(null)
  // U5: a line of the worktree's file edited in place (a line's right click: Edit this line), yours only: saved by
  // PanelApi's apply (fileRead, the line must still be as shown, fileWrite with was), Undo in its toast; then the diff
  const [lineEdit, setLineEdit] = useState<{ path: string; line: number; text: string } | null>(null)
  const lineSave = (value: string) => {
    const e = lineEdit
    setLineEdit(null)
    if (e && value !== e.text) void api.apply(e.path, [{ start: e.line, end: e.line, seen: [e.text], lines: [value] }], reload, `Edited line ${e.line} of ${e.path.split('/').pop()}`)
  }
  const add = () => {
    if (!at?.text.trim()) return
    const side = at.line.new === undefined ? 'LEFT' : 'RIGHT'
    setNotes(n => [...n, { id: Math.random().toString(36).slice(2), path: at.path, line: numOf(at.line, side)!, startLine: at.from, side, body: at.text.trim(), quote: at.line.text }])
    lb.box!.onDone()
    setSide('mine') // shown, not saved as the choice
  }
  // P6: extensions' notes on lines, each added as a comment of yours (its words, its fix) to send with the rest
  const annotsAll = useAnnots(wsApi)
  const agentNotes = useAgentNotes(wsApi, all) // F47
  const noted = useMemo(() => agentNotesBy(agentNotes), [agentNotes]) // U81: by line for the rows, by file for the list
  const cov = useCoverage(wsApi, d?.files, !all)
  const annots = all ? NO_ANNOTS : annotsAll // the worktree's lines: not a PR's diff
  const noteOf = (path: string, a: Annot, l: DiffLine): ReviewNote => ({ id: Math.random().toString(36).slice(2), path, line: a.line, side: 'RIGHT', body: `${a.name}: ${a.text}${a.fix ? `\nFix: ${a.fix}` : ''}`, quote: l.text })
  const addAnnot = (path: string, a: Annot, l: DiffLine) => (setNotes(n => [...n, noteOf(path, a, l)]), setSide('mine'), hideNotes(false))
  // on a line of the diff; kept while the notes and the diff stay (not each keystroke in a box)
  const shownAnnots = useMemo(() => [...annots].flatMap(([path, by]) => (fd => (fd ? [...by].flatMap(([n, as]) => (l => (l ? as.map(a => noteOf(path, a, l)) : []))(fd.lines.find(l => l.new === n && !l.text.startsWith('@@')))) : []))(byFile.get(path))), [annots, byFile])
  const addAll = () => (setNotes(n => [...n, ...shownAnnots.filter(x => !n.some(y => y.path === x.path && y.line === x.line && y.body === x.body))]), setSide('mine'))
  const boxFor = (path: string) => (at?.path === path ? (byFile.get(path)?.lines.find(l => sameLine(l, at.line)) ?? byFile.get(path)?.lines.at(-1)) : undefined)
  // a click on a line: its box; a drag from one line to another of the file: the range, on the side of the last
  const down = useRef<{ path: string; l: DiffLine } | null>(null)
  const hover = useRef<{ path: string; l: DiffLine } | null>(null)
  const comment = (path: string, l: DiffLine, from?: number) => (l.old ?? l.new) !== undefined && lb.toggle(path, l, from)
  const click = (path: string, l: DiffLine, e: MouseEvent) => !rv.onPick(path, l, e) && !window.getSelection()?.toString() && comment(path, l)
  const up = (path: string, l: DiffLine) => {
    const s = down.current
    down.current = null
    if (!s || s.path !== path || sameLine(s.l, l)) return
    const side = l.new === undefined ? 'LEFT' : 'RIGHT'
    const [a, b] = [numOf(s.l, side), numOf(l, side)]
    if (a === undefined || b === undefined || a === b) return
    window.getSelection()?.removeAllRanges()
    const [lo, hi] = a < b ? [s.l, l] : [l, s.l]
    comment(path, hi, numOf(lo, side))
  }

  // the file in view: the last whose head is at the top (j/k move it and scroll there)
  const body = useRef<HTMLDivElement>(null)
  const [cur, setCur] = useState('')
  const [goneTo, setGoneTo] = useState('') // a line gone to: its file drawn (Near)
  // find's files: drawn, so it sees their words, the diff read again too; of a long review FIND_FILES at once, about the one
  // it's stepping into (U309: R14, drawing them all is too slow); never one the page leaves out (viewed, with Unviewed on;
  // out of the step): it has no marks to go to
  const drawnFiles = picked ? stepFiles : listed
  const findIn = drawnFiles.flatMap(f => (hits.has(f.path) ? [f.path] : []))
  const [findAt, setFindAt] = useState('')
  useEffect(() => setFindAt(''), [findWord])
  const found = new Set(findWindow(findIn, findAt))
  // R14: once the scroll rests (120 ms): a new file in view draws the whole page again, so not at every file passed
  const spyAt = useRef<ReturnType<typeof setTimeout>>(undefined)
  const spy = () => {
    const el = body.current
    if (!el) return
    const heads = [...el.querySelectorAll<HTMLElement>('[data-file]')]
    const top = el.getBoundingClientRect().top + 8
    const h = heads.filter(x => (x.parentElement ?? x).getBoundingClientRect().top <= top).at(-1) ?? heads[0] // its section's box (R10: a head inside one off screen isn't laid out; asking would lay every file out each frame)
    if (h) setCur(h.dataset.file!)
    return h?.dataset.file
  }
  const go = (p: string) => (setCur(p), body.current?.querySelector<HTMLElement>(`[data-file="${CSS.escape(p)}"]`)?.scrollIntoView({ block: 'start' }))
  const pinGo = (p: string) => (pin(p), setTimeout(() => go(p), 0)) // the lists move: the file stays in view
  // U108: back on this workspace: the file you were on, where it was, once it's drawn (5 s at most, as below); kept as it goes
  useLayoutEffect(() => {
    const p = reviewAt(ws, reviewFile)
    let t = 0
    const look = (n = 0) => {
      const el = p && body.current?.querySelector<HTMLElement>(`[data-file="${CSS.escape(p.path)}"]`)?.closest('section')
      if (el) return !body.current!.scrollTop && !reviewFile.path && (setCur(p.path), holdAt(body.current!, el, p.off))
      if (p && n < 50) t = window.setTimeout(() => look(n + 1), 100)
    }
    look()
    return () => {
      clearTimeout(t)
      const box = body.current
      const path = box?.clientHeight && spy()
      const el = path && box!.querySelector<HTMLElement>(`[data-file="${CSS.escape(path)}"]`)?.closest('section')
      if (!el) return
      if (box!.scrollTop) reviewPlaces.set(ws, { path, off: el.getBoundingClientRect().top - box!.getBoundingClientRect().top })
      else reviewPlaces.delete(ws)
    }
  }, [ws])
  // #C1: a file the status bar's conflicts list opened here: shown once its section is drawn (5 s at most)
  useEffect(() => {
    let t = 0
    const look = (n = 0) => {
      if (reviewFile.ws !== ws || !reviewFile.path) return
      if (body.current?.querySelector(`[data-file="${CSS.escape(reviewFile.path)}"]`)) return reviewFile.n ? goLine(reviewFile.path, reviewFile.n) : go(reviewFile.path), (reviewFile.path = '')
      if (n < 50) t = window.setTimeout(() => look(n + 1), 100)
    }
    const on = () => (clearTimeout(t), look())
    look()
    window.addEventListener('laki-review-file', on)
    return () => (clearTimeout(t), window.removeEventListener('laki-review-file', on))
  }, [ws])
  // ] and [: the next or previous change (a hunk's @@ head) below its file's sticky head, into the next or previous file
  // at a file's end; only the files near are asked where theirs are (.sp-change's content-visibility: R10)
  const hunk = (dir: 1 | -1) => {
    const box = body.current
    if (!box) return
    const top = box.getBoundingClientRect().top
    const secs = [...box.querySelectorAll<HTMLElement>('section.fr-file')]
    for (const s of dir > 0 ? secs : secs.reverse()) {
      const r = s.getBoundingClientRect()
      if (dir > 0 ? r.bottom <= top : r.top >= top) continue // wholly above the top (going back: below it)
      const head = s.querySelector<HTMLElement>('[data-file]')?.offsetHeight ?? 0
      const rows = [...s.querySelectorAll<HTMLElement>('[data-hunk]')].map(h => h.parentElement!)
      const tops = rows.map(r => r.getBoundingClientRect().top - top - head)
      const i = hunkNext(tops, dir)
      // U125: a hunk of a long file in a block not drawn yet, nearer than that one: drawn, then again
      const shut = [...s.querySelectorAll<HTMLElement>('[data-span][data-head]')].map(b => ({ b, y: b.getBoundingClientRect().top - top - head }))
      const by = dir > 0 ? shut.find(x => x.y > 1 && (i < 0 || x.y < tops[i])) : shut.findLast(x => x.y < 0 && (i < 0 || x.y > tops[i]))
      if (by) return void (by.b.dispatchEvent(new Event('laki-near')), setTimeout(() => hunk(dir), 60))
      if (i < 0) continue
      // U65: a landing, by [ or ] only: one alignment tap, and its @@ row's sheen a moment (Frosted's: data-land); Motion:
      // None or Reduce motion, the jump at once and no sheen
      const calm = still()
      box.scrollTo({ top: box.scrollTop + tops[i], behavior: calm ? 'auto' : 'smooth' })
      haptic('alignment')
      if (!calm) (rows[i].dataset.land = ''), setTimeout(() => delete rows[i].dataset.land, 700)
      return
    }
  }
  // a line of a file (a comment's, a thread's), unfolded and lit; the filter let go when it hides the file
  const goLine = (path: string, n?: number, side: 'LEFT' | 'RIGHT' = 'RIGHT', end = n) => {
    if (!matches(path)) setQ('')
    setShown([path], true)
    setCur(path)
    setGoneTo(path) // drawn wherever it is (Near)
    const look = (k: number) => setTimeout(() => {
      const sec = body.current?.querySelector<HTMLElement>(`[data-file="${CSS.escape(path)}"]`)?.parentElement
      const el = n ? sec?.querySelector<HTMLElement>(`[data-${side === 'LEFT' ? 'old' : 'new'}="${n}"]`) : null
      if (!el && n && k < 8) return void (openRows(sec, side === 'LEFT' ? 'old' : 'new', n), look(k + 1)) // its rows not drawn yet
      if (!el) return sec?.scrollIntoView({ block: 'start' })
      el.scrollIntoView({ block: 'center' })
      // its lines lit: the one, or a turn's hunk (What changed) through end
      const lit = [el, ...Array.from({ length: Math.max(0, Math.min((end ?? n!) - n!, 200)) }, (_, i) => sec?.querySelector<HTMLElement>(`[data-${side === 'LEFT' ? 'old' : 'new'}="${n! + i + 1}"]`))].filter((x): x is HTMLElement => !!x)
      for (const x of lit) x.classList.add('fr-flash')
      setTimeout(() => lit.forEach(x => x.classList.remove('fr-flash')), 1600)
    }, 60)
    look(0)
  }
  const here = cur && listed.some(f => f.path === cur) ? cur : listed[0]?.path
  // the file in view right now: a key just after a scroll (its spy still waiting) acts on the one it shows, not the last
  const hereNow = () => {
    if (!spyAt.current) return here
    clearTimeout(spyAt.current)
    spyAt.current = undefined
    const p = spy()
    return p && listed.some(f => f.path === p) ? p : here
  }

  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState('')
  // the steps as a file (walk.ts walkDoc: no model call): Copy as Markdown, or a download (the app's save dialog)
  const walkSave = (w: Walk): MenuItem[] => {
    const title = `${branch || 'Changes'} · Walk through`
    const file = (as: 'md' | 'html') => {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([walkDoc(w, as, title)], { type: as === 'md' ? 'text/markdown' : 'text/html' }))
      a.download = `${(branch || 'changes').replace(/[^\w.-]+/g, '-')}-walk-through.${as}`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    }
    return [
      { label: 'Copy as Markdown', icon: 'copy', tip: 'Every step, its reason and files: for a PR description', run: () => void navigator.clipboard.writeText(walkDoc(w, 'md', title)).catch(() => {}) },
      { label: 'Export as Markdown', icon: 'download', run: () => file('md') },
      { label: 'Export as HTML', icon: 'download', tip: 'One page, no scripts: to send to a colleague', run: () => file('html') },
    ]
  }
  const [menu, openMenu] = useMenu()
  // F27: a name looked up in the workspace's files: ⌘-click it, or its line's right click. Not a PR's review: its files may not be this worktree's
  const [sym, setSym] = useState<SymbolAsk | null>(null)
  const symAt = (e: MouseEvent) => (all || !api.find ? undefined : (name => name && { name, x: e.clientX, y: e.clientY })(symbolUnder(e))) || undefined
  const symGo = (path: string, line: number) => (byFile.get(path)?.lines.some(l => l.new === line) ? goLine(path, line) : api.preview(path, line))
  // sent: kept, stamped (its tab, when), so the turn that answers says what it changed (state); remind: the ones it
  // didn't, sent again to the tab they went to
  const fresh = notes.filter(n => !n.sentAt && !n.done)
  const notDone = notes.filter(n => !n.done)
  const unchanged = notDone.filter(n => n.state === 'unchanged')
  const send = (tab: string, out = fresh, remind = false) => {
    if (busy || !out.length) return
    setBusy(true)
    setSent('')
    const ids = out.map(n => n.id)
    api
      .send(tab, remind ? `${reviewText(out).replace(/^A review of your changes:/, 'Not changed yet, from my review (line numbers from before your changes: find each by its quoted line):')}` : reviewText(out))
      .then(() => {
        const at = Date.now()
        setNotes(n => n.map(x => (ids.includes(x.id) ? { ...x, sentAt: at, tab, state: 'sent' as const, turn: undefined, hunk: undefined } : x)))
        void api.mark().catch(() => {})
      }, e => setSent(String(e?.message ?? e)))
      .finally(() => setBusy(false))
  }
  const remind = () => {
    const to = api.agents.find(a => unchanged.some(n => n.tab === a.id)) ?? api.agents[0] // its tab closed since: the first agent's
    if (to) send(to.id, unchanged.some(n => n.tab === to.id) ? unchanged.filter(n => n.tab === to.id) : unchanged, true)
  }
  // F264: Finish review…: the comments of now go with it
  const [finishing, setFinishing] = useState(false)
  const forPr = (l: ReviewNote[]) => l.map(({ path, line, startLine, side, body }) => ({ path, line, startLine, side, body: forGitHub(body) }))
  const posted = (out: ReviewNote[]) => (setNotes(l => l.filter(x => !out.includes(x))), void api.mark().catch(() => {}))
  const post = () => {
    if (busy || !notDone.length) return
    setBusy(true)
    setSent('')
    const out = notDone
    api
      .post(forPr(out))
      .then(() => posted(out), e => setSent(String(e?.message ?? e))) // GitHub's no: all of them stay
      .finally(() => setBusy(false))
  }

  // a file's right click (or a line's: the site's page at that line)
  const fileMenu = (e: MouseEvent, p: string, l?: DiffLine) => {
    const gone = files.find(f => f.path === p)?.status[0] === 'D'
    const dirs = foldersOf(p)
    const name = l && symAt(e)
    const items: MenuItem[] = [
      ...(name ? ([{ label: `Find “${name.name.length > 30 ? `${name.name.slice(0, 30)}…` : name.name}”`, icon: 'search', hint: '⌘-click', sub: 'where it is declared and used, by text', run: () => setSym(name) }] as MenuItem[]) : []),
      ...(!all && !gone ? ([{ label: 'Show the file', icon: 'file', run: () => api.preview(p, l?.new) }, { label: 'Open in the editor', icon: 'code', run: () => api.openFile(p) }] as MenuItem[]) : []),
      ...(!all && !gone && l?.new !== undefined && !IMAGE.test(p) && !byFile.get(p)?.cut ? ([{ label: 'Edit this line', icon: 'pencil', sub: 'here, in the file: Enter saves, Esc leaves it', run: () => setLineEdit({ path: p, line: l.new!, text: l.text.slice(1).replace(/\r$/, '') }) }] as MenuItem[]) : []),
      ...(!all && !IMAGE.test(p) ? ([{ label: blamed.has(p) ? 'Hide blame' : 'Blame', icon: 'history', key: 'b', sub: "who last changed each line: the base's for lines taken out, the branch's for the rest", run: () => blame(p) }] as MenuItem[]) : []),
      ...webItems(all ? { ...api, page: undefined } : api, p, baseName, branch, l), // a PR's file may not be this worktree's: no View as page
      null,
      { label: viewed(p) ? 'Not viewed' : 'Viewed', icon: 'eye', key: 'v', run: () => mark([p], !viewed(p)) },
      { label: pins.includes(p) ? 'Unpin' : 'Pin to the top', icon: 'pin', key: 'p', sub: pins.includes(p) ? undefined : 'first in both lists, kept on this Mac', run: () => pinGo(p) },
      {
        label: 'Mark viewed',
        icon: 'checks',
        items: [
          ...dirs.map(dir => (n => ({ label: `Everything in ${dir}/`, icon: 'folder', sub: `${n} file${n === 1 ? '' : 's'}`, run: () => mark(inFolder(dir), true) }) as MenuItem)(inFolder(dir).length)),
          { label: 'Files matching a pattern…', icon: 'filter', sub: 'the filter, then Mark viewed', run: () => (hideFiles(false), setQ(dirs.length ? `${dirs.at(-1)}/**` : /\.[^.]+$/.exec(p) ? `*${/\.[^.]+$/.exec(p)![0]}` : '*'), setTimeout(() => filterBox.current?.select(), 0)) },
        ],
      },
      ...(api.fileItems && !gone ? [null, { label: 'Open in, copy path', icon: 'popOut', items: api.fileItems(p).filter(x => !(x && 'head' in x)) } as MenuItem] : []),
      ...(all ? [] : [null, { label: 'Revert this file…', icon: 'undo', danger: true, run: () => rv.revertFile(p) } as MenuItem]),
    ]
    openMenu(e, items)
  }

  // the keys, outside a field and under no dialog
  const keys = useRef<(e: KeyboardEvent) => void>(() => {})
  keys.current = e => {
    const t = e.target as HTMLElement | null
    if (e.defaultPrevented || e.altKey || e.ctrlKey || (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) || document.querySelector('.overlay, .ask-overlay, .menu, .settings-page')) return
    if (e.metaKey) return void (e.key === 'Enter' && api.agents[0] && (e.preventDefault(), send(api.agents[0].id)))
    if (e.shiftKey) return void ((e.key === 'Enter' || e.key.toLowerCase() === 'u') && keyDo(e.key === 'Enter' ? '⇧⏎' : '⇧U') && e.preventDefault())
    const k = e.key.toLowerCase()
    if (k.length === 1 && keyDo(k)) e.preventDefault()
  }
  // U49: the next (or last) block of added lines no test ran: from the one gone to, else from the file in view
  const covGo = (by: 1 | -1): boolean => {
    const l = covAll?.left ?? []
    if (!l.length) return false
    const here = hereNow()
    const was = l.findIndex(b => b.file === covAt.current?.file && b.line === covAt.current.line && b.file === here)
    const order = new Map(listed.map((f, i) => [f.path, i]))
    const near = by > 0 ? l.findIndex(b => (order.get(b.file) ?? 0) >= (order.get(here ?? '') ?? 0)) : l.findLastIndex(b => (order.get(b.file) ?? 0) <= (order.get(here ?? '') ?? 0))
    const b = l[was >= 0 ? (was + by + l.length) % l.length : near >= 0 ? near : by > 0 ? 0 : l.length - 1]
    covAt.current = b
    goLine(b.file, b.line, 'RIGHT', b.end)
    return true
  }
  // a key's action (REVIEW_KEYS), from the key or its row in the Keys menu: false when it did nothing
  const keyDo = (k: string): boolean => {
    if (k === 'Space') return (p => !!p && !!api.look && files.find(f => f.path === p)?.status[0] !== 'D' && (api.look(p), true))(hereNow()) // the Keys menu's: the file in view
    if (k === '⇧⏎') return !!prim && (prim.run(), true) // the Ship sheet only: it asks before anything goes
    if (k === '⌘⏎') return fresh.length ? !!api.agents[0] && (send(api.agents[0].id), true) : !!goNext.current && (goNext.current(), true) // comments wait: never past them (reviewNext's data-go)
    if (k === 'u' || k === '⇧U') return covGo(k === 'u' ? 1 : -1)
    const here = 'jkvbpc'.includes(k) ? hereNow() : undefined // only the keys about the file in view look now
    const i = listed.findIndex(f => f.path === here)
    if (k === 'j' || k === 'k') listed[i + (k === 'j' ? 1 : -1)] && go(listed[i + (k === 'j' ? 1 : -1)].path)
    else if (k === ']' || k === '[') hunk(k === ']' ? 1 : -1)
    else if (k === 'v' && here) mark([here], !viewed(here), here)
    else if (k === 'b' && here && !all) blame(here)
    else if (k === 'p' && here) pinGo(here)
    else if (k === 'c' && here) {
      const h = hover.current
      const l = h?.path === here ? h.l : byFile.get(here)?.lines.find(changeLine)
      if (!l) return false
      setShown([here], true)
      comment(here, l)
    } else return false
    return true
  }
  useEffect(() => {
    const f = (e: KeyboardEvent) => keys.current(e)
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [])
  const nx = d && nViewed === files.length ? next?.() : undefined
  const allViewed = files.length > 0 && nViewed === files.length
  // what's next for this one (Open PR, Push, Merge…: its Ship sheet), in the head always; the bar under it once all are viewed
  const prim = d && files.length ? primary?.() : undefined
  const goNext = useRef(nx?.go)
  goNext.current = nx?.go
  useEffect(() => {
    const f = () => goNext.current?.()
    window.addEventListener('laki-review-next', f)
    return () => window.removeEventListener('laki-review-next', f)
  }, [])
  // a phone's thumb bar (≤640px, App's NARROW): the last file, Viewed (n/total: the file in view, then the next not viewed),
  // a comment on its first change, the next file; every file viewed, its middle is this one's Ship primary, else the next
  // workspace. Hidden while the keyboard is up (review.css)
  const narrow = useSyncExternalStore(NARROW.on, NARROW.now)
  const thumbGo = (d: 1 | -1) => (i => listed[i + d] && go(listed[i + d].path))(listed.findIndex(f => f.path === hereNow()))
  const thumbViewed = () => {
    const p = hereNow()
    if (!p) return
    const on = !viewed(p)
    mark([p], on, p)
    if (!on || only) return // only the unviewed: mark goes to the next itself
    const i = listed.findIndex(f => f.path === p)
    const to = listed.slice(i + 1).find(f => !viewed(f.path)) ?? listed.slice(0, i).findLast(f => !viewed(f.path))
    if (to) requestAnimationFrame(() => go(to.path))
  }
  const thumbComment = () => {
    const p = hereNow()
    const l = p && byFile.get(p)?.lines.find(changeLine)
    if (!p || !l) return
    setShown([p], true)
    comment(p, l)
  }
  // the keyboard as it opens: the terminal behind it keeps it otherwise (Term only focuses), and j or c would go to its agent
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => root.current?.focus({ preventScroll: true }), [])

  const covAll = useDiffCov(cov.report, listed, byFile)
  const covAt = useRef<{ file: string; line: number }>(undefined)
  // V30: the map beside the diff: each file drawn, with what it has
  const segs = useMemo(() => {
    const talk = new Map<string, number>()
    for (const c of [...notDone, ...open]) talk.set(c.path, (talk.get(c.path) ?? 0) + 1)
    return reviewMap(drawnFiles.map(f => ({ path: f.path, add: f.add, del: f.del, risk: risks.has(f.path) })), talk, hits)
  }, [drawnFiles.map(f => f.path).join('\n'), files, notes, threads, risks, hits])
  // the columns: the files' and the comments' widths, the comments hidden to a strip; yours or GitHub's in it
  const [fw, setFw] = useState(() => load(FILES_W, FILES_INIT))
  const [nw, setNw] = useState(() => load(NOTES_W, NOTES_INIT))
  const [notesEl, setNotesEl] = useState<HTMLDivElement | null>(null) // U63: where a line's comment box goes
  const [notesOff, setNotesOff] = useState(() => load(NOTES_OFF, false))
  const hideNotes = (off: boolean) => (setNotesOff(off), store(NOTES_OFF, off))
  const [filesOff, setFilesOff] = useState(() => load(FILES_OFF, false))
  const hideFiles = (off: boolean) => (setFilesOff(off), store(FILES_OFF, off))
  const [side, setSide] = useState<'mine' | 'pr' | 'gh' | 'agent'>(() => load<'mine' | 'pr' | 'gh' | 'agent' | ''>(SIDE, '') || (notes.length || !pr ? 'mine' : 'gh'))
  const pickTab = (s: 'mine' | 'pr' | 'gh' | 'agent') => (setSide(s), store(SIDE, s))
  const tab = side === 'agent' ? (agents.length ? 'agent' : 'mine') : pr ? (side === 'gh' && pr.forge === 'gitlab' ? 'pr' : side) : 'mine' // an MR has no GitHub tab
  const left = filesOff ? STRIP : fw
  // U6: the diff keeps DIFF_MIN of the tab's own width (a ResizeObserver: the side panel and the sidebar take theirs):
  // too narrow, the comments fold to their strip first (not saved: your choice comes back with the room), then the side
  // panel goes while this tab shows (onTight: App's, until you leave it), then the head's count loses its "n files"
  const [rw, setRw] = useState(0)
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setRw(Math.round(e.contentRect.width)))
    o.observe(root.current!)
    return () => o.disconnect()
  }, [])
  const autoOff = !notesOff && rw > 0 && rw - left - nw < DIFF_MIN
  const noNotes = notesOff || autoOff
  const right = noNotes ? STRIP : nw
  const tight = rw > 0 && rw - left - STRIP < DIFF_MIN
  useEffect(() => void (tight && onTight?.()), [tight])

  const add_ = files.reduce((n, f) => n + (f.add ?? 0), 0)
  const del_ = files.reduce((n, f) => n + (f.del ?? 0), 0)
  const agent = api.agents[0]
  const anyOpen = listed.some(f => shown(f.path))
  const unread = listed.filter(f => !viewed(f.path)).map(f => f.path)
  const lineAttrs = (path: string, l: DiffLine) =>
    ({
      'data-old': l.old,
      'data-new': l.new,
      onMouseDown: (e: MouseEvent) => (rv.noSelect(e), (down.current = { path, l })),
      onMouseUp: () => up(path, l),
      onMouseEnter: () => (hover.current = { path, l }),
      onClick: (e: MouseEvent) => (n => (n ? setSym(n) : click(path, l, e)))(e.metaKey ? symAt(e) : undefined),
      onContextMenu: (e: MouseEvent) => fileMenu(e, path, l),
    }) as HTMLAttributes<HTMLDivElement>
  // an expanded line: its numbers (a thread's or a comment's jump), the file's right click; no comment or Revert
  const ctxAttrs = (path: string, l: DiffLine) => ({ 'data-old': l.old, 'data-new': l.new, onClick: (e: MouseEvent) => e.metaKey && setSym(symAt(e) ?? null), onContextMenu: (e: MouseEvent) => fileMenu(e, path, l) }) as HTMLAttributes<HTMLDivElement>
  // V54: each row's weight bar, by the heaviest file listed (its adds green, its deletes red); a picture, none
  const heaviest = Math.max(1, ...listed.map(f => (f.add ?? 0) + (f.del ?? 0)))
  const weight = (f: (typeof files)[number]) =>
    !IMAGE.test(f.path) && (f.add || f.del) ? (
      <span className="fr-weight" aria-hidden>
        <i className="a" style={{ width: `${((f.add ?? 0) / heaviest) * 100}%` }} />
        <i className="d" style={{ width: `${((f.del ?? 0) / heaviest) * 100}%` }} />
      </span>
    ) : null
  // U81: the next agent note under the top of the diff, scrolled to and focused; none drawn there (a file's rows come as
  // it nears the view, Near): the next file in the list with notes is gone to first, its note then, as its rows come
  const nextNote = () => {
    const top = body.current?.getBoundingClientRect().top ?? 0
    const drawn = () => [...(body.current?.querySelectorAll<HTMLElement>('.fr-agent-notes') ?? [])]
    const show = (el: HTMLElement) => (el.scrollIntoView({ block: 'center', behavior: still() ? 'auto' : 'smooth' }), el.focus({ preventScroll: true }))
    const el = drawn().find(e => e.getBoundingClientRect().top > top + 40)
    if (el) return show(el)
    const paths = files.map(f => f.path).filter(p => noted.files.has(p))
    const next = paths[(paths.indexOf(here ?? '') + 1) % paths.length] ?? paths[0]
    if (!next) return
    setGoneTo(next) // drawn wherever it is (Near), as goLine does
    go(next)
    const look = (n: number) => (x => (x ? show(x) : n && setTimeout(() => look(n - 1), 150)))(body.current?.querySelector<HTMLElement>(`[data-file="${CSS.escape(next)}"]`)?.parentElement?.querySelector<HTMLElement>('.fr-agent-notes')) // its section's
    setTimeout(() => look(10), 150)
  }
  const fileRow = (f: (typeof files)[number], depth?: number) => (
            <div key={f.path} className="fr-fold" data-shut={leaving.has(f.path) ? '' : undefined}>
            <div className={`sp-row ${f.path === here ? 'sel' : ''} ${viewed(f.path) ? 'fr-done' : ''} ${f.path === lastPin ? 'fr-pin-end' : ''}${f.path === just ? ' fr-just' : ''}`} style={depth === undefined ? undefined : { paddingLeft: 8 + depth * 12 }} {...act(() => go(f.path), f.status[0] !== 'D' && api.look && (() => api.look!(f.path)))} {...(f.status[0] !== 'D' && api.drag && { draggable: true, onDragStart: (e: React.DragEvent) => (e.preventDefault(), api.drag!(f.path)) })} onContextMenu={e => fileMenu(e, f.path)} data-tip={`${f.path} · Space: Quick Look · right click: more`}>
              <span className={`st st-${f.status[0] === '?' ? 'A' : f.status[0]}`}>{f.status[0] === '?' ? 'A' : f.status[0]}</span>
              <span className="sp-name">
                {f.path.slice(f.path.lastIndexOf('/') + 1)} {depth === undefined && <span className="muted">{parentOf(f.path)}</span>}
              </span>
              {weight(f)}
              {risks.has(f.path) && <RiskMark risk={risks.get(f.path)!} cls="fr-risk" />}
              {(notes.some(n => n.path === f.path) || live.some(t => t.path === f.path)) && <Icon name="message" size={11} />}
              {(c => c && <span className={`fr-anotes${c.risk ? ' risk' : c.question ? ' question' : ''}`} data-tip={`${c.n} agent note${c.n === 1 ? '' : 's'} on its lines${c.risk ? ', a risk among them' : c.question ? ', a question among them' : ''}`}>{c.n}</span>)(noted.files.get(f.path))}
              {!!hits.get(f.path) && <span className="fr-hits" data-tip={`“${findWord}” ${hits.get(f.path)} ${hits.get(f.path) === 1 ? 'time' : 'times'} in its changes`}>{hits.get(f.path)}</span>}
              <button type="button" className={`fr-pin ${pins.includes(f.path) ? 'on' : ''}`} aria-pressed={pins.includes(f.path)} aria-label={pins.includes(f.path) ? 'Unpin' : 'Pin to the top'} data-tip={pins.includes(f.path) ? 'Pinned: first in both lists · click: unpin' : 'Pin to the top (p)'} onClick={e => (e.stopPropagation(), pinGo(f.path))}>
                <Icon name="pin" size={11} />
              </button>
              <label className="sp-viewed" onClick={e => e.stopPropagation()}>
                <input type="checkbox" checked={viewed(f.path)} onChange={e => mark([f.path], e.target.checked)} aria-label={`Mark ${f.path} viewed`} />
              </label>
            </div>
            </div>
  )
  return (
    <div className="full-review" ref={root} tabIndex={-1} data-find>
      {/* caps (the Default and Frosted designs): two capsule groups, as the window's top bar has, no fill or line under */}
      <div className="fr-head" data-caps={caps ? '' : undefined}>
        <div className={`fr-group${caps ? ' capsule' : ''}`} role="group" aria-label="Which changes">
          <ScopeSeg scope={scope} onScope={setScope} pr={pr} worktree={worktree} branch={`All changes vs ${baseName}`} />
        </div>
        <span className="muted small grow">
          {d ? (
            <>
              {!(rw > 0 && rw < HEAD_MIN) && `${files.length} file${files.length === 1 ? '' : 's'} · `}<span className="add">+{add_}</span> <span className="del">−{del_}</span>
              {unc ? ' not committed' : !pr && !worktree ? ` vs ${d.base}` : ''}
            </>
          ) : err ? '' : 'Loading…'}
        </span>
        <CovTotal n={covAll} report={cov.report} onNext={() => covGo(1)} toPrompt={wsApi.toPrompt} />
        <div className={`fr-group${caps ? ' capsule' : ''}`} role="group" aria-label="Review actions">
          {wsApi.walk && files.length > 0 && (
            <button type="button" className={`ghost fr-walk-btn ${walk && stepsOn && !filesOff ? 'on' : ''}`} aria-pressed={!!(walk && stepsOn && !filesOff)} aria-disabled={walking || (!walk && !!walkWhy) || undefined} data-tip={walking ? 'Laki AI reads the changes' : walk ? 'The steps Laki AI put the changes in' : (walkWhy ?? 'Laki AI puts the changes in 3 to 7 steps to read in order')} onClick={() => (walking || (!walk && walkWhy) ? undefined : walk ? (setStepsOn(true), hideFiles(false)) : walkAsk())}>
              <Icon name="map" size={12} /> {walking ? 'Reading…' : 'Walk through'}
            </button>
          )}
          {wsApi.opinion && files.length > 0 && !all && (
            <OpinionButton ws={ws} areas={wsApi.opinionAreas} ask={(rest, areas) => wsApi.opinion!(unc, rest, areas)} last={wsApi.opinionLast} send={agents[0] && (text => wsApi.send(agents[0].id, text))} to={agents[0]?.name} open={(path, n) => goLine(path, n)} />
          )}
          {phone && <IconButton icon="phone" title="Continue on phone: a QR code that opens these changes there" onClick={phone} />}
          {/* U2: the keys in a popover, each with what it does: no bare legend */}
          <button type="button" className="ghost fr-keys-btn" aria-haspopup="menu" onClick={e => openMenu(e, [{ head: 'Keys in the review' }, ...REVIEW_KEYS.filter(([k]) => k !== 'Space' || api.look).map(([k, what]) => ({ label: what, hint: k, run: () => void keyDo(k) }))])}>
            Keys
          </button>
          {anyOpen ? (
            <IconButton icon="collapse" title="Collapse all" onClick={() => setShown(listed.map(f => f.path), false)} />
          ) : (
            <IconButton icon="expand" title={unread.length && unread.length < listed.length ? 'Expand all but the viewed ones' : 'Expand all'} onClick={() => setShown(unread.length ? unread : listed.map(f => f.path), true)} />
          )}
          {!all && wsApi.noSpaceOk && <HideSpace h={hs} />}
          <SplitToggle s={sp} />
          {prim && ( // reachable before every file is viewed: plain with how far you got, the primary once all are
            <button type="button" className={`${allViewed ? 'primary ' : ''}sm fr-prim`} onClick={prim.run} data-tip={`${allViewed ? 'Every file viewed' : `${files.length - nViewed} not viewed yet`}: its Ship sheet (⇧⏎)`}>
              {prim.label}
              {!allViewed && <span className="fr-prim-n">{nViewed}/{files.length}</span>}
            </button>
          )}
          {pr && <IconButton icon="github" title="Files changed, on GitHub" onClick={() => onOpen(`${pr.url}/files`)} />}
          <IconButton icon="refresh" title="Refresh" onClick={reload} />
        </div>
      </div>
      <div className="fr-cols" style={{ gridTemplateColumns: `${left}px minmax(min(${DIFF_MIN}px, 100% - ${left + right}px), 1fr) ${right}px` }}>
        {filesOff ? (
          <button type="button" className="fr-strip left" onClick={() => hideFiles(false)} data-tip="Show the files">
            <Icon name="files" />
            <span className="fr-vert">
              Files · {nViewed} of {files.length} viewed
            </span>
          </button>
        ) : (
        <div className="fr-files">
          <ScrollEdge glass />
          {walk && walkOk && (
            <div className="fr-walk-seg">
              <span className="seg">
                <button type="button" className={stepsOn ? '' : 'on'} aria-pressed={!stepsOn} onClick={() => (setStepsOn(false), setStep(null))}>
                  Files
                </button>
                <button type="button" className={stepsOn ? 'on' : ''} aria-pressed={stepsOn} onClick={() => setStepsOn(true)}>
                  Steps
                </button>
              </span>
              <span className="grow" />
              <IconButton icon="chevronsLeft" title="Hide the steps" onClick={() => hideFiles(true)} />
            </div>
          )}
          {walk && walkOk && stepsOn ? (
            <div className="fr-steps">
              <div className="fr-viewed muted small">
                <span className="fr-play">
                  <IconButton icon={reading && !reading.paused ? 'pauseCircle' : 'playCircle'} title={!reading ? 'Play: Laki reads each step aloud and shows its changes as it goes' : reading.paused ? 'Go on reading' : 'Pause'} on={!!reading} onClick={() => (reading ? readPause() : readStep(step ?? 0))} />
                  {reading && (
                    <>
                      <IconButton icon="skipBack" title="Previous step" onClick={() => readStep(Math.max(0, reading.i - 1))} />
                      <IconButton icon="skipForward" title="Next step" onClick={() => readStep(reading.i + 1)} />
                      <IconButton icon="stopCircle" title="Stop reading" onClick={readStop} />
                    </>
                  )}
                </span>
                <span className="grow" data-tip={reading && !walk.steps[reading.i]?.rest ? `Reading step ${reading.i + 1} of ${walk.steps.filter(x => !x.rest).length}` : undefined}>
                  {reading ? (walk.steps[reading.i]?.rest ? REST : `${reading.i + 1}/${walk.steps.filter(x => !x.rest).length}`) : `${seenSteps.length} of ${walk.steps.length} steps viewed`}
                </span>
                <button type="button" className="link small" onClick={() => !walking && !walkWhy && walkAsk(true)} aria-disabled={walking || !!walkWhy || undefined} data-tip={walkWhy ?? 'Laki AI puts the changes in steps again'}>
                  {walking ? 'Reading…' : 'Again'}
                </button>
                <IconButton icon="more" title="Copy or export the steps" onClick={e => openMenu(e, walkSave(walk))} />
              </div>
              {stale && <div className="warn small pad">The changes moved since these steps: a step may miss some, or name ones gone. Again asks anew.</div>}
              {walk.cut && <div className="muted small pad">{walk.skipped ? `${walk.skipped} change${walk.skipped === 1 ? '' : 's'} Laki AI did not read (past its 200 KB): under ${REST}.` : `Over 200 KB: Laki AI read the first part, the rest is under ${REST}.`}</div>}
              {walk.steps.map((x, i) => {
                const risky = [...new Set(x.hunks.flatMap(h => (h.risky ? [h.risky] : [])))]
                const n = new Set(x.hunks.map(h => h.file)).size
                return (
                  <div key={i} className={`sp-row fr-step ${step === i ? 'sel' : ''} ${seenSteps.includes(i) ? 'fr-done' : ''} ${reading?.i === i ? 'fr-reading' : ''}`} {...act(() => (reading ? readStep(i) : pickStep(step === i ? null : i)))} data-tip={reading ? 'Click: read this step' : step === i ? 'Click: every change again' : undefined} aria-current={reading?.i === i ? 'step' : undefined}>
                    <span className="fr-step-n">{x.rest ? '…' : i + 1}</span>
                    <span className="fr-step-text">
                      <span className="fr-step-title">{x.title}</span>
                      {x.why && <span className="muted small">{x.why}</span>}
                      <span className="muted small">
                        {x.hunks.length} change{x.hunks.length === 1 ? '' : 's'} in {n} file{n === 1 ? '' : 's'}
                        {x.rest && walk.skipped ? ` · ${walk.skipped} Laki AI did not read` : ''}
                      </span>
                    </span>
                    {risky.length > 0 && <RiskMark risk={risky} cls="fr-risk" />}
                    <label className="sp-viewed" onClick={e => e.stopPropagation()}>
                      <input type="checkbox" checked={seenSteps.includes(i)} onChange={e => seeStep(i, e.target.checked)} aria-label={`${x.title}: viewed`} />
                    </label>
                  </div>
                )
              })}
            </div>
          ) : (
          <>
          <div className="fr-filter">
            <Icon name="filter" />
            <input
              ref={filterBox}
              value={q}
              placeholder="Filter: words, or spec/**"
              spellCheck={false}
              onChange={e => setQ(e.target.value)}
              onKeyDown={e => e.key === 'Escape' && (e.stopPropagation(), q ? setQ('') : e.currentTarget.blur())}
              data-tip="Words in a path, or a glob: spec/**, *.rb, **/*_test.go (no /: the file's name)"
            />
            {files.length > 1 && (
              <span className="seg fr-shape">
                <button type="button" className={tree ? '' : 'on'} aria-pressed={!tree} aria-label="List" data-tip="Every file with its folder" onClick={() => pickTree(false)}>
                  <Icon name="list" size={12} />
                </button>
                <button type="button" className={tree ? 'on' : ''} aria-pressed={tree} aria-label="Tree" data-tip="The files by folder: a click folds one" onClick={() => pickTree(true)}>
                  <Icon name="tree" size={12} />
                </button>
              </span>
            )}
            <IconButton icon="chevronsLeft" title="Hide the files" onClick={() => hideFiles(true)} />
          </div>
          {!!findWord && (
            <div className="fr-care fr-found">
              <span className="seg fr-only">
                <button type="button" className={findOn ? 'on' : ''} aria-pressed={findOn} onClick={() => setFindOnly(!findOnly)} data-tip={findOn ? `Only the files with “${findWord}” in their changes · click: every file` : `Show only the files with “${findWord}” in their changes`}>
                  <Icon name="search" size={12} /> Matching files only ({hits.size})
                </button>
              </span>
            </div>
          )}
          {noted.n > 0 && (
            <div className="fr-care">
              <button type="button" className="link small" onClick={nextNote} data-tip="The next one in the diff">
                {noted.n} agent note{noted.n === 1 ? '' : 's'} ›
              </button>
            </div>
          )}
          {nCare > 0 && (
            <div className="fr-care">
              <span className="seg fr-only">
                <button type="button" className={careOn ? 'on' : ''} aria-pressed={careOn} onClick={() => setCare(!careOn)} data-tip={careOn ? 'Only the files to read with care · click: every file' : 'Show only the files to read with care: a migration, auth, a lockfile, deletes'}>
                  <Icon name="alertCircle" size={12} /> Read with care ({nCare})
                </button>
              </span>
            </div>
          )}
          <div className={`fr-viewed muted small ${files.length && nViewed === files.length ? 'all' : ''}`}>
            {files.length > 0 && (
              <span className="seg fr-only">
                <button type="button" className={only ? 'on' : ''} aria-pressed={only} onClick={() => pickOnly(!only)} data-tip={only ? 'Only the files not viewed yet · click: every file' : 'Show only the files not viewed yet'}>
                  Unviewed {files.length - nViewed} / {files.length}
                </button>
              </span>
            )}
            <span className="grow">
              {nViewed} of {files.length} viewed{narrowed && ` · ${listed.length} shown`}
            </span>
            <HideTests h={ht} />
            <ShowGenerated g={gn} />
            {listed.length > 0 && (
              <button type="button" className="link small" onClick={() => mark(listed.map(f => f.path), !listedViewed)} data-tip={narrowed ? `The ${listed.length} the filter shows` : 'Every file'}>
                {listedViewed ? (narrowed ? 'Unmark these' : 'Unmark all') : narrowed ? `Mark ${listed.length} viewed` : 'Mark all viewed'}
              </button>
            )}
          </div>
          <OutsideLine h={ip} />
          {tree
            ? [
                ...listed.filter(f => pins.includes(f.path)).map(f => fileRow(f)),
                ...fileTree(listed.filter(f => !pins.includes(f.path)), dirsShut).map(r => {
                  if (!('dir' in r)) return fileRow(r.file, r.depth)
                  const inDir = listed.filter(f => f.path.startsWith(`${r.dir}/`) && !pins.includes(f.path)).map(f => f.path)
                  const seen = inDir.filter(viewed).length
                  return (
                    <div key={`dir:${r.dir}`} className={`sp-row sp-dir ${seen === inDir.length ? 'fr-done' : ''}`} style={{ paddingLeft: 8 + r.depth * 12 }} {...act(() => shutDir(r.dir))} onContextMenu={e => openMenu(e, [{ label: seen === inDir.length ? 'Not viewed' : 'Mark viewed', icon: 'eye', run: () => mark(inDir, seen !== inDir.length) }, { label: dirsShut.size ? 'Unfold every folder' : 'Fold every folder', icon: 'tree', run: () => setDirsShut(dirsShut.size ? new Set() : new Set(fileTree(listed).flatMap(x => ('dir' in x ? [x.dir] : [])))) }])} data-tip={`${r.dir}: ${seen} of ${inDir.length} viewed · right click: more`}>
                      <Icon name={dirsShut.has(r.dir) ? 'folder' : 'folderOpen'} size={12} />
                      <span className="sp-name">{r.name}</span>
                      <span className="muted small">{seen ? `${seen}/${inDir.length}` : inDir.length}</span>
                      <label className="sp-viewed" onClick={e => e.stopPropagation()} data-tip={`Every file in ${r.name} viewed`}>
                        <input type="checkbox" checked={seen === inDir.length} ref={el => void (el && (el.indeterminate = seen > 0 && seen < inDir.length))} onChange={e => mark(inDir, e.target.checked)} aria-label={`${r.name}: every file viewed`} />
                      </label>
                    </div>
                  )
                }),
              ]
            : listed.map(f => fileRow(f))}
          {ht.all && !query && !careOn ? <OnlyTests h={ht} /> : narrowed && !listed.length && (query || careOn || findOn || !ip.all) && <div className="muted small pad">{only && matched.length ? 'Every file it matches is viewed.' : 'No file matches.'}</div>}
          {only && !narrowed && files.length > 0 && !listed.length && <div className="muted small pad">Every file viewed.</div>}
          </>
          )}
        </div>
        )}
        {!filesOff && <Edge x={{ left: fw }} to={(x, box) => setFw(Math.round(Math.max(140, Math.min(x - box.left, 640, box.width - right - 320))))} done={() => store(FILES_W, fw)} reset={() => (setFw(FILES_INIT), store(FILES_W, FILES_INIT))} init={FILES_INIT} />}
        <div className="fr-diff" ref={el => void ((body.current = el), sp.room(el))} onScroll={() => (clearTimeout(spyAt.current), (spyAt.current = setTimeout(() => ((spyAt.current = undefined), spy()), 120)))}>
          <ScrollEdge glass />
          <DiffFind
            at={root}
            within={body}
            unfold={w => setShown(files.filter(f => !shown(f.path) && byFile.get(f.path)?.hunks.some(h => h.toLowerCase().includes(w))).map(f => f.path), true)}
            onWord={setFindWord}
            far={(from, to, dir, has) => (x => (x && setFindAt(x), x))(findFar(findIn, found, from, to, dir, has))}
            note={findIn.length > found.size ? `in ${found.size} of ${findIn.length} files` : undefined}
          />
          {err && <div className="warn small pad">{err}</div>}
          {all && pr && !!(unpushed?.commits || unpushed?.dirty) && (
            <div className="warn small pad fr-unpushed">
              {`Showing PR #${pr.number} on GitHub: ${[unpushed.commits && `${unpushed.commits} local commit${unpushed.commits === 1 ? '' : 's'}`, unpushed.dirty && `${unpushed.dirty} uncommitted file${unpushed.dirty === 1 ? '' : 's'}`].filter(Boolean).join(' and ')} aren't in it. Ship pushes them.`}{' '}
              <button type="button" className="link" onClick={() => setScope('branch')}>
                Switch to Branch
              </button>
            </div>
          )}
          {gh.err && <div className="warn small pad">{gh.err}</div>}
          {walkErr && <div className="warn small pad">Walk through: {walkErr}</div>}
          {picked && (
            <div className="fr-step-bar small">
              <Icon name="map" size={12} />
              <span className="grow">
                Step {picked.rest ? '' : `${step! + 1} `}of {walk!.steps.length}: {picked.title}
              </span>
              <button type="button" className="link small" onClick={() => pickStep(null)}>
                Every change
              </button>
            </div>
          )}
          {d && !files.length && <div className="muted small pad">{all ? `PR #${pr!.number} changes nothing.` : `No changes: the branch is where ${d.base} is, and nothing is uncommitted.`}</div>}
          {drawnFiles.map((f, i) => {
            const fd = inStep(f.path, byFile.get(f.path) ?? NO_DIFF)
            const fdx = xp.expanded(f.path, fd)
            const tail = xp.expander(f.path, fd, 'down')
            const box = boxFor(f.path)
            const fold = () => setShown([f.path], !shown(f.path))
            const blaming = !all && blamed.has(f.path)
            return (
              <section key={f.path} className={`sp-change diff-file-card fr-file ${viewed(f.path) ? 'viewed' : ''}`}>
                <div className="sp-row edge-blur" data-file={f.path} {...act(fold)} onContextMenu={e => fileMenu(e, f.path)}>
                  <span className="fr-stuck" aria-hidden />
                  <span className="sp-chev">
                    <Icon name={shown(f.path) ? 'chevron' : 'chevronRight'} />
                  </span>
                  <span className={`st st-${f.status[0] === '?' ? 'A' : f.status[0]}`}>{f.status[0] === '?' ? 'A' : f.status[0]}</span>
                  <span className="sp-name">{f.path.includes('/') && <span className="sp-dir">{f.path.slice(0, f.path.lastIndexOf('/') + 1)}</span>}{f.path.slice(f.path.lastIndexOf('/') + 1)}</span>
                  {blaming && blameWhy(f.path) && <span className="muted small fr-why">{blameWhy(f.path)}</span>}
                  {f.gen && !shown(f.path) && (
                    <>
                      <GenTag />
                      <button type="button" className="link small" onClick={e => (e.stopPropagation(), setShown([f.path], true))}>
                        Show
                      </button>
                    </>
                  )}
                  {f.add !== undefined && !IMAGE.test(f.path) && (
                    <span className="mono small fr-counts">
                      <span className="add">+<Num value={f.add} /></span> <span className="del">−<Num value={f.del ?? 0} /></span>
                    </span>
                  )}
                  {cov.pill(f.path, byFile.get(f.path))}
                  {/* the secondary buttons: shown on the row's hover and keyboard focus, always for a pinned file and the one
                      the keys are on (here); hidden by opacity, so their room stays and Tab still reaches them. A touch
                      screen: one ⋯ with the same, as a menu */}
                  <span className="fr-file-acts" data-show={pins.includes(f.path) || f.path === here ? '' : undefined}>
                    <IconButton icon="pin" title={pins.includes(f.path) ? 'Unpin (p)' : 'Pin to the top (p): first in both lists'} on={pins.includes(f.path)} onClick={e => (e.stopPropagation(), pinGo(f.path))} />
                    {!all && !IMAGE.test(f.path) && <IconButton icon="history" title={blaming ? 'Hide blame (b)' : "Blame (b): who last changed each line, the base's for lines taken out, the branch's for the rest"} on={blaming} onClick={e => (e.stopPropagation(), blame(f.path))} />}
                    {!all && <RenderedToggle path={f.path} r={rendered} />}
                    {api.web && <IconButton icon="externalLink" title={`Open on remote: at ${baseName.replace(/^origin\//, '')} or at ${branch || 'the branch'}`} onClick={e => (e.stopPropagation(), openMenu(e, webSub(api, f.path, baseName, branch)))} />}
                    {f.status[0] !== 'D' && !all && canPage(api, f.path) && <IconButton icon="globe" title="View as page: the file as it is in the worktree now" onClick={e => (e.stopPropagation(), api.page!(f.path))} />}
                    {f.status[0] !== 'D' && !all && <IconButton icon="file" title="Show the file" onClick={e => (e.stopPropagation(), api.preview(f.path))} />}
                    {f.status[0] !== 'D' && !all && <IconButton icon="code" title="Open in the editor" onClick={e => (e.stopPropagation(), api.openFile(f.path))} />}
                  </span>
                  <IconButton icon="more" className="fr-file-more" title="More for this file" onClick={e => (e.stopPropagation(), openMenu(e, [
                    { label: pins.includes(f.path) ? 'Unpin' : 'Pin to the top', icon: 'pin', run: () => pinGo(f.path) },
                    ...(!all && !IMAGE.test(f.path) ? [{ label: blaming ? 'Hide blame' : 'Blame', icon: 'history', run: () => blame(f.path) } as MenuItem] : []),
                    ...(api.web ? [{ label: 'Open on remote', icon: 'externalLink', items: webSub(api, f.path, baseName, branch) } as MenuItem] : []),
                    ...(f.status[0] !== 'D' && !all && canPage(api, f.path) ? [{ label: 'View as page', icon: 'globe', run: () => api.page!(f.path) } as MenuItem] : []),
                    ...(f.status[0] !== 'D' && !all ? [{ label: 'Show the file', icon: 'file', run: () => api.preview(f.path) } as MenuItem, { label: 'Open in the editor', icon: 'code', run: () => api.openFile(f.path) } as MenuItem] : []),
                  ]))} />
                  <label className="sp-viewed fr-viewed-box" onClick={e => e.stopPropagation()}>
                    <input type="checkbox" checked={viewed(f.path)} onChange={e => mark([f.path], e.target.checked)} aria-label={`Mark ${f.path} viewed`} /> Viewed
                  </label>
                </div>
                {!all && api.lock && lockReadable(f.path) && (
                  <Suspense fallback={null}>
                    <LockCard api={api} path={f.path} files={files} raw={shown(f.path)} onRaw={fold} />
                  </Suspense>
                )}
                <Fold open={shown(f.path)}>
                {unloaded(f.path) && (
                  <div className="muted small pad fr-unloaded">
                    {d?.omitted?.truncated.includes(f.path) ? 'Its diff is cut: past the size cap.' : 'Its diff is not loaded: past 100 new files.'} Ship commits it all.{' '}
                    <button type="button" className="link" onClick={() => loadDiff(f.path)}>
                      Load diff
                    </button>
                    {loadErr.startsWith(`${f.path}: `) && <span className="warn"> {loadErr.slice(f.path.length + 2)}</span>}
                  </div>
                )}
                {IMAGE.test(f.path) && !all && <ImageDiff api={api} path={f.path} status={f.status} old={f.old} />}
                {spaceOnly(noSpace, byFile, f) && <SpaceOnly open={() => api.preview(f.path)} />}
                {(!IMAGE.test(f.path) || all) && !spaceOnly(noSpace, byFile, f) && (
                  <Near root={body} lines={fdx.lines.length} map={f.del ? (f.add ? 'both' : 'del') : 'add'} on={goneTo === f.path || found.has(f.path)} first={i < 3}>
                    {() => (
                  <div className={`sp-diff ${split ? 'split' : ''} ${blaming ? 'blamed' : ''}`}>
                    {lb.lost(f.path, fdx.lines)}
                    <DiffOrMd
                      moved={{ at: moved, go: m => goLine(m.file, m.line, m.to ? 'RIGHT' : 'LEFT') }}
                      md={rendered.on(f.path) && !all ? { path: f.path, read: readOf, gone: f.status[0] === 'D' } : undefined}
                      fd={fdx}
                      split={split}
                      cls={l => (l.ctx ? 'dl dl-ctx' : lineClass(l, rv.picked(f.path, l))) + annotClass(annotsOn(annots, f.path, l)) + cov.cls(f.path, l)}
                      row={l => (l.ctx ? ctxAttrs(f.path, l) : lineAttrs(f.path, l))}
                      head={l => (
                        <>
                          <span data-hunk hidden />
                          {l.hunk !== undefined && xp.expander(f.path, fd, l.hunk)}
                          {rv.hunkHead(f.path, l, fd.cut)}
                        </>
                      )}
                      gutter={gutterOf(f.path, fdx)}
                      keep={l => l === box || !!lb.has(f.path)?.(l) || (l.new !== undefined && noted.at.has(`${f.path}:${l.new}`)) || threadsAt(f.path, l).length > 0 || notes.some(n => n.path === f.path && n.line === numOf(l, n.side) && n.quote === l.text)}
                      after={l => (
                        <>
                          {lineEdit?.path === f.path && l.new === lineEdit.line && !l.text.startsWith('@@') && (
                            <input className="fr-line-edit mono" aria-label={`Line ${l.new} of ${f.path}`} autoFocus defaultValue={lineEdit.text} spellCheck={false} onKeyDown={e => (e.key === 'Enter' ? (e.preventDefault(), lineSave(e.currentTarget.value)) : e.key === 'Escape' && (e.stopPropagation(), setLineEdit(null)))} onBlur={() => setLineEdit(null)} />
                          )}
                          {rv.blameBox(f.path, l)}
                          <AnnotRows as={annotsOn(annots, f.path, l)} add={a => addAnnot(f.path, a, l)} />
                          <AgentNoteRows notes={(l.new !== undefined && !l.text.startsWith('@@') && noted.at.get(`${f.path}:${l.new}`)) || NO_NOTES} api={wsApi} />
                          {threadsAt(f.path, l).map(t => (
                            <div key={threadKey(t)} className="fr-thread">
                              <ThreadCard t={t} api={api} noHead reload={thReload} {...props(t)} />
                            </div>
                          ))}
                          {notes.filter(n => n.path === f.path && n.line === numOf(l, n.side) && n.quote === l.text).map(n => (
                            <div key={n.id} className="fr-inline" {...act(() => (pickTab('mine'), hideNotes(false), setEditing(n.id)))}>
                              <Icon name="message" size={11} /> {n.body}
                            </div>
                          ))}
                          {lb.marks(f.path, l)}
                          {lb.box && l === box && <CommentPop notes={notesEl}><CommentBox {...lb.box} api={api} fd={byFile.get(f.path)} onAdd={add} /></CommentPop>}
                        </>
                      )}
                    />
                    {tail && <div className="fr-more">{tail}</div>}
                  </div>
                    )}
                  </Near>
                )}
                </Fold>
              </section>
            )
          })}
          {rv.bar}
        </div>
        {drawnFiles.length > 1 ? <ReviewMap at={body} segs={segs} go={go} /> : <ChangeMap at={body} />}
        {noNotes ? (
          <button type="button" className="fr-strip" onClick={() => hideNotes(false)} data-tip={autoOff ? 'The comments: folded while the diff has no room (widen the window, or hide the files)' : 'Show the comments'}>
            <Icon name="messages" />
            <span className="fr-vert">
              Comments{notDone.length > 0 && ` · ${notDone.length}`}
              {pr && ' · PR'}
              {pr && ghN > 0 && ` · GitHub ${ghN}`}
            </span>
          </button>
        ) : (
          <>
            <Edge x={{ right: nw }} to={(x, box) => setNw(Math.round(Math.max(200, Math.min(box.right - x, 720, box.width - left - 320))))} done={() => store(NOTES_W, nw)} reset={() => (setNw(NOTES_INIT), store(NOTES_W, NOTES_INIT))} init={NOTES_INIT} />
            <div className="fr-notes" ref={setNotesEl}>
              <div className="fr-notes-head">
                {pr || agents.length ? (
                  <Seg
                    label="Comments"
                    at={tab}
                    onPick={pickTab}
                    items={[
                      { id: 'mine', label: `Yours${notDone.length ? ` ${notDone.length}` : ''}`, tip: 'Your comments, not sent yet' },
                      ...(pr ? [{ id: 'pr' as const, label: 'PR', tip: `${prName(pr)}: its title and description` }] : []),
                      ...(pr && pr.forge !== 'gitlab' ? [{ id: 'gh' as const, label: `GitHub${ghN > 0 ? ` ${ghN}` : ''}`, tip: `Everyone's on PR #${pr.number}: the open threads, then the conversation` }] : []),
                      ...(agents.length ? [{ id: 'agent' as const, label: `Agent${agents.some(a => a.ask) ? ' •' : ''}`, tip: 'The agent as it works: its asks to answer, a message to send, without leaving the review' }] : []),
                    ]}
                  />
                ) : (
                  <h3>Comments {notDone.length > 0 && <span className="sp-count">{notDone.length}</span>}</h3>
                )}
                <span className="grow" />
                <IconButton icon="chevronsRight" title="Hide the comments" onClick={() => hideNotes(true)} />
              </div>
              <ScrollEdge glass /> {/* V61: under its head, held at the top, as the files' and the diff's */}
              {tab === 'mine' ? (
                <>
                  {!notDone.length && <p className="muted small">Click a line to comment on it, or drag over lines. They wait here until you send them.</p>}
                  {shownAnnots.length > 0 && (
                    <button type="button" className="link small" onClick={addAll} title="Each extension's note on a line of this diff, as a comment of yours">
                      Add {shownAnnots.length} extension note{shownAnnots.length === 1 ? '' : 's'}
                    </button>
                  )}
                  {notDone.map(n => (
                    <div key={n.id} className={`fr-note ${outdated(n) ? 'outdated' : ''}`}>
                      <div className="fr-note-head">
                        <button className="link small mono" onClick={() => goLine(n.path, n.line, n.side)} data-tip="Go to the line">
                          {where(n)}
                        </button>
                        {n.state ? <span className="tag fr-state" data-state={n.state} data-tip={NOTE_TIP[n.state]}>{NOTE_SAID[n.state]}</span> : outdated(n) && <span className="tag" data-tip="Its line isn't in the diff as it was any more">outdated</span>}
                        <span className="grow" />
                        <IconButton icon="pencil" title="Edit" onClick={() => setEditing(n.id)} />
                        <IconButton icon="x" title="Remove" onClick={() => setNotes(ns => ns.filter(x => x.id !== n.id))} />
                      </div>
                      {n.state && n.state !== 'sent' && (
                        <div className="fr-note-acts">
                          {n.state === 'changed' && (
                            <button type="button" className="link small" onClick={() => goLine(n.path, n.hunk?.[0], 'RIGHT', n.hunk?.[1])} data-tip={`Its turn's change${n.turn ? ` (turn ${n.turn})` : ''}, lit in the diff`}>
                              What changed
                            </button>
                          )}
                          <button type="button" className="link small" onClick={() => setNotes(ns => ns.map(x => (x.id === n.id ? { ...x, done: true } : x)))} data-tip="Done with it: under Done">
                            Accept
                          </button>
                        </div>
                      )}
                      <code className="fr-quote">{n.quote.slice(1).trim() || ' '}</code>
                      {editing === n.id ? (
                        <textarea
                          autoFocus
                          rows={3}
                          defaultValue={n.body}
                          onKeyDown={e => {
                            e.stopPropagation()
                            if (e.key === 'Escape') setEditing(null)
                            else if (e.key === 'Enter' && e.metaKey) e.currentTarget.blur()
                          }}
                          onBlur={e => (setNotes(ns => ns.map(x => (x.id === n.id && e.target.value.trim() ? { ...x, body: e.target.value.trim() } : x))), setEditing(null))}
                        />
                      ) : (
                        <div className="fr-note-body" {...act(() => setEditing(n.id))}>
                          {(s => (s ? <>{s.rest}<Suggested lines={s.lines} /></> : n.body))(n.side === 'RIGHT' ? suggestionOf(n.body) : null)}
                        </div>
                      )}
                    </div>
                  ))}
                  {unchanged.length > 0 && agent && (
                    <button type="button" className="link small" disabled={busy} onClick={remind} data-tip="Only the comments its turn didn't change, sent again">
                      Remind the agent ({unchanged.length})
                    </button>
                  )}
                  {notes.length > notDone.length && (
                    <details className="fr-done">
                      <summary>Done {notes.length - notDone.length}</summary>
                      {notes.filter(n => n.done).map(n => (
                        <div key={n.id} className="fr-note-done small">
                          <span className="mono">{where(n)}</span> {n.body}
                          <IconButton icon="x" title="Remove" onClick={() => setNotes(ns => ns.filter(x => x.id !== n.id))} />
                        </div>
                      ))}
                    </details>
                  )}
                  {sent && <div className="warn small">{sent}</div>}
                  <div className="fr-send">
                    {finishing && pr && api.finish && (
                      <FinishReview
                        ws={ws}
                        n={notDone.length}
                        mine={!!pr.mine}
                        no={prNo(pr)}
                        head={all ? d?.head : 'HEAD'}
                        finish={{ approve: api.finish.approve, send: o => api.finish!.send(o, forPr(notDone)).then(r => (r.moved || posted(notDone), r)) }}
                        onSent={() => setFinishing(false)}
                        onClose={() => setFinishing(false)}
                      />
                    )}
                    {agent ? (
                      <span className="split">
                        <button className="primary" disabled={busy || !fresh.length} onClick={() => send(agent.id)} data-tip="The comments not sent yet, one message, when its turn ends · ⌘⏎">
                          Send to {agent.name}
                        </button>
                        {api.agents.length > 1 && <IconButton icon="chevron" title="Another agent" disabled={busy || !fresh.length} onClick={e => openMenu(e, api.agents.map(a => ({ label: a.name, icon: 'send', run: () => send(a.id) })))} />}
                      </span>
                    ) : (
                      <span className="muted small">No agent running here</span>
                    )}
                    {pr && api.finish && pr.forge !== 'gitlab' ? (
                      <button aria-expanded={finishing} onClick={() => setFinishing(x => !x)} data-tip={`One review on ${prNo(pr)}, as you, with these comments: Comment, Approve or Request changes`}>
                        Finish review…
                      </button>
                    ) : pr && (
                      <button disabled={busy || !notDone.length || pr.forge === 'gitlab'} onClick={post} data-tip={pr.forge === 'gitlab' ? 'GitHub only for now: send them to the agent' : `One review on GitHub, as you: each line must be in PR #${pr.number}'s diff`}>
                        Post on {prNo(pr)}
                      </button>
                    )}
                  </div>
                </>
              ) : tab === 'agent' ? (
                <AgentPane ws={ws} agents={agents} send={wsApi.send} answer={onAnswer} />
              ) : tab === 'pr' && pr ? (
                <div className="fr-pr">
                  <h3>{pr.title || prName(pr)}</h3>
                  <div className="fr-pr-meta muted small">
                    <span>{prNo(pr)}</span>
                    {pr.author && (
                      <>
                        <Avatar login={pr.author} size={14} />
                        <span>{pr.author}</span>
                      </>
                    )}
                    {pr.base && <span className="mono">{`${pr.head ?? branch ?? ''} → ${pr.base}`}</span>}
                  </div>
                  {pr.body?.trim() ? <Markdown src={pr.body} html /> : <p className="muted small">No description.</p>}
                  <button type="button" className="link small" onClick={() => onOpen(pr.url)}>
                    Open on GitHub
                  </button>
                </div>
              ) : (
                <>
                  {thErr && <div className="warn small">{thErr}</div>}
                  {!threads && !thErr && <Ghosts loading={2} />}
                  {threads && !live.length && <span className="muted small">{resolved.length ? 'No open review comments' : 'No review comments on the code'}</span>}
                  {api.drafts && <Suspense fallback={null}><SendDrafts threads={live} at={api.drafts} done={thReload} /></Suspense>}
                  {live.map(t => (
                    <div key={threadKey(t)} className="fr-gh">
                      <div className="fr-note-head">
                        <button className="link small mono" onClick={() => goLine(t.path, t.line, t.side)} data-tip={t.outdated ? 'Go to the file: the code moved since' : 'Go to the line'}>
                          {t.path}
                          {t.line ? `:${t.startLine ? `${t.startLine}-` : ''}${t.line}` : ''}
                        </button>
                        {t.outdated && <span className="tag">outdated</span>}
                      </div>
                      <ThreadCard t={t} api={api} noHead reload={thReload} {...(t.outdated ? {} : props(t))} />
                    </div>
                  ))}
                  {resolved.length > 0 && (
                    <details className="sp-resolved">
                      <summary>{resolved.length} resolved</summary>
                      {resolved.map(t => (
                        <div key={threadKey(t)} className="fr-gh">
                          <button className="link small mono" onClick={() => goLine(t.path, t.line, t.side)}>
                            {t.path}
                            {t.line ? `:${t.line}` : ''}
                          </button>
                          <ThreadCard t={t} api={api} noHead />
                        </div>
                      ))}
                    </details>
                  )}
                  <h4 className="fr-talk-head">Conversation</h4>
                  {talkErr && <div className="warn small">{talkErr}</div>}
                  {!talk && !talkErr && <Ghosts loading={2} />}
                  {talk && !talk.length && <span className="muted small">No comments on the PR itself</span>}
                  {talk?.map((c, i) => (
                    <div key={`${c.at}:${i}`} className="sp-comment fr-talk">
                      <div className="sp-comment-by">
                        <Avatar login={c.author} size={16} />
                        <b>{c.author}</b>
                        {c.state && STATES[c.state] && <span className={`tag ${STATES[c.state][1]}`}>{STATES[c.state][0]}</span>}
                        {c.at && <span className="muted">{ago(c.at)}</span>}
                        <span className="grow" />
                        {c.body.trim() && <CopyComment text={c.body} />}
                        {c.url && <IconButton icon="externalLink" title="On GitHub" onClick={() => onOpen(c.url!)} />}
                      </div>
                      {c.body.trim() && <Folded text={c.body} lines={10} html />}
                    </div>
                  ))}
                  {talk && (
                    <div className="fr-reply">
                      <textarea value={reply} rows={3} placeholder={`Reply on PR #${pr!.number}, as you (Markdown)`} aria-label="Reply on the PR's conversation" onChange={e => keepReply(e.target.value)} onKeyDown={e => e.key === 'Enter' && e.metaKey && (e.preventDefault(), e.stopPropagation(), sayIt())} />
                      <button type="button" className="primary" disabled={!reply.trim() || replying} data-tip="Posted on GitHub as you · ⌘⏎" onClick={sayIt}>
                        {replying ? 'Posting…' : 'Comment'}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </div>
      {(nx || (allViewed && (prim || !!conflicts || !!pr?.conflict || fresh.length > 0))) && (
        // every file viewed (or none changed): this one's Ship primary (Open PR, Push to PR, Merge…), and the next one to
        // review, ⌘⏎ (keydown.ts reviewNext) unless comments wait to go
        <div className="fr-next" data-go={fresh.length || !nx ? undefined : ''} role="status">
          <Icon name="check" />
          <span className="grow">
            {nx ? (
              <>
                Next: <b>{nx.name}</b>
                {nx.files !== undefined && ` · ${nx.files} file${nx.files === 1 ? '' : 's'}`} · {nx.pr}
                {nx.more > 0 && <span className="muted"> · {nx.more} more to review</span>}
              </>
            ) : (
              'All files viewed'
            )}
          </span>
          {/* readiness: what still stands between these changes and shipping */}
          {conflicts ? <span className="tag tag-conflict">{conflicts} file{conflicts === 1 ? '' : 's'} in conflict</span> : pr?.conflict && <span className="tag tag-conflict">Conflicts with {pr.base}</span>}
          {fresh.length > 0 && (
            <span className="tag tag-warn" data-tip="⌘⏎ sends them to the agent">
              {fresh.length} unsent comment{fresh.length === 1 ? '' : 's'}
            </span>
          )}
          {prim && (
            <button type="button" className="primary sm" onClick={prim.run} data-tip={fresh.length ? 'Your comments here stay: ⌘⏎ sends them to the agent' : undefined}>
              {prim.label}
            </button>
          )}
          {nx && (
            <button type="button" className={`${prim ? '' : 'primary '}sm`} onClick={nx.go} data-tip={fresh.length ? 'Your comments here stay; ⌘⏎ sends them first' : undefined}>
              Review it{nx.key && !fresh.length && <kbd>{nx.key}</kbd>}
            </button>
          )}
        </div>
      )}
      {narrow && files.length > 0 && (
        <div className="fr-thumb-bar" role="toolbar" aria-label="Review">
          <IconButton icon="back" title="Previous file" onClick={() => thumbGo(-1)} disabled={listed[0]?.path === here} />
          {nViewed === files.length && (prim || nx) ? (
            <button type="button" className="primary grow" onClick={prim ? prim.run : nx!.go}>
              {prim ? prim.label : 'Next workspace'}
            </button>
          ) : (
            <button type="button" className={`grow${here && viewed(here) ? ' on' : ''}`} aria-pressed={!!here && viewed(here)} onClick={thumbViewed}>
              <Icon name="check" /> Viewed ({nViewed}/{files.length})
            </button>
          )}
          <IconButton icon="message" title="Comment" onClick={thumbComment} />
          <IconButton icon="forward" title="Next file" onClick={() => thumbGo(1)} disabled={listed.at(-1)?.path === here} />
        </div>
      )}
      {menu}
      {sym && api.find && <SymbolPop key={`${sym.name}${sym.x}`} ask={sym} find={api.find} changed={files.map(f => f.path)} onGo={symGo} onClose={() => setSym(null)} />}
    </div>
  )
}

// the Review's Agent tab: each agent of the workspace, live (its state, what it asks with its choices), and a box to
// message it (Review's single keys skip its box)
const STATE: Record<string, string> = { running: 'working', waiting: 'needs you', idle: 'idle', done: 'done', exited: 'ended' }
function AgentPane({ ws, agents, send, answer }: { ws: string; agents: TabView[]; send: (tab: string, text: string) => Promise<unknown>; answer?: (tab: string, n: number) => Promise<unknown> }) {
  const [to, setTo] = useState(agents[0]?.id)
  const [text, setText] = useState(() => draftOf(ws)) // U105: kept as the column shows another tab (paneDraft.ts)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const a = agents.find(x => x.id === to) ?? agents[0]
  const wait = (p?: Promise<void>) => p && (setBusy(true), void p.then(() => setText(draftOf(ws)), (e: Error) => setErr(e.message)).finally(() => setBusy(false)))
  useEffect(() => void wait(sendingOf(ws)), [ws])
  const go = () => a && wait(draftSend(ws, t => send(a.id, t)))
  return (
    <div className="fr-agent">
      {agents.map(t => (
        <div key={t.id} className={`fr-agent-row ${t.id === a?.id ? 'on' : ''}`}>
          <Glyph s={t.status} />
          <button type="button" className="link fr-agent-name" onClick={() => setTo(t.id)} aria-pressed={t.id === a?.id} data-tip="Message this one">
            {t.name}
          </button>
          <span className="muted small">{STATE[t.status] ?? t.status}</span>
          {t.ask && (
            <div className="fr-ask" role="group" aria-label={`${t.name} asks`}>
              {t.ask.question && <p className="small">{t.ask.question}</p>}
              {t.ask.what && <p className="muted small mono">{t.ask.what}</p>}
              <div className="fr-ask-opts">
                {t.ask.options.map(o => (
                  <button key={o.n} type="button" className={o.n === 1 ? 'primary' : ''} disabled={!answer} onClick={() => void answer?.(t.id, o.n).catch((x: Error) => setErr(x.message))}>
                    {o.n}. {o.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ))}
      {err && <div className="warn small">{err}</div>}
      <textarea value={text} rows={3} placeholder={a ? `Message ${a.name} (⌘⏎ sends)` : ''} aria-label="A message to the agent" onChange={e => (draftKeep(ws, e.target.value), setText(e.target.value), setErr(''))} onKeyDown={e => e.key === 'Enter' && e.metaKey && (e.preventDefault(), go())} />
      <button type="button" className="primary" disabled={busy || !text.trim() || !a} onClick={go}>
        {busy ? 'Sending…' : `Send to ${a?.name ?? 'the agent'}`}
      </button>
    </div>
  )
}

// F47: the agents' notes on this workspace's lines (laki_review_note): why, a risk, a question; read again as annotAt
// moves (a PR's diff: none, the worktree's lines only). One whose lines changed since is stale: folded, said so
function useAgentNotes(api: Pick<PanelApi, 'agentNotes' | 'annotAt'>, pr: boolean) {
  const [notes, setNotes] = useState<AgentNote[]>([])
  useEffect(() => {
    let live = true
    if (!api.agentNotes || pr) return setNotes([])
    api.agentNotes().then(r => live && setNotes(r.notes), () => live && setNotes([])) // an older daemon, a workspace gone: none
    return () => void (live = false)
  }, [api.annotAt, pr])
  return notes
}
const KIND_WORD = { why: 'Why', risk: 'Risk', question: 'Question' } as const
const NO_NOTES: AgentNote[] = []
function AgentNoteRows({ notes, api }: { notes: AgentNote[]; api: Pick<PanelApi, 'noteHide' | 'noteReply'> }) {
  const [gone, setGone] = useState<string[]>([])
  const [err, setErr] = useState('')
  const shown = notes.filter(n => !gone.includes(n.id))
  if (!shown.length) return null
  const reply = (n: AgentNote) =>
    void askText(`Reply to ${n.agent ?? 'the agent'} about ${n.path}:${n.line}`, { ok: 'Send', multi: true }).then(t => void (t?.trim() && api.noteReply?.(n.tab!, `About your note on ${n.path}:${n.line} ("${n.text.slice(0, 120)}"): ${t.trim()}`).then(() => setErr(''), e => setErr((e as Error).message))))
  const row = (n: AgentNote) => (
    <div key={n.id} className={`dl-annot-row fr-agent-note ${n.kind}`}>
      <Icon name={n.kind === 'question' ? 'help' : n.kind === 'risk' ? 'alertCircle' : 'agent'} size={11} />
      <b>{KIND_WORD[n.kind]}</b>
      <span className="dl-annot-text">{n.text}{n.agent && <span className="muted"> · {n.agent}</span>}</span>
      {n.tab && api.noteReply && <button type="button" className="link small" onClick={() => reply(n)}>Reply</button>}
      {api.noteHide && <button type="button" className="link small" onClick={() => api.noteHide!(n.id).then(() => setGone(g => [...g, n.id]), e => setErr((e as Error).message))}>Got it</button>}
    </div>
  )
  return (
    <div className="dl-annots fr-agent-notes" tabIndex={-1}>
      {shown.filter(n => !n.stale).map(row)}
      {shown.some(n => n.stale) && (
        <details className="fr-agent-stale">
          <summary className="muted small">{shown.filter(n => n.stale).length} from before its lines changed</summary>
          {shown.filter(n => n.stale).map(row)}
        </details>
      )}
      {err && <div className="ai-err small">{err}</div>}
    </div>
  )
}
