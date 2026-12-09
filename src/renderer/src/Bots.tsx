// Bots (Labs, settings.bots with Laki AI on; daemon/bots.ts; the rail's Bots, ⌘K, laki://bots/<id>): named assistants
// you give tasks to. The list (each bot's icon, name, last words, state, an unread dot; + New bot), then the picked
// one's Chat (Laki AI's thread for its chat 'bot:<id>': aiState, the ai event, botAsk), Work (the workspaces it started
// and follows: botFollow) or Settings (botSet: name, icon, color, About, Runs with, Projects, Spend a day, Memory,
// Delete). New bot: a starter's About to edit
import { useEffect, useMemo, useRef, useState } from 'react'
import { type AiMsg, BOT_STARTERS, type BotView, EFFORTS, TAB_COLORS, type View, WAKE_MAX } from '../../shared/types'
import { sendKeyName, sendTip } from '../../shared/keys'
import { api, openExternal } from './api'
import { BACKENDS, Message, openAsks, Tools, turns } from './Ai'
import { wsName } from './appCtx'
import { isIconName } from '../../shared/icons'
import { Glyph, rollup, SAID } from './Glyph'
import { linkWorkspaces, wsLink } from './links'
import { dayClock, prPill } from './text'
import { PromptInput, useDraft } from './PromptInput'
import { ask as confirm, colorVar, Icon, IconButton, Page, Switch } from './ui'
import './bots.css'

type ChatData = { chat: AiMsg[]; busy: boolean; queue?: string[] }
const STATE = { working: 'working', asks: 'asks you' } as const
const fail = (set: (e: string) => void) => (e: Error) => set(e.message)
const followed = (view: View, id: string) => view.workspaces.filter(w => w.fromBot?.id === id && !w.archived)
const many = (n: number) => `${n} workspace${n === 1 ? '' : 's'}`

export function BotIcon({ b, size = 14 }: { b: Pick<BotView, 'icon' | 'color'>; size?: number }) {
  return (
    <span className="bot-icon" style={colorVar(b.color)} aria-hidden>
      {b.icon && !isIconName(b.icon) ? b.icon : <Icon name={b.icon && isIconName(b.icon) ? b.icon : 'robot'} size={size} />}
    </span>
  )
}

// at: a bot's id, 'new' (New bot), '' (the first one)
export function BotsPage({ at, view, onClose, onPick }: { at: string; view: View; onClose: () => void; onPick: (id: string) => void }) {
  const bots = view.bots ?? []
  const b = at === 'new' ? undefined : (bots.find(x => x.id === at) ?? (at ? undefined : bots[0]))
  const [tab, setTab] = useState<'chat' | 'work' | 'settings'>('chat')
  const work = b ? followed(view, b.id).length : 0
  return (
    <Page title="Bots" head={<b>Bots</b>} onClose={onClose} wide esc={false /* a page to stay on: Esc is the composer's */}>
      <div className="ai-page ai-split bots-page">
        <aside className="ai-chats bots-list" aria-label="Bots">
          <button className="ai-new primary" onClick={() => onPick('new')}>
            <Icon name="plus" size={12} /> New bot
          </button>
          {bots.map(x => (
            <button key={x.id} className={`ai-chat bot-row${x.id === b?.id ? ' on' : ''}`} aria-current={x.id === b?.id || undefined} onClick={() => onPick(x.id)}>
              <BotIcon b={x} />
              <span className="bot-text">
                <b>{x.name}</b>
                <span className="muted small">{x.off ? 'off' : (x.last ?? x.about.split('\n')[0]) || 'no task yet'}</span>
              </span>
              {x.state !== 'idle' && <span className={`bot-chip ${x.state}`}>{STATE[x.state]}</span>}
              {(n => n > 0 && <span className="bot-chip">{many(n)}</span>)(followed(view, x.id).length)}
              {x.unread && <span className="bot-dot" role="img" aria-label="unread" />}
            </button>
          ))}
        </aside>
        <div className="ai-main">
          {!b ? (
            at && at !== 'new' ? (
              <p className="muted bots-gone">That bot is gone.</p>
            ) : (
              <NewBot onMade={onPick} first={!bots.length} />
            )
          ) : (
            <>
              <div className="ai-bar">
                <BotIcon b={b} />
                <b>{b.name}</b>
                <div className="seg" role="tablist">
                  {(['chat', 'work', 'settings'] as const).map(k => (
                    <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
                      {k === 'chat' ? 'Chat' : k === 'work' ? (work ? `Work ${work}` : 'Work') : 'Settings'}
                    </button>
                  ))}
                </div>
              </div>
              {tab === 'chat' ? <BotChat key={b.id} b={b} view={view} /> : tab === 'work' ? <BotWork key={b.id} b={b} view={view} /> : <BotSettings key={b.id} b={b} view={view} onGone={() => onPick('')} />}
            </>
          )}
        </div>
      </div>
    </Page>
  )
}

// Work: the workspaces it started and follows, by project: each one's status (the sidebar row's mark and word), its PR,
// its wake-ups (WAKE_MAX) or stopped; a click opens it; Stop following, Follow again (botFollow)
function BotWork({ b, view }: { b: BotView; view: View }) {
  const [err, setErr] = useState('')
  const mine = followed(view, b.id)
  if (!mine.length) return <p className="muted bot-work-none">It follows the workspaces it starts: none yet.</p>
  const follow = (ws: string, on: boolean) => (setErr(''), api.call('botFollow', { id: b.id, ws, on }).catch(fail(setErr)))
  return (
    <div className="bot-work">
      {view.projects
        .filter(p => mine.some(w => w.project === p.id))
        .map(p => (
          <section key={p.id} aria-label={p.name}>
            <h4 className="muted small">{p.name}</h4>
            {mine
              .filter(w => w.project === p.id)
              .map(w => {
                const fb = w.fromBot!
                const off = !!(fb.stopped || fb.unfollowed)
                const st = rollup(view.tabs.filter(t => t.workspace === w.id))
                const pill = w.pr && prPill(w.pr)
                return (
                  <div key={w.id} className="bot-work-row">
                    <button className="bot-work-open" onClick={() => openExternal(wsLink(w.id))}>
                      <Glyph s={st} />
                      <b>{wsName(w)}</b>
                      <span className="muted small">{SAID[st]}</span>
                      {pill && <span className={`ws-pill t-${pill.tone}`}>{pill.text}</span>}
                      <span className="muted small bot-wakes">{off ? 'stopped' : `${fb.wakes ?? 0} of ${WAKE_MAX}`}</span>
                    </button>
                    <button className="small" onClick={() => void follow(w.id, off)}>
                      {off ? 'Follow again' : 'Stop following'}
                    </button>
                  </div>
                )
              })}
          </section>
        ))}
      {err && <div className="ai-err">{err}</div>}
    </div>
  )
}

// refused before it asked (bots.ts botMay, ai.ts aiAsk): the text back in the box; any other failure its chat says
const REFUSED = /^(Bots are off|Laki AI is off|Laki AI is busy|Laki AI works in|ask something|the AI is still|no OpenRouter API key|not connected|no bot |\d+ messages wait already)|( is off: turn it on| a day: more tomorrow)/
function BotChat({ b, view }: { b: BotView; view: View }) {
  const chat = `bot:${b.id}`
  const [d, setD] = useState<ChatData>()
  const [err, setErr] = useState('')
  const [text, setText, images, setImages] = useDraft(chat)
  const [saving, setSaving] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  const load = () => api.call<ChatData>('aiState', { chat }).then(r => setD({ chat: r.chat, busy: r.busy, queue: r.queue }), fail(setErr))
  useEffect(() => {
    void load()
    return api.on(m => {
      if (m.ev === 'open') return void load()
      if (m.ev === 'ai' && m.of === chat && m.chat) setD({ chat: m.chat, busy: m.busy, queue: m.queue })
    })
  }, [chat])
  useEffect(() => void end.current?.scrollIntoView({ block: 'end' }), [d?.chat.length, d?.busy]) // void: Chromium's scroll methods return a promise now
  // read here: its unread dot goes
  useEffect(() => void (b.unread && api.call('botSet', { id: b.id, seen: Date.now() }).catch(fail(setErr))), [b.unread, b.id])
  const can = !b.off && !saving && (!!text.trim() || !!images.length)
  const send = () => {
    if (!can) return
    setErr('')
    const sent = { text, images }
    setText('')
    setImages([])
    // refused before it asked (off, its spend a day, Laki AI off): said here, and back in the box
    api.call('botAsk', { id: b.id, text: sent.text, images: sent.images.map(i => i.path), queue: true }).catch(e => {
      if (!REFUSED.test(e.message)) return // it asked, and failed: the chat says so
      setErr(e.message)
      setText(sent.text)
      setImages(sent.images)
    })
  }
  const pick = (id: string, n: number, only?: string[]) => (setErr(''), api.call('aiAnswer', { id, n, chat, only }).catch(fail(setErr)))
  const link = useMemo(() => linkWorkspaces(view.workspaces.filter(w => !w.archived).map(w => ({ id: w.id, name: wsName(w) }))), [view.workspaces])
  const open = openAsks(d?.chat)
  const groups = d ? turns(d.chat) : []
  return (
    <>
      <div className="ai-thread" aria-live="polite">
        <div className="ai-col">
          {!groups.length ? (
            <div className="ai-hello">
              <BotIcon b={b} size={22} />
              <h2>Give {b.name} a task</h2>
              <p className="muted">{b.about.split('\n')[0] || 'It starts workspaces, messages their agents and follows the work.'}</p>
            </div>
          ) : (
            groups.map((g, i) => (Array.isArray(g) ? <Tools key={i} list={g} live={!!d?.busy && i === groups.length - 1} /> : <Message key={i} m={g} link={link} busy={!!d?.busy || (!!g.ask && !open.has(g.ask.id))} onPick={pick} />))
          )}
          {d?.busy && (
            <div className="ai-working">
              <span className="ai-dots">
                <i />
                <i />
                <i />
              </span>
              <span className="ai-shimmer">Working…</span>
              <button className="ai-stop" onClick={() => api.call('botStop', { id: b.id }).catch(fail(setErr))}>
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
                <IconButton icon="x" title="Don't send it" onClick={() => api.call('aiUnqueue', { chat, i, text: q }).catch(fail(setErr))} />
              </div>
            ))}
          </div>
        )}
        <div className={`nw-card nw-composer ai-composer ${b.off ? 'off' : ''}`}>
          <PromptInput
            value={text}
            onChange={setText}
            images={images}
            onImages={setImages}
            save={(data, ext) => api.call<string>('imageSave', { data, ext })}
            onSubmit={send}
            focus
            enter
            onBusy={setSaving}
            rows={2}
            placeholder={b.off ? `${b.name} is off: its Settings` : `A task for ${b.name}…`}
            send={
              <button className="primary ai-send" aria-label={`Send (${sendKeyName()})`} data-tip={d?.busy ? `Queue it (${sendKeyName()}): sent when this answer ends` : sendTip('Send')} disabled={!can} onClick={send}>
                <Icon name="arrowRight" size={14} />
              </button>
            }
          />
        </div>
        {err && <div className="ai-err">{err}</div>}
      </div>
    </>
  )
}

const dayOf = (t: number) => (d => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`)(new Date(t))
function BotSettings({ b, view, onGone }: { b: BotView; view: View; onGone: () => void }) {
  const [err, setErr] = useState('')
  const [mem, setMem] = useState('')
  const set = (o: object) => (setErr(''), api.call('botSet', { id: b.id, ...o }).catch(fail(setErr)))
  const blur = (k: string, was: unknown) => (e: { currentTarget: { value: string } }) => e.currentTarget.value.trim() !== String(was ?? '') && void set({ [k]: e.currentTarget.value })
  const backend = b.backend ?? view.settings.ai?.backend ?? 'openrouter'
  const efforts = backend === 'claude' || backend === 'codex' ? EFFORTS[backend] : undefined
  const projects = view.projects.filter(p => !p.kind)
  const mine = b.projects ?? []
  const spent = b.spent?.day === dayOf(Date.now()) ? b.spent.usd : 0
  const rm = () =>
    void confirm(`Delete ${b.name}?`, { text: 'Its chat goes to the Trash. The workspaces it started stay.', ok: 'Delete', danger: true }).then(y => void (y && api.call('botRm', { id: b.id }).then(onGone, fail(setErr))))
  return (
    <div className="ai-thread">
      <div className="ai-col bot-form">
        <label>
          <span>Name</span>
          <input defaultValue={b.name} maxLength={40} onBlur={blur('name', b.name)} />
        </label>
        <label>
          <span>Icon</span>
          <input className="bot-emoji" defaultValue={b.icon ?? ''} placeholder="🤖" maxLength={16} title="An emoji, or an icon's name (robot, rocket…)" onBlur={blur('icon', b.icon)} />
        </label>
        <div className="bot-field">
          <span>Color</span>
          <div className="bot-colors" role="radiogroup" aria-label="Color">
            {TAB_COLORS.map(c => (
              <button key={c} type="button" role="radio" aria-checked={b.color === c} aria-label={c} className={`bot-color${b.color === c ? ' on' : ''}`} style={colorVar(c)} onClick={() => void set({ color: b.color === c ? null : c })} />
            ))}
          </div>
        </div>
        <label>
          <span>About</span>
          <textarea defaultValue={b.about} rows={6} placeholder="Who it is and how it works: what it does, how it reports, what it leaves to you" onBlur={blur('about', b.about)} />
        </label>
        <div className="bot-field">
          <span>Runs with</span>
          <div className="bot-runs">
            <select value={b.backend ?? ''} onChange={e => void set({ backend: e.target.value || null, effort: null })}>
              <option value="">Settings › AI's ({BACKENDS[(view.settings.ai?.backend ?? 'openrouter') as keyof typeof BACKENDS]})</option>
              {Object.entries(BACKENDS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <input className="mono" defaultValue={b.model ?? ''} placeholder="its model (Settings › AI's)" onBlur={blur('model', b.model)} />
            {efforts && (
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
        </div>
        <div className="bot-field">
          <span>Projects</span>
          <div className="bot-projects">
            {projects.map(p => (
              <label key={p.id} className="bot-check">
                <input type="checkbox" checked={mine.includes(p.id)} onChange={e => void set({ projects: e.target.checked ? [...mine, p.id] : mine.filter(x => x !== p.id) })} /> {p.name}
              </label>
            ))}
            <span className="muted small">{mine.length ? 'It acts only in these.' : 'None ticked: it acts in every project.'}</span>
          </div>
        </div>
        <label>
          <span>Spend a day</span>
          <span className="bot-cap">
            $<input type="number" min={0.01} max={1000} step={0.5} defaultValue={b.cap ?? ''} placeholder="no limit" onBlur={e => e.currentTarget.value !== String(b.cap ?? '') && void set({ cap: e.currentTarget.value === '' ? null : Number(e.currentTarget.value) })} />
            <span className="muted small">today ${spent.toFixed(2)}{backend === 'codex' ? ' (codex says no cost)' : ''}</span>
          </span>
        </label>
        <div className="bot-field">
          <span>Memory</span>
          <div className="bot-memory">
            {b.memory?.map(m => (
              <div key={`${m.id}:${m.text}`} className="bot-mem">
                {m.auto && <span className="muted small" data-tip="It kept this itself (laki_bot_remember)">learned</span>}
                <input className="grow" defaultValue={m.text} aria-label="What it keeps in mind" onBlur={e => e.currentTarget.value.trim() !== m.text && void set({ memory: e.currentTarget.value.trim() ? b.memory!.map(x => (x.id === m.id ? { ...x, text: e.currentTarget.value } : x)) : b.memory!.filter(x => x.id !== m.id) })} />
                <IconButton icon="x" title="Forget it" onClick={() => void set({ memory: b.memory!.filter(x => x.id !== m.id) })} />
              </div>
            ))}
            <input value={mem} placeholder="Something it should keep in mind (Enter)" onChange={e => setMem(e.target.value)} onKeyDown={e => e.key === 'Enter' && mem.trim() && void set({ memory: [...(b.memory ?? []), { text: mem }] }).then(() => setMem(''))} />
          </div>
        </div>
        {(tasks => (
          <div className="bot-field">
            <span>Scheduled tasks</span>
            <div className="bot-projects">
              {tasks.map(s => (
                <button key={s.id} type="button" className="bot-work-open" onClick={() => openExternal(`laki://schedules?edit=${encodeURIComponent(s.id)}`)}>
                  <Icon name="clock" size={12} />
                  <b>{s.name || s.prompt.split('\n')[0]}</b>
                  <span className="muted small bot-wakes">{s.on && s.next ? `next ${dayClock(s.next)}` : (s.pausedWhy ?? 'off')}</span>
                </button>
              ))}
              <span className="muted small">{tasks.length ? 'Each asks it in its chat at its times.' : 'None: Scheduled tasks › New, Run with › this bot.'}</span>
            </div>
          </div>
        ))((view.schedules ?? []).filter(s => s.askBot === b.id && !s.archived))}
        <Switch className="switch-row" on={!b.off} onChange={on => void set({ off: !on })}>
          <span>On: it takes tasks</span>
        </Switch>
        {err && <div className="ai-err">{err}</div>}
        <div>
          <button type="button" className="danger" onClick={rm}>
            Delete bot…
          </button>
        </div>
      </div>
    </div>
  )
}

function NewBot({ onMade, first }: { onMade: (id: string) => void; first: boolean }) {
  const [name, setName] = useState('')
  const [icon, setIcon] = useState('')
  const [about, setAbout] = useState('')
  const [err, setErr] = useState('')
  const make = () => api.call<BotView>('botAdd', { name, icon, about }).then(b => onMade(b.id), fail(setErr))
  return (
    <div className="ai-thread">
      <div className="ai-col bot-form">
        <h2>New bot</h2>
        <p className="muted">{first ? 'A bot is an assistant you give tasks to by name: it starts workspaces, messages their agents and follows the work. ' : ''}Start from one of these, or from nothing.</p>
        <div className="bot-starters">
          {BOT_STARTERS.map(s => (
            <button key={s.name} type="button" className={`bot-starter${name === s.name ? ' on' : ''}`} onClick={() => (setName(s.name), setIcon(s.icon), setAbout(s.about))}>
              <span className="bot-icon">{s.icon}</span>
              <b>{s.name}</b>
              <span className="muted small">{s.about.split('. ')[0]}.</span>
            </button>
          ))}
        </div>
        <label>
          <span>Name</span>
          <input value={name} maxLength={40} placeholder="Helper" onChange={e => setName(e.target.value)} />
        </label>
        <label>
          <span>Icon</span>
          <input className="bot-emoji" value={icon} maxLength={16} placeholder="🤖" onChange={e => setIcon(e.target.value)} />
        </label>
        <label>
          <span>About</span>
          <textarea value={about} rows={6} placeholder="Who it is and how it works: what it does, how it reports, what it leaves to you" onChange={e => setAbout(e.target.value)} />
        </label>
        {err && <div className="ai-err">{err}</div>}
        <div>
          <button type="button" className="primary" disabled={!name.trim()} onClick={() => void make()}>
            Make the bot
          </button>
        </div>
      </div>
    </div>
  )
}
