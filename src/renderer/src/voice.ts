// Voice (Settings › Voice). Device: macOS dictation, as the mic always did (main's startDictation:). Cloud: Laki
// records here, the daemon's voiceText has OpenRouter's speech-to-text write it down, and the text goes in where the
// cursor was when it started, as if typed (insertText: a prompt box, any field, a terminal's xterm). Hold Fn anywhere
// in Laki to talk, let go to insert; the mic button starts and stops it the same way. The recorder is voiceRec.ts',
// shared with the bubbles' Say it (floater.ts), which records the same way in the cloud
import { useSyncExternalStore } from 'react'
import { earconsOn, liveEngineOf, liveFinal, liveOn, type TabView, type VoiceSettings, voiceRecords, type WorkspaceView } from '../../shared/types'
import { earcon } from './earcon'
import { haptic } from './haptic'
import type { SpeechLine } from '../../shared/speech'
import { api, bridge } from './api'
import { wsShown } from './text'
import { levels, MIC, wavB64 } from './voiceRec'
import type { LiveSaid } from './voiceCloudLive'
import { FLAT, FN0, type FnDo, type FnState, fnStep, heardNotes, HOLD_MS, liveUsd, QUIET_MS, quietSay, silenceEnd, VOICE_MAX_MS, VOICE_SHORT_MS } from '../../shared/talk'

let settings: VoiceSettings = {}
let tabs: TabView[] = [] // which terminal's agent shows a menu (its ask): no typing into it
let wss: WorkspaceView[] = [] // the history's Send to…: its agents by workspace
// Recording mode, or Keep the last transcripts turned off: the history goes
let soundNone = false // notifications' sound None: Sounds off unless turned on
let quietTill = 0 // Do not disturb's end: no sound before it
const ear = (k: Parameters<typeof earcon>[0]) => earconsOn({ voice: settings, ...(soundNone && { notifySound: 'none' }) }, quietTill > Date.now()) && earcon(k)
api.on(m => void (m.ev === 'state' && ((settings = m.view?.settings?.voice ?? {}), (soundNone = m.view?.settings?.notifySound === 'none'), (quietTill = m.view?.dnd?.until ?? 0), (tabs = m.view?.tabs ?? []), (wss = m.view?.workspaces ?? []), (m.view?.settings?.recording || settings.history === false) && forget(), fnAsk())))
// Live transcription (Settings › Voice, off unless on): Laki Speech (main's speech.ts, on this Mac) listens instead of the
// recorder; its words so far show in the bar, never in the box, and the engine's exact text is what's typed as you stop
// (Cloud and Local: from its recording; else its own words, cleaned as theirs)
let liveCan = false // this build has Laki Speech
export const voiceLiveCan = () => liveCan
export const voiceLiveHere = () => liveCan || liveEngineOf(settings) === 'cloud' // Cloud live needs no Laki Speech
export const voiceLiveBy = () => liveEngineOf(settings)
export const voiceLive = () => liveOn(settings, liveCan)
export const liveSet = (on: boolean) => void api.call('settingsSet', { voice: { ...settings, live: on || undefined } }).catch(e => say((e as Error).message))
export const cloudVoice = () => voiceRecords(settings) || voiceLive() // Laki records (Cloud, Local's Whisper, or live); off: the mic is macOS dictation
// Send as you stop talking (settings' send): where the text goes, it's sent too (insert, below)
// ponytail: cloud only; macOS dictation's stop is macOS's, so its text is only typed
export const voiceSends = () => cloudVoice() && settings.send === true

const MAX_MS = VOICE_MAX_MS // a recording stops by itself after this
const SHORT_MS = VOICE_SHORT_MS // shorter: nothing to write down (Fn's taps never open the mic: HOLD_MS)
const WARN_MS = 20000 // Q6: the bar counts down this long before the cap

// what the bar and the mic show: listening, writing it down, and a line to say (a failure, or where the text went).
// Q6: locked (a double tap: Fn again stops it), ends (the cap is near: when), quiet (nothing heard: why), undo (what
// it typed taken back)
// partial: what live transcription has so far (liveMode: its exact text comes from the engine's, hybrid, or is its own,
// device; cloud: written a piece at a time on OpenRouter, B5)
export type VoicePhase = { partial?: string; liveMode?: 'hybrid' | 'device' | 'cloud'; swaps?: { term: string; heard: string }[] /* #V1: the project's words put in: underlined, a click puts back what was heard */; unswap?: (i: number) => void; phase: 'idle' | 'listening' | 'writing'; usd?: number /* B10: what Cloud live's pieces cost so far */; said?: string; locked?: boolean; held?: boolean; enter?: 'send' | 'insert'; ends?: number; quiet?: string; undo?: () => void; failed?: VoiceFailed }
// B42: a recording that couldn't be written down, kept in this window's memory alone till it's retried well, dismissed, or
// another starts (each sets the state without it): Retry sends the same one, Save writes a file, mac: a Whisper here could
export type VoiceFailed = { why: string; mac?: true; retry: (mac?: boolean) => void; save: () => void; drop: () => void }
let now: VoicePhase = { phase: 'idle' }
const subs = new Set<() => void>()
const set = (v: VoicePhase) => ((now = v), subs.forEach(f => f()))
export const useVoice = () => useSyncExternalStore(f => (subs.add(f), () => void subs.delete(f)), () => now)
// Q6: a value a component follows: the level meter's, the history's
function store<T>(v: T) {
  const subs = new Set<() => void>()
  return { get: () => v, set: (n: T) => ((v = n), subs.forEach(f => f())), use: () => useSyncExternalStore(f => (subs.add(f), () => void subs.delete(f)), () => v) }
}
const level = store(0)
export const useLevel = level.use
// Q6: the last 10 transcripts, newest first, in this window's memory only (gone as Laki quits, in Recording mode, or
// with Keep the last transcripts off); open: its list shows (⌥Fn, the bar's Earlier, the mic's menu)
const hist = store<{ list: string[]; open: boolean }>({ list: [], open: false })
export const useHistory = hist.use
export const historyOpen = (open: boolean) => hist.get().open !== open && hist.set({ ...hist.get(), open: open && hist.get().list.length > 0 })
const remember = (t: string) => settings.history !== false && hist.set({ ...hist.get(), list: [t, ...hist.get().list.filter(x => x !== t)].slice(0, 10) })
const forget = () => (now.failed && set({ ...now, failed: undefined }), hist.get().list.length > 0 && hist.set({ list: [], open: false }))
// the list's buttons: typed again where the cursor is (never sent), copied, or sent to an agent (the agents, by workspace)
export const voiceAgain = (t: string) => (historyOpen(false), void insert(t, document.activeElement as HTMLElement | null, false))
export const voiceCopy = (t: string) => (historyOpen(false), void navigator.clipboard?.writeText(t).then(() => say('Copied'), () => say('Not copied')))
export const voiceAgents = () => tabs.filter(t => t.kind === 'agent').map(t => ({ id: t.id, name: `${(w => (w ? wsShown(w) : '?'))(wss.find(w => w.id === t.workspace))} · ${t.name}` }))
export async function voiceSendTo(tab: string, t: string) {
  historyOpen(false)
  const why = await api.call('send', { target: tab, text: t, agent: true }).then(() => '', e => (e as Error).message)
  say(why ? `Not sent: ${why}` : `Sent to ${voiceAgents().find(a => a.id === tab)?.name ?? 'the agent'}`)
}

let liveN = 0 // its recordings so far: main tells one from the next by it
let live: ((x: SpeechLine | { kind: 'end' }) => void) | null = null // the live transcription under way: main's lines go to it
bridge?.onVoiceLive?.(x => live?.(x))
void bridge?.voiceLiveCan?.().then(y => y && ((liveCan = true), set({ ...now })), () => {}) // none (an older main): no live
let rec: { stop: (send: boolean, only?: boolean, why?: string, force?: boolean) => void; at?: HTMLElement | null } | null = null // at: where its text goes; why: said as a dropped recording ends (Stop after silence heard nothing)
let saidT: ReturnType<typeof setTimeout> | undefined

// how: 'hold' Fn held (its release ends it), 'lock' Fn's double tap, 'free' the mic button or a screenshot's (Fn or the mic ends it)
export async function voiceStart(how: 'hold' | 'lock' | 'free' = 'free') {
  if (now.phase !== 'idle') return
  const target = document.activeElement as HTMLElement | null
  historyOpen(false)
  // ⏎ in the field it listens for ends it (not a terminal: its ⏎ is the agent's or the shell's): a box that sends, sent
  const enter = how === 'hold' || !isField(target) || isTerm(target) ? undefined : target!.dataset.voiceSend !== undefined ? 'send' : 'insert'
  set({ phase: 'listening', locked: how === 'lock', held: how === 'hold', enter })
  haptic('alignment') // V12: the trackpad taps as it starts listening, and as it stops (voiceStop)
  // a stop before the mic opens (a permission prompt, a device that never answers): nothing heard, so idle at once, and
  // the stream, if it comes, closed; a start meanwhile is a recording of its own
  let dropped = false
  rec = { stop: () => ((dropped = true), (rec = null), set({ phase: 'idle' })), at: target }
  const byCloud = voiceLive() && liveEngineOf(settings) === 'cloud'
  if (voiceLive() && !byCloud) return liveStart(target, () => dropped)
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getUserMedia(MIC)
  } catch (e) {
    if (dropped) return
    rec = null
    ear('error')
    return say(`Microphone: ${(e as Error).message}`)
  }
  let meterOff = () => {}
  const off = () => (meterOff(), stream.getTracks().forEach(t => t.stop()))
  if (dropped) return off()
  if (byCloud) return cloudStart(stream, target)
  meterOff = meter(stream)
  try {
    const r = new MediaRecorder(stream)
    const chunks: Blob[] = []
    const at = Date.now()
    let send = false
    let only = false // typed, never sent (Send as you stop talking): the cap, the window's blur
    let why: string | undefined
    let force = false // ⏎ or Send ended it: sent whatever Send as you stop talking says
    const stop = (s: boolean, o = false, w?: string, f = false) => ((send = s), (only = o), (why = w), (force = f), r.state !== 'inactive' && r.stop())
    const uncap = capped(() => stop(true, true))
    r.ondataavailable = e => chunks.push(e.data)
    r.onstop = () => {
      uncap()
      off()
      rec = null
      if (!send) return why ? say(why) : set({ phase: 'idle' })
      if (Date.now() - at < SHORT_MS) return say('Too short: hold Fn, or the mic, while you talk')
      ear('send')
      set({ phase: 'writing' })
      void write(wavB64(new Blob(chunks, { type: r.mimeType })).then(audio => ({ audio })), target, !only, force)
    }
    rec = { stop, at: target }
    r.start()
    ear('start')
  } catch (e) {
    off()
    rec = null
    say(`Microphone: ${(e as Error).message}`)
  }
}
// a recording's cap, and its countdown before it; its undo
function capped(stop: () => void) {
  const limit = setTimeout(stop, MAX_MS)
  const warn = setTimeout(() => now.phase === 'listening' && set({ ...now, ends: Date.now() + WARN_MS }), MAX_MS - WARN_MS)
  return () => (clearTimeout(limit), clearTimeout(warn))
}
async function liveStart(target: HTMLElement | null, dropped: () => boolean) {
  const hybrid = liveEngineOf(settings) === 'hybrid'
  const id = ++liveN
  const r = await bridge!.voiceLiveStart!(settings.locale ?? 'en-US', hybrid, id).catch((e: Error): { none?: true; error?: string } => ({ error: e.message }))
  const drop = () => void bridge!.voiceLiveStop!(false, id)
  if (dropped()) return drop()
  if (r.none || r.error) {
    rec = null
    ear('error')
    return say(r.error ?? "Live transcription isn't in this build")
  }
  const at = Date.now()
  const heard = hearing()
  const uncap = capped(() => stop(true, true))
  const off = () => (uncap(), (live = null), (rec = null), level.set(0))
  const stop = (send: boolean, only = false, why?: string, force = false) => {
    if (live !== on) return
    off()
    if (!send || Date.now() - at < SHORT_MS) return drop(), send ? say('Too short: hold Fn, or the mic, while you talk') : why ? say(why) : set({ phase: 'idle' })
    ear('send')
    set({ phase: 'writing', partial: now.partial, liveMode: now.liveMode })
    void write(bridge!.voiceLiveStop!(true, id).then(liveFinal), target, !only, force)
  }
  const on = (x: SpeechLine | { kind: 'end' }) => {
    if (x.kind === 'level') heard(x.level)
    else if (x.kind === 'partial') set({ ...now, partial: x.text })
    else if (x.kind === 'error') off(), drop(), ear('error'), say(x.error)
    else if (x.kind === 'end') stop(true, true) // it ended by itself (another window's took the mic): what it heard is typed, never sent
  }
  live = on
  rec = { stop, at: target }
  set({ ...now, liveMode: hybrid ? 'hybrid' : 'device' })
  ear('start')
}
// Cloud live (B5): the words so far from OpenRouter, a piece at a time (voiceCloudLive.ts); Esc, while it listens or as it
// writes the last one down, calls off the piece on its way
let cloudOff: (() => void) | undefined
async function cloudStart(stream: MediaStream, target: HTMLElement | null) {
  let off = () => stream.getTracks().forEach(t => t.stop())
  let gone = false
  rec = { stop: () => ((gone = true), (rec = null), off(), set({ phase: 'idle' })), at: target }
  try {
    const { cloudLive } = await import('./voiceCloudLive') // its own chunk: most never turn it on
    if (gone) return
    const at = Date.now()
    let full = '' // B10: your limit a recording reached: said with what it cost, the words typed, not sent
    const l = cloudLive(stream, {
      on: (text, usd) => rec && set({ ...now, partial: text, usd }),
      cap: settings.maxUtteranceUsd,
      capped: usd => ((full = `Stopped at your limit a recording (${liveUsd(usd)})`), stop(true, true)),
    })
    const heard = hearing(stream.getAudioTracks()[0]?.label)
    const meterOff = levels(stream, x => (heard(x), l.level(x)))
    const uncap = capped(() => stop(true, true))
    const mic = off
    off = () => (uncap(), meterOff(), level.set(0), mic())
    const stop = (send: boolean, only = false, why?: string, force = false) => {
      if (!rec) return
      rec = null
      if (!send || Date.now() - at < SHORT_MS) return l.drop(), off(), send ? say('Too short: hold Fn, or the mic, while you talk') : why ? say(why) : set({ phase: 'idle' })
      ear('send')
      set({ phase: 'writing', partial: now.partial, liveMode: 'cloud', usd: now.usd })
      const mine = (cloudOff = () => l.drop())
      const said = l.stop()
      off()
      const notes = said.then(r => [full, r.fallback && 'Live words stopped: the rest written after'], () => [])
      void write(said.then(r => r.said), target, !only, force, notes).finally(() => cloudOff === mine && (cloudOff = undefined))
    }
    rec = { stop, at: target }
    set({ ...now, liveMode: 'cloud' })
    ear('start')
  } catch (e) {
    off()
    rec = null
    ear('error')
    say(`Live transcription: ${(e as Error).message}`)
  }
}
// send: write it down and insert it; else drop it (Esc). only: insert it, never send it (Send as you stop talking).
// force: send it where it goes (a box that sends), the setting or not: ⏎ there, its Send button
export const voiceStop = (send = true, only = false, why?: string, force = false) => rec && (haptic('alignment'), rec.stop(send, only, why, force))
// is the recording under way this box's (its Send then ends it)
export const voiceIn = (el: HTMLElement | null) => !!el && rec?.at === el

// Q6: the level meter while it listens (the bar's), and "I can't hear you" with the input's name after QUIET_MS of
// nothing (gone as soon as it hears something); its stop. No AudioContext: it records all the same, no meter
function meter(stream: MediaStream, onLevel?: (l: number) => void) {
  const off = levels(stream, hearing(stream.getAudioTracks()[0]?.label, onLevel))
  return () => (off(), level.set(0))
}
function hearing(device?: string, onLevel?: (l: number) => void) {
  let loud = Date.now()
  let heard = false
  return (l: number) => {
    level.set(l)
    onLevel?.(l)
    if (l >= FLAT) (loud = Date.now()), (heard = true)
    if (onLevel || now.phase !== 'listening') return // Settings' test: its own level only, a recording's state isn't its to set
    // Stop after silence: typed, never sent (as the cap); nothing heard at all: dropped, and why
    const end = silenceEnd(Date.now() - loud, settings.silence, heard)
    if (end) return void voiceStop(end === 'type', true, end === 'drop' ? quietSay(device) : undefined)
    const quiet = Date.now() - loud >= QUIET_MS ? quietSay(device) : undefined
    if (quiet !== now.quiet) set({ ...now, quiet })
  }
}

// Settings › Voice's Test: the microphone for TEST_MS at most (stop ends it sooner), the level meter moving as it
// records; then what it recorded, to play back, whether anything was heard and the input's name. heardText: what the
// speech model writes of it (the cloud's)
export const TEST_MS = 10000
export function micTest() {
  let stop = () => {}
  let stopped = false
  const done = (async () => {
    const stream = await navigator.mediaDevices.getUserMedia(MIC)
    let peak = 0
    const meterOff = meter(stream, l => (peak = Math.max(peak, l)))
    try {
      const r = new MediaRecorder(stream)
      const chunks: Blob[] = []
      r.ondataavailable = e => chunks.push(e.data)
      const ended = new Promise<void>(ok => (r.onstop = () => ok()))
      stop = () => void (r.state !== 'inactive' && r.stop())
      const cap = setTimeout(stop, TEST_MS)
      r.start()
      if (stopped) stop() // Stop before the mic opened
      await ended
      clearTimeout(cap)
      return { audio: new Blob(chunks, { type: r.mimeType }), heard: peak >= FLAT, device: stream.getAudioTracks()[0]?.label }
    } finally {
      meterOff()
      stream.getTracks().forEach(t => t.stop())
    }
  })()
  return { stop: () => ((stopped = true), stop()), done }
}
export const heardText = async (audio: Blob) => (await api.call<{ text: string }>('voiceText', { audio: await wavB64(audio) })).text

// the write under way; Esc while it works makes it another's, so its text goes nowhere
let writing = 0
async function write(what: Promise<LiveSaid>, target: HTMLElement | null, may: boolean, force = false, notes?: Promise<(string | false | undefined)[]>) { // notes: said beside what came of it
  const mine = ++writing
  let said: LiveSaid | undefined
  try {
    said = await what
    if (mine !== writing) return // Esc as Cloud live's last piece was written: nothing of it is sent
    const { text, fixed, fillers, swaps, cut, aiSkipped } = await api.call<{ text: string; fixed?: string[]; fillers?: number; swaps?: { term: string; heard: string }[]; cut?: string; aiSkipped?: string }>('voiceText', said)
    const more = [...((await notes) ?? []), ...heardNotes({ cut })].filter(Boolean)
    if (mine !== writing) return
    set({ phase: 'idle' })
    if (text) remember(text)
    const typed = !!text && (await insert(text, target, may, force))
    // Q6: typed into a field: Undo takes it back (as ⌘Z there would)
    const back = typed && typedIn && (typedIn instanceof HTMLTextAreaElement || typedIn instanceof HTMLInputElement) ? swaps : undefined // a terminal's typing can't be taken back a word at a time
    if ((more.length || (text && (typed || fixed?.length || fillers || aiSkipped))) && now.phase === 'idle') say([now.said, ...more, typed && 'Typed', fixed?.length && `Word fixes: ${fixed.join(', ')}`, fillers && `${fillers} filler word${fillers > 1 ? 's' : ''} removed`, ...heardNotes({ aiSkipped }) /* B24 */].filter(Boolean).join(' · '), typed ? () => typedIn && undoIn(typedIn) : undefined, back?.length ? back : undefined)
  } catch (e) {
    if (mine !== writing) return
    if (!said || !('audio' in said)) return say((e as Error).message)
    const { audio } = said
    const why = (e as Error).message
    const drop = () => set({ phase: 'idle' })
    const retry = (mac?: boolean) => (set({ phase: 'writing' }), void write(Promise.resolve({ ...(said as { audio: string }), engine: mac ? 'local' : undefined /* Retry after Use this Mac: Settings' again */ }), target, may, force))
    const save = () => Object.assign(document.createElement('a'), { href: `data:audio/wav;base64,${audio}`, download: 'recording.wav' }).click()
    const failed: VoiceFailed = { why, retry, save, drop }
    set({ phase: 'idle', failed })
    if (settings.engine !== 'local') void api.call<{ need?: string }>('voiceLocalFind').then(f => !f.need && now.failed === failed && set({ ...now, failed: { ...failed, mac: true } }), () => {}) // a phone's page: not asked for
  }
}

// #V1: what was heard back in place of a term (the last one in the field it was typed into), as a typed edit (⌘Z undoes it)
const unswapIn = (el: HTMLElement | null, s: { term: string; heard: string }) => {
  if (!(el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) || !el.isConnected) return
  const i = el.value.lastIndexOf(s.term)
  if (i < 0) return
  el.focus()
  el.setSelectionRange(i, i + s.term.length)
  document.execCommand('insertText', false, s.heard)
}
function say(said: string, undo?: () => void, swaps?: { term: string; heard: string }[]) {
  const unswap = (i: number) => (swaps && unswapIn(typedIn, swaps[i]), set({ ...now, swaps: now.swaps?.filter((_, j) => j !== i) }))
  set({ phase: 'idle', said, undo, failed: now.failed, ...(swaps && { swaps, unswap }) })
  clearTimeout(saidT)
  saidT = setTimeout(() => now.said === said && set({ phase: 'idle', failed: now.failed }), 6000)
}


// as typed where the cursor was: a field gets a space before it after a word; a terminal or a one-line field gets one
// line (a newline there is Enter: it would run or send what's half said), and no field anything but newlines and tabs
// of the control characters. No field (the focus went nowhere), or a terminal whose agent shows a menu (its keys pick
// an option, as `send` refuses then too): the clipboard, else the text on the bar to type.
// Send as you stop talking (may: not the cap's or a blur's): an idle agent tab's terminal gets it as send gives it
// (typed, then Enter; refused, it began asking meanwhile: copied, never typed there, its keys would pick); a box that sends (data-voice-send: a PromptInput with onSubmit, Send later's) its ⌘⏎ once its
// state has the text. Never a shell, nor any other field
const isTerm = (el: HTMLElement | null) => !!el?.classList.contains('xterm-helper-textarea')
const isField = (el: Element | null): el is HTMLElement => !!el?.isConnected && (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement || (el as HTMLElement).isContentEditable)
// where it started is gone (its panel closed, its box drawn again): the field with the focus now, else a prompt box on
// screen; typed there, never sent, and never a terminal (not where you meant it: its agent or shell would get it)
const fieldNow = () => (isField(document.activeElement) && !isTerm(document.activeElement) ? document.activeElement : [...document.querySelectorAll<HTMLElement>('textarea[data-voice-send]')].find(e => e.offsetParent) ?? null)
let typedIn: HTMLElement | null = null // the field the last text went into (its target, or fieldNow's): Undo's
const undoIn = (el: HTMLElement) => (set({ phase: 'idle' }), el.isConnected && (el.focus(), document.execCommand('undo')))
// true: typed into a field (not a terminal, not sent), so Undo can take it back
async function insert(text: string, el: HTMLElement | null, may: boolean, force = false): Promise<boolean> {
  if (!isField(el)) (el = fieldNow()), (may = false)
  const term = isTerm(el)
  const tab = term ? tabs.find(t => t.id === el!.closest<HTMLElement>('[data-pane]')?.dataset.pane) : undefined
  const menu = tab?.ask
  if (menu || !isField(el)) {
    const copied = await navigator.clipboard?.writeText(text).then(() => true, () => false)
    const shown = text.length > 300 ? `${text.slice(0, 298)}…` : text
    return say(`${menu ? 'The agent is asking something, so not typed there. ' : ''}${copied ? `Copied, paste it: "${shown}"` : `Nowhere to type it: "${shown}"`}`), false
  }
  el.focus()
  const line = term || el instanceof HTMLInputElement
  const t = line ? text.replace(/[\x00-\x1f\x7f-\x9f]+/g, ' ').replace(/ {2,}/g, ' ').trim() : text.replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '')
  const field = el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement ? el : null
  const before = field && !term ? field.value.slice(0, field.selectionStart ?? 0) : ''
  const sends = may && !!t && (voiceSends() || (force && el.dataset.voiceSend !== undefined))
  if (sends && tab?.kind === 'agent' && tab.status === 'idle') {
    const why = await api.call('send', { target: tab.id, text: t, agent: true }).then(() => '', e => (e as Error).message)
    if (!why) return say(`Sent to ${tab.name}`), false
    const copied = await navigator.clipboard?.writeText(t).then(() => true, () => false)
    return say(`Not sent: ${why}${copied ? '. Copied, paste it' : ''}`), false
  }
  typedIn = el
  if (t) document.execCommand('insertText', false, (before && !/\s$/.test(before) ? ' ' : '') + t)
  if (sends && el.dataset.voiceSend !== undefined) {
    await new Promise(ok => setTimeout(ok, 50)) // its box's state takes the text first
    if (!el.isConnected) return false
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', metaKey: true, bubbles: true, cancelable: true }))
    return say('Sent'), false
  }
  return !!t && !term
}

// hold Fn to talk (cloud, settings' fn unset or on): held HOLD_MS, the mic opens; its keyup inserts. A tap, or another
// key while it's held (Fn ← for Home, Fn ⌫…: that key works as ever), never opens it, or drops what it heard; the
// window's blur ends it as a keyup would. Q6: two quick taps lock it on (settings' lock unset or on; the bar: Locked),
// the next Fn stops it and inserts; ⌥Fn opens the last transcripts. The keys' rules are talk.ts' fnStep (pure, tested).
// Esc drops any recording, the mic button's too, or what's being written down
// A native menu opening while it's held (main's 'cut'), or the page hidden, ends it as a blur does. Neither Fn nor that Esc gets
// to xterm or the app's keys: listening from the module's load, before App's own capture-phase keys, in every window
// that has a prompt (the app, the new-workspace and AI windows)
let fn: FnState = FN0
let soon: ReturnType<typeof setTimeout> | undefined // Fn is down, the mic not open yet
let alt = false // ⌥ is down: ⌥Fn is the history's
const isFn = (e: KeyboardEvent) => e.key === 'Fn' || e.code === 'Fn'
export const fnOn = () => cloudVoice() && settings.fn !== false
// the keys held now, by when each went down (or repeated): Fn with one of them (Fn ←, Fn ⌫) is that key's, never the mic.
// A keyup that went elsewhere (a webview took the focus) stops counting after DOWN_MS (macOS's longest repeat delay)
const DOWN_MS = 2500
const down = new Map<string, number>()
const keyHeld = () => [...down.values()].some(t => Date.now() - t < DOWN_MS)
const fnDo = (d: FnDo, only = false) => {
  if (d === 'open' || d === 'lock') now.phase === 'idle' ? void voiceStart(d === 'lock' ? 'lock' : 'hold') : (fn = FN0) // still writing the last one down
  else if (d === 'insert') voiceStop(true, only)
  else if (d === 'drop') voiceStop(false)
}
const fnEv = (ev: Parameters<typeof fnStep>[1], only = false) => {
  const [s, d] = fnStep(fn, ev, Date.now(), settings.lock !== false, now.phase === 'listening')
  fn = s
  if (!s.held) clearTimeout(soon)
  fnDo(d, only)
}
// a recording that ended some other way (Esc, the mic button, the cap): Fn's next press starts afresh
subs.add(() => now.phase !== 'listening' && (fn.locked || fn.open) && (fn = fnStep(fn, 'end', Date.now())[0]))
function fnDown() {
  if (alt) return historyOpen(!hist.get().open)
  if (fn.held || (!fn.locked && keyHeld())) return
  fnEv('down')
  if (fn.held && !fn.skip) soon = setTimeout(() => fnEv('held'), HOLD_MS)
}
// macOS: Fn from main (preload's onFn), its own key events never reach a page; elsewhere, or a build without it, keydown's
let fnAsked: boolean | undefined
const fnAsk = () => fnOn() !== fnAsked && bridge?.fnWatch && bridge.fnWatch((fnAsked = fnOn()))
bridge?.onFn?.(on => (on === 'cut' ? fnLost() : on ? fnOn() && fnDown() : fn.held && fnEv('up')))
// immediate: the app's other window listeners (Settings' Esc, popovers') come after this one, on the same target
const eat = (e: KeyboardEvent) => (e.preventDefault(), e.stopImmediatePropagation())
window.addEventListener('keyup', e => void (down.delete(e.code), e.key === 'Alt' && (alt = false)), true)
window.addEventListener(
  'keydown',
  e => {
    if (isFn(e)) {
      if (!fnOn()) return
      eat(e)
      if (!e.repeat) fnDown()
      return
    }
    if (e.key === 'Alt') alt = true
    if (!e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey) down.set(e.code, Date.now())
    if (fn.held) fnEv('key')
    else if (e.key === 'Escape' && rec) eat(e), voiceStop(false)
    // ⏎ in the field it listens for (or, that one gone, the one with the focus): done talking; a box that sends, sent.
    // Shift's is a new line as ever
    else if (e.key === 'Enter' && rec && now.enter && !e.shiftKey && !e.altKey && !e.isComposing && isField(document.activeElement) && !isTerm(document.activeElement) && (document.activeElement === rec.at || !isField(rec.at ?? null))) eat(e), voiceStop(true, false, undefined, true)
    else if (e.key === 'Escape' && now.phase === 'writing') eat(e), writing++, cloudOff?.(), set({ phase: 'idle' })
    else if (e.key === 'Escape' && hist.get().open) eat(e), historyOpen(false)
  },
  true,
)
window.addEventListener(
  'keyup',
  e => {
    if (!isFn(e) || !fn.held) return
    eat(e)
    fnEv('up')
  },
  true,
)
// typed, not sent: Fn wasn't let go
function fnLost() {
  down.clear()
  alt = false
  if (fn.held) fnEv('blur', true)
}
window.addEventListener('blur', fnLost)
document.addEventListener('visibilitychange', () => document.hidden && fnLost())
