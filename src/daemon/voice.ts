// Settings › Voice in the cloud: a recording, WAV in base64, written down by OpenRouter's speech-to-text with Laki AI's
// key (a Whisper here: voiceLocal.ts), whole as you stop (voiceText) or a piece at a time as you talk (B5: voiceLiveChunk),
// then cleaned: fillers, word fixes, the project's words. Nothing of it is kept, not the audio, not the text: the AI log
// gets its length, its model and its dollars (logVoice). OpenRouter's models and prices too (voiceModels)
import { type VoiceModel, type VoiceSpend, liveEngineOf, VOICE_ASK, VOICE_MODEL, VOICE_PIECE, voiceFillers, voiceFix, voiceOn, voicePerMinute, voicePrice } from '../shared/types.ts'
import { audioMs, VOICE_MODELS } from '../shared/voiceModels.ts'
import { liveJoin } from '../shared/talk.ts'
import { VOCAB_MAX, vocabFix, vocabOf, vocabSuggest, yourWords } from '../shared/vocab.ts'
import { aiComplete, aiUsage, api, errOf, logCall, num, readKey, type Reply } from './ai.ts'
import { clients, git, presets, promptList, state } from './core.ts'
import { hidden } from './phone.ts'
import { voiceLocalText } from './voiceLocal.ts'

const MAX_AUDIO = 24 << 20 // OpenRouter's 25 MB: about 9 minutes of the renderer's 16 kHz mono
// what went to OpenRouter, in the AI log (Usage's Voice): how long, which model, its dollars: OpenRouter's if it says,
// else by the model's price. Nothing of what was said
function logVoice(model: string, ms: number, ask: string, cost?: unknown) {
  const perMin = (sttList?.models.find(m => m.id === model)?.perMin ?? voicePerMinute(VOICE_MODELS.find(m => m[0] === model)?.[2]))?.usdPerMin
  const said = num(cost)
  const usd = said ?? (perMin !== undefined && ms ? (perMin * ms) / 60_000 : undefined)
  try {
    logCall({ at: Date.now(), from: 'voice', backend: 'openrouter', model: model.slice(0, 120), in: 0, out: 0, ms, tools: 0, ok: true, ask, ...(usd !== undefined && { cost: usd, ...(said === undefined && { est: true as const }) }) })
  } catch {} // a full disk: the words still go in
  return usd
}
// Settings › Voice's line: the last 30 days' recordings in the cloud, from the same log
export async function voiceSpend(): Promise<VoiceSpend> {
  const days = 30
  return (await aiUsage(Date.now() - days * 864e5)).reduce((n, r) => (r.from === 'voice' ? { days, ms: n.ms + (r.ms ?? 0), cost: n.cost + r.cost } : n), { days, ms: 0, cost: 0 })
}
// B5: Cloud live's pieces (voiceCloudLive.ts): a few seconds of WAV each, one at a time per recording, its words back as
// they were heard (the whole, joined, is cleaned by voiceText as you stop). end: Esc: the one under way is called off.
// Only with Cloud live on: nothing else of Laki sends audio as you talk. cost (B10): the piece's dollars, as the log has
// them. B7: the project's words are looked up once a recording (a minute at most), not a git diff a piece
const LIVE_PIECE_MS = 10_000
const liveCalls = new Map<string, AbortController>()
const liveTerms = new Map<string, { at: number; ws: unknown; terms: Promise<string[]> }>()
const TERMS_MS = 60_000
function termsFor(id: string, ws: unknown) {
  for (const [k, x] of liveTerms) if (Date.now() - x.at > TERMS_MS) liveTerms.delete(k)
  const was = liveTerms.get(id)
  const x = was && was.ws === ws ? was : { at: Date.now(), ws, terms: voiceVocab(ws).catch(() => []) } // B33: another picked as you talk: its words from then on
  liveTerms.set(id, x)
  return x.terms
}
export async function voiceLiveChunk(o: { id?: unknown; audio?: unknown; end?: unknown; ws?: unknown }): Promise<{ text: string; cost?: number }> {
  const id = typeof o.id === 'string' && /^[\w-]{1,64}$/.test(o.id) ? o.id : ''
  if (!id) throw new Error('id: the recording')
  if (o.end === true) return liveTerms.delete(id), liveCalls.get(id)?.abort(), { text: '' }
  const v = state.settings?.voice
  if (!voiceOn(state.settings) || v?.live !== true || liveEngineOf(v) !== 'cloud') throw new Error('Cloud live is off: Settings › Voice')
  if (liveCalls.has(id)) throw new Error('one piece at a time')
  const audio = typeof o.audio === 'string' && o.audio.length <= 600_000 ? o.audio : ''
  const ms = audioMs(audio)
  if (!ms || ms > LIVE_PIECE_MS) throw new Error('audio: up to 10 seconds of WAV')
  const call = new AbortController()
  liveCalls.set(id, call)
  try {
    const terms = v.vocab === false ? [] : await termsFor(id, o.ws)
    const m: unknown = v.liveModel
    const r = await transcribe(audio, 'wav', (typeof m === 'string' && m.trim()) || sttModel(), terms, call.signal)
    return { text: r.text.trim().slice(0, 4000), ...(r.usd !== undefined && { cost: r.usd }) }
  } finally {
    liveCalls.delete(id)
  }
}
const sttModel = () => (m => (typeof m === 'string' && m.trim()) || VOICE_MODEL)(state.settings?.voice?.model as unknown)
// format: the recording's (a Telegram voice note's ogg; else wav)
const AUDIO_FORMATS = ['wav', 'mp3', 'ogg', 'oga', 'm4a', 'webm', 'flac']
// before: Cloud live's words the audio goes on from (a piece failed there: voiceCloudLive.ts), over and pause as liveJoin
// takes them; the audio can't be written down: those words all the same, and why (cut)
export async function voiceText(o: { audio?: unknown; text?: unknown; format?: unknown; before?: unknown; over?: unknown; pause?: unknown; ws?: unknown; engine?: unknown /* B42: 'local': this one by the Whisper here, whatever Settings say */ }) {
  if (!voiceOn(state.settings)) throw new Error('Voice is off: turn it on in Settings › Voice')
  const terms = state.settings?.voice?.vocab === false ? [] : await voiceVocab(o.ws).catch(() => []) // #V1: this project's words
  if (typeof o.text === 'string') return voiceAi(voiceClean(o.text.slice(0, 20000), terms), terms) // the talk key's on-device engine wrote it down (main's laki-speech): Cloud's cleanup only
  const audio = typeof o.audio === 'string' ? o.audio : ''
  if (!audio) throw new Error('no audio')
  if (audio.length > MAX_AUDIO) throw new Error('a recording up to 9 minutes')
  const before = typeof o.before === 'string' ? o.before.slice(0, 20000) : ''
  const format = String(o.format ?? 'wav')
  let cut = ''
  const heard = await (o.engine === 'local' || state.settings?.voice?.engine === 'local' ? voiceLocalText(audio, format, terms) /* a Whisper here (voiceLocal.ts): no key, no network */ : transcribe(audio, format, sttModel(), terms).then(r => r.text)).catch((e: Error) => {
    if (!before) throw e
    return (cut = e.message), ''
  })
  return { ...(await voiceAi(voiceClean(before ? liveJoin(before, heard, { over: o.over === true, pause: Number(o.pause) || 0 }) : heard, terms), terms)), ...(cut && { cut }) }
}
// a recording to OpenRouter, its words back; live: a piece of one (its signal calls it off; a busy
// provider isn't waited for, but a rate limit is, once, shortly: B7)
async function transcribe(audio: string, format: string, model: string, terms: string[], live?: AbortSignal): Promise<{ text: string; usd?: number }> {
  const key = readKey()
  if (!key) throw new Error('no OpenRouter API key: Settings › Voice')
  // rate-limited (429) or the provider busy (5xx): tried again after VOICE_AGAIN, then said so with OpenRouter's words
  // ponytail: fixed waits, not Retry-After (OpenRouter's STT sends none)
  // #V1: the terms as its prompt (OpenRouter's STT takes a prompt, context such as vocabulary, that a provider may
  // ignore); a 400 about it: once more without
  let prompt = terms.length ? terms.join(', ').slice(0, 1000) : ''
  for (let n = 0; ; n++) {
    const res = await fetch(`${api()}/audio/transcriptions`, {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', 'x-title': 'Laki' },
      body: JSON.stringify({ model, input_audio: { data: audio, format: (f => (f === 'oga' ? 'ogg' : f))(AUDIO_FORMATS.includes(format) ? format : 'wav') }, ...(prompt && { prompt }) }),
      signal: live ? AbortSignal.any([live, AbortSignal.timeout(15000)]) : AbortSignal.timeout(90000),
    }).catch((e: Error) => {
      throw new Error(`Can't reach OpenRouter: ${e.name === 'TimeoutError' ? `no answer in ${live ? 15 : 90} seconds` : e.message}`)
    })
    const j: Reply = await res.json().catch(() => ({}))
    if (res.ok && !j.error) {
      if (typeof j.text !== 'string') throw new Error("OpenRouter's answer broke off: try again") // '' is silence; none, words lost
      return { text: j.text, usd: logVoice(model, audioMs(audio), live ? VOICE_PIECE : VOICE_ASK, j.usage?.cost) }
    }
    if (res.status === 400 && prompt && /prompt/i.test(JSON.stringify(j.error ?? ''))) { // the provider won't take a prompt: without it
      prompt = ''
      n--
      continue
    }
    const busy = res.status === 429 || res.status >= 500
    if (live ? res.status === 429 && n < 1 : busy && n < VOICE_AGAIN.length) {
      await new Promise(r => setTimeout(r, live ? Math.min(400, VOICE_AGAIN[0]) : VOICE_AGAIN[n]))
      continue
    }
    const raw = typeof j.error === 'string' ? undefined : j.error?.metadata?.raw // the provider's own error: words, or its JSON
    const said = (errOf(j.error) ?? res.statusText) + (raw ? `: ${(typeof raw === 'string' ? raw : JSON.stringify(raw)).slice(0, 200)}` : '')
    throw new Error(`OpenRouter ${res.status}: ${said}${busy ? ` (${model} is busy: try again in a moment, or another model in Settings › Voice)` : ''}`)
  }
}
// a transcript's fillers out (unless Settings › Voice keeps them) and its word fixes in; what changed, for the bar
function voiceClean(text: string, terms: string[] = []) {
  const said = text.trim()
  const c = state.settings?.voice?.fillers === false ? { text: said, n: 0 } : voiceFillers(said)
  const f = voiceFix(c.text, [state.settings?.voice?.fixes, yourWords(state.settings?.voice?.words).fixes].filter(Boolean).join('\n')) // #V9: your words' heard-as forms too
  const v = vocabFix(f.text, terms) // #V1: after your own fixes
  return { text: v.text, ...(f.fixed.length && { fixed: f.fixed }), ...(v.swaps.length && { swaps: v.swaps }), ...(c.n && { fillers: c.n }) }
}
// #V9: Settings › Voice's Fix with Laki AI: the transcript, and only it (never the audio), to Laki AI with your words and
// the project's, its misheard terms put right and nothing else; a failure or an answer far from it keeps it as heard
const AI_FIX_SYSTEM = "You correct speech-to-text transcripts. Fix only words that were misheard, using the terms list (names, code identifiers, product names). Keep everything else exactly as it is: wording, order, punctuation, language. Answer with the corrected transcript only, nothing else."
async function voiceAi<T extends { text: string; fixed?: string[] }>(r: T, terms: string[]): Promise<T & { aiSkipped?: 'too different' }> {
  if (state.settings?.voice?.aiFix !== true || !r.text.trim() || !terms.length) return r
  const a = await aiComplete({ system: AI_FIX_SYSTEM, prompt: `Terms: ${terms.join(', ').slice(0, 2000)}\n\nTranscript:\n${r.text}`, temperature: 0, ask: 'voice: fix the transcript', from: 'voice', signal: AbortSignal.timeout(15000) }).catch(() => undefined)
  const t = a?.text.trim()
  if (!t || t === r.text) return r
  if (t.length > r.text.length * 1.5 + 20 || t.length < r.text.length * 0.5) return { ...r, aiSkipped: 'too different' } // ponytail: by length, not by meaning; B24: said, never dropped silently
  return { ...r, text: t, fixed: [...(r.fixed ?? []), 'Laki AI'] }
}
// #V9: your words and the project's (main's Laki Speech gets them as phrases to expect), and words to add to your list
export async function voiceWords(o: { ws?: unknown }) {
  const terms = state.settings?.voice?.vocab === false ? yourWords(state.settings?.voice?.words).terms : await voiceVocab(o?.ws).catch(() => [])
  return { terms }
}
// (the project's own words go in by themselves while Your project's words is on: then only your prompts' names)
export async function voiceSuggest() {
  const mine = yourWords(state.settings?.voice?.words).terms
  const project = state.settings?.voice?.vocab === false ? await voiceVocab().catch(() => [] as string[]) : []
  return { words: vocabSuggest(promptList().map(p => p.text), project.slice(0, 30), mine) }
}
// #V1: the vocabulary: the workspace spoken to first (its files changed against its base), the rest after; none of what
// Recording mode hides. B33: forWs: who gets the words, a workspace or a tab's (the pill's, a card's, a reply's), else
// what's looked at: this Mac's focused window, a phone's, any window's
async function voiceVocab(forWs?: unknown) {
  const views = [...clients].filter(x => x.view).sort((a, b) => Number(!!b.view!.focused) - Number(!!a.view!.focused) || Number(!!a.remote) - Number(!!b.remote))
  const seen = [forWs, ...views.map(x => x.view!.ws ?? x.view!.tab)]
  const w = seen.map(id => state.workspaces.find(x => (x.id === id || (typeof id === 'string' && x.id === state.tabs.find(t => t.id === id)?.workspace)) && !x.archived && !hidden(x))).find(Boolean)
  const files = w?.kind === 'worktree' && w.base && !w.host ? (await git(w, '--no-optional-locks', 'diff', '--name-only', '-z', w.base).catch(() => '')).split('\0').filter(Boolean).slice(0, 200) : []
  const live = state.workspaces.filter(x => !x.archived)
  const mine = yourWords(state.settings?.voice?.words).terms // #V9: yours first
  return [...new Set([...mine, ...vocabOf({
    focused: w?.id,
    files,
    workspaces: live.map(x => ({ id: x.id, name: x.name, branch: x.branch, project: x.project, hidden: hidden(x), tabs: state.tabs.filter(t => t.workspace === x.id).map(t => t.name) })),
    projects: state.projects.map(p => ({ id: p.id, name: p.name, hidden: !!state.settings?.recording && !!p.private })),
    agents: presets().map(p => p.name),
  })])].slice(0, VOCAB_MAX)
}
const VOICE_AGAIN = (process.env.LAKI_VOICE_AGAIN ?? '1000,2500').split(',').map(Number) // ms before each try again (tests: shorter)

// Q11: OpenRouter's speech-to-text models with their prices, as it lists them now (its public model list: no key, nothing
// of yours sent), kept an hour; Settings › Voice shows them. Offline: an error, and the page shows the prices Laki came with
let sttList: { at: number; models: VoiceModel[] } | undefined
const STT_KEEP = 3600e3
export async function voiceModels(): Promise<{ at: number; models: VoiceModel[] }> {
  if (sttList && Date.now() - sttList.at < STT_KEEP) return sttList
  const res = await fetch(`${api()}/models?output_modalities=transcription`, { headers: { 'x-title': 'Laki' }, signal: AbortSignal.timeout(15000) }).catch((e: Error) => {
    throw new Error(`Can't reach OpenRouter: ${e.name === 'TimeoutError' ? 'no answer in 15 seconds' : e.message}`)
  })
  if (!res.ok) throw new Error(`OpenRouter ${res.status}: its model list`)
  const j: Reply = await res.json().catch(() => ({}))
  const models: VoiceModel[] = (Array.isArray(j?.data) ? j.data : []).slice(0, 300).flatMap(m => {
    const price = voicePrice(m?.pricing)
    return typeof m?.id === 'string' && /^[\w.-]+\/[\w.:-]+$/.test(m.id) && price ? [{ id: m.id.slice(0, 120), name: String(m.name ?? m.id).slice(0, 120), price, perMin: voicePerMinute(m.pricing) }] : []
  })
  return (sttList = { at: Date.now(), models })
}
