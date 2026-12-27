// A phone's (App's .narrow, ≤640px) bottom tab bar and its More sheet, and the drawer's swipes. The bar: the first four
// of the rail's items (Projects first, with the Needs you count) and More, five equal columns, each an icon over its
// label, a floating glass capsule 49px high over the bottom safe area; as a page scrolls down it folds to its icons
// (data-folded: text.ts barFold), up, at the top or with the keyboard's focus in it it unfolds. Hidden while the
// keyboard is up (main.tsx' html[data-kb]) or a dialog covers the page (styles.css). More: a sheet with the rest, AI
// and Settings, and Quiet. With Laki recording your voice (Cloud or Local), a talk button over it (PhoneTalk)
import { useEffect, useRef, useState } from 'react'
import { barFold, type BarFold } from './text'
import { quietChoices, quietUntil } from '../../shared/tray'
import type { IconName } from './ui'
import { Icon, keep, load, Num, trapTab } from './ui'
import { still } from './motion'
import type { RemindAsk, RemindCall } from '../../shared/remindSaid'
import { CUT_MS, type Heard, heardNotes, liveLine, liveUsd, phoneCall, type PhoneCall, type PhoneRun, type PopupTalk, quietWatch, routeOf, type RouteBot, type RouteTab, talkFlows, VOICE_MAX_MS, VOICE_SHORT_MS } from '../../shared/talk'
import { pillAnswer, speakable } from '../../shared/speak'
import { utter } from './say'
import { levels, MIC, recordMic, wavB64 } from './voiceRec'
import type { LiveSaid } from './voiceCloudLive'
import { api } from './api'
import type { WorkflowItem } from '../../shared/workflow'
import type { PhoneSent, WorkspaceView } from '../../shared/types'
import { wsName } from './appCtx'

export type BarItem = { key: string; icon: IconName; label: string; on: boolean; run: () => void; n?: number }
export type QuietApi = { until?: number; set: (o: { off?: true; minutes?: number; until?: number }) => void }

export const BAR_FIT = 4 // the items before More

// M17: the files agents (or you) sent to your phone (Workspace.phone), every workspace's, newest first: over the bar till
// you open one or close it, and in More. A click opens it in its workspace's Artifacts; img: its page, a picture's only
export type SentFile = PhoneSent & { ws: string; in: string; img?: string }
export const sentToPhone = (all: WorkspaceView[], page: (w: WorkspaceView, path: string) => string | undefined): SentFile[] =>
  all.flatMap(w => (w.phone ?? []).map(f => ({ ...f, ws: w.id, in: wsName(w), ...(/\.(png|jpe?g|webp|gif)$/i.test(f.path) && { img: page(w, f.path) }) }))).sort((a, b) => b.at - a.at).slice(0, 10)
const SEEN = 'laki.phoneSent' // the newest one's time as you last opened or closed the strip
const SentRow = ({ files, open }: { files: SentFile[]; open: (f: SentFile) => void }) => (
  <div className="pb-sent-row">
    {files.map(f => (
      <button key={`${f.ws}/${f.path}`} type="button" className="pb-sent-file" title={[f.name, f.caption, f.in].filter(Boolean).join('\n')} onClick={() => open(f)}>
        {f.img ? <img src={f.img} alt="" loading="lazy" onError={e => (e.currentTarget.hidden = true)} /> : <Icon name="file" size={18} />}
        <span className="pb-sent-words">
          <span className="pb-sent-name">{f.name}</span>
          <span className="pb-sent-sub">{f.caption?.split('\n')[0] || f.in}</span>
        </span>
      </button>
    ))}
  </div>
)

// M20: Stop every running turn, in all projects: how many run, and the button dead till that number is typed back (a
// stray tap stops nothing); the daemon's stopAll checks the count again
function StopAll({ n }: { n: number }) {
  const [typed, setTyped] = useState('')
  const [said, setSaid] = useState('')
  const go = () => void api.call<{ stopped: string[] }>('stopAll', { count: n }).then(r => (setTyped(''), setSaid(`Stopped ${r.stopped.length}`)), (e: Error) => setSaid(e.message))
  return (
    <div className="ps-quiet ps-stop">
      <Icon name="stopCircle" size={18} />
      <span className="ps-label" title={said || undefined}>{said || `${n} turn${n === 1 ? '' : 's'} running, all projects. Type ${n} to stop all`}</span>
      <input inputMode="numeric" aria-label={`Type ${n} to stop every running turn`} value={typed} onChange={e => (setSaid(''), setTyped(e.target.value.replace(/\D/g, '').slice(0, 3)))} />
      <button type="button" disabled={Number(typed) !== n} onClick={go}>Stop all</button>
    </div>
  )
}

export function PhoneBar({ items, quiet, talk, sent = [], onSent, running = 0 }: { items: BarItem[]; quiet: QuietApi; talk?: PhoneTalkCtx; sent?: SentFile[]; onSent?: (f: SentFile) => void; running?: number }) {
  const [seen, setSeen] = useState(() => load(SEEN, 0))
  const fresh = sent.filter(f => f.at > seen)
  const saw = () => fresh[0] && (keep(SEEN, fresh[0].at), setSeen(fresh[0].at))
  const openSent = (f: SentFile) => (saw(), setMore(false), onSent?.(f))
  const [more, setMore] = useState(false)
  const head = items.slice(0, BAR_FIT)
  const rest = items.slice(BAR_FIT)
  const moreOn = rest.some(x => x.on)
  const moreN = rest.reduce((a, x) => a + (x.n ?? 0), 0)
  // U69: a modal sheet: its first row has the keyboard, Tab stays in it, and More has it back as it closes (unless
  // something else took it meanwhile)
  const sheet = useRef<HTMLDivElement>(null)
  const moreBtn = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!more) return
    sheet.current?.querySelector<HTMLElement>('button')?.focus()
    const k = (e: KeyboardEvent) => (e.key === 'Escape' ? (e.preventDefault(), e.stopPropagation(), setMore(false)) : e.key === 'Tab' && sheet.current && trapTab(e, sheet.current))
    window.addEventListener('keydown', k, true)
    return () => {
      window.removeEventListener('keydown', k, true)
      const at = document.activeElement
      if (!at || at === document.body || sheet.current?.contains(at)) moreBtn.current?.focus()
    }
  }, [more])
  const go = (x: BarItem) => (setMore(false), x.run())
  // any scroller's scroll (capture: scroll doesn't bubble; passive), each scroller its own baseline; not the bar's or
  // More's own
  const [folded, setFolded] = useState(false)
  const fold = useRef<{ s: BarFold; at: EventTarget | null }>({ s: { y: 0, down: 0, folded: false }, at: null })
  const step = (e: { y: number } | 'focus') => setFolded((fold.current.s = barFold(fold.current.s, e)).folded)
  useEffect(() => {
    const on = (e: Event) => {
      const el = e.target instanceof Element ? e.target : document.scrollingElement
      if (!el || el.closest('.phone-bar, .phone-sheet')) return
      if (el !== fold.current.at) (fold.current.at = el), (fold.current.s = { ...fold.current.s, y: el.scrollTop })
      step({ y: el.scrollTop })
    }
    document.addEventListener('scroll', on, { capture: true, passive: true })
    return () => document.removeEventListener('scroll', on, true)
  }, [])
  const cell = (x: BarItem) => (
    <button key={x.key} type="button" className={`pb-item ${x.on ? 'on' : ''}`} aria-current={x.on ? 'page' : undefined} aria-label={x.n ? `${x.label}: ${x.n}` : x.label} onClick={() => go(x)}>
      <span className="pb-icon">
        <Icon name={x.icon} size={22} />
        {!!x.n && <span className="pb-badge"><Num value={x.n} /></span>}
      </span>
      <span className="pb-label">{x.label}</span>
    </button>
  )
  return (
    <>
      <nav className="phone-bar" aria-label="Pages" data-folded={folded ? '' : undefined} onFocus={() => step('focus')}>
        {head.map(cell)}
        <button ref={moreBtn} type="button" className={`pb-item ${moreOn || more ? 'on' : ''}`} aria-current={moreOn ? 'page' : undefined} aria-expanded={more} aria-label={moreN ? `More: ${moreN}` : 'More'} onClick={() => setMore(m => !m)}>
          <span className="pb-icon">
            <Icon name="more" size={22} />
            {moreN > 0 && <span className="pb-badge"><Num value={moreN} /></span>}
          </span>
          <span className="pb-label">More</span>
        </button>
      </nav>
      {fresh.length > 0 && (
        <div className="pb-sent" role="region" aria-label="Sent from Mac">
          <SentRow files={fresh} open={openSent} />
          <button type="button" className="icon" aria-label="Close" onClick={saw}><Icon name="x" size={16} /></button>
        </div>
      )}
      {talk && <PhoneTalk t={talk} />}
      {more && (
        <div className="phone-sheet-back" role="presentation" onClick={() => setMore(false)}>
          <div ref={sheet} className="phone-sheet" role="dialog" aria-modal="true" aria-label="More" onClick={e => e.stopPropagation()}>
            {rest.map(x => (
              <button key={x.key} type="button" className={`ps-row ${x.on ? 'on' : ''}`} aria-current={x.on ? 'page' : undefined} onClick={() => go(x)}>
                <Icon name={x.icon} size={18} />
                <span className="ps-label">{x.label}</span>
                {!!x.n && <span className="pb-badge"><Num value={x.n} /></span>}
              </button>
            ))}
            {sent.length > 0 && (
              <div className="ps-sent">
                <span className="ps-label">Sent from Mac</span>
                <SentRow files={sent} open={openSent} />
              </div>
            )}
            {running > 0 && !api.answerOnly && <StopAll n={running} />}
            <div className="ps-quiet">
              <Icon name="moon" size={18} />
              {quiet.until ? (
                <>
                  <span className="ps-label">Quiet {quietUntil(quiet.until)}</span>
                  <button type="button" onClick={() => (quiet.set({ off: true }), setMore(false))}>End</button>
                </>
              ) : (
                <>
                  <span className="ps-label">Quiet</span>
                  {quietChoices().slice(0, 2).map(c => (
                    <button key={c.label} type="button" aria-label={`Quiet ${c.label}`} onClick={() => (quiet.set(c.o), setMore(false))}>
                      {c.label.replace('for ', '')}
                    </button>
                  ))}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}

// the drawer's swipes (touch and pen, not a mouse): from the left edge (.drawer-edge) to the right opens it; on it (or
// its scrim) to the left closes it. The direction is settled once the finger has moved 10px: a mostly vertical move is
// a scroll and nothing more. Sideways, the drawer follows the finger (an inline transform on .sidebar, the scrim's
// opacity with it: no render per frame; .app[data-dragging] holds its transition and entry animation off); let go, it
// opens or closes by how far it went (past 35% of its width) or by a flick (0.45 px/ms), and --spring-soft carries it
// the rest of the way (styles.css; none with Reduce motion). An opening drag opens it at once, so it's there to follow
export function useDrawerSwipe(on: boolean, open: boolean, set: (open: boolean) => void) {
  const now = useRef({ open, set })
  now.current = { open, set }
  useEffect(() => {
    if (!on) return
    let s: { x: number; y: number; id: number; was: boolean; lock?: 'x' | 'y'; dx: number; v: number; t: number } | null = null
    let done: ReturnType<typeof setTimeout> | undefined
    const els = () => ({ app: document.querySelector<HTMLElement>('.app.narrow'), side: document.querySelector<HTMLElement>('.narrow .sidebar'), back: document.querySelector<HTMLElement>('.side-backdrop') })
    const place = (dx: number) => {
      const { side, back } = els()
      if (!side) return
      const w = side.offsetWidth || 1
      const x = Math.min(0, Math.max(-w, (s!.was ? 0 : -w) + dx))
      side.style.transform = `translate3d(${x}px, 0, 0)`
      if (back) back.style.opacity = String((w + x) / w)
    }
    const clear = () => {
      const { app, side, back } = els()
      app?.removeAttribute('data-dragging')
      side?.style.removeProperty('transform')
      back?.style.removeProperty('opacity')
    }
    // let go (or cancelled: back as it was): opened, the inline transform goes and the spring takes it home; closed, it
    // glides out first, then goes
    const settle = (opened: boolean) => {
      const { app, side, back } = els()
      app?.removeAttribute('data-dragging')
      if (opened) return clear(), now.current.open || now.current.set(true)
      if (side) side.style.transform = 'translate3d(-100%, 0, 0)'
      if (back) back.style.opacity = '0'
      const ms = still() ? 0 : parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--t-spring-soft')) || 350
      done = setTimeout(() => ((done = undefined), now.current.set(false), clear()), ms)
    }
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' || !(e.target instanceof Element) || s || done) return // a closing glide goes on to its end
      const open = now.current.open
      if (open ? !e.target.closest('.sidebar, .side-backdrop') || e.target.closest('.need-row') /* its own swipe: seen */ : !e.target.closest('.drawer-edge')) return
      s = { x: e.clientX, y: e.clientY, id: e.pointerId, was: open, dx: 0, v: 0, t: e.timeStamp }
    }
    const move = (e: PointerEvent) => {
      if (!s || e.pointerId !== s.id || s.lock === 'y') return
      const [dx, dy] = [e.clientX - s.x, e.clientY - s.y]
      if (!s.lock) {
        if (Math.hypot(dx, dy) < 10) return
        s.lock = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
        if (s.lock === 'y') return
        els().app?.setAttribute('data-dragging', '')
        if (!s.was) now.current.set(true) // there to follow from the next move
      }
      const dt = e.timeStamp - s.t
      if (dt > 0) s.v = 0.6 * ((dx - s.dx) / dt) + 0.4 * s.v // px/ms, smoothed over the last few moves
      s.dx = dx
      s.t = e.timeStamp
      place(dx)
    }
    const up = (e: PointerEvent) => {
      if (!s || e.pointerId !== s.id) return
      const d = s
      s = null
      if (d.lock !== 'x') return
      if (e.timeStamp - d.t > 100) d.v = 0 // held still before letting go: no flick
      const w = els().side?.offsetWidth || 1
      const opened = Math.abs(d.v) > 0.45 ? d.v > 0 : d.was ? d.dx > -0.35 * w : d.dx > 0.35 * w
      settle(e.type === 'pointercancel' ? d.was : opened)
    }
    document.addEventListener('pointerdown', down, { passive: true })
    document.addEventListener('pointermove', move, { passive: true })
    document.addEventListener('pointerup', up, { passive: true })
    document.addEventListener('pointercancel', up, { passive: true })
    return () => {
      document.removeEventListener('pointerdown', down)
      document.removeEventListener('pointermove', move)
      document.removeEventListener('pointerup', up)
      document.removeEventListener('pointercancel', up)
      clearTimeout(done)
      clear()
    }
  }, [on])
}

// the phone's talk button: tap to talk and tap again, or hold and let go (HOLD_TALK); the words (the daemon's voiceText)
// go where their first words say (shared/talk.ts routeOf, phoneCall): an agent by its name, "New task…", Laki AI, "Run
// <workflow>" (M8; a short answer goes to the run that asks), else the tab in front. Shown 2 s first (Send now, Cancel), then sent, by this connection's own calls: Answer only's gates hold
export type PhoneTalkCtx = { bots?: RouteBot[] /* B39 */; popups?: PopupTalk[] /* M22: windows that wait, newest first: a short pick answers one */; tabs: RouteTab[]; projects: { id: string; name: string }[]; aiOn: boolean; aiWord?: string; note?: boolean; todo?: boolean; voiceNote?: string /* M26: "Note…" and "To-do…" said first, Settings › Voice's; the note's id */; front?: string; runs?: PhoneRun[]; flowsOn?: boolean; open: (link: string) => void; speak?: boolean /* M27: Laki AI's answer read out too */; live?: { cap?: number } /* Cloud live is on (M10) */ }
type Rec = { device?: string; stop: (keep: boolean) => Promise<{ said: LiveSaid; note?: string } | null> }
async function wholeRec(on?: (l: number) => void): Promise<Rec> {
  const r = await recordMic(on)
  return {
    device: r.device,
    stop: async keep => {
      const b = await r.stop(keep)
      return b && { said: { audio: await wavB64(b) } }
    },
  }
}
// M10: Cloud live on: the words in the pill as you talk, as the app's bar has them (voiceCloudLive.ts)
async function liveRec(o: { cap?: number; on: (text: string) => void; capped: () => void; level?: (l: number) => void }): Promise<Rec> {
  const stream = await navigator.mediaDevices.getUserMedia(MIC)
  const off = () => stream.getTracks().forEach(t => t.stop())
  try {
    const { cloudLive } = await import('./voiceCloudLive') // its own chunk: most never turn it on
    const at = Date.now()
    let note = ''
    const l = cloudLive(stream, { cap: o.cap, on: (text, usd) => o.on(liveLine(text, usd)), capped: usd => ((note = `Stopped at your limit a recording (${liveUsd(usd)})`), o.capped()) })
    const meterOff = levels(stream, x => (l.level(x), o.level?.(x)))
    const max = setTimeout(o.capped, VOICE_MAX_MS)
    return {
      device: stream.getAudioTracks()[0]?.label,
      stop: async keep => {
        clearTimeout(max), meterOff()
        if (!keep || Date.now() - at < VOICE_SHORT_MS) return l.drop(), off(), null
        const said = l.stop()
        off()
        return said.then(r => ({ said: r.said, ...(note && { note }) }))
      },
    }
  } catch (e) {
    off()
    throw e
  }
}
const HOLD_TALK = 450
function PhoneTalk({ t }: { t: PhoneTalkCtx }) {
  const [phase, setPhase] = useState<'' | 'rec' | 'hear' | 'route'>('')
  const [msg, setMsg] = useState('')
  const [answer, setAnswer] = useState('') // M27: Laki AI's, kept in the pill till you close it or talk again
  const asks = useRef(0) // the newest ask's answer only, and none over a new recording
  const rec = useRef<Rec | null>(null)
  const down = useRef(0)
  const flows = useRef<ReturnType<typeof talkFlows<WorkflowItem>>>([]) // "Run <name>"'s, asked as the mic opens
  const next = useRef<{ c: Extract<PhoneCall, { method: string }> | RemindCall; timer: number } | null>(null)
  const remind = useRef<(RemindAsk & { at: number }) | null>(null) // W38: a reminder said with no time: what's said next, within a minute, is its time
  const said = useRef(0)
  const shut = () => {
    asks.current++
    setAnswer('')
    if (t.speak) window.speechSynthesis?.cancel() // none in some web views
  }
  const flash = (m: string) => (setMsg(m), clearTimeout(said.current), (said.current = window.setTimeout(() => setMsg(''), 3500)))
  useEffect(() => () => (clearTimeout(said.current), next.current && clearTimeout(next.current.timer), void rec.current?.stop(false), shut()), [])
  const quit = useRef(false) // let go (or tapped) while the mic was still starting: stopped as soon as it's on
  const said0 = useRef('') // M24: what the pill says under a quiet line: Listening…, or the live words
  const start = async () => {
    shut()
    clearTimeout(said.current)
    if (t.speak) window.speechSynthesis?.speak(new SpeechSynthesisUtterance('')) // iOS speaks later only after one said in a tap
    setPhase('rec')
    setMsg((said0.current = 'Listening… tap to stop'))
    quit.current = false
    if (t.flowsOn) void api.call<WorkflowItem[]>('flowList', {}).then(l => (flows.current = talkFlows(l)), () => {}) // none: "Run…" is a message, as before
    try {
      // M24: "I can't hear you" over what it says after QUIET_MS of nothing, gone as it hears something
      const watch = quietWatch(() => rec.current?.device)
      let quiet: string | undefined
      const level = (l: number) => (q => q !== quiet && ((quiet = q), rec.current && setMsg(q ?? said0.current)))(watch(l))
      rec.current = await (t.live ? liveRec({ ...t.live, on: text => rec.current && ((said0.current = text), quiet || setMsg(text)), capped: () => void stop(), level }) : wholeRec(level))
      if (quit.current) void stop()
    } catch (e) {
      setPhase('')
      flash(`No mic: ${(e as Error).message}`)
    }
  }
  const stop = async () => {
    const r = rec.current
    rec.current = null
    if (!r) return void (quit.current = true)
    setPhase('hear')
    setMsg('Writing it down…')
    try {
      const heard = await r.stop(true)
      if (!heard) return void (setPhase(''), setMsg(''))
      const { text, cut, aiSkipped } = await api.call<Heard>('voiceText', { ...heard.said, ws: t.front })
      const asked = remind.current && Date.now() - remind.current.at < 60_000 ? remind.current : null
      remind.current = null
      const { remindCall, remindWhen } = await import('../../shared/remindSaid') // its own chunk
      const when = asked && !cut ? remindWhen(asked, text) : undefined
      if (asked && !when) return void (setPhase(''), flash(`No time in “${text.slice(0, 40)}”: no reminder set`))
      const rem = cut ? undefined : (when ?? remindCall(text))
      if (rem && 'ask' in rem) return void ((remind.current = { ...rem, at: Date.now() }), setPhase(''), flash(`${rem.ask}: tap and say a time`))
      const c = rem ?? phoneCall(routeOf(text, { tabs: t.tabs, bots: t.bots, flows: flows.current, projects: t.projects, aiOn: t.aiOn, aiWord: t.aiWord, note: t.note, todo: t.todo, last: t.tabs.find(x => x.tab === t.front)?.project }), { tabs: t.tabs, front: t.front, answerOnly: api.answerOnly, flows: flows.current, runs: t.runs, projects: t.projects, popups: t.popups })
      if ('none' in c) return void (setPhase(''), flash(c.none))
      if ('open' in c) return void (setPhase(''), flash(`${c.to}: opening it`), t.open(c.open))
      setPhase('route')
      setMsg(`${[heard.note, ...heardNotes({ cut, aiSkipped })].filter(Boolean).map(x => `${x}. `).join('')}→ ${c.to}${(s => s && `: ${s}`)('text' in c.params ? c.params.text : 'add' in c.params ? c.params.add : 'prompt' in c.params ? c.params.prompt : 'task' in c.params ? c.params.task : '')}${'confirm' in c && c.confirm ? ` in “${c.confirm}”: tap Send now` : ''}`)
      next.current = { c, timer: 'confirm' in c && c.confirm ? 0 : window.setTimeout(() => void go(), cut ? CUT_MS : 2000) } // S75: a window's pick that isn't plain: Send now only
    } catch (e) {
      setPhase('')
      flash(`Not heard: ${(e as Error).message}`)
    }
  }
  // M26: a line with the time at the end of the note named Voice (made on first use), as the talk key's (main's voiceNote)
  const noteDown = async (text: string) => {
    const had = (await api.call('noteList', {})).some(n => n.id === t.voiceNote)
    const id = had ? t.voiceNote! : (await api.call('noteNew', { title: 'Voice' })).id
    if (!had) await api.call('settingsSet', { voiceNote: id })
    return api.call('noteSave', { id, add: `${new Date().toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${text}` })
  }
  const go = async () => {
    const n = next.current
    next.current = null
    if (!n) return
    clearTimeout(n.timer)
    setPhase('')
    const c = n.c
    if (c.method === 'aiAsk' && c.params.chat) { // B39: a bot: its answer stays in its chat
      flash(`${c.to} has it`)
      return void (await api.call<{ queued?: number }>('aiAsk', c.params).then(r => r?.queued && flash(`Queued for ${c.to}`), (e: Error) => flash(`Not sent: ${e.message}`)))
    }
    if (c.method === 'aiAsk') {
      const at = ++asks.current
      clearTimeout(said.current)
      setMsg('Laki AI is on it…')
      return void (await api.call<{ text?: string }>('aiAsk', c.params).then(
        r => {
          if (at !== asks.current) return
          const a = pillAnswer(r)
          if (!a) return flash('Laki AI answered: its page has it')
          setMsg('')
          setAnswer(a)
          if (t.speak) window.speechSynthesis?.speak(utter(speakable(r.text!)))
        },
        (e: Error) => at === asks.current && flash(`Not sent: ${e.message}`),
      ))
    }
    // send and wsNew kept while the Mac is out of reach (outbox.ts), as the bar's
    await (c.method === 'noteSave' ? noteDown(c.params.add) : c.method === 'send' || c.method === 'wsNew' ? api.callKept<unknown>(c.method, c.params) : api.call<unknown>(c.method, c.params)).then(
      r => flash(r && typeof r === 'object' && 'kept' in r ? `Queued for ${c.to}: it goes when the Mac is back` : c.method === 'reminderAdd' ? `Set ${c.to}` : c.method === 'flowStart' ? `Started ${c.to}` : c.method === 'noteSave' || c.method === 'todoAdd' ? `Added to ${c.to}` : c.method === 'flowAnswer' ? `Answered ${c.to}` : c.method === 'popupAnswer' ? c.to : `Sent to ${c.to}`),
      (e: Error) => flash(`Not sent: ${e.message}`),
    )
  }
  const cancel = () => (next.current && clearTimeout(next.current.timer), (next.current = null), setPhase(''), flash('Not sent'))
  return (
    <div className="pb-talk-wrap">
      {answer && (
        <button type="button" className="pb-talk-pill pb-talk-answer" aria-label={`Laki AI: ${answer}. Tap to close`} onClick={shut}>
          <span role="status">{answer}</span>
        </button>
      )}
      {msg && (
        <div className="pb-talk-pill" role="status" aria-live="polite">
          <span className="pb-talk-msg">{msg}</span>
          {phase === 'route' && (
            <>
              <button type="button" className="link" onClick={cancel}>Cancel</button>
              <button type="button" className="link" onClick={() => void go()}>Send now</button>
            </>
          )}
        </div>
      )}
      <button
        type="button"
        className={`pb-talk ${phase === 'rec' ? 'on' : ''}`}
        aria-pressed={phase === 'rec'}
        aria-label={phase === 'rec' ? 'Stop and send' : 'Talk: an agent by its name, New task, Note, To-do, Run and a workflow, or Laki AI first'}
        disabled={phase === 'hear'}
        onPointerDown={() => (phase === 'rec' ? void stop() : phase === '' && ((down.current = Date.now()), void start()))}
        onPointerUp={() => phase === 'rec' && down.current && Date.now() - down.current > HOLD_TALK && ((down.current = 0), void stop())}
      >
        <Icon name="mic" size={22} />
      </button>
    </div>
  )
}
