// The sidebar's Needs you list (settings.needsList, on unless false): every tab App's needsYou matches (the Dock count's
// and ⌘J's rule) in text.ts' needsSorted order: waiting ones first, the oldest first; then done ones, the newest first;
// a done one older than settings.staleAfter (isStale) under a folded Earlier row (laki.needsEarlier), dimmed. A waiting
// agent's card answers it (its menu's options, or Allow / Deny for a permission prompt with none read); a done one's
// says what it answered, Changes opens Changes (only with changes to look at: the scan's stat, else an agent's tab that
// isn't a shell's), Seen clears its ●; Earlier's Seen all clears them all. Each card's chevron shows or hides that
// detail (open but for a stale one); anywhere else on a card opens the tab, whatever its state. With a card focused,
// 1–9 answer and Enter opens.
import { autoOn } from '../../shared/askAuto'
import { haptic } from './haptic'
import { askPress, type BotRow } from '../../shared/botRows'
import { Fragment, lazy, Suspense, useRef, useState, useSyncExternalStore, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import type { Ask, AskExplained, BotView, Later, PopupView, LandRed, ReviewAsk, Schedule, Suggestion, TabView, Unanswered, View, WorkspaceView } from '../../shared/types'
import { stuckSays, capSpent, capText } from '../../shared/types'
import { cacheLeft } from '../../shared/prices'
import type { FlowView, PausedFlow } from '../../shared/workflow'
import { FLOW_WHY } from '../../shared/island'
import type { PopupPick } from '../../shared/popupTaps'
import { popupTaps } from '../../shared/popupTaps'
import { bulkGroups, bulkOk, bulkPick, denyOf, groupAsks, limitSaid, optLabel, secretHolds } from '../../shared/ask'
import { api, api as daemon, bridge } from './api'
import { ElicitStrip } from './Elicit'
import { wsName } from './appCtx'
import { AskArgs, AskCmd, AskDiff, AskSecretStrip, AskSteps, Choice, choiceProps, hiddenChips, useExplain, useSayWhy } from './Diff'
import { ProofList } from './ProofLazy'
import type { SpendView } from './Spend'
import { HeldTurn } from './HeldTurn'
import { Glyph } from './Glyph'
import { DueIn } from './DueIn'
import { hc, clock, dayClock, isStale, said, STALE_AFTER, type Suggested } from './text'
import { probablyDone, signedOutNow, snoozeTimes } from '../../shared/nextStep'
import { ago } from '../../shared/widget'
import { ask, askText, Elapsed, Fold, Icon, keep, load, type MenuItem, MidText, Num, onClock, TimeLeft } from './ui'

export type Need = { t: TabView; w: WorkspaceView }
const SKIP_PX = 80 // M3: Deck's swipe, sideways this far, moves the front ask to the back
const MakingCard = lazy(() => import('./CutOff').then(m => ({ default: m.MakingCard })))
const CutOffCard = lazy(() => import('./CutOff').then(m => ({ default: m.CutOffCard })))
const LandCard = lazy(() => import('./CutOff').then(m => ({ default: m.LandCard })))
export type NeedsApi = {
  goWs?: (ws: string) => void // F174: Fix forward's workspace
  keep: (t: TabView) => void // a turn that ended on an API error: goes on
  capRaise?: (w: WorkspaceView) => void // over its spend cap or today's: Raise $5 and continue (wsCapRaise)
  useReset?: (t: TabView) => void // #1: at its plan limit with a reset its account may use (t.resets): Use reset (usageReset, a card first)
  heldLine: (t: TabView) => void // U50: a held turn's Open the line: the Review tab, there
  signIn: (t: TabView) => void // U121: a signed-out one's own login, or its terminal tab once open
  signInDrop: (t: TabView) => void // its Dismiss: the band goes, its message with it
  dismiss: (t: TabView) => void // a failed turn's Dismiss; a loop's Let it work (core's failDismiss: no mark again this turn)
  nudge?: (t: TabView) => void // a loop's Nudge: a message to it, yours to change first
  stop?: (t: TabView) => void // a loop's Stop: its interrupt (stopAll's tab)
  open: (t: TabView, from?: HTMLElement) => void // from: the card clicked (it flies into the tab: ui.tsx cardMorph)
  toast?: (text: string, undo?: () => void) => void // M3: Deck's Skipped, with Undo
  answer: (t: TabView, n: number, label: string, say?: string, note?: true /* C48 */) => void | Promise<boolean> // false: it didn't go; say: No, and say why (Diff.tsx useSayWhy)
  answerFor?: (t: TabView, n: number, label: string) => Promise<unknown> // a group's choice, one tab at a time: its failure that tab's own
  pick: (t: TabView, pick: 'first' | 'last', say?: string) => void // a permission prompt with no menu read: Allow / Deny (say: why not)
  permission: (t: TabView) => boolean // its last wait said "permission" (the turn event's text)
  guardRm?: (id: string) => void // its Clear rule
  star?: (t: TabView) => void // U67: a waiting one first in Needs you and ⌘J (tabSet starred)
  goOn?: (t: TabView) => { pair: string; run: () => void } | undefined // X49: at its plan limit, Continue on the paired agent (limitGoOn)
  review: (t: TabView) => void
  seen: (t: TabView) => void
  reply?: (t: TabView, text: string) => Promise<unknown> // a finished turn's Reply (R on its card): a message after its turn, as you stay where you are
  snooze?: (t: TabView, until?: number) => void // ✕ (none: till it asks something new) and Snooze (a time): core.ts tabSnooze
  menu?: (e: MouseEvent, items: MenuItem[]) => void // Snooze's times: the sidebar's own menu (a card's would sit under the terminal)
  seenAll: (ts: TabView[]) => void // Earlier's Seen all
  name: (w: WorkspaceView) => string
  keys?: (t: TabView, data: string) => void // ←/→ between the questions of one ask (Ask.steps)
  bulk?: (ts: TabView[], allow: boolean) => void // U8: Allow all (it asks first, naming each) and Deny all
  allowKey?: string // Allow all's key, for its tip
  unbox?: (t: TabView) => void // a command its sandbox stopped (t.boxed): restart it without the sandbox, after a confirm
  boxOnce?: (t: TabView) => void // C2: its ask to run that one command outside the sandbox (t.boxed.ask): allowed once
  netAllow?: (t: TabView, host: string) => void // the host its sandbox refused (t.boxed.host): allowed in its project's list
  proofImage?: (t: TabView, path: string) => Promise<string | undefined> // a Proof card picture as a data URL (Compare)
  openProof?: (t: TabView, path: string) => void // the Proof card's file (a script's output, a picture): its storage folder's
  spend?: (t: TabView) => Promise<SpendView> // its workspace's Where it went (wsSpend), on the Proof card
  turnChips?: (t: TabView) => React.ReactNode // P5: its last turn's chips from turn place extensions
  rows?: boolean // Finished turns as rows (settings.finishedRows, on unless false; a phone's always, below)
  // a phone (App's narrow): asks, then failures, then finished turns, each finished one a row a tap opens (one at a
  // time) and a swipe marks seen (seenUndo: its 4 s Undo); the head counts them, with Mark all finished as seen
  phone?: boolean
  seenUndo?: (t: TabView) => void
  explain?: (t: TabView) => Promise<AskExplained> // a command ask's ? and E (Laki AI on): what it will do (Diff.tsx useExplain)
  unanswered?: (id: string, o: { answer: string } | { dismiss: true }) => Promise<unknown> // Unanswered's answer or Dismiss (unanswered.ts)
  flowOn?: (f: PausedFlow) => Promise<unknown> // a paused workflow's Turn back on (flowPause on)
  flowRun?: (f: PausedFlow) => void // its View last run: the run that paused it, in Workflows
  flowAnswer?: (r: FlowView, n: number) => Promise<unknown> // M9: a run that asks you: its choice, as its page's button (a question that changed meanwhile: refused)
  flowOpen?: (r: FlowView) => void // its page: what it shows, words of your own
  taskRun?: (s: Schedule) => Promise<unknown> // R6: a scheduled task waiting for locked secrets, run without them (Run now's scheduleRun)
  secretsOpen?: () => void // its Settings › Security › With Laki closed
  csKeep?: (w: WorkspaceView) => Promise<unknown> // an archived codespace GitHub deletes within a week: Start and stop (csKeep)
  csDelete?: (w: WorkspaceView) => Promise<unknown> // or Delete now (wsRm, after a confirm)
  popupOpen?: (id: string) => void // F36: a window that waits for your answer: up now
  popupAnswer?: (p: PopupPick) => void // M22: one of its buttons, from the list (the phone's too)
  botStuck?: (id: string, task: string, act: 'ask' | 'wait' | 'close' | 'due', due?: number) => Promise<unknown> // A196; due (A342): Move…
  botOpen?: (id: string, thread?: string) => void // Bots (Labs): a bot that asks you, its chat
  botAnswer?: (id: string, ask: string, n: number, thread?: string) => Promise<unknown> // U350: one of its question's options, from its row
  cold?: boolean // F66: a waiting card says when its cache goes cold (settings.coldHint)
  suggest?: (w: WorkspaceView, s: Suggestion, act: 'start' | 'dismiss') => Promise<unknown> // F73: Suggested's (none at Answer only)
  laterDo?: (l: Later, act: 'send' | 'again' | 'rm') => void // F106: a message whose event didn't come
  laterOnce?: (l: Pick<Later, 'when'>) => string // what it waited for, in words
  reviewAsk?: (r: ReviewAsk, act: 'start' | 'hide') => Promise<unknown> // F103: Reviews for you's
  left?: { open: (w: WorkspaceView) => void; push: (w: WorkspaceView) => void; ship: (w: WorkspaceView) => void; rm: (w: WorkspaceView) => void } // F65: Left unshipped's
}

// a phone's order and groups: asks (waiting), failures (a turn ended on an error, a limit, a sandbox's stop, a failed
// Done check), then the finished ones
export const failedNeed = ({ t, w }: Need) => t.status !== 'waiting' && (!!t.failed || signedOutNow(t) || !!t.loop || !!t.limit || !!t.boxed || (w.proof?.tab === t.id && w.proof.checks.some(c => !c.ok && !c.flaky && !c.known)))
export function phoneGroups(items: Need[]) {
  const asks = items.filter(x => x.t.status === 'waiting' || x.t.riskHeld)
  const fails = items.filter(failedNeed)
  return { asks, fails, done: items.filter(x => !asks.includes(x) && !fails.includes(x)) }
}

// a finished turn's row a click or Space opened into its card: kept so until it leaves the list (its tab and when it
// began needing you). ponytail: never pruned, a few strings a day
const opened = new Set<string>()

const EARLIER = 'laki.needsEarlier' // '1': the Earlier row unfolded
const unfolded = () => {
  try {
    return localStorage.getItem(EARLIER) === '1'
  } catch {
    return false
  }
}

// U8: Allow all and Deny all (Needs you's; the workers dock's Allow safe): asked first, naming each (allow), then each
// answered as its card would be (its first option or Allow; its last or Deny), one after another, by the asks as they
// are after the confirm: one that changed meanwhile (a new command behind the same Yes), or whose menu isn't a plain
// yes … no (a standing permission's choice: bulkPick has none), isn't answered, and the toast names it
export async function bulkAnswer(ts: TabView[], allow: boolean, o: { view: View; toast: (text: string) => void; done: (text: string) => void }) {
  const nameOf = (t: TabView) => (w => (w ? wsName(w) : t.workspace))(o.view.workspaces.find(w => w.id === t.workspace))
  if (allow && !(await ask(`Allow ${ts.length} permission asks?`, { text: 'Each agent goes on with what it asked for:', facts: bulkGroups(ts, nameOf).map(g => ({ label: g.names.join(', '), value: `${g.tool}: ${g.what}` })), ok: `Allow all (${ts.length})` }))) return
  const failed: string[] = []
  const now = await api.call<View>('state').then(v => new Map(v.tabs.map(x => [x.id, x])), () => new Map<string, TabView>())
  for (const t of ts) {
    const cur = now.get(t.id)
    const pick = cur?.ask?.options.length ? bulkPick(cur.ask, allow) : undefined
    if (!cur || cur.status !== 'waiting' || cur.ask?.tool !== t.ask?.tool || cur.ask?.what !== t.ask?.what || (cur.ask?.options.length && !pick)) {
      failed.push(`${nameOf(t)} · ${t.name}`)
      continue
    }
    await api.call('answer', pick ? { tab: t.id, n: pick.n, label: pick.label } : { tab: t.id, pick: allow ? 'first' : 'last' }).catch(() => failed.push(`${nameOf(t)} · ${t.name}`))
  }
  const word = allow ? 'Allowed' : 'Denied'
  if (allow && failed.length < ts.length) haptic('generic') // the trackpad taps (haptic.ts)
  if (failed.length) o.toast(`${word} ${ts.length - failed.length}; not answered (it asks something else now): ${failed.join(', ')}`)
  else o.done(`${word} ${ts.length}`)
}

export function NeedsList({ items: given, unanswered = [], cut = [] /* R303 */, making = [] /* R191 */, land = [] /* F174 */, paused = [], flows: asking = [], waiting = [], gone = [], left = [], suggested = [], reviews = [], notSent = [], bots = [], stuck = [], popups = [], shut, onFold, api, next, staleAfter = STALE_AFTER }: { items: Need[]; cut?: Need[]; making?: View['unfinished']; land?: LandRed[]; unanswered?: (Unanswered & { w: WorkspaceView })[]; stuck?: BotView[]; bots?: { b: BotView; r: BotRow }[]; popups?: PopupView[]; suggested?: Suggested[]; reviews?: ReviewAsk[]; notSent?: Later[]; paused?: PausedFlow[]; flows?: FlowView[]; waiting?: Schedule[]; gone?: WorkspaceView[]; left?: WorkspaceView[] /* F65: idle, kept from archiving by unfinished work */; shut: boolean; onFold: () => void; api: NeedsApi; next?: string; staleAfter?: number }) {
  const [early, setEarly] = useState(unfolded)
  const [one, setOne] = useState('') // a phone's finished row tapped open (its tab and since when)
  const [apart, setApart] = useState<Set<string>>(new Set()) // groups shown Separately (by their asks and tabs: one that changes groups again)
  const [oldOpen, setOldOpen] = useState(false) // Probably done unfolded
  const [errs, setErrs] = useState<Map<string, string>>(new Map()) // a group's answer that failed for a tab (its id and wait): its own card, with why
  const [unOpen, setUnOpen] = useState(true) // Unanswered unfolded
  const [sugOpen, setSugOpen] = useState(true) // Suggested unfolded
  const [revOpen, setRevOpen] = useState(true) // Reviews for you unfolded
  const [revAll, setRevAll] = useState(false) // and past its first 3
  const [leftOpen, setLeftOpen] = useState(false) // Left unshipped unfolded
  // a phone's Deck (2 or more asks): the front ask alone, its card at the bottom of the list over the phone's bar, its
  // buttons thumb-sized; answered, the next one springs in. Taps on its labeled choices only: no swipe answers an ask.
  // M3: a sideways swipe (never begun on a button or a field) or Later moves the front ask to the back, Undo in the toast
  const [deck, setDeck] = useState(() => load('laki.needsDeck', false))
  const [later, setLater] = useState<string[]>([]) // the asks moved to the back (their tabs), in order
  const drag = useRef<{ x: number; y: number; id: number }>(undefined)
  const runs = api.flowAnswer ? asking : []
  if (!given.length && !cut.length && !making.length && !land.length && !unanswered.length && !paused.length && !runs.length && !waiting.length && !gone.length && !left.length && !suggested.length && !reviews.length && !notSent.length && !stuck.length && !bots.length && !popups.length) return null
  const g = phoneGroups(given)
  const items = api.phone ? [...g.asks, ...g.fails, ...g.done] : given
  const all: { id: string; x?: Need; r?: FlowView }[] = [...runs.map(r => ({ id: r.id, r })), ...g.asks.map(x => ({ id: x.t.id, x }))] // M9: a run's question too
  const asks = [...all.filter(a => !later.includes(a.id)), ...later.flatMap(id => all.filter(a => a.id === id))]
  const front = api.phone && deck && asks.length > 1 ? asks[0] : undefined
  const skip = (id: string) => (setLater(l => [...l.filter(x => x !== id), id]), api.toast?.('Skipped: moved to the end', () => setLater(l => l.filter(x => x !== id))))
  const slide = (el: HTMLElement, dx = 0) => void (el.style.transform = dx ? `translateX(${dx}px)` : '')
  const counts = [asks.length + popups.length > 0 && `${asks.length + popups.length} to answer`, g.fails.length && `${g.fails.length} failed`, paused.length && `${paused.length} paused`, waiting.length && `${waiting.length} waiting for secrets`, gone.length && `${gone.length} ${gone.length === 1 ? 'codespace' : 'codespaces'} deleted soon`, g.done.length && `${g.done.length} finished`].filter(Boolean).join(' · ')
  const allSeen = async () => (g.done.length <= 3 || (await ask(`Mark ${g.done.length} finished turns as seen?`, { text: 'They leave Needs you; each stays in its workspace.', ok: 'Mark as seen' }))) && api.seenAll(g.done.map(x => x.t))
  const now = Date.now()
  const old = items.filter(x => probablyDone(x.t, now)) // Probably done: finished a day ago, unopened; counted nowhere
  const stale = items.filter(x => !old.includes(x) && isStale(x.t, staleAfter, now))
  const fresh = items.filter(x => !stale.includes(x) && !old.includes(x))
  const foldEarly = () => {
    setEarly(!early)
    try {
      localStorage.setItem(EARLIER, early ? '' : '1')
    } catch {}
  }
  // U8: the asks one click may answer (shared/ask.ts bulkOk: permission asks, none risky, none outside the worktree
  // unless its sandbox is on), two or more
  const many = items.map(x => x.t).filter(t => bulkOk(t, t.sandbox === true && t.perm !== 'bypassPermissions'))
  // the key: a new wait or finish, or one going stale, starts the card over (its detail open or not)
  const newest = items.reduce<Need | undefined>((m, x) => ((x.t.needAt ?? 0) > (m?.t.needAt ?? 0) ? x : m), undefined)?.t.id // its card's ring (styles.css)
  // one ask in several workspaces of a project (shared/ask.ts groupAsks): one card; not on a phone (its swipe rows)
  const errOf = (t: TabView) => errs.get(`${t.id}:${t.needAt ?? ''}`)
  const groups = api.phone || !api.answerFor ? [] : groupAsks(fresh.filter(x => !errOf(x.t)), x => ({ project: x.w.project, t: x.t })).map(g => ({ ...g, id: `${g.key}\0${g.items.map(x => x.t.id).join(',')}` })).filter(g => !apart.has(g.id))
  const grouped = new Map(groups.flatMap(g => g.items.map(x => [x.t.id, g] as const)))
  const failed = (t: TabView, e: string) => setErrs(m => new Map(m).set(`${t.id}:${t.needAt ?? ''}`, e))
  const card = (x: Need, old = false) => (k => <NeedCard key={`${k}${old ? ':old' : ''}`} {...x} err={errOf(x.t)} api={api} next={x.t.id === next} newest={x.t.id === newest} stale={old} {...(api.phone && { shown: one === k, show: () => setOne(o => (o === k ? '' : k)) })} />)(`${x.t.id}@${x.t.needAt ?? 0}`)
  const count = items.length - old.length + runs.length + paused.length + waiting.length + bots.length + popups.length + cut.length + making.length + land.length + notSent.length + stuck.length + (api.reviewAsk ? reviews.length : 0) // U356: the reviews asked of you too; ⌘J and the Dock have their own
  return (
    <div className="project needs-list" role="group" aria-label="Needs you">
      <div className="project-head" role="treeitem" aria-level={1} aria-expanded={!shut} aria-label={`Needs you: ${count}`} tabIndex={-1} onClick={onFold} data-tip={`Agents waiting for you or done while you looked away · ⌘J goes to the next · click to ${shut ? 'expand' : 'collapse'}`}>
        <span className="project-chev">
          <span className={`fold-chev${shut ? ' shut' : ''}`}><Icon name="chevron" size={12} /></span>
        </span>
        <span className="project-icon">
          <Icon name="inbox" size={12} />
        </span>
        <span className="project-name">Needs you</span>
        {api.phone ? <span className="needs-counts">{counts}</span> : <span className="project-count"><Num value={count} /></span>}
        {many.length > 1 && api.bulk && (
          <span className="needs-bulk" onClick={e => e.stopPropagation()}>
            <button type="button" className="needs-allow-all" data-tip={`Allow the ${many.length} permission asks: it asks first, naming each${api.allowKey ? ` · ${api.allowKey} with a card focused` : ''}`} aria-label={`Allow all (${many.length})`} title={`Allow all (${many.length})`} onClick={() => api.bulk!(many, true)}>
              <Icon name="check" size={12} />
              <span className="nb-word">Allow all</span> ({many.length})
            </button>
            <button type="button" className="needs-deny-all" data-tip={`Deny the ${many.length} permission asks`} aria-label="Deny all" title="Deny all" onClick={() => api.bulk!(many, false)}>
              <Icon name="x" size={12} />
              <span className="nb-word">Deny all</span>
            </button>
          </span>
        )}
      </div>
      <Fold open={!shut}>{shown => shown && (
        <div className="needs-cards">
          {land.map(x => <Suspense key={x.id} fallback={null}><LandCard x={x} go={ws => api.goWs?.(ws)} /></Suspense>)}
          {making.length > 0 && <Suspense fallback={null}><MakingCard items={making} /></Suspense>}
          {cut.length > 0 && <Suspense fallback={null}><CutOffCard items={cut} open={api.open} /></Suspense>}
          {api.phone && asks.length > 1 && (
            <div className="seg needs-mode" role="group" aria-label="Asks as">
              {([['List', false], ['Deck', true]] as const).map(([label, on]) => (
                <button key={label} type="button" className={deck === on ? 'on' : ''} aria-pressed={deck === on} onClick={() => (setDeck(on), keep('laki.needsDeck', on))}>
                  {label}
                </button>
              ))}
            </div>
          )}
          {api.popupOpen && popups.map(p => <PopupRow key={p.id} p={p} open={api.popupOpen!} answer={api.popupAnswer} />)}
          {api.botOpen && bots.map(x => <BotAskRow key={`${x.b.id}:${x.r.id}`} {...x} api={api} />)}
          {api.botStuck && stuck.map(b => <StuckRow key={b.id} b={b} api={api} />)}
          {!front && runs.map(r => <FlowAskRow key={`${r.id}:${r.at}`} r={r} api={api} />)}
          {api.flowOn && paused.map(f => <PausedRow key={`${f.source}:${f.project ?? ''}:${f.id}`} f={f} api={api} />)}
          {api.laterDo && notSent.map(l => <LaterRow key={l.id} l={l} api={api} />)}
          {api.taskRun && waiting.map(s => <WaitingRow key={s.id} s={s} api={api} />)}
          {api.csKeep && gone.map(w => <GoneRow key={w.id} w={w} api={api} />)}
          {fresh.filter(x => !front || !g.asks.includes(x)).map(x => (g => (!g ? card(x) : g.items[0] === x ? <NeedGroup key={g.id} items={g.items} choices={g.choices} api={api} onApart={() => setApart(s => new Set(s).add(g.id))} onFail={failed} /> : null))(grouped.get(x.t.id)))}
          {api.phone && g.done.length > 1 && (
            <button type="button" className="needs-all-seen" onClick={() => void allSeen()}>
              Mark all finished as seen
            </button>
          )}
          {stale.length > 0 && (
            <div className="need-earlier">
              <button type="button" className="need-earlier-head" aria-expanded={early} onClick={foldEarly} data-tip={`Done more than ${staleAfter} minutes ago · click to ${early ? 'collapse' : 'expand'}`}>
                <span className={`fold-chev${early ? '' : ' shut'}`}><Icon name="chevron" size={12} /></span>
                Earlier · {stale.length}
              </button>
              <button type="button" className="need-all" onClick={() => api.seenAll(stale.map(x => x.t))}>
                Seen all
              </button>
            </div>
          )}
          {early && stale.map(x => card(x, true))}
          {old.length > 0 && (
            <div className="need-earlier">
              <button type="button" className="need-earlier-head" aria-expanded={oldOpen} onClick={() => setOldOpen(!oldOpen)} data-tip="Finished over a day ago and never opened: counted nowhere · click to show">
                <span className={`fold-chev${oldOpen ? '' : ' shut'}`}><Icon name="chevron" size={12} /></span>
                Probably done · {old.length}
              </button>
              <button type="button" className="need-all" onClick={() => api.seenAll(old.map(x => x.t))}>
                Seen all
              </button>
            </div>
          )}
          {oldOpen && old.map(x => card(x, true))}
          {unanswered.length > 0 && api.unanswered && (
            <div className="need-earlier">
              <button type="button" className="need-earlier-head" aria-expanded={unOpen} onClick={() => setUnOpen(!unOpen)} data-tip="Questions an agent moved past before you answered: an answer here still goes to it">
                <span className={`fold-chev${unOpen ? '' : ' shut'}`}><Icon name="chevron" size={12} /></span>
                Unanswered · {unanswered.length}
              </button>
            </div>
          )}
          {unOpen && api.unanswered && unanswered.map(u => <UnansweredRow key={u.id} u={u} api={api} />)}
          {suggested.length > 0 && (
            <div className="need-earlier">
              <button type="button" className="need-earlier-head" aria-expanded={sugOpen} onClick={() => setSugOpen(!sugOpen)} data-tip="Tasks your agents suggested: nothing starts without you; counted nowhere">
                <span className={`fold-chev${sugOpen ? '' : ' shut'}`}><Icon name="chevron" size={12} /></span>
                Suggested · {suggested.length}
              </button>
            </div>
          )}
          {sugOpen && suggested.map(x => <SuggestedRow key={`${x.w.id}:${x.s.id}`} {...x} api={api} />)}
          {reviews.length > 0 && api.reviewAsk && (
            <div className="need-earlier">
              <button type="button" className="need-earlier-head" aria-expanded={revOpen} onClick={() => setRevOpen(!revOpen)} data-tip="PRs on GitHub that ask for your review, in your projects' repositories">
                <span className={`fold-chev${revOpen ? '' : ' shut'}`}><Icon name="chevron" size={12} /></span>
                Reviews for you · {reviews.length}
              </button>
              {revOpen && reviews.length > 3 && <button type="button" className="need-all" onClick={() => setRevAll(!revAll)}>{revAll ? 'First 3' : 'Show all'}</button>}
            </div>
          )}
          {revOpen && api.reviewAsk && reviews.slice(0, revAll ? undefined : 3).map(r => <ReviewRow key={r.url} r={r} api={api} />)}
          {left.length > 0 && api.left && (
            <div className="need-earlier">
              <button type="button" className="need-earlier-head" aria-expanded={leftOpen} onClick={() => setLeftOpen(!leftOpen)} data-tip="Untouched for long, with work that is only on this Mac; counted nowhere">
                <span className={`fold-chev${leftOpen ? '' : ' shut'}`}><Icon name="chevron" size={12} /></span>
                Left unshipped · {left.length}
              </button>
            </div>
          )}
          {leftOpen && api.left && left.map(w => <LeftRow key={w.id} w={w} api={api} />)}
          {front && (
            <div
              className="needs-deck"
              role="group"
              aria-label={`Ask 1 of ${asks.length}`}
              onPointerDown={e => {
                drag.current = (e.target as Element).closest('button, a, input, textarea, select, [contenteditable]') ? undefined : { x: e.clientX, y: e.clientY, id: e.pointerId }
                if (drag.current) e.currentTarget.setPointerCapture(e.pointerId) // its pointerup even off the card
              }}
              onPointerMove={e => (d => d?.id === e.pointerId && Math.abs(e.clientX - d.x) > Math.abs(e.clientY - d.y) && slide(e.currentTarget, e.clientX - d.x))(drag.current)}
              onPointerUp={e => {
                const d = drag.current
                drag.current = undefined
                slide(e.currentTarget)
                if (d?.id === e.pointerId && Math.abs(e.clientX - d.x) >= SKIP_PX && Math.abs(e.clientX - d.x) > 2 * Math.abs(e.clientY - d.y)) skip(front.id)
              }}
              onPointerCancel={e => ((drag.current = undefined), slide(e.currentTarget))}>
              <div className="needs-deck-head">
                <span className="muted small">1 of {asks.length}</span>
                <span className="grow" />
                <button type="button" onClick={() => skip(front.id)}>
                  Later
                </button>
                {!!front.x?.w.branch && (
                  <button type="button" onClick={() => api.review(front.x!.t)}>
                    Open diff
                  </button>
                )}
              </div>
              {front.x ? card(front.x) : <FlowAskRow key={`${front.id}:${front.r!.at}`} r={front.r!} api={api} />}
            </div>
          )}
        </div>
      )}</Fold>
    </div>
  )
}

// F36: a window of laki_show that waits for you: who asks, about what, how long it still waits
function PopupRow({ p, open, answer }: { p: PopupView; open: (id: string) => void; answer?: (p: PopupPick) => void }) {
  const taps = answer ? popupTaps(p) : [] // M22: its buttons here, as the phone's push has them; a longer form or a secret's shape: Answer
  return (
    <div className="need need-unans" data-popup={p.id}>
      <div className="need-unans-q">
        <Icon name="alertCircle" size={12} /> {p.title}
      </div>
      <div className="muted small">
        {p.name} · waits <TimeLeft to={p.till} /> more
      </div>
      <div className="need-acts need-unans-acts">
        {taps.map(x => (
          <button type="button" key={x.label} onClick={() => answer!(x)}>
            {x.label}
          </button>
        ))}
        <button type="button" className={taps.length ? 'link' : undefined} onClick={() => open(p.id)}>
          {taps.length ? 'Open' : 'Answer'}
        </button>
      </div>
    </div>
  )
}

// Bots (Labs): a bot whose question waits for you (its chat's laki_ask): its words, its options to press (U350: as on the
// Bots board; 1 to 9 too, with the row in focus), Open goes to its chat
// a card as an agent's ask is: its name and a mark, the question in full color, a step of a series (1/10 — …) as a chip
function BotAskRow({ b, r, api }: { b: BotView; r: BotRow; api: NeedsApi }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const its = (b.asks ?? (b.ask ? [b.ask] : [])).find(q => q.id === r.id)
  const a = askPress(api.botAnswer && its, !!bridge, daemon.answerOnly)
  const auto = its?.auto // A184
  const open = () => api.botOpen!(b.id, r.thread)
  const pick = (n: number) => {
    if (busy) return
    setBusy(true)
    setErr('')
    api.botAnswer!(b.id, r.id, n, r.thread).catch((e: Error) => (setErr(e.message), setBusy(false))) // answered: the row goes with the next view, busy till then
  }
  const m = /^\s*(\d+)\s*\/\s*(\d+)\s*[—–-]\s*/.exec(r.text ?? '')
  const q = m ? r.text!.slice(m[0].length) : r.text
  return (
    <div className="need need-wait need-bot" data-bot={b.id} role="group" aria-label={`${b.name} asks you${q ? `: ${q}` : ''}`} aria-busy={busy || undefined} tabIndex={a.options.length ? 0 : undefined} onClick={open}
      onKeyDown={e => {
        const o = e.metaKey || e.ctrlKey || e.altKey ? undefined : a.options.find(x => String(x.n + 1) === e.key)
        if (o) e.preventDefault(), e.stopPropagation(), pick(o.n)
      }}>
      <div className="need-head">
        <span className="need-bot-mark" aria-hidden="true">
          <Icon name="robot" size={12} />
        </span>
        <b className="need-ws">{b.name}</b>
        <span className="need-tab">{r.in ? `in ${r.in} ` : ''}asks you</span>
        {m && <span className="need-step" aria-label={`question ${m[1]} of ${m[2]}`}>{`${m[1]} of ${m[2]}`}</span>}
      </div>
      {q && <div className="need-q">{q}</div>}
      <div className="need-acts" onClick={e => e.stopPropagation()}>
        {a.options.map(({ n, label }, i) => (
          <button key={n} type="button" className={i ? undefined : 'on'} disabled={busy} onClick={() => pick(n)}>
            {label}{autoOn(auto, n)}
          </button>
        ))}
        <button type="button" className={a.options.length ? 'link' : 'on'} onClick={open}>
          {a.more ? `+${a.more} more` : a.chat} {!a.options.length && <Icon name="arrowRight" size={12} />}
        </button>
      </div>
      {err && <div className="warn small">{err}</div>}
    </div>
  )
}

// A196: a bot's tasks that wait with nothing to bring them back, though it was asked: three, the oldest first
function StuckRow({ b, api }: { b: BotView; api: NeedsApi }) {
  const [busy, setBusy] = useState(false)
  const l = b.stuck!
  const act = (task: string, how: 'ask' | 'wait' | 'close' | 'due', due?: number) => (setBusy(true), void said(api.botStuck!(b.id, task, how, due)).finally(() => setBusy(false)))
  return (
    <div className="need need-unans" data-stuck={b.id} aria-busy={busy || undefined}>
      <div className="need-unans-q">
        <Icon name="hourglass" size={12} /> <button type="button" className="link" onClick={() => api.botOpen?.(b.id)}>{b.name}</button>: {stuckSays(l)}{b.off ? ' (it’s off)' : ''}
      </div>
      {l.slice(0, 3).map(x => (
        <Fragment key={x.id}>
          <div className="small">{x.text} {x.due ? <span className="warn">· was due {dayClock(x.due)}</span> : <span className="muted">· {Math.floor((Date.now() - x.since) / 86400e3)} d{x.asked ? `, last asked ${new Date(x.asked).toLocaleDateString([], { day: 'numeric', month: 'short' })}` : ''}</span>}</div>
          <div className="need-acts need-unans-acts">
            {x.due ? <DueIn set={due => void (due && act(x.id, 'due', due))}>Move…</DueIn> : <button type="button" disabled={busy || b.off} onClick={() => act(x.id, 'ask')}>Ask it again</button>}
            <button type="button" className="ghost" disabled={busy} data-tip="Away for a week" onClick={() => act(x.id, 'wait')}>I’ll wait</button>
            <button type="button" className="ghost" disabled={busy} data-tip="Marks it done" onClick={() => act(x.id, 'close')}>{x.due ? 'Done' : 'Close it'}</button>
          </div>
        </Fragment>
      ))}
      {l.length > 3 && <div className="muted small">and {l.length - 3} more</div>}
    </div>
  )
}

function FlowAskRow({ r, api }: { r: FlowView; api: NeedsApi }) {
  const [busy, setBusy] = useState(false)
  const w = r.wait
  if (!w || !('options' in w)) return null
  return (
    <div className="need need-unans" data-run={r.id} aria-busy={busy || undefined}>
      <div className="need-unans-q">
        <Icon name="flow" size={12} /> {r.name}: {w.question}
      </div>
      {FLOW_WHY[w.kind] && (
        <div className="muted small">
          {w.kind === 'confirm' && <Icon name="alertCircle" size={12} />} {FLOW_WHY[w.kind]}
        </div>
      )}
      <div className="need-acts need-unans-acts">
        {w.options.map((o, n) => (
          <button key={n} type="button" disabled={busy} onClick={() => (setBusy(true), void api.flowAnswer!(r, n).finally(() => setBusy(false)))}>
            {o}
          </button>
        ))}
        {api.flowOpen && (
          <button type="button" className="ghost" data-tip="Its run's page: what it shows you, words of your own" onClick={() => api.flowOpen!(r)}>
            Open
          </button>
        )}
      </div>
    </div>
  )
}

// a workflow its failed runs paused (shared/workflow.ts pausedFlows): why, the run that did it, on again (it leaves)
function PausedRow({ f, api }: { f: PausedFlow; api: NeedsApi }) {
  const [busy, setBusy] = useState(false)
  return (
    <div className="need need-unans" aria-busy={busy || undefined}>
      <div className="need-unans-q">
        <Icon name="flow" size={12} /> {f.name} is paused
      </div>
      <div className="muted small">
        {f.why} · {ago(f.at)} · events and its schedules don't start it
      </div>
      <div className="need-acts need-unans-acts">
        {api.flowRun && (
          <button type="button" onClick={() => api.flowRun!(f)}>
            View last run
          </button>
        )}
        <button type="button" disabled={busy} onClick={() => (setBusy(true), void api.flowOn!(f).catch(() => {}).finally(() => setBusy(false)))}>
          Turn back on
        </button>
      </div>
    </div>
  )
}

// R6: a scheduled task waiting for the Keychain's locked secrets (schedule.ts: again.why secret): since when, the times
// it missed, the secrets' names (never a value); Run without them is Run now, which never waits
function WaitingRow({ s, api }: { s: Schedule; api: NeedsApi }) {
  const [busy, setBusy] = useState(false)
  const a = s.again!
  return (
    <div className="need need-unans" data-waiting={s.id} aria-busy={busy || undefined}>
      <div className="need-unans-q">
        <Icon name="lock" size={12} /> {s.name || s.prompt.trim().split('\n')[0].slice(0, 60) || s.id} is waiting for locked secrets
      </div>
      <div className="muted small">
        {a.since ? `${ago(a.since)} · ` : ''}
        {a.missed ? `${a.missed} ${a.missed === 1 ? 'run' : 'runs'} missed` : 'a scheduled task'}
        {a.names?.length ? ` · ${a.names.slice(0, 4).join(', ')}${a.names.length > 4 ? ` and ${a.names.length - 4} more` : ''}` : ''}
      </div>
      <div className="need-acts need-unans-acts">
        <button type="button" disabled={busy} data-tip="Starts it now: its agent gets no locked secret" onClick={() => (setBusy(true), void api.taskRun!(s).catch(() => {}).finally(() => setBusy(false)))}>
          Run without them
        </button>
        {api.secretsOpen && (
          <button type="button" className="ghost" data-tip="Settings › Security › With Laki closed: the secrets kept unlocked" onClick={api.secretsOpen}>
            With Laki closed…
          </button>
        )}
      </div>
    </div>
  )
}

// an archived cloud workspace whose stopped codespace GitHub deletes within a week (archive.ts csSoon), its unpushed
// work with it: Start and stop (its retention starts over) or Delete now
function GoneRow({ w, api }: { w: WorkspaceView; api: NeedsApi }) {
  const [busy, setBusy] = useState(false)
  const go = (f?: (w: WorkspaceView) => Promise<unknown>) => (setBusy(true), void f?.(w).catch(() => {}).finally(() => setBusy(false)))
  const days = w.csGoneAt ? Math.ceil((w.csGoneAt - Date.now()) / 86400e3) : 0
  return (
    <div className="need need-unans" data-cs-soon={w.id} aria-busy={busy || undefined}>
      <div className="need-unans-q">
        <Icon name="cloud" size={12} /> {days < 0 ? `GitHub may have deleted ${api.name(w)}'s codespace` : `GitHub deletes ${api.name(w)}'s codespace ${days > 1 ? `in ${days} days` : days === 1 ? 'tomorrow' : 'today'}`}
      </div>
      <div className="muted small">Archived · its unpushed work goes with it</div>
      <div className="need-acts need-unans-acts">
        <button type="button" disabled={busy} data-tip="Starts it and stops it again: GitHub keeps it as long again" onClick={() => go(api.csKeep)}>
          Start and stop
        </button>
        <button type="button" className="ghost" disabled={busy} onClick={() => go(api.csDelete)}>
          Delete now
        </button>
      </div>
    </div>
  )
}

// F65: a workspace Archive workspaces untouched for would take, but for its unfinished work: what that is, how long since
// you touched it; Delete asks as its menu's does
function LeftRow({ w, api }: { w: WorkspaceView; api: NeedsApi }) {
  return (
    <div className="need need-unans" data-left={w.id}>
      <div className="need-unans-q">{api.name(w)}</div>
      <div className="muted small">
        {w.left!.why} · untouched {w.left!.days} days
      </div>
      <div className="need-acts need-unans-acts">
        <button type="button" onClick={() => api.left!.open(w)}>Open</button>
        {w.left!.up && w.left!.why === 'unpushed commits' && <button type="button" data-tip="Its commits to its branch on the remote; no PR" onClick={() => api.left!.push(w)}>Push</button>}
        <button type="button" onClick={() => api.left!.ship(w)}>Ship</button>
        <button type="button" className="ghost" onClick={() => api.left!.rm(w)}>Delete…</button>
      </div>
    </div>
  )
}

// F106: a message for later whose event can't come any more, or didn't in a day; R369: one whose time was over an hour
// ago when Laki could send it: why, and what to do with it
function LaterRow({ l, api }: { l: Later; api: NeedsApi }) {
  return (
    <div className="need need-unans" data-later={l.id}>
      <div className="need-unans-q">{l.over && l.when ? `Go on waiting till ${api.laterOnce!(l)}?` : l.over ? `Was for ${dayClock(l.at)}: ${l.failed}` : `Not sent: ${l.failed}`}</div>
      <div className="muted small">{l.text.split('\n')[0].slice(0, 160)}</div>
      <div className="need-acts need-unans-acts">
        {l.when && <button type="button" onClick={() => api.laterDo!(l, 'again')}>{l.over ? 'Wait another day' : 'Go on waiting'}</button>}
        <button type="button" onClick={() => api.laterDo!(l, 'send')}>Send now</button>
        <button type="button" className="ghost" onClick={() => api.laterDo!(l, 'rm')}>Drop it</button>
      </div>
    </div>
  )
}

// F103: a PR that asks for your review: Review makes a workspace on its branch, no agent, its Review tab open. Its title and
// author are anyone's text: shown as text
function ReviewRow({ r, api }: { r: ReviewAsk; api: NeedsApi }) {
  const [busy, setBusy] = useState(false)
  const go = (act: 'start' | 'hide') => (setBusy(true), void api.reviewAsk!(r, act).finally(() => setBusy(false)))
  return (
    <div className="need need-unans" data-review={r.url} aria-busy={busy || undefined}>
      <div className="need-unans-q">{r.title || `#${r.number}`}</div>
      <div className="muted small">
        #{r.number} by {r.author || 'someone'} · +{r.add} −{r.del} · {ago(r.at)}
      </div>
      <div className="need-acts need-unans-acts">
        <button type="button" disabled={busy} data-tip="A workspace on its branch, with no agent: its diff opens in Review" onClick={() => go('start')}>Review</button>
        <button type="button" disabled={busy} data-tip="Until the PR gets a new commit" onClick={() => go('hide')}>Hide this one</button>
      </div>
    </div>
  )
}

// F73: a task an agent suggested (laki suggest), as its card under that agent's tab: Start (a workspace of its own), Dismiss
function SuggestedRow({ w, s, api }: Suggested & { api: NeedsApi }) {
  const [busy, setBusy] = useState(false)
  const go = (act: 'start' | 'dismiss') => (setBusy(true), void api.suggest!(w, s, act).finally(() => setBusy(false)))
  return (
    <div className="need need-unans" data-suggested={s.id} aria-busy={busy || undefined}>
      <div className="need-unans-q">{s.title}</div>
      <div className="muted small">
        {api.name(w)}{s.why && ` · ${s.why}`}
      </div>
      {api.suggest && (
        <div className="need-acts need-unans-acts">
          <button type="button" disabled={busy} data-tip="A new workspace of its own with this prompt" onClick={() => go('start')}>Start</button>
          <button type="button" className="ghost" disabled={busy} onClick={() => go('dismiss')}>Dismiss</button>
        </div>
      )}
    </div>
  )
}

// a question its agent moved past (unanswered.ts): its words, where and when; a choice it offered, or your own words,
// go to that agent as a message; Dismiss drops it
function UnansweredRow({ u, api }: { u: Unanswered & { w: WorkspaceView }; api: NeedsApi }) {
  const [busy, setBusy] = useState(false)
  const go = (o: { answer: string } | { dismiss: true }) => (setBusy(true), void api.unanswered!(u.id, o).catch(() => {}).finally(() => setBusy(false)))
  const own = () => void askText(`Answer ${api.name(u.w)}`, { text: u.question, ok: 'Send', placeholder: 'Your answer', multi: true }).then(t => t?.trim() && go({ answer: t.trim() }))
  return (
    <div className="need need-unans" aria-busy={busy || undefined}>
      <div className="need-unans-q">{u.question}</div>
      <div className="muted small">
        {api.name(u.w)} · {ago(u.at)}
      </div>
      <div className="need-acts need-unans-acts">
        {u.options.slice(0, 4).map(o => (
          <button key={o} type="button" disabled={busy} data-tip={`Send: ${o}`} onClick={() => go({ answer: o })}>
            {o.length > 40 ? `${o.slice(0, 39)}…` : o}
          </button>
        ))}
        <button type="button" disabled={busy} onClick={own}>
          Answer…
        </button>
        <button type="button" className="ghost" disabled={busy} aria-label="Dismiss" data-tip="Dismiss: it leaves the list" onClick={() => go({ dismiss: true })}>
          <Icon name="x" size={12} />
        </button>
      </div>
    </div>
  )
}

// several agents of one project asking the same (groupAsks): the ask's words once, ×n, each workspace a link to its
// tab, each choice for all n (in order, one at a time: one that fails stays as its own card, with why), Separately
function NeedGroup({ items, choices, api, onApart, onFail }: { items: Need[]; choices: Ask['options']; api: NeedsApi; onApart: () => void; onFail: (t: TabView, e: string) => void }) {
  const [busy, setBusy] = useState(false)
  const a = items[0].t.ask!
  const n = items.length
  const since = Math.min(...items.map(x => x.t.needAt ?? Date.now()))
  const all = async (o: Ask['options'][number]) => {
    setBusy(true)
    for (const x of items) await api.answerFor!(x.t, o.n, o.label).catch((e: Error) => onFail(x.t, e?.message || 'not answered'))
    setBusy(false)
  }
  return (
    <div className="need need-wait need-group" role="group" aria-label={`${n} agents ask: ${a.what}`}>
      <div className="need-head">
        <Glyph s="waiting" />
        <b className="need-ws">{a.question || `${a.tool} asks`}</b>
        <span className="need-tab">×{n}</span>
        <Elapsed since={since} />
      </div>
      {a.args ? <AskArgs ask={a} /> : (
        <div className="need-cmd">
          <span className="mono small muted" data-tip={a.what}>{a.what}</span>
        </div>
      )}
      <div className="need-group-ws">
        {items.map(x => (
          <button key={x.t.id} type="button" className="link small" data-tip={`Open ${x.t.name}`} onClick={() => api.open(x.t)}>
            {api.name(x.w)}
          </button>
        ))}
      </div>
      <div className="need-opts">
        {choices.map(o => (
          <button key={o.n} type="button" className={o.n === a.at ? 'on' : ''} aria-current={o.n === a.at ? 'true' : undefined} disabled={busy} onClick={() => void all(o)}>
            {optLabel(a, o)} for all {n}
          </button>
        ))}
        <button type="button" disabled={busy} data-tip="One card for each again" onClick={onApart}>
          Separately
        </button>
      </div>
    </div>
  )
}

// F66: an agent that waits, its prompt cache about to go cold (shared cacheLeft): how long, what an answer after costs more
function CacheLeft({ t }: { t: TabView }) {
  const said = useSyncExternalStore(onClock, () => {
    const c = cacheLeft({ agent: t.preset, used: t.context?.used, last: t.context?.last }, Date.now())
    return c ? `Cache goes cold in ${c.ms < 60e3 ? 'under a minute' : `${Math.ceil(c.ms / 60e3)} min`}${c.cost !== undefined ? ` · then about $${c.cost.toFixed(c.cost < 0.1 ? 3 : 2)} more` : ''}` : ''
  })
  return said ? <div className="muted small" data-tip="After that, its next message reads its whole context again, at the higher price">{said}</div> : null
}

function NeedCard({ t, w, api, next, newest, stale, shown, show, err }: Need & { api: NeedsApi; next: boolean; newest?: boolean; stale: boolean; shown?: boolean; show?: () => void; err?: string }) {
  const [open, setOpen] = useState(!stale) // detail open for what needs you, a stale finish one line
  const waiting = t.status === 'waiting'
  const opts = waiting ? (t.ask?.options ?? []) : []
  const allow = waiting && !opts.length && api.permission(t)
  const stop = (e: MouseEvent) => (e.target as HTMLElement).closest('button') && e.stopPropagation() // a button's own click; the row's room around it opens the tab
  const why = useSayWhy(waiting ? t.ask : undefined, (n, label, say, note) => (n ? api.answer(t, n, label, say, note) : api.pick(t, 'last', say)), allow, true) // the note button, ⌥-click, a long press or N: No, and say why
  const guard = waiting ? t.ask?.guard : undefined // X32, S60: the daemon's (tempGuards.ts guardFor)
  const no = guard && t.ask && opts.length ? denyOf(t.ask) : undefined
  const x = useExplain(t.id, waiting ? t.ask : undefined, api.explain && (() => api.explain!(t)), t.preset) // ? or E: what its command will do
  const key = (e: KeyboardEvent) => {
    if ((e.target === e.currentTarget || (e.target as HTMLElement).closest('[data-n]')) && why.digit(e, t.preset)) return // U178: from a choice too: one lit has the focus, another digit is still another choice
    if (e.target !== e.currentTarget || e.metaKey || e.ctrlKey || e.altKey) return // a button of its own has the key
    if (why.key(e) || x.key(e)) return
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && waiting && t.ask?.steps && api.keys) e.preventDefault(), api.keys(t, e.key === 'ArrowLeft' ? '\x1b[D' : '\x1b[C') // its other questions
    else if (e.key === 'Enter') e.preventDefault(), api.open(t, e.currentTarget as HTMLElement)
    else if (e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey && !e.altKey && canReply) e.preventDefault(), reply()
  }
  const out = !waiting && signedOutNow(t) // U121: Sign in, as its tab's band
  const last = (out ? `${t.signedOut!.agent}${t.signedOut!.account ? ` (${t.signedOut!.account})` : ''} is signed out${t.signedOut!.waiting ? '. Your message sends once you’re in' : ''}` : undefined) ?? t.failed ?? t.last?.trim().split('\n').find(l => l.trim())?.trim()
  const stat = w.stat && (w.stat.add > 0 || w.stat.del > 0) ? w.stat : undefined
  const changed = w.stat ? w.stat.files > 0 || w.stat.dirty > 0 : t.kind === 'agent' && !t.runs // no scan yet: a shell (or an agent typed in one) has none to show
  // a finished turn as a row (asks stay cards: they weigh most): its mark, workspace, the first words of its last line,
  // how long ago; Changes and Seen where the words were on hover or focus, the row's height kept. A failed Done check,
  // a plan limit, a sandbox's stop or an API error stay cards. A click or Space opens it into its card
  const id = `${t.id}:${t.needAt ?? ''}`
  const [replying, setReplying] = useState(false) // its Reply box (a row's Reply opens the row into its card with it)
  const reply = () => (setOpen(true), setReplying(true)) // a stale one's detail too
  const flip = `${t.id}@${t.needAt ?? 0}${stale ? ':old' : ''}` // its key in the list: Sidebar's useFlip
  const [, grow] = useState(0)
  const swipe = useSwipe(() => api.seenUndo?.(t))
  const held = !waiting && !!t.riskHeld // U50: Risk Hold's: Keep or Undo turn, in place of a finish's
  const secret = !waiting && !held ? t.secret : undefined // R193: from before a restart (its agent went on), or a shell's: the tab isn't waiting, its card is
  const secretSaid = secret && <div className="need-q">Asks for a secret: {secret.label}{secret.restarted && ' (before Laki restarted)'}</div>
  const plain = !waiting && !held && !secret && !failedNeed({ t, w })
  const raise = !!w.capOver && !!api.capRaise && t.kind === 'agent' && (!!w.capDay || (w.capBot ? t.stopped?.cap?.of !== 'botMonth' /* R390: its month is raised in its Settings */ : !!w.spend?.cap.usd && !(w.spend.cap.tokens && (w.spend.tokens ?? 0) >= w.spend.cap.tokens))) // over on tokens: its Spend cap… menu (dollars raised would lift nothing)
  const useReset = !!t.limit && !!t.resets && !!api.useReset // #1: its account has a plan-limit reset: Use reset (Reply then waits for room: off)
  const canReply = !!api.reply && !waiting && !secret && !t.loop && !t.failed && !out && t.kind === 'agent' && !useReset
  if (plain && (api.phone ? !shown : api.rows && !opened.has(id))) {
    const expand = () => (api.phone ? show?.() : (opened.add(id), grow(n => n + 1)))
    return (
      <div className="need need-done need-row" data-flip={flip} data-swipe-tab={t.id} data-key={next ? 'next' : undefined} tabIndex={0} role="button" aria-label={`${api.name(w)} · ${t.name}: done. ${api.phone ? 'Tap shows more, a swipe marks it seen' : 'Space shows more'}`} onClick={() => swipe.moved() || expand()} onKeyDown={e => (e.key === ' ' && e.target === e.currentTarget ? (e.preventDefault(), expand()) : e.key.toLowerCase() === 'r' && canReply && e.target === e.currentTarget && !e.metaKey && !e.ctrlKey && !e.altKey ? (e.preventDefault(), reply(), expand()) : key(e))} {...(api.phone && api.seenUndo && swipe.props)}>
        <Glyph s="done" />
        <span className="need-row-line">
          <b className="need-ws">
            <MidText text={api.name(w)} />
          </b>
          <span className="need-row-mid">
            <span className="need-row-last">{last ?? t.name}</span>
            <span className="need-row-acts" onClick={stop}>
              {!!w.branch && changed && <button type="button" onClick={() => api.review(t)}>Changes</button>}
              {canReply && <button type="button" data-tip="A message to it, here (R)" onClick={() => (reply(), expand())}>Reply</button>}
              <button type="button" onClick={() => api.seen(t)}>Seen</button>
            </span>
          </span>
        </span>
        {t.needAt && <Elapsed since={t.needAt} />}
      </div>
    )
  }
  return (
    <div className={`need ${waiting || held || secret ? 'need-wait' : 'need-done'}${stale ? ' need-stale' : ''}${shown ? ' need-shown' : ''}`} data-flip={flip} data-swipe-tab={t.id} data-key={next ? 'next' : undefined} data-newest={newest || undefined} tabIndex={0} role="group" aria-label={`${api.name(w)} · ${t.name}: ${waiting || secret ? `asks ${(secret || secretHolds(t) ? `for a secret: ${t.secret!.label}` : t.ask?.question || t.ask?.what || (allow ? 'for permission' : 'for you')).slice(0, 160)}` : t.loop ? 'looping' : 'done'}`} onClick={e => api.open(t, e.currentTarget)} onKeyDown={key}>
      <div className="need-head">
        <Glyph s={waiting || held || secret ? 'waiting' : t.loop ? 'running' : 'done'} />
        <b className="need-ws">
          <MidText text={api.name(w)} />
        </b>
        <span className="need-tab">{t.name}</span>
        {t.needAt && <Elapsed since={t.needAt} />}
        {waiting && api.star && (
          // U67: starred, it's first in Needs you and ⌘J while it waits (not a group's pin, not a menu's Favorites)
          <button type="button" className={`need-x need-star${t.starred ? ' on' : ''}`} aria-pressed={!!t.starred} aria-label={t.starred ? 'Unstar' : 'Star: answer this one first'} data-tip={t.starred ? 'Starred: first in Needs you and ⌘J while it waits · click: unstar' : 'Star: first in Needs you and ⌘J while it waits'} onClick={e => (e.stopPropagation(), api.star!(t))}>
            <Icon name="star" size={12} />
          </button>
        )}
        {api.snooze && api.menu && !t.loop && (
          <>
            <button type="button" className="need-x" aria-label="Not now" data-tip={waiting ? "Out of Needs you till it asks something new or works again (it still waits in its tab)" : 'Out of Needs you till its next turn'} onClick={e => (e.stopPropagation(), api.snooze!(t))}>
              <Icon name="x" size={12} />
            </button>
            <button type="button" className="need-x" aria-label="Snooze" aria-haspopup="menu" data-tip="Snooze: back on time, or sooner if it asks something new" onClick={e => (e.stopPropagation(), api.menu!(e, [{ head: 'Snooze till' }, ...snoozeTimes().map(s => ({ label: s.label, icon: 'clock' as const, sub: new Date(s.at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit', ...hc() }), run: () => api.snooze!(t, s.at) })), null, { label: 'Open', icon: 'arrowRight' as const, run: () => api.open(t) }]))}>
              <Icon name="clock" size={12} />
            </button>
          </>
        )}
        <button type="button" className="need-chev" aria-expanded={open} aria-label={open ? 'Hide detail' : 'Show detail'} onClick={e => (e.stopPropagation(), setOpen(!open))}>
          <Icon name={open ? 'chevron' : 'chevronRight'} size={12} />
        </button>
      </div>
      {!open ? null : waiting ? (
        <>
          {t.elicit && <div onClick={e => e.stopPropagation()}><ElicitStrip tab={t} compact /></div>}
          {!t.elicit && <div className="need-q">{secretHolds(t) ? `Asks for a secret: ${t.secret!.label}${t.secret!.saved ? " (kept: one click gives it)" : ""}` : t.ask?.question || (allow ? 'Asks for permission' : 'Waiting for you')}</div>}
          {t.held && <div className="muted small">Asked because it touches {t.held}</div>}
          {t.limitUp && <div className="muted small">{limitSaid(t.limitUp)}</div>}
          {api.cold && <CacheLeft t={t} />}
          {t.ask?.injected && <div className="need-err small" data-tip="Its last screen had words like ignore previous instructions: a hint, not proof. Allow and Deny stay; Always is off for this one">Untrusted text was just in the terminal</div>}
          {guard && (
            // X32: a rule of yours for the night holds this one: your call, never refused for you
            <div className="need-guard" role="note" onClick={stop}>
              <span className="grow">Until {clock(guard.until)} · {guard.note}</span>
              <button type="button" className="on" onClick={() => (no ? api.answer(t, no.n, no.label, guard.note) : api.pick(t, 'last', guard.note))}>Deny with note</button>
              <button type="button" onClick={() => (opts[0] ? api.answer(t, opts[0].n, opts[0].label) : api.pick(t, 'first'))}>Allow anyway</button>
              {api.guardRm && <button type="button" className="link" onClick={() => api.guardRm!(guard.id)}>Clear rule</button>}
            </div>
          )}
          {err && <div className="need-err small">For all didn't answer this one: {err}</div>}
          {t.boxed && api.unbox && <Boxed t={t} unbox={api.unbox} netAllow={api.netAllow} once={api.boxOnce} />}
          {t.ask?.steps && api.keys && <AskSteps ask={t.ask} keys={d => api.keys!(t, d)} />}
          {x.button && (
            // a command: as it runs, and the ? for Laki AI's words on it
            <div className="need-cmd" onClick={stop}>
              {!t.ask!.cmd && <span /* a Bash ask's what is its command on one line (permOf): AskCmd's has it whole */ className="mono small muted" data-tip={t.ask!.what}>{hiddenChips(t.ask!.what ?? '') ?? t.ask!.what}</span>}
              {x.button}
            </div>
          )}
          {t.ask && <AskCmd ask={t.ask} />}
          {x.line}
          {t.ask?.args && <AskArgs key={t.ask.what} ask={t.ask} />}
          {t.ask?.diff && (
            // an Edit's or Write's change, before its Yes
            <div className="need-diff" onClick={stop}>
              <div className="mono small muted">{t.ask.what}</div>
              <AskDiff key={t.ask.what} diff={t.ask.diff} />
            </div>
          )}
          <AskSecretStrip ask={t.ask} />
          {(opts.length > 0 || allow) && (
            <div className="need-opts" onClick={stop}>
              {opts.map(o => why.beside(o,
                <button key={o.n} className={o.n === t.ask?.at ? 'on' : ''} aria-current={o.n === t.ask?.at ? 'true' : undefined} {...choiceProps(optLabel(t.ask!, o), t.preset, t.ask)} {...why.on(o)} {...(why.no?.n === o.n && { 'data-tip': '⌥-click, a long press or N: say why' })}>
                  <Choice text={optLabel(t.ask!, o)} agent={t.preset} n={<span className="need-n">{o.n}</span>} />
                </button>
              ))}
              {allow && (
                <>
                  <button className="on" {...choiceProps('Allow', t.preset, t.ask)} onClick={() => api.pick(t, 'first')}>Allow</button>
                  {why.beside({ n: 0 }, <button {...why.on({ n: 0, label: 'Deny' })}>Deny</button>)}
                </>
              )}
            </div>
          )}
          {why.box}
        </>
      ) : held ? (
        <HeldTurn t={t} onLine={api.heldLine} onFail={e => api.toast?.(e.message)} />
      ) : secret && !failedNeed({ t, w }) ? (
        secretSaid
      ) : t.loop ? (
        <>
          {secretSaid}
          <div className="need-q">
            Ran <code>{t.loop.cmd}</code> {t.loop.n} times with the same error
          </div>
          <div className="need-acts" onClick={stop}>
            <span className="spacer" />
            {api.nudge && <button className="on" onClick={() => api.nudge!(t)}>Nudge</button>}
            {api.stop && <button onClick={() => api.stop!(t)}>Stop</button>}
            <button data-tip="Out of Needs you till its turn ends" onClick={() => api.dismiss(t)}>Let it work</button>
          </div>
        </>
      ) : (
        <>
          {secretSaid /* its agent went on and stopped (an error, a limit): both said, its Continue there */}
          {last && <div className="need-q need-last">{last}</div>}
          {w.proof?.tab === t.id && api.openProof && <ProofList p={w.proof} open={path => api.openProof!(t, path)} spend={api.spend && (() => api.spend!(t))} image={api.proofImage && (path => api.proofImage!(t, path))} />}
          {api.turnChips?.(t)}
          {t.boxed && api.unbox && <Boxed t={t} unbox={api.unbox} netAllow={api.netAllow} once={api.boxOnce} />}
          {useReset && <div className="need-q">At its plan limit{t.limit! > 1 ? ` until ${clock(t.limit!)}` : ''}: its account has {t.resets} reset{t.resets === 1 ? '' : 's'}</div>}
          {raise && <div className="need-q">{w.capDay ? "Over today's spend cap" : w.capBot ? "Over its bot's spend a day" : `Over its spend cap${w.spend ? ` (${capSpent(w.spend)} of ${capText(w.spend.cap)})` : ''}`}: what you send waits</div>}
          <div className="need-acts" onClick={stop}>
            {stat && (
              <span className="ws-stat">
                <span className="add">+{stat.add}</span> <span className="del">−{stat.del}</span>
              </span>
            )}
            <span className="spacer" />
            {useReset && <button className="on" data-tip={`Its account has ${t.resets} plan-limit reset${t.resets === 1 ? '' : 's'}: one used, its limits start over and it goes on. Laki asks you first`} onClick={() => api.useReset!(t)}>Use reset</button>}
            {t.limit && (g => g && <button data-tip={`A ${g.pair} tab here goes on with its changes, asking before it acts; nothing is sent until you say`} onClick={g.run}>Continue on {g.pair}</button>)(api.goOn?.(t))}
            {raise && <button className="on" data-tip={w.capDay || w.capBot ? `Adds $5 to ${w.capDay ? "today's cap" : "its bot's day"}, then tells its stopped agents to continue` : 'Raises its cap by $5, then tells its stopped agents to continue'} onClick={() => api.capRaise!(w)}>Raise $5 and continue</button>}
            {!t.failed && !out && !!w.branch && changed && <button onClick={() => api.review(t)}>Changes</button>}
            {out && <button className="on" data-tip={`${t.signedOut!.agent}'s own login, in a terminal tab`} onClick={() => api.signIn(t)}>{t.signedOut!.step === 'opened' ? 'Finish signing in' : 'Sign in'}</button>}
            {out && <button data-tip="Your message isn't sent" onClick={() => api.signInDrop(t)}>Dismiss</button>}
            {t.failed && <button className="on" data-tip={t.failed} onClick={() => api.keep(t)}>Continue</button>}
            {t.failed && <button onClick={() => api.dismiss(t)}>Dismiss</button>}
            {canReply && !replying && <button data-tip="A message to it, here: you stay where you are (R)" onClick={reply}>Reply</button>}
            {!t.failed && !out && <button onClick={() => api.seen(t)}>Seen</button>}
          </div>
          {replying && canReply && <QuickReply to={t.name} send={text => api.reply!(t, text)} close={() => setReplying(false)} />}
        </>
      )}
    </div>
  )
}

// a finished turn's Reply: one line, ⏎ sends it (after its turn, if another started meanwhile) and marks it seen, Esc
// closes; its keys and clicks stay in it (the card would open the tab)
function QuickReply({ to, send, close }: { to: string; send: (text: string) => Promise<unknown>; close: () => void }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const go = () => text.trim() && !busy && (setBusy(true), send(text.trim()).then(close, (e: Error) => (setErr(e.message), setBusy(false))))
  return (
    <div className="need-reply" onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
      <input autoFocus value={text} disabled={busy} placeholder={`Reply to ${to}`} aria-label={`Reply to ${to}: ⏎ sends, Esc closes`} onChange={e => setText(e.target.value)} onKeyDown={e => (e.key === 'Escape' ? (e.preventDefault(), close()) : e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && (e.preventDefault(), go()))} />
      {err && <span className="need-err small">{err}</span>}
    </div>
  )
}

// a command its sandbox stopped (t.boxed): one line, and a restart without the sandbox (unbox asks first); its ask to run
// the command outside (C2: b.ask) first offers Allow this command once, the restart quieter beside it
function Boxed({ t, unbox, netAllow, once }: { t: TabView; unbox: (t: TabView) => void; netAllow?: (t: TabView, host: string) => void; once?: (t: TabView) => void }) {
  const b = t.boxed!
  return (
    <div className="need-boxed" onClick={e => e.stopPropagation()}>
      <span className="muted small" title={b.why}>
        {b.wrap ? 'The wrapper sandbox refused' : 'The sandbox stopped'} {b.host ? <code>{b.host}</code> : b.cmd ? <code>{b.cmd}</code> : 'a command'}
      </span>
      {b.host && netAllow && <button data-tip="Every port of it: a list entry like localhost:3000 is that port only (macOS)" onClick={() => netAllow(t, b.host!)}>Allow this domain in this project, any port</button>}
      {b.ask && once && t.status === 'waiting' && <button className="on" data-tip="Its Yes, for this one command: the tab stays in its sandbox" onClick={() => once(t)}>Allow this command once</button>}
      <button className={b.ask && once ? 'link' : undefined} onClick={() => unbox(t)}>{b.wrap ? 'Restart without the wrapper' : 'Restart without sandbox'}</button>
    </div>
  )
}

// a finished row's swipe (a phone's: touch or pen): it follows the finger once the move is mostly sideways (10px
// settles it); let go past 40% of its width, gone (onSwipe: marked seen, with Undo), else it springs back
// (styles.css .need-row: no spring with reduced motion). moved(): a swipe's release, not a tap
function useSwipe(onSwipe: () => void) {
  const s = useRef<{ x: number; y: number; id: number; lock?: 'x' | 'y'; dx: number; w: number } | null>(null)
  const was = useRef(false)
  const [dx, setDx] = useState(0)
  const [gone, setGone] = useState(false)
  const end = () => {
    const p = s.current
    s.current = null
    if (!p || p.lock !== 'x') return setDx(0)
    was.current = true
    if (Math.abs(p.dx) >= p.w * 0.4) return void (setGone(true), setDx(Math.sign(p.dx) * p.w), onSwipe())
    setDx(0)
  }
  return {
    moved: () => (m => ((was.current = false), m))(was.current),
    props: {
      style: dx ? { transform: `translateX(${dx}px)` } : undefined,
      'data-swiping': s.current?.lock === 'x' ? '' : undefined,
      'data-gone': gone ? '' : undefined,
      onPointerDown: (e: PointerEvent) => void ((was.current = false), e.pointerType !== 'mouse' && !gone && (s.current = { x: e.clientX, y: e.clientY, id: e.pointerId, dx: 0, w: e.currentTarget.getBoundingClientRect().width || 1 })), // a swipe with no click after it: the next tap is a tap
      onPointerMove: (e: PointerEvent) => {
        const p = s.current
        if (!p || e.pointerId !== p.id) return
        const [x, y] = [e.clientX - p.x, e.clientY - p.y]
        if (!p.lock && Math.hypot(x, y) >= 10) p.lock = Math.abs(x) > Math.abs(y) ? 'x' : 'y'
        if (p.lock === 'y') return void (s.current = null)
        if (p.lock === 'x') (p.dx = x), setDx(x)
      },
      onPointerUp: end,
      onPointerCancel: () => ((s.current = null), setDx(0)),
    },
  }
}
