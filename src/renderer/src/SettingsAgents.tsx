// Settings' agent sections: AI (Laki AI's backend, model, key, spending), Voice, the agent skill, and each agent's
// accounts in Agents & profiles. Settings.tsx re-exports it.
import { accountMark, AI_CLIS, neverKey, type AiBackendRow, TAB_COLORS, type TgAi, type Account, type AccountAgent, type AccountView, type Agent, type AgentCli, type AgentContext, AGENT_NAMES, skillNotes, skillOther, type AgentUsage, AI_CONTEXT_MAX, MEMORY_HOW, AI_MODEL, AI_STEPS, type AiBackend, type AiSettings, type AiTotals, type Doctor, effortsFor, HOME_ACCOUNT, IMAGE_DAYS, type Preset, VOICE_MODEL, type LiveEngine, liveEngineOf, liveOn, rateTimes, type VoiceModel, voicePerMinute, voicePrice, voiceRecords, type VoiceSettings, type VoiceSpend, AI_AT_ONCE } from '../../shared/types'
import { cutSays, shortenAsk } from '../../shared/ruleLimit'
import { PRICED, VOICE_MODELS } from '../../shared/voiceModels'
import { useEffect, useRef, useState } from 'react'
import { heardText, micTest, TEST_MS, useLevel, voiceLiveCan } from './voice'
import { LIVE_CHUNK_MS, LIVE_X, SILENCES } from '../../shared/talk'
import { older, TESTED } from '../../shared/agentTested'
import { api, api as daemon, bridge } from './api'
import { AskDiff } from './Diff'
import { Group, Says } from './SettingsKit'
import { mcpOut } from './mcpOut'
import { acctStyle, Ghosts, ask, askText, Icon, IconButton, Switch } from './ui'
import { ModelPicker, useAgentModels } from './ModelPicker'
import { BACKENDS, money, tokens } from './Ai'
import { mostRoom } from './Usage'
import { clock, shortPath } from './text'
import { LevelBars } from './PromptInput'
import './stats.css'
import { whisperLang, whisperUrl } from '../../shared/whisper'
import type { AuditedSkill, SkillAuditView, SkillFlag } from '../../shared/skillAudit'
import type { LocalModel } from '../../shared/types'

// Settings › AI: Laki's own AI (daemon/ai.ts, the AI page): on, how it runs, the OpenRouter key (a file only you can
// read: sent once, never shown again), each backend's model, the steps an ask may take, and what it cost
export type AiApi = { state: () => Promise<{ key: boolean; endpointKey?: boolean; totals: AiTotals }>; key: (key: string) => Promise<{ key: boolean }>; endpointKey?: (key: string) => Promise<{ key: boolean }>; endpointTest?: () => Promise<{ model: string; text: string }>; open: () => void }
const AI_HOW: [AiBackend, string][] = [
  ['openrouter', 'Any model OpenRouter has, paid per token with your API key'],
  ['claude', 'Claude Code in the background (claude -p), on your Claude plan or its API key'],
  ['codex', 'Codex in the background (codex exec), on your ChatGPT plan'],
  ['endpoint', 'Your own OpenAI-compatible server (a local one, or a provider): its URL, model and key below; not priced'],
  ['grok', 'Grok in the background (grok agent over ACP), on your SuperGrok or X plan: held to Laki’s tools'],
  ['gemini', 'Antigravity in the background (agy acp), on your Google plan: its own tools run as its settings allow'],
  ['opencode', 'OpenCode in the background (opencode acp), on its own sign-in: its shell, edits and fetches ask you first'],
]
const MODEL_HINT: Partial<Record<AiBackend, string>> = { claude: 'its default: sonnet, opus, haiku…', codex: 'its default: gpt-5.6-sol…', grok: 'its default: grok-4.7…', gemini: 'its default: gemini-4-neon…', opencode: 'its default: opencode/…' }
const PAID = { tokens: 'paid per token with your key', plan: 'on your plan, through its CLI: no cost shown', own: 'on your own server: not priced', free: 'free, offline' } as const
const TG = { yes: 'answers from Telegram', full: 'from Telegram only with Full access (Settings › AI › From Telegram)', no: 'not from Telegram' } as const
// what a backend row says under a picker: ready or why not, who pays, Telegram's rule
const rowSays = (r: AiBackendRow) => `${r.ready ? 'Ready' : r.why}; ${PAID[r.pays]}; ${TG[r.telegram]}.`
// a backend and profile picked from aiBackends' rows (Settings › AI › Runs with, a bot's): the API ones, then each agent's
// CLI and profiles; one not ready stays listed, greyed with why. inherit: a first row for none (a bot's: as Settings › AI)
// the models its agent says it has (ModelPicker.tsx useAgentModels, every picker's one list): undefined while asked
// the first time; none for OpenRouter and an endpoint
export const useModels = (agent?: string, preset?: string) => (m => (m.items.length || m.status === 'ok' || m.status === 'err' ? m.items : undefined))(useAgentModels(agent, preset))

export function BackendPick({ value, onPick, inherit, label = 'Backend' }: { value: { backend?: AiBackend; preset?: string }; onPick: (v: { backend?: AiBackend; preset?: string }) => void; inherit?: string; label?: string }) {
  const [rows, setRows] = useState<(AiBackendRow & { backend: AiBackend | 'pi' })[]>([])
  useEffect(() => void api.call('aiBackends').then(r => setRows(r.flatMap(x => (x.backend === 'apple' ? [] : [{ ...x, backend: x.backend }])) /* quick asks only: AppleQuick */), () => setRows([])), [])
  const id = value.backend ? (value.preset ? `preset:${value.preset}` : value.backend) : ''
  const row = rows.find(r => r.id === id)
  const groups = [...new Set(rows.map(r => r.backend))].filter(b => b !== 'openrouter' && b !== 'endpoint')
  const opt = (r: AiBackendRow) => (
    <option key={r.id} value={r.id} disabled={(!r.ready && r.id !== id) || r.backend === 'pi'}>
      {r.ready ? r.label : `${r.label} · ${r.why}`}
    </option>
  )
  return (
    <>
      <label>
        {label}
        <select value={id} aria-label={label ? undefined : 'Backend'} onChange={e => (r => onPick(r && r.backend !== 'pi' ? { backend: r.backend, preset: r.preset } : {}))(rows.find(x => x.id === e.target.value))}>
          {inherit !== undefined && <option value="">{inherit}</option>}
          {!row && id && <option value={id}>{value.preset ?? BACKENDS[value.backend!]}</option>}
          {rows.filter(r => r.backend === 'openrouter' || r.backend === 'endpoint').map(opt)}
          {groups.map(g => (
            <optgroup key={g} label={g === 'pi' ? 'Pi' : BACKENDS[g]}>
              {rows.filter(r => r.backend === g).map(opt)}
            </optgroup>
          ))}
        </select>
      </label>
      {row && <p className="muted small">{rowSays(row)}</p>}
    </>
  )
}
// F18: the quick helpers on Apple's on-device model: its state and a Test; none where there's no such row (Linux, a build
// without it)
function AppleQuick({ ai, onChange }: { ai: AiSettings; onChange: (a: AiSettings) => void }) {
  const [row, setRow] = useState<AiBackendRow>()
  const [said, setSaid] = useState('')
  useEffect(() => void api.call('aiBackends').then(r => setRow(r.find(x => x.backend === 'apple')), () => setRow(undefined)), [])
  if (!row) return null
  const on = ai.fastOn === 'apple'
  const test = () => (setSaid('Asking…'), void api.call('aiBackendTest', { id: 'apple' }).then(r => setSaid(`${r.text} (${(r.ms / 1000).toFixed(1)} s)`), (e: Error) => setSaid(e.message)))
  return (
    <div className="setting-box">
      <Switch className="switch-row" on={on} onChange={v => onChange({ ...ai, fastOn: v ? 'apple' : undefined })}>
        <Says title="Quick asks on this Mac" hint="Explain, Read out, Improve prompt, Prompt blame and a bot's Dispatch by Apple's own model: free, offline, nothing leaves the Mac. Short asks only, and plainer answers than a big model's" />
      </Switch>
      <div className="row small">
        <span className={row.ready ? 'muted' : 'warn'}>{row.ready ? 'Ready · free · offline' : row.why}</span>
        <button type="button" disabled={said === 'Asking…'} onClick={test}>
          Test
        </button>
        {said && <span className="muted">{said}</span>}
      </div>
      {on && (
        <Switch className="switch-row" on={ai.fastElse === true} onChange={v => onChange({ ...ai, fastElse: v || undefined })}>
          <Says title="Else ask Laki AI's backend" hint="When the Mac's model can't (too long, not ready): the backend above answers, at its price. Off: it says why instead" />
        </Switch>
      )}
    </div>
  )
}
// Settings › AI › Backends: every row, why it's ready or not, who pays, Telegram's rule, who uses it; Test asks it
function BackendsTable() {
  const [rows, setRows] = useState<AiBackendRow[]>([])
  const [said, setSaid] = useState<Record<string, string>>({})
  const load = () => api.call('aiBackends').then(setRows, (e: Error) => setSaid({ '': e.message }))
  useEffect(() => void load(), [])
  const test = (id: string) => {
    setSaid(x => ({ ...x, [id]: 'Asking…' }))
    api.call('aiBackendTest', { id }).then(
      r => (setSaid(x => ({ ...x, [id]: `${r.text} (${(r.ms / 1000).toFixed(1)} s)` })), load()),
      (e: Error) => (setSaid(x => ({ ...x, [id]: e.message })), load()),
    )
  }
  return (
    <div className="nt-wrap">
      {said[''] && <p className="muted small">{said['']}</p>}
      <table className="nt-table">
        <thead>
          <tr>
            <th>Backend</th>
            <th>Status</th>
            <th>Paid</th>
            <th>Telegram</th>
            <th>Used by</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.id}>
              <th scope="row">
                {r.label}
                {said[r.id] && <div className="muted small">{said[r.id]}</div>}
              </th>
              <td>{r.ready ? 'Ready' : r.why}</td>
              <td>{r.pays === 'tokens' ? 'Per token' : r.pays === 'plan' ? 'Your plan' : r.pays === 'free' ? 'Free · offline' : 'Your server'}</td>
              <td>{r.telegram === 'yes' ? 'Yes' : r.telegram === 'full' ? 'Full access only' : 'No'}</td>
              <td>{r.usedBy.join(', ') || '—'}</td>
              <td>
                <button type="button" disabled={r.backend === 'pi' || said[r.id] === 'Asking…'} onClick={() => test(r.id)}>
                  Test
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
// the OpenRouter key's field: Laki AI's and Voice's cloud share one key, in a file only you can read (never shown again)
const KEY_HINT = "Kept in a file only you can read, in Laki's data folder: never in its settings, never shown again. Laki AI and Voice share it"
function OpenRouterKey({ has, save, label = 'OpenRouter API key', hint = 'sk-or-v1-…' }: { has?: boolean; save: (key: string) => Promise<{ key: boolean }>; label?: string; hint?: string }) {
  const [key, setKey] = useState('')
  const [said, setSaid] = useState('')
  const go = (k: string) => save(k).then(r => (setKey(''), setSaid(r.key ? 'Saved' : 'Removed')), e => setSaid(e.message))
  return (
    <>
      <div className="row-buttons">
        <input
          className="mono grow"
          type="password"
          autoComplete="off"
          value={key}
          placeholder={has ? '•••••••• saved: paste another to replace it' : hint}
          spellCheck={false}
          aria-label={label}
          onChange={e => (setKey(e.target.value), setSaid(''))}
          onKeyDown={e => e.key === 'Enter' && key.trim() && go(key)}
        />
        <button type="button" className="primary" disabled={!key.trim()} onClick={() => go(key)}>
          Save
        </button>
        {has && (
          <button type="button" onClick={() => go('')}>
            Remove
          </button>
        )}
      </div>
      {said && <p className="muted small">{said}</p>}
    </>
  )
}

// Settings › Voice (voice.ts): the mic and hold Fn, on this Mac (macOS dictation) or in the cloud (Laki records,
// OpenRouter's speech-to-text writes it down). The models: OpenRouter's speech-to-text ones, the first the default, each
// with its price as of PRICED (Q11: OpenRouter's now when its list loads, voiceModels; its other models under them);
// Another model… takes any id
// (shared/voiceModels.ts). B5: each option says a minute's price first, so models and live modes compare
const fixedRate = (id: string) => VOICE_MODELS.find(m => m[0] === id)?.[2]
const rateIn = (now: VoiceModel[] | undefined, id: string) => (now ? now.find(m => m.id === id)?.perMin : voicePerMinute(fixedRate(id))) // one its list no longer has: none
const priceWords = (now: VoiceModel[] | undefined, id: string, x = 1) => {
  const rate = rateIn(now, id)
  const price = now ? now.find(m => m.id === id)?.price : voicePrice(fixedRate(id))
  return [rate && rateTimes(rate, x).label, price && price !== 'free' && `(${price})`].filter(Boolean).join(' ')
}
// the models as a select's options, each with its price; x: what Cloud live sends over what you said
function ModelOptions({ now, x }: { now?: VoiceModel[]; x?: number }) {
  const more = now?.filter(m => !VOICE_MODELS.some(v => v[0] === m.id)) ?? []
  const opt = (id: string, says: string) => (
    <option key={id} value={id}>
      {[says, priceWords(now, id, x)].filter(Boolean).join(' · ')}
    </option>
  )
  return (
    <>
      {VOICE_MODELS.map(([id, says]) => opt(id, `${says}${id === VOICE_MODEL ? ' (default)' : ''}`))}
      {more.length > 0 && <optgroup label="More on OpenRouter">{more.map(m => opt(m.id, m.name))}</optgroup>}
    </>
  )
}
// B5: Live transcription's engine: what writes the words as you talk, each with its price up front; Cloud live says what it
// costs and what it sends before it's on
const FREE = voicePerMinute({ prompt: 0 })!.label
const LIVE_CAPS = [0, 0.01, 0.02, 0.05, 0.1, 0.25] // B10: Limit a recording's, dollars
function LiveEnginePick({ v, now, asking, setAsking, onChange }: { v: VoiceSettings; now?: VoiceModel[]; asking: boolean; setAsking: (on: boolean) => void; onChange: (v: VoiceSettings) => void }) {
  const cloud = v.engine === 'cloud'
  const by = liveEngineOf(v)
  const model = v.model || VOICE_MODEL
  const liveModel = v.liveModel || model
  const rate = rateIn(now, model)
  const liveRate = (r => r && rateTimes(r, LIVE_X).label)(rateIn(now, liveModel))
  const pick = (liveEngine: LiveEngine) => onChange({ ...v, on: undefined, live: true, liveEngine: liveEngine === liveEngineOf({ ...v, liveEngine: undefined }) ? undefined : liveEngine })
  const on = liveOn(v, voiceLiveCan())
  return (
    <>
      {on && (
        <div className="grid2">
          <label>
            Live engine
            <select value={asking && cloud ? 'cloud' : by} onChange={e => (e.target.value === 'cloud' ? by !== 'cloud' && setAsking(true) : (setAsking(false), pick(e.target.value as LiveEngine)))}>
              <option value="mac" disabled={!voiceLiveCan()}>On this Mac: its words are the text · {FREE}</option>
              <option value="hybrid" disabled={!voiceLiveCan() || !voiceRecords(v)}>
                Hybrid: live on this Mac, the text {cloud ? `from the model below · ${[rate?.label, '1× final'].filter(Boolean).join(', ')}` : v.engine === 'local' ? `from your Whisper · ${FREE}` : 'from Cloud or your Whisper (pick one above)'}
              </option>
              <option value="cloud" disabled={!cloud}>
                Cloud live: written on OpenRouter as you talk{cloud ? ` · ${[liveRate, `about ${LIVE_X}× for its pieces`].filter(Boolean).join(', ')}` : ' (pick Cloud above)'}
              </option>
            </select>
          </label>
          {by === 'cloud' && (
            <label>
              Live model
              <select value={v.liveModel ?? ''} onChange={e => onChange({ ...v, liveModel: e.target.value || undefined })}>
                <option value="">Same as Model below{liveRate && !v.liveModel ? ` · ${liveRate}` : ''}</option>
                <ModelOptions now={now} x={LIVE_X} />
                {v.liveModel && !VOICE_MODELS.some(m => m[0] === v.liveModel) && !now?.some(m => m.id === v.liveModel) && <option value={v.liveModel}>{v.liveModel}</option>}
              </select>
            </label>
          )}
          {by === 'cloud' && (
            <label data-tip="As its live pieces reach it, the recording stops and what you said so far is typed, never sent">
              Limit a recording
              <select value={LIVE_CAPS.includes(v.maxUtteranceUsd ?? 0) ? v.maxUtteranceUsd ?? 0 : 0} onChange={e => onChange({ ...v, maxUtteranceUsd: Number(e.target.value) || undefined })}>
                {LIVE_CAPS.map(n => <option key={n} value={n}>{n ? `$${n}` : 'None'}</option>)}
              </select>
            </label>
          )}
        </div>
      )}
      {on && by === 'cloud' && v.vocab !== false && <p className="small muted">With Your project’s words on, its pieces go with the names of your workspaces, branches and tabs, and of the files the workspace in front changed (never a .env or a key’s).</p>}
      {asking && cloud && (
        <div className="live-ask" role="group" aria-label="Turn on Cloud live?">
          <p className="small warn">
            Cloud live sends what you say to {liveModel} on OpenRouter in pieces of {LIVE_CHUNK_MS / 1000} seconds, as you talk. The pieces overlap and a provider may count each call as longer than it is, so it costs
            about {LIVE_X}× a recording sent once{liveRate ? `: ${liveRate}${rate && v.liveModel === undefined ? `, not ${rate.label}` : ''}` : ''}. Silence isn't sent.
          </p>
          <div className="row">
            <button type="button" className="primary" onClick={() => (setAsking(false), pick('cloud'))}>Use Cloud live</button>
            <button type="button" onClick={() => setAsking(false)}>Cancel</button>
          </div>
        </div>
      )}
    </>
  )
}
// B5: the last 30 days' recordings in the cloud: their minutes, about what they cost (the AI log's; Usage has them by day)
function VoiceSpent() {
  const [d, setD] = useState<VoiceSpend>()
  useEffect(() => void api.call('voiceSpend').then(setD, () => {}), []) // a daemon from before it: no line
  if (!d) return null
  return <p className="muted small">{d.ms || d.cost ? `Last ${d.days} days: ${d.ms < 60e3 ? `${Math.round(d.ms / 1000)} s` : `${(d.ms / 60e3).toFixed(d.ms < 6e5 ? 1 : 0)} min`} of talk in the cloud, about ${money(d.cost)} (Usage has it by day, as Voice)` : `Last ${d.days} days: nothing written down in the cloud`}</p>
}

// Settings › Voice's Test: talk for up to 10 seconds with the level moving, hear it back, and (the cloud's) see what
// the speech model wrote; a silent recording says so, with the input's name. On this Mac: the level and the playback
// only (macOS writes what you dictate, Laki never sees it)
type Tested = { url: string; heard: boolean; device?: string; text?: string; err?: string }
// Settings › Voice › Local: the Whisper found here (the daemon's voiceLocalFind), its own path and model if you'd
// rather name them; Test above writes a recording down with it
function LocalWhisper({ v, onChange }: { v: VoiceSettings; onChange: (v: VoiceSettings) => void }) {
  const [found, setFound] = useState<{ bin?: string; kind?: string; model?: string; need?: string } | { error: string } | null>(null)
  const n = useRef(0) // the latest look's: an older one's answer never over it
  const look = () => (k => void api.call<{ bin?: string; kind?: string; model?: string; need?: string }>('voiceLocalFind').then(r => k === n.current && setFound(r), (e: Error) => k === n.current && setFound({ error: e.message })))(++n.current)
  useEffect(() => (t => () => clearTimeout(t))(window.setTimeout(look, 500)), [v.localCmd, v.localModel]) // once the setting has reached the daemon
  const f = found && !('error' in found) ? found : undefined
  return (
    <Group title="Local Whisper" hint="Found on your PATH (and Homebrew's), or the one you name here">
      <p className={`small ${f?.bin && !f.need ? '' : 'warn'}`} role="status">
        {!found ? 'Looking…' : 'error' in found ? found.error : f?.bin ? `${f.kind === 'mlx' ? 'mlx_whisper' : 'whisper.cpp'}: ${f.bin}${f.model ? ` · ${f.model}` : ''}${f.need ? ` · ${f.need}` : ''}` : f?.need}
        {' '}
        <button type="button" className="link" onClick={look}>
          Check again
        </button>
      </p>
      <div className="grid2">
        <label>
          Program
          <input className="mono" value={v.localCmd ?? ''} placeholder="found by itself" spellCheck={false} onChange={e => onChange({ ...v, localCmd: e.target.value || undefined })} />
        </label>
        <label>
          Model
          <input className="mono" value={v.localModel ?? ''} placeholder={f?.kind === 'mlx' ? "mlx_whisper's own" : 'a ggml-*.bin file'} spellCheck={false} onChange={e => onChange({ ...v, localModel: e.target.value || undefined })} />
        </label>
        <label>
          Language
          <input className={`mono${v.localLang && whisperLang(v.localLang) !== v.localLang.trim() ? ' bad' : ''}`} value={v.localLang ?? ''} placeholder="auto" spellCheck={false} data-tip="auto, or a language's code: en, uk, de, es… (a set one skips guessing, and gets short words right)" onChange={e => onChange({ ...v, localLang: e.target.value.toLowerCase() || undefined })} />
        </label>
        <label>
          Server on this Mac
          <input className={`mono${v.localUrl && !whisperUrl(v.localUrl) ? ' bad' : ''}`} value={v.localUrl ?? ''} placeholder="http://127.0.0.1:8178/inference" spellCheck={false} data-tip="whisper.cpp's whisper-server, kept running so no model loads per recording: asked first, the program if it doesn't answer. This Mac only (127.0.0.1, localhost)" onChange={e => onChange({ ...v, localUrl: e.target.value || undefined })} />
        </label>
      </div>
      {v.localUrl && !whisperUrl(v.localUrl) && <p className="field-err small">Only a server on this Mac: http://127.0.0.1:…, http://localhost:…</p>}
    </Group>
  )
}

function MicTest({ cloud }: { cloud: boolean }) {
  const [rec, setRec] = useState(0) // recording since (ms), 0: not
  const [got, setGot] = useState<Tested | { fail: string } | null>(null)
  const test = useRef<ReturnType<typeof micTest> | null>(null)
  const [, tick] = useState(0)
  const level = useLevel()
  useEffect(() => {
    if (!rec) return
    const t = setInterval(() => tick(n => n + 1), 250)
    return () => clearInterval(t)
  }, [rec])
  const left = useRef(false)
  useEffect(() => () => ((left.current = true), void test.current?.stop()), []) // the page left mid-test: the mic closed, nothing kept or written
  const url = got && 'url' in got ? got.url : ''
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url])
  const start = async () => {
    const t = (test.current = micTest())
    setGot(null)
    setRec(Date.now())
    try {
      const r = await t.done
      if (left.current) return
      const u = URL.createObjectURL(r.audio)
      const mine = (s: typeof got, more: Partial<Tested>) => (s && 'url' in s && s.url === u ? { ...s, ...more } : s) // a newer test's stays
      setGot({ url: u, heard: r.heard, device: r.device })
      if (cloud && r.heard) heardText(r.audio).then(text => setGot(s => mine(s, { text })), (e: Error) => setGot(s => mine(s, { err: e.message })))
    } catch (e) {
      setGot({ fail: `Microphone: ${(e as Error).message}` })
    } finally {
      setRec(0)
    }
  }
  const sec = (ms: number) => `0:${String(Math.min(TEST_MS, Math.max(0, ms)) / 1000 | 0).padStart(2, '0')}`
  return (
    <div className="mic-test">
      <div className="row-buttons">
        {rec ? (
          <>
            <span className="mic-test-rec" role="status">
              ● Recording {sec(Date.now() - rec)} of {sec(TEST_MS)}
            </span>
            <LevelBars l={level} className="mic-test-level" />
            <button type="button" onClick={() => test.current?.stop()}>
              Stop
            </button>
          </>
        ) : (
          <button type="button" data-tip="Talk for up to 10 seconds, then hear it back" onClick={start}>
            {got ? 'Try again' : 'Test the microphone'}
          </button>
        )}
      </div>
      {got && 'fail' in got && <p className="warn small">{got.fail}</p>}
      {got && 'url' in got && (
        <>
          <audio className="mic-test-audio" src={got.url} controls autoPlay aria-label="What it recorded" />
          {!got.heard ? (
            <p className="warn small">Nothing heard: check the input device{got.device ? ` (${got.device})` : ''}</p>
          ) : cloud ? (
            <p className="small">{got.err ? <span className="warn">{got.err}</span> : got.text === undefined ? <span className="muted">Writing it down…</span> : got.text ? <>Heard: “{got.text}”</> : <span className="warn">The model wrote nothing: try again, closer to the microphone</span>}</p>
          ) : (
            <p className="muted small">
              The microphone works{got.device ? ` (${got.device})` : ''}. macOS writes what you dictate: its languages and microphone are in System Settings › Keyboard › Dictation.
            </p>
          )}
        </>
      )}
    </div>
  )
}

// the talk key's engine (Settings › Voice › Talk key): On this Mac (Laki Speech, Apple's on-device recognition, main's)
// with its language, or Cloud (Speech to text's). Not in this build (Linux, a dev run, no swiftc at pack): nothing to pick
// a locale's language in words; one Intl doesn't take (en_US): none
const langName = (l: string) => {
  try {
    return new Intl.DisplayNames(undefined, { type: 'language' }).of(l)
  } catch {
    return undefined
  }
}
// what Laki Speech listens in (voice.locale): the talk key's On this Mac and Live transcription
function SpeechLanguage({ v, onChange, locales }: { v: VoiceSettings; onChange: (v: VoiceSettings) => void; locales?: string[] }) {
  const [got, setGot] = useState(locales)
  useEffect(() => void (!locales && bridge?.speechLocales?.().then(r => setGot(r.locales), () => {})), []) // couldn't ask: the one picked alone
  const locale = v.locale || 'en-US'
  return (
    <label>
      Language
      <select value={locale} onChange={e => onChange({ ...v, locale: e.target.value === 'en-US' ? undefined : e.target.value })}>
        {[...new Set([...(locales ?? got ?? []), locale])].map(l => (
          <option key={l} value={l}>
            {(n => (n ? `${n} (${l})` : l))(langName(l))}
          </option>
        ))}
      </select>
    </label>
  )
}
export function TalkEngine({ v, onChange }: { v: VoiceSettings; onChange: (v: VoiceSettings) => void }) {
  const [got, setGot] = useState<{ locales?: string[]; none?: true; error?: string }>()
  useEffect(() => void bridge?.speechLocales?.().then(setGot, (e: Error) => setGot({ error: e.message })), [])
  if (!bridge?.speechLocales || got?.none) return null
  const mac = v.talkEngine === 'mac'
  const locale = v.locale || 'en-US'
  const list = got?.locales ?? []
  const missing = mac && !!got?.locales && !list.includes(locale)
  return (
    <div className="setting-box">
      <div className="grid2">
        <label>
          Writes it down
          <select value={mac ? 'mac' : 'cloud'} onChange={e => onChange({ ...v, talkEngine: e.target.value === 'mac' ? 'mac' : undefined })}>
            <option value="mac">On this Mac: nothing leaves it</option>
            <option value="cloud">Cloud: Speech to text above</option>
          </select>
        </label>
        {mac && <SpeechLanguage v={v} onChange={onChange} locales={list} />}
      </div>
      {mac && (
        <p className={`small ${missing || got?.error ? 'warn' : 'muted'}`}>
          {got?.error
            ? `Couldn't ask this Mac which languages it knows: ${got.error}`
            : missing
              ? `This Mac doesn't recognize ${locale} on its own (System Settings › Keyboard › Dictation adds languages).`
              : "Apple's speech recognition, on this Mac: one language at a time. macOS asks once for the microphone and speech recognition."}
          {(missing || got?.error) && (
            <>
              {' '}
              <button type="button" className="link" onClick={() => onChange({ ...v, talkEngine: undefined })}>
                Use Cloud
              </button>
            </>
          )}
        </p>
      )}
    </div>
  )
}

// Q14: a model's price as the Model line shows it (OpenRouter's now, its list once a window; else VOICE_MODELS', as of
// PRICED): the talk key's Conversation bills each utterance
let priced: Promise<VoiceModel[] | undefined> | undefined
export function useVoicePrice(id: string, on: boolean) {
  const [now, setNow] = useState<VoiceModel[]>()
  useEffect(() => void (on && (priced ??= api.call<{ models: VoiceModel[] }>('voiceModels').then(r => r.models, () => undefined)).then(setNow)), [on])
  return priceWords(now, id)
}

// #V9: your own words: a line each, `term` or `term = heard as, …` (a list pasted whole); Suggest offers the names your
// prompts use (and the project's, while Your project's words is off: else they go in by themselves), a click adds one. Fix with Laki AI: the text only, never the audio
function YourWords({ v, onChange }: { v: VoiceSettings; onChange: (v: VoiceSettings) => void }) {
  const [sug, setSug] = useState<string[] | string>()
  const add = (w: string) => (onChange({ ...v, words: `${(v.words ?? '').trimEnd()}${v.words?.trim() ? '\n' : ''}${w}` }), setSug(s => (Array.isArray(s) ? s.filter(x => x !== w) : s)))
  return (
    <Group title="Your words" hint="Repo names, @backend, branches, libraries, models: a line each, and how it mishears one after = if you know (Laki = lucky, lakey). Used by Cloud and by the talk key's On this Mac, before the word fixes below">
      <textarea className="mono" rows={4} maxLength={20000} spellCheck={false} value={v.words ?? ''} placeholder={'Laki = lucky, lakey\n@backend\npgvector\nclaude-opus-5-5'} aria-label="Your words" onChange={e => onChange({ ...v, words: e.target.value || undefined })} />
      <div className="row-buttons">
        <button type="button" onClick={() => (setSug('…'), void api.call<{ words: string[] }>('voiceSuggest').then(r => setSug(r.words.length ? r.words : 'Nothing new to suggest'), e => setSug((e as Error).message)))}>
          Suggest words
        </button>
        {typeof sug === 'string' && <span className="muted small">{sug}</span>}
      </div>
      {Array.isArray(sug) && (
        <div className="row-buttons">
          {sug.map(w => (
            <button key={w} type="button" className="small" data-tip="Add it to your words" onClick={() => add(w)}>
              + {w}
            </button>
          ))}
        </div>
      )}
      <div className="setting-box">
        <Switch className="switch-row" on={v.aiFix === true} onChange={aiFix => onChange({ ...v, aiFix: aiFix || undefined })}>
          <Says title="Fix with Laki AI" hint="The text it heard (never the audio) goes to Laki AI with these words, which puts right the ones it misheard. A call each time you talk, in Laki AI's call log" />
        </Switch>
      </div>
    </Group>
  )
}

export function VoiceSection({ v, keyApi, onChange, soundNone }: { v: VoiceSettings; keyApi: AiApi; onChange: (v: VoiceSettings) => void; soundNone?: boolean /* notifications' sound None: Sounds off unless turned on */ }) {
  const [has, setHas] = useState<boolean>()
  useEffect(() => void keyApi.state().then(st => setHas(st.key), () => {}), [])
  const cloud = v.engine === 'cloud' && v.on !== false // turned off before it was on by default: this Mac's until Cloud is picked again
  const local = v.engine === 'local' && v.on !== false // a Whisper of yours here (daemon/voiceLocal.ts)
  const says = liveOn(v, voiceLiveCan()) // Live transcription: Laki records you with macOS dictation picked too
  const rec = cloud || local || says // Laki records you: hold Fn, Send as you stop and the rest below
  const model = v.model || VOICE_MODEL
  const [live, setLive] = useState<{ at: number; models: VoiceModel[] } | { error: string } | null>(null) // OpenRouter's list now
  useEffect(() => void (cloud && !live && api.call<{ at: number; models: VoiceModel[] }>('voiceModels').then(setLive, (e: Error) => setLive({ error: e.message }))), [cloud])
  const now = live && 'models' in live ? live.models : undefined
  const [asking, setAsking] = useState(false) // Cloud live, not on yet: what it costs first
  const more = now?.filter(m => !VOICE_MODELS.some(x => x[0] === m.id)) ?? []
  const [other, setOther] = useState(!VOICE_MODELS.some(m => m[0] === model)) // Another model…: a typed id
  const isMore = other && more.some(m => m.id === model)
  return (
    <>
      <h2>Voice</h2>
      <p className="muted small">
        The mic in every prompt box, and in the cloud hold Fn: talk instead of typing. On this Mac it's macOS dictation; in the cloud Laki records you,
        a speech-to-text model on OpenRouter writes it down, and the text goes where your cursor is.
      </p>
      <Group title="Speech to text">
        <div className="grid2">
          <label>
            Engine
            <select value={cloud ? 'cloud' : local ? 'local' : 'device'} onChange={e => onChange({ ...v, on: undefined, engine: e.target.value === 'cloud' || e.target.value === 'local' ? e.target.value : undefined })}>
              <option value="device">On this Mac: macOS dictation · {FREE}</option>
              <option value="local">On this Mac: Whisper (local) · {FREE}</option>
              <option value="cloud">Cloud: OpenRouter{(r => (r ? ` · ${r.label}` : ''))(rateIn(now, model))}</option>
            </select>
          </label>
        </div>
        <p className="muted small">
          {local
            ? 'Laki records you and a Whisper on this Mac writes it down: nothing leaves it, no key, free. whisper.cpp (brew install whisper-cpp) or mlx_whisper (pipx install mlx-whisper); the first words take a moment as its model loads.'
            : cloud
            ? 'Your recording goes to OpenRouter and the model you pick below, then is gone: Laki keeps neither the audio nor the text. Paid per minute of audio with your OpenRouter key, about $0.10 an hour with MAI-Transcribe 2.'
            : 'Free, and on this Mac where macOS can (System Settings › Keyboard › Dictation: its languages and microphone). Press Fn twice anywhere to start it. Cloud adds a choice of model and hold Fn to talk.'}
        </p>
        <MicTest cloud={cloud || local} />
        {(voiceLiveCan() || cloud) && (
          <div className="setting-box">
            <Switch className="switch-row" on={says} onChange={live => (live && !voiceLiveCan() ? setAsking(true) : (setAsking(false), onChange({ ...v, live: live || undefined, ...(live && { on: undefined }) })))}>
              <Says
                title="Live transcription"
                hint={liveEngineOf(v) === 'cloud' || !voiceLiveCan() ? 'Your words show in the bar as you say them, written by a model on OpenRouter a piece at a time, and typed where your cursor is as you stop' : liveEngineOf(v) === 'mac' && (cloud || local) ? "Your words show in the bar as you say them, and are typed where your cursor is as you stop: Apple's speech recognition writes them on this Mac, nothing leaves it" : `Your words show in the bar as you say them: Apple's speech recognition writes them on this Mac, nothing leaves it. ${cloud || local ? `As you stop, the recording goes to ${cloud ? 'the model below' : 'your Whisper'} and its exact text is what's typed` : "As you stop, they're typed where your cursor is, in place of macOS dictation"}. macOS asks once for the microphone and speech recognition`}
              />
            </Switch>
            {(says || asking) && <LiveEnginePick v={v} now={now} asking={asking} setAsking={setAsking} onChange={onChange} />}
            {says && liveEngineOf(v) !== 'cloud' && <SpeechLanguage v={v} onChange={onChange} />}
          </div>
        )}
      </Group>
      {cloud && (
        <>
          <Group title="OpenRouter API key" hint={KEY_HINT}>
            <OpenRouterKey has={has} save={k => keyApi.key(k).then(r => (setHas(r.key), r))} />
          </Group>
          <Group title="Model" hint="A speech-to-text model on OpenRouter (openrouter.ai/models, Speech to text); the language is found by itself">
            <label>
              Model
              <select
                value={isMore ? model : other ? '' : model}
                onChange={e => (e.target.value ? (setOther(!VOICE_MODELS.some(m => m[0] === e.target.value)), onChange({ ...v, model: e.target.value === VOICE_MODEL ? undefined : e.target.value })) : (setOther(true), isMore && onChange({ ...v, model: undefined })))}
              >
                <ModelOptions now={now} />
                <option value="">Another model…</option>
              </select>
            </label>
            <p className="muted small">
              {now
                ? `Prices: OpenRouter's now (${clock((live as { at: number }).at)}); /min is a minute of talk, ~ a guess for a model paid by the token`
                : live
                  ? `Prices as of ${PRICED}: OpenRouter's list didn't load (${(live as { error: string }).error}); /min is a minute of talk, ~ a guess for a model paid by the token`
                  : `Prices as of ${PRICED}, OpenRouter's now in a moment; /min is a minute of talk, ~ a guess for a model paid by the token`}
            </p>
            {other && !isMore ? (
              <label>
                Model id
                <input className="mono" value={v.model ?? ''} placeholder={VOICE_MODEL} spellCheck={false} autoFocus onChange={e => onChange({ ...v, model: e.target.value.trim() || undefined })} />
              </label>
            ) : (
              <p className="muted small mono">{model}</p>
            )}
            <VoiceSpent />
          </Group>
        </>
      )}
      {local && <LocalWhisper v={v} onChange={onChange} />}
      {rec && (
        <>
          {/Mac/.test(navigator.userAgent) /* a Mac's (Linux's Fn seldom reaches an app) */ && (
          <Group title="Hold Fn" hint="Fn is the 🌐 key on newer Macs">
            <div className="setting-box">
              <Switch className="switch-row" on={v.fn !== false} onChange={fn => onChange({ ...v, fn })}>
                <Says title="Hold Fn to talk" hint="Anywhere in Laki: hold Fn, talk, let go, and it's typed where your cursor is: a prompt, a field, a terminal. Another key while you hold it, or Esc, drops it" />
              </Switch>
            </div>
            {v.fn !== false && (
              <div className="setting-box">
                <Switch className="switch-row" on={v.lock !== false} onChange={lock => onChange({ ...v, lock })}>
                  <Says title="Lock by double tap" hint="Tap Fn twice to keep the mic on without holding it: the bar says Locked. Fn again stops it and types what you said; Esc drops it" />
                </Switch>
              </div>
            )}
            <p className="muted small">
              So that macOS doesn't open its emoji picker or dictation as well, set System Settings › Keyboard › Press 🌐 key to: Do Nothing.
            </p>
            {bridge?.dictationSettings && (
              <div className="row-buttons">
                <button type="button" onClick={() => bridge!.dictationSettings!()}>
                  Open Keyboard settings
                </button>
              </div>
            )}
          </Group>
          )}
          <YourWords v={v} onChange={onChange} />
          <Group title="Word fixes" hint="Names it keeps getting wrong: a line each, what it writes → what you meant. Any case, whole words; the bar says what it changed">
            <textarea className="mono" rows={4} maxLength={20000} spellCheck={false} value={v.fixes ?? ''} placeholder={'lucky, lakey → Laki\nwork tree → worktree\nnotify → ntfy'} aria-label="Word fixes" onChange={e => onChange({ ...v, fixes: e.target.value || undefined })} />
            <p className="muted small">Done here, after the transcript comes back: nothing more goes to OpenRouter.</p>
            <div className="setting-box">
              <Switch className="switch-row" on={v.fillers !== false} onChange={fillers => onChange({ ...v, fillers })}>
                <Says title="Remove filler words" hint="Um, uh, hmm and the like, in the languages it knows; words that mean something (like, so) stay. The bar says how many went" />
              </Switch>
              <Switch className="switch-row" on={v.vocab !== false} onChange={vocab => onChange({ ...v, vocab })}>
                <Says title="Your project's words" hint="Workspace, tab, branch and project names, agents and the files you changed, sent to the model as a hint, and put in the text where it heard their words: “checkout flow” becomes checkout-flow. The bar underlines them; a click puts back what it heard. None of a private workspace's while Recording mode is on" />
              </Switch>
            </div>
          </Group>
          <Group title="When you stop talking">
            <label>
              Stop after silence
              <select value={SILENCES.some(s => s[0] === v.silence) ? v.silence : 0} onChange={e => onChange({ ...v, silence: Number(e.target.value) || undefined })}>
                <option value={0}>Off</option>
                {SILENCES.map(([s, says]) => (
                  <option key={s} value={s}>
                    {says}
                  </option>
                ))}
              </select>
            </label>
            <p className="muted small">A recording with nothing heard that long ends by itself: what you said is typed, never sent. Off: it runs until you stop it, 5 minutes at most.</p>
            <div className="setting-box">
              <Switch className="switch-row" on={v.send === true} onChange={send => onChange({ ...v, send })}>
                <Says title="Send as you stop talking" hint="Letting go of Fn sends what you said to the prompt box or the idle agent" />
              </Switch>
            </div>
            <div className="setting-box">
              <Switch className="switch-row" on={v.earcons ?? !soundNone} onChange={earcons => onChange({ ...v, earcons })}>
                <Says title="Sounds" hint="A soft chime as Fn or the talk key starts listening, a tick as it sends, a low tone if the mic fails. Never in Quiet" />
              </Switch>
            </div>
            <div className="setting-box">
              <Switch className="switch-row" on={v.history !== false} onChange={history => onChange({ ...v, history })}>
                <Says title="Keep the last transcripts" hint="Your last 10, in memory only: gone when Laki quits or Recording mode is on. ⌥Fn, or Earlier on the bar, lists them to type again, copy or send to another agent" />
              </Switch>
            </div>
          </Group>
        </>
      )}
      <Group title="Route by first words">
        <div className="setting-box">
          <Switch className="switch-row" on={v.route !== false} onChange={route => onChange({ ...v, route })}>
            <Says title="Route by first words" hint="In the bubbles' Say it and the talk key's pill: start with who gets it, then a pause or a comma. “Checkout flow, fix the button” goes to that workspace's agent, “@pay: retry” to that agent, “New task in Shop, add a dark mode” to a new task there, and its name for Laki AI to Laki AI. Shown a moment first: Tab changes it, Esc stops it. Never a terminal" />
          </Switch>
        </div>
        {v.route !== false && (
          <div className="setting-box">
            <Switch className="switch-row" on={v.routeNote !== false} onChange={on => onChange({ ...v, routeNote: on })}>
              <Says title="Note: …" hint="In the talk key's pill: “Note: check prod limits” adds a line with the time to the note named Voice (Нотатка: … too)" />
            </Switch>
            <Switch className="switch-row" on={v.routeTodo !== false} onChange={on => onChange({ ...v, routeTodo: on })}>
              <Says title="To-do: …" hint="“To-do in Shop: update deps” adds it to that project's Backlog; without a project, the last one you talked to (Справа: … too)" />
            </Switch>
          </div>
        )}
        {v.route !== false && (
          <label>
            Laki AI's name, said first
            <input value={v.aiWord ?? ''} placeholder="Laki" maxLength={40} onChange={e => onChange({ ...v, aiWord: e.target.value.trim() || undefined })} />
          </label>
        )}
      </Group>
    </>
  )
}

// presets: Agent presets of claude or codex, each a backend of its own (its env: an account of its own)
// Your endpoint: its URL (https, or http on this Mac) and model, saved as you leave each field (a bad URL: the daemon's
// words); its key a file of its own; Test asks it to say OK
function EndpointFields({ api, endpoint, onEndpoint, has }: { api: AiApi; endpoint?: { url: string; model: string }; onEndpoint?: (e: { url: string; model: string }) => void; has?: boolean }) {
  const [url, setUrl] = useState(endpoint?.url ?? '')
  const [model, setModel] = useState(endpoint?.model ?? '')
  const [said, setSaid] = useState('')
  useEffect(() => (setUrl(endpoint?.url ?? ''), setModel(endpoint?.model ?? '')), [endpoint?.url, endpoint?.model]) // as saved (the daemon's /-less URL, a policy's)
  const [hasKey, setHasKey] = useState(has)
  useEffect(() => setHasKey(has), [has])
  const save = () => (url.trim() !== (endpoint?.url ?? '') || model.trim() !== (endpoint?.model ?? '')) && onEndpoint?.({ url: url.trim(), model: model.trim() })
  const test = () => (setSaid('Asking…'), api.endpointTest!().then(r => setSaid(`It answered (${r.model}): ${r.text}`), (e: Error) => setSaid(e.message)))
  return (
    <>
      <div className="grid2">
        <label>
          URL
          <input className="mono" value={url} placeholder="http://localhost:11434/v1" spellCheck={false} onChange={e => setUrl(e.target.value)} onBlur={save} />
        </label>
        <label>
          Model
          <input className="mono" value={model} placeholder="llama3.1, gpt-4.1…" spellCheck={false} onChange={e => setModel(e.target.value)} onBlur={save} />
        </label>
      </div>
      <p className="muted small">An OpenAI-compatible chat completions server with tool calls: https, or http on this Mac only. A model that can call tools.</p>
      {api.endpointKey && <OpenRouterKey label="Your endpoint's key" hint="its API key (none for a local server)" has={hasKey} save={k => api.endpointKey!(k).then(r => (setHasKey(r.key), r))} />}
      <div className="row-buttons">
        <button type="button" disabled={!endpoint?.url || !endpoint.model || !api.endpointTest} onClick={test}>
          Test
        </button>
        {said && <span className="muted small">{said}</span>}
      </div>
    </>
  )
}

export function AiSection({ tgAi, onTgAi, api, ai, glow, onGlow, next, onNext, presets, onChange, endpoint, onEndpoint, imageDays, onImageDays }: { tgAi?: TgAi; onTgAi: (v: TgAi | undefined) => void; api: AiApi; ai: AiSettings; glow: boolean; onGlow: (on: boolean) => void; next: boolean; onNext: (on: boolean) => void; presets: Preset[]; onChange: (ai: AiSettings) => void; endpoint?: { url: string; model: string }; onEndpoint?: (e: { url: string; model: string }) => void; imageDays?: number; onImageDays: (d: number | undefined) => void }) {
  const [st, setSt] = useState<{ key: boolean; endpointKey?: boolean; totals: AiTotals }>()
  useEffect(() => void api.state().then(setSt, () => {}), [])
  const backend = ai.backend ?? 'openrouter'
  const preset = presets.find(p => p.name === ai.preset && p.agent === backend)
  const cli = AI_CLIS.includes(backend)
  const said = useModels(backend, preset?.name)
  // the model's own efforts (its typed one, else the profile's, else its default), else the agent's; none: no menu
  const efforts = effortsFor(said, backend, ai.models?.[backend] ?? preset?.model) ?? []
  const sum = (k: 'today' | 'month', label: string) => (
    <div>
      <b>{money(st?.totals[k].cost ?? 0)}</b>
      <span>
        {label} · {st?.totals[k].calls ?? 0} asks · {tokens((st?.totals[k].in ?? 0) + (st?.totals[k].out ?? 0))} tokens
      </span>
    </div>
  )
  return (
    <>
      <h2>AI</h2>
      <p className="muted small">
        Laki's own assistant: ask it, in words, to start workspaces, review PRs from a screenshot, send prompts to your agents or tell you what they're
        doing. It works Laki through the same tools as <code>laki mcp</code>, only when you ask, and never archives or deletes workspaces, ships or merges. On unless
        you turn it off below.
      </p>
      <Group title="Laki AI">
        <div className="setting-box">
          <Switch className="switch-row" on={ai.on !== false} onChange={on => onChange({ ...ai, on })}>
            <Says title="Turn on Laki AI" hint="The AI page (the rail's AI, ⌘K) and laki ai in the terminal" />
          </Switch>
          <Switch className="switch-row" on={glow} onChange={onGlow}>
            <Says title="Laki AI's glow" hint="As Laki AI reads a tab's screen or uses the agent browser, a moving glow around that tab (else the window): it was looking" />
          </Switch>
          <Switch className="switch-row" on={ai.skill !== false} onChange={skill => onChange({ ...ai, skill })}>
            <Says
              title="Laki's skill"
              hint="More of Laki for it: your open PRs and others' in your repos, projects' notes and memory, renaming and pinning, shells, your actions and prompt templates, to-dos. It asks you with options when unsure, and removes a memory item, task, tab or to-do only when you press Yes"
            />
          </Switch>
        </div>
      </Group>
      <Group title="Your instructions" hint="Added to Laki AI's instructions at every ask: who you are, how you work, what it should know. It can't lift what Laki AI may not do">
        <textarea rows={5} maxLength={AI_CONTEXT_MAX} value={ai.context ?? ''} placeholder={'I review PRs in the morning. Name new workspaces in kebab case.\nOur staging is on fly.io.'} aria-label="Your instructions for Laki AI" onChange={e => onChange({ ...ai, context: e.target.value || undefined })} />
      </Group>
      <Group title="Runs with">
        <div className="grid2">
          <BackendPick value={{ backend, preset: ai.preset }} onPick={v => onChange({ ...ai, backend: v.backend, preset: v.preset })} />
        </div>
        <p className="muted small">
          {preset
            ? `Your profile ${preset.name}: ${BACKENDS[backend]} on its account (none: the default) with its env${Object.keys(preset.env ?? {}).length ? ` (${Object.keys(preset.env!).join(', ')})` : ''}; its model and effort are the defaults below. Its flags are a tab's, not used here.`
            : AI_HOW.find(x => x[0] === backend)?.[1]}
          {(backend === 'claude' || backend === 'codex') && !preset && ' Another account: a profile on it (Agents & profiles), then pick it here; none: the default account.'}
        </p>
        {backend === 'endpoint' && <EndpointFields api={api} endpoint={endpoint} onEndpoint={onEndpoint} has={st?.endpointKey} />}
        {/* From Telegram (types.ts tgBackend): its own backend; the Mac's claude or codex only past a typed confirm */}
        <label className="switch-row">
          <select
            value={tgAi ?? ''}
            onChange={async e => {
              const v = e.target.value as TgAi | ''
              if (v !== 'mac') return onTgAi(v || undefined)
              e.target.value = tgAi ?? ''
              const typed = await askText('Full access from Telegram?', { text: `Laki AI on ${BACKENDS[backend]} reads any file on this Mac and calls Laki as you, past Telegram's Answer and Control levels. Anyone who has your Telegram chat (your phone, your account) could too. Type FULL ACCESS to turn it on.`, placeholder: 'FULL ACCESS', ok: 'Turn on' })
              if (typed?.trim().toUpperCase() === 'FULL ACCESS') onTgAi('mac')
            }}
          >
            <option value="">{cli ? "Doesn't answer" : `As here (${BACKENDS[backend]})`}</option>
            <option value="openrouter">{BACKENDS.openrouter}</option>
            <option value="endpoint">{BACKENDS.endpoint}</option>
            {(cli || tgAi === 'mac') && <option value="mac">{`${BACKENDS[backend]}, as here: full access…`}</option>}
          </select>
          <Says title="From Telegram" hint={tgAi === 'mac' ? `Full access: Laki AI from your Telegram chat runs as on this Mac (${BACKENDS[backend]}), with your rights and files` : "Laki AI's backend for asks from your Telegram chat (Settings › Telegram): OpenRouter or Your endpoint act only as far as the chat's level lets them, starting new work at Control"} />
        </label>
        {backend !== 'endpoint' && <label>
          Model
          <ModelPicker
            agent={backend}
            preset={preset?.name}
            value={ai.models?.[backend]}
            placeholder={preset?.model ? `the profile's: ${preset.model}` : backend === 'openrouter' ? AI_MODEL : (MODEL_HINT[backend] ?? 'its default')}
            onChange={v => onChange({ ...ai, models: { ...ai.models, [backend]: v || undefined } })}
          />
        </label>}
        {backend !== 'endpoint' && <label>
          Fast model
          <ModelPicker agent={backend} preset={preset?.name} value={ai.fastModels?.[backend]} placeholder="as Model" label="Fast model" onChange={v => onChange({ ...ai, fastModels: { ...ai.fastModels, [backend]: v || undefined } })} />
          <Says title="Fast model" hint="For the quick helpers: Explain, Improve prompt, Read out and Prompt blame. Empty: Model" />
        </label>}
        {efforts.length > 0 && (
          <label>
            Effort
            <select value={ai.efforts?.[backend] ?? ''} onChange={e => onChange({ ...ai, efforts: { ...ai.efforts, [backend]: e.target.value || undefined } })}>
              <option value="">{preset?.effort ? `The profile's (${preset.effort})` : 'Its default'}</option>
              {efforts.map(x => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          </label>
        )}
        {backend === 'openrouter' && (
          <p className="muted small">
            A model id from openrouter.ai/models, one that can call tools (and read images, for screenshots).
          </p>
        )}
        <AppleQuick ai={ai} onChange={onChange} />
      </Group>
      <Group title="Backends" hint="Every way Laki AI can run: ready or why not, who pays, whether it answers from Telegram, and who uses it (Laki AI, Telegram, your bots). Test asks it one short question">
        <BackendsTable />
      </Group>
      {backend === 'openrouter' && (
        <Group title="OpenRouter API key" hint={KEY_HINT}>
          <OpenRouterKey has={st?.key} save={k => api.key(k).then(r => (setSt(x => x && { ...x, key: r.key }), r))} />
        </Group>
      )}
      <Group title="Chat button" hint="AI at the status bar's end (or floated in the window's bottom right corner) opens Laki AI over what you're doing, the same conversation as the AI page; with each ask it tells the AI the page, workspace and tab you're on and the tab's screen">
        <div className="setting-box">
          <Switch className="switch-row" on={ai.float !== false} onChange={v => onChange({ ...ai, float: v })}>
            <Says title="Chat button" hint="At the status bar's end (its right click floats it to the window's corner). Everywhere but the AI page, Settings, Help, and where a chat is on screen already: Specs & Brainstorms, Workflows" />
          </Switch>
          <Switch className="switch-row" on={ai.show !== false} onChange={v => onChange({ ...ai, show: v ? undefined : false })}>
            <Says title="Show its work" hint="Its window opens when you talk to it (the talk key, Say it), so you see what it does and its Yes / No; and a command it runs at your Yes shows its tab, with what it printed in the chat" />
          </Switch>
          <Switch className="switch-row" on={ai.stepSay !== false} onChange={v => onChange({ ...ai, stepSay: v ? undefined : false })}>
            <Says title="What a bot's step did" hint="An opened step in a bot's chat says it in a line: the words the bot gave a command, the name of a file. Never the command, a path or anything shaped like a secret, and never on a phone" />
          </Switch>
          <Switch className="switch-row" on={!!ai.alerts} onChange={v => onChange({ ...ai, alerts: v || undefined })}>
            <Says title="Important alerts on its own" hint="Off: Laki AI puts an important alert on your screen only when you ask for one in the chat, or Your instructions say when. On: also when it thinks you should know" />
          </Switch>
          {/* W31: Laki AI's chats at work at once (bots' wake-ups too) */}
          <label className="switch-row">
            <input type="number" min={1} max={8} step={1} defaultValue={ai.atOnce ?? AI_AT_ONCE} aria-label="Chats at once" onBlur={e => (n => n !== (ai.atOnce ?? AI_AT_ONCE) && Number.isInteger(n) && n >= 1 && n <= 8 && onChange({ ...ai, atOnce: n === AI_AT_ONCE ? undefined : n }))(Number(e.currentTarget.value))} />
            <Says title="Chats at once" hint="How many chats (bots' too) Laki AI works in at a time, 1 to 8. More at once reach your plan's limits sooner" />
          </label>
          <Switch className="switch-row" on={next} onChange={onNext}>
            <Says title="Guess my next prompt" hint="As a Claude Code or Codex turn ends, Laki AI's model guesses what you'd send next; the Reader's empty box shows it greyed out: Tab takes it, Esc hides it. One more request to the model per turn" />
          </Switch>
        </div>
      </Group>
      <Group title="Pasted images" hint="Screenshots you paste into Laki AI's chats and into new workspaces' prompts, and files you attach to a prompt, kept in Laki's folder: the chat shows them as thumbnails, a click shows one big. Older ones go" act={
          <label className="nt-when">
            Keep
            <input type="number" min={1} max={3650} aria-label="Keep pasted images (days)" placeholder={String(IMAGE_DAYS)} value={imageDays || ''} onChange={e => onImageDays(e.target.value ? Math.max(1, Math.min(3650, Math.round(Number(e.target.value)) || 1)) : 0)} />
            days
          </label>
        }
      />
      <Group title="Steps" hint="OpenRouter: how many rounds of tool calls one ask may take before it stops, a guard against a model that loops (claude -p and codex exec keep their own)" act={
          <label className="nt-when">
            Rounds at most
            <input type="number" min={1} max={100} aria-label="Rounds at most" placeholder={String(AI_STEPS)} value={ai.steps ?? ''} onChange={e => onChange({ ...ai, steps: e.target.value ? Math.max(1, Math.min(100, Math.round(Number(e.target.value)) || 1)) : undefined })} />
          </label>
        }
      />
      <Group title="Spending" hint="Every ask, its tokens and cost, is on the AI page. OpenRouter's cost is its own; claude -p's is Claude Code's estimate; codex exec's is your plan">
        <div className="setting-box">
          <Switch className="switch-row" on={!ai.hideCost} onChange={v => onChange({ ...ai, hideCost: !v })}>
            <Says title="Show costs ($)" hint="On the AI page: today's spend, each call's cost and the totals. Off: asks and tokens only" />
          </Switch>
        </div>
        <div className="sched-stats ai-totals">
          {sum('today', 'today')}
          {sum('month', 'this month')}
        </div>
        <div className="row-buttons">
          <button type="button" onClick={api.open}>
            Open the AI page
          </button>
        </div>
      </Group>
    </>
  )
}

export type SkillInfo = { agent: string; skill?: string; name: string; path: string; state: 'missing' | 'installed' | 'outdated'; foreign?: boolean; mcp?: string; mcpIn?: string } // mcpIn: a config file the lines go in; skill: laki (none: an older daemon's), laki-widget, laki-orchestrate or laki-specs

// Settings › Agents & profiles' accounts (the daemon's accounts.ts): who each signs in as, and what to do with them
export type AccountsApi = { load: () => Promise<AccountView[]>; usage: () => Promise<AgentUsage[]>; add: (agent: AccountAgent, name: string) => Promise<Account>; rename: (id: string, name: string) => Promise<unknown>; mark: (id: string, o: { letters?: string; color?: string }) => Promise<unknown>; remove: (a: AccountView) => Promise<unknown>; login: (a: AccountView) => Promise<unknown>; switched: (agent: AccountAgent, was: string, name: string) => void /* C29 */; token: (id: string, token: string) => Promise<unknown>; test?: (id: string) => Promise<{ ms: number }> }

// an agent's accounts: its own sign-in, then the ones added; a click on the circle makes one the default for new
// sessions (running tabs keep theirs), Sign in opens a terminal with the agent's login in its folder
// fallback: Auto fallback's order (settings.limitFallback): a tab at its plan limit goes on on the next of these
// paused (settings.limitFallbackPaused): skipped by it for now, their number and sign-in kept
// a claude account's setup-token (R60, the daemon's claudeSignIn.ts): what laki consult's claude and a bot's sign in with in
// macOS's sandbox, which hides the Keychain; kept as Laki AI's key is, never shown again
function SetupToken({ v, save, test, done }: { v: AccountView; save: AccountsApi['token']; test?: AccountsApi['test']; done: () => void }) {
  const [token, setToken] = useState('')
  const [err, setErr] = useState('')
  const [tried, setTried] = useState('') // Test's word: asking, or that it signed in
  const tryIt = () => (setErr(''), setTried('Asking claude…'), void test!(v.id).then(r => setTried(`It signs in: claude answered in ${Math.max(1, Math.round(r.ms / 1000))} s`), (e: Error) => (setTried(''), setErr(e.message))))
  const go = (t: string) => save(v.id, t).then(done, (e: Error) => setErr(e.message))
  return (
    <div>
      <p className="muted small">
        <code>laki consult</code> and bots run claude in macOS's sandbox, which hides your Keychain, where claude keeps its sign-in. {v.boxToken ? `A token is kept for this account, saved ${v.boxTokenAt ? new Date(v.boxTokenAt).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : 'earlier'}: it lasts a year.` : <>In a terminal, run <code>claude setup-token</code> (a year, on your plan), then paste what it prints.</>}
      </p>
      <div className="row">
        <input type="password" value={token} placeholder="sk-ant-oat01-…" aria-label={`${v.name}: setup-token`} autoComplete="off" spellCheck={false} autoFocus onChange={e => setToken(e.target.value)} onKeyDown={e => e.key === 'Enter' && token.trim() && void go(token)} />
        <button type="button" className="primary" disabled={!token.trim()} onClick={() => void go(token)}>
          Save
        </button>
        {v.boxToken && (
          <button type="button" onClick={() => void go('')}>
            Remove
          </button>
        )}
        {test && v.boxSign && v.boxSign !== 'needed' && (
          <button type="button" disabled={tried === 'Asking claude…'} data-tip="One short question to claude in the sandbox, as a consult asks it: a few tokens of this account's plan" onClick={tryIt}>
            Test
          </button>
        )}
      </div>
      {tried && <p className="muted small" role="status">{tried}</p>}
      {err && <p className="warn small">{err}</p>}
    </div>
  )
}
export function AccountsBlock({ agent, api, views, usage, use, onUse, reload, fallback = [], onFallback, paused = [], onPause, never = [], onNever }: { never?: string[]; onNever?: (ids: string[]) => void; agent: AccountAgent; api: AccountsApi; views: AccountView[]; usage: AgentUsage[]; use: string; onUse: (id: string) => void; reload: () => void; fallback?: string[]; onFallback?: (ids: string[]) => void; paused?: string[]; onPause?: (ids: string[]) => void }) {
  const kept = (id: string) => never.includes(neverKey(agent, id)) // R379
  const [names, setNames] = useState<Record<string, string>>({})
  const [letters, setLetters] = useState<Record<string, string>>({})
  const [tokenOf, setTokenOf] = useState('') // the account whose setup-token is open
  const mine = views.filter(v => v.agent === agent)
  const added = mine.filter(v => v.id !== HOME_ACCOUNT) // #9: their badges (accountMark)
  const most = mostRoom(usage, agent)
  return (
    <div className="accounts" role="radiogroup" aria-label={`${AGENT_NAMES[agent]} accounts`}>
      {mine.map(v => (
        <div key={v.id} className={`account-row${v.id === use ? ' on' : ''}`}>
          <button type="button" role="radio" aria-checked={v.id === use} aria-label="The default account for new sessions" className="account-pick" data-tip={v.id === use ? 'New sessions start on it' : 'Make it the default for new sessions (running tabs keep theirs)'} onClick={() => onUse(v.id)} />
          {v.id !== HOME_ACCOUNT &&
            (m => (
              // #9: its badge on tabs: letters you type (empty: its name's) and a color (Picked: one no other has)
              <span className="acct-edit">
                <input className="acct-badge" style={acctStyle(m.color)} value={letters[v.id] ?? m.letters} maxLength={2} size={2} aria-label="Its letters on tabs" data-tip="Its letters on tabs (empty: its name's initials)" onChange={e => setLetters(l => ({ ...l, [v.id]: e.target.value.replace(/[^\p{L}\p{N}]/gu, '') }))} onBlur={e => letters[v.id] !== undefined && (setLetters(({ [v.id]: _, ...l }) => l), e.target.value.toUpperCase() !== m.letters && api.mark(v.id, { letters: e.target.value }).then(reload, () => {}))} />
                <select value={v.color ?? ''} aria-label="Its color on tabs" onChange={e => api.mark(v.id, { color: e.target.value }).then(reload, () => {})}>
                  <option value="">Picked ({m.color})</option>
                  {TAB_COLORS.map(c => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </span>
            ))(accountMark(v, added))}
          <div className="account-who">
            {v.id === HOME_ACCOUNT ? (
              <b>Default sign-in</b>
            ) : (
              <input value={names[v.id] ?? v.name} aria-label="Account name" onChange={e => setNames(n => ({ ...n, [v.id]: e.target.value }))} onBlur={e => (e.target.value.trim() ? e.target.value !== v.name && api.rename(v.id, e.target.value).then(reload, () => {}) : setNames(({ [v.id]: _, ...n }) => n)) /* blank: its name back */} />
            )}
            <span className="muted small">
              {[v.email ?? (v.signedIn ? 'signed in' : 'not signed in'), v.plan && v.plan[0].toUpperCase() + v.plan.slice(1), v.id === HOME_ACCOUNT ? shortPath(v.dir) : null].filter(Boolean).join(' · ')}
            </span>
          </div>
          {most === v.id && <span className="tag tag-open" data-tip="The most room left in its shortest limit (the status bar's ring)">most room</span>}
          {onFallback && mine.length > 1 && (
            <button
              type="button"
              className={`account-fb${fallback.includes(v.id) ? ' on' : ''}${paused.includes(v.id) ? ' paused' : ''}`}
              data-tip={fallback.includes(v.id) ? `Number ${fallback.indexOf(v.id) + 1} in the fallback order: a click takes it out` : 'Add it to the fallback order: a tab at its plan limit goes on on the next account in it'}
              aria-pressed={fallback.includes(v.id)}
              onClick={() => onFallback(fallback.includes(v.id) ? fallback.filter(x => x !== v.id) : [...fallback, v.id])}
            >
              {fallback.includes(v.id) ? fallback.indexOf(v.id) + 1 : '+'}
            </button>
          )}
          {onPause && mine.length > 1 && fallback.includes(v.id) && (
            <button type="button" className="account-pause" aria-pressed={paused.includes(v.id)} data-tip={paused.includes(v.id) ? 'Paused: Auto fallback skips it. Resume puts it back in its place' : 'Auto fallback skips it for now (say, during a demo); its place and sign-in stay'} onClick={() => onPause(paused.includes(v.id) ? paused.filter(x => x !== v.id) : [...paused, v.id])}>
              {paused.includes(v.id) ? 'Resume' : 'Pause'}
            </button>
          )}
          {paused.includes(v.id) && fallback.includes(v.id) && <span className="tag">paused</span>}
          {onNever && mine.length > 1 && (
            <button type="button" className={`account-never${kept(v.id) ? ' on' : ''}`} aria-pressed={kept(v.id)} data-tip={kept(v.id) ? 'Its chats stay on it at a plan limit or signed out, agents they start too, and no other chat is moved here. A click: Auto fallback may move them again' : 'Keep its chats on it: Auto fallback never moves them to another account, nor another’s here (a client’s work). Your own Restart on another account still does'} onClick={() => onNever(kept(v.id) ? never.filter(x => x !== neverKey(agent, v.id)) : [...never, neverKey(agent, v.id)])}>
              Never switch
            </button>
          )}
          {!v.signedIn && <span className="tag tag-conflict">not signed in</span>}
          {v.boxToken !== undefined && (
            // S50: signed in for tabs isn't signed in for the sandbox: both said
            <button type="button" className={v.boxSign === 'needed' ? 'acct-box needed' : 'acct-box'} aria-expanded={tokenOf === v.id} data-tip="Tabs use this account's own sign-in. laki consult and bots run claude in macOS's sandbox, which hides the Keychain: there it needs a setup-token. Click to add, test or remove it" onClick={() => setTokenOf(x => (x === v.id ? '' : v.id))}>
              Tabs: {v.signedIn ? 'ready' : 'sign in'} · Consult/Bots: {v.boxSign === 'env' ? 'your key' : (v.boxSign ?? (v.boxToken ? 'set' : 'needed')) === 'set' ? 'setup-token set' : 'setup-token needed'}
            </button>
          )}
          <button type="button" onClick={() => api.login(v)}>
            {v.signedIn ? 'Sign in again' : 'Sign in'}
          </button>
          {v.id !== HOME_ACCOUNT && <IconButton icon="trash" title="Remove account (its sign-in too)" onClick={() => api.remove(v).then(reload, () => {})} />}
        </div>
      ))}
      {mine.filter(v => v.id === tokenOf).map(v => <SetupToken key={v.id} v={v} save={api.token} test={api.test} done={() => (setTokenOf(''), reload())} />)}
      {onFallback && mine.length > 1 && (
        <p className="muted small">
          {fallback.filter(id => mine.some(v => v.id === id)).length > 1
            ? `Auto fallback: a ${AGENT_NAMES[agent]} tab at its plan limit restarts on the next numbered account (its chat resumes there) and goes on, instead of waiting for the reset.`
            : `Auto fallback: number two or more accounts (the round buttons) and a ${AGENT_NAMES[agent]} tab at its plan limit goes on on the next one instead of waiting for the reset.`}
        </p>
      )}
      <div className="row">
        <button type="button" onClick={() => api.add(agent, '').then(a => api.login({ ...a, signedIn: false, default: false }), () => {})}>
          <Icon name="plus" /> Add {AGENT_NAMES[agent]} account
        </button>
      </div>
    </div>
  )
}

// how an app reads and writes its skill; app: its name, for the text
export type SkillApi = { app: string; load: () => Promise<SkillInfo[]>; set: (agent: string, on: boolean, skill?: string) => Promise<SkillInfo[]>; doctor?: () => Promise<Doctor>; audit?: () => Promise<SkillAuditView> /* none: an older daemon */ }
// the skills Settings offers, in its order: what each teaches
const SKILL_KINDS: [string, string, string][] = [
  ['laki', 'Laki', 'list projects and workspaces, start a workspace with an agent and a prompt, message agents and read their screens, all through the command line'],
  ['laki-widget', 'Extension creator', "make and change the sidebar's extensions: the files, the template language, JS ones, actions, checking them with laki widget"],
  ['laki-orchestrate', 'Orchestrator', 'split work across several agents at once, a workspace each: plan it, start them, follow them up and bring their results together (in Laki’s Claude tabs also /laki:orchestrate, in its OpenCode tabs /laki-orchestrate)'],
  ['laki-specs', 'Specs & brainstorms', "brainstorm with you one question at a time (approaches, then a design you approve) and write it into Laki as a spec or a brainstorm; read and work from yours (laki plan)"],
]

// the skill that teaches the agents about the app, in each one's folder in the user's home
// Your skills' audit (skill.ts skillAudit): each skill in the agents' own folders, what it costs at every start (its
// name and description) and whole, the agents that see it, how many tabs loaded it, and what's wrong with it; a click
// on one opens its SKILL.md. Read only
const FLAG_SAYS: Partial<Record<SkillFlag, [string, string]>> = {
  duplicate: ['Same name', 'Another folder has a skill of this name: an agent that sees both loads one of them'],
  'no-front-matter': ['No front matter', "Its SKILL.md doesn't start with --- name and description ---: agents may not list it"],
  'no-description': ['No description', "An agent can't tell when to load it"],
  'long-description': ['Long description', 'Over 1,024 characters: agents cut it, and every start reads it'],
  'name-differs': ['Name ≠ folder', "Its name: isn't its folder's: some agents go by one, some by the other"],
  idle: ['Not in 30 days', 'No chat loaded it in 30 days: every start still reads its name and description'],
}
const daysAgo = (d: number) => (d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`)
const tok = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : `${n}`)
export function SkillAudit({ load }: { load: () => Promise<SkillAuditView> }) {
  const [a, setA] = useState<SkillAuditView | null>(null)
  const [err, setErr] = useState('')
  const again = () => (setErr(''), void load().then(setA, e => setErr((e as Error).message)))
  useEffect(again, [])
  if (err)
    return (
      <p className="field-err row">
        <span className="grow">{err}</span>
        <IconButton icon="refresh" title="Read them again" onClick={again} />
      </p>
    )
  if (!a) return <p className="muted small">Reading your skills…</p>
  if (!a.skills.length) return <p className="muted small">None in your agents' skills folders (~/.claude/skills, ~/.codex/skills, ~/.agents/skills…) besides Laki's own.</p>
  const flagged = a.skills.filter(s => s.flags.some(f => f !== 'unused' && f !== 'idle')).length
  const row = (s: AuditedSkill) => (
    <tr key={s.path}>
      <td>
        <button type="button" className="link skill-audit-name" data-tip={`${s.path}${s.desc ? `\n\n${s.desc.slice(0, 300)}` : ''}`} onClick={() => void bridge?.openPath?.(s.path)}>
          {s.name}
        </button>
        {s.flags.map(f => FLAG_SAYS[f] && <span key={f} className="tag warn" data-tip={f === 'duplicate' && s.also ? `${FLAG_SAYS[f]![1]}: ${s.also.join(', ')}` : FLAG_SAYS[f]![1]}>{FLAG_SAYS[f]![0]}</span>)}
      </td>
      <td className="muted small">{s.agents.map(x => AGENT_NAMES[x as Agent] ?? x).join(', ')}</td>
      <td className="num">{tok(s.meta)}</td>
      <td className="num muted">{tok(s.tokens)}</td>
      <td className={`num${s.loads ? '' : ' muted'}`} data-tip={s.ago !== undefined ? `Last loaded ${daysAgo(s.ago)}` : undefined}>
        {s.loads || '—'}
        {s.ago !== undefined && <span className="muted small">{` · ${daysAgo(s.ago)}`}</span>}
      </td>
    </tr>
  )
  return (
    <div className="skill-audit">
      <div className="row">
        <span className="muted small grow">
          {a.skills.length} skill{a.skills.length === 1 ? '' : 's'} · ~{tok(a.meta)} tokens at every start (names and descriptions) · ~{tok(a.tokens)} if every one loads{flagged ? ` · ${flagged} to look at` : ''}
          {!!a.idle?.n && <><br />{`${a.idle.n} not loaded in 30 days: ~${tok(a.idle.meta)} tokens of every start`}</>}
        </span>
        <IconButton icon="refresh" title="Read them again" onClick={again} />
      </div>
      <table className="skill-audit-table">
        <thead>
          <tr>
            <th>Skill</th>
            <th>Agents</th>
            <th className="num" data-tip="Its name and description: what an agent reads of it at every start (characters / 4)">Start</th>
            <th className="num" data-tip="Its whole SKILL.md, once an agent loads it">Whole</th>
            <th className="num" data-tip="Chats that loaded it, and when one last did (kept 90 days)">Loads</th>
          </tr>
        </thead>
        <tbody>{a.skills.map(row)}</tbody>
      </table>
    </div>
  )
}

export function SkillSection({ api }: { api: SkillApi }) {
  const [rows, setRows] = useState<SkillInfo[] | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState('')
  const [doc, setDoc] = useState<Doctor | null>(null)
  const fail = (e: unknown) => setErr(String((e as Error)?.message ?? e))
  useEffect(() => void api.load().then(setRows, fail), [])
  useEffect(() => void api.doctor?.().then(setDoc, () => {}), [])
  const [did, setDid] = useState<{ at: number; version: string; lines: string[] } | null>(null) // what this version's start updated
  useEffect(() => void daemon.call<typeof did>('skillsDid').then(setDid, (e: Error) => console.warn(`skillsDid: ${e.message}`)), [])
  const set = (agent: string, on: boolean, skill?: string) => {
    setBusy(true)
    setErr('')
    api.set(agent, on, skill).then(setRows, fail).finally(() => setBusy(false))
  }
  // out of date for this one (not another's: foreign), every one at once
  const old = rows?.filter(r => r.state === 'outdated' && !r.foreign) ?? []
  const all = () => {
    setBusy(true)
    setErr('')
    old
      .reduce((p, r) => p.then(() => api.set(r.agent, true, r.skill)), Promise.resolve<SkillInfo[]>([]))
      .then(setRows, e => (fail(e), api.load().then(setRows, () => {}))) // the ones written before it: their rows again
      .finally(() => setBusy(false))
  }
  return (
    <>
      <h2>Agent skill</h2>
      <p className="muted">
        Teaches your agents about {api.app}, each skill installed on its own. It goes in your home folder, so every session has it, in {api.app} or not.
        Each new version of {api.app} updates the ones installed as it starts; one that isn't installed stays that way.
      </p>
      {did && <p className="muted small">Updated with {did.version}, {new Date(did.at).toLocaleString()}: {did.lines.join('; ')}.</p>}
      {err && <div className="warn small">{err}</div>}
      {old.length > 0 && (
        <div className="row skill-old">
          <Says title={`${old.length} out of date`} hint={`Installed from an older ${api.app}, or changed since: their agents read older commands and paths`} />
          <button className="primary" disabled={busy} onClick={all}>
            Update {old.length === 1 ? 'it' : 'all'}
          </button>
        </div>
      )}
      {!rows && !err && <Ghosts loading={3} />}
      {SKILL_KINDS.filter(([k]) => rows?.some(r => (r.skill ?? 'laki') === k)).map(([k, title, what]) => (
        <Group key={k} title={title} hint={`Teaches them to ${what}.`}>
          {rows!.filter(r => (r.skill ?? 'laki') === k).map(r => (
            <div key={r.agent} className="preset">
              <div className="row">
                <b>{r.name}</b>
                <span className={r.state === 'installed' ? 'small' : 'muted small'} data-tip={r.foreign ? `Its laki runs another ${api.app}'s daemon (another data folder): Use this one points it here` : undefined}>
                  {r.state === 'installed' ? 'installed' : r.foreign ? `another ${api.app}'s` : r.state === 'outdated' ? 'out of date' : 'not installed'}
                </span>
                <span className="grow" />
                {r.state !== 'installed' && (
                  <button className={r.state === 'outdated' && !r.foreign ? 'primary' : ''} disabled={busy} onClick={() => set(r.agent, true, r.skill)}>
                    {r.state === 'missing' ? 'Install' : r.foreign ? 'Use this one' : 'Update'}
                  </button>
                )}
                {r.state !== 'missing' && (
                  <button disabled={busy} onClick={() => set(r.agent, false, r.skill)}>
                    Remove
                  </button>
                )}
              </div>
              <div className="muted small mono">{r.path}</div>
            </div>
          ))}
        </Group>
      ))}
      <p className="muted small">It holds where {api.app} is installed: after moving the app, update it here.</p>
      {doc && (
        <Group title="The iOS Simulator and apps' windows" hint="laki screen (MCP's laki_device): agents take a screenshot of the booted simulator or of any app's window, to see what they built">
          <div className="row">
            <Says title={doc.idb ? 'idb found: agents can also tap, swipe and type in the simulator' : "idb isn't installed: agents take screenshots, but can't tap, swipe or type in the simulator"} hint={doc.idb ? 'laki screen tap, swipe, type and describe' : 'brew install facebook/fb/idb-companion, then pipx install fb-idb; open Settings again'} />
          </div>
          <p className="muted small">An app's window needs Screen Recording for {api.app}: System Settings › Privacy &amp; Security › Screen &amp; System Audio Recording. A click or typing in one you allow needs Accessibility, there too.</p>
        </Group>
      )}
      {rows?.some(r => r.mcp) && (
        <>
          <h2>MCP server</h2>
          <p className="muted">
            Or give agents {api.app}'s tools over MCP: its state, a new workspace, a message to an agent, a tab's screen, a diff, scheduled tasks. Nothing that deletes, archives or ships.
            Run the command once in a terminal (or paste the lines into the file named); it goes in the agent's own settings.
          </p>
          {rows.map(
            r =>
              r.mcp && (
                <div key={r.agent} className="preset">
                  <div className="row">
                    <b>{r.name}</b>
                    {r.mcpIn && <span className="muted small">in {r.mcpIn}, merged with what's there</span>}
                    <span className="grow" />
                    <button onClick={() => navigator.clipboard.writeText(r.mcp!).then(() => (setCopied(r.agent), setTimeout(() => setCopied(''), 2000)), fail)}>{copied === r.agent ? 'Copied' : 'Copy'}</button>
                  </div>
                  <div className="muted small mono" style={{ wordBreak: 'break-all', userSelect: 'text', whiteSpace: 'pre-wrap' }}>{r.mcp}</div>
                </div>
              ),
          )}
        </>
      )}
    </>
  )
}

// F6: what an agent sees in a project (the daemon's agentContext): the rule files it loads in order, Laki's memory it
// gets, the MCP servers its own config gives it (env values and tokens masked). Read only: Open file (your editor), and
// Add a server…, Remove… and Check health: the agent's own CLI command typed in a terminal for you to run
const kb = (n: number) => (n < 1024 ? `${n} B` : `${(n / 1024).toFixed(1)} KB`)
const sh = (s: string) => (/^[\w@%+=:,./-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`)
export function WhatItSees({ agent, projects, project: first, onType, onAsk }: { agent: 'claude' | 'codex' | 'pi'; projects: { id: string; name: string }[]; project?: string; onType: (cmd: string, project?: string) => void; onAsk?: (prompt: string, project: string) => void /* a new workspace's prompt, not sent */ }) {
  const [project, setProject] = useState(first ?? projects[0]?.id ?? '')
  const [c, setC] = useState<AgentContext | null>(null)
  const [cmp, setCmp] = useState<{ of: string; a: { at: string }; b: { at: string }; diff: string }>() // F296: a skill's copies compared
  const [err, setErr] = useState('')
  const [said, setSaid] = useState('') // C37: how Sign out went
  useEffect(() => {
    let live = true // another project picked meanwhile: this answer is that one's no more
    setC(null)
    setErr('')
    void api.call<AgentContext>('agentContext', { agent, project: project || undefined }).then(
      x => live && setC(x),
      (e: Error) => live && setErr(e.message),
    )
    return () => void (live = false)
  }, [agent, project])
  const at = project || undefined
  return (
    <div className="sees">
      <div className="row">
        <label className="row small">
          In
          <select value={project} aria-label="Project" onChange={e => setProject(e.target.value)}>
            <option value="">no project (your own only)</option>
            {projects.map(p => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {err && <p className="err small">{err}</p>}
      {!c && !err && <Ghosts loading={2} />}
      {c && (
        <>
          <h4>Rules, in the order it reads them</h4>
          {c.cut && (
            <div className="row" role="note">
              <span className="warn small grow">{cutSays(c.cut)}</span>
              {onAsk && at && <button type="button" onClick={() => onAsk(shortenAsk(c.cut!), at)}>Ask an agent to shorten it</button>}
            </div>
          )}
          {c.rules.length ? (
            <ul className="sees-list">
              {c.rules.map(r => (
                <li key={r.path}>
                  <span className="mono" title={r.path}>
                    {r.at}
                  </span>
                  <span className="muted small">
                    {' '}
                    · {r.scope} · {kb(r.size)}
                    {r.from && ` · imported by ${r.from}`}
                  </span>
                  <button className="ghost sm" onClick={() => void api.call('agentContextOpen', { agent, project: at, path: r.path }).catch((e: Error) => setErr(e.message))}>
                    Open
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">No {agent === 'claude' ? 'CLAUDE.md' : agent === 'pi' ? 'AGENTS.md or CLAUDE.md' : 'AGENTS.md'} files.</p>
          )}
          <p className="muted small">
            Laki's memory, added to its instructions {MEMORY_HOW[agent]}: {c.memory.global} global, {c.memory.mine} of this project's from you, {c.memory.learned} learned ({kb(c.memory.bytes)}). The other agents get it too: {Object.entries(MEMORY_HOW).filter(([a]) => a !== agent).map(([a, how]) => `${AGENT_NAMES[a as Agent] ?? a} ${how}`).join(', ')}.
          </p>
          {!!c.held?.length && (
            <>
              <h4>Kept from its environment</h4>
              <p className="muted small">Variables Laki was started with that {c.profile ?? agent}'s agent doesn't get: a secret-looking name, or a value that is one (names and why only, never the value).</p>
              <ul className="sees-list">
                {c.held.map(n => (
                  <li key={n}>
                    <span className="mono small">{n}</span>
                    {c.heldWhy?.[n] && c.heldWhy[n] !== 'its name' && <span className="muted small"> · {c.heldWhy[n]}</span>}
                    {c.profile && (
                      <button className="ghost sm" onClick={() => void api.call('presetSave', { name: c.profile, set: { envAllow: [...(c.envAllow ?? []), n] } }).then(() => setC({ ...c, envAllow: [...(c.envAllow ?? []), n], held: c.held!.filter(x => x !== n) }), (e: Error) => setErr(e.message))}>
                        Allow for this profile
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
          {!!c.skills?.length && (
            // every agent's skills, read only: what each costs as it loads, large ones and ones only one agent has
            <details className="sees-skills">
              <summary>
                <h4>Skills · {c.skills.length}</h4>
                {(n => n > 0 && <span className="warn-soft small"> · {n} to look at</span>)(c.skills.filter(s => skillNotes(c.skills!)(s).length).length)}
              </summary>
              <ul className="sees-list">
                {c.skills.map(s => (
                  <li key={s.path}>
                    <span className="mono" title={s.path}>
                      {s.name}
                    </span>
                    <span className="muted small">
                      {' '}
                      · {AGENT_NAMES[s.agent as Agent] ?? s.agent} · {s.scope === 'project' ? 'the project' : 'its folder'} · {kb(s.bytes)} · ~{s.approxTokens} tokens
                    </span>
                    {skillNotes(c.skills!)(s).map(n => (
                      <span key={n} className="warn-soft small">
                        {' '}
                        · {n}
                      </span>
                    ))}
                    {(x => x && <button className="ghost sm" aria-expanded={cmp?.of === s.path} data-tip={`What differs from ${x.at}`} onClick={() => (cmp?.of === s.path ? setCmp(undefined) : void api.call('skillCompare', { project: at, path: x.path, with: s.path }).then(r => setCmp({ ...r, of: s.path }), (e: Error) => setErr(e.message)))}>Compare</button>)(skillOther(c.skills!, s))}
                    <button className="ghost sm" onClick={() => void api.call('agentContextOpen', { agent, project: at, path: s.path }).catch((e: Error) => setErr(e.message))}>
                      Open
                    </button>
                    {cmp?.of === s.path && (
                      <div>
                        <p className="muted small">− {cmp.a.at} · + {cmp.b.at}</p>
                        <AskDiff diff={cmp.diff} />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          )}
          <h4>MCP servers</h4>
          {said && <p className="muted small" role="status">{said}</p>}
          {agent === 'pi' ? (
            <p className="muted small">None: Pi has no MCP (its own choice: CLI tools and skills instead). Laki reaches it through the laki CLI and its skills.</p>
          ) : c.servers.length ? (
            <ul className="sees-list">
              {c.servers.map(s => (
                <li key={`${s.scope}:${s.name}`}>
                  <b>{s.name}</b>
                  <span className="muted small">
                    {' '}
                    · {s.transport} · {s.scope === 'laki' ? 'from Laki' : s.scope}
                    {s.off && ' · off'}
                    {s.signIn && <span className="warn"> · needs a sign-in (its tab says so)</span>}
                  </span>
                  <span className="mono small sees-cmd" title={s.file}>
                    {s.url ?? [s.command, ...(s.args ?? [])].filter(Boolean).join(' ')}
                    {s.env && ` · env ${s.env.join(', ')}`}
                    {s.headers && ` · headers ${s.headers.join(', ')}`}
                  </span>
                  {s.url && s.scope !== 'laki' && (agent === 'claude' || agent === 'codex') && (
                    <button className="ghost sm" onClick={() => void mcpOut(s.name, agent).then(r => r && setSaid(r.none ?? `${s.name}: signing out in the sign in terminal`), (e: Error) => setErr(e.message))}>
                      Sign out…
                    </button>
                  )}
                  {s.scope === 'laki' ? (
                    <span className="muted small"> · in the project's settings: MCP servers</span>
                  ) : agent === 'claude' || s.scope === 'user' ? (
                    <button className="ghost sm" onClick={() => onType(agent === 'claude' ? `claude mcp remove ${sh(s.name)} -s ${s.scope}` : `codex mcp remove ${sh(s.name)}`, at)}>
                      Remove…
                    </button>
                  ) : (
                    <span className="muted small" title={s.file}> · in the project's {s.file.split('/').slice(-2).join('/')}: codex mcp remove only edits yours</span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">None in its config.</p>
          )}
          <div className="row" hidden={agent === 'pi'}>
            <button className="sm" data-tip={`${agent} mcp add, typed in a terminal for you to finish and run`} onClick={() => onType(`${agent} mcp add `, at)}>
              Add a server…
            </button>
            <button className="ghost sm" data-tip={`${agent} mcp list: it starts each server to check it`} onClick={() => onType(`${agent} mcp list`, at)}>
              Check health…
            </button>
          </div>
        </>
      )}
    </div>
  )
}

// A9: Settings › Agents & profiles' Versions: each agent CLI installed, its version and the newest (npm's), how it was
// installed; Update (or several picked: Update selected) runs its update in a terminal tab (Show opens it); a failed one
// says its exit code and has Retry. Looked at as it opens, again every 3 s while one updates
export function AgentVersions({ openTab }: { openTab?: (tab: string) => void }) {
  const [list, setList] = useState<AgentCli[] | null>(null)
  const [err, setErr] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [looking, setLooking] = useState(false)
  const load = (fresh?: boolean) => (fresh && setLooking(true), api.call<AgentCli[]>('agentVersions', { fresh }).then(setList, e => setErr(String((e as Error).message))).finally(() => setLooking(false)))
  useEffect(() => void load(), [])
  const busy = !!list?.some(a => a.update?.state === 'running')
  useEffect(() => {
    if (!busy) return
    const t = setInterval(() => void load(), 3000)
    return () => clearInterval(t)
  }, [busy])
  // #A9b: one too young for Settings' Update delay asks once more, naming its age
  const age = (a: AgentCli) => (a.newestAt ? agoWords(Date.now() - a.newestAt) : 'of unknown age')
  const young = (a: AgentCli) => out(a) && !!a.offerAt
  const update = async (ids: string[]) => {
    setErr('')
    const early = (list ?? []).filter(a => ids.includes(a.id) && young(a))
    if (early.length && !(await ask(early.length === 1 ? `Update ${early[0].name} to ${early[0].newest} now?` : `Update ${early.length} agents to versions newer than your delay?`, { text: `${early.map(a => `${a.name} ${a.newest} is ${age(a)}`).join('; ')}: your Update delay would offer ${early.length === 1 ? 'it' : 'them'} later.`, ok: 'Update now' }))) return
    await Promise.all(ids.map(id => api.call('agentUpdate', { agent: id }).catch(e => setErr(String((e as Error).message)))))
    setPicked([])
    void load()
  }
  const out = (a: AgentCli) => !!(a.version && a.newest && older(a.version, a.newest))
  const can = (a: AgentCli) => !!a.path && !!a.cmd && a.update?.state !== 'running'
  if (!list) return <p className="muted small">{err || 'Looking at the installed agents…'}</p>
  return (
    <div className="agent-versions">
      {list.map(a => {
        const u = a.update
        return (
          <div key={a.id} className={`row agent-version ${a.path ? '' : 'off'}`}>
            <input type="checkbox" aria-label={`Pick ${a.name}`} disabled={!can(a)} checked={picked.includes(a.id)} onChange={e => setPicked(p => (e.target.checked ? [...p, a.id] : p.filter(x => x !== a.id)))} />
            <span className="grow">
              <b>{a.name}</b>{' '}
              {a.off ? (
                <span className="muted small">turned off</span>
              ) : !a.path ? (
                <span className="muted small">not installed</span>
              ) : (
                <span className="small" data-tip={`${a.path}${a.cmd ? ` · updates with: ${a.cmd}` : ''}`}>
                  <span className="mono">{a.version ?? '?'}</span>
                  {young(a) ? <span className="muted"> · <span className="mono">{a.newest}</span> is out, {age(a)}: {a.offerAt! > 0 ? `offered ${new Date(a.offerAt!).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : 'held back (no date from the registry)'}</span> : out(a) ? <span className="warn"> → <span className="mono">{a.newest}</span> is out</span> : a.newest && a.version ? <span className="muted"> · up to date</span> : a.newest ? <span className="muted"> · the newest is {a.newest}</span> : <span className="muted"> · newest not known</span>}
                  <span className="muted"> · {a.how}</span>
                  {a.untested && <> <span className="tag-soft" data-tip="Laki reads some of its states off the screen by their words: a newer version may word them differently">newer than Laki was checked with ({TESTED[a.id as Agent] ?? '?'})</span></>}
                  {a.noDelay && <span className="muted"> · its own updater: the Update delay doesn't apply</span>}
                </span>
              )}
              {u?.state === 'running' && <span className="muted small"> · updating…</span>}
              {u?.state === 'done' && <span className="ok small"> · updated{a.running ? `: ${a.running === 1 ? 'the tab' : `the ${a.running} tabs`} running it keep their version until restarted` : ''}</span>}
              {u?.state === 'failed' && <span className="warn small"> · the update failed{u.code !== undefined ? ` (exit ${u.code})` : ''}</span>}
            </span>
            {u && openTab && (
              <button type="button" className="link small" onClick={() => openTab(u.tab)}>
                Show
              </button>
            )}
            {a.path && (
              <button type="button" disabled={!can(a)} data-tip={a.cmd ? `Runs ${a.cmd} in a terminal tab you can watch` : "Laki doesn't know how it was installed: update it the way you installed it"} onClick={() => void update([a.id])}>
                {u?.state === 'failed' ? 'Retry' : 'Update'}
              </button>
            )}
          </div>
        )
      })}
      <div className="row-buttons">
        <button type="button" className="primary" disabled={!picked.length} onClick={() => void update(picked)}>
          Update selected{picked.length ? ` (${picked.length})` : ''}
        </button>
        <button type="button" disabled={looking} onClick={() => void load(true)}>
          {looking ? 'Looking…' : 'Look again'}
        </button>
      </div>
      {err && <p className="warn small">{err}</p>}
    </div>
  )
}
// how old, in words: an hour old, 3 days old
const agoWords = (ms: number) => (h => (h < 1 ? 'under an hour old' : h < 48 ? `${h} hour${h === 1 ? '' : 's'} old` : `${Math.floor(h / 24)} days old`))(Math.floor(ms / 3600e3))

// What agents call (toolDays.ts' agentCalls): the last days' calls through the CLI and laki mcp per API method, the most
// failing share first; a method's button opens its last error (redacted); the tools none of whose methods were called
type Calls = { days: number; rows: { method: string; calls: number; refused: number; errors: number; last?: { at: number; text: string } }[]; unused: string[] }
export function AgentCalls() {
  const [r, setR] = useState<Calls | null>(null)
  const [open, setOpen] = useState('')
  useEffect(() => void api.call<Calls>('agentCalls').then(setR, () => setR({ days: 7, rows: [], unused: [] })), [])
  if (!r) return <Ghosts loading={3} />
  return (
    <>
      {r.rows.length ? (
        <table className="nt-table">
          <thead>
            <tr>
              <th scope="col" style={{ textAlign: 'left' }}>Method</th>
              <th scope="col">Calls</th>
              <th scope="col">Refused</th>
              <th scope="col">Errors</th>
            </tr>
          </thead>
          <tbody>
            {r.rows.flatMap(x => [
              <tr key={x.method}>
                <td style={{ textAlign: 'left' }}>
                  {x.last ? (
                    <button type="button" className="link mono" aria-expanded={open === x.method} data-tip="Its last error" onClick={() => setOpen(open === x.method ? '' : x.method)}>
                      {x.method}
                    </button>
                  ) : (
                    <span className="mono">{x.method}</span>
                  )}
                </td>
                <td>{x.calls}</td>
                <td>{x.refused || ''}</td>
                <td>{x.errors || ''}</td>
              </tr>,
              ...(open === x.method && x.last
                ? [
                    <tr key={`${x.method}:last`}>
                      <td colSpan={4} className="muted small" style={{ textAlign: 'left' }}>
                        {new Date(x.last.at).toLocaleString()}: {x.last.text}
                      </td>
                    </tr>,
                  ]
                : []),
            ])}
          </tbody>
        </table>
      ) : (
        <div className="muted small">No calls from agents in the last {r.days} days.</div>
      )}
      {r.unused.length > 0 && <div className="muted small">No calls in {r.days} days: {r.unused.join(', ')}</div>}
    </>
  )
}

// C6: the model servers on this Mac (Ollama, LM Studio: the daemon's localModels, 127.0.0.1 only), each model with its
// size and whether it fits this Mac's memory; Make a profile adds a Codex profile on its --oss provider, opened to edit
const SERVER_NAMES = { ollama: 'Ollama', lmstudio: 'LM Studio' }
export const localProfile = (m: LocalModel, name: string): Preset => ({ name, agent: 'codex', model: m.id, args: `--oss${m.server === 'lmstudio' ? ' --local-provider lmstudio' : ''}`, env: { CODEX_OSS_BASE_URL: m.endpoint } })
const gb = (n: number) => `${(n / 1e9).toFixed(n < 1e10 ? 1 : 0)} GB`
export function LocalModels({ load, make, pulls }: { load: () => Promise<LocalModel[]>; make: (m: LocalModel) => void; pulls?: boolean }) {
  const [list, setList] = useState<LocalModel[]>()
  const [err, setErr] = useState('')
  const [pull, setPull] = useState<{ model: string; line: string }>() // C17: Ollama's pull, its progress
  const read = () => void load().then(l => (setList(l), setErr('')), (e: Error) => setErr(e.message))
  useEffect(read, [])
  useEffect(
    () =>
      api.on(m => {
        if (m.ev !== 'localPull') return
        if (m.done) return void (setPull(undefined), read())
        if (m.error) return void (setPull(undefined), setErr(`${String(m.model)} not pulled: ${String(m.error)}`))
        setPull({ model: String(m.model), line: `${String(m.status)}${typeof m.pct === 'number' ? ` · ${m.pct}%` : ''}` })
      }),
    [],
  )
  const pullOne = (model: string) => (setErr(''), setPull({ model, line: 'Starting…' }), void api.call('localPull', { model }).catch((e: Error) => (setPull(undefined), setErr(e.message)))) // its events may come before the call's answer
  return (
    <Group title="Local models" act={<button className="link small" onClick={read}>Look again</button>} hint="Models an Ollama or LM Studio server on this Mac serves (127.0.0.1 only). Make a profile: a Codex profile that runs it through that server">
      {err ? <p className="err small">{err}</p> : !list ? <p className="muted small">Looking…</p> : !list.length ? <p className="muted small">No local model server</p> : (
        <div>
          {list.map(m => (
            <div key={`${m.server}:${m.id}`} className="row">
              <span className="mono grow">{m.id}</span>
              <span className="muted small">{SERVER_NAMES[m.server]}{m.size ? ` · ${gb(m.size)}` : ''}</span>
              {m.fit && <span className={`tag${m.fit === 'tight' ? ' warn' : ''}`} data-tip={m.fit === 'fits' ? "Its size is well within this Mac's memory" : "Close to this Mac's memory: it may be slow, or crowd out other apps"}>{m.fit}</span>}
              {pulls && m.server === 'ollama' && <button className="small" data-tip="Free its memory: Ollama loads it again when asked" onClick={() => void api.call('localUnload', { model: m.id }).then(() => {}, (e: Error) => setErr(e.message))}>Unload</button>}
              <button className="small" onClick={() => make(m)}>Make a profile</button>
            </div>
          ))}
        </div>
      )}
      {!pulls ? null : pull ? <p className="muted small">Pulling {pull.model}: {pull.line}</p> : (
        <div className="row">
          <input className="grow" placeholder="Pull an Ollama model: llama3.1:8b" aria-label="Pull an Ollama model" onKeyDown={e => e.key === 'Enter' && e.currentTarget.value.trim() && pullOne(e.currentTarget.value.trim())} />
        </div>
      )}
    </Group>
  )
}
