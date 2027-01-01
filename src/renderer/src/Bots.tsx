// Bots (Labs, settings.bots with Laki AI on; daemon/bots.ts; the rail's Bots, ⌘K, laki://bots/<id>): named assistants
// you give tasks to, a page of their own like the workspaces: the list (Pinned, then by group: Grouped, each row a
// workspace row's status mark, icon, name, last words, time, unread dot; its right click its ⋯), then the picked one's
// tabs (Chat: Laki AI's thread for its chat 'bot:<id>', aiState, the ai event, botAsk; Workspaces: the ones it started
// and follows, botFollow; Memory: MemoryList; Settings) and ⋯ (Move to group, pins, on or off, Delete). Settings: General,
// Runs with, Limits (botSet). New bot: a starter's About and Instructions to edit
import { useSpendAt } from './spendAt'
import { autoOn, autoSays } from '../../shared/askAuto'
import { EarlierLine } from './EarlierChat'
import { plainLine } from '../../shared/island'
import { boardsOf, botLiveWork, botWorkspacesOf, type BotWhy, type LiveItem } from '../../shared/botLive'
import { chatBack, chatLast, chatLeft, useCaretBack } from './chatLeft'
import { type DragEvent as ReactDragEvent, Fragment, type KeyboardEvent, lazy, type ReactNode, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { still } from './motion'
import { usePageSlot } from './StatusBar'
import { routeRoom } from '../../shared/roomRoute'
import { Modal } from './panels'
import { type AiSettings, askOpen, BOT_FALLBACKS, BOT_GOAL_MAX, BOT_PROMPTS, BOT_WIP, effortsFor, fromOutside, fromWords, IDLE_MAX, TAB_COLORS, WAKE_MAX } from '../../shared/types'
import { BOT_STARTERS, BOT_TEAMS } from '../../shared/botTeams'
import { hasCap } from '../../shared/caps'
import { parseSlash, SLASH, slashNew, slashNo } from '../../shared/botSlash'
import { focusDone, focusOf } from '../../shared/botFocus'
import { hm, limitWords } from '../../shared/botHold'
import type { AiBackend, AiMsg, BotAct, BotPrompt, BotDigest, BotFallback, BotFocus, BotNext, BotProcOut, BotText, BotThread, BotView, PlanKind, View } from '../../shared/types'
import { sendKeyName, sendTip } from '../../shared/keys'
import { askPress } from '../../shared/botRows'
import { batchMay } from '../../shared/batchCard'
import { api, bridge, openExternal } from './api'
import { followChat } from './aiChat'
import { chatHeard } from './announce'
import { SayRegion } from './AppParts'
import { useAskPop } from './AskPop'
import { AiView, BACKENDS, ChatAct, DayMore, focusComposer, Message, openAsks, type Picks, turns, yourMsgs } from './Ai'
import type { ChatUi } from './UiBlock'
import { BackendPick, useModels } from './SettingsAgents'
import { ModelPicker } from './ModelPicker'
import { MemoryList } from './Project'
import { BOT_CARDS, type BotFieldId } from './botFields'
import { BotTextHistory } from './BotTextHistory'
import { Group, Says } from './SettingsKit'
import { BotTurnView, BotField, BotArtifacts, BotBatches, BotShelf, BotCost, BotFind, BotPromptsEdit, BotQuietEdit, BotStorage, promptOf, BotPages, PageChips, RouteChip, Unsent, WAIT_ON, BotFolders, BotFresh, BotPermissions, BotRoutines, BotSignIn, BotTasks, BotTerm, BotTools, BotVault, vaultFill } from './BotTabs'
import { Grouped } from './Schedules'
import { REFUSED } from './drafts'
import { wsName } from './appCtx'
import { level } from './Usage'
import { isIconName } from '../../shared/icons'
import { Glyph, rollup, SAID } from './Glyph'
import { type BotTab as Tab, linkWorkspaces, specLink, wsLink } from './links'
import { ACT_CHIPS, type ActChip, actIn, boardColumn, followWords, botMentionsOf, clock, dayClock, type DigestHid, digestRows, doneKey, mentionsIn, newFromOf, prPill, withBotMentions, withQuote, wsShown } from './text'
import { CHAT_ANSWER, ReaderReply } from './SelPill'
import { ago } from '../../shared/widget'
import { botRefs } from './botRefs'
import { completeOf, Composer, type Inserts, PromptInput, useDraft } from './PromptInput'
import { Stash } from './Stash'
import { Folded, LoneRefs, Markdown } from './MarkdownView'
import { isPage, PageCard, PageRuns } from './BotPage'
import { keyTip, ask as confirm, askText, BotFace, colorVar, Elapsed, Icon, IconButton, iconItems, keep, load as kept, type MenuItem, ON, Page, ScrollEdge, snapped, snapStart, Switch, useMenu, useToastLift } from './ui'
import { chatActs } from './UserMsg'
import { botRows, stepIn } from './listFilter'
import { closeCard, type Closed, isClosed } from './botCards'
import './bots.css'
import { BotLine } from './BotLine'
import { BotSteps, stepActive } from './BotSteps'
import { DiffFind } from './Diff'

type ChatData = { chat: AiMsg[]; busy: boolean; queue?: string[]; earlier?: number }
const fail = (set: (e: string) => void) => (e: Error) => set(e.message)
// A44: where it works: what it started, and its part of yours
const worksIn = (view: View, b: BotView) => botWorkspacesOf(b, view.workspaces.filter(w => !w.archived), view.tabs)

// U118: what a bot has when its own is unset: Settings › AI's now, a click opens it
const aiNow = (ai?: AiSettings) => ai?.preset ?? BACKENDS[ai?.backend ?? 'openrouter']
const AiLink = ({ children }: { children: ReactNode }) => (
  <button type="button" className="link" onClick={() => openExternal('laki://settings/ai?spot=Runs%20with')}>
    Settings › AI ({children})
  </button>
)

export function BotIcon({ b, size = 14 }: { b: Pick<BotView, 'icon' | 'color'> & Partial<Pick<BotView, 'face' | 'state' | 'unread' | 'off'>>; size?: number }) {
  return (
    <span className="bot-icon" style={colorVar(b.color)} aria-hidden>
      {b.face ? <BotFace b={b} size={size} /> : b.icon && !isIconName(b.icon) ? b.icon : <Icon name={b.icon && isIconName(b.icon) ? b.icon : 'robot'} size={size} />}
    </span>
  )
}

// a row's status mark, as a workspace row's (Glyph): working, asks you, failed, news since you looked, else idle
const markOf = (b: BotView) => (b.state === 'working' ? 'running' : b.state === 'asks' ? 'waiting' : b.failed ? 'exited' : b.unread ? 'done' : 'idle')
// Tasks: its list, its check-ins and its routines; Artifacts: its pages, then its files; Terminal: a shell in its folder
const TABS: [Tab, string][] = [['chat', 'Chat'], ['tasks', 'Tasks'], ['work', 'Workspaces'], ['acts', 'Activity'], ['arts', 'Artifacts'], ['memory', 'Memory'], ['term', 'Terminal'], ['settings', 'Settings']]
// a row's time, as short as a sidebar row's: today's clock, else the day
const short = (t: number) => (new Date(t).toDateString() === new Date().toDateString() ? clock(t) : new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short' }))

// at: a bot's id, 'new' (New bot, or no bot yet), '' (the Board): appCtx.ts botsAt
// the bots list's width: its right edge dragged (a Mac's detents at its default, 280 and 340: within 6px, ⌥ held: none),
// ← → on it when focused, a double-click back to the default; kept
const LIST_W = 230 // styles.css .ai-chats
const listW = (w: number) => Math.round(Math.min(480, Math.max(180, Number(w) || LIST_W)))
// K1, K2: what an import or a Duplicate left out (a profile or project not here, a routine refused), said
type Imported = { id: string; missed?: string[]; skipped?: string[] }
const leftOut = (r: Imported) =>
  void ((r.missed?.length || r.skipped?.length) && confirm('Made, with a few things left out', { text: [...(r.missed ?? []).map(m => `Not on this Mac: ${m}`), ...(r.skipped ?? []).map(s => `Routine ${s}`)].join('\n'), ok: 'OK' }))
// L5: a chat as Markdown: each of your messages and its answers under who and when
const chatMd = (name: string, chat: AiMsg[]) =>
  [`# ${name}`, ...chat.filter(m => (m.role === 'user' || m.role === 'ai') && m.text?.trim()).map(m => `## ${m.role === 'ai' ? name : m.laki ? 'Laki' : (m.from?.name ?? 'You')}${m.at ? ` · ${new Date(m.at).toLocaleString()}` : ''}\n\n${m.text.trim()}`)].join('\n\n') + '\n'
// L7: snoozed now (its quietTill is the snooze's), else quiet hours'; tomorrow 9:00 local
const snoozed = (b: BotView) => !!b.snooze && b.snooze > Date.now()
const restWord = (b: BotView) => (snoozed(b) ? 'Snoozed' : 'Quiet')
const tomorrow9 = () => (d => (d.setDate(d.getDate() + 1), d.setHours(9, 0, 0, 0)))(new Date())
// K1: a bot's file (Export…), downloaded; New bot › Import a file… reads one back
const saveBot = (name: string, f: unknown, md?: true) => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([md ? String(f) : JSON.stringify(f, null, 2)], { type: md ? 'text/markdown' : 'application/json' }))
  a.download = `${name.replace(/[\\/:*?"<>|\s]+/g, '-')}${md ? '-chat.md' : '.laki-bot.json'}` // its name as it is, only what a file name can't hold changed
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}

type Gone = { days: number; bots: { key: string; name: string; at: number }[] }
// B40: the bots in windows of their own; which one's chat this window shows, said to main (its own window hides meanwhile)
function useBotsOut(at: string | undefined, tab: Tab) {
  const [out, setOut] = useState<string[]>([])
  useEffect(() => (void bridge?.botsOut?.().then(setOut, () => {}), bridge?.onBotsOut?.(setOut)), [])
  useEffect(() => {
    bridge?.botSeen?.(tab === 'chat' && at ? at : null)
    return () => bridge?.botSeen?.(null)
  }, [at, tab])
  return out
}
// a bot's row let go outside Laki's window: detached there. ponytail: Esc out there says the same as a drop
function dragOut(e: ReactDragEvent) {
  const id = (e.target as Element).closest('[data-bot]')?.getAttribute('data-bot') ?? (e.target as Element).querySelector('[data-bot]')?.getAttribute('data-bot')
  const { screenX: x, screenY: y } = e
  if (id && (x || y) && e.dataTransfer.dropEffect === 'none' && (x < window.screenX || y < window.screenY || x > window.screenX + outerWidth || y > window.screenY + outerHeight)) bridge?.floatBot?.(id, true, { x, y })
}
// B40: its window's page (NewWindow.tsx BotWindow): the head, its chat with its cards, box and threads
export function BotAlone({ b, view, inserts }: { b: BotView; view: View; inserts?: Inserts }) {
  const [thread, setThread] = useState<string>()
  return (
    <>
      <div className="tab-win-head">
        <Glyph s={markOf(b)} />
        <BotIcon b={b} size={13} />
        <b>{b.name}</b>
        <span className="grow" />
        <IconButton icon="popIn" title="Open in Laki" onClick={() => bridge?.botBack?.()} />
        <IconButton icon="x" title="Close" onClick={() => window.close()} />
      </div>
      <div className="bot-window-body">
        <BotChats b={b} view={view} inserts={inserts} open={thread} setOpen={setThread} onVault={() => bridge?.botBack?.('settings')} onPage={() => bridge?.botBack?.('arts')} onTasks={() => bridge?.botBack?.('tasks')} />
      </div>
    </>
  )
}
export function BotsPage({ at, board, thread: threadAt, tab: tabAt, place, onTab, view, onClose, onPick, onBoard, onSpec, inserts, undo }: { at: string; board: boolean; thread?: string; tab?: Tab; place: unknown /* App's dialog: a new one each time you're sent here */; onTab: (tab: Tab) => void; view: View; onClose: () => void; onPick: (id: string, tab?: Tab, thread?: string) => void; onBoard: (on: boolean) => void; onSpec?: (project: string, slug: string, kind?: PlanKind) => void /* A23: a spec in Specs */; inserts?: (project?: string) => Inserts /* U347 */; undo?: (text: string, back: () => void) => void /* the window's toast with Undo */ }) {
  const bots = view.bots ?? []
  const [listWidth, setListWidth] = useState(() => listW(kept('laki.botsListW', LIST_W)))
  const widthTo = (w: number, save = false) => (setListWidth(listW(w)), save && keep('laki.botsListW', listW(w)))
  // the one you had last, kept for the rail's Bots (no id: botsAt)
  const b = bots.find(x => x.id === at)
  useEffect(() => void (b && keep('laki.botLast', b.id)), [b?.id])
  // U157: its tab: the place's (back and forward, a link), else the chat, another bot's too; a click is said to the place
  const placeTab = tabAt && (tabAt === 'vault' /* A341: Settings, at its Vault */ || TABS.some(([k]) => k === tabAt)) ? tabAt : 'chat'
  const [tab, showTab] = useState<Tab>(placeTab)
  useEffect(() => showTab(placeTab), [at, placeTab, place]) // place: a link to where you are already, after a click on another tab
  const setTab = (t: Tab) => (showTab(t), onTab(t))
  const out = useBotsOut(b?.id, tab)
  const [pageAt, setPageAt] = useState<string>() // A22: the page open in Pages (its slug, or a chip's title)
  const [room, setRoom] = useState<string>() // X11: a group's Room, open over the page
  const [thread, setThread] = useState<string>() // F9: the thread open beside its chat (BotChats)
  const [find, setFind] = useState(false) // K8: Search its chats, under its bar
  useEffect(() => setThread(b?.id === at ? threadAt : undefined), [b?.id, threadAt]) // another bot: its chat alone, or the thread asked for (⌘K's Drafts)
  const [err, setErr] = useState('')
  const [menu, openMenu] = useMenu()
  // U9: List or Board, kept as you leave it; each is a place of its own for back and forward
  useEffect(() => keep('laki.botsBoard', board), [board])
  const [costOf, setCostOf] = useState<string | null>(null) // U89: Spend & details' bot
  useSpendAt(b && `bot:${b.id}`, () => setCostOf(b!.id)) // U195: from Usage
  // U12: While you were away (ui.tsx: back after 4 hours, laki.digestSince), only when a bot did something; ⌘K's What
  // did my bots do: the last 24 hours, said even when none did. Dismiss: till the next time away
  const [digest, setDigest] = useState<(BotDigest & { asked?: true }) | null>(null)
  // U357: what you closed of it, one line or bot at a time: kept for that since; the asked view's, while it's open
  const [hid, setHid] = useState<DigestHid | undefined>(() => kept<DigestHid | undefined>('laki.digestHid', undefined))
  const [askHid, setAskHid] = useState<DigestHid>()
  const digestOf = (since: number, asked = false) =>
    api.call<BotDigest>('botsDigest', { since }).then(d => (asked || digestRows(d.rows, d.since, hid).length ? setDigest({ ...d, ...(asked && { asked: true as const }) }) : keep('laki.digestSince', undefined)), fail(setErr))
  useEffect(() => {
    const since = kept('laki.digestSince', 0)
    const asked = () => !!kept('laki.digestAsk', false) && (keep('laki.digestAsk', undefined), void digestOf(Date.now() - 24 * 3600e3, true), true)
    if (!asked() && since) void digestOf(since)
    addEventListener('laki-bots-digest', asked)
    return () => removeEventListener('laki-bots-digest', asked)
  }, [])
  const dismiss = () => (setDigest(null), setHid(undefined), keep('laki.digestHid', undefined), keep('laki.digestSince', undefined))
  const digestLeft = digest ? digestRows(digest.rows, digest.since, digest.asked ? askHid : hid) : []
  const hide = (what: 'bots' | 'lines', x: string) => {
    const { since, asked, rows } = digest!
    const was = asked ? askHid : hid
    const h = { ...(was?.since === since ? was : { since, bots: [], lines: [] }) }
    h[what] = [...h[what], x]
    if (!digestRows(rows, since, h).length) return asked ? setDigest(null) : dismiss()
    asked ? setAskHid(h) : (setHid(h), keep('laki.digestHid', h))
  }
  const [artAt, setArtAt] = useState<string>() // U163: the file its Artifacts tab opens at (a Board card's chip)
  const openBot = (id: string, t: Tab = 'chat', art?: string, th?: string) => (id === at && setTab(t), setArtAt(art), onPick(id, t, th))
  const work = b ? worksIn(view, b).length : 0
  const openTasks = b?.tasks?.filter(x => x.state !== 'done').length ?? 0
  const set = (id: string, o: object) => (setErr(''), api.call('botSet', { id, ...o }).catch(fail(setErr)))
  // R15: Pause all: what each would do on its own waits (held) till Resume
  const paused = !!view.settings?.botsPaused
  const held = bots.filter(x => x.held)
  const pause = (on: boolean) => (setErr(''), api.call('botsPause', { on }).catch(fail(setErr)))
  // A11: About you (<data>/bots/owner.md): what every bot knows of you, ahead of its own memory
  const aboutYou = () =>
    void api.call('botOwner', {}).then(o =>
      askText('About you', { text: `Every bot gets this with each ask, ahead of its own memory: how you like to work, who you are. ${o.max.toLocaleString()} characters at most.`, value: o.text, placeholder: 'I review PRs in the morning; short reports, links first…', multi: true, ok: 'Save' }).then(t => void (t !== null && t !== o.text && api.call('botOwnerSet', { text: t }).catch(fail(setErr)))),
    fail(setErr))
  const groups = [...new Set(bots.map(x => x.group).filter((g): g is string => !!g))].sort((x, y) => x.localeCompare(y))
  const moveTo = (keys: string[], g: string) => keys.forEach(id => void set(id, { group: g || null }))
  const groupItems = (x: BotView): MenuItem[] => [
    ...groups.filter(g => g !== x.group).map(g => ({ label: g, icon: 'folder', run: () => moveTo([x.id], g) }) as MenuItem),
    ...(x.group ? [{ label: 'No group', icon: 'x', run: () => moveTo([x.id], '') } as MenuItem] : []),
    { label: 'New group…', icon: 'plus', run: () => void askText('New group', { placeholder: 'Release, Reviews…', ok: 'Move' }).then(g => g?.trim() && moveTo([x.id], g.trim())) },
  ]
  const rm = (x: BotView) =>
    void confirm(`Delete ${x.name}?`, { text: `Laki keeps it for ${gone?.days ?? 30} days: its instructions, memory, tasks and chat (Deleted, under the list, brings it back).${x.vault?.length ? ` Gone for good: the values of ${x.vault.length === 1 ? 'its secret' : `its ${x.vault.length} secrets`} (Vault).` : ''} The workspaces it started stay.`, ok: 'Delete', danger: true }).then(
      y => void (y && api.call('botRm', { id: x.id }).then(() => (x.id === b?.id && onPick(''), loadGone().then(l => (k => k && undo?.(`Deleted ${x.name}`, () => back(k)))(l?.bots.find(g => g.key.startsWith(`${x.id}-`))?.key))), fail(setErr))))
  // A191: the deleted ones, brought back whole but for their secrets, turned off
  const [gone, setGone] = useState<Gone>()
  const loadGone = () => (hasCap(view, 'bot.trash') ? api.call<Gone>('botTrashList', {}).then(l => (setGone(l), l), () => undefined) : Promise.resolve(undefined))
  useEffect(() => void loadGone(), [bots.length])
  const back = (key: string) => void (setErr(''), api.call<{ id: string; name: string; secrets?: string[]; lost?: number }>('botRestore', { key }).then(r => (void loadGone(), onPick(r.id), (r.secrets || r.lost) && setErr([r.secrets && `Its Vault needs the values again: ${r.secrets.join(', ')}`, r.lost && `${r.lost} of its projects ${r.lost === 1 ? 'is' : 'are'} gone`].filter(Boolean).join('. '))), fail(setErr)))
  // F12: helpers under their lead (Bot.under): folded under its row (▸ N helper bots), Move under › and Move out
  const [unfolded, setUnfolded] = useState<string[]>(() => kept<string[]>('laki.botHelpers', []))
  const helpersOf = (x: BotView) => bots.filter(y => y.under === x.id)
  const fold = (id: string) => setUnfolded(u => (n => (keep('laki.botHelpers', n), n))(u.includes(id) ? u.filter(x => x !== id) : [...u, id]))
  const leads = (x: BotView) => bots.filter(l => l.id !== x.id && !l.under)
  const teamItems = (x: BotView): MenuItem[] => (x.under ? [{ label: 'Move out', icon: 'logOut', run: () => void set(x.id, { under: null }) }] : !helpersOf(x).length && leads(x).length ? [{ label: 'Move under', icon: 'users', items: leads(x).map(l => ({ label: l.name, icon: 'users', run: () => void set(x.id, { under: l.id }) }) as MenuItem) }] : [])
  // its ⋯, and a row's right click
  const botMenu = (x: BotView, move = groupItems(x)): MenuItem[] => [
    ...(bridge?.floatBot ? [{ label: out.includes(x.id) ? 'Bring back into Laki' : 'Detach', icon: out.includes(x.id) ? 'popIn' : 'popOut', run: () => bridge!.floatBot!(x.id, !out.includes(x.id)) } as MenuItem] : []), // B40
    { label: 'Move to group', icon: 'folder', items: move },
    ...teamItems(x),
    { label: x.pinned ? 'Unpin from the top' : 'Pin to the top', icon: 'pin', run: () => void set(x.id, { pinned: !x.pinned || null }) },
    { label: x.railPin ? 'Unpin from the rail' : 'Pin to the rail', icon: 'pin', run: () => void set(x.id, { railPin: !x.railPin || null }) },
    { label: x.off ? 'Turn on' : 'Turn off', icon: x.off ? 'run' : 'pause', run: () => void set(x.id, { off: !x.off }) },
    // L7: Snooze: its own turns wait (as in quiet hours) for an hour, three, or till tomorrow 9:00; snoozed: wake it
    ...(hasCap(view, 'bot.files')
      ? ([
          snoozed(x)
            ? { label: `Wake it (snoozed till ${x.quietTill})`, icon: 'bell', run: () => void set(x.id, { snooze: null }) }
            : { label: 'Snooze', icon: 'moon', items: [['For 1 hour', 3600e3], ['For 3 hours', 3 * 3600e3], ['Till tomorrow 9:00', 0]].map(([label, ms]) => ({ label, icon: 'clock', run: () => void set(x.id, { snooze: ms ? Date.now() + Number(ms) : tomorrow9() }) })) },
        ] as MenuItem[])
      : []),
    ...(hasCap(view, 'bot.kit')
      ? ([
          { label: 'Duplicate', icon: 'copy', run: () => void api.call<Imported>('botCopy', { id: x.id }).then(r => (onPick(r.id), leftOut(r)), fail(setErr)) }, // K2
          { label: 'Export…', icon: 'download', run: () => void api.call('botExport', { id: x.id }).then(f => saveBot(x.name, f), fail(setErr)) }, // K1
          // L5: Save chat as Markdown: its chat (yours and its answers, with times), a file to keep or share
          { label: 'Save chat as Markdown', icon: 'fileText', run: () => void api.call<{ chat: AiMsg[] }>('aiState', { chat: `bot:${x.id}` }).then(r => saveBot(x.name, chatMd(x.name, r.chat), true), fail(setErr)) },
        ] as MenuItem[])
      : []),
    { label: 'Spend & details', icon: 'barChart', run: () => setCostOf(x.id) }, // U89: its spend here and in its Settings only
    null,
    { label: 'Delete…', icon: 'trash', danger: true, run: () => rm(x) },
  ]
  // U73: the list's filter: words in a bot's name, group, projects or state (asks, working, idle, off, failed); ↓↑ pick
  // among the matches, ⏎ opens it, Esc clears
  const [q, setQ] = useState('')
  const [hi, setHi] = useState(-1)
  const wordsOf = (x: BotView) => [x.name, (leadOf(x) ?? x).group, x.state === 'asks' ? 'asks needs you' : x.state, x.off && 'off', x.failed && 'failed', ...(x.projects ?? []).map(p => view.projects.find(y => y.id === p)?.name)]
  const row = (x: BotView) => (
    <>
    <button key={x.id} data-bot={x.id} className={`bot-row${x.id === b?.id ? ' on' : ''}${x.off ? ' off' : ''}${x.under ? ' helper' : ''}${q && x.id === hiId ? ' hi' : ''}`} aria-current={x.id === b?.id || undefined} onClick={() => onPick(x.id)}>
      <Glyph s={markOf(x)} />
      <BotIcon b={x} size={12} />
      <span className="bot-text">
        <b>{x.name}</b>
        {!!q.trim() && leadOf(x) && <span className="muted small">under {leadOf(x)!.name}</span>}
        <BotLine b={x} view={view} rest={`☾ ${restWord(x)} till ${x.quietTill}`} />
      </span>
      {/* two lines, as its text's: when and the unread dot, then the chip (a third line made the row jump) */}
      <span className="bot-end">
        <span className="bot-when">
          {x.at && <span className="muted small">{short(x.at)}</span>}
          {x.unread && <span className="bot-dot" role="img" aria-label="unread" />}
        </span>
        {!!x.actsToday && <span className="bot-chip muted small">{x.actsToday} on its own today</span>}
      </span>
    </button>
    {!x.under && (hs => !!hs.length && (
      <button type="button" className="bot-helpers-fold muted small" aria-expanded={unfolded.includes(x.id)} onClick={() => fold(x.id)}>
        <Icon name={unfolded.includes(x.id) ? 'chevron' : 'chevronRight'} size={10} />
        {hs.length} helper bot{hs.length === 1 ? '' : 's'}
        {!unfolded.includes(x.id) && hs.some(h => h.state === 'asks') && <span className="bot-helpers-asks"> · one asks you</span>}
      </button>
    ))(helpersOf(x))}
    </>
  )
  const leadOf = (x: BotView) => (x.under ? bots.find(l => l.id === x.under) : undefined)
  const { pinned, listed } = botRows(bots, { unfolded, open: b?.id, q, words: wordsOf })
  const matches = [...pinned, ...listed]
  const hiId = matches[hi]?.id
  const filterKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') e.preventDefault(), setHi(i => stepIn(i, matches.length, e.key))
    else if (e.key === 'Enter' && matches[Math.max(0, hi)]) e.preventDefault(), onPick(matches[Math.max(0, hi)].id)
    else if (e.key === 'Escape' && q) e.preventDefault(), e.stopPropagation(), setQ(''), setHi(-1)
  }
  // V19: List | Board and Pause all: the status bar's start (usePageSlot), with the counts and today's spend; without
  // the wide bar (off, a phone's) the list's foot, else the head (Board: no list; a narrow window hides the list,
  // bots.css shows them there)
  const slot = usePageSlot()
  const ctls = (cls: string) => <><div className={`seg ${cls}`} role="tablist" aria-label="View">{([[false, 'List'], [true, 'Board']] as const).map(([v, label]) => <button key={label} role="tab" aria-selected={board === v} className={board === v ? 'on' : ''} onClick={() => onBoard(v)}>{label}</button>)}</div><button className={`bots-pause${paused ? ' on' : ''}`} aria-pressed={!!paused} onClick={() => pause(!paused)} data-tip={paused ? 'Wake-ups and scheduled asks wait; your messages still go' : 'Hold every bot\'s wake-ups and scheduled asks'}><Icon name={paused ? 'run' : 'pause'} size={12} /> {paused ? 'Resume' : 'Pause all'}{paused && held.length > 0 && <span className="badge">{held.length}</span>}</button></>
  const atWork = bots.filter(x => x.state === 'working').length
  const asks = bots.filter(x => x.state === 'asks').length
  const stats = (grow: boolean) => (
    <>
      <span>{atWork ? `${atWork} at work` : `${bots.filter(x => !x.off).length} on`}</span>
      {asks > 0 && <button type="button" className="link bots-foot-asks" onClick={() => onPick(bots.find(x => x.state === 'asks')!.id)}>{`${asks} need${asks === 1 ? 's' : ''} you`}</button>}
      {grow && <span className="grow" />}
    </>
  )
  return (
    <Page title="Bots" head={<><b>Bots</b>{slot ? null : board ? ctls('bots-view') : <span className="bots-head-ctl">{ctls('')}</span>}<IconButton icon="more" title="More" onClick={e => openMenu(e, [{ label: 'About you…', icon: 'user', run: aboutYou }])} /></>} onClose={onClose} wide esc={false /* a page to stay on: Esc is the composer's */} close={false} flush>
      {digest && (
        <div className="bots-digest" role="region" aria-label="While you were away">
          <div className="bots-digest-head">
            <Icon name="bell" size={14} />
            <b>{digest.asked ? 'Your bots, the last 24 hours' : 'While you were away'}</b>
            {!digest.asked && <span className="muted small">{`since ${dayClock(digest.since)}`}</span>}
            <span className="grow" />
            <IconButton icon="x" title="Dismiss: till the next time you're away" onClick={dismiss} />
          </div>
          {digest.rows.length ? (
            digestLeft.map(r => {
              const bot = bots.find(x => x.id === r.id)
              const acts = r.merged + r.shipped + r.archived + r.other > 0
              return (
                <div key={r.id} className={`bots-digest-row${r.failed ? ' failed' : ''}`}>
                  <button type="button" className="bots-digest-name" onClick={() => openBot(r.id)}>
                    {bot && <BotIcon b={bot} />}
                    <b>{r.name}</b>
                  </button>
                  {(line =>
                    line && (
                      <button type="button" className="link muted small" data-tip={acts ? 'Its Activity' : 'Its chat'} onClick={() => openBot(r.id, acts ? 'acts' : 'chat')}>
                        {line}
                      </button>
                    ))(r.line)}
                  <IconButton icon="x" className="bots-digest-x" title="Dismiss this bot" onClick={() => hide('bots', r.id)} />
                  {r.done.map((l, i) => (
                    <div key={i} className="bots-digest-done">
                      <Icon name={l.bad ? 'xCircle' : 'check'} size={12} />
                      {l.thread && <button type="button" className="link small" data-tip="Its thread" onClick={() => openBot(r.id, 'chat', undefined, l.thread)}>{l.title || 'a thread'}</button>}
                      <Folded text={l.text.replace(/^\s*Done:\s*/, '')} lines={2} />
                      <IconButton icon="x" className="bots-digest-x" title="Dismiss this line" onClick={() => hide('lines', doneKey(r.id, l))} />
                    </div>
                  ))}
                  {!!r.more && <div className="bots-digest-done muted small">and {r.more} more</div>}
                </div>
              )
            })
          ) : (
            <p className="muted small">No bot did anything on its own.</p>
          )}
          {(digest.needs > 0 || digest.failed) && (
            <div className="bots-digest-foot muted small">
              {digest.needs > 0 && (
                <button type="button" className="link" onClick={() => (needy => (needy.length === 1 ? openBot(needy[0].id) : onBoard(true)))(bots.filter(x => boardColumn(x) === 'needs'))}>
                  {`${digest.needs} need${digest.needs === 1 ? 's' : ''} you`}
                </button>
              )}
              {digest.failed && (
                <button type="button" className="link" onClick={() => openBot(digest.failed!, 'chat', undefined, digest.failedThread)}>
                  Open the failed one
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {slot && createPortal(<><span className="sb-bots-stats" role="status">{stats(false)}</span>{ctls('sb-bots-view')}</>, slot) /* List and Board alike */}
      {board ? (
        <BotsBoard bots={bots} view={view} onOpen={openBot} />
      ) : (
      <div className="ai-page ai-split bots-page">
        <aside className="ai-chats bots-list" aria-label="Bots" onDragEnd={bridge?.floatBot && dragOut} style={{ width: listWidth }}>
          <div className="bots-scroll">
          <ScrollEdge glass />
          {paused && (
            <div className="bots-paused" role="status">
              <b>Bots are paused</b>
              <span className="muted small">{held.length ? `Waiting: ${held.map(x => `${x.name} ${x.held}`).join(', ')}` : 'Nothing waits yet.'} Your messages still go.</span>
              <button className="primary" onClick={() => pause(false)}>Resume</button>
            </div>
          )}
          <button className={`ai-new bots-new${at === 'new' ? ' on' : ''}`} aria-current={at === 'new' || undefined} onClick={() => onPick('new')}>
            <Icon name="pencil" size={13} /> New bot
          </button>
          {(bots.length > 4 || !!q) && <input type="search" data-page-find className="list-filter" value={q} placeholder={keyTip('Filter', 'find')} aria-label="Filter bots: name, group, project or state" onChange={e => (setQ(e.target.value), setHi(e.target.value.trim() ? 0 : -1))} onKeyDown={filterKey} />}
          {q.trim() && !matches.length && <p className="muted small list-none">No bot matches “{q.trim()}”</p>}
          {pinned.length > 0 && (
            <div className="bots-pinned" aria-label="Pinned">
              <div className="grp-head loose">
                <Icon name="pin" size={12} />
                <span className="grp-name">Pinned</span>
              </div>
              {pinned.map(x => (
                <div key={x.id} draggable={!!bridge?.floatBot} onContextMenu={e => (e.preventDefault(), openMenu(e, botMenu(x)))}>
                  {row(x)}
                </div>
              ))}
            </div>
          )}
          <Grouped items={listed} keyOf={x => x.id} groupOf={x => (leadOf(x) ?? x).group} onOf={x => !x.off} row={row} store="laki.botGroups" what="bots" groupMenu={g => [{ label: 'Open room', icon: 'users', run: () => setRoom(g) }]} onMove={moveTo} onTurn={(keys, on) => keys.forEach(id => void set(id, { off: !on }))} rowMenu={(k, move) => (x => (x ? botMenu(x, move) : []))(bots.find(x => x.id === k))} />
          {!!gone?.bots.length && (
            <button type="button" className="link muted small bots-gone" aria-haspopup="menu" onClick={e => openMenu(e, gone.bots.map(g => ({ label: `Restore ${g.name}`, icon: 'undo', hint: `deleted ${ago(g.at)}`, run: () => back(g.key) }) as MenuItem))}>
              Deleted ({gone.bots.length})
            </button>
          )}
          </div>
          {!slot && (
            <div className="bots-foot">
              <div className="bots-foot-stats small" role="status">{stats(true)}</div>
              <div className="bots-foot-ctl">{ctls('bots-view')}</div>
            </div>
          )}
        </aside>
        {room && <BotRoomView group={room} view={view} onClose={() => setRoom(undefined)} />}
        <div
          className="bots-handle"
          role="separator"
          tabIndex={0}
          aria-orientation="vertical"
          aria-label="Bots list width"
          aria-valuenow={listWidth}
          aria-valuemin={180}
          aria-valuemax={480}
          data-tip="Drag to resize · double-click to reset"
          onPointerDown={e => (e.currentTarget.setPointerCapture(e.pointerId), e.preventDefault(), snapStart())}
          onPointerMove={e => e.currentTarget.hasPointerCapture(e.pointerId) && widthTo(snapped(e.clientX - e.currentTarget.previousElementSibling!.getBoundingClientRect().left, 0, [LIST_W, 280, 340], e, 6))}
          onPointerUp={() => keep('laki.botsListW', listWidth)}
          onDoubleClick={() => widthTo(LIST_W, true)}
          onKeyDown={e => (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && (e.preventDefault(), widthTo(listWidth + (e.key === 'ArrowRight' ? 16 : -16), true))}
        />
        <div className="ai-main">
          {!b ? (
            at && at !== 'new' ? (
              <p className="muted bots-gone">That bot is gone.</p>
            ) : (
              <NewBot onMade={onPick} first={!bots.length} view={view} />
            )
          ) : (
            <>
              <div className="ai-bar bot-bar">
                <BotIcon b={b} />
                <b>{b.name}</b>
                <div className="seg" role="tablist">
                  {TABS.map(([k, label]) => (
                    <button key={k} role="tab" aria-selected={(tab === 'vault' ? 'settings' : tab) === k} className={(tab === 'vault' ? 'settings' : tab) === k ? 'on' : ''} onClick={() => setTab(k)}>
                      {k === 'work' && work ? `${label} ${work}` : k === 'tasks' && openTasks ? `${label} ${openTasks}` : label}
                    </button>
                  ))}
                </div>
                <span className="grow" />
                {!!b.threads?.length && (
                  <button type="button" className="link small bot-threads" data-tip="Its side threads: open ones, then closed ones" onClick={e => openMenu(e, [...(b.threads ?? []).toSorted((x, y) => Number(!!x.archived) - Number(!!y.archived) || y.at - x.at).map(t => ({ label: t.title, icon: t.archived ? ('archive' as const) : ('messages' as const), hint: t.archived ? 'closed' : `${t.n ?? 0}`, run: () => (setTab('chat'), setThread(t.id)) })), ...(b.older ? [{ label: `Older tasks (${b.older})`, icon: 'clock' as const, run: () => (setTab('chat'), setThread('older')) }] : [])])}>
                    Threads {b.threads.filter(t => !t.archived).length || ''}
                  </button>
                )}
                {limitWords(b.limited, x => BACKENDS[x as AiBackend] ?? x, Date.now()) && ( // A181
                  <button type="button" className="bot-rest" data-tip={`${limitWords(b.limited, x => BACKENDS[x as AiBackend] ?? x, Date.now())}. What its workspaces do waits till then. Click: try now (a fallback: its Settings › Runs with)`} onClick={() => api.call('botShowNow', { id: b.id }).catch(fail(setErr))}>
                    At its limit till {hm(b.limited!.until, Date.now())}
                  </button>
                )}
                {b.quietTill && (
                  <button type="button" className="bot-rest" data-tip={snoozed(b) ? 'Its own turns wait till then: click to wake it now' : 'Its quiet hours: its own turns wait till then (its Settings)'} onClick={() => (snoozed(b) ? void set(b.id, { snooze: null }) : setTab('settings'))}>
                    ☾ {restWord(b)} till {b.quietTill}
                  </button>
                )}
                {b.over && ( // U89: only when it's over its spend a day; Spend & details (its ⋯) and its Settings show the rest
                  <button type="button" className={`bot-spend${b.over ? ' over' : ''}`} data-tip={`Spent today: its asks and its workspaces' agents${b.capDay !== undefined ? `, of its $${b.capDay} a day` : ''}. A click opens its Settings`} onClick={() => setTab('settings')}>
                    {b.spentEst && '~'}${(b.spentDay ?? 0).toFixed(2)}
                    {b.capDay !== undefined && (
                      <span className="bot-spend-bar" aria-hidden="true">
                        <i style={{ width: `${Math.min(100, ((b.spentDay ?? 0) / Math.max(b.capDay, 0.01)) * 100)}%` }} />
                      </span>
                    )}
                  </button>
                )}
                {hasCap(view, 'bot.kit') && <IconButton icon="search" title="Search its chats" aria-pressed={find} onClick={() => setFind(f => !f)} />}
                <IconButton icon="more" title="Group, pins, duplicate, export, delete" onClick={e => openMenu(e, botMenu(b))} />
              </div>
              {/* its own key: the tab below is keyed b.id, and two siblings with one key left each closed search
                  mounted (React's "unsupported" case: they piled up, their effects never cleaned up) */}
              {find && <BotFind key={`find-${b.id}`} b={b} onThread={t => (setTab('chat'), setThread(t))} onClose={() => setFind(false)} />}
              {tab === 'chat' && <BotShelf key={`shelf-${b.id}`} b={b} onArts={f => (setArtAt(f), setTab('arts'))} />}
              {tab === 'chat' ? (
                <BotChats key={b.id} b={b} view={view} inserts={inserts?.(b.projects?.length === 1 ? b.projects[0] : undefined)} open={thread} setOpen={setThread} onVault={v => ((vaultFill.v = v), setTab('settings'))} onPage={p => (setPageAt(p), setTab('arts'))} onTasks={() => setTab('tasks')} />
              ) : tab === 'tasks' ? (
                <div className="bot-tab" key={b.id}>
                  <ScrollEdge glass />
                  <BotTasks b={b} bots={bots} queue={hasCap(view, 'bot.queue')} due={hasCap(view, 'bot.due')} checkIn={hasCap(view, 'bot.checkin') && !api.answerOnly} onSpec={onSpec} onLimit={() => setTab('settings')} onBot={id => openBot(id, 'tasks')} />
                  <BotRoutines b={b} view={view} />
                </div>
              ) : tab === 'arts' ? (
                <BotPages key={b.id} b={b} view={view} at={pageAt} setAt={setPageAt} onSpec={onSpec}>
                  <BotArtifacts b={b} pdf={hasCap(view, 'bot.pdf')} at={artAt} onAt={() => setArtAt(undefined)} />
                </BotPages>
              ) : tab === 'term' ? (
                <BotTerm key={b.id} b={b} view={view} />
              ) : tab === 'work' ? (
                <BotWork key={b.id} b={b} view={view} undo={undo} />
              ) : tab === 'acts' ? (
                <BotActivity key={b.id} b={b} view={view} />
              ) : tab === 'memory' ? (
                <div className="ai-thread" key={b.id}>
                  <div className="ai-col bot-mem-tab">
                    <MemoryList memory={b.memory ?? []} save={m => api.call('botSet', { id: b.id, memory: m })} bot={b.name} forAll={m => api.call('botOwnerKeep', { id: b.id, memory: m.id })} trash={b.memoryTrash} restore={id => api.call('botMemoryRestore', { id: b.id, memory: id })} onFrom={f => (f.kind === 'workspace' ? openExternal(wsLink(f.ref!)) : setTab('tasks'))} />
                  </div>
                </div>
              ) : (
                <BotSettings key={`${b.id}${tab === 'vault' ? ':vault' : ''}`} vault={tab === 'vault'} b={b} view={view} groups={groups} undo={undo} />
              )}
            </>
          )}
          {err && <div className="ai-err">{err}</div>}
        </div>
      </div>
      )}
      {menu}
      {(cb => cb && ( // U89: Spend & details (its ⋯): today's and this month's, of its spend a day
        <Modal title={`${cb.name}: spend`} onClose={() => setCostOf(null)}>
          <BotCost b={cb} />
          {cb.capDay !== undefined && (
            <p className="bot-spend-cap muted small">
              {`${cb.spentEst ? '~' : ''}$${(cb.spentDay ?? 0).toFixed(2)} of its $${cb.capDay} a day`}
              <span className="bot-spend-bar" aria-hidden="true">
                <i style={{ width: `${Math.min(100, ((cb.spentDay ?? 0) / Math.max(cb.capDay, 0.01)) * 100)}%` }} />
              </span>
            </p>
          )}
          <div className="row">
            <button type="button" className="link" onClick={() => openExternal('laki://usage')}>Open in Usage</button>
            <button type="button" className="link" onClick={() => (setCostOf(null), openBot(cb.id, 'settings'))}>Its Settings</button>
          </div>
        </Modal>
      ))(costOf ? bots.find(x => x.id === costOf) : undefined)}
    </Page>
  )
}

// U9: the Board: every bot at a glance in three columns (text.ts boardColumn), off ones folded at the foot. A card: its
// icon, name, last line, age, today's spend; one that asks shows its question with its options, answered as its chat's
// card is (aiAnswer). A click or Enter opens its chat; the arrows move between cards (←→ across the columns)
const COLUMNS = [['needs', 'Needs you'], ['working', 'Working'], ['waiting', 'Waiting']] as const
const nextText = (n: BotNext) => (n.kind === 'task' ? `waits: ${n.text}` : `${n.kind === 'checkin' ? 'check-in' : n.text} ${n.at ? dayClock(n.at) : ''}${n.kind === 'checkin' ? `: ${n.text}` : ''}`)
const focusCard = (el: HTMLElement) => el.querySelector<HTMLElement>('.bot-card-open')?.focus()
// U163: the card after this one in its column (none: the one before it, else the board's first): the focus as it closes
const besideCard = (el: Element) => (all => (i => all[i + 1] ?? all[i - 1] ?? [...document.querySelectorAll<HTMLElement>('.bots-cols .bot-card')].find(x => x !== all[i]))(all.indexOf(el.closest<HTMLElement>('.bot-card')!)))([...(el.closest('.bot-col, .bots-off-list')?.querySelectorAll<HTMLElement>('.bot-card') ?? [])])
// U163: what a card is about, each its own button: the workspaces it works in, their PRs, then what its last answer names
// (the view's refs; an older daemon sends none)
const CHIP_WS = 3
function BotChips({ b, view, onOpen }: { b: BotView; view: View; onOpen: (id: string, tab?: Tab, art?: string) => void }) {
  const all = worksIn(view, b)
  const shown = all.slice(0, CHIP_WS)
  const refs = (b.refs ?? []).filter(r => !('href' in r && shown.some(x => x.ws.pr?.url === r.href || wsLink(x.ws.id) === r.href)))
  if (!shown.length && !refs.length) return null
  return (
    <div className="bot-card-chips">
      {shown.map(({ ws: w, tabs }) => (
        <Fragment key={w.id}>
          <button type="button" className="bot-chip" data-tip="Open this workspace" onClick={() => openExternal(wsLink(w.id, tabs?.length === 1 ? tabs[0] : undefined))}>
            <Icon name="gitBranch" size={11} /> {wsName(w)}
          </button>
          {w.pr && (p => (
            <button type="button" className={`ws-pill t-${p.tone}`} data-tip={w.pr!.title || 'Open the PR'} aria-label={`PR ${p.text}`} onClick={() => openExternal(w.pr!.url)}>
              {p.text}
            </button>
          ))(prPill(w.pr))}
        </Fragment>
      ))}
      {all.length > CHIP_WS && <button type="button" className="link small" data-tip="Its Workspaces" onClick={() => onOpen(b.id, 'work')}>+{all.length - CHIP_WS}</button>}
      {refs.map(r => (
        <button key={'href' in r ? r.href : r.art} type="button" className="bot-chip" data-tip={'href' in r ? r.href : 'Open it in Artifacts'} onClick={() => ('href' in r ? openExternal(r.href) : onOpen(b.id, 'arts', r.art))}>
          <Icon name={'href' in r ? 'link' : 'file'} size={11} /> {r.label}
        </button>
      ))}
    </div>
  )
}
// S85: a batch's card on a phone: what it may not pick isn't there
const may = (batch: string | undefined, n: number) => batch === undefined || batchMay(batch, n, !!bridge, api.answerOnly)
function BotsBoard({ bots, view, onOpen }: { bots: BotView[]; view: View; onOpen: (id: string, tab?: Tab, art?: string, thread?: string) => void }) {
  const [err, setErr] = useState('')
  const [showOff, setShowOff] = useState(false)
  // U163: a card closed here only (botCards.ts): out of its column till its bot says or asks something new
  const [closed, setClosed] = useState<Closed>(() => kept('laki.botsBoardClosed', {}))
  const [showClosed, setShowClosed] = useState(false)
  const close = (id: string, on: boolean) => (c => (setClosed(c), keep('laki.botsBoardClosed', c)))(closeCard(closed, bots, id, on))
  const hidden = bots.filter(b => isClosed(b, closed))
  const open = bots.filter(b => !isClosed(b, closed))
  const off = open.filter(b => boardColumn(b) === 'off')
  const answer = (b: BotView, n: number) => (setErr(''), api.call('aiAnswer', { id: b.ask!.id, n, chat: `bot:${b.id}${b.ask!.thread ? `:${b.ask!.thread.id}` : ''}` }).catch(fail(setErr)))
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = (e.target as HTMLElement).closest<HTMLElement>('.bot-card')
    if (!at || !/^Arrow(Up|Down|Left|Right)$/.test(e.key)) return
    const cols = [...e.currentTarget.querySelectorAll('.bot-col')].map(c => [...c.querySelectorAll<HTMLElement>('.bot-card')]).filter(c => c.length)
    const c = cols.findIndex(x => x.includes(at))
    if (c < 0) return // an off one's (Show off): no column
    const i = cols[c].indexOf(at)
    const to = e.key === 'ArrowUp' ? cols[c][i - 1] : e.key === 'ArrowDown' ? cols[c][i + 1] : (x => x?.[Math.min(i, x.length - 1)])(cols[c + (e.key === 'ArrowLeft' ? -1 : 1)])
    if (to) e.preventDefault(), focusCard(to)
  }
  const card = (b: BotView) => (
    <div key={b.id} className={`bot-card${b.off ? ' off' : ''}`}>
      <button type="button" className="bot-card-open" aria-label={`Open ${b.name}'s chat`} onClick={() => onOpen(b.id)} />
      <div className="bot-card-head">
        <BotIcon b={b} size={12} />
        <b>{b.name}</b>
        <span className="grow" />
        {b.at && <span className="muted small">{ago(b.at)}</span>}
        {isClosed(b, closed) ? (
          <button type="button" className="link small" onClick={() => close(b.id, false)}>Put back</button>
        ) : (
          <IconButton icon="x" title="Close this card" onClick={e => (el => (close(b.id, true), el && focusCard(el)))(besideCard(e.currentTarget))} />
        )}
      </div>
      <BotLine b={b} view={view} card />
      <div className="muted small bot-card-last">{b.over ? `over its spend a ${b.capMonthNow?.over ? 'month' : 'day'}` : b.failed ? `failed: ${plainLine(b.last)}` : plainLine(b.last ?? b.about.split('\n')[0]) || 'no task yet'}</div>
      {b.ask && (a => (
        <div className="bot-card-ask">
          <span>{b.ask!.thread && <span className="muted">in {b.ask!.thread.title}: </span>}{b.ask!.text}{b.ask!.auto && <span className="muted"> {autoSays(b.ask!)}</span>}</span>
          <div className="bot-card-opts">
            {(b.ask!.vault || b.ask!.open) && (
              <button className="primary" onClick={() => onOpen(b.id, undefined, undefined, b.ask!.thread?.id)}>
                {a.chat}
              </button>
            )}
            {a.options.map(({ n, label }) => (
              <button key={`${n}-${label}`} className={n ? '' : 'primary'} onClick={() => answer(b, n)}>
                {label}
              </button>
            ))}
            {!!a.more && (
              <button className="link" data-tip="Its other answers, in its chat" onClick={() => onOpen(b.id, undefined, undefined, b.ask!.thread?.id)}>
                +{a.more} more
              </button>
            )}
          </div>
        </div>
      ))(askPress(b.ask, !!bridge, api.answerOnly))}
      <BotChips b={b} view={view} onOpen={onOpen} />
      <div className="bot-card-foot muted small">
        {b.next && <span>{nextText(b.next)}</span>}
        <span className="grow" />
      </div>
    </div>
  )
  return (
    <div className="bots-board" onKeyDown={keys}>
      <div className="bots-cols">
        {COLUMNS.map(([k, label]) => (
          (list => (
            <section key={k} className={`bot-col bot-col-${k}`} aria-label={label}>
              <h3 className="bot-col-head">
                {label} <span className="muted">{list.length}</span>
              </h3>
              {list.length ? list.map(card) : <p className="muted small">None</p>}
            </section>
          ))(open.filter(b => boardColumn(b) === k))
        ))}
      </div>
      {off.length > 0 && (
        <div className="bots-off">
          <button className="link" aria-expanded={showOff} onClick={() => setShowOff(!showOff)}>
            {showOff ? 'Hide off' : `Show off (${off.length})`}
          </button>
          {showOff && <div className="bots-off-list">{off.map(card)}</div>}
        </div>
      )}
      {hidden.length > 0 && (
        <div className="bots-off">
          <button className="link" aria-expanded={showClosed} data-tip="Closed on this board only: each comes back with its bot's next answer or question" onClick={() => setShowClosed(!showClosed)}>
            {showClosed ? 'Hide closed' : `Show closed (${hidden.length})`}
          </button>
          {showClosed && <div className="bots-off-list">{hidden.map(card)}</div>}
        </div>
      )}
      {err && <div className="ai-err">{err}</div>}
    </div>
  )
}

// Work: the workspaces it works in (A44, botLive.ts botWorkspacesOf): those it started, by project: each one's status (the
// sidebar row's mark and word), its PR, its wake-ups (WAKE_MAX) or stopped, Stop following, Follow again (botFollow); and
// yours, with why it's there (a task of its, a tab it opened, an agent it messaged): the mark its part there has, no wake-ups
// of their own. A click opens it
const WHY: Record<Exclude<BotWhy, 'started' | 'given'>, string> = { task: 'a task of its', tab: 'opened a tab', messaged: 'messaged its agent' }
function BotWork({ b, view, undo }: { b: BotView; view: View; undo?: (text: string, back: () => unknown) => void }) {
  const [err, setErr] = useState('')
  const all = worksIn(view, b)
  const [left, setLeft] = useState<string[]>([]) // A335: its boards with no workspace on them, by thread
  const keeps = hasCap(view, 'shared.boards')
  const lives = boardsOf(b.id, view.workspaces)
  const on = `${view.workspaces.length} ${lives.join()}` // one deleted, or taken back, may leave its board
  useEffect(() => {
    if (!keeps) return
    const get = () => void api.call<{ boards: string[] }>('shared', { scope: 'task', task: { bot: b.id }, op: 'boards' }).then(r => setLeft(r.boards), (e: Error) => console.warn(`task boards: ${e.message}`))
    get()
    return api.on(m => void (m.ev === 'shared' && String(m.ws).startsWith(`~${b.id}~`) && get()))
  }, [b.id, keeps, on])
  if (!all.length && !left.length) return <p className="muted bot-work-none">It follows the workspaces it starts: none yet.</p>
  const follow = (ws: string, on: boolean) => (setErr(''), api.call('botFollow', { id: b.id, ws, on }).catch(fail(setErr)))
  const row = ({ ws: w, why, tabs }: (typeof all)[number]) => {
    const fb: typeof w.fromBot = why === 'started' ? w.fromBot! : why === 'given' ? w.keptBy! : undefined
    const off = !!(fb?.stopped || fb?.unfollowed)
    const st = rollup(view.tabs.filter(t => t.workspace === w.id && (!tabs || tabs.includes(t.id))))
    const pill = w.pr && prPill(w.pr)
    return (
      <div key={w.id} className="bot-work-row">
        <button className="bot-work-open" onClick={() => openExternal(wsLink(w.id, tabs?.length === 1 ? tabs[0] : undefined))}>
          <Glyph s={st} />
          <b>{wsName(w)}</b>
          <span className="muted small">{SAID[st]}</span>
          {pill && <span className={`ws-pill t-${pill.tone}`}>{pill.text}</span>}
          {why !== 'started' && why !== 'given' ? <span className="muted small bot-wakes">{WHY[why]}</span> : (f => <span className={`muted small bot-wakes${f.warn ? ' near' : ''}`} data-tip={f.tip}>{f.text}</span>)(followWords(fb!, b.idleMax ?? IDLE_MAX, WAKE_MAX)) /* U84 */}
        </button>
        {fb && (why === 'started' || off) && (
          <button className="small" onClick={() => void follow(w.id, off)}>
            {off ? 'Follow again' : 'Stop following'}
          </button>
        )}
        {why === 'given' && <button className="small" onClick={() => (setErr(''), void api.call('botKeepOff', { ws: w.id }).catch(fail(setErr)))}>Take back</button>}
      </div>
    )
  }
  const group = (name: string, list: typeof all) =>
    list.length > 0 && (
      <div className="bot-work-group" role="group" aria-label={name}>
        <h3 className="small">{name}</h3>
        {view.projects
          .filter(p => list.some(x => x.ws.project === p.id))
          .map(p => (
            <section key={p.id} aria-label={p.name}>
              <h4 className="muted small">{p.name}</h4>
              {list.filter(x => x.ws.project === p.id).map(row)}
            </section>
          ))}
      </div>
    )
  const tasks = hasCap(view, 'shared.task') ? [...new Set([...lives, ...left])] : []
  return (
    <div className="bot-work">
      <p className="muted small bot-work-wip">{`${b.working ?? 0} of ${b.wip ?? BOT_WIP} working`}</p>
      {group(`Started by ${b.name}`, all.filter(x => x.why === 'started'))}
      {tasks.map(th => <TaskFacts key={`${th}:${!!view.settings.recording}`} /* Recording mode turned on: loaded again, a private one's facts out at once */ bot={b.id} thread={th} alone={!lives.includes(th)} title={th ? (b.threads?.find(t => t.id === th)?.title ?? th) : 'its main chat'} onErr={setErr} undo={undo} />)}
      {group('Given by you', all.filter(x => x.why === 'given'))}
      {group('Working in yours', all.filter(x => x.why !== 'started' && x.why !== 'given'))}
      {err && <div className="ai-err">{err}</div>}
    </div>
  )
}

// W55: a task's shared facts (laki_shared's scope task): what the workspaces it started from one chat share; yours to
// delete, not to write. Hidden while empty; a change by any of them loads it again
type Fact = { key: string; value: string; by: string; at: number; ws?: string }
function TaskFacts({ bot, thread, alone, title, onErr, undo }: { bot: string; thread: string; alone: boolean /* no workspace on it now: only then Clear */; title: string; onErr: (e: string) => void; undo?: (text: string, back: () => unknown) => void }) {
  const [r, setR] = useState<{ version: number; keys: Fact[]; until?: number /* A335: no workspace on it: the day it goes, unless its bot reads it */ }>()
  const all = (op: 'clear' | 'unclear') => api.call('shared', { scope: 'task', task: { bot, thread }, op })
  useEffect(() => {
    const get = () => void api.call<{ version: number; keys: Fact[]; until?: number }>('shared', { scope: 'task', task: { bot, thread }, op: 'list' }).then(setR, (e: Error) => (setR(undefined), console.warn(`task facts: ${e.message}`)))
    get()
    return api.on(m => void (m.ev === 'shared' && m.ws === `~${bot}~${thread}` && get()))
  }, [bot, thread, alone])
  if (!r?.keys.length) return null
  return (
    <section className="bot-work-facts" aria-label={`Shared facts of ${title}`}>
      <h3 className="small" title="What its workspaces of this task share with laki_shared: each key, who set it and when">Shared facts · {title}</h3>
      {alone && r.until && (
        <p className="muted small">
          No workspace is on this task: kept until {new Date(r.until).toLocaleDateString([], { month: 'short', day: 'numeric' })}, longer if its bot reads it{' '}
          <button type="button" className="link small" onClick={() => (onErr(''), void all('clear').then(() => undo?.(`Facts of ${title} cleared`, () => all('unclear').catch(fail(onErr))), fail(onErr)))}>
            Clear
          </button>
        </p>
      )}
      {r.keys.map(k => (
        <div key={k.key} className="bot-work-row small" title={k.value.slice(0, 2000)}>
          <span className="mono">{k.key}</span>
          <span className="bot-work-fact">{plainLine(k.value, 200)}</span>
          <span className="muted">{k.by}{k.ws ? ` in ${k.ws}` : ''} · {ago(k.at)}</span>
          <IconButton icon="trash" title={`Delete ${k.key}`} onClick={() => (onErr(''), void api.call('shared', { scope: 'task', task: { bot, thread }, op: 'rm', key: k.key }).catch(fail(onErr)))} />
        </div>
      ))}
    </section>
  )
}

// Activity: what it did on its own (a wake-up, a check-in, a routine, another bot, Telegram; never your own word: the
// chat has those), by day, newest first (botActs); a click opens the workspace, a merge's its PR; an archive's Restore
// while the workspace is still archived
const DID: Record<BotAct['kind'], string> = { tab: 'Closed its helper', merge: 'Merged', ship: 'Shipped', archive: 'Archived', relay: 'Passed your words to', send: 'Messaged', message: 'Messaged', routine: 'Routine:', file: 'File:', 'vault-http': 'Request:', task: 'Task:', answer: 'Answered', run: 'Went on in the background:' }
// U32: a command's output (botProcOut: masked, the last 32 KB), read every 2 s while it works; its end in sight unless you
// scrolled up
// U37: what goes on in the background while its chat is still: its agents and shells at work or asking (a click opens the tab; U45: an agent's Stop beside it), its
// commands (a click: its output), its tasks that wait (a click: Tasks; ✓ marks it done). Only what waits on you has the
// waiting color. From the view alone; nothing of it: nothing drawn. Folded to its line, kept on this Mac
const LIVE_OPEN = 'laki.botLive'
function BotLiveStrip({ b, view, thread, onTasks, onErr }: { b: BotView; view: View; thread?: string; onTasks?: () => void; onErr: (e: string) => void }) {
  const [open, setOpen] = useState<boolean>(() => kept(LIVE_OPEN, true))
  const [log, setLog] = useState('')
  const [card, answer] = useAskPop(view.tabs, api.call, t => openExternal(wsLink(t.workspace, t.id)), fail(onErr)) // U48: one that asks, answered over its row
  const items = botLiveWork(b, view, thread)
  if (!items.length) return <>{card}</>
  const n = (s: LiveItem['status']) => items.filter(x => x.status === s).length
  const [waits, works, held] = [n('waiting'), n('running'), n('held')]
  const done = (id?: string) => void (onErr(''), api.call('botSet', { id: b.id, tasks: b.tasks!.map(t => (t.id === id ? { ...t, state: 'done' } : t)) }).catch(fail(onErr)))
  const mark = (s: LiveItem['status']) => (s === 'held' ? <Icon name="clock" size={11} /> : <Glyph s={s} />)
  const from = Math.min(...items.map(x => x.since ?? Infinity))
  const proc = b.procs?.find(p => `p:${p.pid}:${p.at}` === log)
  const what = (x: LiveItem) => (
    <>
      {mark(x.status)}
      <span className="bot-live-name">{x.kind === 'task' ? plainLine(x.name, 60) : x.name}</span>
      {x.wsName && <span className="bot-live-ws muted">{x.wsName}</span>}
      {x.since && <Elapsed since={x.since} />}
      {x.context !== undefined && <span className="bot-live-ws muted" data-tone={level(x.context) === 'low' ? undefined : 'waiting'}>context {x.context}%</span>}
      <span className="bot-live-last muted">{[x.out && 'signed out', x.kind === 'task' && (x.quiet ? 'its agent isn’t at work now' : x.on ? `waits on ${WAIT_ON[x.on]}` : 'waits'), x.last && plainLine(x.last, 90)].filter(Boolean).join(': ')}</span>
    </>
  )
  return (
    <section className="bot-live" data-tone={waits ? 'waiting' : works ? 'running' : 'held'} aria-label="In the background">
      <button type="button" className="bot-live-head" aria-expanded={open} onClick={() => (setOpen(!open), keep(LIVE_OPEN, !open))}>
        {mark(waits ? 'waiting' : works ? 'running' : 'held')}
        {[waits && `${waits} waiting for you`, works && `${works} working in the background`, held && `${held} task${held > 1 ? 's' : ''} waiting${items.some(x => x.status === 'held' && !x.on) ? '' /* one doesn't say on what */ : ', not on you'}`].filter(Boolean).join(' · ')}
        {from < Infinity && <Elapsed since={from} />}
        <Icon name="chevron" size={10} />
      </button>
      <div className="bot-live-fold" data-shut={open ? undefined : ''} inert={!open}>
        <div className="bot-live-items">
          {items.map(x =>
            x.kind === 'task' ? (
              <div key={x.key} className="bot-live-task">
                <button type="button" className="bot-live-item" data-tip={`${x.name}: open Tasks`} onClick={onTasks}>{what(x)}</button>
                <IconButton icon="check" title="Mark done" onClick={() => done(x.task)} />
              </div>
            ) : x.kind === 'tab' ? (
              <div key={x.key} className="bot-live-task">
                <button type="button" className="bot-live-item" data-tip={x.status === 'waiting' && !x.out ? 'Answer it here' : 'Open its tab'} onMouseDown={e => e.preventDefault() /* the box keeps the focus */} onClick={e => (t => t && answer(t, e.currentTarget))(view.tabs.find(t => t.id === x.tab)) || openExternal(wsLink(x.ws!, x.tab))}>{what(x)}</button>
                {x.out === 'out' && <button type="button" className="link" onClick={() => void (onErr(''), api.call('signIn', { tab: x.tab!, act: 'open' }).catch(fail(onErr)))}>Sign in</button>}
                {!x.out && view.tabs.find(t => t.id === x.tab)?.kind === 'agent' && <IconButton icon="stop" title="Stop its turn" onClick={() => void (onErr(''), api.call('stopAll', { tab: x.tab }).catch(fail(onErr)))} />}
              </div>
            ) : (
              <div key={x.key} className="bot-live-task">
                <button type="button" className="bot-live-item" data-tip={x.name} aria-expanded={log === x.key} onClick={() => setLog(log === x.key ? '' : x.key)}>{what(x)}</button>
                {(p => p && p.exit === undefined && <IconButton icon="stop" title="Stop it" onClick={() => void (onErr(''), api.call('botProcStop', { id: b.id, pid: p.pid }).catch(fail(onErr)))} />)(b.procs?.find(p => `p:${p.pid}:${p.at}` === x.key)) /* U83: a running command, as Activity's Stop */}
              </div>
            ),
          )}
        </div>
      </div>
      {open && proc && <BotProcLog bot={b.id} p={proc} />}
      {card}
    </section>
  )
}
// A42: the tabs it waits on together: each done or not, till when, and its one wake now
function BotJoins({ b, view, thread, onErr }: { b: BotView; view: View; thread?: string; onErr: (e: string) => void }) {
  const list = b.joins?.filter(j => j.thread === thread)
  return list?.map(j => (
    <div key={j.id} className="bot-held bot-join small" role="status">
      <span className="bot-join-tabs">
        Waits for {j.done.length + (j.lost?.length ?? 0)} of {j.tabs.length + (j.also?.length ?? 0)}
        {j.tabs.map(t => {
          const s = j.done.includes(t.id) ? 'done' : j.lost?.includes(t.id) ? 'stopped' : 'not done yet'
          const name = `${t.agent} in ${(w => (w ? wsShown(w) : t.ws))(view.workspaces.find(w => w.id === t.ws))}`
          return (
            <button key={t.id} type="button" className="link" data-s={s} data-tip={`${name}: ${s}`} aria-label={`${name}: ${s}`} onClick={() => openExternal(wsLink(t.ws, t.id))}>
              {s === 'done' ? '✓' : s === 'stopped' ? '✕' : '◌'} {t.name}
            </button>
          )
        })}
        {j.also?.map(x => <span key={x.id}>{j.done.includes(x.id) ? '✓' : j.lost?.includes(x.id) ? '✕' : '◌'} {x.name.replace(/^your /, '')}</span>)}
      </span>
      <span className="muted">till {dayClock(j.by)}</span>
      <button type="button" className="link" data-tip="Its wake-up now, with what is done" onClick={() => (onErr(''), api.call('botShowNow', { id: b.id, join: j.id }).catch(fail(onErr)))}>
        Wake now
      </button>
    </div>
  ))
}
function BotProcLog({ bot, p }: { bot: string; p: NonNullable<BotView['procs']>[number] }) {
  const [log, setLog] = useState<BotProcOut>()
  const [err, setErr] = useState('')
  const box = useRef<HTMLPreElement>(null)
  const atEnd = useRef(true)
  const works = p.exit === undefined
  useEffect(() => {
    if (!bridge) return
    let on = true
    const read = () => api.call<BotProcOut>('botProcOut', { id: bot, pid: p.pid }).then(r => on && (setErr(''), setLog(r)), (e: Error) => on && setErr(e.message))
    void read()
    const t = works ? setInterval(read, 2000) : undefined
    return () => ((on = false), clearInterval(t))
  }, [bot, p.pid, works])
  useLayoutEffect(() => void (box.current && atEnd.current && (box.current.scrollTop = box.current.scrollHeight)), [log?.out])
  if (!bridge) return <p className="muted small">What it printed shows in Laki on your Mac.</p>
  if (!log) return err ? <div className="ai-err">{err}</div> : null
  return (
    <div className="bot-proc-log">
      <div className="bot-work-row muted small">
        <span className="bot-proc-cmd" data-tip={log.cwd}>{log.cwd}</span>
        <button className="small" disabled={!log.out} onClick={() => void navigator.clipboard.writeText(log.out).catch(fail(setErr))}>
          Copy
        </button>
      </div>
      <pre ref={box} tabIndex={0} aria-label={`Output of ${p.cmd}`} onScroll={e => (x => (atEnd.current = x.scrollHeight - x.scrollTop - x.clientHeight < 8))(e.currentTarget)}>
        {log.out || (log.adopted ? 'Started before Laki restarted: its output isn’t kept.' : works ? 'No output yet.' : 'No output.')}
      </pre>
      {err && <div className="ai-err">{err}</div>}
    </div>
  )
}
// its commands in the background (laki_bot_run background): at work first, each with its pid, Log and Stop; the last ended
function BotProcs({ b }: { b: BotView }) {
  const [err, setErr] = useState('')
  const [log, setLog] = useState('') // the one whose output is open
  if (!b.procs?.length) return null
  const list = [...b.procs].sort((x, y) => Number(x.exit !== undefined) - Number(y.exit !== undefined) || y.at - x.at)
  return (
    <section className="bot-procs" aria-label="Commands">
      <h4 className="muted small">Commands</h4>
      {list.map(p => (k => (
        <Fragment key={k}>
        <div className="bot-work-row">
          <span className="muted small">{short(p.at)}</span>
          <code className="bot-proc-cmd" data-tip={p.cmd}>{p.cmd}</code>
          <span className="muted small">pid {p.pid}</span>
          <button className="small" aria-expanded={log === k} onClick={() => setLog(log === k ? '' : k)}>
            Log
          </button>
          {p.exit === undefined ? (
            <button className="small" onClick={() => (setErr(''), api.call('botProcStop', { id: b.id, pid: p.pid }).catch(fail(setErr)))}>
              Stop
            </button>
          ) : (
            <span className="muted small">{p.exit === 'stopped' ? 'stopped' : `exit ${p.exit}`}</span>
          )}
        </div>
        {log === k && <BotProcLog bot={b.id} p={p} />}
        </Fragment>
      ))(`${p.pid}-${p.at}`))}
      {err && <div className="ai-err">{err}</div>}
    </section>
  )
}
function BotActivity({ b, view }: { b: BotView; view: View }) {
  const [acts, setActs] = useState<BotAct[]>()
  const [turn, setTurn] = useState<number>() // F45: the turn open (its record)
  const [more, setMore] = useState(false)
  const [err, setErr] = useState('')
  const [chip, setChip] = useState<ActChip>('All') // U82: the loaded ones by kind
  const load = (before?: number) =>
    api.call<{ acts: BotAct[]; more: boolean }>('botActs', { id: b.id, ...(before && { before }) }).then(r => (setActs(a => (before ? [...(a ?? []), ...r.acts] : r.acts)), setMore(r.more)), fail(setErr))
  useEffect(() => void load(), [b.id, b.actsToday])
  if (!acts) return err ? <div className="ai-err">{err}</div> : <div className="bot-work bot-acts"><BotProcs b={b} /></div>
  if (!acts.length)
    return (
      <div className="bot-work bot-acts">
        <BotProcs b={b} />
        <p className="muted bot-work-none">Nothing done on its own yet.</p>
      </div>
    )
  const day = (t: number) => (new Date(t).toDateString() === new Date().toDateString() ? 'Today' : new Date(t).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }))
  const shown = acts.filter(a => actIn(chip, a.kind))
  const days = [...new Set(shown.map(a => day(a.at)))]
  const restore = (id: string) => (setErr(''), api.call('wsRestore', { id }).catch(fail(setErr)))
  return (
    <div className="bot-work bot-acts">
      <BotProcs b={b} />
      <div className="bot-act-chips" role="group" aria-label="Show">
        {ACT_CHIPS.map(c => (
          <button key={c} type="button" className={`bot-act-chip small ${chip === c ? 'on' : ''}`} aria-pressed={chip === c} onClick={() => setChip(c)}>
            {c}
          </button>
        ))}
      </div>
      {!shown.length && <p className="muted bot-work-none">None of these in what's loaded.</p>}
      {days.map(d => (
        <section key={d} aria-label={d}>
          <h4 className="muted small">{d}</h4>
          {shown
            .filter(a => day(a.at) === d)
            .map((a, i) => {
              const w = view.workspaces.find(x => x.id === a.ws)
              const pr = a.kind === 'merge' ? w?.pr?.url : undefined
              return (
                <div key={`${a.at}-${i}`} className="bot-work-row">
                  <button className="bot-work-open" disabled={!w} onClick={() => openExternal(pr ?? wsLink(a.ws!, a.tab && view.tabs.some(t => t.id === a.tab) ? a.tab : undefined))}>{/* U82: the agent tab it knows, while it's there */}
                    <span className="muted small">{clock(a.at)}</span>
                    <span>
                      {DID[a.kind]} <b>{a.label}</b>
                      {a.auto && <span className="muted small"> (never ask)</span>}
                    </span>
                    <span className="grow" />
                    <span className="muted small">{a.origin}</span>
                  </button>
                  {a.kind === 'tab' && w?.closed?.some(c => c.at === a.closed) && (
                    <button className="small" onClick={() => void (setErr(''), api.call('tabReopen', { ws: w.id, index: w.closed!.findIndex(c => c.at === a.closed) }).catch(fail(setErr)))}>
                      Reopen
                    </button>
                  )}
                  {a.kind === 'answer' && a.tab && view.tabs.some(t => t.id === a.tab) && (
                    // A67: its question back in the tab's box, for you to answer otherwise
                    <button className="small" data-tip="Put its question in the tab's box, to answer it yourself" onClick={() => void (setErr(''), api.call('tabDraft', { tab: a.tab, text: `About your question${a.q ? ` "${a.q}"` : ''}: ${b.name} picked ${a.label.replace(/^[^:]*: /, '')}. My answer instead: ` }).then(() => openExternal(wsLink(a.ws!, a.tab))).catch(fail(setErr)))}>
                      Change
                    </button>
                  )}
                  {a.undo && hasCap(view, 'bot.fileUndo') && (
                    <button className="small" data-tip="The old file back, if nobody changed this one since" onClick={() => void (setErr(''), api.call('botFileUndo', { id: b.id, at: a.at }).then(() => load(), fail(setErr)))}>
                      Undo
                    </button>
                  )}
                  {a.kind === 'archive' && w?.archived && (
                    <button className="small" onClick={() => void restore(w.id)}>
                      Restore
                    </button>
                  )}
                  {a.turn && Date.now() - a.turn < 7 * 86_400_000 && (
                    <button className="small" data-tip="What it saw on that turn, each tool's result, its decision" onClick={() => setTurn(a.turn)}>
                      Open turn
                    </button>
                  )}
                </div>
              )
            })}
        </section>
      ))}
      {more && (
        <button className="small" onClick={() => void load(acts.at(-1)!.at)}>
          Show more
        </button>
      )}
      {err && <div className="ai-err">{err}</div>}
      {turn && <BotTurnView bot={b.id} at={turn} onClose={() => setTurn(undefined)} />}
    </div>
  )
}

const BotOlder = lazy(() => import('./BotOlder')) // A192
// F9: its chat and, beside it, the thread you opened (a message's Start a thread, its chip, the bar's Threads): a chat of
// its own under a head (its title: a click renames it; Close thread or Open again; ×); a narrow window: over the chat,
// ‹ back to it. Its memory, tasks, vault and limits are the bot's; one of its chats at work at a time (the daemon's)
function BotChats({ b, view, inserts, open, setOpen, onVault, onPage, onTasks }: { inserts?: Inserts; b: BotView; view: View; open?: string; setOpen: (id?: string) => void; onVault: (value: string) => void; onPage?: (p: string) => void; onTasks?: () => void }) {
  const th = b.threads?.find(t => t.id === open)
  const [err, setErr] = useState('')
  const op = (o: object) => (setErr(''), api.call<BotThread>('botThread', { id: b.id, thread: th?.id, ...o }).catch(fail(setErr)))
  const start = (m: AiMsg) => api.call<BotThread>('botThread', { id: b.id, op: 'new', from: m.at, title: m.text.split('\n').find(l => l.trim())?.replace(/^[#>*\s-]+/, '').replace(/^(.{40,56}?)[\s,.;:].*$/, '$1…'), quote: m.text }).then(t => setOpen(t.id))
  const main = <BotChat b={b} view={view} inserts={inserts} onVault={onVault} onThread={setOpen} onStart={start} onPage={onPage} onTasks={onTasks} />
  if (!th) return !open ? main : <>{main}<Suspense fallback={null}><BotOlder b={b} of={open} open={setOpen} /></Suspense></> // A192: read only
  const rename = () => void askText('Rename the thread', { value: th.title, ok: 'Rename' }).then(title => void (title?.trim() && op({ op: 'rename', title })))
  return (
    <div className="bot-split">
      <div className="bot-split-main">{main}</div>
      <aside className="bot-side" aria-label={`Thread: ${th.title}`}>
        <div className="bot-side-head">
          <IconButton icon="chevronLeft" title="Back to the chat" className="bot-side-back" onClick={() => setOpen(undefined)} />
          <Icon name="messages" size={13} />
          <button type="button" className="link bot-side-title" data-tip="Rename it" onClick={rename}>
            {th.title}
          </button>
          <span className="grow" />
          {th.archived ? (
            <button type="button" className="small" onClick={() => void op({ op: 'open' })}>
              Open again
            </button>
          ) : (
            <button type="button" className="link small" data-tip="Closed, it's kept: the bar's Threads opens it again" onClick={() => void op({ op: 'close' }).then(t => t && setOpen(undefined))}>
              Close thread
            </button>
          )}
          <IconButton icon="x" title="Hide it (it stays open)" onClick={() => setOpen(undefined)} />
        </div>
        {err && <div className="ai-err">{err}</div>}
        <BotChat key={th.id} b={b} view={view} inserts={inserts} onVault={onVault} thread={th} onPage={onPage} onTasks={onTasks} />
      </aside>
    </div>
  )
}

// the open questions whose card's buttons are off the screen now (scrolled away, or not drawn): what the bar over the box
// docks. One not looked at yet isn't in it, so a new card never flashes a bar; chat: looked at again as its messages change
function useAwayAsks(ids: string[], chat: AiMsg[] | undefined): ReadonlySet<string> {
  const [away, setAway] = useState<ReadonlySet<string>>(new Set())
  const key = ids.join(' ')
  useEffect(() => {
    if (!key) return
    const at = new Map<Element, string>()
    const put = (id: string, off: boolean) => setAway(s => (s.has(id) === off ? s : new Set(off ? [...s, id] : [...s].filter(x => x !== id))))
    const io = new IntersectionObserver(es => es.forEach(e => put(at.get(e.target)!, e.intersectionRatio < 0.9)), { threshold: [0, 0.9, 1] })
    for (const id of key.split(' ')) {
      const card = document.querySelector(`.ai-thread [data-ask="${CSS.escape(id)}"]`)
      const el = card?.querySelector('.ask-many > button') ?? card?.querySelector('.ai-options') // several questions': its Submit
      if (el) at.set(el, id), io.observe(el)
      else put(id, true)
    }
    return () => io.disconnect()
  }, [key, chat])
  return away
}

// A9: its suggestions (laki_bot_suggest), quiet under its questions: folded to a line, each with why, Start (a task of
// its, and it's asked to start it) and Dismiss (not again for 30 days; Undo for a few seconds). Never a notice
function BotSuggestions({ b }: { b: BotView }) {
  const [open, setOpen] = useState(false)
  const [undo, setUndo] = useState<{ id: string; title: string }>()
  const [err, setErr] = useState('')
  useEffect(() => {
    if (!undo) return
    const t = setTimeout(() => setUndo(undefined), 8000)
    return () => clearTimeout(t)
  }, [undo])
  const [busy, setBusy] = useState<string>() // a card's call in flight: its buttons off
  const act = (id: string, a: 'start' | 'dismiss' | 'undo') => (setErr(''), setBusy(id), api.call('botSuggestion', { id: b.id, suggestion: id, act: a }).finally(() => setBusy(undefined)))
  const list = b.suggestions ?? []
  if (!list.length && !undo) return null
  return (
    <div className="bot-sugs" role="region" aria-label={`${b.name}'s suggestions`}>
      {!!list.length && (
        <button type="button" className="bot-sugs-head" aria-expanded={open} onClick={() => setOpen(o => !o)}>
          <Icon name={open ? 'chevron' : 'chevronRight'} size={10} />
          {list.length} suggestion{list.length === 1 ? '' : 's'}
          {!open && <span className="muted"> · {list[0].title}</span>}
        </button>
      )}
      {open &&
        list.map(s => (
          <div key={s.id} className="bot-sug">
            <span className="grow">
              <b>{s.title}</b>
              <span className="muted small">
                {s.why}
                {fromOutside(s.from) && <span className="bot-sug-from"> · {fromWords(s.from!)}</span>}
              </span>
            </span>
            <button type="button" className="primary" disabled={busy === s.id} onClick={() => void act(s.id, 'start').catch(fail(setErr))}>
              Start
            </button>
            <button type="button" disabled={busy === s.id} onClick={() => void act(s.id, 'dismiss').then(() => setUndo({ id: s.id, title: s.title }), fail(setErr))}>
              Dismiss
            </button>
          </div>
        ))}
      {undo && (
        <div className="bot-sug-undo muted small" role="status">
          Dismissed “{undo.title}” for 30 days.
          <button type="button" className="link" disabled={busy === undo.id} onClick={() => void act(undo.id, 'undo').then(() => setUndo(undefined), fail(setErr))}>
            Undo
          </button>
        </div>
      )}
      {err && <div className="ai-err">{err}</div>}
    </div>
  )
}
// W5: Tidy memory's plan (its routine: botWork.ts botTidy), a card for your Yes: dropped lines struck through, each
// merge its lines and the one they become; Yes applies it whole, No leaves its memory as it is
function BotTidy({ b }: { b: BotView }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const t = b.tidy
  if (!t) return null
  const text = (id: string) => b.memory?.find(m => m.id === id)?.text ?? id
  const answer = (yes: boolean) => (setErr(''), setBusy(true), api.call('botTidyAnswer', { id: b.id, yes }).catch(fail(setErr)).finally(() => setBusy(false)))
  return (
    <div className="bot-tidy" role="region" aria-label={`${b.name}'s Tidy memory plan`}>
      <b>Tidy memory: {t.plan.merge.length} merged, {t.plan.drop.length} dropped</b>
      <ul>
        {t.plan.merge.map(([from, to]) => (
          <li key={from.join()}>
            {from.map(id => <del key={id}>{text(id)}</del>)}
            <ins>{to}</ins>
          </li>
        ))}
        {t.plan.drop.map(id => (
          <li key={id}>
            <del>{text(id)}</del>
          </li>
        ))}
      </ul>
      <div className="row">
        <button type="button" className="primary" disabled={busy} onClick={() => void answer(true)}>
          Yes, tidy it
        </button>
        <button type="button" disabled={busy} onClick={() => void answer(false)}>
          No
        </button>
      </div>
      {err && <div className="ai-err">{err}</div>}
    </div>
  )
}
// A113: how a workspace a room's bot started stands now, in a word
const roomWs = (view: View, id: string) => (l => (view.workspaces.find(w => w.id === id)?.archived ? 'archived' : l.some(t => t.status === 'waiting') ? 'needs you' : l.some(t => t.status === 'running') ? 'working' : 'idle'))(view.tabs.filter(t => t.workspace === id && t.kind === 'agent'))
// X11: a group's Room: its messages (yours, each bot's under its name, Laki's), each member's topics and the fallback,
// and a composer that shows who a message goes to as you type (shared/roomRoute.ts, as the daemon routes it)
function BotRoomView({ group, view, onClose }: { group: string; view: View; onClose: () => void }) {
  const room = view.botRooms?.find(r => r.group === group)
  const ms = (view.bots ?? []).filter(b => b.group === group && !b.off)
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const route = text.trim() ? routeRoom(text, ms.map(b => ({ id: b.id, name: b.name, topics: room?.topics?.[b.id] })), room?.fallback) : undefined
  const names = (ids: string[]) => ids.map(id => ms.find(b => b.id === id)?.name ?? id).join(', ')
  // U149: a bot's new message here, by its name, not read out whole
  const last = room?.msgs?.at(-1)
  const at = useRef(last?.id)
  useEffect(() => {
    if (last && last.id !== at.current && last.who !== 'you' && last.who !== 'laki') chatHeard({ kind: 'answer', who: last.name ?? last.who })
    at.current = last?.id
  }, [last?.id])
  const set = (p: Record<string, unknown>) => void api.call('botRoomSet', { group, ...p }).catch(fail(setErr))
  const send = () =>
    route && !('needMention' in route) && (setErr(''), setBusy(true), api.call('botRoomSay', { group, text }).then(() => setText(''), fail(setErr)).finally(() => setBusy(false)))
  return (
    <Modal title={`${group}: room`} wide onClose={onClose}>
      <div className="bot-room">
        <SayRegion />
        <div className="bot-room-msgs" role="region" aria-label={`${group}'s room`}>
          {!room?.msgs?.length && <p className="muted small">Write once: @Name or @everyone picks who answers, else each bot's topics below.</p>}
          {(room?.msgs ?? []).map(m => (
            <div key={m.id} className={`bot-room-msg ${m.who === 'you' ? 'you' : m.who === 'laki' ? 'laki' : ''}`}>
              <b>{m.who === 'you' ? 'You' : m.who === 'laki' ? 'Laki' : (m.name ?? m.who)}</b>
              {m.to && <span className="muted small"> → {names(m.to)}</span>}
              {m.result && <span className="tag">Result</span>}
              {m.who === 'you' || m.who === 'laki' ? <div className="bot-room-text">{m.text}</div> : <Markdown src={m.text} />}
              {m.ws?.map(id => (w => w && (
                <button key={id} type="button" className="small" data-tip="Open it" onClick={() => openExternal(wsLink(id))}>
                  {wsName(w)}{!m.result && ` · ${roomWs(view, id)}`}
                </button>
              ))(view.workspaces.find(w => w.id === id)))}
              {m.again && hasCap(view, 'room.again') && (
                <button type="button" className="small" onClick={() => void api.call('botRoomAgain', { group, id: m.id }).catch(fail(setErr))}>
                  Ask again
                </button>
              )}
            </div>
          ))}
        </div>
        {!!room?.answering?.length && (
          <div className="row small" role="status">
            <span className="grow muted">{names(room.answering)} {room.answering.length === 1 ? 'is' : 'are'} answering…</span>
            {hasCap(view, 'room.stop') && (
              <button type="button" className="ai-stop" data-tip="They stop, and nothing is handed on" onClick={() => void api.call('botRoomStop', { group }).catch(fail(setErr))}>
                <Icon name="stop" size={10} /> Stop
              </button>
            )}
          </div>
        )}
        <details className="bot-room-topics">
          <summary className="small">Topics and fallback</summary>
          {ms.map(b => (
            <label key={b.id} className="row small">
              <span className="bot-room-who">{b.name}</span>
              <input defaultValue={(room?.topics?.[b.id] ?? []).join(', ')} placeholder="pr, review, tests" aria-label={`${b.name}'s topics`} onBlur={e => set({ topics: { ...Object.fromEntries(ms.map(x => [x.id, room?.topics?.[x.id] ?? []])), [b.id]: e.target.value } })} />
            </label>
          ))}
          <label className="row small">
            <span className="bot-room-who">Fallback</span>
            <select value={room?.fallback ?? ''} aria-label="Fallback" onChange={e => set({ fallback: e.target.value || null })}>
              <option value="">None: name a bot</option>
              {ms.map(b => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
        </details>
        <div className="bot-room-to small" role="status">
          {!route ? '' : 'needMention' in route ? <span className="warn">Name a bot with @{route.why === 'tie' ? ': more than one topic matches' : ''}</span> : `To ${route.everyone ? 'everyone' : names(route.to)}${route.why === 'topic' ? ' (its topic)' : route.why === 'fallback' ? ' (the fallback)' : ''}`}
        </div>
        <div className="row">
          <textarea className="grow" rows={2} value={text} placeholder="Write to the room…" aria-label="Message" onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), send())} />
          <button type="button" className="primary" disabled={busy || !route || 'needMention' in route} onClick={send}>
            Send
          </button>
        </div>
        {err && <div className="ai-err">{err}</div>}
      </div>
    </Modal>
  )
}
// A10: its standing goal over the message box (botSystem gives it every turn): Edit in place, ⏎ saves, empty clears it
function BotGoal({ b, onErr }: { b: BotView; onErr: (e: string) => void }) {
  const [edit, setEdit] = useState<string>()
  const save = (goal: string) => api.call('botSet', { id: b.id, goal }).then(() => setEdit(undefined), fail(onErr))
  return (
    <div className="bot-goal">
      <span className="muted">Goal</span>
      {edit === undefined ? (
        <>
          <span className="grow">{b.goal}</span>
          <button type="button" className="ghost small" onClick={() => setEdit(b.goal ?? '')}>
            Edit
          </button>
        </>
      ) : (
        <input className="grow" autoFocus value={edit} maxLength={BOT_GOAL_MAX} aria-label="Its goal" onChange={e => setEdit(e.target.value)} onKeyDown={e => (e.key === 'Enter' ? (e.preventDefault(), void save(edit)) : e.key === 'Escape' && (e.stopPropagation(), (e.currentTarget.dataset.esc = '1'), setEdit(undefined)))} onBlur={e => e.currentTarget.dataset.esc || void save(edit)} />
      )}
    </div>
  )
}
// A107: what this chat works on: how much is checked, open it, ✕ clears it (the bot keeps it over a fresh chat)
function BotFocusLine({ b, f, thread, onErr }: { b: BotView; f: BotFocus; thread?: string; onErr: (e: string) => void }) {
  const [project, slug] = f.ref.split('/')
  const url = f.kind === 'spec' ? specLink({ project, kind: 'spec', slug }) : f.kind === 'workspace' ? wsLink(f.ref) : /^https?:/.test(f.ref) ? f.ref : undefined
  const open = f.kind === 'file' ? () => void bridge?.openFile?.(f.ref, f.ref.replace(/\/[^/]*$/, '')) : url && (() => openExternal(url))
  return (
    <div className="bot-goal">
      <span className="muted">Working on</span>
      <span className="grow" data-tip={[f.ref, ...f.items.map(i => `${i.state === 'done' ? '✓' : i.state === 'missing' ? '✗' : '○'} ${i.text}`)].join('\n')}>{f.title}</span>
      {!!f.items.length && <span className="muted">{`${focusDone(f)} of ${f.items.length}`}</span>}
      {open && (
        <button type="button" className="ghost small" onClick={open}>
          Open
        </button>
      )}
      <IconButton icon="x" title="Clear what it works on" onClick={() => void api.call('botThread', { id: b.id, op: 'unfocus', ...(thread && { thread }) }).catch(fail(onErr))} />
    </div>
  )
}
const onFront = (f: () => void) => (window.addEventListener('focus', f), window.addEventListener('blur', f), () => (window.removeEventListener('focus', f), window.removeEventListener('blur', f)))
function BotChat({ b, view, inserts, onVault, thread, onThread, onStart, onPage, onTasks }: { inserts?: Inserts; b: BotView; view: View; onVault: (value: string) => void; thread?: BotThread; onThread?: (id: string) => void; onStart?: (m: AiMsg) => Promise<unknown>; onPage?: (p: string) => void; onTasks?: () => void }) {
  const chat = `bot:${b.id}${thread ? `:${thread.id}` : ''}`
  const lift = useToastLift()
  const [d, setD] = useState<ChatData>()
  const [err, setErr] = useState('')
  const [text, setText, images, setImages] = useDraft(chat)
  const threadEl = useRef<HTMLDivElement>(null)
  const [saving, setSaving] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => followChat(chat, r => setD({ chat: r.chat, busy: r.busy, queue: r.queue, earlier: r.earlier }), fail(setErr), { who: b.name, el: threadEl }).off, [chat])
  // the thread to its very end (scrollIntoView stopped short of its bottom padding), and kept there while what's drawn
  // late grows it (a page's card, a picture, a long answer's markdown), unless you've scrolled up
  const stuck = useRef(true)
  const down = () => void (el => el && (el.scrollTop = el.scrollHeight))(end.current?.closest<HTMLElement>('.ai-thread'))
  const last = d ? chatLast(d.chat) : ''
  const lastNow = useRef(last)
  lastNow.current = last
  useEffect(() => {
    const top = d && chatBack(chat, last) // U172: as you left it
    if (top === undefined) return void ((stuck.current = true), down())
    stuck.current = false
    const to = () => (el => el && (el.scrollTop = top))(end.current?.closest<HTMLElement>('.ai-thread'))
    to(), requestAnimationFrame(to)
  }, [d?.chat.length, d?.busy, chat])
  const composer = useRef<HTMLDivElement>(null)
  const boxRef = useCallback((el: HTMLDivElement | null) => (lift(el), void (composer.current = el)), [lift])
  useCaretBack(chat, composer)
  useEffect(() => {
    const el = end.current?.closest<HTMLElement>('.ai-thread')
    const col = end.current?.parentElement
    if (!el || !col) return
    // only a scroll up lets go (a late picture grows it under a scroll of ours: not you leaving the end); at the end again: held
    let top = el.scrollTop
    const onScroll = () => {
      if (el.scrollTop < top - 1) stuck.current = false
      else if (el.scrollHeight - el.scrollTop - el.clientHeight < 32) stuck.current = true
      top = el.scrollTop
      if (lastNow.current) chatLeft(chat, lastNow.current, stuck.current ? undefined : top)
    }
    const ro = new ResizeObserver(() => void (stuck.current && down()))
    el.addEventListener('scroll', onScroll, { passive: true })
    ro.observe(col)
    ro.observe(el)
    return () => (el.removeEventListener('scroll', onScroll), ro.disconnect())
  }, [chat])
  // read here, with the window in front: its unread dot goes. What came while you were elsewhere (another bot, another
  // app) starts under a New line, there till you write in it or leave the chat; one longer than the view opens at that line
  const [newAt, setNewAt] = useState<number>()
  const front = useSyncExternalStore(onFront, () => document.hasFocus())
  const here = useRef(false)
  useEffect(() => {
    if (!front || thread) return void (here.current = false)
    if (b.unread) {
      if (!here.current) setNewAt(b.seen ?? 0)
      void api.call('botSet', { id: b.id, seen: Date.now() }).catch(fail(setErr))
    }
    here.current = true
  }, [front, b.unread, b.id])
  const newLine = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = newLine.current?.closest<HTMLElement>('.ai-thread')
    if (!el || el.getBoundingClientRect().top <= newLine.current!.getBoundingClientRect().top) return // in sight with the end
    stuck.current = false
    // its own thread alone: a scrollIntoView moves every box around it too, up to the window (U170). Rects are zoomed (the
    // page's ⌘±), scrollTop isn't; its scroll-margin keeps it under the thread's fade
    el.scrollTop += (newLine.current!.getBoundingClientRect().top - el.getBoundingClientRect().top) / (el.currentCSSZoom || 1) - parseFloat(getComputedStyle(newLine.current!).scrollMarginTop)
  }, [newAt, !!d])
  const can = !b.off && !saving && (!!text.trim() || !!images.length)
  const mentions = useMemo(() => botMentionsOf(view, b), [view.workspaces, view.projects, view.bots, b.id, b.projects])
  const named = mentionsIn(text, mentions) // U14: the chips over the box
  const send = () => {
    if (!can) return
    setErr('')
    // F75: a command runs in Laki, never sent: its images stay in the box, and it comes back there if it can't run
    const cmd = hasCap(view, 'bot.slash') ? (c => (c && (!slashNew(c.cmd) || hasCap(view, 'bot.slash2')) ? c : undefined))(parseSlash(text)) : undefined
    if (cmd) {
      const no = slashNo(cmd, !!thread)
      if (no) return setErr(no)
      setText('')
      if (cmd.cmd === 'tasks') return onTasks?.()
      return void api.call('botSlash', { id: b.id, text, ...(thread && { thread: thread.id }) }).catch(e => (setErr(e.message), setText(had => had || text)))
    }
    const sent = { text, images }
    setNewAt(undefined)
    setText('')
    setImages([])
    // refused before it asked (off, its spend a day, Laki AI off): said here, and back in the box
    api.call('botAsk', { id: b.id, ...(thread && { thread: thread.id }), text: withBotMentions(sent.text, mentions), images: sent.images.map(i => i.path), queue: true }).catch(e => {
      if (!REFUSED.test(e.message)) return // it asked, and failed: the chat says so
      setErr(e.message)
      setText(sent.text)
      setImages(sent.images)
    })
  }
  const pick = (id: string, n: number, only?: string[], picks?: Picks) => (setErr(''), api.call('aiAnswer', { id, n, chat, only, picks }).catch(fail(setErr)))
  // F15: a laki-ui block's send button: its words as your next message here, or in the box to change first (U360: UiBlock shows it whole before either)
  const chatUi = useMemo<ChatUi>(() => ({
    send: text => void api.call('botAsk', { id: b.id, ...(thread && { thread: thread.id }), text, queue: true }).catch(fail(setErr)),
    fill: text => (setText(text), document.querySelector<HTMLTextAreaElement>('.ai-composer textarea')?.focus()),
    chat,
  }), [b.id, thread?.id, chat])
  const link = useMemo(() => linkWorkspaces(view.workspaces.filter(w => !w.archived).map(w => ({ id: w.id, name: wsName(w) }))), [view.workspaces])
  const open = useMemo(() => openAsks(d?.chat), [d?.chat])
  const groups = useMemo(() => (d ? turns(d.chat) : []), [d?.chat])
  const newFrom = newAt === undefined ? 0 : newFromOf(groups, newAt)
  // U10: its open questions docked over the composer, the newest first (a pager past one), so new lines never push them
  // up out of sight; gone as each is answered (here, on its card, or by a typed reply), and while its card's own buttons
  // are on screen: never the same choice twice
  const waiting = (d?.chat ?? []).filter(m => m.ask && askOpen(m) && open.has(m.ask.id)).reverse()
  const away = useAwayAsks(waiting.map(m => m.ask!.id), d?.chat)
  const asking = waiting.filter(m => away.has(m.ask!.id))
  const [page, setPage] = useState(0)
  const docked = asking[Math.min(page, asking.length - 1)]
  const toAsk = (id: string) => document.querySelector(`.ai-thread [data-ask="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'center', behavior: still() ? 'auto' : 'smooth' })
  // F9: the main chat's: a message's Start a thread (over it on hover) and its threads' chips (under it)
  // U19: your message's bar (Copy, Edit, Edit from here, Send again, Delete), Start a thread in it
  const edit = (t: string, imgs?: string[]) => (setText(t), setImages((imgs ?? []).map(path => ({ path }))))
  // K9: Remember this: a line of its memory, yours, from a message (its words, to edit first)
  const remember = (m: AiMsg) =>
    (m.role === 'ai' || m.role === 'user') && !m.laki && m.text?.trim() ? (
      <button type="button" className="link" onClick={() => void askText(`${b.name} remembers`, { text: 'A line of its memory, yours: it reads it in every turn.', value: plainLine(m.text, 300), multi: true, ok: 'Remember' }).then(t => void (t?.trim() && api.call('botSet', { id: b.id, memoryAdd: t.trim() }).then(() => setErr(''), fail(setErr))))}>
        Remember this
      </button>
    ) : undefined
  // L6: Save as quick prompt: your message as a chip over the box (its words, to edit first)
  const savePrompt = (m: AiMsg) =>
    m.role === 'user' && !m.laki && !m.from && m.text?.trim() && (b.prompts?.length ?? 0) < BOT_PROMPTS ? (
      <button type="button" className="link" onClick={() => void askText('Save as quick prompt', { text: 'A chip over its box sends it. Start with a label and a colon (Status: …) to name the chip.', value: m.text.trim().slice(0, 4000), multi: true, ok: 'Save' }).then(t => void (t?.trim() && api.call('botSet', { id: b.id, promptAdd: promptOf(t) }).then(() => setErr(''), fail(setErr))))}>
        Save as quick prompt
      </button>
    ) : undefined
  const mine = (m: AiMsg) => (x => (r => ({ ...x, act: chatActs({ m, chat, all: d?.chat ?? [], busy: !!d?.busy, edit, send: (t, imgs) => api.call('botAsk', { id: b.id, ...(thread && { thread: thread.id }), text: t, images: imgs, queue: true }), fail: fail(setErr), extra: x.act || r ? <span className="bot-msg-acts">{x.act}{r}{savePrompt(m)}</span> : undefined }) }))(remember(m)))(threadsOf(m))
  const threadsOf = (m: AiMsg): { act?: ReactNode; foot?: ReactNode } => {
    const lane = m.laki && m.lane ? (b.threads?.find(t => t.id === m.lane) ?? { id: m.lane, title: 'Its chat', archived: 1 }) : undefined // F16: a lane's line: its thread a click away; A192: gone: read only
    if (lane && onThread)
      return {
        foot: (
          <span className="bot-thread-chips">
            <button type="button" className={`bot-thread-chip${lane.archived ? ' off' : ''}`} onClick={() => onThread(lane.id)}>
              <Icon name="messages" size={11} />
              {lane.title}
            </button>
          </span>
        ),
      }
    if (m.role === 'user' && !m.laki && (m.withdrawn || m.seenByModel)) // U31: moved to another task
      return {
        foot: (
          <span className="bot-thread-chips">
            <span className="bot-thread-chip off" data-tip={m.seenByModel ? `${b.name} had read it along with your other words: it was told not to act on it` : m.contextReset ? `${b.name} had read it: its session here began again, with the rest of this chat` : `It isn't sent to ${b.name} again in this chat`}>
              {m.seenByModel ? 'Moved · already read' : m.contextReset ? 'Moved · session restarted' : 'Moved'}
            </span>
          </span>
        ),
      }
    if (!onStart || !onThread || !m.at || (m.role !== 'user' && m.role !== 'ai') || m.laki) return {}
    const ts = (b.threads ?? []).filter(t => t.from === m.at)
    return {
      act: (
        <button type="button" className="link" onClick={() => void onStart(m).catch(fail(setErr))}>
          Start a thread
        </button>
      ),
      foot: m.unsent || (m.route && m.route.to !== 'here') ? (
        <>
          {m.unsent && <Unsent b={b} m={m} />}
          <RouteChip b={b} m={m} view={view} onThread={onThread} />
        </>
      ) : ts.length ? (
        <span className="bot-thread-chips">
          {ts.map(t => (
            <button key={t.id} type="button" className={`bot-thread-chip${t.archived ? ' off' : ''}`} onClick={() => onThread(t.id)}>
              <Icon name="messages" size={11} />
              {`${t.lane ? '' : 'Thread: '}${t.title} · ${t.n ?? 0}`}
            </button>
          ))}
        </span>
      ) : undefined,
    }
  }
  // U161: the messages, drawn again as the chat, its bot or the view moves, never for a letter typed in the box
  const column = useMemo(() => groups.map((g, i) => [i > 0 && i === newFrom && <div key="new" ref={newLine} className="bot-new" role="separator">New</div>, Array.isArray(g) ? <Fragment key={i}><BotSteps list={g} live={!!d?.busy && i === groups.length - 1} view={view} path={[b.id]} chat={chat} />{onPage && <PageChips list={g} onPage={onPage} />}</Fragment> : <Message key={i} m={g} link={link} busy={!!d?.busy || (!!g.ask && !open.has(g.ask.id))} onPick={pick} stamp {...mine(g)} />]), [d, groups, open, newFrom, b, view, chat, link, thread?.id, onThread, onStart, onPage])
  // X18: a line that is only the path of one of its pages: a card, run at a click
  const lone = useMemo(() => (r: { ref: string; as: string }, p: React.ReactNode) => (r.as !== 'img' && isPage(r.ref) ? <PageCard bot={b.id} path={r.ref.replace(/^file:\/\//, '')} fallback={p} /> : p), [b.id])
  return (
    <>
      <div className="ai-thread" role="region" aria-label={`Chat with ${b.name}${thread ? `: ${thread.title}` : ''}`} ref={threadEl} data-find="page">
        <DiffFind at={threadEl} what="this chat" unfold={w => window.dispatchEvent(new CustomEvent('laki-unfold', { detail: w }))} />
        <ReaderReply scroll={threadEl} answer={CHAT_ANSWER} onReply={words => (setText(had => withQuote(had, words)), focusComposer(threadEl.current))} />
        <ScrollEdge glass />
        <PageRuns>
        <LoneRefs.Provider value={lone}>
        <AiView.Provider value={view}>
        <ChatAct.Provider value={chatUi}>
        <div className="ai-col">
          {!groups.length ? (
            <div className="ai-hello">
              <BotIcon b={b} size={22} />
              <h2>{thread ? thread.title : `Give ${b.name} a task`}</h2>
              <p className="muted">{thread ? `A side thread: what's said here stays out of ${b.name}'s main chat. It knows the message it started from, and its memory and tasks are the same.` : b.about.split('\n')[0] || 'It starts workspaces, messages their agents and follows the work.'}</p>
            </div>
          ) : (
            <>
              <EarlierLine n={d?.earlier} of={chat} who={b.name} onErr={fail(setErr)} />
              {column}
            </>
          )}
          {d?.busy && (
            <div className="ai-working">
              <span className="ai-dots">
                <i />
                <i />
                <i />
              </span>
              {(g => Array.isArray(g) && stepActive(g))(groups.at(-1)) ? <span className="ai-shimmer">Working…</span> /* U169: its step above says which */ : <BotLine b={b} view={view} thread={thread?.id ?? ''} className="ai-shimmer" />}
              <button className="ai-stop" data-tip={thread ? `This thread alone: what else ${b.name} works on goes on` : b.turns ? `Stops all ${b.turns} of its chats at work` : undefined} onClick={() => api.call('botStop', { id: b.id, ...(thread && { thread: thread.id }) }).catch(fail(setErr))}>
                <Icon name="stop" size={10} /> Stop
              </button>
            </div>
          )}
          <div ref={end} />
        </div>
        </ChatAct.Provider>
        </AiView.Provider>
        </LoneRefs.Provider>
        </PageRuns>
      </div>
      <div className="ai-dock">
        {!thread && <BotBatches b={b} presets={view.presets} />}
        <BotJoins b={b} view={view} thread={thread?.id} onErr={setErr} />
        {!!d?.queue?.length && (
          <div className="ai-queue" aria-label="Waiting to be sent">
            <span className="muted small">{d.busy ? 'Sent together when this answer ends:' : 'Sending…'}</span>
            {d.queue.map((q, i) => (
              <div key={i} className="ai-queued">
                <span className="ai-queued-text">{q}</span>
                <IconButton icon="x" title="Don't send it" onClick={() => api.call('aiUnqueue', { chat, i, text: q }).catch(fail(setErr))} />
              </div>
            ))}
          </div>
        )}
        {/* A134: its turn has gone silent */}
        {b.silent?.filter(x => x.chat === chat).map(x => (
          <div key={x.chat} className="bot-held small" role="status">
            <span>
              Nothing from {x.by} since {hm(x.at, Date.now())}.{b.behind ? ` ${b.behind} update${b.behind > 1 ? 's wait' : ' waits'} behind this turn.` : ''}
            </span>
            <button className="link" title="End this turn; what waits goes on" onClick={() => api.call('aiStop', { chat }).catch(fail(setErr))}>
              Stop and go on
            </button>
            <button className="link" title="Say it again after 10 more silent minutes" onClick={() => api.call('botKeepWaiting', { id: b.id, chat }).catch(fail(setErr))}>
              Keep waiting
            </button>
          </div>
        ))}
        {/* R58: what its workspaces told it since, held behind its question */}
        {b.waits && !d?.busy && (
          <div className="bot-held small" role="status">
            <span title={b.waits.titles.join('\n')}>{`${b.waits.n} update${b.waits.n > 1 ? 's' : ''} waiting: ${b.waits.titles.join(' · ')}`}</span>
            <button className="link" title="Let it read them now; its question stays open" onClick={() => api.call('botShowNow', { id: b.id }).catch(fail(setErr))}>
              Show now
            </button>
          </div>
        )}
        {docked?.ask && !d?.busy && (
          <div className="bot-dock" role="region" aria-label={`${b.name} asks`}>
            <span className="bot-dock-q">{docked.ask.questions ? `${docked.ask.questions.length} questions: ${docked.ask.questions[0].text}` : docked.text.split('\n').find(l => l.trim()) ?? 'A question'}</span>
            <div className="bot-dock-opts">
              {docked.ask.act?.kind !== 'vault' && !docked.ask.act?.items && !docked.ask.perm && /* a secret to type, boxes to tick, a command to read whole: on its card only */
                docked.ask.options.map((o, n) => may(docked.ask!.act?.kind === 'batch' ? docked.ask!.act.text : undefined, n) && (
                  <button key={`${n}-${o}`} className={n ? '' : 'primary'} onClick={() => void pick(docked.ask!.id, n)}>
                    {o}{autoOn(docked.ask!.auto, n)}
                  </button>
                ))}
              <button className="link" onClick={() => toAsk(docked.ask!.id)}>
                Open
              </button>
              {asking.length > 1 && (
                <span className="bot-dock-pager muted small">
                  <IconButton icon="chevronLeft" title="Newer" disabled={page === 0} onClick={() => setPage(p => Math.max(0, p - 1))} />
                  {`${Math.min(page, asking.length - 1) + 1} of ${asking.length}`}
                  <IconButton icon="chevronRight" title="Older" disabled={page >= asking.length - 1} onClick={() => setPage(p => Math.min(asking.length - 1, p + 1))} />
                </span>
              )}
            </div>
          </div>
        )}
        {!thread && <BotSuggestions b={b} />}
        {!thread && <BotTidy b={b} />}
        {b.claudeToken === 'needed' && <BotSignIn b={b} compact />}
        {b.goal && <BotGoal b={b} onErr={setErr} />}
        {(f => f && <BotFocusLine b={b} f={f} thread={thread?.id} onErr={setErr} />)(focusOf(b, thread?.id))}
        <Composer ref={boxRef} running={!!d?.busy} className={`ai-composer ${b.off ? 'off' : ''}`}>
          <BotLiveStrip b={b} view={view} thread={thread?.id} onTasks={onTasks} onErr={setErr} />
          {!!named.length && (
            <div className="bot-mentions">
              {named.map(m => (
                <span key={m.token} className={`bot-mention${m.off ? ' off' : ''}`} data-tip={m.off ? `${m.label}: ${m.off}` : `${m.sub} · @${m.token}: it gets this exact one`}>
                  @{m.label} <span className="muted">{m.sub.split(' · ')[0]}</span>
                </span>
              ))}
            </div>
          )}
          {!!b.prompts?.length && !b.off && (
            <div className="bot-prompts" aria-label="Quick prompts">
              {b.prompts.map((p, i) => (
                <button key={i} type="button" data-tip={`${p.text}\n⌥-click: into the box first`} onClick={e => (e.altKey ? (setText(p.text), document.querySelector<HTMLTextAreaElement>('.ai-composer textarea')?.focus()) : void api.call('botAsk', { id: b.id, ...(thread && { thread: thread.id }), text: p.text, queue: true }).catch(fail(setErr)))}>
                  {p.label}
                </button>
              ))}
            </div>
          )}
          <Stash k={`bot:${b.id}`} rows={view.stash?.[`bot:${b.id}`]} text={text} images={images} put={(t, l) => (setText(t), setImages(l))} />
          <PromptInput
            history={{ chat, bot: b.id, project: b.projects?.[0], here: thread ? 'This thread' : 'This bot', recent: () => yourMsgs(d?.chat) }}
            complete={{ key: `${chat} ${b.projects?.join() ?? ''}`, ...botRefs(view, b, project => completeOf(view, { project })), mentions: () => mentions, templates: () => view.settings?.templates ?? [], ...(hasCap(view, 'bot.slash') && { commands: () => Promise.resolve(SLASH.filter(s => (!thread || s.name !== 'fresh') && (!slashNew(s.name) || hasCap(view, 'bot.slash2'))).map(s => ({ name: s.name, sub: `${'arg' in s ? `${s.arg} · ` : ''}${s.hint}` }))) }) }}
            value={text}
            onChange={setText}
            images={images}
            onImages={setImages}
            inserts={inserts}
            save={(data, ext) => api.call<string>('imageSave', { data, ext })}
            saveFile={(data, name) => api.call<string>('fileSave', { data, name })}
            dictate={bridge?.dictate}
            dictationSettings={bridge?.dictationSettings}
            onSubmit={send}
            vault={onVault}
            focus
            enter
            onBusy={setSaving}
            rows={2}
            placeholder={b.off ? `${b.name} is off: its Settings` : thread ? `Reply in ${thread.title}…` : `A task for ${b.name}…`}
            send={
              <button className="primary ai-send" aria-label={`Send (${sendKeyName()})`} data-tip={d?.busy ? `Queue it (${sendKeyName()}): sent when this answer ends` : sendTip('Send')} disabled={!can} onClick={send}>
                <Icon name="arrowRight" size={14} />
              </button>
            }
          />
        </Composer>
        {err && <div className="ai-err">{err}<DayMore err={err} said={setErr} /></div>}
      </div>
    </>
  )
}

// the icon picker projects and My Desk use (iconItems: every icon, Emoji…, No icon), from a button showing it
// V14: Character first: its face in place of an icon (BotFace), on or off; an icon picked: the face goes
function IconPick({ b, onPick, onFace }: { b: Pick<BotView, 'icon' | 'color' | 'face'>; onPick: (icon?: string) => void; onFace: (on: boolean) => void }) {
  const [menu, openMenu] = useMenu()
  const face: MenuItem = { label: 'Character', icon: 'robot', hint: b.face ? ON : undefined, run: () => onFace(!b.face) }
  return (
    <>
      <button type="button" className="bot-icon-pick" aria-label="Icon" data-tip="Its icon: a character that shows what it's doing, one of Laki's, or an emoji" onClick={e => openMenu(e, [face, null, ...iconItems(b.icon, onPick)])}>
        <BotIcon b={b} size={16} />
        <Icon name="chevron" size={10} />
      </button>
      {menu}
    </>
  )
}
type Part = 'general' | 'runs' | 'limits' | 'folders' | 'perms' | 'vault' | 'tools'
const PARTS: [Part, string][] = [['general', 'General'], ['runs', 'Runs with'], ['limits', 'Limits'], ['folders', 'Folders'], ['perms', 'Permissions'], ['vault', 'Vault'], ['tools', 'Tools']]
function BotSettings({ vault, b, view, groups, undo }: { vault?: boolean /* A341: a link's: at its Vault */; b: BotView; view: View; groups: string[]; undo?: (text: string, back: () => unknown) => void }) {
  const [err, setErr] = useState('')
  const [part, setPart] = useState<Part>(() => (vaultFill.v || vault ? 'vault' : 'general')) // the box's Save to vault… opens its Vault
  const set = (o: object) => (setErr(''), api.call('botSet', { id: b.id, ...o }).catch(fail(setErr)))
  const blur = (k: string, was: unknown) => (e: { currentTarget: { value: string } }) => e.currentTarget.value.trim() !== String(was ?? '') && void set({ [k]: e.currentTarget.value })
  // A337: its texts save as you click away: said, with Undo, and each one before kept (History)
  const text = (k: BotText, what: string) => (e: { currentTarget: { value: string } }) => {
    const [was, next] = [b[k] ?? '', e.currentTarget.value]
    if (next.trim() === was) return
    setErr('')
    api.call('botSet', { id: b.id, [k]: next }).then(() => undo?.(`${what} saved`, () => back(k, was)), fail(setErr))
  }
  const [put, setPut] = useState<Partial<Record<BotText, { n: number; text?: string }>>>({}) // one put back: its field again, with it, until the bot has it
  for (const k of Object.keys(put) as BotText[]) if (put[k]!.text !== undefined && put[k]!.text === (b[k] ?? '')) setPut(p => ({ ...p, [k]: { n: p[k]!.n } }))
  const back = (k: BotText, text: string) => set({ [k]: text }).then(() => setPut(p => ({ ...p, [k]: { n: (p[k]?.n ?? 0) + 1, text } })))
  const history = (k: BotText) => hasCap(view, 'bot.texts') && !api.answerOnly && <BotTextHistory b={b} field={k} now={b[k]} onSet={t => back(k, t)} />
  const num = (k: string, was: unknown) => (e: { currentTarget: { value: string } }) => e.currentTarget.value !== String(was ?? '') && void set({ [k]: e.currentTarget.value === '' ? null : Number(e.currentTarget.value) })
  const backend = b.backend ?? view.settings.ai?.backend ?? 'openrouter'
  const said = useModels(backend, b.preset)
  const efforts = effortsFor(said, backend, b.model) // the model's own, else the agent's
  const projects = view.projects.filter(p => !p.kind)
  const mine = b.projects ?? []
  const tasks = (view.schedules ?? []).filter(s => s.askBot === b.id && !s.archived)
  const others = (view.bots ?? []).filter(x => x.id !== b.id)
  // a switch: its name and what it does beside it, what it opens under it
  const flip = (name: string, on: boolean, put: (on: boolean) => void, hint: string, more?: ReactNode) => (
    <div className="bot-field">
      <Switch className="switch-row" on={on} onChange={put}>
        <Says title={name} hint={hint} />
      </Switch>
      {more}
    </div>
  )
  // U130: each field's control, under its name in botFields.ts' BOT_CARDS; null: nothing to set now
  const fields: Record<BotFieldId, (name: string) => ReactNode> = {
    name: name => (
      <BotField name={name}>
        <div className="bot-runs">
          <IconPick b={b} onPick={icon => void set({ icon: icon ?? null, face: null })} onFace={on => void set({ face: on || null })} />
          <input defaultValue={b.name} maxLength={40} aria-label="Name" onBlur={blur('name', b.name)} />
        </div>
      </BotField>
    ),
    color: name => (
      <BotField name={name}>
        <div className="bot-colors" role="radiogroup" aria-label={name}>
          {TAB_COLORS.map(c => (
            <button key={c} type="button" role="radio" aria-checked={b.color === c} aria-label={c} className={`bot-color${b.color === c ? ' on' : ''}`} style={colorVar(c)} onClick={() => void set({ color: b.color === c ? null : c })} />
          ))}
        </div>
      </BotField>
    ),
    group: name => (
      <BotField name={name} says="Where the list shows it: pick a group, or type a new one's name. Empty: none.">
        {by => (
          <>
            <input {...by} list="bot-groups" defaultValue={b.group ?? ''} maxLength={40} placeholder="Reviews" onBlur={blur('group', b.group)} />
            <datalist id="bot-groups">
              {groups.map(g => (
                <option key={g} value={g} />
              ))}
            </datalist>
          </>
        )}
      </BotField>
    ),
    about: name => (
      <BotField name={name} says="Who it is and how it works: what it does, what it leaves to you.">
        {by => (
          <>
            <textarea {...by} defaultValue={put.about?.text ?? b.about} rows={5} placeholder="You review the team's PRs: read the diff, run its tests, say what's risky" onBlur={text('about', 'About')} key={put.about?.n} />
            {history('about')}
          </>
        )}
      </BotField>
    ),
    goal: name => (
      <BotField name={name} says="What it works toward, in every turn.">
        {by => (
          <>
            <input {...by} defaultValue={put.goal?.text ?? b.goal ?? ''} maxLength={BOT_GOAL_MAX} placeholder="The v2 API shipped by Friday" onBlur={text('goal', 'Goal')} key={put.goal?.n} />
            {history('goal')}
          </>
        )}
      </BotField>
    ),
    instructions: name => (
      <BotField name={name} says="Its rules: how to report, what never to do, when to ask you first.">
        {by => (
          <>
            <textarea {...by} defaultValue={put.instructions?.text ?? b.instructions ?? ''} rows={5} placeholder="Report in three lines. Never merge on a Friday." onBlur={text('instructions', 'Instructions')} key={put.instructions?.n} />
            {history('instructions')}
          </>
        )}
      </BotField>
    ),
    prompts: name => <BotPromptsEdit b={b} name={name} />,
    tasks: name => (
      <BotField name={name} says={tasks.length ? 'Each asks it in its chat at its times.' : 'None: Scheduled tasks › New, Run with › this bot.'}>
        {tasks.map(s => (
          <button key={s.id} type="button" className="bot-work-open" onClick={() => openExternal(`laki://schedules?edit=${encodeURIComponent(s.id)}`)}>
            <Icon name="clock" size={12} />
            <b>{s.name || s.prompt.split('\n')[0]}</b>
            <span className="muted small bot-wakes">{s.on && s.next ? `next ${dayClock(s.next)}` : (s.pausedWhy ?? 'off')}</span>
          </button>
        ))}
      </BotField>
    ),
    never: name =>
      flip(name, !!b.never, on => void set({ never: on }), b.never
        ? 'It decides by its instructions and memory and says what it chose. A delete, a failing PR and a secret stay yours.'
        : 'It ships, merges a green PR and archives on its own, and asks you about the rest. "Never ask me" in its chat turns this on.'),
    alerts: name => (
      <BotField name={name} says="What it may show you on its own (a wake-up, a routine), 3 an hour at most. When you ask it in its chat, it may always.">
        {by => (
          <select {...by} value={b.alerts ?? 'notice'} onChange={e => void set({ alerts: e.target.value })}>
            <option value="off">Off</option>
            <option value="notice">Notices only</option>
            <option value="all">Alerts &amp; popups</option>
          </select>
        )}
      </BotField>
    ),
    // K6: your notifications for it
    notify: name => (
      <BotField name={name} says="Your Mac's notifications for it. Its chat and the Board show it all the same.">
        {by => (
          <select {...by} value={b.notify ?? 'all'} onChange={e => void set({ notify: e.target.value })}>
            <option value="all">Questions and Done</option>
            <option value="asks">Questions only</option>
            <option value="off">Off</option>
          </select>
        )}
      </BotField>
    ),
    quiet: name => <BotQuietEdit b={b} name={name} />,
    // A67: it picks an answer to its own agents' choice questions (never a permission)
    answerAgents: name => flip(`${name}: it answers them`, !!b.answerAgents, on => void set({ answerAgents: on }), 'A choice an agent asks in a workspace it started; a permission is always yours. Its Activity lists each, with Change.'),
    // its workspaces quiet for you: it hears their agents (daemon phone.ts botQuiet)
    muteWs: name => flip(`${name}: muted for you`, b.muteWs !== false, on => void set({ muteWs: on }), "It hears when their agents finish. You hear only what it can't answer: a permission, a plan, a secret, a form (a choice too, unless it answers them). Unmute one in its menu."),
    router: name =>
      flip(`${name}: send each message where it belongs`, !!b.router, on => void set({ router: on }), "Before its turn, your message goes to a task already open, a new task, or its answer here",
        b.router && (<>
          <p className="muted small">Decided by <AiLink>{view.settings.ai?.fastModels?.[view.settings.ai.backend ?? 'openrouter'] || 'its Fast model, else its backend’s own'}</AiLink>.</p>
          <BotField name="Dispatch rules" says="Where a message goes, in your words.">
            {by => (
              <textarea
                {...by}
                className="bot-routes"
                rows={3}
                placeholder={'Anything about payments is a new task in shop.\nQuestions about a PR go to the task that made it.'}
                defaultValue={b.routes ?? ''}
                maxLength={2000}
                onBlur={e => e.target.value !== (b.routes ?? '') && void set({ routes: e.target.value })}
              />
            )}
          </BotField>
          </>)),
    inbox: name => flip(`${name}: accept files from its workspaces`, !!b.inbox, on => void set({ inbox: on }), 'Their agents may send files with what they tell it (5 a time, 50 MB a workspace): Artifacts › Inbox. Copies; its vault, memory and settings stay out of reach.'),
    talk: name =>
      others.length > 0 && (
        <BotField name={name} says="Who may message it, and whom it may message.">
          <label className="bot-check">
            <input type="checkbox" checked={!b.talk?.closed} onChange={e => void set({ talk: { ...b.talk, closed: !e.target.checked } })} /> Other bots may message it
          </label>
          <select aria-label="It may message" value={b.talk?.to ? 'some' : 'all'} onChange={e => void set({ talk: { ...b.talk, to: e.target.value === 'some' ? [] : undefined } })}>
            <option value="all">It may message every bot</option>
            <option value="some">It may message the ticked ones</option>
          </select>
          {b.talk?.to &&
            others.map(x => (
              <label key={x.id} className="bot-check">
                <input type="checkbox" checked={b.talk!.to!.includes(x.id)} onChange={e => void set({ talk: { ...b.talk, to: e.target.checked ? [...b.talk!.to!, x.id] : b.talk!.to!.filter(y => y !== x.id) } })} /> {x.name}
              </label>
            ))}
        </BotField>
      ),
    rotate: name => <BotFresh b={b} name={name} />,
    model: name => (
      <BotField name={name} says={<>Its agent, model and effort; unset, <AiLink>{aiNow(view.settings.ai)}</AiLink>.</>}>
        <div className="bot-runs">
          <BackendPick label="" value={{ backend: b.backend, preset: b.preset }} inherit={`As Settings › AI (${aiNow(view.settings.ai)})`} onPick={v => void set({ backend: v.backend ?? null, preset: v.preset ?? null, effort: null })} />
          <ModelPicker agent={backend} preset={b.preset} value={b.model} placeholder="its model (its profile's, else Settings › AI's)" onChange={model => void set({ model: model ?? '' })} />
          {!!efforts?.length && (
            <select value={b.effort ?? ''} onChange={e => void set({ effort: e.target.value || null })} aria-label="Effort">
              <option value="">effort: Settings › AI's</option>
              {efforts.map(x => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          )}
        </div>
      </BotField>
    ),
    wakeModel: name => (
      <BotField name={name} says="Its own turns (its workspaces' news, check-ins, routines, other bots') run on it; yours on the one above. A cheaper one saves its spend.">
        <ModelPicker agent={backend} preset={b.preset} value={b.wakeModel} label={name} placeholder="the one above" onChange={m => void set({ wakeModel: m ?? '' })} />
      </BotField>
    ),
    wakeShort: name => hasCap(view, 'wake.short') && (
      <BotField name={name} says="Its own turns get its rules, memory, open tasks, a summary of the chat and its last messages, not the whole chat, once that is long: a fraction of the tokens. Your messages always go on with all of it.">
        <Switch on={!b.wakeWhole} tip={name} onChange={on => void set({ wakeWhole: !on })} />
      </BotField>
    ),
    claudeToken: () => b.claudeToken && <BotSignIn b={b} />,
    fallbacks: name => <BotFallbacks b={b} set={set} name={name} />,
    projects: name => (
      <BotField name={name} says={mine.length ? 'It acts only in these.' : 'None ticked: it acts in every project.'}>
        {projects.map(p => (
          <label key={p.id} className="bot-check">
            <input type="checkbox" checked={mine.includes(p.id)} onChange={e => void set({ projects: e.target.checked ? [...mine, p.id] : mine.filter(x => x !== p.id) })} /> {p.name}
          </label>
        ))}
      </BotField>
    ),
    cap: name => (
      <BotField name={name} says="Over it, it answers no more that day and its workspaces wait. A turn at work stops there too; on Grok, Antigravity and OpenCode a turn is checked when it ends, and Your endpoint counts where it says the cost or Laki knows the model’s price. Empty: no limit.">
        {by => (
          <span className="bot-cap">
            $<input {...by} type="number" min={0.01} max={1000} step={0.5} defaultValue={b.cap ?? ''} placeholder="none" onBlur={num('cap', b.cap)} />
          </span>
        )}
      </BotField>
    ),
    capMonth: name => (
      <BotField name={name} says="From the 1st. Over it, it answers no more till next month and its workspaces wait. Empty: no limit.">
        {by => (
          <span className="bot-cap">
            $<input {...by} type="number" min={0.1} max={10000} step={1} defaultValue={b.capMonth ?? ''} placeholder="none" onBlur={num('capMonth', b.capMonth)} />
          </span>
        )}
      </BotField>
    ),
    burnCap: name => (
      <BotField name={name} says="Past it, its workspaces' agents pause, and only they: their spend is out of the global cap. Empty: in the global one.">
        {by => (
          <span className="bot-cap">
            $<input {...by} type="number" min={1} max={10000} step={1} defaultValue={b.burnCap ?? ''} placeholder="none" onBlur={num('burnCap', b.burnCap)} />
          </span>
        )}
      </BotField>
    ),
    cost: name => (
      <BotField name={name}>
        <BotCost b={b} onModel={() => setPart('runs')} />
      </BotField>
    ),
    idleMax: name => (
      <BotField name={name} says="Wake-ups in a row that find nothing moved in a workspace it started (its diff, its PR, its tasks): then it stops following it.">
        {by => <input {...by} type="number" min={1} max={WAKE_MAX} step={1} defaultValue={b.idleMax ?? IDLE_MAX} onBlur={num('idleMax', b.idleMax ?? IDLE_MAX)} />}
      </BotField>
    ),
    wip: name => (
      <BotField name={name} says="Its own workspaces with an agent at work or asking: one more waits. Yours never count.">
        {by => <input {...by} type="number" min={1} max={10} step={1} defaultValue={b.wip ?? BOT_WIP} onBlur={num('wip', b.wip ?? BOT_WIP)} />}
      </BotField>
    ),
    storage: name => hasCap(view, 'bot.files') && <BotStorage b={b} name={name} />,
  }
  return (
    <div className="ai-thread">
      <div className="ai-col bot-form bot-set">
        <div className="bot-set-head">
          <BotIcon b={b} size={18} />
          <h2>{b.name}</h2>
          <Switch on={!b.off} onChange={on => void set({ off: !on })}>
            On: it takes tasks
          </Switch>
        </div>
        <div className="seg bot-parts" role="tablist" aria-label="Settings">
          {PARTS.map(([k, label]) => (
            <button key={k} role="tab" aria-selected={part === k} className={part === k ? 'on' : ''} onClick={() => setPart(k)}>
              {label}
            </button>
          ))}
        </div>
        {(part === 'general' || part === 'runs' || part === 'limits') &&
          BOT_CARDS[part].map(c => {
            const shown = (Object.entries(c.fields) as [BotFieldId, string][]).map(([k, name]) => [k, fields[k](name)] as const).filter(x => x[1])
            return (
              !!shown.length && (
                <Group key={c.title} title={c.title}>
                  {shown.map(([k, el]) => (
                    <Fragment key={k}>{el}</Fragment>
                  ))}
                </Group>
              )
            )
          })}
        {part === 'folders' && <BotFolders b={b} />}
        {part === 'perms' && <BotPermissions b={b} permMax={view.settings.agentPermMax} />}
        {part === 'vault' && <BotVault b={b} dated={hasCap(view, 'vault.ends')} />}
        {part === 'tools' && <BotTools b={b} backend={backend} projects={view.projects} onPart={setPart} />}
        {err && <div className="ai-err">{err}</div>}
      </div>
    </div>
  )
}

// R16: Runs with's fallbacks, in order: a turn goes on the next one when its backend is at its plan's limit (ai.ts
// runWith), back on its own once it resets
function BotFallbacks({ b, set, name }: { b: BotView; set: (o: object) => Promise<unknown>; name: string }) {
  const fs = b.fallbacks ?? []
  const put = (next: BotFallback[]) => void set({ fallbacks: next.length ? next : null })
  const at = (i: number, f: BotFallback) => put(fs.map((x, j) => (j === i ? f : x)))
  const on = b.limited?.on === undefined ? undefined : b.fallbacks?.[b.limited.on]
  const says = on
    ? `On ${BACKENDS[on.backend]} until ${new Date(b.limited!.until).toLocaleString([], { ...(b.limited!.until - Date.now() > 20 * 3600e3 && { weekday: 'short' }), hour: 'numeric', minute: '2-digit' })}: its own is at its limit.`
    : "When its backend is at its plan's limit, a turn goes on the next one here, then back."
  return (
    <BotField name={name} says={says}>
      <div className="bot-fallbacks">
        {fs.map((f, i) => (
          <div key={`${i}:${f.backend}:${f.preset ?? ''}:${f.model ?? ''}`} className="bot-runs">
            <BackendPick label="" value={f} onPick={v => v.backend && at(i, { backend: v.backend, ...(v.preset && { preset: v.preset }) })} />
            <ModelPicker agent={f.backend} preset={f.preset} value={f.model} placeholder="its model" onChange={model => at(i, { ...f, model })} />
            {!!i && (
              <button type="button" className="ghost small" title="Try it before the one above" onClick={() => put([...fs.slice(0, i - 1), f, fs[i - 1], ...fs.slice(i + 1)])}>
                Up
              </button>
            )}
            <IconButton icon="x" title="Remove" onClick={() => put(fs.filter((_, j) => j !== i))} />
          </div>
        ))}
        {fs.length < BOT_FALLBACKS && (
          <button type="button" className="ghost small" onClick={() => put([...fs, { backend: 'openrouter' }])}>
            Add a fallback
          </button>
        )}
      </div>
    </BotField>
  )
}

// what it runs on (the picker says ready or why not, before it's made) and what it may do itself; Full stays in its
// Settings (typed to confirm). Ask me with claude on a Mac: its chat then asks for its token first (BotSignIn)
function NewBot({ onMade, first, view }: { onMade: (id: string) => void; first: boolean; view: View }) {
  const [name, setName] = useState('')
  const [icon, setIcon] = useState('')
  const [face, setFace] = useState(false)
  const [about, setAbout] = useState('')
  const [rules, setRules] = useState('')
  const [prompts, setPrompts] = useState<BotPrompt[]>() // K3: a starter's quick prompts
  const file = useRef<HTMLInputElement>(null)
  // K1: Import a file…: a bot Export… made, here at Laki only, its routines off
  const importBot = (f?: File) =>
    void f?.text()
      .then(t => api.call<Imported>('botImport', { file: t }))
      .then(r => (onMade(r.id), leftOut(r)), fail(setErr))
  const [via, setVia] = useState<{ backend?: AiBackend; preset?: string }>({})
  const [level, setLevel] = useState<'laki' | 'ask'>('laki')
  const [err, setErr] = useState('')
  // F12: Start from a team: its bots (the lead always, helpers ticked), each one's name, the projects all share, a spend a day split evenly
  const [team, setTeam] = useState<(typeof BOT_TEAMS)[number]>()
  const [names, setNames] = useState<string[]>([])
  const [skip, setSkip] = useState<Set<string>>(new Set())
  const [projects, setProjects] = useState<string[]>([])
  const [cap, setCap] = useState('')
  const pickTeam = (t?: (typeof BOT_TEAMS)[number]) => (setTeam(t), setNames(t?.bots.map(x => x.name) ?? []), setSkip(new Set()), setErr(''))
  const mac = /Mac|Linux/.test(navigator.platform) // Ask me runs in Laki's sandbox: sandbox-exec, bubblewrap on Linux (bots.ts BOX_MISSING)
  const claude = (via.backend ?? view.settings.ai?.backend) === 'claude'
  const [making, setMaking] = useState(false) // its call in flight: Create and Make the team off (a double click makes one)
  const capped = cap.trim() ? { cap: (n => (Number.isFinite(n) ? n : (cap as never)))(Number(cap)) } : {} // no number: as typed, so the daemon says what's wrong
  const capWithIt = hasCap(view, 'bot.addCap')
  const make = () => {
    if (!capWithIt && cap.trim() && !(Number(cap) >= 0.01 && Number(cap) <= 1000)) return setErr('a spend a day: 0.01 to 1000 dollars, or none') // an older daemon would make it first
    setMaking(true), setErr('')
    api
      .call<BotView>('botAdd', { name, icon, ...(face && { face }), about, instructions: rules, ...(via.backend && { backend: via.backend, ...(via.preset && { preset: via.preset }) }), ...(level === 'ask' && { level }), ...(prompts && { prompts }), ...(projects.length && { projects }), ...(capWithIt && capped) }) // one call: refused whole, never half made
      .then(b => (capWithIt || !cap.trim() ? b : api.call<BotView>('botSet', { id: b.id, ...capped }))) // an older daemon: right after
      .then(b => onMade(b.id), fail(setErr))
      .finally(() => setMaking(false))
  }
  const kept = team?.bots.flatMap((x, i) => (skip.has(x.name) ? [] : [i])) ?? []
  const makeTeam = () =>
    (setMaking(true), api)
      .call<BotView[]>('botTeam', { team: team!.name, helpers: team!.bots.filter(x => x.helper && !skip.has(x.name)).map(x => x.name), names: kept.map(i => names[i]), ...(projects.length && { projects }), ...capped, ...(via.backend && { backend: via.backend, ...(via.preset && { preset: via.preset }) }), ...(level === 'ask' && { level }) })
      .then(made => onMade(made[0].id), fail(setErr))
      .finally(() => setMaking(false))
  const runs = (
    <>
      <div className="bot-field">
        <span>Runs with</span>
        <BackendPick label="" value={via} inherit={`As Settings › AI (${aiNow(view.settings.ai)})`} onPick={setVia} />
      </div>
      <div className="bot-field">
        <span>What {team ? 'they' : 'it'} may do</span>
        <div className="bot-perms">
          <label className="bot-level">
            <input type="radio" name="new-level" checked={level === 'laki'} onChange={() => setLevel('laki')} />
            <span>
              <b>Laki only</b>
              <span className="muted small"> Laki's tools and reading files: {team ? 'they work' : 'it works'} through workspaces' agents.</span>
            </span>
          </label>
          <label className={`bot-level${mac ? '' : ' off'}`}>
            <input type="radio" name="new-level" checked={level === 'ask'} disabled={!mac} onChange={() => setLevel('ask')} />
            <span>
              <b>Ask me</b>
              <span className="muted small"> Its CLI's own tools (shell, edit, web) in Laki's sandbox: a new kind of action asks you once.{mac ? '' : ' macOS and Linux only.'}</span>
            </span>
          </label>
          <span className="muted small">{level === 'ask' && claude ? "In the sandbox claude can't reach your Keychain: its chat asks for a sign-in token of its own first." : 'Full (no asks): in its Settings › Permissions.'}</span>
        </div>
      </div>
    </>
  )
  // A338: where it may work and what it may spend a day, set as it's made: one bot's too
  const limits = (
    <>
      <div className="bot-field">
        <span>Projects</span>
        <div className="bot-team-projects">
          {view.projects.filter(p => !p.kind).map(p => (
            <label key={p.id} className="small">
              <input type="checkbox" checked={projects.includes(p.id)} onChange={e => setProjects(ps => (e.target.checked ? [...ps, p.id] : ps.filter(x => x !== p.id)))} /> {p.name}
            </label>
          ))}
          <span className="muted small">{!projects.length ? 'None ticked: every project.' : team ? 'Each of them works in these only.' : 'It works in these only.'}</span>
        </div>
      </div>
      <label>
        <span>Spend a day</span>
        <input inputMode="decimal" value={cap} placeholder="none" onChange={e => setCap(e.target.value)} />
        <span className="muted small">{!team ? 'In dollars; none: no cap.' : cap.trim() && Number(cap) > 0 ? `$${(Math.floor((Number(cap) / kept.length) * 100) / 100).toFixed(2)} each, split evenly` : 'Split evenly between them; none: no cap.'}</span>
      </label>
    </>
  )
  if (team)
    return (
      <div className="ai-thread">
        <div className="ai-col bot-form">
          <h2>{team.name}</h2>
          <p className="muted">{team.about}. Each helper's Done: goes to the lead, not to you; their questions come to you.</p>
          <div className="bot-field">
            <span>Its bots</span>
            <div className="bot-team-pick">
              {team.bots.map((x, i) => (
                <div key={x.name} className={`bot-team-row${x.helper ? ' helper' : ''}${skip.has(x.name) ? ' off' : ''}`}>
                  <input type="checkbox" checked={!skip.has(x.name)} disabled={!x.helper} aria-label={x.helper ? `Make ${x.name}` : `${x.name} leads it`} onChange={e => setSkip(s => (n => (e.target.checked ? n.delete(x.name) : n.add(x.name), n))(new Set(s)))} />
                  <span className="bot-icon">{x.icon}</span>
                  <input value={names[i] ?? ''} maxLength={40} aria-label="Name" disabled={skip.has(x.name)} onChange={e => setNames(ns => ns.map((n, j) => (j === i ? e.target.value : n)))} />
                  <span className="muted small grow">{x.helper ? 'helper' : 'lead'} · {x.about.split('. ')[0]}.</span>
                </div>
              ))}
            </div>
          </div>
          {limits}
          {runs}
          {err && <div className="ai-err">{err}</div>}
          <div className="row">
            <button type="button" className="primary" disabled={making || kept.some(i => !names[i]?.trim())} onClick={() => void makeTeam()}>
              Make the team ({kept.length} bots)
            </button>
            <button type="button" onClick={() => pickTeam()}>
              One bot instead
            </button>
          </div>
        </div>
      </div>
    )
  return (
    <div className="ai-thread">
      <div className="ai-col bot-form">
        <h2>New bot</h2>
        <p className="muted">{first ? 'A bot is an assistant you give tasks to by name: it starts workspaces, messages their agents and follows the work. ' : ''}Start from one of these, or from nothing.</p>
        <div className="bot-starters">
          {BOT_STARTERS.map(s => (
            <button key={s.name} type="button" className={`bot-starter${name === s.name ? ' on' : ''}`} aria-pressed={name === s.name} onClick={() => (setName(s.name), setIcon(s.icon), setAbout(s.about), setRules(s.rules ?? ''), setPrompts(s.prompts))}>
              <span className="bot-icon">{s.icon}</span>
              <b>{s.name}</b>
              <span className="muted small">{s.about.split('. ')[0]}.</span>
            </button>
          ))}
        </div>
        <div className="bot-field">
          <span>Or start from a team</span>
          <div className="bot-starters">
            {BOT_TEAMS.map(t => (
              <button key={t.name} type="button" className="bot-starter" onClick={() => pickTeam(t)}>
                <span className="bot-team-icons">
                  {t.bots.map(x => (
                    <span key={x.name} className="bot-icon">
                      {x.icon}
                    </span>
                  ))}
                </span>
                <b>{t.name}</b>
                <span className="muted small">{t.about}.</span>
              </button>
            ))}
          </div>
        </div>
        <div className="bot-field">
          <span>Name and icon</span>
          <div className="bot-runs">
            <IconPick b={{ icon: icon || undefined, face: face || undefined }} onPick={i => (setIcon(i ?? ''), setFace(false))} onFace={setFace} />
            <input value={name} maxLength={40} placeholder="Helper" aria-label="Name" onChange={e => setName(e.target.value)} />
          </div>
        </div>
        <label>
          <span>About</span>
          <textarea value={about} rows={5} placeholder="Who it is and how it works: what it does, what it leaves to you" onChange={e => setAbout(e.target.value)} />
        </label>
        <label>
          <span>Instructions</span>
          <textarea value={rules} rows={4} placeholder="Its rules: how to report, what never to do, when to ask you first" onChange={e => setRules(e.target.value)} />
        </label>
        {limits}
        {runs}
        {err && <div className="ai-err">{err}</div>}
        <div className="row">
          <button type="button" className="primary" disabled={making || !name.trim()} onClick={() => void make()}>
            Make the bot
          </button>
          {hasCap(view, 'bot.kit') && (
            <button type="button" onClick={() => file.current?.click()}>
              Import a file…
            </button>
          )}
          <input ref={file} type="file" accept=".json,application/json" hidden onChange={e => (importBot(e.target.files?.[0]), (e.target.value = ''))} />
        </div>
      </div>
    </div>
  )
}
