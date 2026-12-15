// Laki Speech, run (native/laki-speech.swift): one at a time, the talk pill's (On this Mac) or a window's (Settings ›
// Voice › Live transcription); a new one stops the one before. No electron here: test/talk.test.ts runs it on a fake
import { type ChildProcess, spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { speechLine, type SpeechLine } from '../shared/speech.ts'

export type SpeechEnd = { text: string; audio?: string; error?: string } // what it heard, its recording (a WAV in base64, asked for), or why none
export type SpeechRun = { stop: (keep: boolean) => void; done: Promise<SpeechEnd> }

const KILL_MS = 5000 // asked to stop: its own final takes 3 s at most
const EMPTY = 6000 // a WAV under this is its header alone (AVAudioFile's takes 4,096 bytes): nothing recorded
let now: ChildProcess | null = null

// wav: it keeps what it hears as a 16 kHz mono WAV too, for the cloud's or a Whisper's exact text after: in a folder of
// its own (0700, the file 0600), read once as it ends, kept (stop(true)) or not, and always deleted
export function speechRun(bin: string, o: { locale: string; words?: string[]; wav?: boolean }, to: (x: SpeechLine | { kind: 'end' }) => void): SpeechRun {
  now?.kill()
  const tmp = o.wav ? mkdtempSync(join(tmpdir(), 'laki-voice-')) : ''
  const file = tmp && join(tmp, 'a.wav')
  const wipe = () => tmp && rmSync(tmp, { recursive: true, force: true })
  if (tmp) process.once('exit', wipe) // quit while it listens: no finally runs then. ponytail: a crash leaves it to macOS
  let keep = true
  let end: SpeechEnd = { text: '' }
  const heard = (x: SpeechLine) => {
    if (x.kind === 'partial' || x.kind === 'final') end.text = x.text || end.text
    if (x.kind === 'error') end.error = x.error
    to(x)
  }
  let p: ChildProcess | undefined
  const ran = new Promise<void>(ok => {
    if (file) writeFileSync(file, '', { mode: 0o600 })
    p = now = spawn(bin, [...(file ? ['--wav', file] : []), o.locale, ...(o.words ?? []).slice(0, 100)], { stdio: ['pipe', 'pipe', 'ignore'] })
    p.stdin!.on('error', () => {}) // it ended before the line that stops it
    createInterface({ input: p.stdout! }).on('line', l => (x => x && heard(x))(speechLine(l)))
    p.on('error', e => (heard({ kind: 'error', error: e.message, code: 'start' }), ok()))
    p.on('close', () => ok())
  })
  const done = (async () => {
    try {
      await ran
      if (!keep) end = { text: '' }
      else if (file) {
        const b = readFileSync(file)
        if (b.length > EMPTY) end.audio = b.toString('base64')
      }
    } catch (e) {
      end.error ??= (e as Error).message
    } finally {
      wipe()
      process.off('exit', wipe)
      if (now === p) now = null
      to({ kind: 'end' })
    }
    return end
  })()
  let late: NodeJS.Timeout | undefined
  void ran.then(() => clearTimeout(late), () => {})
  return {
    done,
    stop: k => {
      if (!k) keep = false
      if (k) p?.stdin?.end('\n')
      else p?.kill()
      late ??= setTimeout(() => p?.kill('SIGKILL'), KILL_MS).unref()
    },
  }
}

// a window's recordings (Live transcription): by, its WebContents; id, the page's own count of them. A new one takes the
// place of the one before, stopped: that one's late lines and end (its final takes up to 3 s), or a stop meant for it,
// never reach the new one. o: what to listen with, none: its window is gone
const live = new WeakMap<object, { id: unknown; run?: SpeechRun }>()
export async function liveStart(by: object, id: unknown, bin: string, o: () => Promise<Parameters<typeof speechRun>[1] | undefined>, to: Parameters<typeof speechRun>[2]): Promise<SpeechRun | undefined> {
  live.get(by)?.run?.stop(false)
  const it: { id: unknown; run?: SpeechRun } = { id }
  live.set(by, it)
  const opts = await o()
  if (!opts || live.get(by) !== it) return undefined
  return (it.run = speechRun(bin, opts, x => live.get(by) === it && to(x)))
}
// what it heard (keep), else dropped; it may have ended by itself
export async function liveStop(by: object, id: unknown, keep: boolean): Promise<SpeechEnd> {
  const it = live.get(by)
  if (!it?.run || it.id !== id) return { text: '' }
  live.delete(by)
  it.run.stop(keep)
  return keep ? it.run.done : { text: '' }
}
