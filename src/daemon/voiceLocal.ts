// Settings › Voice › Engine: On this Mac: Whisper (local): a recording written down by a Whisper of your own here,
// whisper.cpp's whisper-cli (brew install whisper-cpp) or mlx_whisper (pipx install mlx-whisper), never a network call.
// Found on the PATH (and Homebrew's, ~/.local/bin), or the one Settings names (voice.localCmd: by its name only one of
// LOCAL_BIN, so a setting never runs another program); run by execFile (no shell) on a temp file of its own (0600, in a
// 0700 folder, gone in finally); its text then cleaned as the cloud's is (voice.ts voiceText: fillers, your words).
// Its language: voice.localLang (auto unless a code). A whisper-server of your own on this Mac (voice.localUrl, localhost
// only: shared/whisper.ts) is asked first, kept warm by you, so no model loads per recording; not there: the program.
// B3: none of your own: whisper.cpp's whisper-server beside its whisper-cli (Homebrew installs both), started by Laki
// at the first recording, on 127.0.0.1 and a free port with the model, kept warm till WARM_IDLE_MS with no recording,
// then stopped (SIGTERM, SIGKILL 3 s on), as the daemon stops too. It doesn't start or answer: the program, as before,
// with nothing said, and not tried again for WARM_RETRY_MS. S29: no recording goes to that port unless it's that
// process's alone (ownsPort, before each): the port is found free, then let go for it, so another program could take it
import { type ChildProcess, execFile, spawn } from 'node:child_process'
import { type AddressInfo, connect, createServer } from 'node:net'
import { accessSync, constants, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, isAbsolute, join } from 'node:path'
import { log, plainEnv, state } from './core.ts'
import { procListens } from './peer.ts'
import { run } from './toolStop.ts'
import { whisperArgs, whisperLang, whisperUrl } from '../shared/whisper.ts'

export const LOCAL_BIN = /^(whisper-cli|whisper-cpp|mlx_whisper)$/
const FIND = ['whisper-cli', 'whisper-cpp', 'mlx_whisper']
export const LOCAL_WAIT = 120_000
export type LocalWhisper = { bin?: string; kind?: 'whisper.cpp' | 'mlx'; model?: string; need?: string }

const exe = (f: string) => {
  try {
    accessSync(f, constants.X_OK)
    return statSync(f).isFile()
  } catch {
    return false
  }
}
// a whisper.cpp model where one is often kept (ggml-*.bin), when Settings names none
const modelDirs = () => ['/opt/homebrew/share/whisper-cpp', '/usr/local/share/whisper-cpp', join(homedir(), '.cache', 'whisper.cpp'), join(homedir(), 'whisper.cpp', 'models')]
const modelIn = (d: string) => {
  try {
    return (f => f && join(d, f))(readdirSync(d).filter(f => /^ggml-.+\.bin$/.test(f) && !f.startsWith('ggml-for-tests')).sort()[0])
  } catch {
    return undefined
  }
}

// what Settings › Voice shows (voiceLocalFind) and what voiceLocalText runs: the program, its model, or what's missing
export function voiceLocalFind(): LocalWhisper {
  const v = state.settings?.voice
  const own = typeof v?.localCmd === 'string' ? v.localCmd.trim() : ''
  const dirs = [...new Set([...(plainEnv().PATH ?? '').split(':'), '/opt/homebrew/bin', '/usr/local/bin', join(homedir(), '.local', 'bin')])].filter(d => isAbsolute(d))
  if (own && !(isAbsolute(own) && LOCAL_BIN.test(basename(own)))) return { need: 'Its path: a full one to whisper-cli, whisper-cpp or mlx_whisper' }
  const bin = own ? (exe(own) ? own : undefined) : FIND.flatMap(b => dirs.map(d => join(d, b))).find(exe)
  if (!bin) return { need: own ? `${own} isn't there, or can't run` : 'None found: brew install whisper-cpp (or pipx install mlx-whisper)' }
  const kind = basename(bin) === 'mlx_whisper' ? 'mlx' : 'whisper.cpp'
  const m = typeof v?.localModel === 'string' ? v.localModel.trim() : ''
  if (kind === 'mlx') return { bin, kind, ...(m && { model: m }) } // its own default (it fetches it once) unless one's named
  const model = m ? (isAbsolute(m) && existsSync(m) ? m : undefined) : modelDirs().map(modelIn).find(Boolean)
  return model ? { bin, kind, model } : { bin, kind, need: m ? `${m} isn't there` : 'A model file: ggml-base.bin from huggingface.co/ggerganov/whisper.cpp, then its path here' }
}

// a recording (base64, as voiceText gets it) to text, here; terms: your project's words, as its prompt
export async function voiceLocalText(audio: string, format: string, terms: string[]): Promise<string> {
  const v = state.settings?.voice
  const lang = whisperLang(v?.localLang)
  const prompt = terms.join(', ').slice(0, 500)
  const ext = /^[a-z0-9]{1,5}$/.test(format) ? format : 'wav'
  const url = whisperUrl(v?.localUrl)
  let off = ''
  if (url)
    try {
      return await serverText(url, Buffer.from(audio, 'base64'), ext, prompt, lang)
    } catch (e) {
      off = `${url.host}: ${(e as Error).message.startsWith('answered') ? '' : "didn't answer, "}${(e as Error).message.slice(0, 160)}`
      log(`voice: local server ${off}: the program instead`)
    }
  const f = voiceLocalFind()
  const warmAt = url ? undefined : await warmUrl(f)
  if (warmAt)
    try {
      return await serverText(warmAt, Buffer.from(audio, 'base64'), ext, prompt, lang)
    } catch (e) {
      log(`voice: whisper-server: ${(e as Error).message.slice(0, 160)}: the program instead`)
    }
  if (!f.bin || f.need) throw new Error(`Local Whisper: ${off ? `${off}, and ` : ''}${f.need ?? 'none found'} (Settings › Voice)`)
  const dir = mkdtempSync(join(tmpdir(), 'laki-voice-'))
  const wipe = () => rmSync(dir, { recursive: true, force: true })
  process.once('exit', wipe) // the daemon stopped meanwhile: no finally runs then
  try {
    const file = join(dir, `in.${ext}`)
    writeFileSync(file, Buffer.from(audio, 'base64'), { mode: 0o600 })
    const args = whisperArgs({ kind: f.kind!, file, dir, model: f.model, prompt, lang })
    await new Promise<void>((ok, no) =>
      execFile(f.bin!, args, { timeout: LOCAL_WAIT, maxBuffer: 8 << 20, env: plainEnv() }, (e, _out, err) =>
        e ? no(new Error(`Local Whisper: ${e.killed ? `no text in ${LOCAL_WAIT / 1000} seconds` : (String(err).trim().split('\n').at(-1) || e.message).slice(0, 300)}`)) : ok(),
      ),
    )
    return readFileSync(join(dir, 'out.txt'), 'utf8').trim()
  } finally {
    wipe()
    process.off('exit', wipe)
  }
}

// whisper.cpp's whisper-server (/inference): the recording as a form's file, its JSON's text back, in LOCAL_WAIT
async function serverText(url: URL, audio: Buffer, ext: string, prompt: string, lang: string): Promise<string> {
  const form = new FormData()
  form.append('file', new Blob([new Uint8Array(audio)]), `in.${ext}`)
  form.append('response_format', 'json')
  form.append('language', lang)
  if (prompt) form.append('prompt', prompt)
  const r = await fetch(url, { method: 'POST', body: form, signal: AbortSignal.timeout(LOCAL_WAIT), redirect: 'error' })
  const body = await r.text()
  if (!r.ok) throw new Error(`${r.status} ${body.trim().slice(0, 120)}`)
  let j: unknown
  try {
    j = JSON.parse(body)
  } catch {
    return body.trim() // a plain-text answer
  }
  const o = (j && typeof j === 'object' ? j : {}) as { text?: unknown; error?: unknown }
  if (typeof o.error === 'string') throw new Error(`answered with an error: ${o.error.slice(0, 120)}`)
  return typeof o.text === 'string' ? o.text.trim() : body.trim()
}

const WARM_IDLE_MS = Number(process.env.LAKI_WHISPER_IDLE_MS) || 15 * 60_000
const WARM_READY_MS = 30_000 // its model loaded, its port open
const WARM_RETRY_MS = 10 * 60_000
type Warm = { key: string; url?: URL; p?: ChildProcess; ready: Promise<void>; timer?: NodeJS.Timeout }
let warm: Warm | undefined
let warmBad: { key: string; at: number } | undefined
const freePort = () =>
  new Promise<number>((ok, no) => {
    const s = createServer()
    s.once('error', no)
    s.listen(0, '127.0.0.1', () => (p => s.close(() => ok(p)))((s.address() as AddressInfo).port))
  })
const portOpen = (port: number) => new Promise<boolean>(ok => (c => (c.once('connect', () => (c.destroy(), ok(true))), c.once('error', () => ok(false))))(connect(port, '127.0.0.1')))
// every listener on the port is this process. ponytail: a whisper-server that is a script starting another (no exec)
// isn't its own child's: the program instead
async function ownsPort(port: number, pid: number) {
  if (process.platform === 'linux') return procListens(port, pid)
  const pids = (await run('/usr/sbin/lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t'], { timeout: 5000 }).catch(() => ({ stdout: '' }))).stdout.split('\n').filter(Boolean)
  return pids.length > 0 && pids.every(x => Number(x) === pid)
}
const ended = (p: ChildProcess) => p.exitCode !== null || !!p.signalCode || p.killed
// the warm server stopped: idle, another model, a failed start, the daemon's shutdown (main.ts)
export function voiceWarmStop() {
  const w = warm
  warm = undefined
  if (!w) return
  clearTimeout(w.timer)
  const p = w.p
  if (!p || ended(p)) return
  p.kill('SIGTERM')
  setTimeout(() => p.exitCode === null && !p.signalCode && p.kill('SIGKILL'), 3000).unref()
}
// its /inference address, started now if it isn't; undefined: none to use (not whisper.cpp, no whisper-server, it failed)
async function warmUrl(f: LocalWhisper): Promise<URL | undefined> {
  if (f.kind !== 'whisper.cpp' || !f.bin || !f.model || f.need) return undefined
  const bin = join(dirname(f.bin), 'whisper-server')
  const key = `${bin}\0${f.model}`
  if ((warmBad?.key === key && Date.now() - warmBad.at < WARM_RETRY_MS) || !exe(bin)) return undefined
  if (warm && warm.key !== key) voiceWarmStop()
  if (!warm) {
    const w: Warm = { key, ready: Promise.resolve() }
    warm = w // set now: a second recording meanwhile waits for this one
    w.ready = (async () => {
      const port = await freePort()
      if (warm !== w) throw new Error('stopped before it started') // voiceWarmStop while its port was found: never spawned
      const p = (w.p = spawn(bin, ['-m', f.model!, '--host', '127.0.0.1', '--port', String(port)], { stdio: 'ignore', env: plainEnv() }))
      p.once('exit', () => warm === w && (warm = undefined))
      w.url = new URL(`http://127.0.0.1:${port}/inference`)
      await new Promise<void>((ok, no) => {
        const t0 = Date.now()
        let over = false
        const end = (e?: Error) => over || ((over = true), e ? no(e) : ok())
        p.once('error', end).once('exit', c => end(new Error(`ended (code ${c})`)))
        const look = async () => {
          if (over || ended(p)) return // its exit ends this
          if (await portOpen(port)) return (await ownsPort(port, p.pid!)) && !ended(p) ? end() : end(new Error(`port ${port} is another program's`))
          if (Date.now() - t0 > WARM_READY_MS) return end(new Error('no answer in 30 s'))
          setTimeout(look, 150)
        }
        void look()
      })
      log(`voice: whisper-server started (pid ${p.pid}, port ${port})`)
    })()
  }
  const w = warm
  try {
    await w.ready
    if (!w.p || ended(w.p) || !(await ownsPort(Number(w.url!.port), w.p.pid!))) throw new Error(`port ${w.url?.port} isn't its own any more`)
  } catch (e) {
    if (warm === w) (warmBad = { key, at: Date.now() }), voiceWarmStop() // stopped meanwhile (another model, shutdown): no failure of its own
    log(`voice: whisper-server: ${(e as Error).message.slice(0, 160)}: the program instead`)
    return undefined
  }
  clearTimeout(w.timer)
  w.timer = setTimeout(() => warm === w && (log('voice: whisper-server stopped: no recording in a while'), voiceWarmStop()), WARM_IDLE_MS).unref()
  return w.url
}
