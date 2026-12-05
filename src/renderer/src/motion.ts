// V7: the motion layer's parts CSS can't do alone (styles.css' V7 rules do the rest). Off under Settings › Appearance ›
// Motion: Off (html[data-motion='none']) and the system's Reduce motion.
const reducedMotion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null
export const still = () => document.documentElement.dataset.motion === 'none' || !!reducedMotion?.matches

// a sidebar row or a tab that's new since the window drew its first view: it grows in once. One that comes back as you
// switch workspaces or unfold a project was seen already (every id in the first view counts as seen)
// (born: when each new one was first drawn; it keeps its class through the renders of its animation, 400 ms)
const seen = new Set<string>()
const born = new Map<string, number>()
let settled = false
export function settle(ids: Iterable<string>) {
  if (settled) return
  for (const id of ids) seen.add(id)
  settled = true
}
export function fresh(id: string | undefined): boolean {
  if (!id || !settled || still()) return false
  const now = performance.now()
  if (!seen.has(id)) seen.add(id), born.set(id, now)
  const at = born.get(id)
  if (at === undefined) return false
  if (now - at < 400) return true
  born.delete(id)
  return false
}

// a workspace's PR merged while its row is drawn: one light sweep across it (Sidebar's .ws-sweep, styles.css, 700 ms).
// A row's first state is only noted (not on load, not for one merged already); none under Motion: None or Reduce motion
const prWas = new Map<string, string>()
const swept = new Map<string, number>()
export function sweepNow(id: string, state: string | undefined): boolean {
  const was = prWas.get(id)
  const now = performance.now()
  prWas.set(id, state ?? '')
  if (state === 'MERGED' && was !== undefined && was !== 'MERGED' && !still()) swept.set(id, now)
  const at = swept.get(id)
  if (at === undefined) return false
  if (now - at < 700) return true
  swept.delete(id)
  return false
}

// what floats (a menu, a dialog, ⌘K, a tooltip, a toast) leaves in 120 ms: React has removed it; an inert copy goes back
// where it was, plays .leaving's animation, then goes. Only these roots, all position: fixed, so the copy takes no room
// in the layout (the side panel is in the flow: it only comes in)
const LEAVES = '.menu-backdrop, .menu, .overlay, .tip, .toast'
const OUT_MS = 120
// a menu closed while it still grows (ui.tsx growFrom: its growAt, growMs): back from the size it got to (its scale that
// far between the control's and its own), in that share of OUT_MS (40 ms at least), not a jump to full size first;
// grown (98% and on), or a time it can't read: the whole way back, as ever
type Frame = { transformOrigin?: string; scale?: string; clipPath?: string }
export function growBack(start: Frame, end: Frame, at: number, ms: number, now = performance.now()): { frames: Frame[]; duration: number } {
  const p = ms > 0 && Number.isFinite(at) ? Math.min(1, Math.max(0, (now - at) / ms)) : 1
  if (p >= 0.98) return { frames: [end, start], duration: OUT_MS }
  const [sx = 1, sy = sx] = String(start.scale ?? '1').split(' ').map(Number)
  const mid = (a: number) => Math.round((a + (1 - a) * p) * 1000) / 1000
  return { frames: [{ ...end, scale: `${mid(sx)} ${mid(sy)}` }, start], duration: Math.max(40, Math.round(OUT_MS * p)) }
}
export function exits(root: Node) {
  new MutationObserver(recs => {
    if (still()) return
    for (const r of recs)
      for (const n of r.removedNodes) {
        if (!(n instanceof HTMLElement) || n.classList.contains('leaving') || !n.matches(LEAVES) || !r.target.isConnected) continue
        const g = n.cloneNode(true) as HTMLElement
        // no view-transition name in the copy: a menu item that a page grows from is named morph (ui.tsx morph) as the menu
        // goes, and a second morph in the page's new state aborts its transition (Chromium: "duplicate view-transition-name")
        for (const e of [g, ...g.querySelectorAll<HTMLElement>('[style*="view-transition-name"]')]) e.style.viewTransitionName = ''
        g.classList.add('leaving')
        // a menu that grew out of its control (ui.tsx growFrom): back into it, the same frames backwards
        const grew = g.matches('.menu[data-grow]') ? g : g.querySelector<HTMLElement>('.menu[data-grow]')
        if (grew?.animate) {
          try {
            const [start, end] = JSON.parse(grew.dataset.grow!) as Frame[]
            const back = growBack(start, end, Number(grew.dataset.growAt), Number(grew.dataset.growMs))
            grew.animate(back.frames as Keyframe[], { duration: back.duration, easing: 'ease-in', fill: 'forwards' })
          } catch {} // a frame it can't read: the plain fade
        }
        g.inert = true
        g.setAttribute('aria-hidden', 'true')
        g.removeAttribute('id')
        const at = r.nextSibling?.parentNode === r.target ? r.nextSibling : null
        r.target.insertBefore(g, at)
        setTimeout(() => g.remove(), OUT_MS + 30) // not animationend: a window in the background pauses animations
      }
  }).observe(root, { childList: true, subtree: true })
}

// another app in front (App's away, html.away): the endless animations (spinners, lines, a look's effects) stop where
// they are, one that starts meanwhile too, and go on as Laki comes back. One that ends (a row, a page, a card coming in)
// plays out: a CSS pause of every animation left it at its first frame, unseen yet there to click and type in (a filter
// closed, a page opened while the window wasn't the key one). ponytail: one paused and played here no longer follows
// CSS' animation-play-state (.sidebar[data-away]'s): it runs behind a rail page until it's drawn again
const held = new Set<Animation>()
const hold = () => {
  for (const a of document.getAnimations()) if (a.playState === 'running' && a.effect?.getComputedTiming().iterations === Infinity) (a.pause(), held.add(a))
}
export function away(on: boolean) {
  document.documentElement.classList.toggle('away', on)
  if (on) return void (hold(), document.addEventListener('animationstart', hold, true))
  document.removeEventListener('animationstart', hold, true)
  for (const a of held) if (a.playState === 'paused') a.play() // one that's gone since is idle: left so
  held.clear()
}

// view transitions' names (ui.tsx cardMorph): each element named is kept, so the next one clears what an earlier left
// (a second click before the first finished) and the end clears them all
type Named = { style: { viewTransitionName: string; viewTransitionClass?: string } }
export function namer() {
  const named = new Set<Named>()
  return {
    name(el: Named | null | undefined, n: string, cls = '') {
      if (!el) return
      el.style.viewTransitionName = n
      el.style.viewTransitionClass = cls
      named.add(el)
    },
    clear() {
      for (const el of named) (el.style.viewTransitionName = ''), (el.style.viewTransitionClass = '')
      named.clear()
    },
    get size() {
      return named.size
    },
  }
}

// whether something may move now (ui.tsx Num): not under Reduce motion or Motion: Off, nor with the window away
export const moving = () => !still() && !document.documentElement.classList.contains('away')

// whether a view transition may run (ui.tsx' morph, themes.ts' paintTheme): the API there, a window that draws, not
// under Reduce motion, Motion: Off or ui-smoke. Here, not in themes.ts: its table stays out of ui.tsx' first load
export const morphOk = () => typeof document.startViewTransition === 'function' && !document.hidden && document.hasFocus() && !('smoke' in document.documentElement.dataset) && !still()
