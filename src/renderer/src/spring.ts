// V8: a spring that keeps its speed. springKeyframes samples a damped spring (scripts/spring.ts' math, with a start
// velocity) at 60 fps until it settles, 600 ms at most; animateSpring plays it with the Web Animations API, and one that
// interrupts another on the same element and property goes on from where that one is, at its speed: no hiccup as a
// slide is retargeted or a swipe lets go. Motion: None or Reduce motion: nothing plays (the style's own value stands)
export type Spring = { stiffness?: number; damping?: number; mass?: number }
export const SPRING = { stiffness: 256, damping: 17.6, mass: 1 } // ω 16, ζ 0.55: styles.css' --spring
export const SPRING_SOFT = { stiffness: 484, damping: 44, mass: 1 } // ω 22, ζ 1: --spring-soft
export const SPRING_MAX = 600
const FRAME = 1000 / 60

// where it is (x) and how fast it goes (v, units/s) t seconds in, from `from` toward `to` at v0 units/s
export function springAt(from: number, to: number, v0: number, s: Spring, t: number): [number, number] {
  const { stiffness: k, damping: c, mass: m } = { ...SPRING, ...s }
  const w = Math.sqrt(k / m), z = c / (2 * Math.sqrt(k * m)), d = from - to
  if (z < 1) {
    const wd = w * Math.sqrt(1 - z * z), e = Math.exp(-z * w * t), b = (v0 + z * w * d) / wd
    const [cos, sin] = [Math.cos(wd * t), Math.sin(wd * t)]
    return [to + e * (d * cos + b * sin), e * ((b * wd - z * w * d) * cos - (d * wd + z * w * b) * sin)]
  }
  if (z === 1) {
    const e = Math.exp(-w * t), b = v0 + w * d
    return [to + e * (d + b * t), e * (b - w * (d + b * t))]
  }
  const r1 = -w * (z - Math.sqrt(z * z - 1)), r2 = -w * (z + Math.sqrt(z * z - 1))
  const c2 = (v0 - r1 * d) / (r2 - r1), c1 = d - c2
  return [to + c1 * Math.exp(r1 * t) + c2 * Math.exp(r2 * t), c1 * r1 * Math.exp(r1 * t) + c2 * r2 * Math.exp(r2 * t)]
}

// its frames at 60 fps, the last exactly `to`: until it's within a thousandth of the way and nearly still, or SPRING_MAX
export function springKeyframes(o: { from: number; to: number; velocity?: number } & Spring) {
  const v0 = o.velocity ?? 0, w = Math.sqrt((o.stiffness ?? SPRING.stiffness) / (o.mass ?? SPRING.mass))
  const tol = Math.max(Math.abs(o.from - o.to), Math.abs(v0) / w, 1e-3) / 1000
  const frames = [o.from]
  for (let ms = FRAME; ms < SPRING_MAX; ms += FRAME) {
    const [x, v] = springAt(o.from, o.to, v0, o, ms / 1000)
    if (Math.abs(x - o.to) < tol && Math.abs(v) < tol * w) break
    frames.push(x)
  }
  frames.push(o.to)
  return { frames, duration: Math.round((frames.length - 1) * FRAME) }
}

type Live = { a: Animation; from: number[]; to: number[]; v: number[]; s: Spring }
const live = new WeakMap<Element, Map<string, Live>>()
export const springStill = () => document.documentElement.dataset.motion === 'none' || matchMedia('(prefers-reduced-motion: reduce)').matches
// a spring on el's prop (several numbers: a translate's x and y), in unit; one still running there is taken over from
// where it is and its speed (velocity: the caller's own, units/s, else 0). Cancelled with springStop
export function animateSpring(el: Element, prop: string, o: { from: number[]; to: number[]; velocity?: number[]; unit?: string; pseudo?: string } & Spring) {
  const key = `${o.pseudo ?? ''}|${prop}`
  const mine = live.get(el) ?? new Map<string, Live>()
  live.set(el, mine)
  const was = mine.get(key)
  let [from, v] = [o.from, o.velocity ?? o.from.map(() => 0)]
  if (was?.a.playState === 'running') {
    // V17: the animation's own clock (a paused, slowed or late-started one isn't the wall's)
    const ct = Number(was.a.currentTime)
    const t = Number.isFinite(ct) && ct > 0 ? ct / 1000 : 0
    const now = was.from.map((f, i) => springAt(f, was.to[i], was.v[i], was.s, t))
    ;[from, v] = [now.map(p => p[0]), now.map(p => p[1])]
  }
  was?.a.cancel()
  mine.delete(key)
  if (springStill()) return undefined
  const s: Spring = { stiffness: o.stiffness, damping: o.damping, mass: o.mass }
  const ks = from.map((f, i) => springKeyframes({ ...SPRING, ...strip(s), from: f, to: o.to[i], velocity: v[i] }))
  const n = Math.max(...ks.map(k => k.frames.length))
  const frames = Array.from({ length: n }, (_, j) => ({ [prop]: ks.map(k => `${k.frames[Math.min(j, k.frames.length - 1)]}${o.unit ?? 'px'}`).join(' ') }))
  const a = el.animate(frames, { duration: Math.round((n - 1) * FRAME), easing: 'linear', pseudoElement: o.pseudo })
  const it: Live = { a, from, to: o.to, v, s: { ...SPRING, ...strip(s) } }
  mine.set(key, it)
  a.onfinish = a.oncancel = () => void (mine.get(key) === it && mine.delete(key))
  return a
}
export const springStop = (el: Element, prop: string, pseudo?: string) => live.get(el)?.get(`${pseudo ?? ''}|${prop}`)?.a.cancel()
const strip = (s: Spring) => Object.fromEntries(Object.entries(s).filter(([, x]) => x !== undefined)) as Spring
