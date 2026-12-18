// Live transcription by Cloud live (B5, Settings › Voice, asked for there): what you say goes to a speech-to-text model on
// OpenRouter a piece at a time as you talk (the daemon's voiceLiveChunk), and its words so far show in the bar (a phone's
// talk button: M10). Each piece is a recorder of its own on the same microphone (a MediaRecorder's chunks after its first
// don't decode alone), cut at a quiet moment or, mid-word, with a little overlap (talk.ts pieceEnd); one with no speech in
// it goes nowhere, and one's quiet ends are cut off first (speechSpan). One piece is on its way at a time (talk.ts
// livePieces, liveQueue). The whole is recorded too: after a piece that fails, or too many waiting, the recording goes from there to
// its end as you stop (the daemon's voiceText joins it to the live words), so nothing said is lost nor paid for twice
import { livePieces, speechSpan } from '../../shared/talk'
import { base64, wavOf } from './text'
import { pcmOf, RATE } from './voiceRec'

// what voiceText takes as you stop. before: the live words the audio goes on from (over: it begins with their end;
// pause: the quiet between, ms)
export type LiveSaid = { text: string } | { audio: string; before?: string; over?: boolean; pause?: number }

// call: how it reaches the daemon (B13: the talk key's pill, through main); unset: this window's own connection
type Call = (method: 'voiceLiveChunk', p: { id: string; audio?: string; end?: true }) => Promise<{ text?: string; cost?: number }>
const own: Call = async (m, p) => (await import('./api')).api.call(m, p)
export function cloudLive(stream: MediaStream, o: { on: (text: string, usd: number) => void; cap?: number; capped?: (usd: number) => void; call?: Call }) {
  const call = o.call ?? own
  const id = crypto.randomUUID()
  const recorder = () => {
    const r = new MediaRecorder(stream)
    const parts: Blob[] = []
    r.ondataavailable = e => parts.push(e.data)
    const blob = new Promise<Blob>(ok => (r.onstop = () => ok(new Blob(parts, { type: r.mimeType }))))
    r.start()
    return { at: Date.now(), stop: () => (r.state !== 'inactive' && r.stop(), blob) }
  }
  const ms = (n: number) => (n / RATE) * 1000
  const whole = recorder()
  const live = livePieces<Blob>({
    ...o,
    rec: recorder,
    cancel: () => void call('voiceLiveChunk', { id, end: true }).catch(() => undefined), // gone already, or the daemon is: nothing to call off
    send: async p => {
      const rec = await p.blob
      if (!rec.size) return { quiet: 0 } // ended as it began: nothing to decode
      const pcm = await pcmOf(rec)
      const span = speechSpan(pcm, RATE)
      if (!span) return { quiet: ms(pcm.length) }
      const r = await call('voiceLiveChunk', { id, audio: base64(wavOf(pcm.slice(...span), RATE)) })
      return { text: r.text ?? '', cost: r.cost, before: ms(span[0]), after: ms(pcm.length - span[1]) }
    },
  })
  return {
    level: live.level,
    // done talking: the last piece's words too, then the text; after a piece that failed, the words before it and the
    // recording from there (fallback). usd: what its pieces cost
    async stop(): Promise<{ said: LiveSaid; usd: number; fallback?: true }> {
      const done = live.stop()
      const all = whole.stop()
      const r = await done
      if (!r.rest) return { said: { text: r.text }, usd: r.usd }
      const pcm = (await pcmOf(await all)).slice(Math.round(((r.rest.p.at - whole.at) / 1000) * RATE))
      const span = speechSpan(pcm, RATE)
      if (!span && r.text) return { said: { text: r.text }, usd: r.usd } // only quiet was left
      return { said: { audio: base64(wavOf(pcm, RATE)), ...(r.text && { before: r.text, over: r.rest.over, pause: Math.round(r.tail + ms(span![0])) }) }, usd: r.usd, fallback: true }
    },
    // Esc: every recorder off at once, and the piece on its way called off
    drop: () => (live.drop(), void whole.stop()),
  }
}
