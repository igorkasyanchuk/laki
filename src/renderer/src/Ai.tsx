// The AI page (the rail's AI, ⌘K, laki://ai; the bubbles' Ask Laki AI in a window of its own): Laki's own AI
// (daemon/ai.ts), one conversation that works Laki with its tools. Chat: a thread like Claude's, the tools a turn ran
// folded into one line, the composer at the bottom; Calls: each ask with its tokens, cost and time; Info: how it runs
// and pays, what it spent, what it can do. Off, or OpenRouter without a key: a note.
import { autoOn, autoSays } from '../../shared/askAuto'
import { sendKeyName, sendTip } from '../../shared/keys'
import { createContext, Fragment, type ReactNode, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { AI_BACKENDS, AI_FROM, AI_MODEL, aiFromOf, type AiAsk, type AiBackend, type AiCall, type AiMsg, type AiPast, type AiSettings, type AiTotals, asksLive, VOICE_ASK } from '../../shared/types'
import type { AiItem, View } from '../../shared/types'
import { wsRiskRow } from './wsRow'
import { batchMay } from '../../shared/batchCard'
import { api, bridge, openExternal } from './api'
import { followChat } from './aiChat'
import { PART0, partClear, partNext, type Part, type PartEv } from '../../shared/aiPartial'
import { ago } from './Info'
import { linkWorkspaces, wsLink } from './links'
import { ChatMedia, FileRefs, Markdown, RunCode, UiBlocks } from './MarkdownView'
import { markdown, mediaNamed } from '../../shared/markdown'
import { MediaBig, MediaRow } from './ChatMedia'
import { EarlierLine } from './EarlierChat'
import { type ChatUi, UiBlock } from './UiBlock'
import { uiCap } from '../../shared/uiBlock'
import type { Complete, Inserts } from './PromptInput'
import { Composer, PromptInput, useDraft } from './PromptInput'
import { ask as confirm, AskRowView, closeTo, escapes, Icon, IconButton, openFrom, Page, ScrollEdge, usePageSide, useToastLift } from './ui'
import type { UiSpec } from '../../shared/widgetUi'
import { CELL_W, KitBody } from './Widgets'
import './ai.css'
import { bulkRisk, clock, dayClock, said, withBotMentions, withQuote } from './text'
import { CHAT_ANSWER, ReaderReply } from './SelPill'
import { chatActs } from './UserMsg'
import { DiffFind } from './Diff'

type AiData = { webOff?: true /* C45: its codex can turn web search off for one ask */; chat: AiMsg[]; busy: boolean; queue?: string[]; seenFrom?: number; earlier?: number; key: boolean; calls: AiCall[]; totals: AiTotals; partial?: PartEv } // queue: what you sent while it answered, the next ask as it ends; seenFrom: A8, the first message the model still sees (its at), when older ones are left out

// what it can do, as you'd say it: a click puts it in the box
const EXAMPLES = [
  'What are my agents doing? Anything waiting for me?',
  'Archive every workspace whose PR is merged',
  'Start the app in checkout-flow and take a screenshot of the Simulator',
  'How do I get an archived workspace back?',
  'Review each PR in this screenshot in its own workspace with codex',
  'Start a code review of the PR with the login form',
  'Take the PR from workspace ABC and start a new codex session to review it',
]
export const BACKENDS = AI_BACKENDS
// a chat's box (the nearest to its thread: two chats may be open), the caret at its end, after what was just put in
export const focusComposer = (from: Element | null) => void setTimeout(() => {
  let el: HTMLTextAreaElement | null = null
  for (let p = from; p && !el; p = p.parentElement) el = p.querySelector('.ai-composer textarea')
  el?.focus()
  el?.setSelectionRange(el.value.length, el.value.length)
})
const PLAN = 'Runs on your plan through its CLI: no cost shown.'
// how each one is paid for, the side panel's words
export const PAYS: Record<AiBackend, string> = {
  openrouter: 'Billed to your OpenRouter account by the tokens each ask uses. The cost here is the one OpenRouter reports.',
  claude:
    'Runs Claude Code in the background, on your Claude plan (or its API key). The cost is what claude says the tokens would cost; on a plan it counts toward its limits instead.',
  codex: "Runs Codex in the background, on your ChatGPT plan: it counts toward the plan's limits, so no cost is shown.",
  endpoint: 'Runs on your own OpenAI-compatible server (Settings › AI › Your endpoint): not priced here.',
  grok: PLAN,
  gemini: PLAN,
  opencode: PLAN,
}
// how its asks share a conversation, the side panel's words
const GOES_ON = 'One session for the whole chat: each ask goes on with it, so it remembers. New chat starts another.'
const SESSION: Record<AiBackend, string> = {
  openrouter: 'Each ask sends the conversation so far (the last 20 asks and answers); the model looks things up again.',
  claude: 'One claude session for the whole chat: each ask goes on with it (--resume), so it remembers. New chat starts another.',
  codex: 'One codex thread for the whole chat: each ask goes on with it, so it remembers. New chat starts another.',
  endpoint: 'Each ask sends the conversation so far (the last 20 asks and answers); the model looks things up again.',
  grok: GOES_ON,
  gemini: GOES_ON,
  opencode: GOES_ON,
}
const CAN = ['See your workspaces, agents and PRs', 'Start workspaces and agent tabs', 'Send prompts to your agents', 'Attach PRs, schedule tasks', 'Make extensions (off until you turn them on)']
// what Laki's skill adds (Settings › AI, on unless turned off)
const SKILL_CAN = ["List your open PRs and others' in your repos", "Read and write a project's notes and memory", 'Rename and pin workspaces and tabs, open shells', 'Run your actions, start workspaces from templates', 'Ask you with options when unsure', 'Remove a memory item, task, tab or to-do once you say Yes', 'Archive or delete workspaces, several at once, once you say Yes', 'Take a screenshot of an app, the simulator or the screen and look at it', 'Open an app or a web address, start a project’s scripts', 'Answer how Laki works from its own guide']

export const money = (n?: number) => (n === undefined ? '—' : n < 0.01 && n > 0 ? `$${n.toFixed(4)}` : `$${n.toFixed(2)}`)
export const tokens = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n))

// workspaces: the ones its answers may name in bold, made links to them (a click opens one)
export function AiPage({
  settings,
  workspaces = [],
  onClose,
  onSettings,
  onLater,
  compact,
  context,
  shot,
  inserts,
  complete,
  view,
}: {
  view?: View // U30: a removal card's rows
  settings: AiSettings
  workspaces?: { id: string; name: string }[]
  onClose: () => void
  onSettings?: (spot?: string) => void // Settings › AI, lit at that card
  onLater?: (text: string) => void // Send later's dialog for Laki AI, with what's typed (the app's; not the AI window's)
  compact?: boolean // the bubbles' AI window: the chat alone under a head of its own (no Calls, Info or cost)
  context?: () => Promise<string> // where the user is as they ask (the floating chat's): for the model, not the conversation
  shot?: { n: number; png: string } // the AI window's Screenshot to Laki AI: each new one into the box, the mic on (PromptInput's)
  inserts?: Inserts // the box's Insert menu: extensions' actions, for the workspace selected
  complete?: Complete // # and / for the project in the context (no files)
}) {
  const lift = useToastLift()
  const [d, setD] = useState<AiData>()
  const [partial, setPartial] = useState('') // A7: the answer as it streams, until its message comes
  const [tab, setTab] = useState<'chat' | 'calls' | 'info'>('chat')
  const [side, sideBtn] = usePageSide('ai') // the earlier chats' list
  const [text, setText, images, setImages] = useDraft('ai:') // the AI page's, the floating chat's and the AI window's are one
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null) // compact: the panel
  const closeRef = useRef(onClose) // the app's is a new function each render: the Esc listener stays put
  closeRef.current = onClose
  // the answers' links: made again only as the workspaces' names change (the app's view comes every few ms meanwhile)
  const names = workspaces.map(w => `${w.id}\n${w.name}`).join('\n')
  const link = useMemo(() => linkWorkspaces(workspaces), [names])
  // A7: the streaming answer's text rebuilt from the daemon's deltas (aiPartial.ts); a gap asks aiState for the whole
  const part = useRef<Part>(PART0)
  const feed = (e: PartEv) => {
    const { s, ask } = partNext(part.current, e)
    part.current = s
    setPartial(s.text)
    if (ask) load.current()
  }
  const load = useRef(() => {})
  // the earlier chats (the page's sidebar; an older daemon: none)
  const [past, setPast] = useState<AiPast[]>([])
  const loadPast = () => !compact && void api.call<AiPast[]>('aiChats').then(setPast, () => {})
  useEffect(() => {
    loadPast()
    const off = api.on(m => {
      if (m.ev === 'open') return void ((part.current = PART0), setPartial(''), loadPast()) // a daemon started again: its seq from 0; followChat reads its conversation, not the busy one we had
      if (m.ev === 'ai' && !m.of && (m.partial !== undefined || m.add !== undefined)) feed({ seq: m.seq, partial: m.partial, add: m.add }) // not another chat's (a spec's, an extension's)
    })
    const chat = followChat<AiData>('', (n, state) => {
      if (state) return void (setD(state), state.partial && feed(state.partial))
      part.current = partClear(part.current)
      setPartial('')
      setD(x => x && { ...x, chat: n.chat, busy: n.busy, queue: n.queue, seenFrom: n.seenFrom, earlier: n.earlier })
      if (!n.chat.length) loadPast() // New chat (here, the AI window, laki ai new): the one it ended is in the list
      if (!n.busy) load.current() // the call just logged
    }, e => setErr(e.message), { who: 'Laki AI', el: threadEl })
    load.current = chat.load
    return () => (off(), chat.off())
  }, [])
  // its thread to the end, not the page around it (scrollIntoView would move that too: the Extension page's)
  useEffect(() => {
    const el = end.current?.closest('.ai-thread')
    if (el) el.scrollTop = el.scrollHeight
  }, [d?.chat.length, d?.busy, tab, partial.length > 0 && Math.floor(partial.length / 400)]) // a streaming answer: down as it grows
  const backend = settings.backend ?? 'openrouter'
  const ready = settings.on !== false && (backend !== 'openrouter' || !!d?.key)
  const can = ready && !saving && (!!text.trim() || !!images.length) // while it answers: queued (the daemon says when too many wait), all of it the next ask
  const [noWeb, setNoWeb] = useState(false)
  const ask = () => {
    if (!can) return
    setErr('')
    const sent = { text, images }
    setText('')
    setImages([])
    setNoWeb(false) // C45: that ask alone
    // refused before it asked: said here, and back in the box; an ask that failed says so in the conversation
    ;(context ? context().catch(() => '') : Promise.resolve(''))
      .then(where =>
        api.call('aiAsk', {
          text: withBotMentions(sent.text, complete?.mentions?.() ?? []), // U21: @'s picks, each by its exact id
          images: sent.images.map(i => i.path),
          ...(where && { context: where }),
          queue: true,
          ...(noWeb && d?.webOff && { web: 'off' as const }),
        }),
      )
      .catch(e => {
        if (!/^(Laki AI is off|Laki AI is busy|Laki AI works in|ask something|the AI is still|no OpenRouter API key|not connected|\d+ messages wait already)/.test(e.message)) return
        setErr(e.message)
        setText(sent.text)
        setImages(sent.images)
        setNoWeb(noWeb)
      })
  }
  const edit = (t: string, imgs?: string[]) => (setText(t), setImages((imgs ?? []).map(path => ({ path }))))
  const model = backend === 'endpoint' ? "your endpoint's model" : settings.models?.[backend] || (backend === 'openrouter' ? AI_MODEL : 'its default model')
  const runs = `${BACKENDS[backend]}${backend !== 'openrouter' && settings.preset ? ` (${settings.preset})` : ''}`
  const cost = !settings.hideCost // Settings › AI's Show costs
  const skill = settings.skill !== false
  // a question's button: its pick goes on as the next ask (a removal: done on Yes, by Laki)
  const pick = (id: string, n: number, only?: string[], picks?: Picks) => (setErr(''), api.call('aiAnswer', { id, n, only, picks }).catch(e => setErr(e.message)))
  const open = useMemo(() => openAsks(d?.chat), [d?.chat])
  const t = d?.totals
  const settingsLink = (label: string) =>
    onSettings ? (
      <button className="link" onClick={() => onSettings()}>
        {label}
      </button>
    ) : (
      <span>{label} in Laki › Settings › AI.</span>
    )
  // the no-key notice's: Settings › AI's backend set here (claude -p or codex exec on your plan), its other settings kept
  const useBackend = (b: 'claude' | 'codex', label: string) => (
    <button className="link" onClick={() => api.call('settingsSet', { ai: { ...settings, backend: b, preset: undefined } }).catch(e => setErr(e.message))}>
      {label}
    </button>
  )
  const note = settings.on === false ? (
    <>
      <b>Laki AI is off.</b> Turn it on and pick how it runs: OpenRouter with your API key, or claude -p / codex exec on your plan. {settingsLink('Set it up')}
    </>
  ) : backend === 'openrouter' && d && !d.key ? (
    <>
      <b>No OpenRouter API key yet.</b> Add one, or run it on your plan instead: {useBackend('claude', 'claude -p')}, {useBackend('codex', 'codex exec')}, or {settingsLink('add a key')}.
    </>
  ) : null

  const newChat = () => api.call('aiNew').then(() => loadPast(), e => setErr(e.message))
  // F15: a laki-ui block's send button: its words as your next message, or in the box to change first (U360: UiBlock shows it whole before either)
  const chatUi = useMemo<ChatUi>(() => ({
    send: text => void api.call('aiAsk', { text, queue: true }).catch(e => setErr(e.message)),
    fill: text => (setText(text), document.querySelector<HTMLTextAreaElement>('.ai-composer textarea')?.focus()),
    chat: '', // Laki AI's own
  }), [])
  const threadEl = useRef<HTMLDivElement>(null)
  // an earlier chat taken up again: the one here goes in the list
  const openPast = (id: string) => (setErr(''), setTab('chat'), api.call('aiOpen', { id }).then(() => loadPast(), e => setErr(e.message)))
  const rmPast = (c: AiPast) => void confirm('Delete this chat?', { text: c.title, ok: 'Delete', danger: true }).then(y => y && api.call('aiChatRm', { id: c.id }).then(loadPast, e => setErr(e.message)))
  const firstAsk = d?.chat.find(m => m.role === 'user')
  const groups = useMemo(() => (d ? turns(d.chat) : []), [d?.chat])
  // U161: the messages, drawn again as the chat or what they show moves, never for a letter typed in the box
  const column = useMemo(
    () =>
      groups.map((g, i) =>
      Array.isArray(g) ? (
        <Tools key={i} list={g} live={!!d?.busy && i === groups.length - 1} />
      ) : (
        <Fragment key={i}>
          {i > 0 && g.at === d?.seenFrom && (
            // A8: older messages no longer go with an ask (the model's history has a size)
            <div className="ai-seen-from" role="separator">
              <span>Laki AI sees the chat from here on</span>
              {!compact && (
                <button type="button" className="link small" disabled={d.busy} onClick={newChat}>
                  New chat
                </button>
              )}
            </div>
          )}
          <Message m={g} link={link} busy={!!d?.busy || !ready || (!!g.ask && !open.has(g.ask.id))} onPick={pick} act={chatActs({ m: g, chat: '', all: d!.chat, busy: !!d?.busy, edit, send: (t, imgs) => (context ? context().catch(() => '') : Promise.resolve('')).then(where => api.call('aiAsk', { text: t, images: imgs, ...(where && { context: where }), queue: true })), fail: e => setErr(e.message) })} />
        </Fragment>
      ),
    ),
    [d, groups, open, link, ready, compact, context],
  )
  const thread = (
          <AiView.Provider value={view}>
          <ChatAct.Provider value={chatUi}>
            <div className="ai-thread" role="region" aria-label="Chat with Laki AI" ref={threadEl} data-find="page">
              <DiffFind at={threadEl} what="this chat" />
              <ReaderReply scroll={threadEl} answer={CHAT_ANSWER} onReply={words => (setText(had => withQuote(had, words)), focusComposer(threadEl.current))} />
              <ScrollEdge glass />
              <div className="ai-col">
                {note && <div className="ai-note">{note}</div>}
                {!groups.length ? (
                  <div className="ai-hello">
                    <span className="ai-mark">
                      <Icon name="ai" size={22} />
                    </span>
                    <h2>What should Laki do?</h2>
                    <p className="muted">It looks at your workspaces and agents, starts new ones, sends them prompts and attaches PRs.</p>
                    <div className="ai-examples">
                      {EXAMPLES.map(x => (
                        <button key={x} onClick={() => (setText(x), document.querySelector<HTMLTextAreaElement>('.ai-composer textarea')?.focus())}>
                          {x}
                          <Icon name="arrowRight" size={12} />
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <>
                    <EarlierLine n={d?.earlier} who="Laki AI" onErr={e => setErr(e.message)} />
                    {column}
                  </>
                )}
                {d?.busy && partial && <Message m={{ role: 'ai', text: partial, at: 0 }} link={link} busy onPick={pick} />}
                {d?.busy && (
                  <div className="ai-working">
                    <span className="ai-dots">
                      <i />
                      <i />
                      <i />
                    </span>
                    <span className="ai-shimmer">Working…</span>
                    <button className="ai-stop" onClick={() => api.call('aiStop', { chat: '' }).catch(e => setErr(e.message))}>
                      <Icon name="stop" size={10} /> Stop
                    </button>
                  </div>
                )}
                <div ref={end} />
              </div>
            </div>

            <div className="ai-dock">
              {!!d?.queue?.length && (
                <div className="ai-queue" aria-label="Waiting to be sent">
                  <span className="muted small">{d.busy ? 'Sent together when this answer ends:' : 'Sending…'}</span>
                  {d.queue.map((q, i) => (
                    <div key={i} className="ai-queued">
                      <span className="ai-queued-text">{q}</span>
                      <IconButton icon="x" title="Don't send it" onClick={() => api.call('aiUnqueue', { chat: '', i, text: q }).catch(e => setErr(e.message))} />
                    </div>
                  ))}
                </div>
              )}
              <Composer ref={lift} running={!!d?.busy} className={`ai-composer ${ready ? '' : 'off'}`}>
                <PromptInput
                  history={{ chat: 'ai', here: 'This chat', recent: () => yourMsgs(d?.chat) }}
                  value={text}
                  onChange={setText}
                  images={images}
                  onImages={setImages}
                  save={(data, ext) => api.call<string>('imageSave', { data, ext })}
                  saveFile={(data, name) => api.call<string>('fileSave', { data, name })}
                  dictate={bridge?.dictate}
                  dictationSettings={bridge?.dictationSettings}
                  onSubmit={ask}
                  focus
                  shot={shot}
                  inserts={inserts}
                  complete={complete}
                  enter
                  onBusy={setSaving}
                  rows={2}
                  placeholder="Ask Laki… or paste a screenshot of PR links"
                  tools={
                    onLater && (
                      <button type="button" className="ib" aria-label="Ask later" data-tip={images.length ? 'Ask later takes words only: remove the images' : !ready ? 'Laki AI isn’t set up: Settings › AI' : 'Ask later: in 10 min, at 3pm… (what’s typed goes with it)'} disabled={!ready || !!images.length} onClick={() => onLater(text)}>
                        <Icon name="timer" />
                      </button>
                    )
                  }
                  send={
                    <button className="primary ai-send" aria-label={`Ask (${sendKeyName()})`} data-tip={d?.busy ? `Queue it (${sendKeyName()}): sent with any others when this answer ends` : sendTip('Ask')} disabled={!can} onClick={ask}>
                      <Icon name="arrowRight" size={14} />
                    </button>
                  }
                />
              </Composer>
              {err ? (
                <div className="ai-err">{err}<DayMore err={err} said={setErr} /></div>
              ) : (
                !compact && <div className="ai-foot">
                  {onSettings ? (
                    <button type="button" className="link ai-runs" data-tip="Change it: Settings › AI › Runs with" onClick={() => onSettings('Runs with')}>
                      {runs} · {model}
                    </button>
                  ) : (
                    `${runs} · ${model}`
                  )}{' '}
                  {d?.webOff && (
                    <label data-tip="For the next message only: codex answers it without its web search">
                      · <input type="checkbox" checked={noWeb} onChange={e => setNoWeb(e.target.checked)} /> no web search
                    </label>
                  )}{' '}
                  · {skill ? 'it removes, archives or deletes only what you confirm; never ships or merges' : 'it never archives, deletes, ships or merges'}
                </div>
              )}
            </div>
          </ChatAct.Provider>
          </AiView.Provider>
  )
  useEffect(() => {
    if (!compact) return
    // Esc in it, or with nothing focused and no page or dialog to close: the main window's floating chat stays while
    // Esc goes to a terminal, a page or a dialog
    const f = (e: KeyboardEvent) => escapes(e) && (!box.current || box.current.contains(document.activeElement) || (document.activeElement === document.body && !document.querySelector('.settings-page, .overlay'))) && closeRef.current()
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [compact])
  if (compact)
    return (
      <div className={`ai-window ${d?.busy ? 'busy' : ''}`} role="dialog" aria-label="Laki AI" ref={box}>
        <div className="ai-win-head drag">
          <span className="ai-mark">
            <Icon name="ai" size={14} />
          </span>
          <span className="ai-title">
            <b>Laki AI</b>
            <span className="ai-sub">{d?.busy ? 'Working…' : ready ? runs : 'not set up'}</span>
          </span>
          <span className="grow" />
          <button className="ai-new nodrag" disabled={!d?.chat.length || d.busy} data-tip="Start a new conversation" onClick={newChat}>
            <Icon name="plus" size={12} /> New chat
          </button>
          <IconButton icon="x" title="Close (Esc)" className="nodrag" onClick={onClose} />
        </div>
        <div className="ai-page">{thread}</div>
      </div>
    )
  return (
    <Page
      title="Laki AI"
      head={
        <>
          {sideBtn}
          <b>Laki AI</b>
        </>
      }
      onClose={onClose}
      wide
      flush
      esc={false} /* a page to stay on: Esc is the prompt's, never a close */
    >
      <div className="ai-page ai-split">
        <aside className="ai-chats" aria-label="Chats" hidden={!side}>
          <button className="ai-new primary" disabled={!d?.chat.length || d.busy} data-tip={d?.busy ? 'It works on this one: stop it first' : 'Start a new conversation: this one stays below'} onClick={newChat}>
            <Icon name="plus" size={12} /> New chat
          </button>
          <div className="ai-chats-head">Chats</div>
          {/* by last word said, this one among them: taking another up leaves the order as it was */}
          {[{ at: d?.chat.length ? Math.max(0, ...d.chat.map(m => m.at ?? 0)) : Infinity }, ...past].sort((a, b) => b.at - a.at).map(c =>
            'id' in c ? (
              <div key={c.id} className="ai-chat-row">
                <button className="ai-chat" disabled={d?.busy} data-tip={d?.busy ? 'It works on this chat: stop it first' : c.title} onClick={() => openPast(c.id)}>
                  <span className="ai-chat-title">{c.title}</span>
                  <span className="ai-chat-at">{ago(c.at)}</span>
                </button>
                <IconButton icon="trash" title="Delete this chat" className="ai-chat-rm" onClick={() => rmPast(c)} />
              </div>
            ) : (
              <button key="now" className="ai-chat on" aria-current="true" onClick={() => setTab('chat')}>
                <span className="ai-chat-title">{firstAsk ? firstAsk.text.trim().split('\n')[0] || 'An image' : 'New chat'}</span>
                <span className="ai-chat-at">{d?.busy ? 'working…' : c.at === Infinity ? 'now' : ago(c.at)}</span>
              </button>
            ),
          )}
          {!past.length && <p className="muted small ai-chats-none">Chats you end with New chat stay here: a click takes one up again.</p>}
        </aside>
        <div className="ai-main">
        <div className="ai-bar">
          <div className="seg" role="tablist">
            {(['chat', 'calls', 'info'] as const).map(k => (
              <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
                {k === 'chat' ? 'Chat' : k === 'calls' ? 'Calls' : 'Info'}
                {k === 'calls' && !!d?.calls.length && <span className="muted"> {d.calls.length}</span>}
              </button>
            ))}
          </div>
          <span className="grow" />
          {t && cost && backend !== 'codex' && (
            <span className="muted small ai-today" data-tip={`This month: ${money(t.month.cost)}, ${t.month.calls} asks`}>
              today {money(t.today.cost)}
            </span>
          )}
        </div>

        {tab === 'chat' ? (
          thread
        ) : tab === 'calls' ? (
          <div className="ai-thread">
            <div className="ai-col wide">
              {d?.calls.length ? (
                <div className="sched-list ai-calls">
                  {d.calls.map(c => (
                    <div key={c.at} className="ai-call" data-tip={c.error ? `Failed: ${c.error}` : c.ask}>
                      <span className={`ai-ok ${c.ok ? 'ok' : 'bad'}`} role="img" aria-label={c.ok ? 'ok' : 'failed'}><Icon name={c.ok ? 'check' : 'x'} size={12} /></span>
                      <span className="ai-ask">{c.ask || '(an image)'}</span>
                      {cost && <span className="mono">{c.backend === 'codex' || c.backend === 'grok' || c.backend === 'gemini' || c.backend === 'opencode' ? 'plan' : c.backend === 'apple' ? 'free' : money(c.cost)}</span>}
                      <span className="ai-meta">
                        {AI_FROM[aiFromOf(c)]} · {c.backend === 'apple' ? "Apple's model" : c.backend === 'cursor' ? 'Cursor' : BACKENDS[c.backend]} · <span className="mono">{c.model}</span> · {c.ask === VOICE_ASK ? 'talk: ' : <>{tokens(c.in)}{c.cachedIn ? ` (${tokens(c.cachedIn)} cached)` : ''} → {tokens(c.out)} tokens · </>}{(c.ms / 1000).toFixed(1)}s
                        {c.web && ' · no web search'} · {ago(c.at)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="sched-empty ai-none">
                  <Icon name="ai" size={18} />
                  <span>
                    <b>No asks yet</b>
                    <span className="muted small">Each ask is logged here: tokens, cost, how long it took.</span>
                  </span>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="ai-thread">
            <div className="ai-col ai-info">
              <section>
                <h4>How it runs</h4>
                <div className="ai-run">
                  <b>{runs}</b>
                  <span className="mono muted">{model}</span>
                </div>
                <p>{PAYS[backend]}</p>
                <p className="muted">{SESSION[backend]}</p>
                {onSettings && (
                  <button className="link" onClick={() => onSettings()}>
                    <Icon name="settings" size={12} /> Change in Settings
                  </button>
                )}
              </section>
              <section>
                <h4>Spent</h4>
                <div className="ai-spent">
                  <div>
                    <b>{cost ? money(t?.today.cost ?? 0) : `${t?.today.calls ?? 0} asks`}</b>
                    <span>
                      today{cost ? ` · ${t?.today.calls ?? 0} asks` : ''} · {tokens((t?.today.in ?? 0) + (t?.today.out ?? 0))} tokens
                    </span>
                  </div>
                  <div>
                    <b>{cost ? money(t?.month.cost ?? 0) : `${t?.month.calls ?? 0} asks`}</b>
                    <span>this month{cost ? ` · ${t?.month.calls ?? 0} asks` : ''}</span>
                  </div>
                </div>
                <button className="link" onClick={() => setTab('calls')}>
                  Every call →
                </button>
              </section>
              <section>
                <h4>What it can do</h4>
                <ul>
                  {[...CAN, ...(skill ? SKILL_CAN : [])].map(x => (
                    <li key={x}>
                      <Icon name="check" size={11} /> {x}
                    </li>
                  ))}
                </ul>
                <p className="muted">{skill ? "Laki's skill is on (Settings › AI). " : ''}It never archives or deletes workspaces, ships or merges: those stay yours.</p>
              </section>
            </div>
          </div>
        )}
        </div>
      </div>
    </Page>
  )
}

// the conversation with each run of tool calls as one group (the Specs page's chats too)
export const turns = (chat: AiMsg[]) =>
  chat.reduce<(AiMsg | AiMsg[])[]>((out, m) => {
    const last = out[out.length - 1]
    if (m.role !== 'tool') out.push(m)
    else if (Array.isArray(last)) last.push(m)
    else out.push([m])
    return out
  }, [])

const toolName = (m: AiMsg) =>
  m.text
    .split(' ')[0]
    .replace(/^laki_/, '')
    .replace(/_/g, ' ')

// the extensions a turn's tools made or changed: each one's page, a click away
export function Made({ list }: { list: AiMsg[] }) {
  const made = [...new Set(list.flatMap(m => (/^laki_extension_(write|set|on) /.test(m.text) ? (/"id":"([a-z0-9-]+)"/.exec(m.text)?.slice(1) ?? []) : [])))] // a write's args hold its files: no parse; a quote in them is escaped, so only a key matches
  if (!made.length) return null
  return (
    <div className="ai-made">
      {made.map(id => (
        <button key={id} className="sm" onClick={() => openExternal(`laki://settings/widgets/${encodeURIComponent(id)}`)}>
          <Icon name="panel" size={11} /> {id}: its page
        </button>
      ))}
    </div>
  )
}

// a turn's tools, folded: their names in a line; open, each with what it was given. live: the turn is still at
// work (a spinner: only calls are kept, so which one runs, if any, isn't known)
export function Tools({ list, live }: { list: AiMsg[]; live?: boolean }) {
  const names = [...new Set(list.map(toolName))]
  return (
    <>
    <details className={`ai-tools ${live ? 'live' : ''}`}>
      <summary>
        {live ? <span className="btn-spin" /> : <Icon name="gear" size={11} />}
        <span>
          {list.length === 1 ? `Used ${names[0]}` : `Used ${list.length} tools: ${names.slice(0, 4).join(', ')}${names.length > 4 ? '…' : ''}`}
        </span>
        <Icon name="chevronRight" size={10} />
      </summary>
      {list.map((m, i) => {
        const a = m.text.slice(m.text.indexOf(' ') + 1)
        const to = target(a)
        return (
          <div key={i} className="ai-tool" data-tip={a.length > 100 ? a : undefined}>
            <b>{toolName(m)}</b> <span className="mono">{a === '{}' || a === m.text ? '' : a.slice(0, 100)}</span>
            {to && (
              <button className="link" onClick={() => openExternal(wsLink(...to))}>
                Open
              </button>
            )}
          </div>
        )
      })}
    </details>
    {!live && <Made list={list} />}
    </>
  )
}

// the workspace (and tab) a tool call was about: its ws, or send's target (<ws> or <ws>/<tab>)
function target(args: string): [string, string?] | undefined {
  try {
    const a = JSON.parse(args)
    if (typeof a.ws === 'string') return [a.ws]
    if (typeof a.target === 'string') return a.target.split('/') as [string, string?]
  } catch {}
}

// a message's pasted images: thumbnails, a click shows one big; one no longer kept (Settings › AI › Keep pasted images): a
// chip. ponytail: the SHOWN_MAX last read kept as data URLs in memory (the oldest goes); a failed read is asked again
const shown = new Map<string, Promise<string>>()
const SHOWN_MAX = 40
const imageOf = (path: string) => {
  let p = shown.get(path)
  if (p) shown.delete(path) // to the newest end
  else p = api.call<string>('aiImage', { path })
  shown.set(path, p)
  p.catch(() => shown.get(path) === p && shown.delete(path))
  for (const k of shown.keys()) if (shown.size > SHOWN_MAX) shown.delete(k)
  return p
}
export function Thumbs({ paths }: { paths: string[] }) {
  const [urls, setUrls] = useState<(string | null)[]>([])
  const [big, setBig] = useState<string | null>(null)
  useEffect(() => {
    let on = true
    void Promise.all(paths.map(p => imageOf(p).catch(() => null))).then(u => on && setUrls(u))
    return () => void (on = false)
  }, [paths.join('\n')])
  const gone = urls.filter(u => u === null).length
  return (
    <span className="ai-thumbs">
      {urls.map((u, i) =>
        u ? (
          <button key={i} type="button" className="ai-thumb" data-tip="Show it big" onClick={e => openFrom(e.currentTarget, () => setBig(u))}>
            <img src={u} alt={`Image ${i + 1}`} />
          </button>
        ) : null,
      )}
      {(!urls.length || gone > 0) && (
        <span className="tag" data-tip={urls.length ? 'Not kept any more: Settings › AI › Keep pasted images' : undefined}>
          <Icon name="image" size={11} /> {urls.length ? gone : paths.length} image{(urls.length ? gone : paths.length) > 1 ? 's' : ''}
        </span>
      )}
      {big && (
        <MediaBig items={urls.flatMap((u, i) => (u ? [{ src: u, name: paths[i].split('/').pop() ?? 'image', path: paths[i] }] : []))} at={urls.filter(Boolean).indexOf(big)} onClose={() => closeTo(() => setBig(null))} />
      )}
    </span>
  )
}

// the questions still open: none of yours after them (an older one's moment has passed; A183: a wake-up isn't yours), but one Laki acts on itself (a
// removal, a run: ask.act) stays open until it's answered, so several are answered in any order
export const openAsks = (chat: AiMsg[] = []) => (live => new Set(chat.flatMap((m, i) => (m.ask && (live(m, i) || (m.ask.act && !m.ask.perm)) ? [m.ask.id] : []))))(asksLive(chat))

// A333: a message refused past today's spend cap (cap.ts dayMay's words): Add beside them, then it's sent again by you
export function DayMore({ err, said }: { err: string; said: (s: string) => void }) {
  const usd = Number(/, or add \$([\d.]+) to today's/.exec(err)?.[1])
  if (!usd) return null
  return (
    <button type="button" className="small" onClick={() => void api.call<{ over: boolean }>('dayMore', { usd }).then(r => said(r.over ? `$${usd} more today, and it's still over: add again` : ''), (e: Error) => said(e.message))}>
      Add ${usd} today
    </button>
  )
}

// a wake-up's events (its '- ' lines), not the quoted answers' own (inside a fence: shared/fence.ts, as long as it needs)
const lakiLines = (text: string) => {
  let fence = ''
  return text.split('\n').filter(l => (fence ? (l === fence && (fence = ''), false) : (f => (f ? ((fence = f), false) : l.startsWith('- ')))(/^`{3,}/.exec(l)?.[0]))).map(l => l.slice(2).replace(/:$/, '')).join(' · ')
}
// stamp (a bot's chat): its time above it as the pointer is over it (today's: the time; before: the day too), the full
// date in its tip
const Stamp = ({ at }: { at: number }) => (
  <time className="ai-at" dateTime={new Date(at).toISOString()} title={new Date(at).toLocaleString()}>
    {new Date(at).toDateString() === new Date().toDateString() ? clock(at) : dayClock(at)}
  </time>
)
// F15: a chat's laki-ui blocks (UiBlock): its send buttons' words go through the page's chat (AiPage's, a bot's: ChatAct);
// none given (a spec's chat, an extension's), they do nothing
export const ChatAct = createContext<ChatUi | undefined>(undefined)
// U30: the window's view, for a removal card's rows (wsRow.ts): the AI page's and a bot's chat give it
export const AiView = createContext<View | undefined>(undefined)
const saidOf = (i: AiItem) =>
  i.said && (
    <span className={`ai-item-said small ${i.said.startsWith('not ') ? 'warn' : i.said === 'kept' || i.said === '…' ? 'muted' : 'ok'}`} role={i.said.startsWith('not ') ? 'alert' : undefined}>
      {i.said === '…' ? 'working…' : i.said}
    </span>
  )
const NO_ACT: ChatUi = { send: () => {}, fill: () => {} }
// a file's full path in an answer (backticked, a link, bare): a link where this Mac's files are (the app, not remote
// access); a click opens it (main's open-path: a document in its app, a folder in Finder, anything that runs only shown
// there), ⌘-click shows it in Finder
const PATHS = bridge?.openPath
  ? {
      has: (p: string) => (p.startsWith('/') ? p : undefined),
      open: (path: string, _line?: number, finder?: boolean) => void said((finder && bridge!.reveal ? bridge!.reveal(path).then(ok => ok || 'missing') : bridge!.openPath!(path)).then(r => { if (r === 'missing') throw new Error(`not on this Mac: ${path}`) }), "Couldn't open it"),
      tip: 'click: open it · ⌘-click: show in Finder',
    }
  : undefined
// U11: several clarifying questions on one card: an option or Skip for each, one Submit (aiAnswer's picks: one message);
// answered, its picks on a line
export type Picks = (number | null)[]
function AskMany({ ask, busy, onSend }: { ask: AiAsk; busy: boolean; onSend: (picks: Picks) => void }) {
  const qs = ask.questions!
  const [picks, setPicks] = useState<(number | null | undefined)[]>(() => qs.map(() => undefined))
  if (ask.picked !== undefined)
    return (
      <div className="ask-many-done muted small">
        <Icon name="check" size={11} />
        <span>{ask.over ? ask.picked : ask.picks ? ask.picks.map((n, i) => (n === null ? 'skipped' : qs[i].options[n])).join(' · ') : `${qs.length} questions: ${ask.picked}`}</span>
      </div>
    )
  const set = (i: number, n: number | null) => setPicks(p => p.map((x, j) => (j === i ? n : x)))
  const left = picks.filter(n => n === undefined).length
  return (
    <div className="ask-many">
      {qs.map((q, i) => (
        <div key={i} role="group" aria-label={q.text}>
          <div className="ask-many-q">
            <span className="muted">{i + 1}.</span> {q.text}
          </div>
          <div className="ai-options">
            {[...q.options, null].map((o, n) => {
              const v = o === null ? null : n
              return (
                <button key={n} type="button" className={`${picks[i] === v ? 'picked' : ''}${o === null ? ' ask-skip' : ''}`} disabled={busy} aria-pressed={picks[i] === v} onClick={() => set(i, v)}>
                  {o !== null && <b>{'ABCD'[n]}</b>}
                  {o ?? 'Skip'}
                </button>
              )
            })}
          </div>
        </div>
      ))}
      <button type="button" className="primary" disabled={busy || left > 0} onClick={() => onSend(picks as Picks)}>
        {left ? `Submit (${left} left)` : 'Submit'}
      </button>
    </div>
  )
}
// act: beside its time over it on hover (F9: a bot's Start a thread); foot: under it (its threads' chips)
// U18: your messages in a chat, for its ↑ history (newest last)
export const yourMsgs = (chat?: AiMsg[]) => (chat ?? []).filter(m => m.role === 'user' && !m.laki && m.at > 0).map(m => ({ text: m.text, at: m.at }))
// A184: what a bot does with no answer, under its question: Wait for me; and once it went, Change (yours as a message)
function AutoLine({ m, chat }: { m: AiMsg; chat: string }) {
  const [change, setChange] = useState(false)
  const { auto, options, picked } = m.ask!
  return (
    <div className="muted small" role="status">
      {autoSays(m.ask!)} · {auto!.done ? change ? options.filter(o => o !== picked).map(o => <button key={o} type="button" className="link small" onClick={() => (setChange(false), void said(api.call('aiAsk', { chat, queue: true, text: `About “${m.text.replace(/\s+/g, ' ').slice(0, 200)}”: ${o}, not ${picked}.` })))}>{o}</button>) : <button type="button" className="link small" onClick={() => setChange(true)}>Change</button> : <button type="button" className="link small" data-tip="It waits for your answer, however long" onClick={() => void said(api.call('botAskWait', { chat, id: m.ask!.id }))}>Wait for me</button>}
    </div>
  )
}
export function Message({ m, link, busy, onPick, stamp, act, foot }: { m: AiMsg; link: (text: string) => string; busy: boolean; onPick: (id: string, n: number, only?: string[], picks?: Picks) => void; stamp?: boolean; act?: ReactNode; foot?: ReactNode }) {
  const at = stamp && m.at > 0 ? <Stamp at={m.at} /> : null
  // several in one question (ask.act.items): a box each, all ticked; the text's first paragraph is the question (its
  // list, there for the model and the CLI, is drawn here as the boxes)
  const items = m.ask?.act?.items
  const src = useMemo(() => uiCap(link(items ? m.text.split('\n\n')[0] : m.text)), [m.text, link, !items]) // F15: its first 4 blocks drawn
  const chatAct = useContext(ChatAct) ?? NO_ACT
  const draw = useMemo(() => (json: string) => <UiBlock json={json} chat={chatAct} inert={!!m.laki} />, [chatAct, !!m.laki])
  // V22: its pictures and videos, from what its chat may show (the daemon's aiMedia); none for a chat that gives no chat
  const media = useMemo(() => (chatAct.chat === undefined ? undefined : (refs: string[], p: ReactNode) => <MediaRow chat={chatAct.chat!} refs={refs} fallback={p} />), [chatAct.chat])
  // the pictures and videos it names among its words (a list's line, a sentence): a row under it, those its chat may show
  const named = useMemo(() => (chatAct.chat === undefined ? [] : mediaNamed(markdown(src))), [src, chatAct.chat])
  const [off, setOff] = useState<Set<string>>(new Set()) // the ones unticked
  const ticked = items?.filter(i => !off.has(i.id)) ?? []
  const answered = m.ask?.picked !== undefined
  const tick = (id: string, on: boolean) => setOff(s => (x => (on ? x.delete(id) : x.add(id), x))(new Set(s)))
  // U30: an archive's or a delete's rows as the sidebar's bulk ask draws them (its workspace from the view, what it would
  // lose from the daemon's count) and their sum over them; one no longer in the view, or an older daemon: its line
  const view = useContext(AiView)
  const kind = m.ask?.act?.kind
  const runCode = useContext(RunCode)
  const rows = useMemo(() => (items && view && (view.api ?? 0) >= 355 && (kind === 'archive' || kind === 'delete') ? items.map(i => (w => (w && i.ws ? wsRiskRow(w, view, kind === 'archive', i.lose) : undefined))(view.workspaces.find(x => x.id === i.ws))) : undefined), [items, view, kind])
  const risk = useMemo(() => (r => (r.length > 1 ? { ...bulkRisk(r.map(x => x.state), kind === 'archive'), ids: r.map(x => x.row.id) } : undefined))(rows?.filter(x => !!x) ?? []), [rows, kind])
  // a bot's laki_bot_vault_ask: its value typed here, masked, straight to botVaultSet (the window's); then Save answers
  const vault = m.ask?.act?.kind === 'vault' ? m.ask.act : undefined
  const may = (n: number) => kind !== 'batch' || batchMay(m.ask!.act!.text, n, !!bridge, api.answerOnly) // S85
  const [secret, setSecret] = useState('')
  const [inBody, setInBody] = useState(false) // May go in the body: the user's tick here, never the bot's word
  const [ends, setEnds] = useState('') // A341: the day it ends, if you know it
  const [vaultErr, setVaultErr] = useState('')
  const pick = (n: number) =>
    vault && n === 0
      ? void (({ name, note, sites }: { name: string; note?: string; sites: string[] }) => api.call('botVaultSet', { id: vault.id, name, note, sites, value: secret, body: inBody, ...(ends && { ends }) }))(JSON.parse(vault.text ?? '{}')).then(() => (setSecret(''), onPick(m.ask!.id, 0)), (e: Error) => setVaultErr(e.message))
      : onPick(m.ask!.id, n, items && n === 0 && off.size ? ticked.map(i => i.id) : undefined)
  if (m.role === 'error')
    return (
      <div className="ai-msg ai-error">
        {at}
        {m.text}
      </div>
    )
  // a bot's wake-up (Bots): Laki's small line of what happened, the whole of it (the quoted answers) a click away
  if (m.laki)
    return (
      <details className="ai-laki">
        <summary>
          {at}
          <b>Laki</b> {lakiLines(m.text)}
          {m.spent && <span className="muted" data-tip="What the turn this began took: tokens in and out, and their price when it's known"> · {tokens(m.spent.tokens)}{m.spent.plan ? ' · in your plan' : m.spent.usd !== undefined ? ` · $${m.spent.usd.toFixed(2)}` : ''}</span>}
        </summary>
        <UiBlocks.Provider value={draw}>
          <Markdown src={uiCap(m.text.split('\n').slice(1).join('\n'))} chat />
        </UiBlocks.Provider>
        {foot}
      </details>
    )
  if (m.role === 'user')
    return (
      <div className="ai-msg ai-user">
        {at}
        {act}
        {m.text}
        {!!m.images?.length && <Thumbs paths={m.images} />}
        {foot}
      </div>
    )
  return (
    <div className="ai-msg ai-answer" data-ask={m.ask?.id /* U10: the bot chat's docked bar's Open scrolls here */}>
      <span className="ai-mark small">
        <Icon name="ai" size={13} />
      </span>
      <div className="ai-body">
        {at}
        {act}
        <UiBlocks.Provider value={draw}>
          <ChatMedia.Provider value={media}>
            <FileRefs.Provider value={PATHS}>
              {m.ask?.questions ? <AskMany ask={m.ask} busy={busy} onSend={picks => onPick(m.ask!.id, 0, undefined, picks)} /> : <RunCode.Provider value={kind === 'run' ? undefined : runCode /* U365: its Yes runs it, in the tab it names */}><Markdown src={src} chat /></RunCode.Provider>}
            </FileRefs.Provider>
          </ChatMedia.Provider>
        </UiBlocks.Provider>
        {named.length > 0 && <MediaRow chat={chatAct.chat!} refs={named} fallback={null} some />}
        {!!m.images?.length && <Thumbs paths={m.images} /> /* a screenshot it took (laki_screenshot) */}
        {items && (
          <>
            {!answered && items.length > 3 && (
              <div className="ai-items-head small muted">
                {ticked.length} of {items.length} ticked
                <button type="button" className="link small" disabled={busy || !off.size} onClick={() => setOff(new Set())}>
                  All
                </button>
                <button type="button" className="link small" disabled={busy || !ticked.length} onClick={() => setOff(new Set(items.map(i => i.id)))}>
                  None
                </button>
              </div>
            )}
            {risk && !answered && (
              <div className={`ask-verdict ${risk.tone}`} role="status">
                <Icon name={risk.tone === 'ok' ? 'checkCircle' : risk.tone === 'warn' ? 'alertCircle' : 'xCircle'} />
                <span className="grow">{risk.text}</span>
                {risk.risky.some(k => !off.has(risk.ids[k])) && (
                  <button type="button" className="link small" disabled={busy} onClick={() => setOff(s => new Set([...s, ...risk.risky.map(k => risk.ids[k])]))}>
                    Untick risky ones
                  </button>
                )}
              </div>
            )}
            <div className="ai-items" role="group" aria-label="Which ones">
              {items.map((i, k) => (r => r ? (
                <AskRowView key={i.id} r={r.row} on={answered ? i.said !== 'kept' : !off.has(i.id)} disabled={busy || answered} onTick={y => tick(i.id, y)} said={saidOf(i)} />
              ) : (
                <label key={i.id} className={`ai-item ${answered ? 'done' : ''}`}>
                  <input type="checkbox" checked={answered ? i.said !== 'kept' : !off.has(i.id)} disabled={busy || answered} onChange={e => tick(i.id, e.target.checked)} />
                  <span className="ai-item-name">
                    {i.label}
                    {(i.note || i.text) && <span className="muted small"> {[i.note, i.text && `loses ${i.text}`].filter(Boolean).join(' · ')}</span>}
                  </span>
                  {saidOf(i)}
                </label>
              ))(rows?.[k]))}
            </div>
          </>
        )}
        {m.ask?.until && !answered && <div className="muted small">Valid until {clock(m.ask.until)}, then nothing is done. Each is looked at again first.</div>}
        {vault && !answered && (
          <div className="ai-vault">
            {!bridge && <span className="muted small">Type it in Laki on your Mac.</span>}
            <input type="password" autoComplete="off" disabled={!bridge} value={secret} placeholder={`${vault.label}'s value`} aria-label={`${vault.label}'s value`} onChange={e => setSecret(e.target.value)} />
            {bridge && (view?.api ?? 0) >= 532 && <label className="row small" title="Optional: Laki tells you 14 days before">Ends <input type="date" value={ends} onChange={e => setEnds(e.target.value)} /></label>}
            <label className="check-row small">
              <input type="checkbox" checked={inBody} onChange={e => setInBody(e.target.checked)} /> May go in the body
            </label>
            {vaultErr && <span className="warn small">{vaultErr}</span>}
          </div>
        )}
        {m.ask && !m.ask.questions && (
          // its options: one pick, then they stay as they were picked
          <div className={`ai-options ${m.ask.looks ? 'looks' : ''}`} role="group" aria-label="Answer">
            {m.ask.options.map((o, n) => (n === m.ask!.options.indexOf(m.ask!.picked ?? '') || may(n)) && (
              <button
                key={o}
                className={m.ask!.picked === o ? 'picked' : m.ask!.act && !['widget', 'run', 'profile', 'restore', 'relay', 'vault'].includes(m.ask!.act.kind) && n === 0 ? 'danger' : m.ask!.perm && n === 0 && m.ask!.picked === undefined ? 'primary' : ''}
                disabled={(busy && !m.ask!.perm) || m.ask!.picked !== undefined || (!!items && n === 0 && !ticked.length) || (!!vault && n === 0 && !secret.trim())} /* a tool its agent asks for: while it works */
                aria-pressed={m.ask!.picked === o}
                onClick={() => pick(n)}
              >
                {(l =>
                  l && (
                    // how it would look (an extension's chat): drawn as the app draws one, nothing in it clickable
                    <span className="ai-look" inert style={l.size ? { width: Math.min(4, l.size[0]) * CELL_W, height: l.size[1] * 64 } : undefined}>
                      <KitBody spec={l.ui as UiSpec} data={l.data ?? {}} cells={l.size ?? null} />
                    </span>
                  ))(m.ask!.looks?.[n])}
                <span className="ai-opt">
                  {m.ask!.picked === o && <Icon name="check" size={11} />} {items && n === 0 && !answered ? o.replace(/\d+$/, String(ticked.length)) : o}{!answered && autoOn(m.ask!.auto, n)}
                </span>
              </button>
            ))}
            {m.ask.over && <span className="muted small">{m.ask.picked}</span>}
            {!answered && !m.ask.options.every((_, n) => may(n)) && <span className="muted small">The rest is answered in Laki on your Mac.</span>}
          </div>
        )}
        {m.ask?.auto && (!answered || m.ask.auto.done) && chatAct.chat && <AutoLine m={m} chat={chatAct.chat} />}
        {foot}
      </div>
    </div>
  )
}
