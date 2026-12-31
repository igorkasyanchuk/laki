// The right panel (⌥⌘B): the workspace's files, its changes against the base branch, and its PR's
// checks and review comments; a phone's screen (Simulator); a file's preview, the file finder (⌘P) and the header's Run button. App.tsx
// passes in how the daemon lists, reads and makes files, opens one in the editor, diffs and reads reviews.
import { CHANGES_FILE_MS, changesFile } from './reviewFile'
import type { WebviewTag } from 'electron'
import type { FlowView } from '../../shared/workflow'
import type { ParamsOf } from '../../shared/api'
import type { CanvasApi } from './Canvas'
import type { IssueView } from './Issue'
import type { LockDiff } from '../../shared/lockDiff'
import { lockReadable } from '../../shared/overlap'
import { loadSays } from '../../shared/cert'
import { Fragment, lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { bridge } from './api'
import { highlight } from './highlight'
import { PanelHandle } from './Panes'
import { DiffOrMd, RenderedToggle, useRendered } from './MdDiff'
import { Markdown, outlineItems } from './MarkdownView'
import type { DraftsAt } from './ThreadDrafts'
import { useLineBox, GenTag, openRows, movedIn, ShowGenerated, useGenerated, HideSpace, SpaceOnly, spaceless, spaceOnly, useHideSpace, HideTests, OnlyTests, useHideTests, OutsideLine, useInPaths, Fold, Near, SplitToggle, useSplit, AnnotRows, annotClass, annotsOn, NO_ANNOTS, useAnnots, atHead, canPage, ChangeMap, CommentBox, DiffFind, diffByFile, useExpand, type DiffLine, DiffRows, IMAGE, ImageDiff, lineClass, localStore, NO_DIFF, parentOf, sameLine, type Scope, ScopeSeg, turnNext, sizeText, ThreadCard, threadKey, useGhViewed, useLoad, useRevert, useScope, useSuggestions, webItems } from './Diff'
import type { Annotations, ChatHit, MergeMethod, TurnKept, AgentNote } from '../../shared/types'
import type { NoteItem } from '../../daemon/notes'
import type { Doc } from '../../daemon/doc'
import type { Deck } from '../../daemon/slides'
import type { PdfDoc } from '../../daemon/pdf'
import type { Coverage } from '../../shared/lcov'
import { useCoverage } from './Covered'
import { ago, type AutoKey, type Check, type FixAsk, type LabelApi, type PRAct, PRSection, type WsInfo } from './Info'
import { type actionsFor, COMPARE, csvSep, type Fitted, fitSizes, jsonOf, fileTree, forgeName, headOpen, prName, findFiles, searchFiles, pageAsks, sealed, viewModes, parseCsv, parseSize, type Moved, type Picked, pickPrompt, pickWords, previewAddr, previewUrl, type RunAction, SIZES, type Suggestion, toCsv } from './text'
import { slideAgain } from './slide'
import { navTry } from './pageNav'
import { pinchOf, pinchWebview } from './pinch'
import './pinch.css'
import { Ghosts, ask, askText, type FileAct, FileCard, Icon, IconButton, type IconName, keep, keyTip, load, type MenuItem, ON, useMenu, act, ResultCount, ScrollEdge, useListbox, Seg } from './ui'

export type { IssueView } from './Issue'
// #1, #8: the Issue and Canvas tabs, loaded as one opens (their CSS with them: out of the first load)
const IssueTab = lazy(() => import('./Issue').then(m => ({ default: m.IssueTab })))
const CanvasTab = lazy(() => import('./Canvas').then(m => ({ default: m.CanvasTab })))
const PrArtifacts = lazy(() => import('./PrArtifacts')) // E32
const PairWifi = lazy(() => import('./PairWifi')) // #9: a phone over Wi-Fi
const JsonView = lazy(() => import('./JsonView'))
import type { ShotAll } from './CompareFrames'
import { treeKey } from './treeKeys'

const SendDrafts = lazy(() => import('./ThreadDrafts').then(m => ({ default: m.SendDrafts }))) // F102: seldom there
const CompareFrames = lazy(() => import('./CompareFrames')) // V32: loaded as Compare sizes is turned on
const CAP_H = 22 // its captions' height (fitSizes' cap)
export const LockCard = lazy(() => import('./LockCard').then(m => ({ default: m.LockCard }))) // F19: Review's too
const PdfView = lazy(() => import('./PdfView')) // #5: a PDF's pages, to comment on
const TextNoted = lazy(() => import('./TextNotes')) // U134: notes on a Markdown file's words
const DocView = lazy(() => import('./DocView')) // C24: a Word document's text
const SlidesView = lazy(() => import('./SlidesView')) // #8: a PowerPoint deck's slides // #7: a JSON file's tree, a JSONL log's table
// #1: the GitHub issue or PR a workspace was started from (the Issue tab's; a GitLab one has none: pr.ts reads GitHub's)
export const ghIssueOf = (w: { issue?: { url: string }; prUrl?: string; prSaid?: boolean }) => (u => (u && /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/(issues|pull)\/\d+/.test(u) ? u : undefined))(w.issue?.url ?? (!w.prSaid ? w.prUrl : undefined))
export type PanelTab = 'info' | 'files' | 'changes' | 'commits' | 'issue' | 'canvas' | 'review' | 'preview' | 'device' | 'side' | `ext:${string}` // ext: an extension placed in panel
export type FileList = { files: string[]; changed: Record<string, string>; cut?: boolean; ignored?: string[] } // changed: M, A, D, R; ignored: what git ignores, asked for (a folder: one entry ending in /)
export type Changes = { base: string; from?: string; sig?: string; same?: true /* with have: nothing else said */; files: { path: string; status: string; old?: string /* a rename's name before */; add?: number; del?: number; gen?: true /* generated: Diff.tsx useGenerated folds it */ }[]; diff: string; omitted?: { untracked: string[]; truncated: string[] } /* U1: files whose diff isn't in it (past 100 new files, cut by the size cap) */; head?: string /* U2: a PR diff's head commit */ } // from: what it was diffed against (a worktree's merge base with its base, else HEAD)
export type Commit = { sha: string; short: string; author: string; at: number; subject: string; pushed: boolean }
export type Commits = { base?: string; commits: Commit[]; more?: boolean } // base: a worktree's (none: a folder's own, what no remote has); more: past 200
// at: an older daemon gives none; startLine: a range's first; side: its lines' (LEFT: the old file's); hunk: the diff the review saw
export type Thread = { id?: string /* GitHub's node id: Reply and Resolve's */; path: string; line?: number; startLine?: number; side?: 'LEFT' | 'RIGHT'; hunk?: string; resolved: boolean; outdated: boolean; comments: { author: string; body: string; at?: string }[] }
// a file to show: text (up to a size), an image as a data: URL, or neither (binary)
export type FileContent = { size: number; text?: string; image?: string; cut?: boolean; lossy?: boolean; media?: string; src?: string; sheets?: { name: string; rows: string[][]; cut?: boolean }[]; slides?: Deck /* #8 */; doc?: Doc /* C24 */; pdf?: PdfDoc /* #5 */; why?: string; db?: { tables: DbTable[] } } // db: a SQLite database's tables (#1: the daemon's db.ts); lossy: not UTF-8; media: audio or video, src its data URL (asked for with media: true); sheets: an Excel workbook's (the daemon's sheet.ts)
// an edit in the file preview: the text as typed (a textarea's \n line ends) and the file's text it started from (App
// keeps it: a workspace switch doesn't lose it)
export type Edit = { text: string; was: string }
export const edited = (e?: Edit | null) => !!e && e.text !== e.was.replace(/\r\n/g, '\n')
export type PanelApi = {
  artDraft?: { to?: string; put: (text: string) => Promise<unknown> } // F44: a PR artifact into its agent's box (to: that tab's name; none: no agent here)
  undoToast?: (text: string, undo: () => void) => void // U345: a comment dropped, its Undo
  ws?: string // its workspace: a pasted picture or file kept in its folder (core's keepIn)
  files: (o?: { ignored?: boolean; under?: string }) => Promise<FileList> // under: an ignored folder's entries, one level
  annots?: () => Promise<Annotations> // P6: its extensions' notes on diff lines (widgetAnnotations), read again as annotAt changes
  annotAt?: number
  agentNotes?: () => Promise<{ notes: AgentNote[] }> // F47: its agents' notes on its diff's lines (reviewAgentNotes), read again as annotAt changes
  noteHide?: (id: string) => Promise<unknown> // Got it
  noteReply?: (tab: string, text: string) => Promise<unknown> // Reply: to the agent that wrote it
  newFile: (path: string, dir: boolean) => Promise<string> // the path made
  openFile: (path: string) => void // in the editor
  preview: (path: string, line?: number) => void // in the app
  changes: (uncommitted?: boolean, noSpace?: boolean, path?: string, have?: string /* the sig of the one here: { same } while nothing moved (R153) */) => Promise<Changes> // uncommitted: only what isn't committed (against HEAD); noSpace: Hide whitespace (Diff.tsx spaceless); path: that file's alone (U1)
  prChanges: () => Promise<Changes> // the PR's whole diff, as GitHub has it
  turnChanges: (n?: number, noSpace?: boolean) => Promise<Changes> // an agent's last turn's (turns.ts turnDiff); n: a kept turn's (F1)
  sinceChanges?: (noSpace?: boolean) => Promise<Changes> // R11: from your last review's mark to now (diff since)
  paths?: string[] // F6: its project's folders in a monorepo: Changes and Review show those first (Diff.tsx useInPaths)
  noSpaceOk?: boolean // the daemon takes noSpace (cap diff.space): Hide whitespace shown
  commitChanges?: (sha: string, noSpace?: boolean) => Promise<Changes> // Changes' Since: only what changed after that commit of the branch (diff since <sha>)
  prHeadOf?: (sha: string) => string | undefined // the PR (#n, !n) of another workspace whose head that commit is: a stack's parent, marked in Since's list
  turns?: () => Promise<TurnKept[]> // the workspace's kept turns: This turn's picker
  bases?: () => Promise<{ base: string; gone: boolean; local: string[]; remote: string[] }> // a worktree's: the branches its diff could compare with (Change base)
  setBase?: (base: string) => Promise<unknown> // its new base: the diff and later compares go against it
  commits: () => Promise<Commits> // what the branch adds over its base, each pushed or not (Commits)
  commitDiff: (sha: string) => Promise<Changes> // one commit's changes
  prFiles: () => Promise<PRFiles> // its files' Viewed boxes, as you ticked them on GitHub
  setViewed: (path: string, viewed: boolean, id: string) => Promise<unknown>
  read: (path: string, base?: boolean, uncommitted?: boolean) => Promise<FileContent> // base: as it was where the changes start (an image; uncommitted: HEAD's)
  coverage?: (paths: string[]) => Promise<Coverage | null> // F24: the workspace's LCOV report for these files; null: none
  lock?: (path: string, manifest: boolean, uncommitted?: boolean) => Promise<LockDiff | undefined> // F19: a changed lock file as packages; manifest: its package.json… is among the changes
  prFile: (path: string, head?: string) => Promise<FileContent> // as the PR's head commit has it (the PR's diff's expand arrows; head: that diff's own, U2)
  agents: { id: string; name: string }[] // the workspace's live agent tabs, the one to send to first
  threads: () => Promise<Thread[]>
  canvas?: CanvasApi // #8: its canvas's frames (the daemon's canvas.ts), while it has some
  issue?: { bots?: { id: string; name: string }[]; toBot?: (id: string, text: string) => void /* C61 */; runs?: FlowView[] /* W120: the workflow runs for it, or for its pull request, the newest first */; openRun?: (id: string) => void; view: () => Promise<IssueView>; comment: (body: string) => Promise<unknown> } // #1: the issue (or PR) it was started from (the daemon's pr.ts issueView), a comment as you
  drafts?: DraftsAt // F102: its agent's drafts of replies (ThreadDrafts.tsx)
  threadReply?: (thread: string, body: string) => Promise<unknown> // a reply on a review thread, as you (prThreadReply)
  threadResolve?: (thread: string, resolved: boolean, body?: string) => Promise<unknown> // resolve or unresolve one, a reply first when given
  apply: (path: string, edits: Suggestion[], then?: () => void, said?: string) => Promise<unknown> // said: its toast's words (U5's Edit this line);  Review's suggestions put in the file, Undo in the toast; then: after it and after its Undo
  comment: (c: { path: string; line: number; startLine?: number; side: 'LEFT' | 'RIGHT'; body: string }) => Promise<unknown> // on the PR, at a diff line, or a range from startLine
  promptBlame?: (path: string, hunk: string, tab: string) => Promise<{ quote?: string }> // a hunk header's Prompt? (Laki AI on): the sentence of yours that asked for it (the daemon's promptBlame)
  toAgent: (text: string, line?: boolean, tab?: string) => Promise<unknown> // to the workspace's agent (tab: that one), when its turn ends; line: a comment on a line (an achievement)
  saveImage: (base64png: string) => Promise<string> // its path, for a prompt
  proofShot?: (turn: number, png: string) => Promise<unknown> // the Proof card's picture of a checked turn (verify.ts proofShot)
  toPrompt: (text: string) => Promise<unknown> // into the workspace's agent's prompt, no Enter: the user finishes it
  sourceGuess?: (words: string[]) => Promise<string[]> // F5: the worktree's files a picked element likely comes from (one or two, or none)
  sim: <T = unknown>(p: ParamsOf<'sim'>) => Promise<T> // the Simulator tab's: the daemon's sim
  setup?: () => void // Settings › Simulators: what a simulator needs on this Mac, the devices to start
  float?: (device: string) => void // the Simulator tab's device in a window of its own (Electron's)
  floated?: string[] // the devices in windows of their own: the tab says so instead of a second screen
  unfloat?: (device: string) => void // one back from its window
  menu: (e: MouseEvent, path: string, dir: boolean) => void // right click on a file or folder: Open in…
  fileItems?: (path: string) => MenuItem[] // that menu's items for a file, in another menu (the full review's right click)
  look?: (path: string, storage?: boolean) => void // U14: Space on a file's row, macOS's Quick Look (storage: an artifact); none: no local file (SSH, cloud) or off a Mac
  drag?: (path: string, storage?: boolean) => void // C10: a file's row dragged out to Finder or any app (main's drag-out); none: no local file (SSH, cloud) or a phone
  page?: (path: string) => void // View as page: an HTML file of the worktree, as it is now, in the app's sandboxed viewer; none: no local file
  web?: (path: string, at: 'base' | 'branch', line?: number) => void // the file's page on origin's site (the daemon's fileWeb), in the browser
  // Changes › Here's Revert: a hunk (lines: indexes into its body, none: all of it) or a whole file back to the base,
  // then a toast whose Undo is redo; then: after the revert and after its Undo (a refresh)
  undoHunk: (path: string, hunk: string, lines?: number[], then?: () => void, uncommitted?: boolean) => Promise<boolean> // false: you said no; uncommitted: back to HEAD (Uncommitted's hunks)
  undoFile: (path: string, then?: () => void, uncommitted?: boolean) => Promise<boolean>
  redo: (id: string) => Promise<unknown>
  // the workspace's Artifacts (its storage folder) as Files' other root: list, show one in the app, open it in its app,
  // its right click (Finder, copy path); none: no storage folder yet
  artifacts?: { files: () => Promise<FileList>; preview: (path: string) => void; open: (path: string) => void; menu: (e: MouseEvent, path: string) => void }
}
export type FilesRoot = 'ws' | 'artifacts'

// a PR's node id and each file's viewerViewedState: VIEWED, UNVIEWED, DISMISSED (viewed, then changed by a commit)
export type PRFiles = { id: string; files: Record<string, string> }

export const PANEL_WIDTH = 340
const TABS: { id: PanelTab; label: string; icon: IconName }[] = [
  { id: 'info', label: 'Info', icon: 'info' },
  { id: 'files', label: 'Files', icon: 'file' },
  { id: 'changes', label: 'Changes', icon: 'changes' },
  { id: 'commits', label: 'Commits', icon: 'gitCommit' },
  { id: 'issue', label: 'Issue', icon: 'ticket' },
  { id: 'canvas', label: 'Canvas', icon: 'layout' },
  { id: 'review', label: 'PR comments', icon: 'review' },
  { id: 'preview', label: 'Preview', icon: 'globe' },
  { id: 'device', label: 'Simulator', icon: 'phone' },
  { id: 'side', label: 'Side chat', icon: 'messages' },
]

type Node = { name: string; path: string; dir: boolean }

// each folder's entries, folders first; a path ending in / is an empty folder
function tree(files: string[]) {
  const kids = new Map<string, Node[]>([['', []]])
  for (const f of files) {
    const parts = f.split('/')
    let parent = ''
    for (let i = 0; i < parts.length && parts[i]; i++) {
      const path = parent ? `${parent}/${parts[i]}` : parts[i]
      const dir = i < parts.length - 1
      if (!dir || !kids.has(path)) kids.get(parent)!.push({ name: parts[i], path, dir })
      if (dir && !kids.has(path)) kids.set(path, [])
      parent = path
    }
  }
  for (const l of kids.values()) l.sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name))
  return kids
}

const ST: Record<string, string> = { M: 'modified', A: 'new', D: 'deleted', R: 'renamed', '?': 'new' }

// root: the worktree's files, or its Artifacts (read-only here: no new files; a double click opens one in its app)
function Files({ api, ws, root, onRoot }: { api: PanelApi; ws: string; root: FilesRoot; onRoot: (r: FilesRoot) => void }) {
  const art = root === 'artifacts' ? api.artifacts : undefined
  // Show ignored files (kept; ⌘K's too, by the laki-ignored event): what git ignores, dimmed
  const [ign, setIgn] = useState(() => load('laki.filesIgnored', false))
  useEffect(() => {
    const f = () => setIgn(load('laki.filesIgnored', false))
    window.addEventListener('laki-ignored', f)
    window.addEventListener('storage', f) // another window's (the floated side panel's, or the app's)
    return () => (window.removeEventListener('laki-ignored', f), window.removeEventListener('storage', f))
  }, [])
  const showIgn = !art && ign
  const [d, err, reload] = useLoad(art?.files ?? (() => api.files(showIgn ? { ignored: true } : undefined)), `${ws}:${art ? 'art' : 'ws'}:${showIgn}`, 8000)
  const [under, setUnder] = useState<Record<string, string[]>>({}) // ignored folders opened: their entries (git lists none)
  useEffect(() => setUnder({}), [ws, !!art, showIgn])
  const ignored = useMemo(() => new Set(d?.ignored ?? []), [d])
  const isIgn = (p: string) => {
    for (let x = p; x; x = parentOf(x)) if (ignored.has(x) || ignored.has(`${x}/`)) return true
    return false
  }
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<Set<string>>(new Set())
  const [sel, setSel] = useState('')
  const [made, setMade] = useState<string[]>([]) // folders made here: git lists no empty ones
  const [making, setMaking] = useState<{ dir: boolean } | null>(null)
  const [name, setName] = useState('')
  const [makeErr, setMakeErr] = useState('')
  useEffect(() => {
    setOpen(new Set())
    setSel('')
    setMade([])
  }, [ws, !!art])
  const preview = (f: string) => (art ? art.preview(f) : api.preview(f))
  const look = (f: string) => api.look && (() => (setSel(f), api.look!(f, !!art)))
  const drag = (f: string) => (api.drag ? { draggable: true, onDragStart: (e: React.DragEvent) => (e.preventDefault(), api.drag!(f, !!art)) } : {}) // C10: to Finder or any app
  const menu = (e: MouseEvent, f: string, dir: boolean) => (art ? art.menu(e, f) : api.menu(e, f, dir))
  const kids = useMemo(() => tree([...(d?.files ?? []), ...(d?.ignored ?? []), ...Object.values(under).flat(), ...made.map(m => `${m}/`)]), [d, made, under])
  const changed = d?.changed ?? {}
  const changedDirs = useMemo(() => {
    const s = new Set<string>()
    for (const p of Object.keys(d?.changed ?? {})) for (let x = parentOf(p); x; x = parentOf(x)) s.add(x)
    return s
  }, [d])
  const folder = kids.has(sel) ? sel : parentOf(sel) // where new files go
  const toggle = (p: string) => {
    // an ignored folder's entries as it first opens (node_modules: none listed until then)
    if (!open.has(p) && !kids.get(p)?.length && !(p in under) && isIgn(p)) void api.files({ under: p }).then(r => setUnder(u => ({ ...u, [p]: r.files })), () => setUnder(u => ({ ...u, [p]: [] })))
    setOpen(o => (o.has(p) ? (o.delete(p), new Set(o)) : new Set(o.add(p))))
  }
  // p's folders open
  const reveal = (p: string) =>
    setOpen(o => {
      const n = new Set(o)
      for (let x = parentOf(p); x; x = parentOf(x)) n.add(x)
      return n
    })
  const make = async () => {
    const path = [folder, name.trim().replace(/^\/+|\/+$/g, '')].filter(Boolean).join('/')
    if (!name.trim()) return setMaking(null)
    try {
      const p = await api.newFile(path, making!.dir)
      if (making!.dir) setMade(m => [...m, p])
      reveal(`${p}/x`)
      setSel(p)
      setMaking(null)
      reload()
      if (!making!.dir) api.openFile(p)
    } catch (e) {
      setMakeErr((e as Error).message ?? String(e))
    }
  }
  const startMaking = (dir: boolean) => (setMaking({ dir }), setName(''), setMakeErr(''))

  const rows: { n: Node; depth: number }[] = []
  const walk = (p: string, depth: number) => {
    for (const n of kids.get(p) ?? []) {
      rows.push({ n, depth })
      if (n.dir && open.has(n.path)) walk(n.path, depth + 1)
    }
  }
  const query = q.trim()
  const { found, total } = useMemo(() => (query ? searchFiles(query, d?.files ?? [], (d?.ignored ?? []).filter(f => !f.endsWith('/'))) : { found: [], total: 0 }), [d, query])
  const go = (f: string) => (setSel(f), preview(f))
  if (!query) walk('', 0)
  // U183: a tree's keys (treeKeys.ts). The tab stop: the picked row, or the nearest folder of it still there, else the first;
  // a focused row that has gone (the list read again) leaves the focus there too
  const inTree = new Set(query ? found.map(f => f.path) : rows.map(r => r.n.path))
  const near = (p: string) => {
    for (let x = p; x; x = parentOf(x)) if (inTree.has(x)) return x
  }
  const stop = near(sel) ?? inTree.values().next().value
  const body = useRef<HTMLDivElement>(null)
  const focused = useRef('')
  const rowAt = (p?: string) => (p === undefined ? null : body.current?.querySelector<HTMLElement>(`[data-path="${CSS.escape(p)}"]`))
  useLayoutEffect(() => {
    if (focused.current && !inTree.has(focused.current) && (document.activeElement === document.body || !document.activeElement)) rowAt(near(focused.current) ?? stop)?.focus()
  })
  const item = (p: string, level: number, open?: boolean) => ({ 'data-path': p, tabIndex: p === stop ? 0 : -1, 'aria-level': level, 'aria-selected': p === sel, 'aria-expanded': open })
  const dot = (p: string, dir: boolean) =>
    dir ? changedDirs.has(p) && <span className="sp-dot" /> : changed[p] && <span className={`sp-dot st-${changed[p]}`} data-tip={ST[changed[p]]} />
  return (
    <>
      {api.artifacts && (
        <div className="seg sp-roots" role="tablist">
          <button role="tab" aria-selected={!art} className={art ? '' : 'on'} onClick={() => onRoot('ws')}>
            Workspace
          </button>
          <button role="tab" aria-selected={!!art} className={art ? 'on' : ''} data-tip="What its agents keep for you ($LAKI_STORAGE_FOLDER)" onClick={() => onRoot('artifacts')}>
            Artifacts
          </button>
        </div>
      )}
      <div className="sp-tools">
        <Icon name="search" />
        <input value={q} placeholder={art ? 'Search artifacts' : 'Search files'} spellCheck={false} onChange={e => setQ(e.target.value)} onKeyDown={e => {
          if (e.key === 'Escape') e.stopPropagation(), setQ('')
          else if (found.length && !e.nativeEvent.isComposing && e.key === 'Enter') go(found[0].path)
          else if (found.length && e.key === 'ArrowDown') e.preventDefault(), e.currentTarget.closest('.sp-tools')!.parentElement!.querySelector<HTMLElement>('.sp-tree .sp-row')?.focus()
        }} />
        {!art && <IconButton icon="filePlus" title={`New file in ${folder || 'the root'}`} onClick={() => startMaking(false)} />}
        {!art && <IconButton icon="folderPlus" title={`New folder in ${folder || 'the root'}`} onClick={() => startMaking(true)} />}
        {!art && <IconButton icon="eye" on={ign} title={ign ? 'Hide ignored files' : 'Show ignored files: what git ignores (.env, build output, logs), dimmed'} onClick={() => (keep('laki.filesIgnored', !ign), setIgn(!ign))} />}
        <IconButton icon="refresh" title="Refresh" onClick={reload} />
        <IconButton icon="collapse" title="Collapse all" onClick={() => setOpen(new Set())} />
      </div>
      {making && (
        <div className="sp-make">
          <input
            autoFocus
            value={name}
            placeholder={`${making.dir ? 'folder' : 'file'} name, in ${folder || 'the root'}`}
            spellCheck={false}
            onChange={e => (setName(e.target.value), setMakeErr(''))}
            onKeyDown={e => (e.key === 'Enter' ? make() : e.key === 'Escape' && (e.stopPropagation(), setMaking(null)))}
            onBlur={() => !name.trim() && setMaking(null)}
          />
          {makeErr && <div className="warn small">{makeErr}</div>}
        </div>
      )}
      {total !== found.length && <div role="status" className="muted small pad">{found.length} of {total ?? `${found.length}+`}: type more to narrow</div>}
      <div
        className="sp-body sp-tree"
        role="tree"
        aria-label={art ? 'Artifacts' : 'Files'}
        ref={body}
        onFocus={e => (p => p !== undefined && ((focused.current = p), setSel(p)))((e.target as HTMLElement).dataset.path)}
        onBlur={e => (el => requestAnimationFrame(() => el.isConnected && !body.current?.contains(document.activeElement) && (focused.current = '')))(e.target)}
        onKeyDown={e =>
          treeKey(e, {
            space: el => (p => (kids.has(p) && !query ? el.click() : (look(p) || (() => go(p)))()))(el.dataset.path!),
            cmdEnter: el => (p => (kids.has(p) && !query ? el.click() : art ? art.open(p) : api.openFile(p)))(el.dataset.path!), // as a double click
          })}
      >
        <ScrollEdge glass />
        {err && <div className="warn small pad">{err}</div>}
        {!d && !err && <Ghosts className="pad" loading={4} />}
        {query
          ? found.map(({ path: f, hits, ign }) => (
              <div key={f} className={`sp-row ${sel === f ? 'sel' : ''} ${ign ? 'ign' : ''}`} data-tip={f} role="treeitem" {...item(f, 1)} onClick={() => go(f)} {...drag(f)} onContextMenu={e => (setSel(f), menu(e, f, false))}>
                <Icon name="file" />
                <span className="sp-name">
                  {[...f.slice(f.lastIndexOf('/') + 1)].map((c, i) => (hits.includes(f.lastIndexOf('/') + 1 + i) ? <b key={i}>{c}</b> : c))} <span className="muted">{parentOf(f)}</span>
                </span>
                {dot(f, false)}
              </div>
            ))
          : rows.map(({ n, depth }) => (
              <div
                key={n.path}
                className={`sp-row ${sel === n.path ? 'sel' : ''} ${n.dir ? '' : `ch-${changed[n.path] ?? ''}`} ${showIgn && isIgn(n.path) ? 'ign' : ''}`}
                style={{ paddingLeft: 8 + depth * 14 }}
                role="treeitem"
                {...item(n.path, depth + 1, n.dir ? open.has(n.path) : undefined)}
                onClick={e => (setSel(n.path), n.dir ? toggle(n.path) : e.detail < 2 && preview(n.path))} // a double-click's second opens the editor
                {...(!n.dir && drag(n.path))}
                onDoubleClick={() => !n.dir && (art ? art.open(n.path) : api.openFile(n.path))}
                onContextMenu={e => (setSel(n.path), menu(e, n.path, n.dir))}
              >
                <span className="sp-chev">{n.dir && <Icon name={open.has(n.path) ? 'chevron' : 'chevronRight'} />}</span>
                <span className="sp-name">{n.name}</span>
                {dot(n.path, n.dir)}
              </div>
            ))}
        {query && !found.length && <div className="muted small pad">No file matches.</div>}
        {art && d && !d.files.length && !query && <div className="muted small pad">Nothing kept yet: its agents save files and links here.</div>}
        {d?.cut && <div className="muted small pad">Showing the first 50,000 files.</div>}
      </div>
    </>
  )
}

// scope (Diff.tsx useScope): the branch's, only what isn't committed (a worktree's), or the PR's diff (gh pr diff)
// instead of the workspace's, first for a workspace that only links its PR
function ChangesTab({ api: wsApi, ws, project, pr, linked, empty, worktree, turn, reviewed, stat, onOpen }: { api: PanelApi; ws: string; project?: string; pr?: { number: number; url: string; forge?: 'gitlab' }; linked?: boolean; empty?: boolean; worktree: boolean; reviewed?: number; stat?: string; turn?: boolean; onOpen: (url: string) => void }) {
  const [scope, setScope] = useScope('laki.changesScope', !!pr && pr.forge !== 'gitlab', !!linked, worktree, turn, empty)
  // R11: Since I reviewed's count: asked as the mark or the workspace's files move, only while there's a mark
  const [arts, setArts] = useState(false) // its PR's GitHub artifacts instead of the diff (PrArtifacts.tsx)
  const [since, setSince] = useState(0)
  useEffect(() => {
    let on = true
    if (!reviewed || !wsApi.sinceChanges) setSince(0)
    else void wsApi.sinceChanges().then(d => on && setSince(d.files.length), () => on && setSince(0))
    return () => void (on = false)
  }, [ws, reviewed, stat])
  useEffect(() => void (scope === 'since' && !reviewed && setScope('branch')), [reviewed]) // its mark gone
  useEffect(() => {
    const f = (e: Event) => ((turnNext.on = false), setScope((e as CustomEvent<Scope>).detail)) // the Reader's card's Review: This turn
    window.addEventListener('laki-scope', f)
    return () => window.removeEventListener('laki-scope', f)
  }, [])
  const inTurn = scope === 'turn'
  // F1: which turn This turn shows: the last one (unset), or a kept one picked here or from the strip under a tab
  const [turnN, setTurnN] = useState<number | undefined>(() => (n => ((turnNext.n = undefined), n))(turnNext.n))
  const [turns, setTurns] = useState<TurnKept[]>([])
  useEffect(() => {
    const f = (e: Event) => ((turnNext.n = undefined), setTurnN((e as CustomEvent<number>).detail))
    window.addEventListener('laki-turn', f)
    return () => window.removeEventListener('laki-turn', f)
  }, [])
  const wsWas = useRef(ws)
  useEffect(() => void (wsWas.current !== ws && ((wsWas.current = ws), setTurnN(undefined))), [ws]) // another workspace's: not on mount, which may come with the strip's pick
  useEffect(() => {
    let on = true
    if (inTurn) void wsApi.turns?.().then(l => on && setTurns(l), () => {})
    return () => void (on = false)
  }, [ws, inTurn, turnN])
  // Since: Branch narrowed to what changed after one of its commits (picked from the branch's own, newest first); never
  // kept, and another workspace or scope drops it. ponytail: read only as Since I reviewed is (a Revert would be to that
  // commit), and Changes only: the Review tab keeps Branch, Uncommitted and the PR
  const [from, setFrom] = useState<{ sha: string; short: string } | null>(null)
  useEffect(() => setFrom(null), [ws, scope])
  const after = scope === 'branch' && wsApi.commitChanges ? from : null
  const all = scope === 'pr' || inTurn || scope === 'since' || !!after // read only: nothing to revert against the worktree (the card's Undo undoes a turn)
  const hs = useHideSpace(project) // Hide whitespace: kept for the project, Review's too; not the PR's (gh's diff)
  const noSpace = hs.on && scope !== 'pr' && !!wsApi.noSpaceOk
  const api = scope === 'pr' ? { ...wsApi, page: undefined } : atHead(spaceless(wsApi, noSpace), scope === 'uncommitted') // its reads and reverts against HEAD; a PR's files may not be this worktree's: no View as page
  const [d, err, reload] = useLoad<Changes>(inTurn ? () => api.turnChanges(turnN) : after ? () => api.commitChanges!(after.sha) : scope === 'since' && api.sinceChanges ? () => api.sinceChanges!() : scope === 'pr' ? api.prChanges : was => api.changes(undefined, undefined, undefined, was?.sig ?? ''), `${ws}#${scope}#${inTurn ? (turnN ?? '') : (after?.sha ?? '')}#${noSpace ? 'w' : ''}`, scope === 'pr' ? 60000 : 8000) // gh's: once a minute
  const [open, setOpen] = useState<Set<string>>(new Set())
  const lb = useLineBox(wsApi) // the line being commented on, as it was
  const at = lb.at
  useEffect(() => (setOpen(new Set()), lb.close()), [ws, scope])
  const byFile = useMemo(() => diffByFile(d?.diff ?? ''), [d])
  const moved = useMemo(() => movedIn(byFile, d?.files), [byFile])
  const goMoved = (m: Moved) => {
    setOpen(o => new Set([...o, m.file]))
    const look = (k: number) => setTimeout(() => (el => (el ? el.scrollIntoView({ block: 'center' }) : k < 8 && (openRows(findAt.current?.querySelector(`[data-path="${CSS.escape(m.file)}"]`)?.closest('.sp-change'), m.to ? 'new' : 'old', m.line), look(k + 1))))(findAt.current?.querySelector(`[data-moved="${m.id}${m.to ? 'new' : 'old'}"]`)), 60) // its file opening
    look(0)
  }
  const rv = useRevert(api, byFile, all, reload, `${ws}#${scope}#${after?.sha ?? ''}`, noSpace)
  const findAt = useRef<HTMLDivElement>(null) // ⌘F's bar and what it searches (Diff.tsx DiffFind)
  const [menu, openMenu] = useMenu()
  const sinceMenu = (e: MouseEvent) => {
    const at = (e.currentTarget as HTMLElement).getBoundingClientRect() // the list comes after the click
    void wsApi.commits().then(
      c =>
        openMenu(at, [
          ...(c.commits.length > 8 ? [{ filter: 'Type to filter…' } as MenuItem] : []),
          { head: 'Show what changed since' },
          { label: `${c.base ?? 'Base'} (all changes)`, icon: 'gitBranch', hint: after ? undefined : ON, run: () => setFrom(null) },
          ...c.commits.map(x => ({ label: x.subject || x.short, icon: 'gitCommit', sub: [x.short, ago(x.at), (n => n && `Head of ${n}`)(wsApi.prHeadOf?.(x.sha))].filter(Boolean).join(' · '), hint: after?.sha === x.sha ? ON : undefined, run: () => setFrom({ sha: x.sha, short: x.short }) }) as MenuItem),
        ]),
      e => setBaseErr((e as Error).message), // git's failure (its base gone), as the Commits tab says it
    )
  }
  // Change base: another branch to compare with (its own deleted, or the wrong one), local or origin's; a PR keeps its own
  const [baseErr, setBaseErr] = useState('')
  const pickBase = (b: string) => (setBaseErr(''), void api.setBase?.(b).then(reload, e => setBaseErr((e as Error).message)))
  const baseMenu = (e: MouseEvent) => {
    const at = (e.currentTarget as HTMLElement).getBoundingClientRect() // the list comes after the click
    void api.bases?.().then(
      b =>
        openMenu(at, [
          ...(b.local.length + b.remote.length > 8 ? [{ filter: 'Type to filter…' } as MenuItem] : []),
          { head: `Compare with${b.gone ? ` (${b.base} isn't here any more)` : ''}` },
          ...[...b.local, ...b.remote].map(x => ({ label: x, icon: 'gitBranch', mono: true, hint: x === b.base ? ON : undefined, run: () => pickBase(x) }) as MenuItem),
          { label: 'Another branch by name…', icon: 'pencil', foot: true, sub: pr ? `${prName(pr)} keeps its own base on ${forgeName(pr)}` : undefined, run: () => void askText('Compare with which branch?', { placeholder: 'release/2.0', ok: 'Change base' }).then(x => x?.trim() && pickBase(x.trim())) },
        ]),
      e2 => setBaseErr((e2 as Error).message),
    )
  }
  const canBase = !!api.setBase && worktree && scope === 'branch'
  const baseGone = canBase && d?.from === 'HEAD' // its merge base with the base wasn't found: deleted, or no history in common
  const fileMenu = (e: MouseEvent, path: string) => (m => m.length && openMenu(e, m))([...webItems(api, path, d?.base ?? '', undefined), ...(all ? [] : [{ label: 'Revert this file…', icon: 'undo', danger: true, run: () => rv.revertFile(path) } as MenuItem])])
  // a click (not a drag that selects text) on a line opens its comment box
  const pick = (path: string, l: DiffLine, e: MouseEvent) => {
    if (rv.onPick(path, l, e)) return
    if ((l.old ?? l.new) !== undefined && !window.getSelection()?.toString()) lb.toggle(path, l)
  }
  // where the box goes after a refresh: under its line, else (the line changed) at the end of the file's diff
  const boxAt = (path: string, lines: DiffLine[]) => {
    if (at?.path !== path) return undefined
    return lines.find(l => sameLine(l, at.line)) ?? lines.at(-1)
  }
  const toggle = (p: string) => setOpen(o => (o.has(p) ? (o.delete(p), new Set(o)) : new Set(o.add(p))))
  const sp = useSplit() // side by side, as GitHub's split view; the last one picked, one column under 900px (T18)
  const split = sp.split
  const ip = useInPaths(project, wsApi.paths, d?.files ?? []) // F6: the project's own folders first, Review's too
  const ours = (d?.files ?? []).filter(ip.keep)
  const ht = useHideTests(project, ours) // Hide tests: kept for the project, Review's too
  const files = ours.filter(ht.keep)
  const gn = useGenerated(files) // generated files: out of Expand all; Show generated opens them
  useEffect(() => setOpen(o => new Set(gn.all ? [...o, ...gn.gens] : [...o].filter(p => !gn.gens.has(p)))), [gn.all])
  // expand arrows (the full review's): the worktree's file, or the PR head's for the PR's diff
  const keys = useMemo(() => new Map([...byFile].map(([p, fd]) => [p, `${all}#${fd.hunks.join('\n')}`])), [byFile, all]) // once per diff: the arrows ask it often
  const annotsAll = useAnnots(wsApi)
  const cov = useCoverage(wsApi, d?.files, !all)
  const annots = scope === 'pr' || inTurn ? NO_ANNOTS : annotsAll // P6: on the worktree's lines: not a PR's diff or a turn's
  const rendered = useRendered() // #3: a Markdown file as it reads (MdDiff.tsx)
  const xp = useExpand(p => (all ? api.prFile(p, d?.head) : api.read(p)), p => !inTurn && !IMAGE.test(p) && !/^[AD?]/.test(files.find(f => f.path === p)?.status ?? 'A'), p => keys.get(p) ?? '') // a turn's: its files as it left them aren't read
  // Viewed, as on GitHub's Files changed: a box for each file in the PR (in both views); ticked, it folds and dims
  const vw = useGhViewed(api, ws, pr?.number)
  const viewedOf = vw.viewedOf
  const inPR = files.filter(f => viewedOf(f.path))
  const viewed = inPR.filter(f => viewedOf(f.path) === 'VIEWED').length
  const mark = (p: string, on: boolean) => (vw.mark([p], on), on && setOpen(o => (o.delete(p), new Set(o))))
  // the files by folder (text.ts fileTree), the last one picked (laki.diffTree), each folder folded with a click
  const [tree, setTree] = useState(() => localStore('laki.diffTree') === 'tree')
  const pickTree = (on: boolean) => (setTree(on), localStore('laki.diffTree', on ? 'tree' : 'list'))
  const [dirsShut, setDirsShut] = useState<Set<string>>(new Set())
  const shutDir = (d: string) => setDirsShut(o => (o.has(d) ? (o.delete(d), new Set(o)) : new Set(o.add(d))))
  // F19: a lock file opens on what changed in it (LockCard), its diff a click away
  const lockAt = (p: string) => !all && !!api.lock && lockReadable(p)
  const [rawOn, setRawOn] = useState<Set<string>>(new Set())
  const rawFlip = (p: string, on = !rawOn.has(p)) => setRawOn(o => (n => (on ? n.add(p) : n.delete(p), n))(new Set(o)))
  // U44: the file a risk line asked for, as the changes come: in this scope's, else in This turn's, which has it
  useEffect(() => {
    let t = 0
    const go = () => {
      const { path, at } = changesFile
      if (changesFile.ws !== ws || !path || !d || Date.now() - at > CHANGES_FILE_MS) return
      if (!files.some(f => f.path === path)) return void (inTurn ? setTurnN(undefined) : turn && (setTurnN(undefined), setScope('turn')))
      Object.assign(changesFile, { ws: '', path: '' })
      setDirsShut(new Set())
      setOpen(o => new Set([...o, path]))
      t = window.setTimeout(() => findAt.current?.querySelector(`[data-path="${CSS.escape(path)}"]`)?.scrollIntoView({ block: 'start' }), 80) // its folder open, and it
    }
    go()
    window.addEventListener('laki-changes-file', go)
    return () => (clearTimeout(t), window.removeEventListener('laki-changes-file', go))
  }, [ws, d, scope])
  const fileEl = (f: (typeof files)[number], depth?: number) => (
          <div key={f.path} data-path={f.path} className={`sp-change diff-file-card ${viewedOf(f.path) === 'VIEWED' ? 'viewed' : ''}`}>
            <div className="sp-row" style={depth === undefined ? undefined : { paddingLeft: 8 + depth * 12 }} {...act(() => toggle(f.path), f.status[0] !== 'D' && api.look && (() => api.look!(f.path)))} {...(f.status[0] !== 'D' && api.drag && { draggable: true, onDragStart: (e: React.DragEvent) => (e.preventDefault(), api.drag!(f.path)) })} onContextMenu={e => fileMenu(e, f.path)} data-tip={all ? `${f.path} · right click: open it on remote` : `${f.path} · right click: Revert this file, open it on remote`}>
              <span className="sp-chev">
                <Icon name={open.has(f.path) ? 'chevron' : 'chevronRight'} />
              </span>
              <span className={`st st-${f.status[0] === '?' ? 'A' : f.status[0]}`}>{f.status[0] === '?' ? 'A' : f.status[0]}</span>
              <span className="sp-name">
                {f.path.slice(f.path.lastIndexOf('/') + 1)} {depth === undefined && <span className="muted sp-dir">{parentOf(f.path)}</span>}
              </span>
              {f.status[0] !== 'D' && canPage(api, f.path) && <IconButton icon="globe" title="View as page: the file as it is in the worktree now" onClick={e => (e.stopPropagation(), api.page!(f.path))} />}
              {f.gen && <GenTag />}
              {!all && !inTurn && open.has(f.path) && <RenderedToggle path={f.path} r={rendered} />}
              {f.add !== undefined && !IMAGE.test(f.path) /* git counts no lines in an image */ && (
                <span className="mono small">
                  <span className="add">+{f.add}</span> <span className="del">−{f.del ?? 0}</span>
                </span>
              )}
              {cov.pill(f.path, byFile.get(f.path))}
              {viewedOf(f.path) && (
                <label className="sp-viewed" data-tip={viewedOf(f.path) === 'VIEWED' ? 'Viewed (on GitHub too): untick to show it again' : 'Mark viewed, as on GitHub'} onClick={e => e.stopPropagation()}>
                  <input type="checkbox" checked={viewedOf(f.path) === 'VIEWED'} onChange={e => mark(f.path, e.target.checked)} />
                </label>
              )}
            </div>
            <Fold open={open.has(f.path)}>
            {lockAt(f.path) && (
              <Suspense fallback={null}>
                <LockCard api={api} path={f.path} files={d!.files} raw={rawOn.has(f.path)} onRaw={() => rawFlip(f.path)} onNone={() => rawFlip(f.path, true)} />
              </Suspense>
            )}
            {IMAGE.test(f.path) && !all && <ImageDiff api={api} path={f.path} status={f.status} old={f.old} />}
            {spaceOnly(noSpace, byFile, f) && <SpaceOnly open={() => api.preview(f.path)} />}
            {(!IMAGE.test(f.path) || all) /* the PR's images: GitHub has them */ && !spaceOnly(noSpace, byFile, f) && (!lockAt(f.path) || rawOn.has(f.path)) && (
              <div className={`sp-diff ${split ? 'split' : ''}`}>
                {(fd => {
                  const fdx = xp.expanded(f.path, fd)
                  const box = boxAt(f.path, fdx.lines)
                  const tail = xp.expander(f.path, fd, 'down')
                  return (
                    <>
                      {lb.lost(f.path, fdx.lines)}
                      <DiffOrMd
                        moved={{ at: moved, go: goMoved }}
                        md={rendered.on(f.path) && !all && !inTurn ? { path: f.path, read: api.read, gone: f.status[0] === 'D' } : undefined}
                        fd={fdx}
                        split={split}
                        cls={l => (l.ctx ? 'dl dl-ctx' : lineClass(l, rv.picked(f.path, l))) + annotClass(annotsOn(annots, f.path, l)) + cov.cls(f.path, l)}
                        row={l => (l.ctx ? {} : { onMouseDown: rv.noSelect, onClick: e => pick(f.path, l, e) })}
                        head={l => (
                          <>
                            {l.hunk !== undefined && xp.expander(f.path, fd, l.hunk)}
                            {rv.hunkHead(f.path, l, fd.cut)}
                          </>
                        )}
                        after={l => (
                          <>
                            {rv.blameBox(f.path, l)}
                            <AnnotRows as={annotsOn(annots, f.path, l)} />
                            {lb.marks(f.path, l)}
                            {lb.box && l === box && <CommentBox {...lb.box} pr={pr?.number} api={api} fd={byFile.get(f.path)} />}
                          </>
                        )}
                      />
                      {tail && <div className="fr-more">{tail}</div>}
                    </>
                  )
                })(byFile.get(f.path) ?? NO_DIFF)}
                {f.status[0] !== 'D' && scope !== 'pr' /* this workspace's copy needn't be the PR's */ && (
                  <span className="row">
                    <button className="link small" onClick={() => api.preview(f.path)}>
                      show the file
                    </button>
                    <button className="link small" onClick={() => api.openFile(f.path)}>
                      open in the editor
                    </button>
                  </span>
                )}
              </div>
            )}
            </Fold>
          </div>
  )
  if (arts && pr) return <Suspense fallback={null}><PrArtifacts ws={ws} onBack={() => setArts(false)} onOpen={onOpen} draft={wsApi.artDraft} /></Suspense>
  return (
    <>
      <div className="sp-tools" ref={sp.room}>
        <ScopeSeg scope={scope} onScope={setScope} pr={pr} worktree={worktree} turn={turn} since={since} />
        {scope === 'branch' && worktree && wsApi.commitChanges && (
          <button className={`small sp-since ${after ? 'on' : ''}`} aria-haspopup="menu" data-tip="Only what changed after a commit of this branch: what an agent did since you last looked, or your layer of a stack" onClick={sinceMenu}>
            Since{after ? ` ${after.short}` : ''} ▾
          </button>
        )}
        {inTurn && turns.length > 0 && (
          <select className="sp-turn-pick small" aria-label="Which turn" value={turnN ?? ''} onChange={e => setTurnN(e.target.value ? Number(e.target.value) : undefined)}>
            <option value="">Last turn</option>
            {[...turns].reverse().map(t => (
              <option key={t.n} value={t.n}>
                #{t.n} {t.name}: {(t.prompt ?? '').slice(0, 60)}
              </option>
            ))}
          </select>
        )}
        {(sum => (
          <span className="sp-sum muted small grow" data-tip={sum && files.length ? `${sum} · click a line to comment` : undefined}>
            {sum || (err ? '' : 'Loading…')}
            {sum && files.length > 0 && <span className="sp-sum-more"> · click a line to comment</span>}
          </span>
        ))(d && !err ? `${files.length} file${files.length === 1 ? '' : 's'}${inTurn ? ` · ${d.base}` : all ? '' : scope === 'uncommitted' ? ' not committed' : canBase ? ' changed vs' : ` changed vs ${d.base}`}` : '')}
        {canBase && d && !err && (
          <button type="button" className={`link small mono sp-base ${baseGone ? 'warn' : ''}`} data-tip="Change base: compare with another branch (the worktree and its branch stay)" onClick={baseMenu}>
            {d.base}
          </button>
        )}
        {inPR.length > 0 && (
          <span className={`sp-viewed-n ${viewed === inPR.length ? 'all' : ''}`} data-tip={`Files you've marked viewed on GitHub, of the ${inPR.length} here in PR #${pr!.number}`}>
            {viewed}/{inPR.length}
            <span className="sp-viewed-w"> viewed</span>
          </span>
        )}
        <HideTests h={ht} />
        <ShowGenerated g={gn} />
        {files.length > 1 && <IconButton icon={tree ? 'list' : 'tree'} title={tree ? 'A list: every file with its folder' : 'A tree: the files by folder'} on={tree} onClick={() => pickTree(!tree)} />}
        {scope !== 'pr' && wsApi.noSpaceOk && <HideSpace h={hs} />}
        <SplitToggle s={sp} />
        {pr && pr.forge !== 'gitlab' && (
          <button type="button" className="small" data-tip="The reports GitHub keeps on its head commit: an audit, a test summary" onClick={() => setArts(true)}>
            Artifacts
          </button>
        )}
        {pr && <IconButton icon="github" title="Files changed, on GitHub" onClick={() => onOpen(`${pr.url}/files`)} />}
        {files.some(f => open.has(f.path)) ? <IconButton icon="collapse" title="Collapse all" onClick={() => setOpen(new Set())} /> : <IconButton icon="expand" title={viewed ? 'Expand all but the viewed ones' : 'Expand all'} onClick={() => setOpen(new Set(files.filter(f => viewedOf(f.path) !== 'VIEWED' && !gn.folds(f.path)).map(f => f.path)))} />}
        <IconButton icon="refresh" title="Refresh" onClick={reload} />
      </div>
      <div className="sp-body" ref={findAt} data-find>
        <DiffFind at={findAt} unfold={w => setOpen(o => (n => (n.size === o.size ? o : n))(new Set([...o, ...[...byFile].filter(([, fd]) => fd.hunks.some(h => h.toLowerCase().includes(w))).map(([p]) => p)])))} />
        {err && <div className="warn small pad">{err}</div>}
        {baseErr && <div className="warn small pad">{baseErr}</div>}
        {baseGone && !baseErr && (
          <div className="warn small pad">
            Can't compare with {d?.base}: it isn't here any more, or shares no history with this branch. Showing what isn't committed.{' '}
            <button type="button" className="link small" onClick={baseMenu}>
              Change base…
            </button>
          </div>
        )}
        {vw.err && <div className="warn small pad">{vw.err}</div>}
        <OutsideLine h={ip} />
        <OnlyTests h={ht} />
        {d && !files.length && !ip.all && !ht.all && <div className="muted small pad">{inTurn ? 'That turn changed nothing.' : all ? `${prName(pr!)} changes nothing.` : scope === 'uncommitted' ? 'Nothing uncommitted: every change is in a commit. Branch shows them.' : `No changes: the branch is where ${d.base} is, and nothing is uncommitted.`}{!all && pr && pr.forge !== 'gitlab' ? ` ${prName(pr)} above shows the PR's.` : ''}</div>}
        {tree
          ? fileTree(files, dirsShut).map(r =>
              'dir' in r ? (
                <div key={`dir:${r.dir}`} className="sp-row sp-dir" style={{ paddingLeft: 8 + r.depth * 12 }} {...act(() => shutDir(r.dir))} data-tip={`${r.dir}: ${r.n} file${r.n === 1 ? '' : 's'}`}>
                  <span className="sp-chev">
                    <Icon name={dirsShut.has(r.dir) ? 'chevronRight' : 'chevron'} />
                  </span>
                  <Icon name={dirsShut.has(r.dir) ? 'folder' : 'folderOpen'} />
                  <span className="sp-name">{r.name}</span>
                  <span className="muted small">{r.n}</span>
                </div>
              ) : (
                fileEl(r.file, r.depth)
              ),
            )
          : files.map(f => fileEl(f))}
        {rv.bar}
      </div>
      <ChangeMap at={findAt} />
      {menu}
    </>
  )
}

// Commits: what this workspace's branch adds over its base (a folder's own: what no remote has), newest first, each
// pushed (on a remote) or not; a click shows that commit's changes, read only, ← back to the list
function CommitsTab({ api }: { api: PanelApi }) {
  const [d, err, reload] = useLoad(api.commits, 'commits', 10000)
  const [at, setAt] = useState<Commit | null>(null)
  if (at) return <CommitView api={api} c={at} onBack={() => setAt(null)} />
  const list = d?.commits ?? []
  const out = list.filter(c => !c.pushed).length
  return (
    <>
      <div className="sp-tools">
        <span className="sp-sum muted small grow">{d ? `${list.length}${d.more ? '+' : ''} commit${list.length === 1 ? '' : 's'} ${d.base ? `over ${d.base}` : 'no remote has'}${out ? ` · ${out} not pushed` : list.length ? ' · all pushed' : ''}` : err ? '' : 'Loading…'}</span>
        <IconButton icon="refresh" title="Refresh" onClick={reload} />
      </div>
      <div className="sp-body sp-commits">
        <ScrollEdge glass />
        {err && <div className="warn small pad">{err}</div>}
        {d && !list.length && <div className="muted small pad">{d.base ? `No commits over ${d.base} yet: Changes shows what isn't committed.` : 'Every commit here is on a remote.'}</div>}
        {list.map(c => (
          <div key={c.sha} className="sp-row sp-commit" {...act(() => setAt(c))} data-tip={`${c.subject} · ${c.author}, ${new Date(c.at).toLocaleString()} · ${c.pushed ? 'pushed' : 'not pushed yet'}`}>
            <span className={`sp-pushed ${c.pushed ? 'on' : ''}`} aria-label={c.pushed ? 'pushed' : 'not pushed'}>
              <Icon name={c.pushed ? 'cloud' : 'upload'} size={12} />
            </span>
            <span className="sp-name">{c.subject}</span>
            <span className="mono small muted">{c.short}</span>
            <span className="muted small sp-ago">{ago(c.at)}</span>
          </div>
        ))}
      </div>
    </>
  )
}
function CommitView({ api, c, onBack }: { api: PanelApi; c: Commit; onBack: () => void }) {
  const [d, err] = useLoad(() => api.commitDiff(c.sha), c.sha, 3600e3) // a commit doesn't change
  const byFile = useMemo(() => diffByFile(d?.diff ?? ''), [d])
  const files = d?.files ?? []
  const [shut, setShut] = useState<Set<string>>(new Set())
  const split = localStore('laki.diffSplit') === 'split'
  const toggle = (p: string) => setShut(o => (o.has(p) ? (o.delete(p), new Set(o)) : new Set(o.add(p))))
  const scroller = useRef<HTMLDivElement>(null)
  return (
    <>
      <div className="sp-tools">
        <IconButton icon="arrowLeft" title="Back to the commits" onClick={onBack} />
        <span className="sp-sum small grow" data-tip={`${c.subject} · ${c.author}`}>
          <span className="mono muted">{c.short}</span> {c.subject}
        </span>
        <span className={`tag ${c.pushed ? '' : 'warn'}`}>{c.pushed ? 'pushed' : 'not pushed'}</span>
      </div>
      <div className="sp-body" ref={scroller}>
        {err && <div className="warn small pad">{err}</div>}
        {!d && !err && <Ghosts className="pad" loading={4} />}
        {d && !files.length && <div className="muted small pad">This commit changes no file's text.</div>}
        {files.map((f, i) => (
          <div key={f.path} className="sp-change">
            <div className="sp-row" {...act(() => toggle(f.path))} data-tip={f.path}>
              <span className="sp-chev">
                <Icon name={shut.has(f.path) ? 'chevronRight' : 'chevron'} />
              </span>
              <span className={`st st-${f.status[0]}`}>{f.status[0]}</span>
              <span className="sp-name">
                {f.path.slice(f.path.lastIndexOf('/') + 1)} <span className="muted">{parentOf(f.path)}</span>
              </span>
              <span className="mono small">
                <span className="add">+{f.add ?? 0}</span> <span className="del">−{f.del ?? 0}</span>
              </span>
            </div>
            {!shut.has(f.path) && (
              <Near root={scroller} lines={(byFile.get(f.path) ?? NO_DIFF).lines.length} first={i < 3}>
                {() => (
                  <div className={`sp-diff ${split ? 'split' : ''}`}>
                    <DiffRows fd={byFile.get(f.path) ?? NO_DIFF} split={split} cls={l => lineClass(l)} row={() => ({})} head={l => l.text} />
                  </div>
                )}
              </Near>
            )}
          </div>
        ))}
      </div>
    </>
  )
}

function ReviewTab(p: { w: WsInfo; api: PanelApi; onOpen: (url: string) => void; onToggle: (k: AutoKey, v: boolean) => void; onFix: (what: FixAsk) => void; onLog?: (c: Check) => void; onAct: (act: PRAct, method?: MergeMethod, check?: string) => void; onLabel?: LabelApi }) {
  const pr = p.w.pr
  const [threads, err, reload] = useLoad(p.api.threads, `${p.w.id}#${pr?.number ?? ''}`, 60000)
  const said = (threads ?? []).filter(t => t.comments.length)
  const open = said.filter(t => !t.resolved)
  const resolved = said.filter(t => t.resolved)
  const props = useSuggestions(p.api, open, p.w.id, threads)
  return (
    <div className="sp-body info-body">
      <PRSection w={p.w} threads={threads ? open.length : err ? undefined : 0} onOpen={p.onOpen} onToggle={p.onToggle} onFix={p.onFix} onLog={p.onLog} onAct={p.onAct} onLabel={p.onLabel} />
      {pr && (
        <section>
          <h3>
            <Icon name="review" /> Review comments
            {open.length > 0 && <span className="sp-count">{open.length}</span>}
            <span className="grow" />
            <IconButton icon="refresh" title="Refresh" onClick={reload} />
          </h3>
          {err && <div className="warn small">{err}</div>}
          {!threads && !err && <Ghosts loading={2} />}
          {threads && !open.length && <span className="muted small">{resolved.length ? 'No open review comments' : 'No review comments'}</span>}
          {p.api.drafts && <Suspense fallback={null}><SendDrafts threads={open} at={p.api.drafts} done={reload} /></Suspense>}
          {open.map(t => (
            <ThreadCard key={threadKey(t)} t={t} api={p.api} {...props(t)} acts={{ head: pr.head, done: reload }} />
          ))}
          {resolved.length > 0 && (
            <details className="sp-resolved">
              <summary>{resolved.length} resolved</summary>
              {resolved.map(t => (
                <ThreadCard key={threadKey(t)} t={t} api={p.api} acts={{ done: reload }} />
              ))}
            </details>
          )}
          {threads && <span className="muted small">From reviewers with write access and bots: what the agent gets.</span>}
        </section>
      )}
    </div>
  )
}

export function SidePanel(p: {
  leaving?: boolean // closed, drawn a moment more as it slides out
  w: WsInfo
  git: boolean
  tab: PanelTab
  onTab: (t: PanelTab) => void
  api: PanelApi
  width: number
  onWidth: (w: number) => void
  onClose: () => void
  onOpen: (url: string) => void
  onToggle: (k: AutoKey, v: boolean) => void
  onFix: (what: FixAsk) => void
  onLog?: (c: Check) => void // a failing check's log (Review's PR section)
  onAct: (act: PRAct, method?: MergeMethod, check?: string) => void
  onLabel?: LabelApi // the PR's labels (Review's PR section)
  root: FilesRoot // Files': the worktree, or the Artifacts
  onRoot: (r: FilesRoot) => void
  info: ReactNode // the Info tab (Info.tsx InfoTab): the workspace's facts and PR
  side?: ReactNode // Side chat (SideChat.tsx): about the workspace's agent tab, while it has one
  ext?: { id: `ext:${string}`; label: string; icon: ReactNode; body: ReactNode }[] // extensions placed in panel, a tab each after the others
  sim?: boolean // the Simulator tab (settings.simulator)
  turn?: boolean // an agent's last turn changed files: Changes' This turn
  float?: { out: boolean; go: () => void } // Move to its own window (main's panelOpen), or Back in Laki (out: this is that window)
  look?: string // Appearance's text size, font and density: a change measures the tabs again
}) {
  const tabs = TABS.filter(t => (t.id === 'device' ? p.sim : t.id === 'side' ? !!p.side : t.id === 'issue' ? !!p.api.issue : t.id === 'canvas' ? !!p.api.canvas : p.git || t.id === 'info' || t.id === 'files' || t.id === 'preview'))
  const ext = p.ext?.find(x => x.id === p.tab)
  const tab = ext || tabs.some(t => t.id === p.tab) ? p.tab : 'files'
  const [route, setRoute] = useState<{ ws: string; path: string }>() // F68: where the Preview opens, from the Canvas; gone as you leave it
  useEffect(() => void (tab !== 'preview' && setRoute(undefined)), [tab])
  // the tabs' words that don't fit go, the other tabs' first, then the open one's: how many fit depends on how many tabs
  // there are (Issue, Canvas, extensions…), not on one width; measured again as Appearance's text size, font or density
  // changes (look), once the new font has drawn (the next frame, and its file loaded: document.fonts.ready). Icons
  // that still don't fit stay clipped (the narrowest panel, every tab on)
  const strip = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = strip.current
    if (!el) return
    // past its inner edge: its last item's (not scrollWidth, which counts the underline still where the pick was)
    const over = () => (el.lastElementChild?.getBoundingClientRect().right ?? 0) > el.getBoundingClientRect().right - parseFloat(getComputedStyle(el).paddingRight) + 0.5
    const fit = (slide: boolean) => {
      const was = el.dataset.fit
      el.dataset.fit = ''
      for (const f of ['others', 'all']) if (over()) el.dataset.fit = f
      if (slide && el.dataset.fit !== was) slideAgain(el) // a resize: the pick moved with the group's size the same
    }
    fit(false) // a tab or item changed: slide.ts' own observers place the underline, sliding
    let live = true
    const raf = requestAnimationFrame(() => fit(true))
    void document.fonts?.ready.then(() => live && fit(true))
    const ro = new ResizeObserver(() => fit(true))
    ro.observe(el)
    return () => ((live = false), cancelAnimationFrame(raf), ro.disconnect())
  }, [`${tabs.map(t => t.id)}|${tab}|${p.ext?.map(x => x.label)}|${p.look}`])
  return (
    <div className="side-panel" data-leaving={p.leaving || undefined} inert={p.leaving} style={p.float?.out ? undefined : { width: p.width }}>
      {!p.float?.out && <PanelHandle onWidth={p.onWidth} init={PANEL_WIDTH} />}
      <div
        ref={strip}
        className="sp-tabs edge-blur"
        role="tablist"
        aria-label="The side panel"
        onKeyDown={e => {
          // R13: ← → between its tabs, as a tablist does
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
          const all = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')]
          const i = all.indexOf(document.activeElement as HTMLElement)
          if (i < 0) return
          e.preventDefault()
          const to = all[(i + (e.key === 'ArrowLeft' ? all.length - 1 : 1)) % all.length]
          to.focus()
          to.click()
        }}
      >
        {tabs.map(t => (
          <button key={t.id} role="tab" aria-selected={t.id === tab} aria-label={t.label} tabIndex={t.id === tab ? 0 : -1} className={t.id === tab ? 'on' : ''} data-tip={t.label} onClick={() => p.onTab(t.id)}>
            <Icon name={t.icon} /> <span className="sp-tab-label">{t.label}</span>
          </button>
        ))}
        {p.ext?.map(x => (
          <button key={x.id} role="tab" aria-selected={x.id === tab} aria-label={x.label} tabIndex={x.id === tab ? 0 : -1} className={x.id === tab ? 'on' : ''} data-tip={x.label} onClick={() => p.onTab(x.id)}>
            {x.icon} <span className="sp-tab-label">{x.label}</span>
          </button>
        ))}
        <span className="grow" />
        {p.float && <IconButton icon={p.float.out ? 'popIn' : 'popOut'} title={p.float.out ? 'Back in Laki' : 'Move to its own window'} onClick={p.float.go} />}
        {!p.float?.out && <IconButton icon="x" title={keyTip('Close', 'panel')} onClick={p.onClose} />}
      </div>
      {tab === 'info' && p.info}
      {tab === 'files' && <Files api={p.api} ws={p.w.id} root={p.api.artifacts ? p.root : 'ws'} onRoot={p.onRoot} />}
      {tab === 'changes' && <ChangesTab key={p.w.id} api={p.api} ws={p.w.id} project={p.w.project} pr={p.w.pr} linked={p.w.prLinked} empty={p.w.stat && !p.w.stat.files} worktree={p.w.kind === 'worktree'} turn={p.turn} reviewed={p.w.reviewed?.at} stat={p.w.stat ? JSON.stringify(p.w.stat) : ''} onOpen={p.onOpen} />}
      {tab === 'commits' && <CommitsTab key={p.w.id} api={p.api} />}
      {tab === 'issue' && p.api.issue && <Suspense fallback={null}><IssueTab key={p.w.id} api={p.api} issue={p.api.issue} onOpen={p.onOpen} /></Suspense>}
      {tab === 'canvas' && p.api.canvas && <Suspense fallback={null}><CanvasTab key={p.w.id} canvas={p.api.canvas} ws={p.w.id} onPreview={bridge || canFrame ? path => (setRoute({ ws: p.w.id, path }), p.onTab('preview')) : undefined} /></Suspense>}
      {tab === 'review' && <ReviewTab w={p.w} api={p.api} onOpen={p.onOpen} onToggle={p.onToggle} onFix={p.onFix} onLog={p.onLog} onAct={p.onAct} onLabel={p.onLabel} />}
      {tab === 'preview' && <PreviewTab key={p.w.id} w={p.w} api={p.api} at={route?.ws === p.w.id ? route.path : undefined} onOpen={p.onOpen} />}
      {tab === 'device' && <DeviceTab api={p.api} ws={p.w.id} />}
      {tab === 'side' && p.side}
      {ext && <div className="sp-ext">{ext.body}</div>}
    </div>
  )
}

// Simulator: a booted iOS Simulator or an Android emulator (or a phone on adb) in the panel, a frame after another while
// it shows (the daemon's sim; one asked for as the last comes, not while the window is hidden). A click is a tap, a drag
// a swipe, the box types (Enter sends it; on an empty box, Return), and so does the Mac's keyboard while the screen has
// the focus (a click on it; Esc lets go): letters, a paste, Return, Delete and the arrows, the letters typed meanwhile
// sent as one; the buttons press Home, Back, Lock…; the camera puts a screenshot's path into the agent's prompt. iOS
// input needs idb, as laki screen's. Each workspace keeps the device picked in it (two worktrees, two simulators; one
// never picked: the last picked anywhere); the window button floats one (main's simWins: ?window=sim, NewWindow.tsx'
// SimWindow, which shows that device only)
// ponytail: a few frames a second and a third of a second for a tap; a stream with live touches is the next step
type SimDevice = { id: string; name: string; os: 'ios' | 'android'; asleep?: true; waking?: true } // #6: asleep: Laki put it to sleep (the daemon's simSweep); a look wakes it
export type SimTabApi = Pick<PanelApi, 'sim' | 'setup' | 'float' | 'floated' | 'unfloat'> & { toPrompt?: PanelApi['toPrompt'] }
const SIM_PICK = 'laki.sim' // the device picked last
const SIM_PICKS = 'laki.sims' // each workspace's
const SIM_GAP = 250 // ms at least between a frame's ask and the next of its pair (two on their way)
const SIM_KEYS: Record<string, string> = { Enter: 'enter', Backspace: 'delete', ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' } // the Mac's keys, the daemon's
const SIM_KEY_WORDS: [key: string, label: string, icon: IconName, android?: boolean][] = [
  ['home', 'Home', 'home'],
  ['back', 'Back', 'back', true],
  ['apps', 'Apps', 'layers', true],
  ['lock', 'Lock', 'lock'],
]
export function DeviceTab({ api, ws, only }: { api: SimTabApi; ws?: string; only?: string /* the floating window's device */ }) {
  const [list, setList] = useState<{ devices: SimDevice[]; why: string[] } | null>(null)
  const [last, setLast] = useState(() => localStore(SIM_PICK) ?? '')
  const [picks, setPicks] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(localStore(SIM_PICKS) ?? '{}') ?? {}
    } catch {
      return {}
    }
  })
  const pick = only ?? ((ws && picks[ws]) || last)
  const [frame, setFrame] = useState('')
  const [err, setErr] = useState('') // the frames'
  const [said, setSaid] = useState('') // input's: a frame coming doesn't clear it
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false) // input on its way
  const [keys, setKeys] = useState(false) // the screen has the focus: the keyboard types into the device
  const [sent, setSent] = useState(false) // the floating window's camera: in the agent's prompt (the app's own says so with a toast)
  const [pairing, setPairing] = useState(false) // #9: Pair a phone over Wi-Fi's QR
  const pairBox = pairing && (
    <Suspense fallback={null}>
      <PairWifi sim={api.sim} onClose={() => setPairing(false)} onPaired={() => void look()} />
    </Suspense>
  )
  useEffect(() => {
    if (!sent) return
    const t = setTimeout(() => setSent(false), 3000)
    return () => clearTimeout(t)
  }, [sent])
  const img = useRef<HTMLImageElement>(null)
  const down = useRef<{ x: number; y: number } | null>(null)
  const queue = useRef<({ op: 'type'; text: string } | { op: 'key'; key: string })[]>([])
  const draining = useRef(false)
  const look = () => (setList(null), api.sim<{ devices: SimDevice[]; why: string[] }>({ op: 'list' }).then(setList, e => setList({ devices: [], why: [String(e?.message ?? e)] })))
  useEffect(() => void look(), [])
  // one started or stopped meanwhile (Settings › Simulators' Devices, Xcode, Android Studio): the list again 5 s after
  // the last came (a slow adb never piles them up)
  useEffect(() => {
    let on = true
    let t: ReturnType<typeof setTimeout>
    const again = () => (t = setTimeout(() => void (document.hidden ? Promise.resolve() : api.sim<{ devices: SimDevice[]; why: string[] }>({ op: 'list' }).then(r => on && setList(l => (JSON.stringify(l) === JSON.stringify(r) ? l : r)), () => {})).finally(() => on && again()), 5000))
    again()
    return () => ((on = false), clearTimeout(t))
  }, [])
  const dev = list?.devices.find(d => d.id === pick) ?? (only ? undefined : list?.devices[0])
  const away = !only && !!dev && !!api.floated?.includes(dev.id) // in a window of its own: one screen of it, not two
  // two frames on their way, each asking for the next as it comes (a screenshot takes longer than its trip); one is
  // shown only when it's newer than the one on screen
  useEffect(() => {
    if (!dev || away) return
    let on = true
    let asked = 0
    let shown = 0
    const timers = new Set<ReturnType<typeof setTimeout>>()
    const wakes = new Set<() => void>()
    setFrame('')
    const next = async () => {
      if (!on) return
      // back in sight: now (a hidden page's timers run once a minute after five)
      if (document.hidden) {
        const back = () => (wakes.delete(back), void next())
        wakes.add(back)
        return void document.addEventListener('visibilitychange', back, { once: true })
      }
      const at = Date.now()
      const n = ++asked
      let wait = SIM_GAP
      try {
        const r = await api.sim<{ frame: string }>({ op: 'frame', device: dev.id })
        if (on && n > shown) ((shown = n), setFrame(r.frame), setErr(''))
      } catch (e) {
        if (on && n > shown) setErr(String((e as Error)?.message ?? e))
        wait = 2000 // gone, or not ready: again in a while
      }
      if (!on) return
      const t = setTimeout(() => (timers.delete(t), void next()), Math.max(0, wait - (Date.now() - at)))
      timers.add(t)
    }
    void next()
    const second = setTimeout(() => (timers.delete(second), void next()), SIM_GAP / 2) // the second, half a gap behind
    timers.add(second)
    return () => {
      on = false
      for (const t of timers) clearTimeout(t)
      for (const w of wakes) document.removeEventListener('visibilitychange', w)
    }
  }, [dev?.id, away])
  const choose = (id: string) => {
    setLast(id)
    localStore(SIM_PICK, id)
    if (!ws) return
    const all = { ...picks, [ws]: id }
    setPicks(all)
    localStore(SIM_PICKS, JSON.stringify(all))
  }
  const send = (p: { op: string; [k: string]: unknown }) => {
    if (!dev) return Promise.resolve(false)
    setBusy(true)
    return api
      .sim({ ...p, device: dev.id })
      .then(
        () => (setSaid(''), true),
        e => (setSaid(String(e?.message ?? e)), false),
      )
      .finally(() => setBusy(false))
  }
  // where on the picture, as fractions of it (the image keeps its own shape: its box is the picture)
  const spot = (e: { clientX: number; clientY: number }) => {
    const r = img.current!.getBoundingClientRect()
    const f = (v: number) => Math.min(1, Math.max(0, v))
    return { x: f((e.clientX - r.left) / r.width), y: f((e.clientY - r.top) / r.height), r }
  }
  const up = (e: React.PointerEvent) => {
    const a = down.current
    down.current = null
    if (!a || !img.current) return
    const b = spot(e)
    if (Math.hypot((b.x - a.x) * b.r.width, (b.y - a.y) * b.r.height) > 8) send({ op: 'swipe', x: a.x, y: a.y, x2: b.x, y2: b.y })
    else send({ op: 'tap', x: a.x, y: a.y })
  }
  const toAgent = () =>
    dev &&
    api.toPrompt &&
    api
      .sim<{ path: string }>({ op: 'shot', device: dev.id })
      .then(r => api.toPrompt!(`A screenshot of the ${dev.name} ${dev.os === 'ios' ? 'simulator' : 'emulator'}: ${r.path}`))
      .then(() => only && setSent(true), e => setSaid(String(e?.message ?? e)))
  // keys on the screen, one call at a time and in order; what's typed while one is on its way goes as one
  const drain = async () => {
    if (draining.current) return
    draining.current = true
    while (queue.current.length) if (!(await send(queue.current.shift()!))) queue.current = [] // the rest would land out of place
    draining.current = false
  }
  const put = (p: { op: 'type'; text: string } | { op: 'key'; key: string }) => {
    const last = queue.current.at(-1)
    if (p.op === 'type' && last?.op === 'type') last.text += p.text
    else queue.current.push(p)
    void drain()
  }
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.metaKey || e.ctrlKey || e.nativeEvent.isComposing) return // ⌘ and ⌃ keys stay the app's
    if (e.key === 'Escape') return void (e.preventDefault(), e.currentTarget.blur())
    if (e.repeat && draining.current) return void e.preventDefault() // a key held down: as fast as the device takes it, not a queue that runs on after it's let go
    const key = SIM_KEYS[e.key]
    if (key) put({ op: 'key', key })
    else if ([...e.key].length === 1) put({ op: 'type', text: e.key }) // a letter, ⌥'s too; not Tab, F keys, Shift
    else return
    e.preventDefault() // a space would scroll
  }
  // the box empties once it went (a failure keeps it to send again), unless more was typed meanwhile
  const type = () => text && void send({ op: 'type', text }).then(ok => ok && setText(t => (t === text ? '' : t)))
  if (!list) return <div className="muted small pad">Looking for simulators…</div>
  if (!dev)
    return (
      <div className="sim-none">
        <Icon name="phone" size={22} />
        <b>{only ? "This device isn't running" : 'No simulator or emulator is running'}</b>
        <p className="muted small">Start one: an iPhone, an iPad or an Android emulator, from the ones this Mac has (or in Simulator or Android Studio). A phone plugged in with USB debugging shows too.</p>
        {list.why.map(w => (
          <p key={w} className="warn small">
            {w}
          </p>
        ))}
        <div className="row-buttons">
          <button type="button" onClick={() => void look()}>
            <Icon name="refresh" size={12} /> Look again
          </button>
          {api.setup && (
            <button type="button" onClick={api.setup}>
              Start a device…
            </button>
          )}
          {!only && (
            <button type="button" onClick={() => setPairing(true)} data-tip="A phone's Wireless debugging: scan Laki's QR code, no cable">
              <Icon name="wifi" size={12} /> Pair a phone over Wi-Fi…
            </button>
          )}
        </div>
        {pairBox}
      </div>
    )
  return (
    <>
      <div className="sp-tools sim-tools">
        {!only && list.devices.length > 1 ? (
          <select value={dev.id} aria-label="Which device" onChange={e => choose(e.target.value)}>
            {list.devices.map(d => (
              <option key={d.id} value={d.id}>
                {d.name} · {d.os === 'ios' ? 'iOS' : 'Android'}
                {d.asleep ? ' · asleep' : ''}
              </option>
            ))}
          </select>
        ) : (
          <span className="sim-name" data-tip={dev.id}>
            {dev.name} · {dev.os === 'ios' ? 'iOS' : 'Android'}
          </span>
        )}
        <span className="grow" />
        {SIM_KEY_WORDS.filter(k => !k[3] || dev.os === 'android').map(([key, label, icon]) => (
          <IconButton key={key} icon={icon} title={label} onClick={() => send({ op: 'key', key })} />
        ))}
        {api.toPrompt && <IconButton icon="camera" title="Screenshot into the agent's prompt" onClick={() => void toAgent()} />}
        <IconButton icon="refresh" title="Look for devices again" onClick={() => void look()} />
        {api.float && !away && <IconButton icon="popOut" title="Float it in its own window, over every app" onClick={() => api.float!(dev.id)} />}
        {api.setup && <IconButton icon="tablet" title="Start another device: an iPhone, an iPad or an Android emulator…" onClick={api.setup} />}
        {!only && <IconButton icon="wifi" title="Pair a phone over Wi-Fi: scan a QR code from its Wireless debugging" onClick={() => setPairing(true)} />}
        {pairBox}
      </div>
      {away ? (
        <div className="sim-none">
          <Icon name="popOut" size={22} />
          <b>{dev.name} is in its own window</b>
          <div className="row-buttons">
            <button type="button" onClick={() => api.float!(dev.id)}>
              Show it
            </button>
            {api.unfloat && (
              <button type="button" onClick={() => api.unfloat!(dev.id)}>
                <Icon name="popIn" size={12} /> Bring it back
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          <div
            className={`sim-screen ${busy ? 'busy' : ''}`}
            tabIndex={0}
            aria-label={`${dev.name}'s screen: click, then type`}
            onKeyDown={onKey}
            onPaste={e => {
              const t = e.clipboardData.getData('text')
              if (t) (e.preventDefault(), put({ op: 'type', text: t }))
            }}
            onFocus={() => setKeys(true)}
            onBlur={() => setKeys(false)}
          >
            {frame ? (
              <img
                ref={img}
                src={frame}
                alt={`${dev.name}'s screen`}
                draggable={false}
                onPointerDown={e => e.button === 0 && (e.currentTarget.setPointerCapture(e.pointerId), (down.current = spot(e)))}
                onPointerUp={up}
                onPointerCancel={() => (down.current = null)}
              />
            ) : /^Asleep/.test(err) || dev.asleep ? (
              <span className="sim-asleep muted small">
                <Icon name="moon" size={18} />
                {err.startsWith('Asleep') ? err : 'Asleep · wakes as you look'}
              </span>
            ) : (
              !err && <span className="muted small">Its screen…</span>
            )}
          </div>
          {(err || said) && !/^Asleep/.test(err || said) && <div className="warn small pad">{err || said}</div>}
          {sent && !(err || said) ? <div className="muted small pad sim-keys">The screenshot is in the agent's prompt</div> : keys && !(err || said) && <div className="muted small pad sim-keys">Your keys go to {dev.name} · Esc lets go</div>}
          <div className="sp-tools sim-type">
            <input value={text} placeholder="Type into it · Enter sends" spellCheck={false} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && !e.nativeEvent.isComposing && (text ? type() : send({ op: 'key', key: 'enter' }))} />
            <IconButton icon="enter" title="Return" onClick={() => send({ op: 'key', key: 'enter' })} />
            <IconButton icon="eraser" title="Delete (backspace)" onClick={() => send({ op: 'key', key: 'delete' })} />
          </div>
        </>
      )}
    </>
  )
}

const LOCAL = /^http:\/\/((?:[a-z0-9-]+\.)*localhost|127\.0\.0\.1)(:\d+)?(\/|$)/ // main's will-attach-webview's first page; the iframe's only ones
const canFrame = !bridge && ['localhost', '127.0.0.1'].includes(location.hostname) // a browser on this Mac: an iframe

// the size the page is laid out at (null: the panel's), and whether the sizes bar is open; per viewer and workspace
// (#2: laki.previewSize.<ws>; a workspace with none yet: the last one picked anywhere, laki.previewSize)
type Size = { w: number; h: number } | null
const SIZE_KEY = 'laki.previewSize'
const keptSize = (ws: string): Size => {
  try {
    const s = JSON.parse(localStorage.getItem(`${SIZE_KEY}.${ws}`) ?? localStorage.getItem(SIZE_KEY) ?? 'null')
    return s && parseSize(`${s.w}x${s.h}`) ? { w: s.w, h: s.h } : null
  } catch {
    return null
  }
}

// Preview: the workspace's dev server in the panel, or any website. In the app a <webview> (no node, no preload, its
// own session with few permissions: main's will-attach-webview), with back, forward and a screenshot for the agent; in
// a browser on this Mac an iframe, localhost only (the CSP's frame-src): another site opens in a tab of its own.
// A size (the devices bar) lays the page out at a phone's or a screen's width and height, scaled down to fit.
// While the page has the focus it gets the ⌘ keys but Laki's for getting around (shared/keys.ts guestKey). ponytail: a size is only the
// viewport's: no touch, no phone's user agent
function PreviewTab({ w, api, at, onOpen }: { w: WsInfo; api: PanelApi; at?: string /* F68: the route it opens at */; onOpen: (url: string) => void }) {
  const first = at ? previewUrl(at, w.port) : `${w.url ?? `http://localhost:${w.port}`}/` // $PORT's: by its own address (F5, wsProxy.ts) when it has one
  const [port, setPort] = useState(w.port) // for a path typed bare
  const [addr, setAddr] = useState(previewAddr(first)) // the address bar: a path on the port, or a whole URL
  const [url, setUrl] = useState(first) // what's shown
  const [n, setN] = useState(0) // the iframe's reloads
  const [err, setErr] = useState('')
  const [shot, setShot] = useState<{ data: string; url: string; size?: string } | null>(null)
  const [picking, setPicking] = useState(0) // a pick in progress (its number: a later one wins)
  const [picked, setPicked] = useState<{ p: Picked; shot: string } | null>(null) // F5: the composer over the page, by the pick
  const [size, setSize] = useState<Size>(() => keptSize(w.id))
  const [sizes, setSizes] = useState(() => !!keptSize(w.id)) // the bar
  const [typed, setTyped] = useState(() => (size ? `${size.w}×${size.h}` : '')) // its own size, as typed
  const [box, setBox] = useState({ w: 0, h: 0 }) // the room the page has
  const stage = useRef<HTMLDivElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<WebviewTag | null>(null) // the webview element
  const [parked, setParked] = useState(false) // stopped in Settings › Resources (laki-stop): its page unloaded until Load
  useEffect(() => {
    const f = (e: Event) => (e as CustomEvent).detail === 'preview' && setParked(true)
    window.addEventListener('laki-stop', f)
    return () => window.removeEventListener('laki-stop', f)
  }, [])
  const pickSize = (s: Size) => {
    setCmp(false)
    setSize(s)
    setTyped(s ? `${s.w}×${s.h}` : '')
    try {
      localStorage.setItem(SIZE_KEY, JSON.stringify(s))
      localStorage.setItem(`${SIZE_KEY}.${w.id}`, JSON.stringify(s))
    } catch {}
  }
  useLayoutEffect(() => {
    const el = stage.current
    if (!el) return
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  // V32: Compare sizes, till it's turned off or the tab goes: the page at three sizes, this one's the main's (CompareFrames)
  const [cmp, setCmp] = useState(false)
  const [mainAt, setMainAt] = useState(0)
  const [again, setAgain] = useState(0)
  const fits = useMemo(() => (cmp && !parked ? fitSizes(box.w, box.h, COMPARE) : []), [cmp, parked, box])
  const mainNo = Math.min(mainAt, fits.length - 1)
  const main = fits[mainNo] as Fitted | undefined
  const k = main ? main.k : size && box.w ? Math.max(0.05, Math.min(1, (box.w - 16) / size.w, (box.h - 16) / size.h)) : 1 // 8px around it
  // its methods throw until it's attached and ready
  const on = <T,>(f: (v: WebviewTag) => T): T | undefined => {
    try {
      return view.current ? f(view.current) : undefined
    } catch {}
  }
  const load = (u: string) => {
    if (!/^https?:\/\//.test(u)) return
    if (!bridge && !LOCAL.test(u)) return onOpen(u) // the iframe takes localhost only
    setErr('')
    setUrl(u)
    setAddr(previewAddr(u))
    if (view.current && on(v => navTry(v, () => v.loadURL(u).catch(() => {}))) === undefined) view.current.setAttribute('src', u) // a failure comes as did-fail-load
  }
  const go = () => load(previewUrl(addr, port))
  useEffect(() => {
    if (!bridge || !host.current || parked) return
    const v = document.createElement('webview') as WebviewTag
    v.setAttribute('src', url)
    v.setAttribute('partition', 'persist:preview') // its own cookies, kept: a dev app's sign-in stays
    v.className = 'web-view'
    pinchWebview(v)
    const at = (e: { url: string }) => {
      setUrl(e.url)
      setErr('')
      setAddr(previewAddr(e.url))
      if (LOCAL.test(e.url)) setPort(Number(new URL(e.url).port) || 80)
    }
    v.addEventListener('did-navigate', at)
    v.addEventListener('did-start-navigation', e => e.isMainFrame && !e.isInPlace && setPicking(0)) // the page's picker goes with it
    v.addEventListener('did-navigate-in-page', e => e.isMainFrame && at(e))
    v.addEventListener('did-fail-load', e => e.isMainFrame && e.errorCode !== -3 && setErr(e.errorCode === -102 ? `Nothing listens on ${new URL(e.validatedURL).host} yet: ▷ Run starts the dev server. Or type another address above.` : loadSays(e.errorDescription) || 'It didn’t load'))
    host.current.appendChild(v)
    view.current = v
    return () => {
      v.remove()
      view.current = null
    }
  }, [parked])
  const capture = () => {
    const id = on(v => v.getWebContentsId())
    if (bridge?.capture && id) bridge.capture(id).then(data => setShot({ data, url: on(v => v.getURL()) || url, ...((main ?? size) && { size: `${(main ?? size)!.w}×${(main ?? size)!.h}` }) }), e => setErr(String(e?.message ?? e)))
  }
  // U52: Compare sizes' three in one picture, to the same box
  const shotAll = useRef<ShotAll>(undefined)
  const captureAll = () => {
    const id = on(v => v.getWebContentsId())
    if (id && shotAll.current) shotAll.current(id).then(data => setShot({ data, url: on(v => v.getURL()) || url, size: fits.map(f => `${f.w}×${f.h}`).join(', ') }), e => setErr(`No picture of all of them: ${String(e?.message ?? e)}`))
  }
  // F5: design mode. An element of the page, picked with the mouse (this Mac's pages only: never a site's), then a
  // composer by it: what it is, a screenshot of it, your words, Send to the workspace's agent
  const local = LOCAL.test(url)
  const pick = () => {
    if (picking) return setPicking(0), on(v => v.executeJavaScript('window.__lakiPick?.(null)').catch(() => {}))
    if (!LOCAL.test(on(v => v.getURL()) || url)) return setErr('Pick works on this Mac’s pages (localhost) only')
    const id = Date.now()
    const end = () => setPicking(p => (p === id ? 0 : p))
    const r = on(v => v.executeJavaScript(`(${pickElement})()`, true)) as Promise<Picked | null> | undefined
    if (!r) return setErr('The page isn’t ready yet')
    setPicked(null)
    setPicking(id)
    on(v => v.focus()) // for Esc
    r.then(async p => {
      end()
      if (!p) return
      // and a screenshot of just that element, when the app can take one
      const id = on(v => v.getWebContentsId())
      const shot = bridge?.capture && id ? await bridge.capture(id).then(png => crop(png, p)).catch(() => '') : ''
      setPicked({ p, shot })
    }, end)
  }
  const pickRef = useRef(pick)
  pickRef.current = pick
  // the Proof card: a checked turn's picture of this workspace's dev server, as the Preview shows it (open, loaded, local)
  const proofRef = useRef<(turn: number) => void>(undefined)
  proofRef.current = turn => {
    const id = on(v => v.getWebContentsId())
    if (!bridge?.capture || !api.proofShot || !id || parked || err || !LOCAL.test(on(v => v.getURL()) || url)) return
    bridge.capture(id).then(png => api.proofShot!(turn, png)).catch(() => {}) // nothing on screen yet: no picture
  }
  useEffect(() => {
    const f = (e: Event) => (d => d?.ws === w.id && typeof d.turn === 'number' && proofRef.current?.(d.turn))((e as CustomEvent).detail)
    window.addEventListener('laki-proof', f)
    return () => window.removeEventListener('laki-proof', f)
  }, [w.id])
  useEffect(() => {
    const f = () => pickRef.current()
    window.addEventListener('laki-preview-pick', f) // ⌥⌘P (keydown.ts' previewPick)
    return () => window.removeEventListener('laki-preview-pick', f)
  }, [])
  if (!bridge && !canFrame) return <div className="muted small pad">The preview shows this Mac's localhost: open {w.name || w.id} in the app there. To open a port from here, share it from Laki on your Mac: the globe in its status bar.</div>
  const own = size && !SIZES.some(([, sw, sh]) => sw === size.w && sh === size.h)
  return (
    <>
      <div className="sp-tools web-tools">
        {bridge && <IconButton icon="back" title="Back" onClick={() => on(v => navTry(v, () => v.goBack()))} />}
        {bridge && <IconButton icon="forward" title="Forward" onClick={() => on(v => navTry(v, () => v.goForward()))} />}
        <IconButton icon="refresh" title="Reload" onClick={() => (setErr(''), setAgain(x => x + 1), parked ? setParked(false) : bridge ? on(v => navTry(v, () => v.reload())) : setN(x => x + 1))} />
        <input value={addr} spellCheck={false} placeholder="localhost:3000/ · :5173 · example.com" data-tip="A path on this port (/x), another port (:5173), or any address" onChange={e => setAddr(e.target.value)} onKeyDown={e => e.key === 'Enter' && go()} onFocus={e => e.target.select()} />
        <IconButton icon="devices" title="Sizes: a phone's, a tablet's, HD…" on={sizes} onClick={() => (sizes && pickSize(null), setSizes(!sizes))} />
        {bridge && local && <IconButton icon="pick" className="web-pick-btn" title={picking ? 'Picking: click an element (Esc stops)' : keyTip('Pick an element, then say what to change: to the agent', 'previewPick')} on={!!picking} onClick={pick} />}
        {bridge?.capture && <IconButton icon="camera" title="Screenshot to the agent" onClick={capture} />}
        <IconButton icon="link" title="Open in the browser" onClick={() => onOpen(url)} />
      </div>
      {sizes && (
        <div className="sp-tools web-sizes">
          <span className="seg wrap">
            <button type="button" className={size || cmp ? '' : 'on'} data-tip="As wide and tall as the panel" onClick={() => pickSize(null)}>
              Fit
            </button>
            {SIZES.map(([name, sw, sh]) => (
              <button key={name} type="button" className={!cmp && size?.w === sw && size.h === sh ? 'on' : ''} aria-pressed={!cmp && size?.w === sw && size.h === sh} data-tip={`${sw}×${sh}`} onClick={() => pickSize({ w: sw, h: sh })}>
                {name}
              </button>
            ))}
            <button type="button" className={cmp ? 'on' : ''} aria-pressed={cmp} data-tip="A phone's, a tablet's and a desktop's side by side, live; a click on one picks it for Pick and Screenshot" onClick={() => (setPicked(null), setCmp(!cmp))}>
              Compare sizes
            </button>
          </span>
          {fits.length > 1 && bridge?.capture && (
            <button type="button" className="web-shot-all" data-tip="All of them side by side in one picture, to the agent" onClick={captureAll}>
              <Icon name="camera" size={12} /> Shot all {fits.length}
            </button>
          )}
          <input
            className={own && !cmp ? 'on' : ''}
            value={typed}
            placeholder="1440×900"
            spellCheck={false}
            data-tip="Your own size: width×height, then Enter"
            onChange={e => setTyped(e.target.value)}
            onKeyDown={e => {
              if (e.key !== 'Enter') return
              const s = parseSize(typed)
              if (s) pickSize({ w: s[0], h: s[1] })
              else setTyped(size ? `${size.w}×${size.h}` : '')
            }}
          />
          {size && !cmp && <IconButton icon="refresh" title="Turn it: width and height swapped" onClick={() => pickSize({ w: size.h, h: size.w })} />}
          {(main ?? size) && <span className="muted small">{`${(main ?? size)!.w} × ${(main ?? size)!.h} · ${Math.round(k * 100)}%`}</span>}
        </div>
      )}
      {shot && <ShotBox shot={shot} api={api} onClose={() => setShot(null)} />}
      {err && <div className="warn small pad">{err}</div>}
      {parked && (
        <div className="muted small pad">
          Unloaded to free memory. <button className="small" onClick={() => setParked(false)}>Load it again</button>
        </div>
      )}
      <div className={`web-body ${size || main ? 'sized' : ''}`} ref={stage}>
        {main && (
          <Suspense fallback={null}>
            <CompareFrames fits={fits} main={mainNo} url={url} first={first} again={again} shotAll={shotAll} onMain={i => (setPicked(null), setMainAt(i))} />
          </Suspense>
        )}
        <div className="web-host" ref={host} style={main ? { position: 'absolute', left: main.x, top: CAP_H, width: main.w, height: main.h, transform: `scale(${main.k})`, transformOrigin: 'top left', outlineColor: 'var(--accent)' } : size ? { width: size.w, height: size.h, transform: `scale(${k})` } : undefined}>
          {!bridge && <iframe key={n} className="web-view" src={url} title="Preview" />}
        </div>
        {picked && <PickBox {...picked} api={api} at={pickAt(picked.p, view.current ?? host.current, stage.current, k * pinchOf(view.current))} onClose={() => setPicked(null)} />}
      </div>
    </>
  )
}

// where the composer goes in .web-body: under the element (above it when there's no room), in the stage
const pickAt = (p: Picked, host: HTMLElement | null, stage: HTMLElement | null, k: number) => {
  if (!p.rect || !host || !stage) return { left: 8, top: 8 }
  const h = host.getBoundingClientRect()
  const b = stage.getBoundingClientRect()
  const W = 340
  const H = 230
  const x = h.left - b.left + p.rect.x * k
  const below = h.top - b.top + (p.rect.y + p.rect.h) * k + 8
  const top = below + H <= b.height ? below : Math.max(8, h.top - b.top + p.rect.y * k - H - 8)
  return { left: Math.max(8, Math.min(x, b.width - W - 8)), top: Math.max(8, Math.min(top, b.height - H - 8)) }
}

// F5's composer by the picked element: what it is, its screenshot, your words, Send to the workspace's agent (its
// first live one; when its turn ends, as Send does)
function PickBox({ p, shot, api, at, onClose }: { p: Picked; shot: string; api: PanelApi; at: { left: number; top: number }; onClose: () => void }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [files, setFiles] = useState<string[]>([])
  useEffect(() => void api.sourceGuess?.(pickWords(p)).then(setFiles, () => {}), [p])
  const to = api.agents[0]
  const send = async () => {
    if (busy || !to) return
    setBusy(true)
    try {
      const path = shot ? await api.saveImage(shot) : ''
      await api.toAgent(pickPrompt(text, p, path, files), false, to.id)
      onClose()
    } catch (e) {
      setErr(String((e as Error)?.message ?? e))
      setBusy(false)
    }
  }
  return (
    <div className="web-pick" style={at} role="dialog" aria-label="Send the picked element to the agent">
      <div className="web-pick-head">
        <code>{p.selector}</code>
        <span className="muted small">{p.size}</span>
        <span className="grow" />
        <IconButton icon="x" title="Close (Esc)" onClick={onClose} />
      </div>
      {(p.text || files.length > 0) && (
        <div className="muted small web-pick-what">
          {p.text && <span>“{p.text.length > 80 ? `${p.text.slice(0, 79)}…` : p.text}”</span>}
          {files.length > 0 && <span>Likely in {files.join(', ')}</span>}
        </div>
      )}
      {shot && <img src={`data:image/png;base64,${shot}`} alt="The picked element" />}
      <textarea autoFocus rows={2} value={text} placeholder="What should change? · ⌘⏎ sends" onChange={e => setText(e.target.value)} onKeyDown={e => (e.key === 'Escape' ? onClose() : e.key === 'Enter' && e.metaKey && void send())} />
      {err && <div className="warn small">{err}</div>}
      <div className="row">
        <button className="primary" disabled={busy || !to} onClick={() => void send()}>
          {to ? `Send to ${to.name}` : 'No agent runs here'}
        </button>
      </div>
    </div>
  )
}

// the element's part of the page's screenshot (its CSS pixels scaled to the image's, a little around it, inside the
// page), as base64 PNG
async function crop(png: string, p: Picked) {
  if (!p.rect || !p.vw) throw new Error('where?')
  const img = new Image()
  img.src = `data:image/png;base64,${png}`
  await img.decode()
  const k = img.naturalWidth / p.vw
  const x = Math.max(0, p.rect.x - 4)
  const y = Math.max(0, p.rect.y - 4)
  const w = Math.min(p.vw, p.rect.x + p.rect.w + 4) - x
  const h = Math.min(img.naturalHeight / k, p.rect.y + p.rect.h + 4) - y
  if (w < 2 || h < 2) throw new Error('off screen')
  const c = document.createElement('canvas')
  c.width = Math.round(w * k)
  c.height = Math.round(h * k)
  c.getContext('2d')!.drawImage(img, x * k, y * k, w * k, h * k, 0, 0, c.width, c.height)
  return c.toDataURL('image/png').split(',')[1]
}

// runs in the preview's page (executeJavaScript, as its source: it uses nothing from here): outlines what's under the
// mouse with its selector, and resolves with the one clicked, or null on Esc or window.__lakiPick(null) (the app's)
// ponytail: a selector made of ids, test ids, classes (generated-looking ones skipped) and :nth-of-type, short of a
// unique one; frames and shadow roots aren't entered
function pickElement(): Promise<Picked | null> {
  return new Promise(done => {
    const w = window as Window & { __lakiPick?: (v: Picked | null) => void }
    w.__lakiPick?.(null)
    const box = document.createElement('div')
    const label = document.createElement('div')
    box.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;border:2px solid #4c8dff;background:rgba(76,141,255,.14);border-radius:2px'
    label.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;font:11px/1.5 ui-monospace,Menlo,monospace;background:#4c8dff;color:#fff;padding:0 6px;border-radius:3px;white-space:nowrap;max-width:70vw;overflow:hidden;text-overflow:ellipsis'
    document.documentElement.append(box, label)
    const esc = (s: string) => CSS.escape(s)
    const one = (s: string) => {
      try {
        return document.querySelectorAll(s).length === 1
      } catch {
        return false
      }
    }
    const fine = (c: string) => /^[a-zA-Z_-][\w-]*$/.test(c) && c.length < 32 && !/\d{3}|^(css|sc|jsx|svelte|emotion|chakra)-/.test(c) // not generated
    const selector = (el: Element) => {
      if (el.id && one(`#${esc(el.id)}`)) return `#${esc(el.id)}`
      for (const a of ['data-testid', 'data-test', 'data-cy', 'aria-label', 'name']) {
        const v = el.getAttribute(a)
        const s = v && `${esc(el.localName)}[${a}="${v.replace(/["\\]/g, '\\$&')}"]`
        if (s && one(s)) return s
      }
      const parts: string[] = []
      for (let e: Element | null = el; e; e = e.parentElement) {
        if (e !== el && e.id && one(`#${esc(e.id)}`)) {
          parts.unshift(`#${esc(e.id)}`)
          break
        }
        let p = esc(e.localName) + [...e.classList].filter(fine).slice(0, 2).map(c => `.${esc(c)}`).join('')
        const kin = e.parentElement ? [...e.parentElement.children] : []
        if (kin.filter(x => x.matches(p)).length > 1) p += `:nth-of-type(${kin.filter(x => x.localName === e!.localName).indexOf(e) + 1})`
        parts.unshift(p)
        if (one(parts.join(' > '))) break
      }
      return parts.join(' > ')
    }
    let cur: Element | null = null
    let sel = ''
    const place = () => {
      if (!cur) return
      const r = cur.getBoundingClientRect()
      Object.assign(box.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` })
      label.textContent = `${sel}  ${Math.round(r.width)}×${Math.round(r.height)}`
      Object.assign(label.style, { left: `${Math.max(0, r.left)}px`, top: `${r.top > 22 ? r.top - 20 : r.bottom + 2}px` })
    }
    const move = (e: globalThis.MouseEvent) => {
      const el = e.target
      if (!(el instanceof Element)) return
      if (el !== cur) (cur = el), (sel = selector(el)) // the selector only when it changes: it queries the page
      place()
    }
    const stop = (e: Event) => (e.preventDefault(), e.stopPropagation()) // the page's own handlers don't see it
    const finish = (v: Picked | null) => {
      removeEventListener('mousemove', move, true)
      removeEventListener('scroll', place, true)
      for (const t of ['mousedown', 'mouseup', 'pointerdown', 'pointerup']) removeEventListener(t, stop, true)
      removeEventListener('click', click, true)
      removeEventListener('keydown', key, true)
      box.remove()
      label.remove()
      delete w.__lakiPick
      if (v) requestAnimationFrame(() => requestAnimationFrame(() => done(v))) // painted without the outline: the app's screenshot of it is clean
      else done(v)
    }
    const click = (e: globalThis.MouseEvent) => {
      stop(e)
      const el = e.target as Element
      const r = el.getBoundingClientRect()
      const tag = (el.cloneNode(false) as Element).outerHTML.replace(/<\/[^>]+>$/, '').replace(/\s+/g, ' ')
      const text = ((el as HTMLElement).innerText ?? el.textContent ?? '').trim().replace(/\s+/g, ' ')
      const html = el.outerHTML.replace(/\s+/g, ' ')
      const cs = getComputedStyle(el)
      const css = CSS_KEYS.map(k => [k, cs.getPropertyValue(k)])
        .filter(([, v]) => v && !/^(none|normal|auto|static|visible|0px|1|rgba\(0, 0, 0, 0\)|0px none .*)$/.test(v))
        .map(([k, v]) => `${k}: ${v}`)
        .join('; ')
      finish({
        selector: selector(el),
        tag: tag.length > 200 ? `${tag.slice(0, 199)}…` : tag,
        text: text.length > 200 ? `${text.slice(0, 199)}…` : text,
        id: el.id || undefined,
        classes: [...el.classList].slice(0, 8),
        size: `${Math.round(r.width)}×${Math.round(r.height)}`,
        url: location.href,
        html: html.length > 1500 ? `${html.slice(0, 1499)}…` : html,
        css,
        rect: { x: r.left, y: r.top, w: r.width, h: r.height },
        vw: innerWidth,
      })
    }
    const key = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && (stop(e), finish(null))
    // the computed styles worth telling an agent (in here: the function goes to the page as its source)
    const CSS_KEYS = ['display', 'position', 'width', 'height', 'margin', 'padding', 'color', 'background-color', 'font-family', 'font-size', 'font-weight', 'line-height', 'text-align', 'border', 'border-radius', 'box-shadow', 'gap', 'flex-direction', 'justify-content', 'align-items', 'grid-template-columns', 'overflow', 'opacity', 'z-index']
    addEventListener('mousemove', move, true)
    addEventListener('scroll', place, true) // the box follows what it outlines
    for (const t of ['mousedown', 'mouseup', 'pointerdown', 'pointerup']) addEventListener(t, stop, true)
    addEventListener('click', click, true)
    addEventListener('keydown', key, true)
    w.__lakiPick = finish
  })
}

// a preview's screenshot on its way to the agent, with what to say about it
function ShotBox({ shot, api, onClose }: { shot: { data: string; url: string; size?: string }; api: PanelApi; onClose: () => void }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const send = () => {
    if (busy) return
    setBusy(true)
    api
      .saveImage(shot.data)
      .then(path => api.toAgent(`${text.trim() || 'Here is how the page looks now.'}\n\nA screenshot of ${shot.url}${shot.size ? ` laid out at ${shot.size} (the Preview's size)` : ''}: ${path}`))
      .then(onClose, e => (setErr(String(e?.message ?? e)), setBusy(false)))
  }
  return (
    <div className="dl-comment web-shot">
      <img src={`data:image/png;base64,${shot.data}`} alt="The screenshot" />
      <textarea
        autoFocus
        rows={2}
        value={text}
        placeholder="What should the agent do about it? · ⌘⏎ sends"
        onChange={e => setText(e.target.value)}
        onKeyDown={e => (e.key === 'Escape' ? onClose() : e.key === 'Enter' && e.metaKey && send())}
      />
      {err && <div className="warn small">{err}</div>}
      <div className="row">
        <button className="primary" disabled={busy} onClick={send}>
          Send to the agent
        </button>
        <span className="grow" />
        <button className="link small" onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  )
}

// ▷ Run ▾: the project's run script in its run tab (■ Stop while it runs); ▾ for the rest
export function RunButton({ running, onRun, onStop, onMenu }: { running: boolean; onRun: () => void; onStop: () => void; onMenu: (e: MouseEvent<HTMLButtonElement>) => void }) {
  return (
    <div className="run-btn nodrag" data-grow-menu>
      <button className={running ? 'running' : ''} aria-label={running ? 'Stop' : 'Run'} data-tip={running ? 'Stop the run script (^C)' : "Run the project's run script"} onClick={running ? onStop : onRun}>
        <Icon name={running ? 'stop' : 'run'} /> <span className="run-word">{running ? 'Stop' : 'Run'}</span>
      </button>
      <button className="run-more" aria-label="Run options" data-tip="Restart, the run tab, scripts…" onClick={onMenu}>
        <Icon name="chevron" />
      </button>
    </div>
  )
}

const ACTION_TIP = 600 // ponytail: a tip's characters; the rest is in Settings › Actions
// Run ▾'s two groups of actions (actionsFor's); tabName: a tab's name, for the hint; run: the app sends it
export function actionMenu({ agent, terminal }: ReturnType<typeof actionsFor>, tabName: (id: string) => string | undefined, run: (a: RunAction, tab?: string) => void): MenuItem[] {
  // its tip: what it sends (a prompt) or runs (a command), cut long
  const tip = (a: RunAction) => (a.text.length > ACTION_TIP ? `${a.text.slice(0, ACTION_TIP)}…` : a.text)
  const item = (a: RunAction, tab: string | undefined, hint: string): MenuItem => ({ label: a.name, icon: a.target === 'shell' ? 'terminal' : 'agent', hint, tip: tip(a), run: () => run(a, tab) })
  return [
    ...(agent.length ? [null, { head: 'Agent actions' }, ...agent.map(x => item(x.action, x.tab, tabName(x.tab) ?? x.action.target))] : []),
    ...(terminal.length ? [null, { head: 'Shell actions' }, ...terminal.map(x => item(x.action, x.tab, (x.tab && tabName(x.tab)) || 'new shell'))] : []),
  ]
}

// a CSV file as a table, its first row the head; edit: a click on a cell edits it (Enter: the one below, Tab: the next,
// Esc: as it was), + Row, + Column, × on a row's number. Each change is the whole file again (toCsv), as the text edit's.
// grid: rows as they are (an Excel sheet's), read only
const CSV_MAX = 2000 // ponytail: rows shown; the rest is there, edited in Raw
export function CsvTable({ path, text, edit, onText, grid }: { path: string; text: string; edit: boolean; onText: (t: string) => void; grid?: string[][] }) {
  const sep = useMemo(() => csvSep(path, text), [path]) // the file's, not each edit's
  const { rows, quoted } = useMemo(() => (grid ? { rows: grid, quoted: [] } : parseCsv(text, sep)), [text, sep, grid])
  const cols = rows.reduce((n, r) => Math.max(n, r.length), 0)
  const [at, setAt] = useState<[number, number] | null>(null)
  useEffect(() => void (edit || setAt(null)), [edit])
  const commit = (next: string[][], q = quoted) => onText(toCsv(next, sep, q, text.endsWith('\n') || !text)) // q: each cell's quotes, row for row with next
  const setCell = (r: number, c: number, v: string) => {
    if ((rows[r]?.[c] ?? '') === v) return
    const next = rows.map(x => [...x])
    while (next.length <= r) next.push([])
    while (next[r].length <= c) next[r].push('')
    next[r][c] = v
    commit(next)
  }
  const cell = (r: number, c: number) => {
    const v = rows[r]?.[c] ?? ''
    if (at?.[0] === r && at[1] === c)
      return (
        <input
          className="csv-input"
          autoFocus
          defaultValue={v}
          onFocus={e => e.target.select()}
          onBlur={e => (setCell(r, c, e.target.value), setAt(x => (x?.[0] === r && x[1] === c ? null : x)))}
          onKeyDown={e => {
            const back = () => e.currentTarget.closest<HTMLElement>('.pv-body')?.focus({ preventScroll: true }) // its keys (⌘S, Esc) work on
            const go = (to: [number, number] | null) => (e.preventDefault(), setCell(r, c, e.currentTarget.value), to || back(), setAt(to))
            if (e.key === 'Enter') go(r + 1 < Math.max(rows.length, 1) ? [r + 1, c] : null)
            else if (e.key === 'Tab') go(e.shiftKey ? (c > 0 ? [r, c - 1] : null) : c + 1 < cols ? [r, c + 1] : r + 1 < rows.length ? [r + 1, 0] : null)
            else if (e.key === 'Escape') e.preventDefault(), e.stopPropagation(), (e.currentTarget.value = v), back(), setAt(null)
            else if (e.key === 's' && (e.metaKey || e.ctrlKey)) setCell(r, c, e.currentTarget.value) // then ⌘S saves it, with this cell
          }}
        />
      )
    return v
  }
  const pick = (r: number, c: number) => edit && setAt([r, c])
  const shown = rows.slice(1, CSV_MAX + 1)
  return (
    <div className="csv">
      <table>
        <thead>
          <tr>
            <th className="csv-n" />
            {[...Array(cols)].map((_, c) => (
              <th key={c} className={edit ? 'csv-edit' : ''} onClick={() => pick(0, c)}>
                {cell(0, c)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((row, i) => (
            <tr key={i}>
              <td className="csv-n">
                {i + 1}
                {edit && (
                  <button className="csv-del" aria-label={`Delete row ${i + 1}`} data-tip="Delete this row" onClick={() => commit(rows.filter((_, j) => j !== i + 1), quoted.filter((_, j) => j !== i + 1))}>
                    <Icon name="x" size={10} />
                  </button>
                )}
              </td>
              {[...Array(cols)].map((_, c) => (
                <td key={c} className={`${edit ? 'csv-edit' : ''} ${c >= row.length ? 'csv-none' : ''}`} {...act(() => pick(i + 1, c))} role={undefined /* still a cell to a screen reader */}>
                  {cell(i + 1, c)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > CSV_MAX + 1 && !grid && <div className="muted small pad">Showing the first {CSV_MAX} rows of {rows.length - 1}: Raw has the rest.</div>}
      {edit && (
        <div className="row pad">
          <button className="small" onClick={() => (commit([...rows, Array(Math.max(cols, 1)).fill('')]), setAt([rows.length, 0]))}>
            <Icon name="plus" /> Row
          </button>
          <button className="small" onClick={() => commit(rows.length ? rows.map(r => [...r, ...Array(Math.max(0, cols - r.length)).fill(''), '']) : [['']])}>
            <Icon name="plus" /> Column
          </button>
          <span className="muted small">{sep === '\t' ? 'Tabs' : sep === ';' ? 'Semicolons' : 'Commas'} between fields · click a cell to edit it</span>
        </div>
      )}
    </div>
  )
}


// #1: a SQLite database (the daemon's db.ts, read-only): its tables with their rows; a table's first rows (a column's
// head sorts them, the filter finds words in any column) or its schema; Query, a SELECT of yours (⌘⏎), with Copy as CSV
export type DbTable = { name: string; kind: 'table' | 'view'; rows?: number; more?: true; sql: string }
export type DbRows = { cols: string[]; rows: string[][]; cut?: boolean; nulls?: [number, number][] } // nulls: the cells that are NULL
function DbView({ tables, read, onCopy }: { tables: DbTable[]; read: (q: object) => Promise<DbRows>; onCopy: (text: string) => void }) {
  const [pick, setPick] = useState(tables[0]?.name ?? '')
  const [tab, setTab] = useState<'rows' | 'schema' | 'query'>(tables.length ? 'rows' : 'query')
  const [sort, setSort] = useState<{ col: string; desc: boolean } | null>(null)
  const [filter, setFilter] = useState('')
  const [sql, setSql] = useState('')
  const [got, setGot] = useState<DbRows | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const n = useRef(0) // the last ask's: an older answer that comes later is dropped
  const t = tables.find(x => x.name === pick)
  const ask = (q: object) => {
    const k = ++n.current
    setBusy(true)
    setErr('')
    read(q).then(
      r => k === n.current && setGot(r),
      e => k === n.current && (setGot(null), setErr(String((e as Error)?.message ?? e))),
    ).finally(() => k === n.current && setBusy(false))
  }
  useEffect(() => {
    if (tab !== 'rows' || !pick) return
    const h = setTimeout(() => ask({ op: 'rows', table: pick, sort: sort?.col, desc: sort?.desc, filter }), filter ? 250 : 0)
    return () => clearTimeout(h)
  }, [pick, tab, sort?.col, sort?.desc, filter])
  const run = () => sql.trim() && ask({ op: 'query', sql })
  const go = (to: typeof tab) => (setTab(to), setGot(null), setErr(''))
  const grid = got && (
    <div className="csv db-grid">
      <table>
        <thead>
          <tr>
            <th className="csv-n" />
            {got.cols.map(c => (
              <th key={c} className={tab === 'rows' ? 'db-sort' : ''} aria-sort={sort?.col === c ? (sort.desc ? 'descending' : 'ascending') : undefined} data-tip={tab === 'rows' ? 'Sort by it (again: the other way)' : undefined} onClick={() => tab === 'rows' && setSort(s => (s?.col === c ? (s.desc ? null : { col: c, desc: true }) : { col: c, desc: false }))}>
                {c}
                {sort?.col === c && tab === 'rows' && <Icon name={sort.desc ? 'chevron' : 'chevronUp'} size={10} />}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {got.rows.map((r, i) => (
            <tr key={i}>
              <td className="csv-n">{i + 1}</td>
              {r.map((v, j) => (
                <td key={j} className={got.nulls?.some(([a, b]) => a === i && b === j) ? 'muted' : undefined}>
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
  return (
    <div className="db-view">
      <div className="db-tables" role="tablist" aria-label="Tables" aria-orientation="vertical">
        <div className="muted small db-head">Tables</div>
        {tables.map(x => (
          <button key={x.name} type="button" role="tab" aria-selected={x.name === pick && tab !== 'query'} className={x.name === pick && tab !== 'query' ? 'on' : ''} onClick={() => (setPick(x.name), setSort(null), setFilter(''), tab === 'query' && go('rows'))}>
            <span className="db-name">{x.name}</span>
            <span className="muted small">{x.kind === 'view' ? 'view' : (x.rows ?? 0).toLocaleString('en-US')}</span>
          </button>
        ))}
        {!tables.length && <div className="muted small db-head">No tables yet.</div>}
        <button type="button" role="tab" aria-selected={tab === 'query'} className={`db-query-btn ${tab === 'query' ? 'on' : ''}`} onClick={() => go('query')}>
          <Icon name="search" size={12} /> Query
        </button>
      </div>
      <div className="db-main">
        <div className="db-bar">
          {tab !== 'query' && t && (
            <>
              <b>{t.name}</b>
              <span className="muted small">{t.kind === 'view' ? 'view' : `${(t.rows ?? 0).toLocaleString('en-US')}${t.more ? '+' : ''} rows`}</span>
              <Seg className="small" label="Shown" at={tab} onPick={go} items={[{ id: 'rows', label: 'Rows' }, { id: 'schema', label: 'Schema' }]} />
              {tab === 'rows' && <input className="db-filter" value={filter} placeholder="Filter: words in any column" aria-label="Filter rows" spellCheck={false} onChange={e => setFilter(e.target.value)} />}
            </>
          )}
          {tab === 'query' && <span className="muted small">Read-only: a SELECT (or WITH … SELECT), {1000} rows at most · ⌘⏎ runs it</span>}
          <span className="grow" />
          {busy && <span className="muted small">reading…</span>}
          {got && got.rows.length > 0 && tab !== 'schema' && (
            <button className="small" data-tip="These rows, with the column names first" onClick={() => onCopy(toCsv([got.cols, ...got.rows.map((r, i) => r.map((v, j) => (got.nulls?.some(([a, b]) => a === i && b === j) ? '' : v)))]))}>
              <Icon name="copy" size={12} /> Copy as CSV
            </button>
          )}
        </div>
        {tab === 'query' && (
          <div className="db-sql">
            <textarea className="mono" rows={3} value={sql} spellCheck={false} placeholder={`SELECT * FROM ${tables[0]?.name ?? 'users'} WHERE …`} aria-label="SQL" onChange={e => setSql(e.target.value)} onKeyDown={e => e.key === 'Enter' && (e.metaKey || e.ctrlKey) && (e.preventDefault(), run())} />
            <button className="primary small" disabled={!sql.trim() || busy} onClick={run}>
              Run
            </button>
          </div>
        )}
        {err && <div className="warn small pad">{err}</div>}
        {tab === 'schema' && t && <pre className="db-schema mono">{t.sql}</pre>}
        {tab !== 'schema' && grid}
        {tab !== 'schema' && got && !got.rows.length && <div className="muted small pad">{filter && tab === 'rows' ? 'No row has those words.' : 'No rows.'}</div>}
        {tab !== 'schema' && got?.cut && <div className="muted small pad">{tab === 'rows' ? `The first ${got.rows.length} rows${filter ? ' that match' : ''}: sort, filter or Query for others.` : `The first ${got.rows.length} rows: add a LIMIT or a WHERE for the rest.`}</div>}
      </div>
    </div>
  )
}

// a file in the app, next to the panel: text with line numbers, an image, or what it is
// Comment on code in Files (FilePreview's comment): the file, its lines and the exact words picked
export type FileNote = { path: string; line: number; startLine?: number; quote: string; body: string; where?: string /* #8: a slide's element, not a line */ }
export const fileNoteText = (c: FileNote) => `About ${c.path}, ${c.where ? c.where : c.startLine ? `lines ${c.startLine}-${c.line}` : `line ${c.line}`}: \`${c.quote.replace(/\s+/g, ' ').replace(/`/g, "'").slice(0, 300)}\`\n\n${c.body}`
export function FilePreview(p: {
  ws: string
  storage?: boolean // one of its artifacts, not a file of the workspace
  path: string
  line?: number
  load: (o?: { all?: boolean }) => Promise<FileContent> // all: a JSON or JSONL file's Load all (32 MB, not 512 KB)
  onOpen: () => void
  onClose: () => void
  edit?: Edit // being edited (the pencil): a textarea instead of the lines
  onEdit: (e?: Edit) => void
  save: (text: string, was: string, force?: boolean) => Promise<unknown> // over the file, unless it changed since was
  openLabel?: string // the open button's words (an artifact: in its app)
  readOnly?: boolean // no edit (an artifact)
  onDefault?: () => void // a file it can't show: in its default app, the editor (else onOpen, unless readOnly), or Finder (the card's buttons)
  onEditor?: () => void
  onReveal?: () => void
  // Comment on code (a file of the workspace's, not a kept one): a line number's click or a selection's Comment opens a
  // box under it; add: into the Review tab's Yours (reviewNotes), send: to the workspace's agent, as a diff comment goes
  comment?: { agent?: string; add: (c: FileNote) => Promise<unknown>; send: (c: FileNote) => Promise<unknown>; text?: (t: string) => Promise<unknown> /* #5: a PDF's notes, one message */; shot?: (png: string) => Promise<string> /* F59: its page with their boxes */ }
  db?: (q: object) => Promise<DbRows> // #1: a SQLite database's rows and queries (dbRead)
}) {
  const [f, setF] = useState<FileContent | null>(null)
  const [at, setAt] = useState<{ from: number; to: number; quote: string; box?: boolean } | null>(null) // the lines a comment is on, its text
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState('') // add or send under way
  const [noteErr, setNoteErr] = useState('')
  const [err, setErr] = useState('')
  const [n, setN] = useState(0)
  const [saving, setSaving] = useState(false)
  const body = useRef<HTMLDivElement>(null)
  const area = useRef<HTMLTextAreaElement>(null)
  const rawLines = useMemo(() => f?.text?.split('\n') ?? [], [f?.text])
  // a selection inside the lines (a part of one, or several): its lines and its exact words; a click elsewhere drops it
  const picked = () => {
    const s = window.getSelection()
    const text = s?.toString() ?? ''
    if (!s || !text.trim() || s.rangeCount === 0) return void (at && !at.box && setAt(null)) // a plain click: the Comment button goes
    const n = (node: unknown) => Number((node instanceof Element ? node : (node as Text | null)?.parentElement)?.closest<HTMLElement>('.pv-line')?.dataset.n ?? 0)
    const [a, b] = [n(s.anchorNode), n(s.focusNode)].sort((x, y) => x - y)
    if (a && b) setAt({ from: a, to: b, quote: text.replace(/\s+$/, '') })
  }
  const open = (from: number, to: number, quote: string) => (setSaid(''), setBusy(''), setNoteErr(''), setAt({ from, to, quote, box: true }))
  const go = (how: 'add' | 'send') => {
    if (!at || !said.trim() || !p.comment) return
    setBusy(how)
    setNoteErr('')
    const c: FileNote = { path: p.path, line: at.to, ...(at.from !== at.to && { startLine: at.from }), quote: at.quote, body: said.trim() }
    p.comment[how](c).then(
      () => (setAt(null), setSaid(''), setBusy('')),
      e => (setBusy(''), setNoteErr(String((e as Error)?.message ?? e))),
    )
  }
  const top = useRef(0) // where the lines were scrolled, kept into the edit and back
  const load = useRef(p.load)
  load.current = p.load
  useEffect(() => {
    let alive = true
    setErr('')
    setFull(null)
    load.current().then(x => alive && setF(x), e => alive && (setF(null), setErr(String(e?.message ?? e))))
    return () => void (alive = false)
  }, [p.path, n])
  // #7: JSON as a tree, JSONL as a table; Load all reads up to 32 MB for them alone (Raw and edit keep the 512 KB start)
  const [full, setFull] = useState<FileContent | null>(null)
  const vm = viewModes(p.path)
  const [json, jsonl] = [vm?.kind === 'json', vm?.kind === 'jsonl']
  const jf = full ?? f
  const jshown = useMemo(() => ((json || jsonl) && jf?.text !== undefined ? jsonOf(jf.text, jsonl, jf.cut, !!full) : undefined), [jf, json, jsonl])
  const loadAll = () => void load.current({ all: true }).then(setFull, e => setErr(String(e?.message ?? e)))
  useLayoutEffect(() => {
    if (p.line && !top.current) body.current?.querySelector('.pv-line.at')?.scrollIntoView({ block: 'center' })
    else body.current?.scrollTo(0, top.current)
  }, [f, p.line])
  useLayoutEffect(() => void (p.edit ? area.current?.scrollTo(0, top.current) : body.current?.scrollTo(0, top.current)), [!!p.edit])
  const name = p.path.slice(p.path.lastIndexOf('/') + 1)
  // edit: small tweaks, no more (no completion); only what the preview shows whole and as its bytes
  const editable = !p.readOnly && f?.text !== undefined && !f.cut && !f.lossy && !(f.text.includes('\r\n') && /(^|[^\r])\n/.test(f.text)) // mixed line ends: one kind would replace both
  const startEdit = () => {
    top.current = body.current?.scrollTop ?? 0
    p.onEdit({ text: f!.text!.replace(/\r\n/g, '\n'), was: f!.text! })
  }
  const stopEdit = () => {
    top.current = area.current?.scrollTop ?? top.current
    p.onEdit(undefined)
  }
  const cancel = async () => (!edited(p.edit) || (await ask(`Discard your changes to ${name}?`, { ok: 'Discard', danger: true }))) && stopEdit()
  const save = async () => {
    const e = p.edit
    if (!e || saving) return
    if (!edited(e)) return stopEdit()
    const text = e.was.includes('\r\n') ? e.text.replace(/\n/g, '\r\n') : e.text // its line ends kept
    setSaving(true)
    setErr('')
    try {
      await p.save(text, e.was).catch(async (x: Error) => {
        // an agent (or anyone) changed it meanwhile: theirs goes only if you say so
        if (!/changed since/.test(x.message) || !(await ask(`${name} changed since you opened it`, { text: 'Save yours over it? What changed there is lost.', ok: 'Save over it', danger: true }))) throw x
        return p.save(text, e.was, true)
      })
      stopEdit()
      setN(x => x + 1)
    } catch (x) {
      setErr(String((x as Error)?.message ?? x))
    } finally {
      setSaving(false)
    }
  }
  const [sheet, setSheet] = useState(0) // an Excel workbook's sheet shown
  useEffect(() => setSheet(0), [p.path])
  const book = f?.sheets?.length ? f.sheets : undefined
  const page = book?.[Math.min(sheet, book.length - 1)]
  const [saveSoon, setSaveSoon] = useState(0) // the table's ⌘S: after the render that has the cell it was typed in
  useEffect(() => void (saveSoon && save()), [saveSoon])
  // Markdown: Rendered or Raw (the last one picked; a jump to a line: Raw); CSV: Table or Raw, the same way (laki.csv)
  // C32: HTML Source or Page, a sealed frame (a chat's page block's: no script, nothing from the network); a cut one its source
  const [md, csv, html] = [vm?.kind === 'md', vm?.kind === 'csv', vm?.kind === 'html']
  const modeKey = vm?.key ?? 'laki.md'
  const [mode, setMode] = useState<'raw' | 'rendered'>(() => (p.line ? 'raw' : (localStore(modeKey) as 'raw') || vm?.first || 'rendered'))
  const jsonView = !!jshown && !jshown.why
  const rendered = (md || csv || html || jsonView) && mode === 'rendered' && f?.text !== undefined && !((csv || html) && f.cut) // a cut CSV: Raw only; JSON its tree or table when it has one
  const table = csv && rendered
  useEffect(() => void (p.edit && table && body.current?.focus({ preventScroll: true })), [!!p.edit, table]) // ⌘S and Esc from the start
  const pickMode = (m: typeof mode) => (setMode(m), localStore(modeKey, m))
  const lines = useMemo(() => (f?.text === undefined || rendered || p.edit ? [] : highlight(p.path, f.text)), [f, p.path, rendered, !!p.edit]) // colored up to 50 KB
  const cut = p.path.lastIndexOf('/') + 1
  // Outline: a rendered Markdown file's headings (⌘⇧O while the preview has the keyboard). A menu: any click outside
  // closes it, so another file never opens under it
  const [menu, openMenu] = useMenu()
  const outlineAt = useRef<HTMLButtonElement>(null)
  const outline = () => outlineAt.current && openMenu(outlineAt.current.getBoundingClientRect(), outlineItems(body.current), 'right')
  return (
    <div className="preview" tabIndex={-1} onKeyDown={e => e.code === 'KeyO' && e.metaKey && e.shiftKey && !e.altKey && !e.ctrlKey && (e.preventDefault(), e.stopPropagation(), outline())}>
      {menu}
      <div className="pv-head">
        <Icon name="file" />
        <span className="pv-path" data-tip={p.path}>
          {p.path.slice(cut)} <span className="muted">{p.path.slice(0, cut)}</span>
        </span>
        {f && <span className="muted small pv-wide">{sizeText(f.size)}</span>}
        {p.edit ? (
          <>
            <button className="small" disabled={saving} onClick={cancel}>
              Cancel
            </button>
            <button className="small primary" disabled={saving} data-tip="⌘S" onClick={save}>
              {saving ? 'Saving…' : 'Save'}
            </button>
          </>
        ) : (
          <>
        {(json || jsonl) && f?.cut && !full && (
          <button className="small" data-tip="Read it whole, up to 32 MB, for its tree or table (Raw keeps its start)" onClick={loadAll}>
            Load all
          </button>
        )}
        {(md || csv || html || jshown) && f?.text !== undefined && !((csv || html) && f.cut) && (
          <Seg className="small" label="Shown as" at={rendered ? 'rendered' : 'raw'} onPick={pickMode} items={[{ id: 'rendered', label: vm!.shown, off: !!jshown?.why, tip: jshown?.why }, { id: 'raw', label: vm!.source }]} />
        )}
        {book && book.length > 1 && (
          <div className="seg small pv-sheets" role="tablist" aria-label="Sheets">
            {book.map((x, i) => (
              <button key={i} role="tab" aria-selected={x === page} className={x === page ? 'on' : ''} onClick={() => setSheet(i)}>
                {x.name}
              </button>
            ))}
          </div>
        )}
        {md && rendered && (
          <button ref={outlineAt} className="small" data-tip="Go to heading… (⌘⇧O)" onClick={outline}>
            Outline
          </button>
        )}
        {editable && <IconButton icon="pencil" title="Edit here: small changes, ⌘S saves" onClick={startEdit} />}
        <IconButton icon="refresh" title="Reload" onClick={() => setN(x => x + 1)} />
        {(o => o && (
          <button className="small" data-tip={o.own ? 'Open in its app' : o.label} onClick={(o.own && p.onDefault) || p.onOpen}>
            <Icon name={o.own ? 'file' : 'code'} />
            <span className="pv-wide"> {o.label}</span>
          </button>
        ))(headOpen(p.path, !!bridge, p.openLabel))}
          </>
        )}
        <IconButton icon="x" title={keyTip('Close', 'closeTab')} onClick={p.onClose} />
      </div>
      {err && p.edit && <div className="warn small pad">{err}</div>}
      {p.edit && table ? (
        <div
          className="pv-body"
          ref={body}
          onKeyDown={e => {
            if (e.key === 's' && (e.metaKey || e.ctrlKey)) (e.preventDefault(), setSaveSoon(n => n + 1)) // once a cell being typed is in
            else if (e.key === 'Escape' && !(e.target instanceof HTMLInputElement)) (e.preventDefault(), cancel())
          }}
          tabIndex={-1}
        >
          <CsvTable path={p.path} text={p.edit.text} edit onText={text => p.onEdit({ ...p.edit!, text })} />
        </div>
      ) : p.edit ? (
        <textarea
          ref={area}
          className="pv-edit"
          value={p.edit.text}
          wrap="off"
          spellCheck={false}
          autoFocus
          onChange={e => p.onEdit({ ...p.edit!, text: e.target.value })}
          onKeyDown={e => {
            if (e.key === 's' && (e.metaKey || e.ctrlKey)) (e.preventDefault(), save())
            else if (e.key === 'Escape') (e.preventDefault(), cancel())
          }}
        />
      ) : (
      <div className={html && rendered ? 'pv-body pv-paged' : 'pv-body'} ref={body}>
        {err && <div className="warn small pad">{err}</div>}
        {f?.image && (
          <div className="pv-image">
            <img src={f.image} alt={p.path} />
          </div>
        )}
        {html && rendered && pageAsks(f.text!) && (
          <div className="muted small pad">
            Pictures, styles and scripts from other files or the web don't load here.{bridge && p.onDefault && <> <button type="button" className="link small" onClick={p.onDefault}>Open in browser</button></>}
          </div>
        )}
        {html && rendered && <iframe className="pv-page" title={`${name} as a page`} sandbox="" srcDoc={sealed(f.text!)} />}
        {rendered && !html && (table ? <CsvTable path={p.path} text={f.text!} edit={false} onText={() => {}} /> : jsonView ? <Suspense fallback={null}><JsonView shown={jshown!} size={jf!.size} cut={jf!.cut} /></Suspense> : p.comment?.text ? <Suspense fallback={<Markdown src={f.text!} html />}><TextNoted where={{ ws: p.ws ?? '', here: p.storage ? 'storage' : 'workspace', path: p.path }} onComment={p.comment.text}><Markdown src={f.text!} html /></TextNoted></Suspense> : <Markdown src={f.text!} html />)}
        {page && (page.rows.length ? <CsvTable path={p.path} text="" grid={page.rows} edit={false} onText={() => {}} /> : <div className="muted small pad">{page.name} is empty.</div>)}
        {f?.slides && (
          <Suspense fallback={null}>
            <SlidesView deck={f.slides} onNote={p.comment && ((n, el, body) => import('./SlidesView').then(m => p.comment!.send({ path: p.path, line: n, where: `slide ${n}, ${m.elLabel(el)}`, quote: m.elText(el) || m.elLabel(el), body })))} />
          </Suspense>
        )}
        {f?.doc && (
          <Suspense fallback={null}>
            <DocView doc={f.doc} onOpen={bridge && p.onDefault} />
          </Suspense>
        )}
        {!!f?.pdf?.pages.length && (
          <Suspense fallback={null}>
            <PdfView key={p.path} ws={p.ws} path={p.path} doc={f.pdf} here={p.storage ? 'storage' : 'workspace'} shot={p.comment?.shot} onSend={p.comment?.text} />
          </Suspense>
        )}
        {f?.db && p.db && <DbView key={p.path} tables={f.db.tables} read={p.db} onCopy={t => void navigator.clipboard.writeText(t)} />}
        {page?.cut && <div className="muted small pad">Showing the start of this sheet ({page.rows.length - 1} rows). Open it in its app for the rest.</div>}
        {f?.text !== undefined &&
          lines.map((l, i) => (
            <Fragment key={i}>
              <div className={`pv-line ${p.line === i + 1 ? 'at' : ''}${at && i + 1 >= at.from && i + 1 <= at.to ? ' pv-picked' : ''}`} data-n={i + 1} onMouseUp={p.comment ? picked : undefined}>
                <span className="pv-n" {...(p.comment && { role: 'button', 'data-tip': 'Comment on this line', onClick: () => open(i + 1, i + 1, rawLines[i] ?? '') })}>
                  {i + 1}
                </span>
                {l.length ? l.map(([c, t], j) => (c ? <span key={j} className={c}>{t}</span> : t)) : ' '}
                {at && !at.box && at.to === i + 1 && (
                  <button type="button" className="pv-sel-comment" onMouseDown={e => e.preventDefault()} onClick={() => open(at.from, at.to, at.quote)}>
                    <Icon name="message" size={12} /> Comment
                  </button>
                )}
              </div>
              {at?.box && at.to === i + 1 && p.comment && (
                <div className="dl-comment pv-comment" onMouseUp={e => e.stopPropagation()}>
                  <div className="muted small mono pv-quote">{at.from === at.to ? `line ${at.from}` : `lines ${at.from}-${at.to}`}: {at.quote.length > 120 ? `${at.quote.slice(0, 120)}…` : at.quote}</div>
                  <textarea autoFocus rows={3} value={said} placeholder="A comment on this code · ⌘⏎ adds it to the review" onChange={e => setSaid(e.target.value)} onKeyDown={e => (e.stopPropagation(), e.key === 'Escape' ? setAt(null) : e.key === 'Enter' && e.metaKey && go('add'))} />
                  <div className="row">
                    <button className="primary" disabled={!said.trim() || !!busy} onClick={() => go('add')}>
                      Add to the review
                    </button>
                    <button disabled={!said.trim() || !!busy} onClick={() => go('send')}>
                      Send to {p.comment.agent ?? 'the agent'}
                    </button>
                    {noteErr && <span className="warn small">{noteErr}</span>}
                    <span className="grow" />
                    <button className="link small" onClick={() => setAt(null)}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </Fragment>
          ))}
        {f?.cut && <div className="muted small pad">Showing the start of the file. Open it in the editor for the rest.</div>}
        {f && f.text === undefined && !f.image && !book && !f.slides && !f.doc && !f.pdf?.pages.length && !(f.db && p.db) && (
          <FileCard
            path={p.path}
            meta={f.why ? `${sizeText(f.size)} · ${f.why}` : sizeText(f.size)}
            media={f.media}
            src={f.src}
            big={!!f.media && !f.src}
            acts={[...(p.onDefault ? [{ label: 'Open', icon: 'file', run: p.onDefault, primary: true } as FileAct] : []), ...(p.onEditor ? [{ label: 'Open in editor', icon: 'code', run: p.onEditor } as FileAct] : p.readOnly ? [] : [{ label: p.openLabel ?? 'Open in editor', icon: 'code', run: p.onOpen } as FileAct]), ...(p.onReveal ? [{ label: 'Show in Finder', icon: 'folder', run: p.onReveal } as FileAct] : [])]}
          />
        )}
      </div>
      )}
    </div>
  )
}

// ⌘P: find a file in the workspace by a few letters of its name or path; ⇧⌘P (or Tab): its files' text (the daemon's
// fileSearch: git grep), matches grouped by file, Aa / ab / .* for case, whole word and regex, Enter opens it at the line.
// searchAll: This workspace / All in the project (fileSearchAll: each workspace's matches under its name and count, a
// file that differs from its base marked changed; Enter opens it there, onPickIn), kept as laki.searchAll
export type TextFound = { files: { path: string; hits: { line: number; text: string }[]; changed?: true }[]; total: number; cut: boolean }
export type TextFoundAll = { groups: (TextFound & { ws: string; name: string })[]; skipped: { name: string; why: string }[]; cut: boolean }
type TextOpts = { q: string; case?: boolean; word?: boolean; regex?: boolean }
// Search's scopes (⇧⌘P, the text side): the files, the chats (the daemon's chatSearch), your notes and the memory (the
// project's and Settings' global), or all of them in one list; Enter opens a file at its line, a chat in the Reader at
// that message, a note, or the project's Memory
type FindScope = 'files' | 'chats' | 'notes' | 'all'
const SCOPES: [FindScope, string][] = [['files', 'Files'], ['chats', 'Chats'], ['notes', 'Notes & Memory'], ['all', 'All']]
type Extra = { kind: 'chat'; h: ChatHit } | { kind: 'note'; n: NoteItem } | { kind: 'mem'; m: { text: string; project?: string } }
export function FileFinder(p: { files: () => Promise<FileList>; search?: (o: TextOpts) => Promise<TextFound>; searchAll?: (o: TextOpts) => Promise<TextFoundAll>; onPickIn?: (ws: string, path: string, line: number) => void; text?: boolean; where?: string; onPick: (path: string, line?: number) => void; onClose: () => void; chats?: (q: string) => Promise<{ hits: ChatHit[] }>; onChat?: (h: ChatHit) => void; notes?: (q: string) => Promise<NoteItem[]>; onNote?: (id: string) => void; memory?: { text: string; project?: string }[]; onMemory?: (project?: string) => void }) {
  const scoped = !!(p.chats || p.notes || p.memory)
  const [scope, setScope] = useState<FindScope>(() => (scoped ? load<FindScope>('laki.searchScope', 'files') : 'files'))
  const [chatHits, setChatHits] = useState<ChatHit[]>([])
  const [noteHits, setNoteHits] = useState<NoteItem[]>([])
  const wants = (k: Exclude<FindScope, 'all'>) => scope === k || scope === 'all'
  const [text, setText] = useState(!!p.text && !!p.search)
  const [wide, setWide] = useState(() => !!p.searchAll && load<boolean>('laki.searchAll', false)) // All in the project
  const [found2, setFound2] = useState<TextFoundAll | null>(null)
  const [all, setAll] = useState<string[] | null>(null)
  const [err, setErr] = useState('')
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const [opts, setOpts] = useState(() => load<{ case?: boolean; word?: boolean; regex?: boolean }>('laki.searchOpts', {}))
  const [hits, setHits] = useState<TextFound | null>(null)
  const [busy, setBusy] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => void (!text && !all && p.files().then(f => setAll(f?.files ?? []), e => setErr(String(e?.message ?? e)))), [text])
  const found = useMemo(() => (text ? [] : findFiles(q, all ?? [])), [q, all, text])
  // Text: asked 120 ms after the last key, each scope's at once, only the newest answers kept
  const asked = useRef(0)
  useEffect(() => {
    if (!text || !p.search) return
    setErr('')
    if (!q.trim()) return setHits(null), setFound2(null), setChatHits([]), setNoteHits([]), setBusy(false)
    const n = ++asked.current
    const now = () => n === asked.current
    setBusy(true)
    const fail = (e: Error) => now() && setErr(e.message)
    const t = setTimeout(() => {
      const files = !wants('files') ? Promise.resolve().then(() => now() && (setHits(null), setFound2(null))) : wide && p.searchAll ? p.searchAll({ q, ...opts }).then(r => now() && (setFound2(r), setHits(null)), fail) : p.search!({ q, ...opts }).then(r => now() && (setHits(r), setFound2(null)), fail)
      const chats = wants('chats') && p.chats ? p.chats(q.trim()).then(r => now() && setChatHits(r.hits), fail) : Promise.resolve(now() && setChatHits([]))
      const notes = wants('notes') && p.notes ? p.notes(q.trim()).then(r => now() && setNoteHits(r), fail) : Promise.resolve(now() && setNoteHits([]))
      void Promise.allSettled([files, chats, notes]).then(() => now() && setBusy(false))
    }, 120)
    return () => clearTimeout(t)
  }, [q, text, wide, scope, opts.case, opts.word, opts.regex])
  // the memory's lines with every word, here (it's in the view)
  const extra = useMemo<Extra[]>(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    const mem = wants('notes') && words.length ? (p.memory ?? []).filter(m => words.every(w => m.text.toLowerCase().includes(w))).slice(0, 20) : []
    return [...chatHits.map(h => ({ kind: 'chat' as const, h })), ...noteHits.slice(0, 20).map(n => ({ kind: 'note' as const, n })), ...mem.map(m => ({ kind: 'mem' as const, m }))]
  }, [chatHits, noteHits, q, scope, p.memory])
  const openExtra = (x?: Extra) => x && (p.onClose(), x.kind === 'chat' ? p.onChat?.(x.h) : x.kind === 'note' ? p.onNote?.(x.n.id) : p.onMemory?.(x.m.project))
  // each match a row; in All, its workspace's id and name on it too
  const rows = useMemo(
    () =>
      found2
        ? found2.groups.flatMap(g => g.files.flatMap(f => f.hits.map(h => ({ ws: g.ws, wsName: g.name, path: f.path, changed: f.changed, ...h }))))
        : (hits?.files ?? []).flatMap(f => f.hits.map(h => ({ ws: '', wsName: '', path: f.path, changed: f.changed, ...h }))),
    [hits, found2],
  )
  const totals = found2 ? { n: found2.groups.reduce((a, g) => a + g.total, 0), shown: rows.length, cut: found2.cut || found2.groups.some(g => g.cut) } : undefined
  const count = text ? rows.length + extra.length : found.length
  const lb = useListbox(count, i, text ? 'Search in files' : 'Find a file')
  useEffect(() => setI(0), [q, text, hits, found2, scope])
  useEffect(() => void list.current?.querySelector('.ff-item.sel')?.scrollIntoView({ block: 'nearest' }), [i])
  const pick = (path?: string, line?: number, ws?: string) => path && (p.onClose(), ws && p.onPickIn ? p.onPickIn(ws, path, line ?? 1) : p.onPick(path, line))
  const flip = (k: 'case' | 'word' | 'regex') => setOpts(o => (n => (keep('laki.searchOpts', n), n))({ ...o, [k]: !o[k] || undefined }))
  const mark = (path: string, hits: number[]) => {
    const at = path.lastIndexOf('/') + 1
    const span = (from: number, to: number) =>
      [...path.slice(from, to)].map((c, k) => (hits.includes(from + k) ? <b key={k}>{c}</b> : c))
    return (
      <>
        <span className="ff-name">{span(at, path.length)}</span> <span className="muted">{span(0, at)}</span>
      </>
    )
  }
  // a line's match in bold: the regex's first, else the text's (any case unless Aa); built once per query
  const re = useMemo(() => {
    try {
      return q ? new RegExp(opts.regex ? q : q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), opts.case ? '' : 'i') : null
    } catch {
      return null
    }
  }, [q, opts.regex, opts.case])
  const lit = (line: string) => {
    const m = re ? re.exec(line) : null
    const from = m && m[0] ? Math.max(0, m.index - 40) : 0
    const cut = from ? `…${line.slice(from)}` : line
    if (!m || !m[0]) return cut.trimStart()
    const at = m.index - from + (from ? 1 : 0)
    return (
      <>
        {cut.slice(0, at).trimStart()}
        <b>{cut.slice(at, at + m[0].length)}</b>
        {cut.slice(at + m[0].length)}
      </>
    )
  }
  let last = ''
  let lastWs = ''
  return (
    <div className="overlay top" onMouseDown={e => e.target === e.currentTarget && p.onClose()}>
      <div className={`finder ${text ? 'ff-text' : ''}`} role="dialog" aria-label={text ? 'Search in files' : 'Find a file'}>
        <div className="ff-bar">
          <input
            ref={input}
            autoFocus
            value={q}
            {...lb.box}
            placeholder={text ? `Search in ${p.where ?? 'its files'}` : all ? `Find a file (${all.length.toLocaleString()} files)` : 'Find a file…'}
            spellCheck={false}
            onChange={e => setQ(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                setI(x => Math.max(0, Math.min(count - 1, x + (e.key === 'ArrowDown' ? 1 : -1))))
              } else if (e.key === 'Enter') {
                e.preventDefault() // or its keypress reaches the terminal focused after the finder closes
                text ? (i < rows.length ? (r => r && pick(r.path, r.line, r.ws))(rows[i]) : openExtra(extra[i - rows.length])) : pick(found[i]?.path)
              } else if (e.key === 'Tab' && p.search && !e.shiftKey) (e.preventDefault(), setText(t => !t))
              else if (e.key === 'Escape') (e.stopPropagation(), p.onClose())
            }}
          />
          {text && (
            <span className="ff-opts" role="group" aria-label="Search options">
              {(
                [
                  ['case', 'Aa', 'Match case'],
                  ['word', 'ab', 'Whole words'],
                  ['regex', '.*', 'Regular expression'],
                ] as const
              ).map(([k, l, tip]) => (
                <button key={k} type="button" className={`ff-opt ${opts[k] ? 'on' : ''}`} aria-pressed={!!opts[k]} aria-label={tip} data-tip={tip} onMouseDown={e => e.preventDefault()} onClick={() => (flip(k), input.current?.focus())}>
                  {l}
                </button>
              ))}
            </span>
          )}
        </div>
        {p.search && (
          <div className="ff-modes muted small">
            <button type="button" className={`link small ${!text ? 'on' : ''}`} aria-pressed={!text} onMouseDown={e => e.preventDefault()} onClick={() => setText(false)}>
              Files
            </button>
            <button type="button" className={`link small ${text ? 'on' : ''}`} aria-pressed={!!text} onMouseDown={e => e.preventDefault()} onClick={() => setText(true)}>
              Text
            </button>
            {text && scoped && (
              <span className="ff-scope seg" role="radiogroup" aria-label="What to search">
                {SCOPES.filter(([k]) => k === 'files' || k === 'all' || (k === 'chats' ? !!p.chats : !!(p.notes || p.memory))).map(([k, l]) => (
                  <button key={k} type="button" role="radio" aria-checked={scope === k} className={scope === k ? 'on' : ''} onMouseDown={e => e.preventDefault()} onClick={() => (setScope(k), keep('laki.searchScope', k), input.current?.focus())}>
                    {l}
                  </button>
                ))}
              </span>
            )}
            {text && p.searchAll && wants('files') && (
              <span className="ff-scope seg" role="radiogroup" aria-label="Where to search">
                {([[false, 'This workspace'], [true, 'All in the project']] as const).map(([v, l]) => (
                  <button key={l} type="button" role="radio" aria-checked={wide === v} className={wide === v ? 'on' : ''} onMouseDown={e => e.preventDefault()} onClick={() => (setWide(v), keep('laki.searchAll', v), input.current?.focus())}>
                    {l}
                  </button>
                ))}
              </span>
            )}
            <span className="grow" />
            {text && found2 && totals && <span>{totals.cut ? `the first ${totals.shown} of ${totals.n.toLocaleString()} results` : `${totals.n} ${totals.n === 1 ? 'result' : 'results'} in ${found2.groups.length} ${found2.groups.length === 1 ? 'workspace' : 'workspaces'}`}</span>}
            {text && hits && <span>{hits.cut ? `the first ${rows.length} of ${hits.total.toLocaleString()} results` : `${hits.total} ${hits.total === 1 ? 'result' : 'results'} in ${hits.files.length} ${hits.files.length === 1 ? 'file' : 'files'}`}</span>}
            {text && busy && <span className="btn-spin" role="status" aria-label="Searching" />}
          </div>
        )}
        {(!text || (!busy && q.trim())) && <ResultCount n={count} q={q} />}
        <div className="ff-list" ref={list} {...lb.list}>
          {err && <div className="warn small pad">{err}</div>}
          {!text && !all && !err && <div className="muted small pad">Loading the files…</div>}
          {!text &&
            found.map((f, k) => (
              <div key={f.path} className={`ff-item ${k === i ? 'sel' : ''}`} onMouseEnter={() => setI(k)} {...lb.row(k, () => pick(f.path))}>
                <Icon name="file" />
                {mark(f.path, f.hits)}
              </div>
            ))}
          {text && found2 && found2.skipped.length > 0 && <div className="muted small pad">Not searched: {found2.skipped.map(s => `${s.name} (${s.why})`).join(', ')}</div>}
          {text &&
            rows.map((r, k) => {
              const group = found2 && r.ws !== lastWs && ((lastWs = r.ws), (last = ''), found2.groups.find(g => g.ws === r.ws))
              const head = r.path !== last && ((last = r.path), true)
              return (
                <Fragment key={`${r.ws}:${r.path}:${r.line}:${k}`}>
                  {group && (
                    <div className="ff-ws" aria-hidden>
                      <Icon name="fork" />
                      <b>{group.name}</b>
                      <span className="sp-count">{group.total}</span>
                    </div>
                  )}
                  {head && (
                    <div className="ff-file" aria-hidden>
                      <Icon name="file" />
                      {mark(r.path, [])}
                      {r.changed && <span className="ff-changed" data-tip="It differs from this workspace's base">changed</span>}
                      <span className="sp-count">{(found2 ? found2.groups.find(g => g.ws === r.ws) : hits)?.files.find(f => f.path === r.path)?.hits.length}</span>
                    </div>
                  )}
                  <div className={`ff-item ff-hit ${k === i ? 'sel' : ''}`} onMouseEnter={() => setI(k)} {...lb.row(k, () => pick(r.path, r.line, r.ws))} aria-label={`${r.path}, line ${r.line}: ${r.text.trim()}${r.wsName ? `, ${r.wsName}` : ''}`}>
                    <span className="ff-line">{r.line}</span>
                    <span className="ff-hit-text mono">{lit(r.text)}</span>
                  </div>
                </Fragment>
              )
            })}
          {!text && all && !found.length && <div className="muted small pad">{q ? 'No file matches.' : 'No files here.'}</div>}
          {text && !q.trim() && <div className="muted small pad">{scope === 'chats' ? 'Type to search every chat Laki knows.' : scope === 'notes' ? 'Type to search your notes and memory.' : scope === 'all' ? 'Type to search the files, chats, notes and memory.' : 'Type to search the text of its files (what git ignores is left out).'} Tab: find a file by its name.</div>}
          {text &&
            extra.map((x, j) => {
              const k = rows.length + j
              const head = j === 0 || extra[j - 1].kind !== x.kind
              return (
                <Fragment key={`x:${x.kind}:${j}`}>
                  {head && <div className="ff-ws" aria-hidden>{x.kind === 'chat' ? <><Icon name="robot" /><b>Chats</b></> : x.kind === 'note' ? <><Icon name="note" /><b>Notes</b></> : <><Icon name="memory" /><b>Memory</b></>}</div>}
                  <div className={`ff-item ff-hit ${k === i ? 'sel' : ''}`} onMouseEnter={() => setI(k)} {...lb.row(k, () => openExtra(x))}>
                    {x.kind === 'chat' ? (
                      <>
                        <Icon name={x.h.who === 'you' ? 'user' : x.h.who === 'tool' ? 'terminal' : 'robot'} />
                        <span className="ff-hit-text">{lit(x.h.text)}</span>
                        <span className="cs-where small muted">{x.h.name}{x.h.only && ' · its last answer'}</span>
                      </>
                    ) : x.kind === 'note' ? (
                      <>
                        <span className="ff-hit-text">
                          <b>{x.n.title || 'Untitled'}</b> <span className="muted">{lit(x.n.preview)}</span>
                        </span>
                      </>
                    ) : (
                      <span className="ff-hit-text">{lit(x.m.text)}</span>
                    )}
                  </div>
                </Fragment>
              )
            })}
          {text && q.trim() && !busy && !rows.length && !extra.length && (hits || found2 || !wants('files')) && <div className="muted small pad">No matches{found2 ? ' in its workspaces' : ''}.</div>}
        </div>
        <div className="ff-foot muted small">↑↓ move · ⏎ open{text ? ' at the line' : ''} · Tab {text ? 'files by name' : 'search the text'} · Esc close</div>
      </div>
    </div>
  )
}
