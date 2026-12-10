// Two fingers across a row (a trackpad's sideways wheel) or a finger (touch, pen) pull it sideways: past SWIPE_ARM its
// first action is armed (left: Snooze; right: Seen), past SWIPE_ARM2 left its second (Archive); let go and the armed one
// runs, short of them it springs back. One listener on the list (Sidebar's: its workspace rows, data-row ws:…, and Needs
// you's cards and rows, data-swipe-tab), useRowSwipe; the row moves by transform only, from a CSS variable (--swipe),
// no React state a frame. The strip it uncovers names the action, in the existing colors (inline: the first load's CSS
// has no room). A vertical scroll under way never turns into one, and the list's own scrolling stays; a row being
// dragged (ui.tsx useRowDrag's lift: data-lifted) cancels it. Motion: None: off. Every action is in the row's menu too
import { useEffect, useRef } from 'react'

export const SWIPE_LOCK = 10 // px that settle a move's direction (Phone.tsx' drawer's)
export const SWIPE_ARM = 64
export const SWIPE_ARM2 = 160
export const SWIPE_IDLE = 160 // ms with no wheel: the fingers are off
export type SwipeAct = 'left' | 'left2' | 'right'
export type SwipeActs = Partial<Record<SwipeAct, () => void>>
export type Swipe = { dx: number; dy: number; lock?: 'x' | 'y' }
export const SWIPE_SAYS: Record<SwipeAct, string> = { left: 'Snooze', left2: 'Archive', right: 'Seen' }
const COLOR: Record<SwipeAct, string> = { left: 'var(--waiting)', left2: 'var(--error)', right: 'var(--accent)' }

// a move (a wheel's delta, or a finger's from where it went down): its direction settled once SWIPE_LOCK away
export function swipeMove(s: Swipe, x: number, y: number): Swipe {
  const n: Swipe = { ...s, dx: s.dx + x, dy: s.dy + y }
  if (!n.lock && Math.hypot(n.dx, n.dy) >= SWIPE_LOCK) n.lock = Math.abs(n.dx) > Math.abs(n.dy) ? 'x' : 'y'
  return n
}
// what a let-go runs: none for an up-and-down move, during a drag, or short of the row's own actions
export const swipeAct = (s: Swipe, has: SwipeActs, dragging = false): SwipeAct | undefined =>
  dragging || s.lock !== 'x' ? undefined : s.dx <= -SWIPE_ARM2 && has.left2 ? 'left2' : s.dx <= -SWIPE_ARM && has.left ? 'left' : s.dx >= SWIPE_ARM && has.right ? 'right' : undefined
// a detent as the row moves: what a let-go would run changed (an action armed, a second one past it, or back short of
// them): once per crossing, never again while it stays on the same side of a threshold; the strip gives a little
// (useRowSwipe's paint). ponytail: no haptic plays it:
// Electron has no haptic binding, and macOS' NSHapticFeedbackManager plays only for the frontmost app's own process
// (osascript or a helper as laki-speech can't); a native addon would, a new dependency (docs/dev/renderer.md)
export const swipeDetent = (was: SwipeAct | undefined, now: SwipeAct | undefined) => was !== now
// the let-go's spring back: a quick flick's settles at once, a slow one's softly; v: the row's px/ms over its last moves
export const settleMs = (v: number) => Math.round(Math.min(320, Math.max(140, 320 - Math.abs(v) * 120)))
// #26: the row's kick as it crosses one, px for a frame then back: out the way it goes as an action arms or a second
// one passes it, a smaller one back as it lets go of one; 0: no crossing
const RANK: Record<SwipeAct, number> = { left: 1, right: 1, left2: 2 }
export const detentKick = (was: SwipeAct | undefined, now: SwipeAct | undefined, dx: number) =>
  was === now ? 0 : Math.sign(dx) * ((now ? RANK[now] : 0) > (was ? RANK[was] : 0) ? 6 : -3)
// how far the row is drawn: with the finger up to its last action's threshold, then a rubber band (a quarter of the
// rest, 48px at most); not at all toward a side with none
export const swipeShown = (dx: number, has: SwipeActs) => {
  const max = dx < 0 ? (has.left2 ? SWIPE_ARM2 : has.left ? SWIPE_ARM : 0) : has.right ? SWIPE_ARM : 0
  const over = Math.abs(dx) - max
  return !max ? 0 : Math.sign(dx) * (over <= 0 ? Math.abs(dx) : max + Math.min(48, over * 0.24))
}

export function useRowSwipe(ref: { current: HTMLElement | null }, actsOf: (row: HTMLElement) => SwipeActs | undefined, on = true) {
  const of = useRef(actsOf)
  of.current = actsOf
  useEffect(() => {
    const list = ref.current
    if (!list || !on) return
    let s: Swipe | null = null
    let row: HTMLElement | null = null
    let box: DOMRect | undefined // the row's place before it moved: the strip's
    let acts: SwipeActs = {}
    let strip: HTMLDivElement | null = null
    let idle: ReturnType<typeof setTimeout> | undefined
    let vAt = -1e9 // the last vertical wheel's time
    let pid: number | undefined
    let at = { x: 0, y: 0 }
    let ate = false // a finger's swipe: the click its lift makes isn't one
    let armedWas: SwipeAct | undefined // what a let-go ran at the last move: swipeDetent
    let [speed, movedAt, dxWas] = [0, 0, 0] // settleMs': the row's px/ms at its last move, and when
    const track = (t: number) => {
      if (movedAt && t > movedAt) speed = (s!.dx - dxWas) / (t - movedAt)
      ;[movedAt, dxWas] = [t, s!.dx]
    }
    const html = document.documentElement
    const still = () => html.dataset.motion === 'none' || matchMedia('(prefers-reduced-motion: reduce)').matches
    const dragging = () => !!document.querySelector('[data-lifted]')
    const begin = (t: EventTarget | null) => {
      const r = t instanceof Element ? t.closest<HTMLElement>('[data-row^="ws:"], [data-swipe-tab]') : null
      const a = r && list.contains(r) && !dragging() ? of.current(r) : undefined
      if (!r || !a || !Object.values(a).some(Boolean)) return false
      ;[row, acts, box, s, armedWas, speed, movedAt, dxWas] = [r, a, r.getBoundingClientRect(), { dx: 0, dy: 0 }, undefined, 0, 0, 0]
      return true
    }
    const paint = () => {
      const r = row!
      const x = swipeShown(s!.dx, acts)
      if (r.dataset.rowSwipe === undefined) (r.dataset.rowSwipe = ''), (r.style.transition = 'none'), (r.style.transform = 'translateX(var(--swipe))')
      r.style.setProperty('--swipe', `${x}px`)
      const side: SwipeAct | undefined = x < 0 ? (s!.dx <= -SWIPE_ARM2 && acts.left2 ? 'left2' : acts.left ? 'left' : 'left2') : x > 0 ? 'right' : undefined
      if (!side || !box) return strip?.style.setProperty('visibility', 'hidden')
      const armed = swipeAct(s!, acts) === side
      if (!strip) {
        strip = document.createElement('div')
        strip.setAttribute('aria-hidden', 'true')
        Object.assign(strip.style, { position: 'fixed', left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`, display: 'flex', alignItems: 'center', padding: '0 var(--sp-4)', boxSizing: 'border-box', fontSize: 'var(--fs-2)', fontWeight: '600', color: 'var(--fg)', borderRadius: 'var(--r-m)', pointerEvents: 'none', zIndex: 'var(--z-pop)' })
        strip.append(document.createElement('span'))
        document.body.append(strip)
      }
      const w = Math.abs(x)
      Object.assign(strip.style, { visibility: 'visible', justifyContent: x < 0 ? 'flex-end' : 'flex-start', clipPath: x < 0 ? `inset(0 0 0 ${box.width - w}px)` : `inset(0 ${box.width - w}px 0 0)`, background: `color-mix(in srgb, ${COLOR[side]} ${armed ? 34 : 12}%, transparent)`, opacity: armed ? '1' : '0.7' })
      const word = strip.firstElementChild as HTMLElement
      word.textContent = SWIPE_SAYS[side]
      // its detent, seen: the strip's word pops as an action arms (no haptic: swipeDetent's note)
      const now = swipeAct(s!, acts)
      // and the row's kick (detentKick, a rubber band's give over --swipe: translate, not its transform), the word's pill
      // (set as it crosses: the strip and its word are new each swipe)
      if (swipeDetent(armedWas, now)) {
        Object.assign(word.style, now ? { padding: '2px 10px', borderRadius: '999px', background: `color-mix(in srgb, ${COLOR[side]} 40%, transparent)` } : { padding: '', borderRadius: '', background: '' })
        const kick = detentKick(armedWas, now, s!.dx)
        armedWas = now
        if (!still()) {
          r.animate([{ translate: `${kick}px 0` }, { translate: '0 0' }], { duration: 140, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.3)' })
          if (now) word.animate([{ scale: '1' }, { scale: '1.2' }, { scale: '0.96' }, { scale: '1' }], { duration: 220, easing: 'ease-out' })
        }
      }
    }
    const end = (run: boolean) => {
      clearTimeout(idle)
      const a = run && s ? swipeAct(s, acts, dragging()) : undefined
      const r = row
      const act = a && acts[a]
      ate = pid !== undefined && s?.lock === 'x'
      ;[s, row, pid, box] = [null, null, undefined, undefined]
      strip?.remove()
      strip = null
      if (r) {
        r.style.transition = still() ? 'none' : `transform ${settleMs(performance.now() - movedAt < SWIPE_IDLE + 100 ? speed : 0)}ms var(--spring-soft)` // it springs back, as fast as it was let go (a wheel's ends SWIPE_IDLE after its last move)
        r.style.setProperty('--swipe', '0px')
        delete r.dataset.rowSwipe
        setTimeout(() => r.dataset.rowSwipe === undefined && ['transform', 'transition', '--swipe'].forEach(p => r.style.removeProperty(p)), 400)
      }
      act?.()
    }
    const wheel = (e: WheelEvent) => {
      if (html.dataset.motion === 'none') return
      if (!s) {
        if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return void (vAt = e.timeStamp) // up or down: the list's scroll
        if (e.timeStamp - vAt < 300 || !begin(e.target)) return // a scroll under way never becomes a swipe
      }
      s = swipeMove(s!, -e.deltaX, -e.deltaY) // the row follows the fingers
      track(e.timeStamp)
      if (s.lock === 'y' || dragging()) return end(false)
      paint()
      clearTimeout(idle)
      idle = setTimeout(() => end(true), SWIPE_IDLE)
    }
    const down = (e: PointerEvent) => void (e.pointerType !== 'mouse' && !s && html.dataset.motion !== 'none' && begin(e.target) && ((pid = e.pointerId), (at = { x: e.clientX, y: e.clientY })))
    const move = (e: PointerEvent) => {
      if (!s || e.pointerId !== pid) return
      s = swipeMove({ dx: 0, dy: 0, lock: s.lock }, e.clientX - at.x, e.clientY - at.y)
      track(e.timeStamp)
      if (s.lock === 'y' || dragging()) return end(false)
      if (s.lock === 'x') paint()
    }
    const up = (e: PointerEvent) => void (s && e.pointerId === pid && end(e.type === 'pointerup'))
    const click = (e: MouseEvent) => void (ate && ((ate = false), e.stopPropagation(), e.preventDefault()))
    list.addEventListener('click', click, true)
    list.addEventListener('wheel', wheel, { passive: true })
    list.addEventListener('pointerdown', down, { passive: true })
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerup', up, { passive: true })
    window.addEventListener('pointercancel', up, { passive: true })
    return () => {
      end(false)
      list.removeEventListener('click', click, true)
      list.removeEventListener('wheel', wheel)
      list.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [ref, on])
}
