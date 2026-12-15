// Live transcription by Cloud live (B5, Settings › Voice, asked for there): what you say goes to a speech-to-text model on
// OpenRouter a piece at a time as you talk (the daemon's voiceLiveChunk), and its words so far show in the bar. Each piece
// is a recorder of its own on the same microphone (a MediaRecorder's chunks after its first don't decode alone), cut at a
// quiet moment or, mid-word, with a little overlap (talk.ts pieceEnd); one with no speech in it goes nowhere, and one's
// quiet ends are cut off first (speechSpan). One piece is on its way at a time. The whole is recorded too: a piece
// that fails, or too many waiting (a slow network), ends the live words, and the recording goes whole as you stop,
// so nothing said is lost
import { FLAT, LIVE_OVERLAP_MS, LIVE_WAITING, liveJoin, pieceEnd, speechSpan } from '../../shared/talk'
import { base64, wavOf } from './text'
import { pcmOf, RATE, wavB64 } from './voiceRec'

export function cloudLive(stream: MediaStream, o: { send: (audio: string) => Promise<string>; cancel: () => void; on: (text: string) => void }) {
  const recorder = () => {
    const r = new MediaRecorder(stream)
    const parts: Blob[] = []
    r.ondataavailable = e => parts.push(e.data)
    const blob = new Promise<Blob>(ok => (r.onstop = () => ok(new Blob(parts, { type: r.mimeType }))))
    r.start()
    return { at: Date.now(), stop: () => (r.state !== 'inactive' && r.stop(), blob) }
  }
  const whole = recorder()
  let piece = recorder()
  let text = ''
  let tail = 0 // the quiet after the last piece's speech, ms (with what silent pieces came since)
  let waiting = 0
  let failed = false // no more live words: the whole recording goes
  let over = false // dropped (Esc), or done
  let chain = Promise.resolve()
  let loud = Date.now() // when it last heard something
  const take = (cutBefore: boolean, blob: Promise<Blob>) => {
    if (failed || over) return
    if (++waiting > LIVE_WAITING) return void (failed = true)
    chain = chain
      .then(async () => {
        if (failed || over) return
        const rec = await blob
        if (!rec.size) return // ended as it began: nothing to decode
        const pcm = await pcmOf(rec)
        const ms = (n: number) => (n / RATE) * 1000
        const span = speechSpan(pcm, RATE)
        if (!span) return void (tail += ms(pcm.length))
        const said = await o.send(base64(wavOf(pcm.slice(...span), RATE)))
        if (over) return
        text = liveJoin(text, said, { over: cutBefore, pause: tail + ms(span[0]) })
        tail = ms(pcm.length - span[1])
        o.on(text)
      })
      .catch(() => void (failed = true)) // the recording goes whole, and says why if that fails too
      .finally(() => void waiting--)
  }
  let cut = false // the piece under way began mid-word: it starts with the last one's end
  const turn = (how: 'gap' | 'cut') => {
    const old = piece
    const was = cut
    piece = recorder()
    cut = how === 'cut'
    take(was, how === 'cut' ? new Promise(ok => setTimeout(() => void old.stop().then(ok), LIVE_OVERLAP_MS)) : old.stop())
  }
  return {
    // the microphone's level, every 80 ms (voiceRec.ts levels)
    level(l: number) {
      if (over) return
      if (l >= FLAT) loud = Date.now()
      const how = failed ? undefined : pieceEnd(Date.now() - piece.at, Date.now() - loud)
      if (how) turn(how)
    },
    // done talking: the last piece's words too, then the text; or the whole recording, if a piece failed
    async stop(): Promise<{ text: string } | { audio: string }> {
      take(cut, piece.stop())
      const all = whole.stop()
      if (failed) o.cancel() // one still on its way: its words are in the whole
      await chain
      if (over) return { text: '' } // Esc meanwhile
      over = true
      return failed ? { audio: await wavB64(await all) } : { text }
    },
    drop() {
      if (over) return
      over = true
      void piece.stop()
      void whole.stop()
      o.cancel()
    },
  }
}
