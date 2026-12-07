// Settings › Voice › Engine: On this Mac: Whisper (local): a recording written down by a Whisper of your own here,
// whisper.cpp's whisper-cli (brew install whisper-cpp) or mlx_whisper (pipx install mlx-whisper), never a network call.
// Found on the PATH (and Homebrew's, ~/.local/bin), or the one Settings names (voice.localCmd: by its name only one of
// LOCAL_BIN, so a setting never runs another program); run by execFile (no shell) on a temp file of its own (0600, in a
// 0700 folder, gone in finally); its text then cleaned as the cloud's is (ai.ts voiceText: fillers, your words).
// Its language: voice.localLang (auto unless a code). A whisper-server of your own on this Mac (voice.localUrl, localhost
// only: shared/whisper.ts) is asked first, kept warm by you, so no model loads per recording; not there: the program
import { execFile } from 'node:child_process'
import { accessSync, constants, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, isAbsolute, join } from 'node:path'
import { log, plainEnv, state } from './core.ts'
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
  if (!f.bin || f.need) throw new Error(`Local Whisper: ${off ? `${off}, and ` : ''}${f.need ?? 'none found'} (Settings › Voice)`)
  const dir = mkdtempSync(join(tmpdir(), 'laki-voice-'))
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
    rmSync(dir, { recursive: true, force: true })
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
