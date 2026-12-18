// A voice message's words (Settings › Voice's engine, as the talk key's): Telegram's notes and Slack's clips (M13), as WAV
// through ffmpeg when this Mac has it: piped, no file of it on disk. LAKI_FFMPEG: tests' (none)
import { spawn } from 'node:child_process'

const MAX_S = 600 // past voiceText's 9 minutes: it says so
const FFMPEG = () => process.env.LAKI_FFMPEG ?? 'ffmpeg'
// 'none': no ffmpeg here; undefined: it made nothing of it
const toWav = (buf: Buffer) =>
  new Promise<Buffer | 'none' | undefined>(ok => {
    const p = spawn(FFMPEG(), ['-hide_banner', '-loglevel', 'error', '-i', 'pipe:0', '-t', String(MAX_S), '-ac', '1', '-ar', '16000', '-f', 'wav', 'pipe:1'], { stdio: ['pipe', 'pipe', 'ignore'] })
    const parts: Buffer[] = []
    const t = setTimeout(() => p.kill(), 30_000)
    p.stdout.on('data', (d: Buffer) => parts.push(d))
    p.on('error', () => (clearTimeout(t), ok('none')))
    p.on('close', code => (clearTimeout(t), ok(code === 0 && parts.length ? Buffer.concat(parts) : undefined)))
    p.stdin.on('error', () => {})
    p.stdin.end(buf)
  })
// call: voiceText, through the chat's own gate. ponytail: no WAV and a model that takes no such file: refused, said so
export async function heardWords(buf: Buffer, ext: string, call: (p: { audio: string; format: string }) => Promise<unknown>, needs = false /* no ffmpeg: say so, rather than try it as it is */) {
  const wav = await toWav(buf)
  if (wav === 'none' && needs && ext !== 'wav') throw new Error('this Mac has no ffmpeg to hear a voice message with (brew install ffmpeg): type it instead')
  const made = typeof wav === 'object'
  const r = (await call({ audio: (made ? wav : buf).toString('base64'), format: made ? 'wav' : ext })) as { text?: string } | undefined
  return (r?.text ?? '').trim()
}
