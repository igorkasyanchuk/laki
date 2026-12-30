// U5: the Ship sheet (a workspace's Ship): on the left what goes in the commit (the uncommitted files, each with a box,
// its +/− and its diff a click away), on the right the commit's and the PR's words (shipDraft's to start: no model
// asked) and the PR's switches; a line on top with what to know first (Done check, Collision radar, behind its base)
import { migrationWords } from '../../shared/overlap'
import type { Call } from '../../shared/api'
import { type HTMLAttributes, type PointerEvent, useEffect, useRef, useState, type ReactNode } from 'react'
import { ShipBody } from './ShipBody'
import { redBefore, type SecretFound, type TabView, type WorkspaceView } from '../../shared/types'
import { HeldTurn } from './HeldTurn'
import type { SplitLayer } from '../../shared/split'
import { clipHash } from '../../shared/osc52'
import { DiffRows, openRows, diffByFile, type FileDiff, lineClass, NO_DIFF, RiskMark } from './Diff'
import { risksOf } from '../../shared/walk'
import { lineDiff } from '../../shared/ask'
import { type Weakened, weakenedLine } from '../../shared/shipTests'
import { trailersToAdd, withCloses, withoutCloses, msgParts } from '../../shared/prTemplate'
import { Modal } from './panels'
import { ShipMessage, TitleCount } from './ShipMessage'
import { ShipSteps } from './ShipSteps'
import type { ShipRun } from '../../shared/shipSteps'
import { aheadWords, dragHeight, flickTo, nearestOf, proofRenewed, type ShipCheck, shipChecks, shipEdited, type ShipFields, shipKept, shipOver, shipPrimary } from './text'
import { ChipsInput } from './ChipsInput'
import { type Bases, ShipBase } from './ShipBase'
import { baseState, reviewersLast } from './shipPick'
import { QuickCheck } from './QuickCheck'
import './ship.css'
import { Ghosts, Icon, keep, load as kept } from './ui'
import { Glyph } from './Glyph'
import { haptic } from './haptic'

type Draft = { title: string; message: string; body: string; files: { path: string; status: string; add: number; del: number }[]; ahead: number; base: string; stacked?: true; branch: string; secrets?: SecretFound[]; unscanned?: string[]; secretsFailed?: true; proof?: 'yes' | 'stale'; checked?: string; walk?: string; owners?: string[]; grown?: { was: Size; now: Size }; closes?: { number: number; title: string }; trailers?: string[]; hooks?: string[]; weakened?: Weakened[]; hidden?: string[] }
type Size = { files: number; lines: number }
// Update description (shipBody): the PR's description now, the new draft, edited (not the one Laki wrote: you pick)
type BodyPick = { current: string; draft: string; edited: boolean }
export type ShipMode = 'commit' | 'push' | 'pr'
const SPLIT_FROM = 12 // files changed past which Ship offers Split into stack…
// the sheet's size (laki.shipDetent, as you left it): Peek, a strip with what to know and the primary, what's under it
// in sight and in reach; Half; Full, everything. ⌥↑ and ⌥↓ (not in the PR body) or its control step between them
type Detent = 'peek' | 'half' | 'full'
const DETENTS: Detent[] = ['peek', 'half', 'full']
// V5: a drag of its grabber: the sheet's height follows it (up taller, down smaller), past Peek or Full on a rubber band
// (a quarter of the way); a detent crossed on the way taps the trackpad (haptic alignment); let go, the detent nearest
// where it's heading (its height 200 ms on at the last 80 ms' speed: a flick down goes down a short drag), the spring
// settling it from there. ponytail: Peek's and Full's heights guessed but for the one it's at (Peek a strip, Full the
// sheet's max-height); measuring them would mean drawing each
type Drag = { y0: number; h0: number; el: HTMLElement; at: Detent; heights: Record<Detent, number>; samples: { t: number; y: number }[]; moved: boolean }
const PEEK_H = 132
const withProof = (body: string, md: string) => (md && !body.includes(md) ? [body.trimEnd(), md].filter(Boolean).join('\n\n') : body) // the section at the end, once
export type ShipAsk = { message: string; files?: string[]; title?: string; body?: string; draft: boolean; base?: string; reviewers?: string[]; mode: ShipMode; autoLand: boolean; autoFix: boolean; allowSecrets?: string[]; allowHooks?: true | 'skip'; proof?: boolean; walk?: boolean }
// Add reading order, per project (laki.shipWalk: the ones it's on for): off until you tick it
const WALK_KEY = 'laki.shipWalk'
const walkSaved = (): Record<string, true> => {
  try {
    return JSON.parse(localStorage.getItem(WALK_KEY) ?? '{}') ?? {}
  } catch {
    return {}
  }
}

export function ShipSheet({ ws, title, busy, land, merge, held, paused, onLine, call, onClose, onShip, onMerge, onLand, onUpdate, onPull, onOverlaps, onShow, onAgent }: { onAgent?: (text: string) => Promise<unknown> /* U351: ShipSteps' */; onShow?: (tab: string) => void /* V106: it stays and shows the ship's steps; this shows its terminal. None (a phone): it closes, the terminal in front */; onPull?: () => Promise<unknown> /* F100 */; ws: WorkspaceView; paused?: ReactNode /* R122: its GitOpStrip (Resolve, Continue), in Ship's place */; title: string; busy?: ReactNode; land: boolean; merge: boolean; held: TabView[] /* U50: its tabs whose last turn Risk Hold holds */; onLine: (t: TabView) => void; call: Call; onClose: () => void; onShip: (a: ShipAsk) => Promise<unknown>; onMerge: () => void; onLand: () => void; onUpdate?: () => Promise<unknown>; onOverlaps?: () => void }) {
  const [runs, setRuns] = useState(() => (ws.ship && !ws.ship.end ? ws.ship.tab : undefined)) // V106: the ship on screen: one at work as it opens too
  const seen = useRef<ShipRun>(undefined) // that ship as last seen: the view drops it 10 minutes after its end
  if (ws.ship && ws.ship.tab === runs) seen.current = ws.ship
  const run = seen.current?.tab === runs ? seen.current : undefined
  const lost = !!run && !run.end && ws.ship?.tab !== runs // the daemon started again, or another ship took its place: no end will come
  const [d, setD] = useState<Draft | null>(null)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [prTitle, setPrTitle] = useState('')
  const [body, setBody] = useState('')
  const [base, setBase] = useState('')
  const [bases, setBases] = useState<Bases>() // U188: none read: nothing is said of the base
  const [sure, setSure] = useState<string>() // a base you say is there
  useEffect(() => void call<Bases>('baseBranches', { ws: ws.id }).then(setBases, () => {/* not read: no warning, no block */}), [ws.id])
  const [reviewers, setReviewers] = useState('')
  const [last] = useState(() => reviewersLast(ws.project))
  const [draft, setDraft] = useState(false)
  const [closeOn, setCloseOn] = useState(false) // Close #n when merged: its Closes #n at the body's end (API 289: shipDraft's closes)
  const [proofOn, setProofOn] = useState(false) // Add what Laki checked: the last Done check's section at the body's end, there to edit (on as it opens when it's current)
  const [walkOn, setWalkOn] = useState(() => !!walkSaved()[ws.project]) // Add reading order: the daemon adds the kept Walk through (ship's walk), never text from here
  const walkSet = (on: boolean) => (setWalkOn(on), localStorage.setItem(WALK_KEY, JSON.stringify((s => (on ? (s[ws.project] = true) : delete s[ws.project], s))(walkSaved()))))
  const [autoLand, setAutoLand] = useState(!!ws.autoLand)
  const [autoFix, setAutoFix] = useState(!!ws.autoFix)
  const [on, setOn] = useState<Set<string>>(new Set())
  const [open, setOpen] = useState<string | null>(null)
  const [diffs, setDiffs] = useState<Map<string, FileDiff> | null>(null)
  // U47: a Quick check's line, in its file's diff open in the sheet: scrolled to (the nearest one there), lit a moment
  const [spot, setSpot] = useState<{ path: string; line: number } | null>(null)
  const spotAt = useRef<HTMLDivElement>(null)
  const spotDone = useRef<typeof spot>(null) // once a click: not as the diffs are read again
  useEffect(() => {
    if (!spot || spot === spotDone.current || open !== spot.path || !diffs) return
    if (openRows(spotAt.current, 'new', spot.line)) return (t => () => clearTimeout(t))(setTimeout(() => setSpot(s => s && { ...s }), 60)) // a long file's block, drawn first (U125)
    const far = (x: HTMLElement) => Math.abs(Number(x.dataset.new) - spot.line)
    const el = [...(spotAt.current?.querySelectorAll<HTMLElement>('[data-new]') ?? [])].reduce<HTMLElement | undefined>((a, x) => (a && far(a) <= far(x) ? a : x), undefined)
    if (!el) return
    spotDone.current = spot
    el.scrollIntoView({ block: 'center' })
    el.classList.add('fr-flash')
    const t = setTimeout(() => el.classList.remove('fr-flash'), 1600)
    return () => (clearTimeout(t), el.classList.remove('fr-flash'))
  }, [spot, open, diffs])
  // U5: hunks left out of a file changed in place (its diff's boxes); a new read of the diffs forgets them (their indexes
  // move), and a file that had some left out is unpicked then: nothing you left out goes without a new pick
  const [cut, setCut] = useState<Map<string, Set<number>>>(new Map())
  useEffect(() => void (cut.size && (setOn(o => new Set([...o].filter(p => !cut.get(p)?.size))), setCut(new Map()))), [diffs])
  const hunkSet = (path: string, i: number, keep: boolean) => {
    const n = diffs?.get(path)?.hunks.length ?? 0
    const s = on.has(path) ? new Set(cut.get(path)) : new Set([...Array(n).keys()]) // a file not picked: only the hunk you tick
    keep ? s.delete(i) : s.add(i)
    setCut(m => new Map(m).set(path, s))
    setOn(o => (x => (s.size < n ? x.add(path) : x.delete(path), x))(new Set(o))) // every hunk out: the file out
  }
  const [risks, setRisks] = useState<Map<string, string[]>>(new Map()) // riskOf's words per file (walk.ts): a mark, nothing more
  const [going, setGoing] = useState<ShipMode | null>(null)
  // the secret check's finds (the draft's, then a ship's that stopped), the ones you said aren't (their hashes), the last try
  const [found, setFound] = useState<SecretFound[]>([])
  const [ok, setOk] = useState<Set<string>>(new Set())
  const [tried, setTried] = useState<ShipMode | null>(null)
  // S8: hooks the branch changed that Ship's git would run as you, until you say Run them or Skip them (this ship only)
  const [hooks, setHooks] = useState<string[]>([])
  const [hookPick, setHookPick] = useState<'run' | 'skip' | ''>('')
  const [hookView, setHookView] = useState<{ path: string; fd?: FileDiff | null /* null: not in the diff (a file git ignores) */ } | null>(null)
  const viewHook = (path: string) =>
    hookView?.path === path ? setHookView(null) : (setHookView({ path }), call<{ diff: string }>('diff', { ws: ws.id }).then(r => setHookView(v => (v?.path === path ? { path, fd: diffByFile(r.diff).get(path) ?? null } : v)), () => setHookView(v => (v?.path === path ? { path, fd: NO_DIFF } : v))))
  const [updating, setUpdating] = useState(false) // Update from <base> at work: the sheet's buttons wait
  const [pulling, setPulling] = useState(false)
  const [drafting, setDrafting] = useState(false) // ✨ Draft from diff at work (Laki AI: shipDraftAi)
  const [mine, setMine] = useState<{ msg: string; title: string; body: string } | null>(null) // the words before Laki AI's, for Restore
  const [told, setTold] = useState(false) // it conflicted: its agent was asked to merge (once is enough)
  const [det, setDetNow] = useState<Detent>(() => (x => (DETENTS.includes(x) ? x : 'full'))(kept<Detent>('laki.shipDetent', 'full')))
  const setDet = (x: Detent) => (setDetNow(x), keep('laki.shipDetent', x))
  const stepDet = (by: number) => setDet(DETENTS[Math.min(2, Math.max(0, DETENTS.indexOf(det) + by))])
  const [added, setAdded] = useState(0) // U150: a check box added to the description: shown
  const drag = useRef<Drag | null>(null) // V5: the grabber's drag, from its press
  const grabDown = (e: PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget.closest<HTMLElement>('.modal')
    if (!el || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const h0 = el.getBoundingClientRect().height
    const max = Number.parseFloat(getComputedStyle(el).maxHeight) || innerHeight * 0.88
    const heights = { peek: det === 'peek' ? h0 : PEEK_H, half: det === 'half' ? h0 : innerHeight * 0.5, full: det === 'full' ? h0 : max }
    drag.current = { y0: e.clientY, h0, el, at: det, heights, samples: [{ t: e.timeStamp, y: e.clientY }], moved: false }
  }
  const grabMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    const dy = e.clientY - d.y0
    if (!d.moved && Math.abs(dy) < 8) return
    d.moved = true
    d.el.toggleAttribute('data-dragging', true)
    d.samples = [...d.samples.filter(s => e.timeStamp - s.t <= 80), { t: e.timeStamp, y: e.clientY }]
    const h = dragHeight(d.h0 - dy, d.heights.peek, d.heights.full)
    d.el.style.height = `${Math.round(h)}px`
    const near = nearestOf(h, d.heights)
    if (near !== d.at) (d.at = near), haptic('alignment') // once per detent crossed
  }
  const grabEnd = (e: PointerEvent<HTMLDivElement>, cancel = false) => {
    const d = drag.current
    drag.current = null
    if (!d) return
    d.el.removeAttribute('data-dragging')
    d.el.style.height = '' // the class's height again: the spring takes it from here
    if (cancel) return
    if (!d.moved) return setDet(det === 'full' ? 'half' : 'full') // a click: Half or Full
    const recent = [...d.samples.filter(s => e.timeStamp - s.t <= 80), { t: e.timeStamp, y: e.clientY }] // held still before letting go: no flick
    const first = recent[0], last = recent.at(-1)!
    const v = last.t > first.t ? (last.y - first.y) / (last.t - first.t) : 0
    const to = flickTo(dragHeight(d.h0 - (e.clientY - d.y0), d.heights.peek, d.heights.full), v, d.heights)
    if (to !== det) setDet(to)
  }
  // X9b: Split into stack… (over SPLIT_FROM files changed): the plan's layers shown first, then Make n workspaces (wsSplitApply)
  const [split, setSplit] = useState<SplitLayer[] | 'busy' | null>(null)
  const [pick, setPick] = useState<BodyPick | null>(null) // Update description's draft against the PR's, until a yes
  const [picking, setPicking] = useState(false)
  const [bodyDone, setBodyDone] = useState('')
  const [splitWhy, setSplitWhy] = useState('')
  // the files and their diff (the uncommitted one at once: a file's peek shows it, and its Read with care marks); again
  // after an update: the files and the finds anew, what you typed and ticked kept (a file new since: ticked)
  const [fresh, setFresh] = useState<ShipFields>() // U103: the draft as it came; what differs from it is yours, kept
  const [again, setAgain] = useState(false) // yours from before are in it
  const fill = (x: Draft, f: ShipFields) => {
    setMsg(f.message), setPrTitle(f.title), setBody(f.body), setBase(f.base), setReviewers(f.reviewers), setDraft(f.draft)
    setOn(new Set(x.files.map(y => y.path).filter(p => !f.off.includes(p))))
    setCloseOn(!!x.closes && withCloses(f.body, x.closes.number) === f.body)
    setProofOn(!!x.checked && f.body.includes(x.checked))
  }
  const opened = (x: Draft) => {
    const body = (b => (x.closes ? withCloses(b, x.closes.number) : b))(x.proof === 'yes' && x.checked ? withProof(x.body, x.checked) : x.body)
    const f: ShipFields = { message: x.message, title: x.title, body, base: x.base, reviewers: (x.owners ?? []).join(','), draft: false, off: [] }
    const was = shipKept.get(ws.id)
    const mine = { ...was?.fields, ...(was?.fields.body !== undefined && was.proof && { body: proofRenewed(was.fields.body, was.proof, x.proof === 'yes' || x.checked === was.proof ? x.checked : undefined) }) }
    setD(x), setFresh(f), setFound(x.secrets ?? []), setHooks(x.hooks ?? [])
    const over = shipOver(f, mine, x.files.map(y => y.path))
    fill(x, over), setAgain(Object.keys(shipEdited(over, f)).length > 0)
  }
  useEffect(() => {
    if (!fresh || !d) return
    // a file with a hunk left out: left out whole next time (its boxes aren't kept), or that hunk would go
    const off = d.files.map(f => f.path).filter(p => !on.has(p) || !!cut.get(p)?.size)
    const fields = shipEdited({ message: msg, title: prTitle, body, base, reviewers, draft, off }, fresh)
    const was = shipKept.get(ws.id) // opened again as that ship runs, nothing changed: still its words
    const proof = [d.checked, was?.proof].find(p => p && body.includes(p)) // what Laki checked, as it says now: renewed when it's opened again
    if (Object.keys(fields).length) shipKept.set(ws.id, was?.tab && JSON.stringify(was.fields) === JSON.stringify(fields) ? was : { fields, proof })
    else shipKept.delete(ws.id)
  }, [fresh, d, msg, prTitle, body, base, reviewers, draft, on, cut])
  const load = (again = false) => {
    call<Draft>('shipDraft', { ws: ws.id }).then(
      x =>
        again
          ? (setOn(o => new Set(x.files.map(f => f.path).filter(p => o.has(p) || !d?.files.some(f => f.path === p)))), setD(x), setFound(x.secrets ?? []))
          : opened(x),
      e => setErr(String(e?.message ?? e)),
    )
    call<{ diff: string }>('diff', { ws: ws.id, uncommitted: true }).then(r => (setDiffs(diffByFile(r.diff)), setRisks(risksOf(r.diff))), () => setDiffs(new Map()))
  }
  useEffect(() => load(), [ws.id])
  const update = () => {
    if (!onUpdate || updating || going) return
    setUpdating(true)
    setErr('')
    onUpdate()
      .then(r => ((r as { told?: boolean } | undefined)?.told && setTold(true), load(true)), e => setErr(String((e as Error)?.message ?? e)))
      .finally(() => setUpdating(false))
  }
  const peek = (path: string) => setOpen(o => (o === path ? null : path))
  const all = d?.files ?? []
  const picked = all.filter(f => on.has(f.path))
  const hunks = Object.fromEntries(picked.flatMap(f => (c => (c?.size ? [[f.path, (diffs?.get(f.path)?.hunks ?? []).flatMap((h, i) => (c.has(i) ? [] : [clipHash(h)]))]] : []))(cut.get(f.path)))) // U15: each by its fingerprint: one the file's edit since moved or changed is refused
  const nothing = !picked.length && !d?.ahead
  const shown = found.filter(f => (f.commit || on.has(f.file)) && !ok.has(f.hash)) // an unticked file's aren't committed; a commit's goes with the push
  // the primary (and ⌘↵): Open PR, Push to PR, Merge (App's prAct: its confirm, Touch ID, an extension's gate) or Merge
  // when green (its switch, asked as it's turned on), by the PR as the view has it
  const first = shipPrimary(ws.pr, !!picked.length || !!d?.ahead, { merge, land }, !!ws.autoLand)
  const primary = () => (first.act === 'merge' ? (onClose(), onMerge()) : first.act === 'land' ? (onClose(), onLand()) : void go(first.act))
  const ships = first.act === 'pr' || first.act === 'push'
  const noBase = first.act === 'pr' && base !== d?.base && sure !== base && ['local', 'unknown'].includes(baseState(base, bases)) // U188: gh would refuse it after the push
  const primaryOff = !!going || updating || noBase || (ships ? !!paused || nothing || !msgParts(msg).subject.trim() : false)
  const go = async (mode: ShipMode, allow = ok) => {
    if (!msgParts(msg).subject.trim() || going || updating || nothing || paused) return
    setGoing(mode)
    setTried(mode)
    try {
      // the files as ticked, always: one an agent wrote since the sheet opened isn't in it, so it stays out
      const r = await onShip({ message: msg.trim(), files: picked.map(f => f.path), ...(Object.keys(hunks).length && { hunks }), title: prTitle.trim() || undefined, body, draft, base: base.trim() && base.trim() !== d?.base ? base.trim() : undefined, reviewers: reviewers.split(/[\s,]+/).filter(Boolean), mode, autoLand, autoFix, ...(allow.size && { allowSecrets: [...allow] }), ...(hookPick && { allowHooks: hookPick === 'run' ? true : 'skip' }), proof: false /* the section is in the body, as you left it */, ...(walkOn && d?.walk && { walk: true }) })
      const again = (r as { secrets?: SecretFound[] } | undefined)?.secrets
      if (again) setFound(again)
      const tab = (r as { id?: string } | undefined)?.id
      if (tab && onShow) setRuns(tab)
      if (tab && shipKept.has(ws.id)) shipKept.set(ws.id, { ...shipKept.get(ws.id)!, tab, project: mode === 'pr' ? ws.project : undefined }) // until it went well: a hook or a push that fails keeps your words
      const hk = (r as { hooks?: string[] } | undefined)?.hooks
      if (hk) setHooks(hk), setDet('full')
    } catch (e) {
      setErr(String((e as Error)?.message ?? e))
    } finally {
      setGoing(null)
    }
  }
  const fixtures = shown.filter(f => f.test) // S92: one yes for them all
  // Not a secret: remembered as it ships; the last one of a stopped ship's ships it again at once
  const notSecret = (...f: SecretFound[]) => {
    const allow = new Set([...ok, ...f.map(x => x.hash)])
    setOk(allow)
    if (tried && !shown.some(x => !allow.has(x.hash))) void go(tried, allow)
  }
  // what to know first: the Done check, the radar's overlaps (a click: Check overlaps over the sheet), how far its base
  // went on (Update from <base>: the status bar's ↓n merge, or its agent told when it conflicts)
  const splitPeek = () => (setSplit('busy'), setSplitWhy(''), void call('splitPlan', { ws: ws.id }).then(p => (p.layers.length > 1 ? setSplit(p.layers) : (setSplit(null), setSplitWhy('Its diff is one layer: nothing to split'))), (e: Error) => (setSplit(null), setSplitWhy(e.message))))
  const splitGo = (shown: SplitLayer[]) => (setSplit('busy'), void call('wsSplitApply', { ws: ws.id, layers: shown.map(l => l.files.map(f => f.path)) }).then(r => (setSplit(null), setSplitWhy(`Made ${r.made.length} stacked workspaces: ${r.made.map(m => m.name).join(', ')}`)), (e: Error) => (setSplit(null), setSplitWhy(e.message))))
  const bodyPeek = () => (setPicking(true), setErr(''), void call('shipBody', { ws: ws.id }).then(r => setPick(r), (e: Error) => setErr(e.message)).finally(() => setPicking(false)))
  const bodyGo = (p: BodyPick) => (setPicking(true), setErr(''), void call('shipBody', { ws: ws.id, body: p.draft, replace: p.edited }).then(() => (setPick(null), setBodyDone("The PR's description is updated"), load(true)), (e: Error) => setErr(e.message)).finally(() => setPicking(false)))
  // F121: migrations that clash, the radar on or off: looked for once as the sheet opens
  const [clash, setClash] = useState<string>()
  useEffect(() => void (ws.kind === 'worktree' && !ws.host && call('overlapCheck', { ws: ws.id }).then(l => (c => c && setClash(migrationWords(c, c.ws ? ' in another workspace' : ` on ${c.base}`)))(l.find(c => c.migration)), () => {})), [ws.id]) // it couldn't: the radar's own words stay
  const checks = shipChecks({ migration: clash, remote: ws.remoteAhead?.n, check: redBefore(ws.check) ? 'known' : ws.check?.status, overlaps: ws.overlaps?.length ?? 0, behind: ws.stat?.behind ?? 0, base: ws.base, grown: d?.grown, files: (ws.stat?.files ?? 0) > SPLIT_FROM ? ws.stat!.files : undefined })
  // a chip's button: what it does, off meanwhile, its tip, at work
  const acts: Record<ShipCheck['key'], { do?: () => void; off?: boolean; tip?: string; busy?: boolean } | undefined> = {
    check: undefined,
    pull: { do: onPull && (() => (setPulling(true), void onPull().finally(() => setPulling(false)))), off: pulling || !!going, busy: pulling, tip: ws.remoteAhead && `${aheadWords(ws.remoteAhead)} Pull them in before you push` },
    overlaps: { do: onOverlaps, tip: 'The files changed here and in another workspace' },
    base: {
      do: onUpdate && update,
      off: updating || told || !!going,
      busy: updating,
      tip: told ? 'Its agent was asked to merge it in and resolve the conflicts' : ws.stat?.clean === false ? `Merging ${ws.base} in conflicts: its agent is asked to merge it and resolve them` : `Merge ${ws.base} into this branch`,
    },
    body: { do: bodyPeek, off: picking, busy: picking },
    split: { do: splitPeek, off: split === 'busy', busy: split === 'busy' },
  }
  if (runs && onShow && !lost)
    return (
      <Modal title={title} onClose={onClose} wide sheet modeless className="ship-sheet ship-peek">
        <ShipSteps ws={ws.id} run={run} lab={ws.pr?.forge === 'gitlab'} onAgent={onAgent} onShow={() => (onClose(), onShow(runs))} onBack={() => (setRuns(undefined), load(true))} onClose={onClose} />
      </Modal>
    )
  return (
    <Modal title={title} onClose={onClose} wide sheet modeless={det === 'peek'} className={`ship-sheet ship-${det}`}>
      <div className="ship" onKeyDown={e => (e.key === 'Enter' && (e.metaKey || e.ctrlKey) ? (e.preventDefault(), !primaryOff && primary()) : e.altKey && /^Arrow(Up|Down)$/.test(e.key) && !(e.target as HTMLElement).closest('textarea, input') && (e.preventDefault(), stepDet(e.key === 'ArrowUp' ? 1 : -1)))}>
        <div
          role="button"
          tabIndex={0}
          className="ship-grab"
          aria-label="Toggle sheet height"
          data-tip="Click: Half or Full · drag down or up"
          onPointerDown={grabDown}
          onPointerMove={grabMove}
          onPointerUp={e => grabEnd(e)}
          onPointerCancel={e => grabEnd(e, true)}
          onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && !e.metaKey && !e.ctrlKey && !e.altKey && (e.preventDefault(), setDet(det === 'full' ? 'half' : 'full'))} // ⌘↩ still ships
        />
        <div className="seg ship-det" role="group" aria-label="Sheet size (⌥↑ ⌥↓)">
          {DETENTS.map(x => (
            <button key={x} type="button" className={det === x ? 'on' : ''} aria-pressed={det === x} onClick={() => setDet(x)}>
              {x === 'peek' ? 'Peek' : x === 'half' ? 'Half' : 'Full'}
            </button>
          ))}
        </div>
        {paused}
        <ul className="ship-checks small">
          {checks.map(x => (
            <li key={x.key} className="ship-check" data-tone={x.tone}>
              {x.tone === 'run' ? <Glyph s="running" quiet /> : <Icon name={x.tone === 'ok' ? 'check' : x.tone === 'plain' ? 'info' : 'alertCircle'} size={12} />}
              <span>{x.text}</span>
              {x.act && acts[x.key]?.do && (
                <button type="button" disabled={acts[x.key]!.off} onClick={acts[x.key]!.do} data-tip={acts[x.key]!.tip}>
                  {acts[x.key]!.busy && <span className="btn-spin" aria-hidden />}
                  {x.act}
                </button>
              )}
            </li>
          ))}
        </ul>
        <QuickCheck call={call} ws={ws.id} left={all.filter(f => !on.has(f.path)).map(f => f.path)} fp={ws.stat?.fp} onFile={(p, line) => (all.some(f => f.path === p) ? () => (setDet('full'), setOpen(p), setSpot(line ? { path: p, line } : null)) : undefined)} />
        {err && <div className="warn small">{err}</div>}
        {bodyDone && <div className="muted small">{bodyDone}</div>}
        {pick && (
          <div className="ship-split small">
            {pick.edited ? (
              <>
                <div className="warn">Someone edited the PR's description since Laki wrote it: pick one.</div>
                <div className="ship-pair">
                  <div>
                    <div className="muted">On the PR</div>
                    <pre className="ship-body">{pick.current}</pre>
                  </div>
                  <div>
                    <div className="muted">New draft</div>
                    <pre className="ship-body">{pick.draft}</pre>
                  </div>
                </div>
              </>
            ) : (
              <pre className="ship-body">
                {lineDiff(pick.current, pick.draft).map((l, i) => (
                  <div key={i} className={l[0] === '+' ? 'add' : l[0] === '-' ? 'del' : 'muted'}>{l}</div>
                ))}
              </pre>
            )}
            <div className="row">
              <button type="button" className="primary" disabled={picking} onClick={() => bodyGo(pick)}>
                {pick.edited ? 'Use the new draft' : 'Update description'}
              </button>
              <button type="button" className="ghost" disabled={picking} onClick={() => setPick(null)}>
                {pick.edited ? 'Keep the PR’s' : 'Cancel'}
              </button>
            </div>
          </div>
        )}
        {det === 'peek' && (
          <div className="ship-peek-row">
            <span className="ship-peek-words small">
              <b>{prTitle.trim() || msgParts(msg).subject.trim() || d?.title || 'No title yet'}</b>
              <span className={shown.length ? 'warn' : 'muted'}>
                {' · '}
                {!d ? 'checking for secrets…' : d.secretsFailed ? (
                  <span className="warn">couldn't check for secrets</span>
                ) : shown.length ? (
                  <button type="button" className="link" onClick={() => setDet('full')}>
                    {shown.length === 1 ? '1 looks like a secret' : `${shown.length} look like secrets`}
                  </button>
                ) : (
                  'no secrets found'
                )}
                {!!hooks.length && !hookPick && (
                  <button type="button" className="link warn" onClick={() => setDet('full')}>
                    {' · '}hooks changed
                  </button>
                )}
              </span>
              {reviewers.split(/[\s,]+/).filter(Boolean).map(r => (
                <span key={r} className="chip">{r}</span>
              ))}
            </span>
            {!(ships && paused) && (
              <button type="button" className="primary" disabled={primaryOff} onClick={primary} title="⌘↵">
                {going === first.act ? (first.act === 'push' ? 'Pushing…' : 'Shipping…') : first.label}
              </button>
            )}
          </div>
        )}
        {det !== 'peek' && <>
        {splitWhy && <div className="muted small">{splitWhy}</div>}
        {Array.isArray(split) && (
          <div className="ship-split small">
            <ol>
              {split.map(l => (
                <li key={l.n}>
                  <b>{l.title}</b> <span className="muted">· {l.files.length} file{l.files.length === 1 ? '' : 's'} · {l.lines} lines{l.needs.length ? ` · on ${l.needs.join(', ')}` : ''}</span>
                </li>
              ))}
            </ol>
            <div className="row">
              <button type="button" className="primary" disabled={!!all.length} data-tip={all.length ? 'Commit first: a split takes what is committed' : 'A workspace per layer, each one commit on the one below; the last is the same as this one'} onClick={() => splitGo(split)}>
                Make {split.length} stacked workspaces
              </button>
              <button type="button" className="ghost" onClick={() => setSplit(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}
        {!!hooks.length && (
          <div className="ship-secrets" role="alert">
            <div className="warn small">{tried && !hookPick ? 'Not shipped: ' : ''}this branch changed git hooks that Ship runs as you, outside the agent's sandbox. Look at them first.</div>
            {hooks.map(f => (
              <div key={f} className="ship-secret small">
                <span className="ship-name mono" title={f}>{f}</span>
                <button type="button" className="link" onClick={() => viewHook(f)}>
                  {hookView?.path === f ? 'Hide' : 'View diff'}
                </button>
              </div>
            ))}
            {hookView && <div className="sp-diff ship-diff">{hookView.fd ? <DiffRows fd={hookView.fd} split={false} cls={l => lineClass(l)} row={() => ({})} head={l => l.text} /> : <div className="muted small">{hookView.fd === null ? "Not in the branch's diff: a file git ignores, not the same as your checkout's. Read it in the workspace's folder first." : 'Loading…'}</div>}</div>}
            <div className="row small">
              <label>
                <input type="radio" name="ship-hooks" checked={hookPick === 'run'} onChange={() => setHookPick('run')} /> Run them
              </label>
              <label>
                <input type="radio" name="ship-hooks" checked={hookPick === 'skip'} onChange={() => setHookPick('skip')} /> Skip all hooks this time
              </label>
            </div>
          </div>
        )}
        {!!d?.hidden?.length && (
          <div className="ship-secrets" role="status">
            <div className="warn small">This branch adds characters you can't see (a direction override, a zero-width space): its code may not be what it looks like. The diff shows each as its code.</div>
            {d.hidden.map(f => (
              <div key={f} className="ship-secret small">
                <span className="ship-name mono" title={f}>{f}</span>
                {all.some(x => x.path === f) && <button type="button" className="link" onClick={() => setOpen(f)}>View diff</button>}
              </div>
            ))}
          </div>
        )}
        {!!d?.weakened?.length && (
          <div className="ship-secrets" role="status">
            <div className="warn small">Tests on this branch look weakened: a skip, a deleted test file or fewer assertions. Shipping still works; look first.</div>
            {d.weakened.map(w => (
              <div key={weakenedLine(w)} className="ship-secret small">
                <span className="ship-name mono" title={weakenedLine(w)}>{weakenedLine(w)}</span>
              </div>
            ))}
            <div className="row small">
              <button type="button" className="ghost" onClick={() => void call('send', { target: ws.id, whenIdle: true, soon: true, text: `Laki's Ship check found tests on this branch that look weakened:\n${d.weakened!.map(w => `- ${weakenedLine(w)}`).join('\n')}\nIf a test was skipped, deleted or lost assertions only to pass, put it back and fix the code instead; if the change is right, say why.` }).then(() => setErr(''), (e: Error) => setErr(e.message))}>
                Send to agent
              </button>
            </div>
          </div>
        )}
        {!!d?.unscanned?.length && <div className="muted small">Not checked for secrets (too much to read: a text file over 1 MB, a branch past 200 commits): {d.unscanned.join(', ')}</div>}
        {!!shown.length && (
          <div className="ship-secrets" role="alert">
            <div className="warn small">{tried ? 'Not shipped: ' : ''}{shown.length === 1 ? 'this looks like a secret' : `${shown.length} of these look like secrets`}. Leave the file out, or say it isn't one.{shown.some(f => f.commit) && " One in a commit stays in the branch's history: take it out of that commit first."}</div>
            {fixtures.length > 1 && (
              <div className="small">
                {fixtures.length} of them in test files.{' '}
                <button type="button" className="link" disabled={!!going} onClick={() => notSecret(...fixtures)}>
                  They’re test fixtures
                </button>
              </div>
            )}
            {shown.map(f => (
              <div key={`${f.file}:${f.line}:${f.hash}`} className="ship-secret small">
                <span className="ship-name mono" title={`${f.file}:${f.line}`}>
                  {f.file}:{f.line}
                  {f.commit && <span className="muted"> in {f.commit}</span>}
                </span>
                <span className="muted">{f.kind}{f.note && ` (${f.note})`}</span>
                <span className="mono">{f.masked}</span>
                {!f.commit && (
                  <button type="button" className="link" onClick={() => setOn(s => (n => (n.delete(f.file), n))(new Set(s)))}>
                    Untick
                  </button>
                )}
                <button type="button" className="link" disabled={!!going} onClick={() => notSecret(f)}>
                  Not a secret
                </button>
              </div>
            ))}
          </div>
        )}
        {held.map(t => (
          <div key={t.id} className="ship-secrets small" role="alert">
            <b>{t.name}</b>
            <HeldTurn t={t} onLine={onLine} onFail={e => setErr(e.message)} />
          </div>
        ))}
        <div className="ship-cols">
          <div className="ship-files">
            {!d && !err && <Ghosts loading={3} />}
            {d && (
              <div className="ship-head small muted">
                <label>
                  <input type="checkbox" checked={picked.length === all.length && !!all.length} onChange={e => setOn(new Set(e.target.checked ? all.map(f => f.path) : []))} /> {all.length ? `${picked.length} of ${all.length} uncommitted` : 'nothing uncommitted'}
                </label>
                {!!d.ahead && <span>{` · ${d.ahead} commit${d.ahead === 1 ? '' : 's'} already on ${d.branch}`}</span>}
              </div>
            )}
            {all.map(f => (
              <div key={f.path}>
                <div className="ship-file">
                  <input type="checkbox" aria-label={`Commit ${f.path}`} checked={on.has(f.path)} onChange={e => (setOn(s => (n => (e.target.checked ? n.add(f.path) : n.delete(f.path), n))(new Set(s))), setCut(m => (m.delete(f.path) ? new Map(m) : m)))} />
                  <span className={`st st-${f.status}`}>{f.status}</span>
                  <button type="button" className="link ship-name" title={f.path} onClick={() => peek(f.path)}>
                    {f.path}
                  </button>
                  {risks.has(f.path) && <RiskMark risk={risks.get(f.path)!} cls="ship-risk" />}
                  <span className="mono small">
                    <span className="add">+{f.add}</span> <span className="del">−{f.del}</span>
                  </span>
                  {hunks[f.path] && <span className="muted small">{`${hunks[f.path].length} of ${diffs?.get(f.path)?.hunks.length} hunks`}</span>}
                </div>
                {open === f.path && <div ref={spotAt} className="sp-diff ship-diff">{diffs ? <DiffRows fd={diffs.get(f.path) ?? NO_DIFF} split={false} cls={l => lineClass(l)} row={l => ({ 'data-new': l.new }) as HTMLAttributes<HTMLDivElement>} head={l => (f.status === 'M' && l.hunk !== undefined && (diffs.get(f.path)?.hunks.length ?? 0) > 1 ? <label className="ship-hunk"><input type="checkbox" aria-label={`Commit hunk ${l.hunk + 1} of ${f.path}`} checked={on.has(f.path) && !cut.get(f.path)?.has(l.hunk)} onChange={e => hunkSet(f.path, l.hunk!, e.target.checked)} /> {l.text}</label> : l.text)} /> : <div className="muted small">Loading…</div>}</div>}
              </div>
            ))}
          </div>
          <div className="ship-form">
            <div className="ship-ai">
              <button type="button" disabled={drafting || !!going} onClick={() => {
                setDrafting(true)
                setErr('')
                void call('shipDraftAi', { ws: ws.id })
                  .then(r => (setMine(m => m ?? { msg, title: prTitle, body }), setMsg(r.message), setPrTitle(r.title), setBody((b => (closeOn && d?.closes ? withCloses(b, d.closes.number) : b))(proofOn && d?.checked ? withProof(r.body, d.checked) : r.body))))
                  .catch((e: Error) => setErr(e.message))
                  .finally(() => setDrafting(false))
              }} data-tip="Laki AI writes the title, message and body from the diff (secrets masked) and the repo's PR template">
                {drafting ? 'Drafting…' : '✨ Draft from diff'}
              </button>
              {mine && (
                <button type="button" className="link" onClick={() => (setMsg(mine.msg), setPrTitle(mine.title), setBody(mine.body), setMine(null))} data-tip="Your words back, as they were before the draft">
                  Restore
                </button>
              )}
            </div>
            {again && (
              <div className="small muted ship-again">
                Your words from before are in it.{' '}
                <button type="button" className="link" onClick={() => (fresh && d && fill(d, fresh), setCut(new Map()), setMine(null), setAgain(false))} data-tip="Laki's draft of what's here now instead">
                  Use the draft
                </button>
              </div>
            )}
            <ShipMessage msg={msg} onMsg={setMsg} />
            {(l => l.length > 0 && <div className="small muted mono" data-tip="The project's Commit trailers, at the commit message's end">+ {l.join(' · ')}</div>)(trailersToAdd(msg, d?.trailers ?? []))}
            <label className="small muted" htmlFor="ship-pr-title">PR title</label>
            <span className="ship-title">
              <input id="ship-pr-title" value={prTitle} onChange={e => setPrTitle(e.target.value)} placeholder="From the commits (gh --fill)" />
              <TitleCount text={prTitle} />
            </span>
            <ShipBody body={body} onBody={setBody} added={added} />
            <div className="ship-pair">
              <div className="small muted">
                Base
                <ShipBase base={base} own={d?.branch} first={d?.base ?? ''} stacked={d?.stacked} lists={bases} sure={sure === base} onBase={setBase} onSure={() => setSure(base)} />
              </div>
              <label className="small muted">
                Reviewers
                <ChipsInput value={reviewers} onChange={setReviewers} placeholder="login, org/team" suggest={[...(d?.owners ?? []).map(who => ({ who, why: 'owns these files' })), ...last.map(who => ({ who, why: 'last time' }))]} />
              </label>
            </div>
            <label className="small">
              <input type="checkbox" checked={draft} onChange={e => setDraft(e.target.checked)} /> Draft
            </label>
            {d?.closes && (
              <label className="small" data-tip={`#${d.closes.number} ${d.closes.title}: the PR's merge closes it (Closes #${d.closes.number} at the description's end)`}>
                <input type="checkbox" checked={closeOn} onChange={e => (setCloseOn(e.target.checked), e.target.checked && setAdded(n => n + 1), setBody(b => (e.target.checked ? withCloses(b, d.closes!.number) : withoutCloses(b, d.closes!.number))))} /> Close #{d.closes.number} when merged
              </label>
            )}
            {d?.proof && (
              <label className="small" data-tip={d.proof === 'stale' ? 'The branch changed since the last Done check: the PR would say only that' : "The last Done check's scripts, pass or fail, at the description's end"}>
                <input type="checkbox" checked={proofOn} onChange={e => (setProofOn(e.target.checked), e.target.checked && setAdded(n => n + 1), setBody(b => (e.target.checked ? withProof(b, d.checked ?? '') : b.replace(d.checked ?? '', '').trimEnd())))} /> Add what Laki checked{d.proof === 'stale' ? ' (changed since)' : ''}
              </label>
            )}
            {d?.walk && (
              <label className="small" data-tip="The Review tab's Walk through as a reading order at the description's end: its steps and their files">
                <input type="checkbox" checked={walkOn} onChange={e => (walkSet(e.target.checked), e.target.checked && setAdded(n => n + 1))} /> Add reading order
              </label>
            )}
            {land && (
              <label className="small">
                <input type="checkbox" checked={autoLand} onChange={e => setAutoLand(e.target.checked)} /> Merge when green
              </label>
            )}
            <label className="small">
              <input type="checkbox" checked={autoFix} onChange={e => setAutoFix(e.target.checked)} /> Send CI failures to the agent
            </label>
          </div>
        </div>
        <div className="buttons">
          <span className="spacer muted small">{busy}</span>
          <button type="button" disabled={!!going || updating || nothing || !!paused || !picked.length} onClick={() => go('commit')}>
            {going === 'commit' ? 'Committing…' : 'Commit only'}
          </button>
          <button type="button" disabled={!!going || updating || nothing || !!paused} onClick={() => go('push')}>
            {going === 'push' ? 'Pushing…' : 'Push'}
          </button>
          {!(ships && paused) && (
            <button type="button" className="primary" disabled={primaryOff} onClick={primary} title="⌘↵">
              {going === first.act ? (first.act === 'push' ? 'Pushing…' : 'Shipping…') : first.label}
            </button>
          )}
        </div>
        </>}
      </div>
    </Modal>
  )
}
