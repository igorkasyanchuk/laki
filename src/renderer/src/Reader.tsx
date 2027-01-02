// Reader view: an agent tab's chat as a conversation instead of its terminal (the daemon's chatRead: claude's or
// codex's transcript, read again as the daemon says it grew: meters.ts chatTold, A5). Your messages on the right, its
// answers as Markdown, a run of
// tool calls folded into one line, what it does now; its menu as buttons, a box that sends (send whenIdle). Over the
// box, chips for the subagents and background tasks a claude chat still runs; under an MCP call, its app (McpApp); in
// an answer, a laki-ui block drawn with the UI kit (UiBlock). The terminal stays attached under it: Terminal brings
// it back as it was
import { readersUp, StepDots } from './StepDots'
import { agentSaid, HANDOFF } from '../../shared/fence'
import { mentionText, useRefDrop } from './refDrop'
import { plainLine } from '../../shared/island'
import { readerSel, ReaderReply, type SelectionUse } from './SelPill'
import { createContext, memo, type ReactNode, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { AskCmd, AskDiff, AskSecretStrip, AskSteps, Choice, choiceProps, DiffFind, hiddenChips, useExplain, useSayWhy } from './Diff'
import { ProofList } from './ProofLazy'
import type { SpendView } from './Spend'
import { Glyph } from './Glyph'
import { ask, Fold, Icon, IconButton, type MenuItem, ON, ScrollEdge, useMenu, useNear } from './ui'
import { clock } from './clock'
import type { PeekKind, PeekText } from './peek'
import { TurnFiles } from './TurnFiles'
import { landed, type OnWay, wayWords, workOf, workWords } from './readerTurns'
import { ReadBar, ReadStart, readStore } from './ReaderBar'
import { blocksIn, holdAt, joinTail, letGo, newFrom, newIn, readAt, readKeep, readPlaces, rowKey, type SeenAt, seenOf, seenPlaces } from './places'
import { replySays, splitReply, typedOf, withReply } from '../../shared/promptHistory'
import { UserMsgActions } from './UserMsg'
import { still } from './motion'
import { Modal } from './panels'
import { useReaderPics } from './readerPics'
import type { RunTo } from './links'
import { FileRefs, GhRepo, Markdown, PinLink, RunCode, UiBlocks, UserText } from './MarkdownView'
import { api as daemon, bridge, daemonBase, openExternal } from './api'
import { cloudVoice, useVoice, voiceStart, voiceStop } from './voice'
import { UiBlock } from './UiBlock'
import { drafts, draftsDue, keepDraft, takeDraftPics } from './drafts'
export { carryDraft, flushDraft } from './drafts' // App's, with the Reader's other names
import type { Complete, Img, Inserts } from './PromptInput'
import { askSecret, FileChip, filePics, InsertButton, historyKey, keepFile, linesOf, longPaste, pastedFile, plainKey, richPaste, redrawn, SECRET_CMD, SecretChip, Thumb, useBig, useComplete, useHiddenPaste, usePromptHistory, withImages } from './PromptInput'
import { useSecretHint } from './secretHint'
import { Stash, stashBox } from './Stash'
import { useImprove } from './Improve'
import { OpinionButton } from './Opinion'
import type { OpinionKept, OpinionResult } from './Opinion'
import { tookText } from '../../shared/island'
import type { TimeSpent } from '../../shared/spend'
import { Trim, type TrimApi } from './Spend'
import { coldCache } from '../../shared/prices'
import { mcpNowText } from '../../shared/mcpNow'
import { jumpStep, keepsEnd, lastStep, latestSays, type LeftAt, leftAt, type Mention, pathText, picsIn, promptsOf, reusePrompt, saidTime, type ReaderKid, type ReaderLine, READ_MAX, readerShown, type ReaderTools, readerTimes, replySource, replyTo, retrying, retryText, saidAt, sendsToEnd, silentFor, toolSummary, quoteOf, unsentInto, withMentions, withPaths } from './text'
import { sendIs } from '../../shared/keys'
import { limitSaid, optLabel, ruleFrom } from '../../shared/ask'
import { quickReplies, selReplies } from '../../shared/nextStep'
import { outbox, outText } from './outbox'
import { nudgeSaid, planNow } from '../../shared/todos'
import { type Agent, AGENT_NAMES, CLAUDE_MODES, EFFORTS, HIDDEN, sendQueues, type TabView } from '../../shared/types'
import { runsLabel } from '../../shared/modelLabel'
import { type StepOut, StepText, ToolSteps } from './ToolSteps'
import { EffortPick, ModelPicker, modelsNow } from './ModelPicker'
import type { ArtPick, AskExplained, Found, Proof, SaidShow, StashRow, TurnMark } from '../../shared/types'
import { queueWhy } from '../../shared/queueText'
import { ArtPicker } from './ArtPick'

const PHONE = '(max-width: 640px)'
const onPhone = (f: () => void) => (q => (q.addEventListener('change', f), () => q.removeEventListener('change', f)))(matchMedia(PHONE))
const isPhone = () => matchMedia(PHONE).matches

type Said = ReaderLine // fail: a run of tool calls' failed ones; stopped: you stopped it there; new: a New session line (a /clear)
// what a claude chat runs in the background (the daemon's share.ts bgOf): subagents and background shells
type BgTask = { id: string; kind: 'agent' | 'shell'; name: string; out?: string }
type BgOut = { text: string; size: number; cut?: boolean }
// an MCP App (the daemon's mcpApps.ts): a tool call's app, under the said line it's in (at); src: its page on the daemon
type App = { id: string; at: number; server: string; tool: string; src: string; input: unknown; result?: unknown; error?: boolean }
export type ReaderApi = { inserts?: (t: TabView) => Inserts /* U347: extensions' actions for its box */;
  repo?: (ws: string) => string | undefined /* #10: the workspace's GitHub repo (owner/name) */; pinLink?: (t: TabView, url: string, title: string) => void /* a link of an answer pinned to its workspace's Links (linkPin) */;
  opinionAreas?: boolean; opinion?: (t: TabView, rest?: boolean, areas?: string[]) => Promise<OpinionResult> /* a turn card's Second opinion (Opinion.tsx; none: an older daemon) */; opinionLast?: (t: TabView, sent?: number[]) => Promise<OpinionKept | null> /* its last one, kept (API 280) */; turnTime?: (t: TabView) => Promise<TimeSpent | undefined> /* a turn card's Time line (API 281) */; coldTrim?: (t: TabView) => TrimApi | undefined /* C4: Trim and fork, this Claude tab's (contextExcise) */; freshSession?: (t: TabView) => Promise<unknown> /* C4: New session, from a handover (tabHandover fresh, API 282) */; explain?: (tab: string) => Promise<AskExplained> /* a command ask's ? and E (Laki AI on): Diff.tsx useExplain */; improve?: true /* ✨ in its box (Laki AI on): Improve.tsx */;
  showAgain?: (tab: string, id: string) => Promise<unknown> /* F39: what a laki_show call showed, to look at only */;
  dismiss: (tab: string) => Promise<unknown>; setMode: (tab: string, mode: string) => Promise<unknown>; draft: (tab: string,
  text?: string) => Promise<{ text?: string }>; keys?: (tab: string, data: string) => void; read: (tab: string, v?: number, limit?: number) => Promise<{ none?: boolean; tail?: number;
  v?: number; said?: Said[]; bg?: BgTask[]; apps?: App[]; kept?: boolean; earlier?: number; live?: boolean }>; bgOutput?: (tab: string, id: string) => Promise<BgOut>; step?: (tab: string, id: string) => Promise<StepOut> /* C31: a tool step's output */; onChat?: (tab: string, f: () => void) => () => void /* A5: the daemon's chat event */; appCall?: (tab: string,
  id: string, name: string, args: unknown) => Promise<unknown>; send: (tab: string, text: string, files?: string[]) => Promise<unknown>; answer: (tab: string, n: number,
  label: string, say?: string, note?: true /* C48 */) => void | Promise<boolean>; alwaysAllow?: (tab: TabView) => void; review: (tab: TabView) => void; turnFiles?: (tab: TabView) => Promise<string> /* U136: its last turn's diff */; turnFile?: (tab: TabView, path: string) => void /* that file in Changes' This turn */; undo: (tab: TabView) => void;
  shelf?: (tab: TabView) => StashRow[] | undefined /* C59 */; forward?: (tab: TabView, text: string, at: DOMRect) => void /* C60 */; local?: (tab: TabView) => boolean /* its agent is on this Mac: a file's own path is one it can read */; mentions?: (tab: TabView) => Mention[]; complete?: (tab: TabView) => Complete | undefined /* U173: its box's @ # / */; run?: (tab: TabView, text: string, same?: boolean, to?: RunTo) => unknown; runName?: (to: RunTo) => string | undefined; proof?: (tab: TabView) => Proof | undefined;
  prove?: boolean /* F112 */; openProof?: (tab: TabView, path: string) => void; proofImage?: (tab: TabView, path: string) => Promise<string | undefined>; spend?: (tab: TabView) => Promise<SpendView>; composer?: (tab: TabView) => ReactNode /* C13: the extensions placed over its prompt box (Widgets.tsx ComposerMarks) */; turnChips?: (tab: TabView,
  marks: TurnMark[]) => React.ReactNode; drag?: (tab: TabView, path: string) => void; files?: (tab: TabView) => Promise<{ files: string[]; root?: string; at?: string /* F6: the folder of it the agent starts in */ }>;
  openAt?: (tab: TabView, path: string, line?: number, editor?: boolean) => void; peek?: (tab: TabView, path: string, kind: PeekKind) => Promise<PeekText | undefined | null> /* U165 */; next?: (sent: string) => void /* Send and next's jump (App's nextNeed) */; nextKey?: string;
  artifacts?: (tab: TabView) => Promise<ArtPick[]> /* its box's Artifacts…: the picked ones' paths in the message (ArtPick.tsx) */ } // drag (C10): a turn's file dragged out to Finder or any app // turnChips
  // (P5): a turn's chips from turn place extensions; review, undo: its last turn's changes (the card); mentions: @'s workspaces and projects; run: F6, a shell
  // block's command typed into the workspace's terminal

// the agents whose chats Laki reads (meters.ts' tailOf)
export const readable = (t?: TabView) => !!t && t.kind === 'agent' && (t.preset === 'claude' || t.preset === 'codex' || t.preset === 'pi' || t.preset === 'acp') // acp: an ACP agent's (Labs), the Reader only; pi: its session file (share.ts chatOf)
// Settings › Appearance's: which tool calls show (text.ts readerShown), and whether sending scrolls to the latest (on unless false)
export type ReaderLook = { profile?: { model?: string; effort?: string } /* C30: its tab's profile's */; thoughts?: boolean /* settings.thinking: a chat's thoughts shown (unset: yes) */; tools?: ReaderTools; scroll?: boolean; times?: boolean; cold?: boolean; quick?: unknown /* settings.selReplies */ } // times: F6, on unless false; cold: C4's line, on unless false

// a running claude's permission modes (the chip, a tab's menu): the one on ticked, Bypass red, and greyed with why when it can't be had
export const modeItems = (tab: TabView, set: (mode: string) => unknown): MenuItem[] =>
  CLAUDE_MODES.map(([id, label, sub]) => {
    const no = id === 'bypassPermissions' ? tab.bypassNo : undefined
    return { label, sub: no ?? sub, hint: tab.mode === id ? (tab.modeUnknown ? 'last seen' : ON) : undefined, danger: id === 'bypassPermissions', off: !!no, run: () => void (no || set(id)) }
  })
export const modeLabel = (mode?: string) => (mode === 'auto' ? 'Auto' : mode === 'dontAsk' ? "Don't ask" : CLAUDE_MODES.find(([id]) => id === mode)?.[1])

// Search chats' Enter (Dialogs.tsx openHit): the tab's Reader scrolls to that message once it has it (text.ts saidAt)
const jumps = new Map<string, { who: string; text: string; at?: number }>()
export function readerJump(tab: string, to: { who: string; text: string; at?: number }) {
  jumps.set(tab, to)
  dispatchEvent(new CustomEvent('laki-reader-jump', { detail: tab }))
}

const NONE: Said[] = []
// a turn's chips among the lines, drawn as the Reader is (its extensions' data moves), the lines around them not (U124)
const Chips = createContext<(marks: TurnMark[]) => ReactNode>(() => null)
const RowChips = ({ marks }: { marks: TurnMark[] }) => useContext(Chips)(marks)
type Known = { files: Set<string>; root?: string; at?: string } // the workspace's files (FileRefs)
export function Reader({ tab, project, api, active, look = {}, pulse, onReply, onSelection }: { tab: TabView; project?: string; api: ReaderApi; active: boolean; look?: ReaderLook; pulse?: ReactNode /* U38: the workspace's other tabs at work, while this one is idle */; onReply?: (text: string, at: { x: number; y: number }) => void; onSelection?: (text: string, how: SelectionUse) => void /* U39: its selected words */ }) {
  // U2: the AI button (App's .ai-fab-wrap, by the main area's bottom right) goes up over this box, not onto its Send;
  // --rd-dock, the box's room at the Reader's foot: Frosted floats it over the chat (looks/frosted.css)
  const [paneW, setPaneW] = useState(0)
  const fabOver = useCallback((b: HTMLFormElement | null) => {
    const m = b?.closest<HTMLElement>('.main')
    const r = b?.closest<HTMLElement>('.reader')
    if (!b || !m || !r) return
    const set = () => {
      setPaneW(r.clientWidth) // your long messages measure again as it changes (You), hidden (0) and shown again too; the same width: no render
      const top = b.getBoundingClientRect().top
      m.style.setProperty('--fab-over', `${Math.round(m.getBoundingClientRect().bottom - top + 10)}px`)
      r.style.setProperty('--rd-w', `${r.clientWidth}px`) // the pane's: the prompt list never wider (reader.css .rd-peek)
      r.style.setProperty('--rd-dock', `${Math.round(r.getBoundingClientRect().bottom - top)}px`)
      if (pinned.current && scroll.current && !glide.current.frame) toEnd(scroll.current, false) // U106: the box grew over the chat's end: still at it
    }
    const ro = new ResizeObserver(set)
    ro.observe(b)
    ro.observe(m)
    // U107: a strip over the box (a picture, the queue) takes the chat's room, or the chat grows by itself (a picture in it
    // loads): a pinned one stays at its end. Not when it grew by what you opened in it: that stays where you clicked
    const grown = new ResizeObserver(es => ((high.current = scroll.current?.clientHeight ?? 0), pinned.current) && !(touched.current && es.every(e => e.target !== scroll.current)) && anchor.current === undefined && scroll.current && !glide.current.frame && toEnd(scroll.current, false))
    for (const x of [scroll.current, scroll.current?.querySelector('.reader-col')]) if (x) grown.observe(x)
    return () => {
      ro.disconnect()
      grown.disconnect()
      m.style.removeProperty('--fab-over')
      r.style.removeProperty('--rd-dock')
    }
  }, [])
  const [said, setSaid] = useState<Said[]>()
  // its turns fade in as they come (styles.css' .rd-live), not the ones there as it first paints a tab's chat
  const [liveFor, setLiveFor] = useState('')
  const fading = liveFor === tab.id
  useEffect(() => {
    if (!said || fading) return
    const r = requestAnimationFrame(() => setLiveFor(tab.id))
    return () => cancelAnimationFrame(r)
  }, [said, fading, tab.id])
  const [bg, setBg] = useState<BgTask[]>([])
  const [apps, setApps] = useState<App[]>([])
  const [none, setNone] = useState(false)
  const [keptBy, setKeptBy] = useState(false) // its chat (or an earlier one) read from Laki's copy: the agent deleted its own
  // Load earlier: this tab's newest `n` messages (unset: the daemon's 400), `earlier` more above them; anchor: the
  // distance from the bottom as it asked, kept once they come (the page doesn't jump)
  const [wider, setWider] = useState(() => (n => (n ? { tab: tab.id, n } : undefined))(readPlaces.get(tab.id)?.limit))
  const limit = wider?.tab === tab.id ? wider.n : undefined
  const [earlier, setEarlier] = useState(0)
  const anchor = useRef<number>(undefined)
  // what's typed and not sent, and the quote it goes under (re: Reply on a message): kept as one (keepDraft)
  const [[re, text], setDraft] = useState(() => splitReply(drafts.get(tab.id) ?? ''))
  const setText = useCallback((t: string | ((was: string) => string)) => setDraft(([r, was]) => [r, typeof t === 'string' ? t : t(was)]), [])
  const setRe = (r: string) => setDraft(([, was]) => [r, was])
  const whole = withReply(re, text)
  const kept = useRef(whole)
  useEffect(() => {
    if (whole !== kept.current) keepDraft(tab.id, (kept.current = whole), api.draft)
  }, [whole, tab.id, api.draft])
  useEffect(() => {
    // carryDraft: its draft went to a new tab (emptied), or came here (a box already drawn takes it, unless typed in)
    const carried = (e: Event) => (d => (d.from === tab.id ? ((kept.current = ''), setDraft(['', ''])) : d.to === tab.id && setDraft(now => (d.put || !(now[0] || now[1]) ? ((kept.current = d.text), splitReply(d.text)) : now))))((e as CustomEvent<{ from: string; to: string; text: string; put?: boolean }>).detail)
    addEventListener('laki-draft-carried', carried)
    return () => removeEventListener('laki-draft-carried', carried)
  }, [tab.id])
  useEffect(() => {
    if (tab.drafted && !drafts.get(tab.id) && !draftsDue.has(tab.id)) void api.draft(tab.id).then(r => r.text && setDraft(now => (now[0] || now[1] ? now : (drafts.set(tab.id, r.text!), (kept.current = r.text!), splitReply(r.text!))))).catch(() => {}) // after a restart, or a tab brought back (in drafts: carryDraft's too)
  }, [tab.id]) // eslint-disable-line
  const [hid, setHid] = useState<string>() // the guess Esc hid (settings.nextPrompt's tab.suggest)
  const ghost = !text && tab.status === 'idle' && tab.suggest && tab.suggest !== hid ? tab.suggest : undefined
  const v = useRef<number>(undefined)
  const scroll = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const hidden = useHiddenPaste(box, text) // #6: a paste's hidden characters
  const [histMenu, history] = usePromptHistory(box, setText, { ws: tab.workspace, project, here: 'This workspace' }) // ↑ in the empty box: your prompts (U18: this workspace's first)
  const at = useComplete(box, api.complete?.(tab), setText) // @ a file, workspace or project; # a PR or issue; / a template or its agent's command
  // a workspace's sidebar row dropped on the box (refDrop.ts): its @ mention at the cursor, as the @ list puts it in
  useRefDrop(box, api.mentions && (id => (t => t && (box.current?.focus(), document.execCommand('insertText', false, t)))(mentionText(id, api.mentions!(tab)))))
  // the mic, as the prompt box's (PromptInput): Voice's cloud records into this box (a click starts, the next writes it
  // down; the phone's page too, voiceText at Answer), else macOS dictation in the app
  const voice = useVoice()
  const cloud = cloudVoice()
  const dictate = !cloud && bridge?.dictate ? () => (box.current?.focus(), setTimeout(() => bridge!.dictate!(), 150)) : undefined
  const mic = (cloud || dictate) && (
    <button
      type="button"
      className={`ib rd-mic${cloud && voice.phase !== 'idle' ? ` voice-${voice.phase}` : ''}`}
      aria-label={cloud && voice.phase === 'listening' ? 'Stop and insert' : 'Dictate'}
      data-tip={cloud ? (voice.phase === 'listening' ? 'Stop and insert; Esc drops it' : 'Dictate: tap, talk, then tap again') : 'Dictate (macOS dictation)'}
      disabled={cloud && voice.phase === 'writing'}
      onMouseDown={e => e.preventDefault() /* the box keeps the focus */}
      onClick={cloud ? () => (voice.phase === 'listening' ? voiceStop() : (box.current?.focus(), void voiceStart())) : dictate}
    >
      <Icon name="mic" />
    </button>
  )
  const touched = useRef(false) // U107: you clicked in the chat since its last words: what opens there isn't scrolled away
  const pinned = useRef(true) // at the bottom: it stays there as the chat grows
  const high = useRef(0) // the chat's box as last seen (onScroll)
  // U102: the same as state, for the button back to the end: null at it, else where the chat ended then
  const [away, setAway] = useState<LeftAt | null>(null)
  const pin = (on: boolean) => {
    if (on === pinned.current) return
    pinned.current = on
    if (on) sinceOff()
    else (left.current = undefined), (due.current = 0) // U376: you went up yourself: no jump to what's new as you come back
    setAway(on ? null : leftAt(said ?? [], (said?.length ?? 0) + earlier))
  }
  // U376: where what came while you were away begins, its New line on it till you reach the end or send; left: what you had
  // seen as the window went away with this chat at its end
  const since = useRef<HTMLElement>(undefined), left = useRef<SeenAt>(undefined)
  const sinceOff = () => (since.current?.removeAttribute('data-since'), (since.current = undefined))
  const openNew = (was: SeenAt | undefined) => {
    const { said, earlier } = readNow.current, s = scroll.current
    const at = s && said && newFrom(was, said, earlier)
    const el = at && newIn(s, at)
    if (!el) return false
    cancelAnimationFrame(glide.current.frame), (glide.current.frame = 0)
    sinceOff(), (since.current = el), (el.dataset.since = '')
    ;(pinned.current = false), setAway(leftAt(said, said.length + earlier)), holdAt(s, el, 72 /* under the glass head */)
    return true
  }
  const seenNow = () => (({ said, earlier }) => said && seenOf(said, earlier, blocksIn(scroll.current?.querySelector(`.rd-agent[data-i="${said.length - 1}"]`))))(readNow.current)
  const due = useRef(0) // back at the window: what its read brings counts as come meanwhile till then
  useEffect(() => {
    const out = () => void (pinned.current && (!left.current || due.current) && (document.hidden || !document.hasFocus()) && ((left.current = seenNow()), (due.current = 0))) // focus in a frame of the page's: still here
    const back = () => !document.hidden && left.current && (openNew(left.current) ? (left.current = undefined) : (due.current = Date.now() + 3000))
    addEventListener('blur', out)
    addEventListener('focus', back)
    document.addEventListener('visibilitychange', out)
    return () => (removeEventListener('blur', out), removeEventListener('focus', back), document.removeEventListener('visibilitychange', out))
  }, [tab.id])
  // #8: the list of your prompts by the ▲▼ (PromptPeek): opened by a hover (hover), or its button (typed: its search
  // has the keys); a pick scrolls there and outlines it
  const [peek, setPeek] = useState<false | 'hover' | 'typed'>(false)
  const peekT = useRef(0)
  const peekSoon = (on: boolean) => (clearTimeout(peekT.current), (peekT.current = window.setTimeout(() => setPeek(p => (on ? p || 'hover' : p === 'hover' ? false : p)), on ? 300 : 400)))
  useEffect(() => () => clearTimeout(peekT.current), [])
  const peekPick = (i: number) => {
    setPeek(false)
    const sc = scroll.current
    const el = sc?.querySelector<HTMLElement>(`.rd-you[data-i="${i}"]`)
    if (!sc || !el) return
    pin(false)
    sc.dataset.jumped = '1' // as promptJump's: its scroll unpins the Reader
    el.scrollIntoView({ block: 'center' })
    el.classList.add('rd-hit')
    setTimeout(() => el.classList.remove('rd-hit'), 1600)
  }
  // F57: its words as you typed them, whole, in the box; nothing's sent
  const peekReuse = (i: number) => {
    setPeek(false)
    setText(v => reusePrompt(v, typedOf(said?.[i]?.text ?? '')))
    setTimeout(() => (el => el && (el.focus(), el.setSelectionRange(el.value.length, el.value.length)))(box.current)) // once it's in
  }
  // the hidden runs shown, by their lines' places in the whole chat (U164). true: by a click, it opens and shuts softly;
  // false: at once (a search's, a jump's, a turn that ended as you read it). From the start: the line you left this tab at
  const wasAt = () => new Map((p => (p ? [[p.n, false]] : []))(readPlaces.get(tab.id)))
  const [opened, setOpened] = useState<Map<number, boolean>>(wasAt)
  const openAll = (lines: number[], soft = false) => setOpened(o => new Map([...lines.map(n => [n, soft] as const), ...o]))
  const [jump, setJump] = useState<{ who: string; text: string; at?: number }>() // Search chats' message to scroll to
  useEffect(() => {
    const take = () => (j => j && (jumps.delete(tab.id), setJump(j)))(jumps.get(tab.id))
    take()
    const on = (e: Event) => (e as CustomEvent).detail === tab.id && take()
    addEventListener('laki-reader-jump', on)
    return () => removeEventListener('laki-reader-jump', on)
  }, [tab.id])
  const goRef = useRef<() => void>(undefined)
  const have = useRef<{ said: ReaderLine[]; earlier: number }>(undefined) // the chat as last read, v's
  const watching = useRef(false) // A5: the daemon watches its chat's file (chatRead's live): told as it grows, no asking
  useEffect(() => {
    let alive = true
    v.current = undefined
    watching.current = false
    setOpened(wasAt()) // another tab's
    const go = () =>
      api.read(tab.id, v.current, limit).then(
        r => {
          if (!alive) return
          watching.current = !!r.live
          setNone(!!r.none)
          if (!r.said) return
          const next = joinTail(have.current, r) // U123: what changed, onto what's here
          if (!next) return void ((v.current = undefined), go()) // it doesn't fit (an answer that came out of turn): the whole of it
          have.current = { said: next, earlier: r.earlier ?? 0 }
          ;(v.current = r.v), setSaid(next), setEarlier(r.earlier ?? 0), setBg(r.bg ?? []), setApps(r.apps ?? []), setKeptBy(!!r.kept)
        },
        () => {},
      )
    goRef.current = go
    go()
    // A5: read again as it's told its chat grew (meters.ts chatTold: its transcript watched once read) and as you come
    // back to the window; every 1.5 s while its file isn't watched (none written yet, a /clear's new one: live false) or
    // without the event (an older daemon). Its status or session moving reads it too (below)
    const seen = () => document.visibilityState === 'visible' && go()
    const off = api.onChat?.(tab.id, seen)
    const t = setInterval(() => (off && watching.current ? undefined : seen()), 1500)
    addEventListener('focus', seen)
    document.addEventListener('visibilitychange', seen)
    return () => ((alive = false), off?.(), clearInterval(t), removeEventListener('focus', seen), document.removeEventListener('visibilitychange', seen))
  }, [tab.id, limit])
  useEffect(() => void goRef.current?.(), [tab.status, tab.resumeId])
  // at the bottom, it stays there as the chat grows: while it runs, a glide over --t-spring-soft (its new lines come in
  // under it), else at once; none under Motion: None or Reduce motion. Its own scrolls keep it pinned (glideAt: where it
  // put it); one of yours meanwhile ends it (onScroll)
  const glide = useRef({ frame: 0, at: -1 })
  // U108: the first message in sight and where, kept as this Reader goes (places.ts)
  const placed = useRef(false)
  const readNow = useRef({ said, earlier, left: away, limit })
  useLayoutEffect(() => void (readNow.current = { said, earlier, left: away, limit }))
  useLayoutEffect(() => () => {
    const s = scroll.current
    const { said, ...now } = readNow.current
    if (!s?.clientHeight || !said) return
    const top = s.getBoundingClientRect().top
    // the first that starts in the frame's upper half (what's above it may be another height next time), else the one across it
    const all = [...s.querySelectorAll<HTMLElement>('[data-i]')].map(el => ({ el, y: el.getBoundingClientRect().top - top }))
    const el = (all.find(x => x.y >= 0 && x.y < s.clientHeight / 2) ?? all.findLast(x => x.y < 0))?.el
    readKeep(tab.id, pinned.current, el && { i: Number(el.dataset.i), off: el.getBoundingClientRect().top - top }, { said, ...now }, (due.current ? undefined : left.current) ?? seenNow())
    ;(left.current = undefined), (due.current = 0)
  }, [tab.id])
  useLayoutEffect(() => {
    const s = scroll.current
    if (s && anchor.current !== undefined) return void ((s.scrollTop = s.scrollHeight - anchor.current), (anchor.current = undefined))
    touched.current = false
    if (s && said && !placed.current) {
      placed.current = true // U108: back on this tab: where you were reading it, unless that was its end or is gone
      const p = jump || jumps.has(tab.id) ? undefined : readPlaces.get(tab.id) // a search's message goes first
      const el = s.querySelector<HTMLElement>(`[data-i="${readAt(p, said, earlier)}"]`)
      if (p && el) return (pinned.current = false), setAway(p.left), holdAt(s, el, p.off)
      if (!jump && !jumps.has(tab.id) && openNew(seenPlaces.get(tab.id))) return
    }
    if (left.current && due.current) {
      const was = left.current
      if (Date.now() > due.current || openNew(was)) (left.current = undefined), (due.current = 0)
      if (!pinned.current) return
    }
    if (!s || !pinned.current) return
    toEnd(s, tab.status === 'running')
    return () => cancelAnimationFrame(glide.current.frame)
  }, [said, tab.status])
  function toEnd(s: HTMLElement, soft: boolean) {
    cancelAnimationFrame(glide.current.frame), (glide.current.frame = 0) // 0: none, or onScroll takes your scroll to the top for a glide's own
    const from = s.scrollTop
    const jump = !soft || still() || s.scrollHeight - s.clientHeight - from > s.clientHeight // a page or more away: a jump
    const ms = jump ? 0 : parseFloat(getComputedStyle(s).getPropertyValue('--t-spring-soft')) || 350
    const t0 = performance.now()
    let after = 4 // frames more at the end: a long answer has its height only once painted (.rd-agent's content-visibility)
    const step = (t: number) => {
      const k = ms ? Math.min(1, (t - t0) / ms) : 1
      s.scrollTop = from + (s.scrollHeight - s.clientHeight - from) * (1 - (1 - k) ** 3)
      glide.current.at = s.scrollTop
      glide.current.frame = k < 1 || after-- > 0 ? requestAnimationFrame(step) : 0
    }
    if (jump) step(t0)
    else glide.current.frame = requestAnimationFrame(step)
  }
  // U102: back to the end, and it stays there again: the button's click, and ▼ (⌥⌘↓) past your last prompt (promptJump)
  const back = () => scroll.current && (letGo(scroll.current), pin(true), toEnd(scroll.current, true))
  useEffect(() => {
    const s = scroll.current
    s?.addEventListener('laki-reader-end', back)
    return () => s?.removeEventListener('laki-reader-end', back)
  })
  // U133: the answer under the top edge, when it's taller than the pane (ReaderBar.tsx): read as you scroll, as a turn ends and
  // as the pane's size changes
  const [reading] = useState(readStore)
  const measure = () => reading.measure(scroll.current, () => pinned.current, tab.status === 'running')
  useEffect(() => {
    measure()
    const t = setTimeout(measure, 500) // again once it's painted: a long answer has its height only then (content-visibility)
    return () => clearTimeout(t)
  }, [said, tab.status, paneW])
  const latest = latestSays(away, said ?? [], (said?.length ?? 0) + earlier)
  const more = (n = (said?.length ?? 0) + 200) => {
    const s = scroll.current
    if (s) anchor.current = s.scrollHeight - s.scrollTop
    setWider({ tab: tab.id, n })
  }
  const askBox = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!active) return
    if (!tab.ask) return box.current?.focus({ preventScroll: true })
    // U175: you type: the box keeps it; nobody does: its card, whose keys work then
    if (!document.activeElement || document.activeElement === document.body) askBox.current?.focus({ preventScroll: true })
  }, [active, !!tab.ask])
  // several questions on its card (claude's tabs over the menu): ←/→ outside a text field go between them, as in its
  // terminal; one a card took already (Needs you's, focused) isn't sent again
  const steps = active && !!tab.ask?.steps && !!api.keys
  useEffect(() => {
    if (!steps) return
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || t.closest('input, textarea, select, [contenteditable="true"], .xterm')) return
      e.preventDefault()
      api.keys!(tab.id, e.key === 'ArrowLeft' ? '\x1b[D' : '\x1b[C')
    }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  }, [steps, tab.id])
  const hint = useSecretHint(text, setText, { ws: tab.workspace, send: () => send() })
  const imp = useImprove(box, text, setText, !!api.improve && { tab: tab.id })
  const why = useSayWhy(tab.status === 'waiting' ? tab.ask : undefined, (n, label, say, note) => api.answer(tab.id, n, label, say, note), false, true) // No, and say why
  const explain = useExplain(tab.id, tab.status === 'waiting' ? tab.ask : undefined, api.explain && (() => api.explain!(tab.id)), tab.preset) // ? or E: what its command will do
  const outs = useSyncExternalStore(outbox.on, outbox.get)
  // U132: what you sent that the chat hasn't got yet (readerTurns.ts); what's left once its turn is over goes 5 s later (a
  // command the agent keeps out of its chat), so none stays for good
  const [way, setWay] = useState<OnWay[]>([])
  const onWay = useMemo(() => (way.length ? landed(way.filter(x => x.tab === tab.id), said ?? [], earlier) : way), [way, said, earlier, tab.id])
  const landing = way.length > onWay.length // the real one is drawn in its place now: no entrance of its own
  const over = tab.status !== 'running' && tab.status !== 'waiting' && onWay.length > 0
  useEffect(() => void (landing && setWay(w => w.filter(x => x.tab !== tab.id || onWay.includes(x)))), [landing])
  useEffect(() => {
    if (!over) return
    const t = setTimeout(() => setWay(w => w.filter(x => x.state === 'sending')), 5000)
    return () => clearTimeout(t)
  }, [over, onWay.length])
  // U194: a message's or a step's picture, large, among all of the chat's; closed: the keys back in the box (a phone: no keyboard up)
  const [openPic, bigPic] = useReaderPics(scroll, () => phone || requestAnimationFrame(() => box.current?.focus({ preventScroll: true })))
  const phone = useSyncExternalStore(onPhone, isPhone) // quick replies over the box: a phone's (≤640px)
  const [arts, setArts] = useState(false) // Artifacts…' picker open
  // V20: pictures pasted or dropped in (imageSave, to its workspace's storage), thumbnails over the box, their paths
  // after the words as a prompt box's
  const [imgs, setImgs] = useState<Img[]>([])
  const bigOf = useBig(imgs)
  const [imgErr, setImgErr] = useState('')
  useEffect(() => {
    // F38: one drawn on in a window this agent showed: here, not sent
    const take = () => (l => l.length && (setImgs(x => [...x, ...l]), setTimeout(() => box.current?.focus())))(takeDraftPics(tab.id))
    take()
    const on = (e: Event) => (e as CustomEvent).detail === tab.id && take()
    addEventListener('laki-draft-pic', on)
    return () => removeEventListener('laki-draft-pic', on)
  }, [tab.id])
  const saveImg = (data: string, ext: string) => daemon.call<string>('imageSave', { data, ext, ws: tab.workspace })
  const saveFile = (data: string, name: string) => daemon.call<string>('fileSave', { data, name, ws: tab.workspace })
  // U135: files of all kinds, as the prompt boxes take them: a picture its thumbnail, another a chip, a folder or one too big its
  // own path; what can't go said over the box, the others still in. Always taken: never the window's (a project)
  const [taking, setTaking] = useState(0) // still being kept: nothing is sent without them
  const [fileOver, setFileOver] = useState(false) // files over the box
  const takeFiles = (fs: { f: File; dir: boolean }[]) => {
    if (!fs.length) return false
    setImgErr('')
    const no = (f: File, e: Error) => setImgErr(was => [was, `${f.name || 'image'}: ${e.message}`].filter(Boolean).join(' · '))
    for (const { f, dir } of fs) {
      setTaking(n => n + 1)
      void keepFile(f, saveImg, saveFile, api.local?.(tab), dir)
        .then(k => setImgs(x => [...x, k.url ? { path: k.path, url: k.url } : { path: k.path, ...(!dir && { size: f.size }), ...(k.far && { far: true as const }) }]), (e: Error) => no(f, e))
        .finally(() => setTaking(n => n - 1))
    }
    return true
  }
  const filesIn = (l: DataTransferItemList) => Array.from(l).flatMap(i => (f => (f ? [{ f, dir: !!i.webkitGetAsEntry?.()?.isDirectory }] : []))(i.kind === 'file' ? i.getAsFile() : null))
  const dropIn = {
    onDragOver: (e: React.DragEvent) => e.dataTransfer.types.includes('Files') && (e.preventDefault(), (e.dataTransfer.dropEffect = 'copy'), setFileOver(true)),
    onDragLeave: (e: React.DragEvent) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setFileOver(false),
    onKeyDownCapture: (e: React.KeyboardEvent) => e.key === 'Escape' && setFileOver(false),
    onDrop: (e: React.DragEvent) => (setFileOver(false), e.dataTransfer.types.includes('Files') && (e.preventDefault(), takeFiles(filesIn(e.dataTransfer.items)), box.current?.focus())),
  }
  // your quick replies: the words quoted with one's text, after what's in the box, or sent (⌥)
  const mine = selReplies(look.quick)
  const quickReply = (words: string, reply: string, now: boolean) => {
    const msg = [quoteOf(words), reply].filter(Boolean).join('\n\n')
    const put = () => (setText(v => [v.trimEnd(), msg].filter(Boolean).join('\n\n')), box.current?.focus())
    if (now) sinceOff(), sendsToEnd(look) && pin(true), void api.send(tab.id, msg).catch(() => (setText(v => unsentInto(msg, v)), box.current?.focus()))
    else put()
  }
  const reply = (who: 'you' | 'agent', words: string) => setRe(replyTo(who, words)) // Reply on a message: the strip over the box; the bar focuses it
  // U66: another model or effort for the next message (claude's /model and /effort, typed first by the daemon:
  // turnModel.ts), this turn only or kept on the tab (a restart too); codex's from its next restart only: kept
  const [tm, setTm] = useState<{ open?: boolean; model?: string; effort?: string; keep?: boolean; err?: string }>({})
  const liveModel = tab.preset === 'claude'
  const runsModel = runsLabel('model', { said: modelsNow(tab.preset).items, pick: tm.model, tab: tab.model, profile: look.profile?.model }) // C30
  const runsEffort = runsLabel('effort', { pick: tm.effort, tab: tab.effort, profile: look.profile?.effort })
  const send = () => {
    const t = text.trim()
    const sec = SECRET_CMD.exec(t) // #1: /secret (NAME): its dialog, a chip, nothing sent yet
    if (sec) return void (setText(''), askSecret(sec[1] ?? '', tab.workspace).then(i => i && setImgs(x => [...x, i]), (e: Error) => setImgErr(e.message)).finally(() => box.current?.focus()))
    if (taking || (!t && !imgs.length)) return
    const was = imgs
    const to = /^(\/[\w:-]+(\s|$)|!)/.test(t) ? '' : re // a command goes as it is: the agent knows it by its first character
    setText('')
    if (to) setRe('')
    setImgs([])
    sinceOff()
    if (sendsToEnd(look)) pin(true)
    const words = withMentions(t, api.mentions?.(tab) ?? []) // a line for each @ it names
    const msg = withReply(to, withImages(words, was))
    const turn = tm.model || tm.effort ? { ...(tm.model && { model: tm.model }), ...(tm.effort && { effort: tm.effort }), keep: !!tm.keep || !liveModel } : undefined
    if (turn) setTm({})
    const files = was.filter(i => !i.secret).map(i => i.path) // C12: its turn's (askedFiles); a secret's file never
    // U132: in the chat at once, till its transcript has it; one Laki queues shows in the queue's strip instead
    const key = `${Date.now()}.${Math.random()}`
    setWay(w => [...w, { key, tab: tab.id, text: msg, ...(was.length && { words: withReply(to, words) }), shows: t, pics: was.filter(i => !i.secret), after: (said?.length ?? 0) + earlier, state: 'sending' }])
    const drop = () => setWay(w => w.filter(x => x.key !== key))
    const went = (r?: { queued?: number; steered?: boolean }) => (r?.queued ? drop() : setWay(w => w.map(x => (x.key === key ? { ...x, state: r?.steered ? 'steered' : 'sent' } : x))))
    void (turn ? daemon.call('send', { target: tab.id, text: msg, whenIdle: true, steer: true /* as api.send: never into a question's menu (U175: the box is there while it asks) */, ...(files.length && { attached: files }), ...turn }) : api.send(tab.id, msg, files)).then(r => went(r as Parameters<typeof went>[0])).catch((e: Error) => (drop(), setDraft(([r, v]) => [r || to, unsentInto(t, v)]), setImgs(x => [...was, ...x]), turn && setTm({ ...turn, open: true, err: e.message })))
  }
  // Send and next: sent now, or false (nothing to send, a file still being attached, a pasted secret's line shown first);
  // App's key asks by laki-send-next on the box (canceled: stay), the Send menu by api.next
  const sendNext = () => {
    let sent = false
    if (text.trim() && !taking) hint.guard(() => ((sent = true), send()))
    return sent
  }
  useEffect(() => {
    const el = box.current
    const on = (e: Event) => void (sendNext() || e.preventDefault())
    el?.addEventListener('laki-send-next', on)
    return () => el?.removeEventListener('laki-send-next', on)
  })
  const now = tab.plan && !tab.plan.stale ? planNow(tab.plan) : undefined
  // F46: a step's dot (here or on its tab): "About step N (its title): " after what's typed, the box focused
  const stepPut = (t: string) => (setText(v => (v.trim() ? `${v.trimEnd()}\n${t}` : t)), box.current?.focus())
  useEffect(() => {
    const on = (e: Event) => (d => d.tab === tab.id && stepPut(d.text))((e as CustomEvent<{ tab: string; text: string }>).detail)
    addEventListener('laki-step-ask', on)
    readersUp.set(tab.id, (readersUp.get(tab.id) ?? 0) + 1) // U79: drawn: the window leaves its dots' asks to it
    return () => (removeEventListener('laki-step-ask', on), (n => (n > 1 ? readersUp.set(tab.id, n - 1) : readersUp.delete(tab.id)))(readersUp.get(tab.id) ?? 0), undefined)
  }, [tab.id])
  const silent = useSilent(tab, said, active) // #23: seconds it's been quiet past SILENT_S, while it runs
  const stopTurn = () => api.keys?.(tab.id, '\x1b') // Esc in its terminal: the turn stops
  // Run in background: Claude Code's ⌃B while a shell command of its turn runs: the command goes on in the background
  // (Background · n), the turn ends and the next message can go
  const shellNow = tab.preset === 'claude' && tab.status === 'running' && !!api.keys && /^Bash\b/.test(lastStep(said) ?? '')
  const toBackground = () => api.keys?.(tab.id, '\x02')
  // the chips over the box: Subagents · n, Background · n; a click lists them, each with Show output and Stop
  const [menu, openMenu] = useMenu()
  const [out, setOut] = useState<{ task: BgTask; got?: BgOut; err?: string; ended?: boolean }>()
  useEffect(() => {
    if (!out || !api.bgOutput || out.ended) return // ended: nothing more to read
    let alive = true
    const go = () => api.bgOutput!(tab.id, out.task.id).then(got => alive && setOut(o => (o?.task.id === out.task.id ? { ...o, got, err: undefined } : o)), e => alive && setOut(o => o && (o.got ? { ...o, ended: true } : { ...o, err: (e as Error).message }))) // ended: its last output stays
    go()
    const seen = () => document.visibilityState === 'visible' && go()
    const off = api.onChat?.(tab.id, seen) ?? (t => () => clearInterval(t))(setInterval(seen, 2000)) // A5: as its file grows
    return () => ((alive = false), off())
  }, [out?.task.id, out?.ended, tab.id])
  const live = tab.status !== 'exited' ? bg : []
  // a subagent in this turn (its call's id) stops with the turn (Esc); a background one or a shell: the agent is asked
  const stop = (t: BgTask) => void api.send(tab.id, tab.preset === 'codex' ? `Stop your subagent ${t.id} (${t.name}) now, with close_agent, then say it's stopped.` : `Stop the background ${t.kind === 'agent' ? 'subagent' : 'task'} ${t.id} (${t.name}) now, with TaskStop (or KillShell), then say it's stopped.`).catch(() => {})
  const chipMenu = (e: React.MouseEvent, list: BgTask[]) =>
    openMenu(
      e,
      list.map(t => {
        const inTurn = t.id.startsWith('toolu_')
        return {
          label: t.name,
          icon: t.kind === 'agent' ? 'agent' : 'terminal',
          mono: t.kind === 'shell',
          sub: inTurn ? 'in this turn: Esc stops it with the turn' : t.id,
          items: [
            ...(t.out && api.bgOutput ? [{ label: 'Show output', icon: 'file', run: () => setOut({ task: t }) } as MenuItem] : []),
            ...(inTurn ? [] : [{ label: 'Stop', icon: 'stop', danger: true, tip: `Asks ${tab.name} to stop it`, run: () => stop(t) } as MenuItem]),
          ],
        } as MenuItem
      }),
    )
  const chips = live.length > 0 && (
    <div className="rd-chips">
      {(['agent', 'shell'] as const).map(k =>
        (list =>
          list.length > 0 && (
            <button key={k} type="button" className="rd-chip" data-tip={k === 'agent' ? 'Subagents it started that still work' : 'Commands it left running in the background'} onClick={e => chipMenu(e, list)}>
              <Icon name={k === 'agent' ? 'agent' : 'terminal'} size={12} />
              {k === 'agent' ? 'Subagents' : 'Background'} · {list.length}
            </button>
          ))(live.filter(t => t.kind === k)),
      )}
    </div>
  )
  const outBox = out && (
    <div className="rd-out">
      <div className="rd-out-head">
        <span className="mono small grow">{out.task.name}</span>
        {out.ended ? <span className="muted small">ended</span> : out.got?.cut && <span className="muted small">its last 64 KB</span>}
        <button type="button" className="link small" aria-label="Close" onClick={() => setOut(undefined)}>
          ×
        </button>
      </div>
      {out.err ? <div className="warn small">{out.err}</div> : <pre className="rd-out-text">{out.got ? out.got.text || '(nothing yet)' : 'Loading…'}</pre>}
    </div>
  )
  const repo = api.repo?.(tab.workspace)
  const uiDraw = useMemo(() => (json: string) => <UiBlock json={json} onSend={text => void api.send(tab.id, text).catch(() => {})} onFill={stepPut} trusted={repo ? ['github.com'] : undefined} />, [tab.id, !!repo])
  // the chat's lines: what Tool calls in the Reader hides goes in runs, each one line (n steps hidden · Show)
  const running = tab.status === 'running'
  const fold = look.tools === 'fold'
  const busy = running || (fold && tab.status === 'waiting') // V90: it asks you something: its turn isn't over
  const shown = useMemo(() => readerShown(said ?? NONE, look.tools, busy), [said, look.tools, busy])
  // V90: a turn that ends (or that you add to) while you read up in the chat stays as it is, its capsule over it
  const [was, setWas] = useState({ shown, earlier, tab: tab.id, fold })
  if (was.shown !== shown) {
    setWas({ shown, earlier, tab: tab.id, fold })
    const went = fold && was.fold && was.tab === tab.id && !pinned.current ? shown.flatMap((s, i) => (!s && was.shown[earlier + i - was.earlier] ? [earlier + i] : [])) : []
    if (went.length) openAll(went)
  }
  // a jump: its message found, its hidden run shown, scrolled to the middle and lit a moment. Not among them yet: more of
  // the chat read, once per answered read (U303, jumpStep), a line at the top meanwhile
  const askedAt = useRef<Said[]>(undefined)
  const [lost, setLost] = useState(false)
  useEffect(() => {
    if (!lost) return
    const t = setTimeout(() => setLost(false), 8000)
    return () => clearTimeout(t)
  }, [lost])
  useEffect(() => {
    if (!jump || !said || askedAt.current === said) return
    const i = saidAt(said, jump)
    const to = jumpStep({ i, read: said.length, earlier, at: jump.at, from: said.find(s => s.at)?.at })
    if (typeof to === 'object') return void ((askedAt.current = said), more(to.widen))
    setJump(undefined)
    if (to === 'gone') return setLost(true)
    setLost(false)
    toMsg(i)
  }, [jump, said, shown])
  // Search earlier (the find bar's): the same words in twice as much of the chat, what's folded there opened too
  const finding = useRef('')
  const deeper = useRef(false)
  useEffect(() => void (deeper.current && finding.current && ((deeper.current = false), findIn(finding.current))), [said])
  // ⌘F's words in what's folded: opened, so they're found
  const findIn = (word: string) => {
    const at = (said ?? NONE).flatMap((x, i) => (!shown[i] && x.text.toLowerCase().includes(word) ? [earlier + i] : []))
    if (at.length) pin(false), openAll(at)
  }
  const deep = earlier > 0 && (said?.length ?? 0) < READ_MAX
  const toMsg = (i: number, steps = false /* its run's steps too */) => {
    if (i < 0) return
    let f = i // its hidden run's first line (flush's key)
    while (f > 0 && !shown[f - 1]) f--
    if (!shown[i]) openAll([earlier + f])
    pin(false)
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const el = scroll.current?.querySelector<HTMLElement>(`[data-i="${i}"]`)
        if (!el) return
        if (steps && el instanceof HTMLDetailsElement) el.open = true
        el.scrollIntoView({ block: 'center' })
        pin((s => s.scrollHeight - s.scrollTop - s.clientHeight < 40)(scroll.current!)) // in sight already: nothing scrolled, no onScroll
        el.classList.add('rd-hit')
        setTimeout(() => el.classList.remove('rd-hit'), 2000)
      }),
    )
  }
  // F6: when each message was sent, and each finished turn's end, length and cost
  const times = useMemo(() => (look.times === false ? [] : readerTimes(said ?? [], running)), [said, running, look.times])
  const runCode = useMemo(() => (api.run ? { run: (text: string, same?: boolean, to?: RunTo) => api.run!(tab, text, same, to), name: (to: RunTo) => api.runName?.(to), here: true } : undefined), [tab.id])
  // #8: the workspace's files, for the paths in its answers (MarkdownView FileRefs): read again as it says more, every 15 s
  // at most, the last change's read at the end of that wait (its final answer names the files it just made)
  const [known, setKnown] = useState<Known>()
  const knownAt = useRef(0)
  const mounted = useRef(true)
  useEffect(() => ((mounted.current = true), () => void (mounted.current = false)), [])
  useEffect(() => {
    if (!api.files) return
    // a read in flight is kept as said grows (its messages load just after the first read), dropped only once it's gone
    const read = () => ((knownAt.current = Date.now()), void api.files!(tab).then(r => mounted.current && setKnown({ files: new Set(r.files), root: r.root, at: r.at }), () => {}))
    const wait = 15000 - (Date.now() - knownAt.current)
    const t = wait > 0 ? setTimeout(read, wait) : (read(), undefined)
    return () => clearTimeout(t)
  }, [tab.id, said?.length])
  const ghRepo = useMemo(() => ({ repo }), [repo])
  const pinLink = useMemo(() => api.pinLink && ((url: string, title: string) => api.pinLink!(tab, url, title)), [tab.id, !!api.pinLink])
  const fileRefs = useMemo(() => {
    if (!known || !api.openAt) return undefined
    const there = (q: string) => [q, `${known.at}/${q}`].find(f => known.files.has(f)) // F6: from the repo's root, else from the agent's folder of it
    const has = (p: string) => there(known.root && p.startsWith(`${known.root}/`) ? p.slice(known.root.length + 1) : p.replace(/^\.\//, ''))
    return { has, open: (path: string, line?: number, editor?: boolean) => api.openAt!(tab, path, line, editor), ...(api.peek && { peek: (path: string, kind: PeekKind) => api.peek!(tab, path, kind) }) }
  }, [known, tab.id])
  const allowed = useSame(tab.allowed)
  const marks = useSame(tab.marks)
  const { at: chipsAt, late } = useMemo(() => marksIn(said ?? NONE, api.turnChips ? (marks ?? []) : []), [said, marks, !!api.turnChips])
  // what the lines do (ReaderRows): one object for the Reader's life, each asking the latest render
  const nowTab = useRef(tab)
  nowTab.current = tab
  const tabOf = useCallback(() => nowTab.current, [])
  const latestActs = useRef<RowActs>(undefined)
  latestActs.current = {
    source: (re, i) => toMsg(replySource(said!, re, i)),
    edit: (d, focus = true) => (setDraft(d), focus && box.current?.focus()),
    reply,
    big: img => openPic(img),
    // V90: with a failed step, its run opened and in sight
    open: (lines, fail) => (openAll(lines, fail === undefined), fail !== undefined && toMsg(fail, true)),
    shut: lines => setOpened(o => new Map([...o].filter(([n]) => !lines.includes(n)))),
  }
  const acts = useMemo((): RowActs => ({ source: (...a) => latestActs.current!.source(...a), edit: (...a) => latestActs.current!.edit(...a), reply: (...a) => latestActs.current!.reply(...a), big: (...a) => latestActs.current!.big(...a), open: (...a) => latestActs.current!.open(...a), shut: (...a) => latestActs.current!.shut(...a) }), [])
  return (
    <UiBlocks.Provider value={uiDraw}>
    <RunCode.Provider value={runCode}>
    <FileRefs.Provider value={fileRefs}>
    <PinLink.Provider value={pinLink}>
    <GhRepo.Provider value={ghRepo}>
    <div className={fading && !landing ? 'reader rd-live' : 'reader'} data-reader={tab.id} data-tight={paneW > 0 && paneW < 520 ? '' : undefined /* a narrow pane: the box in two rows, as a phone's */}>
      <ReaderReply scroll={scroll} quick={mine} onQuick={quickReply} onReply={onReply} onSelection={onSelection} />
      {(said?.filter(x => x.who === 'you').length ?? 0) > 1 && (
        <div className="rd-jump" onMouseEnter={() => peekSoon(true)} onMouseLeave={() => peekSoon(false)}>
          <button type="button" data-tip="Your previous prompt (⌥⌘↑; Settings › Keys)" aria-label="Your previous prompt" onClick={e => (j => j && j())(promptJump(-1, e.currentTarget))}>▲</button>
          <button type="button" data-tip="Your next prompt (⌥⌘↓)" aria-label="Your next prompt" onClick={e => (j => j && j())(promptJump(1, e.currentTarget))}>▼</button>
          <button type="button" className={peek ? 'on' : undefined} data-tip={peek ? undefined : 'Your prompts: browse and search them'} aria-label="Your prompts" aria-expanded={!!peek} onClick={() => setPeek(p => (p === 'typed' ? false : 'typed'))}>
            <Icon name="list" size={12} />
          </button>
          {peek && said && <PromptPeek said={said} typed={peek === 'typed'} onPin={() => setPeek('typed')} onLeave={() => setPeek(false)} onPick={peekPick} onReuse={peekReuse} onClose={() => (setPeek(false), box.current?.focus())} />}
        </div>
      )}
      <ReadBar store={reading} said={said ?? NONE} toMsg={toMsg} phone={phone} />
      <div className="reader-scroll" ref={scroll} data-find onScroll={e => {
        const s = e.currentTarget
        measure()
        if (glide.current.frame && Math.abs(s.scrollTop - glide.current.at) <= 1) return // the glide's own
        cancelAnimationFrame(glide.current.frame), (glide.current.frame = 0)
        // as the box or the chat grows, the browser's own shift down comes here before their observer: still at the end
        pin(!s.dataset.jumped && keepsEnd({ left: s.scrollHeight - s.scrollTop - s.clientHeight, pinned: pinned.current, up: s.scrollTop < glide.current.at, opened: touched.current, resized: s.clientHeight !== high.current }))
        high.current = s.clientHeight
        if (pinned.current) glide.current.at = s.scrollTop
        delete s.dataset.jumped
      }}>
        <ScrollEdge glass />
        <DiffFind at={scroll} what="the chat" unfold={findIn} onWord={w => void (finding.current = w)} older={deep ? { says: `in the newest ${said?.length.toLocaleString()}`, run: () => ((deeper.current = true), more(Math.min(READ_MAX, (said?.length ?? 0) * 2))) } : undefined} /> {/* ⌘F: the chat's words, as a diff's (Diff.tsx), from the selection */}
        {/* a picture in a message opens large (one in a link stays the link's), zooming from where it was */}
        <div
          className="reader-col"
          role="presentation" // a mouse's shortcut only: the picture shows in the message either way
          onClickCapture={() => (touched.current = true)}
          onClick={e => {
            const img = e.target instanceof HTMLImageElement && !e.target.closest('a') && e.target.closest('.md') ? e.target : null
            if (img) openPic(img)
          }}
        >
          {(jump || lost) && <div className="reader-going small muted" role="status">{lost ? `That message isn't in ${deep ? 'the part' : 'what'} the Reader can read` : `Going to ${jump?.at ? new Date(jump.at).toLocaleDateString([], { day: 'numeric', month: 'short' }) : 'the message'}…`}</div>}
          {deep && (
            <button type="button" className="reader-earlier" onClick={() => more()}>
              Load earlier messages ({earlier} more)
            </button>
          )}
          {keptBy && <div className="reader-kept small muted" title="The agent deleted its own file of this chat: Laki kept a copy as the workspace was archived. Its session can't be resumed: a new one goes on below the New session line.">Kept by Laki</div>}
          {none && !said?.length && (
            <div className="reader-empty muted">
              {tab.name}'s chat shows here once it has said something.
              <div className="reader-starts">{/* B6: three ways to start: a click fills the box, nothing is sent */}
                {['Explain how this project is laid out', 'Find a small bug and fix it, with a test', 'What would you clean up here first?'].map(x => (
                  <button key={x} type="button" onClick={() => (setText(x), box.current?.focus())}>
                    {x}
                  </button>
                ))}
              </div>
            </div>
          )}
          <Chips.Provider value={m => api.turnChips?.(tab, m)}>
          <ReaderRows said={said ?? NONE} earlier={earlier} shown={shown} fold={fold} times={times} apps={apps} opened={opened} chipsAt={chipsAt} running={running} exited={tab.status === 'exited'} thoughts={look.thoughts !== false} width={paneW} known={known} allowed={allowed} ws={tab.workspace} api={api} tabOf={tabOf} acts={acts} />
          </Chips.Provider>
          {tab.changes && tab.status !== 'running' && <TurnCard tab={tab} api={api} />}
          {tab.status !== 'running' && api.openProof && (p => p && <div className="rd-proof"><ProofList p={p} prove={api.prove ? tab : undefined} open={path => api.openProof!(tab, path)} spend={api.spend && (() => api.spend!(tab))} image={api.proofImage && (path => api.proofImage!(tab, path))} /></div>)(api.proof?.(tab))}
          {late.length > 0 && <div className="rd-marks">{api.turnChips!(tab, late)}</div>}
          {onWay.filter(m => !outs.box.some(it => it.tab === tab.id && it.method === 'send' && outText(it) === m.text) /* the outbox's own bubble, below */).map(m => (
            <div key={m.key} className="rd-you rd-pending rd-way">
              {m.pics.length > 0 && <div className="rd-way-pics">{m.pics.map(i => (i.url ? <Thumb key={i.path} i={i} /> : <FileChip key={i.path} path={i.path} size={i.size} far={i.far} />))}</div>}
              {m.shows}
              <div role="status" className="muted small">{wayWords(m.state, AGENT_NAMES[tab.preset as Agent] ?? tab.name)}</div>
            </div>
          ))}
          {/* the remote page's outbox, this tab's: what you sent while the link was down, at the end where it will land */}
          {outs.box.filter(it => it.tab === tab.id && it.method === 'send').map(it => (
            <div key={it.cid} className="rd-you rd-pending">
              {outText(it)}
              <span className="muted small"> · {outs.sending === it.cid ? 'Sending…' : 'Queued offline'}{outs.sending !== it.cid && <> · <button type="button" className="link" onClick={() => outbox.cancel(it.cid)}>Cancel</button></>}</span>
            </div>
          ))}
          {tab.status === 'running' && (
            <div className="rd-working muted">
              <Glyph s="running" /> {tab.team ? `Team ${tab.team.n}/${tab.team.m} working` : (now ?? 'Working')}…
            </div>
          )}
          {tab.plan && <div className="rd-plan"><StepDots plan={tab.plan} onPick={stepPut} /></div> /* F46 */}
          {retrying(tab) && <RetryNote retry={tab.retry!} />}
          {tab.failed && (
            <div className="rd-failed small">
              <span className="rd-failed-why">{tab.failed}</span>
              <button type="button" onClick={() => void api.send(tab.id, 'continue').catch(() => {})}>Continue</button>
              <button type="button" onClick={() => void api.dismiss(tab.id).catch(() => {})}>Dismiss</button>
            </div>
          )}
          {tab.cutOff && tab.status !== 'running' && ( // R303
            <div className="rd-failed small" role="status">
              <span className="rd-failed-why">Laki restarted in the middle of this turn{tab.changes?.n ? `: ${tab.changes.n} file${tab.changes.n === 1 ? '' : 's'} changed so far` : ''}.</span>
              {[true, false].map(go => <button key={`${go}`} type="button" onClick={() => void daemon.call('cutOffGo', { tabs: [tab.id], go }).catch((e: Error) => console.warn(`cut off: ${e.message}`))}>{go ? 'Continue' : 'Dismiss'}</button>)}
            </div>
          )}
          {tab.woke && tab.status === 'running' && (
            // the Mac slept mid-turn and its chat has been quiet since it woke (daemon/wakeOffer.ts): Continue is Esc, then
            // "Continue" (send's interrupt mode); nothing goes unless you click
            <div className="rd-failed small" role="status">
              <span className="rd-failed-why">The Mac slept while this turn was running, and the agent has been quiet since it woke.</span>
              <button type="button" onClick={() => void daemon.call('wakeDismiss', { tab: tab.id }).then(() => daemon.call('send', { target: tab.id, text: 'Continue', mode: 'interrupt' })).catch((e: Error) => console.warn(`continue: ${e.message}`))}>Continue</button>
              <button type="button" onClick={() => void daemon.call('wakeDismiss', { tab: tab.id }).catch((e: Error) => console.warn(`dismiss: ${e.message}`))}>Dismiss</button>
            </div>
          )}
        </div>
      </div>
      {!latest && <ReadStart store={reading} scroll={() => scroll.current} unpin={() => pin(false)} />}
      {latest && ( // no height of its own, out of the scroll: over the box's top edge (frosted.css knows it stands between them)
        <div className="rd-end">
          <button type="button" className={latest === 'Latest' ? 'rd-chip' : 'rd-chip new'} data-tip="To the end of the chat, and stay there" onClick={() => (back(), !phone && box.current?.focus({ preventScroll: true }))}>
            <Icon name="arrowDown" size={12} /> {latest}
          </button>
        </div>
      )}
      {outBox}
      {chips}
      {menu}
      {/* U175: over the box, which stays with what you type: a message goes in the queue meanwhile, never into its menu */}
      {tab.planAsk && tab.ask ? (
        <div className="rd-ask muted">It asks you to approve its plan: below, where you can change it too.</div>
      ) : tab.ask && (
        <div className="rd-ask" ref={askBox} tabIndex={-1} role="group" aria-label={`${tab.name} asks`} onKeyDown={e => void (why.digit(e, tab.preset) || why.key(e) || explain.key(e)) /* 1–9 (U178), N and E, the card focused or a choice of it */}>
          {tab.ask.tool && (
            // claude's permission ask: the tool and what it touches, as written (App's ask bar is hidden in the Reader)
            <span className="rd-perm"><span className="tag">{tab.ask.tool}</span> {!tab.ask.cmd && <span className="mono">{hiddenChips(tab.ask.what ?? '') ?? tab.ask.what}</span>}{explain.button}</span>
          )}
          <AskCmd ask={tab.ask} />
          {explain.line}
          <span className="muted">{tab.ask.question || `${tab.name} asks:`}</span>
          {tab.ask.steps && api.keys && <AskSteps ask={tab.ask} keys={d => api.keys!(tab.id, d)} />}
          {tab.ask.diff && <AskDiff key={tab.ask.what} diff={tab.ask.diff} />}
          <AskSecretStrip ask={tab.ask} />
          <div className="rd-opts">
            {tab.ask.options.map(o => why.beside(o,
              <button key={o.n} className={o.n === tab.ask!.options[0].n ? 'primary' : ''} {...choiceProps(optLabel(tab.ask!, o), tab.preset, tab.ask)} {...(o.n < 10 && { 'data-tip': why.no?.n === o.n ? `${o.n}; ⌥-click, a long press or N: say why` : `${o.n}` })} {...why.on(o) /* last: its tip says why one is off */}>
                <Choice text={optLabel(tab.ask!, o)} agent={tab.preset} n={`${o.n}. `} />
              </button>
            ))}
            {api.alwaysAllow && ruleFrom(tab.ask) && (
              <button type="button" className="link small" data-tip="A rule of the project's: the same ask from any agent here is answered Allow (Settings › the project › Auto-answer rules)" onClick={() => api.alwaysAllow!(tab)}>
                Always allow in this project
              </button>
            )}
            {tab.ask.injected && <span className="need-err small">Untrusted text was just in the terminal</span>}
            {tab.limitUp && <span className="muted small">{limitSaid(tab.limitUp)}</span>}
          </div>
          {why.box}
        </div>
      )}
        {hint.line}
        {text.startsWith(HANDOFF) && (
          // X40: the agent before's work, as a draft: yours to send, change or clear
          <div className="rd-handoff small muted" role="note">
            A handoff from the agent before you: edit it, send it, or <button type="button" className="link small" onClick={() => setText('')}>Clear</button>
          </div>
        )}
        {imp.pill}
        {phone && !tab.ask && !text.trim() && (q => (q.length > 0 || mine.length > 0) && (
          <div className="rd-quick" role="group" aria-label="Quick replies">
            {/* yours: on the words selected in an answer, else the text alone; in the box, to send */}
            {mine.map((r, i) => <button key={`m${i}`} type="button" className="rd-chip" onPointerDown={e => e.preventDefault() /* the selection stays */} onClick={() => quickReply((s => (s?.tab === tab.id ? s.text : ''))(readerSel()), r.text, false)}>{r.icon} {r.text.length > 24 ? `${r.text.slice(0, 23)}…` : r.text}</button>)}
            {q.map(r => <button key={r.label} type="button" className="rd-chip" onClick={() => (sendsToEnd(look) && pin(true), void api.send(tab.id, r.text).catch(() => setText(v => unsentInto(r.text, v))))}>{r.label}</button>)}
          </div>
        ))(quickReplies(tab))}
        {(silent > 0 || (active && tab.mcpNow)) && !retrying(tab) && !tab.compacting && (
          <div className="rd-silent small" role="status">
            <span className="rd-silent-dot" aria-hidden="true" />
            <span className="grow">
              {tab.mcpNow ? mcpNowText(tab.mcpNow) : tab.phase === 'thinking' ? 'Thinking' : (l => (l ? `Running ${l}` : 'Working'))(lastStep(said))}{silent > 0 && ` · ${silent}s`}
            </span>
            {api.keys && (
              <button type="button" className="link" onClick={stopTurn} data-tip="Stops the turn, as Esc in its terminal">
                Stop (Esc)
              </button>
            )}
            {shellNow && (
              <button type="button" className="link" onClick={toBackground} data-tip="The command goes on in the background (Background · n: its output, Stop) and the turn ends, as ⌃B in its terminal">
                Run in background (⌃B)
              </button>
            )}
          </div>
        )}
        {hidden.line}
        {imgErr && <p className="warn small rd-img-err">{imgErr}</p>}
        {taking > 0 && <p role="status" className="muted small rd-img-err">Attaching…</p>}
        {bigOf.view}
        {imgs.length > 0 && (
          <div className="prompt-images rd-images">
            {imgs.map(i => i.secret ? <SecretChip key={i.path} name={i.secret} onRemove={() => setImgs(x => x.filter(y => y !== i))} /> : !i.url ? <FileChip key={i.path} path={i.path} size={i.size} far={i.far} onRemove={() => setImgs(x => x.filter(y => y !== i))} />
              : <Thumb key={i.path} i={i} onOpen={bigOf.open(i)} onRemove={() => setImgs(x => x.filter(y => y !== i))} onDraw={() => void redrawn(i, saveImg).then(k => k && setImgs(x => x.map(y => (y === i ? k : y))), (e: Error) => setImgErr(e.message))} />)}
          </div>
        )}
        <Stash k={tab.workspace} rows={api.shelf?.(tab)} text={whole} images={imgs} put={(t, l) => (setDraft(splitReply(t)), setImgs(l))} />
        {api.composer?.(tab)}
        <form className="rd-box composer capsule" data-run={running ? '' : undefined} data-ref-drop={api.mentions ? '' : undefined} ref={fabOver} onSubmit={e => (e.preventDefault(), send())}
          data-over={fileOver ? '' : undefined} {...dropIn}>
          {tab.status === 'idle' && pulse /* V39: its first row, one glass with it: --rd-dock has it */}
          {re && (
            <div className="rd-re small" onKeyDown={e => e.key === 'Escape' && (e.preventDefault(), e.stopPropagation(), setRe(''), box.current?.focus())}>
              <Icon name="reply" size={12} />
              <button type="button" className="grow" data-tip={replySays(re)} onClick={() => toMsg(replySource(said ?? [], re))}>Replying to: {plainLine(replySays(re), 160)}</button>
              <IconButton icon="x" title="Not a reply (Esc)" onClick={() => (setRe(''), box.current?.focus())} />
            </div>
          )}
          {tab.mode && (
            <button type="button" className={`rd-chip rd-mode${tab.mode === 'bypassPermissions' ? ' danger' : ''}`} data-tip={tab.modeUnknown ? `Claude's footer isn't on screen (a menu, a transcript view or a narrow pane hides it). Last seen: ${modeLabel(tab.mode)}` : 'Its permission mode: change it without restarting'} onClick={e => openMenu(e, modeItems(tab, m => api.setMode(tab.id, m).catch(() => {})))}>
              {tab.modeUnknown ? 'Mode unknown' : modeLabel(tab.mode)} ▾
            </button>
          )}
          {tab.aliasPerm && (
            <span className="rd-chip rd-mode rd-alias" data-tip={`Your shell's alias for this agent adds ${tab.aliasPerm}: those flags set its mode, not Laki's`}>
              Alias mode
            </span>
          )}
          <textarea
            ref={box}
            value={text}
            rows={Math.min(6, text.split('\n').length)} // no field-sizing (reader.css): its own lines only
            className={ghost ? 'rd-ghost' : undefined}
            placeholder={fileOver ? 'Drop to attach' : ghost ?? (tab.ask ? `Message ${tab.name}: it goes once you've answered` : tab.status === 'running' ? `Message ${tab.name}: ${tab.steers ? 'it goes into this turn' : 'it goes as this turn ends'}` : `Message ${tab.name}`)}
            data-tip={ghost ? 'Laki AI\'s guess at your next message · Tab takes it, Esc hides it' : undefined}
            data-history
            data-send-next={tab.id} // App's Send and next key: laki-send-next
            onChange={e => (setText(e.target.value), at.look())}
            onSelect={at.look}
            onBlur={at.blur} {...at.aria}
            onPaste={e => {
              if (takeFiles(filesIn(e.clipboardData.items))) return void e.preventDefault() // V20, U135: a picture or a file: over the box
              // #10: a long paste kept as a file (as a prompt box's chip), its path in at the caret; ⇧⌘V: as text
              const md = richPaste(e.clipboardData, e.currentTarget.value) // formatted text: its Markdown
              const { text: t, removed } = hidden.clean(md ?? e.clipboardData.getData('text/plain'))
              if (!longPaste(t)) return void ((removed || md !== undefined) && (e.preventDefault(), document.execCommand('insertText', false, t))) // as typed: its undo has it
              e.preventDefault()
              const el = e.currentTarget
              const [a, b, was] = [el.selectionStart, el.selectionEnd, el.value]
              const put = (s: string) => setText(v => (v === was ? `${v.slice(0, a)}${a && !/\s$/.test(v.slice(0, a)) ? ' ' : ''}${s}${v.slice(b)}` : `${v}${v && !/\s$/.test(v) ? ' ' : ''}${s}`)) // typed in meanwhile: at the end
              void keepFile(pastedFile(t), () => Promise.reject(new Error('text only')), saveFile).then(
                k => put(`[pasted text, ${linesOf(t)} lines: ${k.path}] `),
                () => put(t), // not kept: as text, as before
              )
            }}
            onKeyDown={e => {
              plainKey(e)
              if (at.key(e)) return // @'s menu took it
              if (ghost && e.key === 'Tab' && !e.shiftKey) return void (e.preventDefault(), setText(ghost))
              if (ghost && e.key === 'Escape') return void (e.preventDefault(), e.stopPropagation(), setHid(ghost))
              if (re && e.key === 'Escape') return void (e.preventDefault(), e.stopPropagation(), setRe('')) // its strip first
              if (tab.ask && e.key === 'Escape') return void e.stopPropagation() // U175: not the ask's No
              if (silent && e.key === 'Escape' && !text && api.keys) return void (e.preventDefault(), e.stopPropagation(), stopTurn()) // #23's Stop
              if (shellNow && e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'b') return void (e.preventDefault(), toBackground()) // Run in background
              if (historyKey(e, !text)) return void (e.preventDefault(), history()) // your prompts
              if (sendIs(e) && !e.nativeEvent.isComposing) (e.preventDefault(), hint.guard(send)) // Settings › Keys › Send with; a pasted secret's line first
            }}
          />
          {api.artifacts && (
            <button type="button" className="ib" aria-label="Add artifacts" data-tip="Add artifacts: their paths in the message, for the agent to read" onMouseDown={e => e.preventDefault()} onClick={() => setArts(true)}>
              <Icon name="files" />
            </button>
          )}
          <InsertButton list={api.inserts?.(tab)} openMenu={openMenu} onErr={setImgErr} onPick={t => {
            const pics = (t.files ?? []).filter(f => f.image)
            const s = withPaths(t.text, (t.files ?? []).filter(f => !f.image).map(f => f.path))
            box.current?.focus()
            if (s) document.execCommand('insertText', false, s) // as typed, at the caret: ⌘Z has it
            if (pics.length) void filePics(pics).then(l => setImgs(x => [...x, ...l]))
          }} />
          {arts && api.artifacts && <ArtPicker load={() => api.artifacts!(tab)} onClose={() => setArts(false)} onPick={l => (setArts(false), setText(v => `${v}${v && !/\s$/.test(v) ? ' ' : ''}${l.map(a => pathText(a.path)).join(' ')} `), box.current?.focus())} />}
          {imp.button}
          {(tab.preset === 'claude' || tab.preset === 'codex') && (
            <button type="button" className={`rd-chip${tm.model || tm.effort ? ' on' : ''}`} aria-expanded={!!tm.open} data-tip={`Its model: ${runsModel.tip}; effort: ${runsEffort.tip}. Another for the next message`} onMouseDown={e => e.preventDefault()} onClick={() => setTm(x => ({ ...x, open: !x.open, err: undefined }))}>
              {[runsModel.text, runsEffort.set && runsEffort.text].filter(Boolean).join(' · ')} ▾
            </button>
          )}
          {tm.open && (
            <span className="rd-model">
              <ModelPicker agent={tab.preset} value={tm.model} onChange={model => setTm(x => ({ ...x, model, err: undefined }))} placeholder="as it is" label="Model for the next message" />
              <EffortPick efforts={EFFORTS[tab.preset as Agent]} value={tm.effort} onChange={effort => setTm(x => ({ ...x, effort, err: undefined }))} none="effort as it is" />
              <span className="seg" role="group" aria-label="How long">
                <button type="button" className={liveModel && !tm.keep ? 'on' : ''} aria-pressed={!!(liveModel && !tm.keep)} disabled={!liveModel} data-tip={liveModel ? 'Its /model and /effort now, the ones before back as the turn ends (Claude saves each as its default for new sessions)' : 'Only Claude changes them as it runs: Keep, from its next restart'} onClick={() => setTm(x => ({ ...x, keep: false }))}>This turn only</button>
                <button type="button" className={tm.keep || !liveModel ? 'on' : ''} aria-pressed={!!(tm.keep || !liveModel)} data-tip="Kept on the tab: a restart starts with it" onClick={() => setTm(x => ({ ...x, keep: true }))}>Keep</button>
              </span>
              {tm.err && <span className="warn small">{tm.err}</span>}
            </span>
          )}
          {mic}
          {(q => (
            <button type="submit" className={`primary${q ? ' rd-queue' : ''}`} disabled={taking > 0 || (!text.trim() && !imgs.length)} data-tip={q ? `Into Laki's queue: ${queueWhy(tab)}` : tab.status === 'running' && tab.steers ? `Goes into this turn at once: ${tab.name} gets to it as it works` : undefined}>
              {q && <Icon name="clock" size={13} />}
              {q ? 'Queue' : 'Send'}
            </button>
          ))(sendQueues(tab))}
          {api.next && (
            <button type="button" className="ib caret" aria-label="More ways to send" aria-haspopup="menu" data-tip="Send and next" onMouseDown={e => e.preventDefault() /* the box keeps the focus */} onClick={e => openMenu(e, [{ label: 'Send and next', icon: 'send', hint: api.nextKey, sub: 'then the next tab that needs you', off: !text.trim(), run: () => void (sendNext() && api.next!(tab.id)) }, { label: 'Stash draft', icon: 'download', sub: 'aside, to ask something first', off: !whole.trim() && !imgs.length, run: () => stashBox(box.current) }])}>
              <Icon name="chevron" size={11} />
            </button>
          )}
          {histMenu}
          {at.menu}
        </form>
        {!running && (tab.warmed ? <div className="rd-cold muted small">Compacted at {clock(tab.warmed)} to keep the cache warm</div> : look.cold !== false && <ColdLine tab={tab} api={api} />)}
      {bigPic}
    </div>
    </GhRepo.Provider>
    </PinLink.Provider>
    </FileRefs.Provider>
    </RunCode.Provider>
    </UiBlocks.Provider>
  )
}

// #10: a search step's results (share.ts foundOf), under the tool line it's on: a web search's pages (a click opens one in
// your browser), a file search's files (name, folder, matches; a click opens it at its first match)
function FoundList({ f, line, onOpen }: { f: Found; line: string; onOpen: (path: string, line?: number) => void }) {
  return (
    <div className="rd-found">
      <div className="rd-found-head muted small">{line}</div>
      <ul>
        {f.items.map((x, k) => (
          <li key={k}>
            {x.url ? (
              <button type="button" className="link" data-tip={x.url} onClick={() => openExternal(x.url!)}>
                <span className="rd-found-name">{x.title || x.url}</span>
                <span className="muted small"> {(u => (u ? u.hostname.replace(/^www\./, '') : ''))(URL.parse(x.url))}</span>
              </button>
            ) : (
              <button type="button" className="link" data-tip={`${x.path}${x.line ? `:${x.line}` : ''}`} onClick={() => onOpen(x.path!, x.line)}>
                <span className="rd-found-name mono">{x.path!.split('/').pop()}</span>
                <span className="muted small"> {x.path!.split('/').slice(0, -1).join('/') || '.'}{x.n ? ` · ${x.n} ${x.n === 1 ? 'match' : 'matches'}` : ''}</span>
              </button>
            )}
          </li>
        ))}
        {f.more ? <li className="muted small">{f.more} more</li> : null}
      </ul>
    </div>
  )
}
// An MCP App: the tool's own page (the server's ui:// resource, served by the daemon with its CSP) in a sandboxed frame
// that talks to Laki by postMessage (JSON-RPC, the MCP Apps extension): it's told the call's input and result; it may
// open a link (http(s), in the browser), ask its server to run a tool or send a message to the agent, each only once
// you say yes on a card; it says how tall it is
// what an app's card asks you to approve: all of it on the card (it scrolls), as it is: nothing HIDDEN (U+202E and the
// like would make it read as something else), else refused, as an agent's asks are (text.ts noteWhole)
const whole = (s: string) => s.length <= 2000 && !HIDDEN.test(s)
const UNSHOWN = 'too long to show you whole, or with characters you would not see'
// F39: what its agent showed you (laki_show), under its call: two pictures at most (read as they come near; one not kept any
// more: its name), what you answered, and Open again, to look at only
const PICTURE = /\.(png|jpe?g|gif|webp|avif)$/i
const ENDS = { closed: 'You closed it without an answer', timedOut: 'No answer in 30 minutes' }
// U124: the chat's lines, on their own: a letter typed in the box, a quote set or the tab's progress draws none of them
// again, only what they show does (said's untouched messages are the same objects: U123). tabOf, acts: always the
// Reader's latest, never new; api: App's readerLive, the same
type RowActs = { source: (re: string, i: number) => void; edit: (draft: [string, string], focus?: boolean) => void; reply: (who: 'you' | 'agent', words: string) => void; big: PicOpen; open: (lines: number[], fail?: number) => void; shut: (lines: number[]) => void }
const ReaderRows = memo(function ReaderRows({ said, earlier, shown, fold, times, apps, opened, chipsAt, running, exited, thoughts, width, known, allowed, ws, api, tabOf, acts }: { said: Said[]; earlier: number /* above said */; shown: boolean[]; fold: boolean; times: ReturnType<typeof readerTimes>; apps: App[]; opened: Map<number, boolean>; chipsAt: Map<number, TurnMark[]>; running: boolean; exited: boolean; thoughts: boolean; width: number; known?: Known; allowed?: TabView['allowed']; ws: string; api: ReaderApi; tabOf: () => TabView; acts: RowActs }) {
  const k = (i: number, part?: string) => rowKey(earlier, i, part)
  const shownCards = (x: Said, i: number) => (x.shown ?? []).filter(s => s.end !== 'none').map((s, c) => <ShowCard key={k(i, `w${c}.`)} s={s} again={s.id && api.showAgain ? () => api.showAgain!(tabOf().id, s.id!) : undefined} />)
  const line = (x: Said, i: number) => [
    x.who === 'you' && nudgeSaid(x.text) ? (
      <div key={k(i)} data-i={i} className="rd-nudge muted small" data-tip={x.text}>
        <Icon name="cornerUpRight" size={12} /> Laki nudged it: {nudgeSaid(x.text)}
      </div>
    ) : x.who === 'you' && agentSaid(x.text) ? (
      // S63: another agent's message (laki send from its tab): its sender named, its words as it sent them
      (m => (
        <You key={k(i)} i={i} width={width} text={m.text} onSource={re => acts.source(re, i)}>
          <div className="rd-from small muted" data-tip="Sent by another agent through Laki, not by you" data-msg={m.id}>From {m.tab} in {m.ws}{m.re && ` · answers ${m.re}` /* A66: its thread */}</div>
        </You>
      ))(agentSaid(x.text)!)
    ) : x.who === 'you' ? (
      <You key={k(i)} i={i} width={width} text={x.text} read={x.mid} onSource={re => acts.source(re, i)} stopped={x.stopped} onEdit={x.stopped && !running && said.slice(i + 1).every(y => y.who === 'think') ? () => acts.edit(splitReply(x.text)) : undefined}>
        {/* U19: Copy, Edit (into the box), Send again: a new turn, never an undo of what the agent did */}
        <UserMsgActions text={x.text} onReply={() => acts.reply('you', x.text)} onEdit={() => acts.edit([splitReply(x.text)[0], typedOf(x.text)], false)} onResend={() => api.send(tabOf().id, x.text)} busy={running} />
      </You>
    ) : x.who === 'new' ? (
      <div key={k(i)} className="rd-new muted small" data-tip="The chat started over here (/clear): the agent doesn't see what's above">
        New session
      </div>
    ) : x.who === 'think' ? (
      <Thought key={k(i)} i={i} text={x.text} took={x.took} live={running && i === said.length - 1} />
    ) : x.kid ? (
      <KidRow key={k(i)} i={i} kid={x.kid} live={!exited} />
    ) : x.who === 'tool' ? (
      <details key={k(i)} data-i={i} className={x.fail ? 'rd-tool fail' : 'rd-tool'}>
        <summary>
          <span className={`rd-tool-pill ${running && i === said.length - 1 ? 'ai-shimmer' : ''}`} data-tip={`${(n => `${n} ${n === 1 ? 'step' : 'steps'}`)(x.text.split('\n').length)}: click for each`}>
            {toolSummary(x.text) || x.text.split('\n').at(-1)}
          </span>
          {x.fail ? <span className="rd-tool-fail"> · {x.fail} failed</span> : ''}
          {[...x.text.matchAll(/^Skill: (.+)$/gm)].map(m => (
            <span key={m[1]} className="rd-skill" data-tip={`It loaded the ${m[1]} skill`}>
              skill · {m[1]}
            </span>
          ))}
          {(a => a.length > 0 && <span className="rd-allowed" data-tip={a.map(r => `${r.tool} ${r.what}: allowed by the project's rule ${r.rule}`).join('\n')}> · {a.length} allowed by rule</span>)((allowed ?? []).filter(r => x.text.includes(r.what)))}
        </summary>
        {api.step && x.ids ? <ToolSteps text={x.text} ids={x.ids} bad={x.bad} load={id => api.step!(tabOf().id, id)} /> : <StepText text={x.text} />}
        {x.found?.map(f => <FoundList key={f.step} f={f} line={x.text.split('\n')[f.step] ?? ''} onOpen={(path, line) => api.openAt?.(tabOf(), known?.at && known.files.has(`${known.at}/${path}`) ? `${known.at}/${path}` : path, line) /* F6: a search's are from where it ran */} />)}
      </details>
    ) : (
      <div key={k(i)} data-i={i} className={running && i === said.length - 1 ? 'rd-agent rd-growing' : 'rd-agent'}>
        <Markdown src={x.text} chat />
        {!(running && i === said.length - 1) && x.text.trim() && <UserMsgActions whose="This answer" text={x.text} onReply={() => acts.reply('agent', x.text)} onForward={api.forward && (at => api.forward!(tabOf(), x.text, at))} />}
      </div>
    ),
    ...(x.who === 'tool' && !x.kid && picsIn(x.text).length ? [<ToolPics key={k(i, 'p')} paths={picsIn(x.text)} open={acts.big} ws={ws} />] : []), // C11: a click shows it large, as a message's picture
    ...(x.stopped && x.who !== 'you' ? [<div key={k(i, 's')} className="rd-stopped muted small">Stopped</div>] : []),
    ...(times[i] && !(x.who === 'you' && nudgeSaid(x.text)) ? [<div key={k(i, 't')} className={x.who === 'you' ? 'rd-time you muted' : 'rd-time muted'}>{times[i]}</div>] : []),
    ...apps.filter(a => a.at === i).map(a => <McpApp key={a.id} app={a} tab={tabOf()} api={api} />),
    ...shownCards(x, i),
  ]
  const rows: React.ReactNode[] = []
  let run: number[] = []
  const flush = () => {
    if (!run.length) return
    const first = run[0]
    const lines = run.map(j => earlier + j) // every one: the window slides past the first (U164)
    const at = run
    const all = () => at.flatMap(j => line(said[j], j))
    // an app stays (it's the call's own page), and what it showed you
    const stay = () => [...at.flatMap(j => apps.filter(a => a.at === j).map(a => <McpApp key={a.id} app={a} tab={tabOf()} api={api} />)), ...at.flatMap(j => shownCards(said[j], j))]
    const by = run.find(j => opened.has(earlier + j))
    const open = by !== undefined
    if (fold && run.some(j => said[j].who !== 'think')) { // V90. A thought alone is one line already
      const w = workOf(said, first, run.at(-1)!)
      rows.push(
        <button key={k(first, 'h')} type="button" className="rd-work" aria-expanded={open} data-tip={open ? 'Fold it' : 'What it did on the way'} onClick={() => (open ? acts.shut(lines) : acts.open(lines, w.fail))}>
          {workWords(w)}{w.failed > 0 && <span className="rd-tool-fail">· {w.failed} failed</span>}<Icon name={open ? 'chevron' : 'chevronRight'} size={11} />
        </button>,
      )
      if (open && !opened.get(earlier + by)) rows.push(...all()) // the rows it had: nothing is drawn anew
      else rows.push(<Fold key={k(first, 'f')} open={open}>{on => on && <div className="rd-worked">{all()}</div>}</Fold>)
      if (!open) rows.push(...stay())
    } else if (open || fold) rows.push(...all())
    else {
      const n = run.reduce((sum, j) => sum + (said[j].who === 'tool' ? said[j].text.split('\n').length : 1), 0)
      rows.push(
        <button key={k(first, 'h')} type="button" className="link rd-hidden muted small" data-tip="Settings › Layout › Tool calls in the Reader hides these" onClick={() => acts.open(lines)}>
          {n} {n === 1 ? 'step' : 'steps'} hidden · Show
        </button>,
        ...stay(),
      )
    }
    run = []
  }
  said.forEach((x, i) => {
    if (x.who === 'think' && !thoughts) return // from before it was off
    if (chipsAt.has(i)) (flush(), rows.push(<div key={k(i, 'm')} className="rd-marks"><RowChips marks={chipsAt.get(i)!} /></div>))
    if (shown[i]) (flush(), rows.push(...line(x, i)))
    else run.push(i)
  })
  flush()
  return rows
})
// each turn's chips (P5) under it: before the first prompt of yours said after it ended; the rest (its last turn's, or a
// chat without times) at the end
const marksIn = (said: Said[], marks: TurnMark[]) => {
  const at = new Map<number, TurnMark[]>()
  const late: TurnMark[] = []
  for (const m of marks) (i => (i < 0 ? late.push(m) : at.set(i, [...(at.get(i) ?? []), m])))(said.findIndex(x => x.who === 'you' && (x.at ?? 0) > m.at))
  return { at, late }
}
// the last value while the next says the same (a view's lists are new objects as anything on the tab changes)
function useSame<T>(v: T): T {
  const r = useRef(v)
  if (r.current !== v && JSON.stringify(r.current) !== JSON.stringify(v)) r.current = v
  return r.current
}

function ShowCard({ s, again }: { s: SaidShow; again?: () => void }) {
  const names = s.files.map(f => f.split('/').pop()!)
  return (
    <div className="rd-shown">
      {names.slice(0, 2).map((n, i) => (s.id && (PICTURE.test(n) || !/\.\w+$/.test(n)) /* words of a name may be one */ ? <ShowPic key={i} id={s.id} n={i} name={n} /> : <span key={i} className="rd-shown-name small"><Icon name="file" size={12} /> {n}</span>))}
      <span className="rd-shown-says">
        <span className="rd-shown-title">{s.title}{names.length > 2 && <span className="muted"> · {names.length} files</span>}</span>
        {s.answer !== undefined ? <span className="small">You: {s.answer}</span> : s.end && s.end !== 'none' ? <span className="muted small">{ENDS[s.end]}</span> : !s.id && <span className="muted small">Waits for you</span>}
      </span>
      {again && (
        <button type="button" className="link small" data-tip="In Laki's window, to look at: nothing is sent" onClick={again}>
          Open again
        </button>
      )}
    </div>
  )
}
// C11: the pictures a tool line names, 120 px, each asked of the daemon once near (toolPic: this workspace's own, by
// real path, never a secret's); one it refuses shows nothing. A click shows it large (its path's root may be the storage folder's)
type PicOpen = (img: HTMLImageElement) => void
function ToolPics({ paths, ws, open }: { paths: string[]; ws: string; open: PicOpen }) {
  return <div className="rd-tool-pics">{paths.map(p => <ToolPic key={p} path={p} ws={ws} open={open} />)}</div>
}
function ToolPic({ path, ws, open }: { path: string; ws: string; open: PicOpen }) {
  const [near, isNear] = useNear()
  const [got, setGot] = useState<{ image: string; rel: string } | null>()
  useEffect(() => {
    if (!isNear || got !== undefined) return
    let on = true
    daemon.call<{ image: string; rel: string }>('toolPic', { ws, path }).then(r => on && setGot(r), () => on && setGot(null)) // refused or gone: nothing to show
    return () => void (on = false)
  }, [isNear, ws, path])
  if (got === null) return null
  return got ? (
    <button type="button" className="rd-tool-pic" data-tip={got.rel} aria-label={`Open ${got.rel}`} onClick={e => (img => img && open(img))(e.currentTarget.querySelector('img'))}>
      <img src={got.image} alt={got.rel} data-path={path} loading="lazy" />
    </button>
  ) : <span ref={near} className="rd-tool-pic-wait" />
}
function ShowPic({ id, n, name }: { id: string; n: number; name: string }) {
  const [near, isNear] = useNear()
  const [src, setSrc] = useState<string>()
  useEffect(() => {
    if (!isNear) return
    let on = true
    daemon.call<{ image?: string }>('popupFile', { id, n, media: true }).then(r => on && setSrc(r.image), () => {}) // not kept since a restart, or gone: its name stays
    return () => void (on = false)
  }, [isNear, id, n])
  return src ? <img className="rd-shown-pic" src={src} alt={name} /> : <span ref={near} className="rd-shown-name small"><Icon name="image" size={12} /> {name}</span>
}

function McpApp({ app, tab, api }: { app: App; tab: TabView; api: ReaderApi }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [src, setSrc] = useState<string>()
  const [h, setH] = useState(180)
  useEffect(() => void daemonBase().then(b => setSrc(b + app.src)), [app.src])
  const now = useRef({ app, tab })
  now.current = { app, tab }
  useEffect(() => {
    const post = (m: object) => frame.current?.contentWindow?.postMessage({ jsonrpc: '2.0', ...m }, '*')
    const told = () => {
      const a = now.current.app
      post({ method: 'ui/notifications/tool-input', params: { arguments: a.input } })
      if (a.result) post({ method: 'ui/notifications/tool-result', params: { ...(a.result as object), ...(a.error && { isError: true }) } })
    }
    const on = async (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || !e.data || typeof e.data !== 'object' || e.data.jsonrpc !== '2.0') return
      const { id, method, params } = e.data as { id?: number | string; method?: string; params?: { height?: unknown; url?: unknown; name?: unknown; arguments?: Record<string, unknown>; content?: unknown } }
      const reply = (r: { result?: unknown; error?: { code: number; message: string } }) => id !== undefined && post({ id, ...r })
      const no = (message: string, code = -32000) => reply({ error: { code, message } })
      const { app: a, tab: t } = now.current
      try {
        if (method === 'ui/initialize') {
          const dark = getComputedStyle(document.documentElement).colorScheme.includes('dark')
          return reply({ result: { protocolVersion: '2025-06-18', hostInfo: { name: 'Laki', version: '1' }, hostCapabilities: { openLinks: {}, serverTools: {} }, hostContext: { theme: dark ? 'dark' : 'light', displayMode: 'inline', availableDisplayModes: ['inline'] } } })
        }
        if (method === 'ui/notifications/initialized') return told()
        if (method === 'ui/notifications/size-changed') return void (typeof params?.height === 'number' && setH(Math.max(60, Math.min(900, Math.ceil(params.height)))))
        if (method === 'ui/open-link') {
          const url = String(params?.url ?? '')
          if (!/^https?:\/\//i.test(url)) return no('only http(s) links')
          if (!whole(url)) return no(`a link ${UNSHOWN}`)
          if (!(await ask(`The ${a.server} app wants to open a link`, { text: url, ok: 'Open' }))) return no('you said no')
          openExternal(url)
          return reply({ result: {} })
        }
        if (method === 'tools/call') {
          const name = String(params?.name ?? '')
          const args = JSON.stringify(params?.arguments ?? {}, null, 1)
          if (!whole(name) || !whole(args)) return no(`a call ${UNSHOWN}`)
          if (!api.appCall || !(await ask(`The ${a.server} app wants to run ${name}`, { text: args, ok: 'Run it' }))) return no('you said no')
          return reply({ result: await api.appCall(t.id, a.id, name, params?.arguments ?? {}) })
        }
        if (method === 'ui/message') {
          const text = (Array.isArray(params?.content) ? params.content : []).map((c: { type?: unknown; text?: unknown } | null) => (c?.type === 'text' ? String(c.text ?? '') : '')).join('\n').trim()
          if (text && !whole(text)) return no(`a message ${UNSHOWN}`)
          if (!text || !(await ask(`The ${a.server} app wants to send ${t.name} a message`, { text, ok: 'Send' }))) return no('you said no')
          await api.send(t.id, text)
          return reply({ result: {} })
        }
        if (method && id !== undefined) no(`${method}: not here`, -32601)
      } catch (err) {
        no((err as Error).message)
      }
    }
    window.addEventListener('message', on)
    return () => window.removeEventListener('message', on)
  }, [])
  return (
    <div className="rd-app">
      <div className="rd-app-head muted small">
        {app.server} · {app.tool}
      </div>
      {src && <iframe ref={frame} className="rd-app-frame" title={`${app.server} ${app.tool}`} src={src} sandbox="allow-scripts" referrerPolicy="no-referrer" style={{ height: h }} />}
    </div>
  )
}

// #8: your prompts, newest first, beside the ▲▼: each its day and time, its words and the start of the reply; ↑↓ (or
// the wheel) move through them, typing narrows them, ⏎ or a click jumps there. The chat stays where it was meanwhile.
// typed: opened by its button, the search has the keys; a hover's leaves them where they were (your box), and a click
// into its search pins it open (onPin) as the button's does; pinned, a click anywhere else closes it (onLeave)
function PromptPeek({ said, typed, onPin, onLeave, onPick, onReuse, onClose }: { said: Said[]; typed: boolean; onPin: () => void; onLeave: () => void; onPick: (i: number) => void; onReuse: (i: number) => void /* F57: its words in the box */; onClose: () => void }) {
  const [q, setQ] = useState('')
  const [lit, setLit] = useState(0)
  const rows = useMemo(() => promptsOf(said, q), [said, q])
  const list = useRef<HTMLOListElement>(null)
  const search = useRef<HTMLInputElement>(null)
  useEffect(() => void (typed && search.current?.focus()), [typed])
  useEffect(() => setLit(0), [q])
  useEffect(() => void list.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest' }), [lit])
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') e.preventDefault(), setLit(i => Math.max(0, Math.min(rows.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1))))
    else if (e.key === 'Enter' && rows[lit]) e.preventDefault(), (e.shiftKey ? onReuse : onPick)(rows[lit].i)
    else if (e.key === 'Escape') e.preventDefault(), e.stopPropagation(), onClose()
  }
  return (
    <div className="rd-peek" role="dialog" aria-label="Your prompts" onBlur={e => typed && !e.currentTarget.parentElement?.contains(e.relatedTarget) && onLeave() /* not to its ▲▼ or list button: they toggle it */} onMouseDown={e => (e.target as Element).closest('input') || e.preventDefault() /* U95: the search keeps the focus: a click on its own empty area leaves it open */}>
      <ol ref={list} className="rd-peek-list" role="listbox" aria-label="Your prompts, newest first">
        {rows.map((r, k) => (
          <li key={r.i} role="option" aria-selected={k === lit} className={k === lit ? 'on' : undefined} onMouseEnter={() => setLit(k)} onClick={() => onPick(r.i)}>
            {r.at && <span className="rd-peek-when">{saidTime(r.at)}</span>}
            <span className="rd-peek-text">{r.text}</span>
            {r.reply && <span className="rd-peek-reply">{r.reply}</span>}
            {k === lit && <IconButton icon="pencil" className="rd-peek-use" title="Put it in the box (⇧⏎)" onClick={e => (e.stopPropagation(), onReuse(r.i))} />}
          </li>
        ))}
        {!rows.length && <li className="rd-peek-none">No prompt has those words</li>}
      </ol>
      <input ref={search} className="rd-peek-q" onFocus={() => typed || onPin()} value={q} placeholder="Search your prompts" aria-label="Search your prompts" spellCheck={false} onChange={e => setQ(e.target.value)} onKeyDown={key} />
    </div>
  )
}

// ⌥⌘↑ / ⌥⌘↓ and the Reader's ▲▼: to your previous or next prompt. Up: the one cut off at the top, or the one before it.
// Down with none left (or the end reached): to the end of the chat, as its Latest button (U102). Which Reader: the one
// with the focus, else the first in sight. None: false (the keys go on)
export function promptJump(dir: -1 | 1, from?: Element | null): false | (() => void) {
  const all = [...document.querySelectorAll<HTMLElement>('.reader-scroll')].filter(x => x.offsetParent)
  const sc = from?.closest('.reader')?.querySelector<HTMLElement>('.reader-scroll') ?? all.find(x => x.contains(document.activeElement)) ?? all[0]
  if (!sc) return false
  return () => {
    const top = sc.getBoundingClientRect().top
    const yous = [...sc.querySelectorAll<HTMLElement>('.rd-you')].map(el => ({ el, y: el.getBoundingClientRect().top - top }))
    const end = sc.scrollHeight - sc.scrollTop - sc.clientHeight < 2
    const to = dir < 0 ? yous.filter(x => x.y < -4).at(-1) : end ? undefined : yous.find(x => x.y > 4)
    if (!to) return void (dir > 0 && sc.dispatchEvent(new Event('laki-reader-end')))
    sc.dataset.jumped = '1' // its scroll unpins the Reader (onScroll), or near the bottom it'd snap back there
    to.el.scrollIntoView({ block: 'start' })
    to.el.classList.add('rd-hit')
    setTimeout(() => to.el.classList.remove('rd-hit'), 1200)
  }
}

// your message: a long one (a pasted log) folds to 10 lines under a fade, Show more opens it. Long by measuring: drawn
// with the fold's max-height, it overflows (scrollHeight past clientHeight) as wrapped at the Reader's width, measured
// once per message and width (width: the Reader's own, 0 while a hidden tab's: its ResizeObserver's); under 200 characters and 10 lines never measured
const mayFold = (s: string) => s.length >= 200 || s.split('\n').length > 10
// stopped: you stopped its turn there; onEdit: it never answered it, so Edit and resend puts it back in the box
function You({ i, text: sent, read, stopped, onEdit, onSource, width, children }: { i: number; text: string; read?: boolean /* R165: typed into a turn, and its chat says the turn took it in */; stopped?: boolean; onEdit?: () => void; onSource: (re: string) => void /* U109: to the message it answered */; width: number; children?: ReactNode }) {
  const [re, text] = splitReply(sent) // the message it answered, over its words
  const [open, setOpen] = useState(false)
  const [long, setLong] = useState(false)
  const el = useRef<HTMLDivElement>(null)
  const may = mayFold(text)
  useLayoutEffect(() => {
    const d = el.current
    if (!may) setLong(false)
    else if (!open && d) setLong(d.scrollHeight > d.clientHeight + 1)
  }, [text, width, open])
  return (
    <div className="rd-you" data-i={i}>
      {children}
      {re && (
        <div className="rd-re small" data-tip={replySays(re)}>
          <Icon name="reply" size={12} />
          <button type="button" className="grow" onClick={() => onSource(re)}>{plainLine(replySays(re), 160)}</button>
        </div>
      )}
      <div ref={el} className={may && !open ? 'rd-fold' : undefined} data-over={long && !open ? '' : undefined}><UserText text={text} /></div>
      {long && (
        <button type="button" className="link rd-more" onClick={() => setOpen(o => !o)}>
          {open ? 'Show less' : 'Show more'}
        </button>
      )}
      {read && <div className="rd-you-stopped small" data-tip="The agent took it in while it worked">Read</div>}
      {stopped && (
        <div className="rd-you-stopped small">
          Stopped before an answer
          {onEdit && (
            <button type="button" className="link" data-tip="Puts it back in the box to change and send again (nothing is undone: it never answered)" onClick={onEdit}>
              Edit and resend
            </button>
          )}
        </div>
      )}
    </div>
  )
}

// #23: a running turn with no new line in its chat for SILENT_S: how long it's been quiet (0: not yet, or not running).
// No call of its own: the chat's reads (said) and the tab's status reset it; a 1 s tick only while it runs in a tab on
// screen with the window in front (hidden or away: it pauses, and counts on from the last line when you're back)
// claude's thinking as it summed it up (settings.thinking), folded: how long it thought. Its words are on the page only
// while it's open (and as it folds), so a selection, Copy and ⌘F take the chat alone; shut, the start of it in a line.
// live: the last thing so far, as it works on (V50): it shimmers; a thought is written as it ends, so its time is said
const FOLD_MS = 200
function Thought({ i, text, took, live }: { i: number; text: string; took?: number; live?: boolean }) {
  const [open, setOpen] = useState(false)
  const [drawn, setDrawn] = useState(false)
  useEffect(() => {
    if (open) return setDrawn(true)
    const t = setTimeout(() => setDrawn(false), FOLD_MS)
    return () => clearTimeout(t)
  }, [open])
  return (
    <details data-i={i} className="rd-thought" open={open}>
      <summary onClick={e => (e.preventDefault(), setOpen(!open)) /* its words there as it opens: the fold has their height */}>
        <span className={live ? 'ai-shimmer' : undefined}>{took && took >= 1000 ? `Thought for ${tookText(took)}` : 'Thought for a moment'}</span>
        {!open && <span className="rd-thought-peek"> · {plainLine(text, 90)}</span>}
      </summary>
      {(open || drawn) && <Markdown src={text} chat />}
    </details>
  )
}

function useSilent(tab: TabView, said: Said[] | undefined, active: boolean) {
  const since = useRef(Date.now())
  const [s, setS] = useState(0)
  useEffect(() => void ((since.current = Date.now()), setS(0)), [said, tab.status, tab.id])
  useEffect(() => {
    if (tab.status !== 'running' || !active) return
    const t = setInterval(() => document.visibilityState === 'visible' && document.hasFocus() && setS(silentFor(since.current, Date.now())), 1000)
    return () => clearInterval(t)
  }, [tab.status, active])
  return tab.status === 'running' && active ? s : 0
}

// claude waiting out an API error (a rate limit…): its try, the wait left (a second's tick), why
function RetryNote({ retry }: { retry: NonNullable<TabView['retry']> }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick(n => n + 1), 1000)
    return () => clearInterval(t)
  }, [])
  return <div className="rd-retry small">{retryText(retry)}</div>
}

// what its last turn changed (turns.ts): under its last answer, Review (Changes' This turn) and Undo
function TurnCard({ tab, api }: { tab: TabView; api: ReaderApi }) {
  const c = tab.changes!
  const [open, setOpen] = useState(c.n <= 5)
  const [time, setTime] = useState<TimeSpent>() // where the turn's minutes went (wsSpend's time, last: true)
  useEffect(() => {
    let live = true
    api.turnTime?.(tab).then(t => live && setTime(t), () => {})
    return () => void (live = false)
  }, [tab.id, c.at, c.n, c.add, c.del]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="rd-turn">
      <div className="rd-turn-head">
        <span className="muted small" data-tip={tab.askedFiles?.join('\n')}>
          This turn{(n => (n ? `, asked with ${n} ${tab.askedFiles!.every(f => /\.(png|jpe?g|gif|webp)$/i.test(f)) ? `picture${n === 1 ? '' : 's'}` : `file${n === 1 ? '' : 's'}`}` : ''))(tab.askedFiles?.length ?? 0)}
        </span>
        <button type="button" className="link" onClick={() => setOpen(o => !o)}>
          Edited {c.n} file{c.n === 1 ? '' : 's'}
        </button>
        <span className="mono small">
          <span className="add">+{c.add}</span> <span className="del">−{c.del}</span>
        </span>
        <span className="grow" />
        <button type="button" onClick={() => api.review(tab)}>
          Review
        </button>
        {api.opinion && <OpinionButton ws={tab.workspace} small areas={api.opinionAreas} ask={(rest, areas) => api.opinion!(tab, rest, areas)} last={api.opinionLast && (s => api.opinionLast!(tab, s))} send={text => api.send(tab.id, text)} to={tab.name} open={api.openAt && ((path, line) => api.openAt!(tab, path, line))} />}
        <button type="button" onClick={() => api.undo(tab)} data-tip="Puts these files back as they were before the turn (only while they're as it left them)">
          Undo
        </button>
      </div>
      {open && <TurnFiles tab={tab} api={api} />}
      {!!time?.turns && time.groups.length > 0 && (
        <details className="rd-turn-time">
          <summary className="muted small">
            Time {tookText(time.s * 1000)}: {time.groups.slice(0, 2).map(g => `${g.head} ${tookText(g.s * 1000)}`).join(', ')}
            {time.groups.length > 2 ? ', …' : ''}
          </summary>
          <ul className="small">
            {time.groups.map(g => (
              <li key={g.head}>
                <span className="mono">{g.head}</span> · {g.n} run{g.n === 1 ? '' : 's'} · {tookText(g.s * 1000)}
              </li>
            ))}
            <li className="muted">the rest (the model, other tools) · {tookText(time.rest * 1000)}</li>
          </ul>
        </details>
      )}
      {time?.hint && <div className="muted small">{time.hint}</div>}
    </div>
  )
}

// C4: Cache went cold: a muted line under the box once a big chat's prompt cache expired (shared coldCache, checked each
// 30 s), with Trim and fork (a Claude tab's) and New session (a handover to a fresh chat of it); never stops a send
const usdAbout = (n: number) => `$${n < 0.1 ? n.toFixed(3) : n.toFixed(2)}`
function ColdLine({ tab, api }: { tab: TabView; api: ReaderApi }) {
  const [now, setNow] = useState(() => Date.now())
  const [trim, setTrim] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30e3)
    return () => clearInterval(t)
  }, [])
  const c = coldCache({ agent: tab.preset, used: tab.context?.used, last: tab.context?.last }, now)
  if (!c) return null
  const t = api.coldTrim?.(tab)
  const k = Math.round(c.tokens / 1000)
  return (
    <div className="rd-cold muted small">
      <span className="grow">
        Its cache went cold: the next message reads {k}k tokens again{c.cost !== undefined ? ` (about ${usdAbout(c.cost)} more)` : ''}.
      </span>
      {t && (
        <button type="button" className="link" onClick={() => setTrim(true)} data-tip="Cut its biggest tool outputs from a copy of the chat, resumed in a new tab">
          Trim and fork
        </button>
      )}
      {api.freshSession && (
        <button type="button" className="link" onClick={() => (setErr(''), void api.freshSession!(tab).catch((e: Error) => setErr(e.message)))} data-tip="A new chat of this agent in a new tab, told to read a handover of this one (your messages, its answers, the changes) first">
          New session
        </button>
      )}
      {err && <span className="field-err">{err}</span>}
      {trim && t && (
        <Modal title="Trim and fork" onClose={() => setTrim(false)}>
          <Trim api={{ ...t, fork: (id, ids) => t.fork(id, ids).then(r => (setTrim(false), r)) }} />
        </Modal>
      )}
    </div>
  )
}

// #2: a codex subagent's launch: its task, then what it did (folded) and its report; at work, Failed or Stopped beside it
function KidRow({ i, kid, live }: { i: number; kid: ReaderKid; live: boolean }) {
  const n = kid.steps.length + (kid.more ?? 0)
  const how = kid.end === 'failed' ? 'Failed' : kid.end === 'stopped' ? 'Stopped' : kid.end ? `${n} ${n === 1 ? 'step' : 'steps'}` : live ? 'At work' : 'Ended'
  return (
    <details data-i={i} className={`rd-tool rd-kid${kid.end === 'failed' ? ' fail' : ''}`}>
      <summary>
        <span className={`rd-tool-pill ${!kid.end && live ? 'ai-shimmer' : ''}`} data-tip="A subagent it started: click for its steps and report">
          <Icon name="agent" size={12} /> {kid.task || 'Subagent'}
        </span>
        <span className={kid.end === 'failed' ? 'rd-tool-fail' : 'muted'}> · {how}</span>
      </summary>
      {n > 0 && <StepText text={`${kid.more ? `… ${kid.more} earlier\n` : ''}${kid.steps.join('\n')}`} failed={kid.end === 'failed'} />}
      {kid.report && (
        <div className="rd-kid-report">
          <Markdown src={kid.report} chat />
        </div>
      )}
    </details>
  )
}
