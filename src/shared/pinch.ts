// Pinch to zoom a web page (a Browsers page, the Preview, an HTML artifact): the page as drawn gets larger around the
// fingers, up to PINCH_MAX, and two fingers move it; its layout and the saved zoom stay. pinchPage runs in the page
// (preload/page.ts' webviews; an artifact's sandboxed frame: PINCH, added by the daemon with ?pinch=1) and only says how
// the view stands; the app scales the frame's own element (renderer/src/pinch.ts). Electron's own pinch zoom
// (setVisualZoomLevelLimits) does nothing for a page inside a window: Chromium hands its pinch to the window's
export type PinchView = { z: number; x: number; y: number } // times as large; its top left, in parts of its width and height (1 - z to 0)
export const PINCH_MAX = 3
// a trackpad's pinch comes as a wheel with ctrlKey. A page that takes it itself (a map) keeps it. The listener is passive
// while nothing is zoomed, so it never holds up a page's scrolling.
// ponytail: not over a frame inside the page (its wheel stays in there)
// Its source is put in a page as it is: ASCII, nothing from outside it. Its answer puts it back at 1 (V82: the capsule's Reset)
export function pinchPage(say: (v: PinchView) => void, max: number) {
  let [z, x, y] = [1, 0, 0]
  let end: ReturnType<typeof setTimeout> | undefined
  const keep = (n: number, z1: number) => Math.min(0, Math.max(1 - z1, n))
  const set = (z1: number, x1: number, y1: number) => {
    const to = [z1, keep(x1, z1), keep(y1, z1)]
    if (to[0] === z && to[1] === x && to[2] === y) return false
    if (z === 1 !== (z1 === 1)) removeEventListener('wheel', wheel), addEventListener('wheel', wheel, { passive: z1 === 1 })
    ;[z, x, y] = to
    say({ z, x, y })
    return true
  }
  const wheel = (e: WheelEvent) => {
    if (e.defaultPrevented) return
    if (e.ctrlKey) {
      if (z > 1 && e.cancelable) e.preventDefault() // the rest of a pinch whose first wasn't stopped can't be: an error in the page's console
      const z1 = Math.min(max, Math.max(1, z * Math.exp(-Math.max(-50, Math.min(50, e.deltaY)) / 100)))
      set(z1, x + (e.clientX / innerWidth) * (z - z1), y + (e.clientY / innerHeight) * (z - z1))
      clearTimeout(end)
      end = setTimeout(() => z < 1.05 && set(1, 0, 0), 200)
    } else if (z > 1 && e.cancelable && set(z, x - e.deltaX / innerWidth, y - e.deltaY / innerHeight)) e.preventDefault() // at its edge the page scrolls
  }
  addEventListener('wheel', wheel, { passive: true })
  say({ z, x, y }) // a new page starts as it is
  return () => void set(1, 0, 0)
}
// hi: the page has it (Artifacts.tsx: one with none, a link's, is drawn as it is)
export const PINCH = `<script>parent !== window && (parent.postMessage({ laki: 'artPinch', hi: true }, '*'), (r => addEventListener('message', e => e.source === parent && e.data && e.data.laki === 'artPinchReset' && r()))((${pinchPage})(v => parent.postMessage({ laki: 'artPinch', z: v.z, x: v.x, y: v.y }, '*'), ${PINCH_MAX})))</script>`
