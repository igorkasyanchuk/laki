// Fn's and the talk key's sounds (Settings › Voice › Sounds: shared/types.ts earconsOn, never in Quiet): a rising chime
// as it starts listening, a soft tick as it sends, a low one when the mic fails. Web Audio sines, short and quiet: no
// file to ship, nothing to load
let ctx: AudioContext | undefined
const TONES = { start: [520, 680, 0.14], send: [620, 620, 0.08], error: [330, 260, 0.18] } as const
export function earcon(kind: keyof typeof TONES) {
  try {
    const c = (ctx ??= new AudioContext())
    const [f0, f1, len] = TONES[kind]
    const t = c.currentTime
    const o = c.createOscillator()
    const g = c.createGain()
    o.frequency.setValueAtTime(f0, t)
    o.frequency.linearRampToValueAtTime(f1, t + len)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.015)
    g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    o.connect(g).connect(c.destination)
    o.start(t)
    o.stop(t + len + 0.02)
  } catch {} // no audio device: silent
}
