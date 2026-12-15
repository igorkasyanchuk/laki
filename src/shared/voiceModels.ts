// Settings › Voice's speech-to-text models on OpenRouter, the first the default, each with OpenRouter's pricing as of
// PRICED (types.ts voicePrice and voicePerMinute say it: by the second or the hour of audio, or by the token). The page
// shows these till OpenRouter's own list loads (voice.ts voiceModels), and the daemon counts a recording's cost by them then
import { VOICE_MODEL } from './types.ts'
export const PRICED = '11 Nov 2026'
export type Pricing = { prompt: number; completion?: number }
export const VOICE_MODELS: [id: string, says: string, pricing: Pricing][] = [
  [VOICE_MODEL, 'MAI-Transcribe 2 · Microsoft: 60 languages, mixed in one sentence too', { prompt: 0.1 }],
  ['openai/whisper-large-v3-turbo', 'Whisper Large v3 Turbo · about 100 languages, fast and cheap', { prompt: 0.012 }],
  ['nvidia/parakeet-tdt-0.6b-v3', 'Parakeet TDT v3 · NVIDIA: 25 European languages', { prompt: 0.06 }],
  ['openai/gpt-4o-transcribe', 'GPT-4o Transcribe · OpenAI', { prompt: 2.5e-6, completion: 1e-5 }],
  ['openai/gpt-4o-mini-transcribe', 'GPT-4o mini Transcribe · OpenAI', { prompt: 1.25e-6, completion: 5e-6 }],
  ['elevenlabs/scribe-v2', 'Scribe v2 · ElevenLabs', { prompt: 0.22 }],
  ['deepgram/nova-3', 'Nova-3 · Deepgram', { prompt: 0.26 }],
  ['google/gemini-3.5-transcribe', 'Gemini 3.5 Transcribe · Google', { prompt: 2e-6, completion: 1.2e-5 }],
  ['mistralai/voxtral-mini-transcribe', 'Voxtral Mini Transcribe · Mistral', { prompt: 0.18 }],
]

// B5: a recording's length, read off it (the daemon's, from base64): a WAV's by its header, a voice note's (ogg, Opus) by its last page's position
// ponytail: another format: 0, not known
export function audioMs(b64: string): number {
  const b = Buffer.from(b64, 'base64')
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WAVE') {
    // its chunks, in any order and with others between (macOS's and ffmpeg's have some); a piped one's sizes say nothing (all ones)
    let rate = 0
    for (let at = 12; at + 8 <= b.length; ) {
      const id = b.toString('latin1', at, at + 4)
      const size = b.readUInt32LE(at + 4)
      at += 8
      if (id === 'fmt ' && at + 12 <= b.length) rate = b.readUInt32LE(at + 8)
      if (id === 'data') return rate > 0 ? Math.round((Math.min(size, b.length - at) / rate) * 1000) : 0
      at += size + (size % 2)
    }
    return 0
  }
  const at = b.lastIndexOf('OggS')
  return at >= 0 && at + 14 <= b.length ? Math.max(0, Math.min(36e5, Math.round(Number(b.readBigInt64LE(at + 6)) / 48))) : 0
}
