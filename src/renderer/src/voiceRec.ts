// Voice's recorder, for the app's window (voice.ts: Fn, the mic, Settings' Test) and the bubbles' Say it (floater.ts
// #voice, the cloud engine): the mic as a 16 kHz mono WAV for the daemon's voiceText, its level every 80 ms for a
// meter. Nothing of App's or the daemon's here: what writes it down is the caller's (api.call, or main's talk-text)
import { levelOf } from '../../shared/talk'
import { base64, wavOf } from './text'

export const RATE = 16000 // what speech models take; a minute is about 2 MB of WAV
export const MIC = { audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } }

// a recording as the speech model takes it: decoding resamples to the context's rate, 16 kHz, its first channel
export const pcmOf = async (audio: Blob) => (await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await audio.arrayBuffer())).getChannelData(0)
export const wavB64 = async (audio: Blob) => base64(wavOf(await pcmOf(audio), RATE))

// the stream's level (levelOf: 0 to 1) every 80 ms, from an AnalyserNode; its stop (on isn't called again: the
// caller puts its meter back to 0). No AudioContext: none, and the recording goes on all the same
export function levels(stream: MediaStream, on: (l: number) => void): () => void {
  try {
    const ctx = new AudioContext()
    const an = ctx.createAnalyser()
    an.fftSize = 512
    ctx.createMediaStreamSource(stream).connect(an)
    const buf = new Uint8Array(an.fftSize)
    const t = setInterval(() => (an.getByteTimeDomainData(buf), on(levelOf(buf))), 80)
    return () => (clearInterval(t), void ctx.close().catch(() => {}))
  } catch {
    return () => {}
  }
}

// the mic, recording (the permission asked as it opens: a refusal throws); its level as it goes. stop(true): the
// recording, stop(false): dropped (null). Either way the mic is let go; ended: it stopped (stop, or maxMs reached)
export async function recordMic(on?: (l: number) => void, maxMs = 120000) {
  const stream = await navigator.mediaDevices.getUserMedia(MIC)
  const off = on ? levels(stream, on) : () => {}
  const release = () => (off(), stream.getTracks().forEach(t => t.stop()))
  let r: MediaRecorder
  try {
    r = new MediaRecorder(stream)
  } catch (e) {
    release()
    throw e
  }
  const chunks: Blob[] = []
  let keep = true
  r.ondataavailable = e => chunks.push(e.data)
  const ended = new Promise<Blob | null>(ok => (r.onstop = () => (release(), ok(keep && chunks.length ? new Blob(chunks, { type: r.mimeType }) : null))))
  const cap = setTimeout(() => r.state !== 'inactive' && r.stop(), maxMs)
  r.start()
  return {
    device: stream.getAudioTracks()[0]?.label,
    ended,
    stop: (k: boolean) => ((keep = k), clearTimeout(cap), r.state !== 'inactive' && r.stop(), ended),
  }
}
