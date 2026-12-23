// A web page's pinch zoom (shared/pinch.ts says it from inside the page): its frame's element scaled, in its box
import type { WebviewTag } from 'electron'
import { PINCH_MAX, type PinchView } from '../../shared/pinch.ts'

// what the page says, held to what it may be: it can't leave its box or shrink in it
export function pinchStyle(v: unknown) {
  const p = (v ?? {}) as Partial<PinchView>
  if (![p.z, p.x, p.y].every(n => typeof n === 'number' && Number.isFinite(n))) return undefined
  const z = Math.min(PINCH_MAX, Math.max(1, p.z!))
  const at = (n: number) => `${Math.round(Math.min(0, Math.max(1 - z, n)) * 1e5) / 1e3 + 0}%`
  return z === 1 ? { scale: '', translate: '' } : { scale: String(z), translate: `${at(p.x!)} ${at(p.y!)}` }
}
export const pinched = (el: HTMLElement, v: unknown) => (Object.assign(el.style, pinchStyle(v), { transformOrigin: '0 0' }), capsule(el))
// V82: how large it is, a capsule over its box's corner; a click puts it back. The page is told too: its own zoom would
// come back with the next pinch. A plain element beside the frame: webviews are made by hand, and it goes with the frame
export const pinchSays = (z: number) => (z > 1.004 ? `${z.toFixed(1)}×` : '')
const caps = new WeakMap<HTMLElement, { button: HTMLButtonElement; gone: MutationObserver }>()
function capsule(el: HTMLElement) {
  const says = pinchSays(pinchOf(el))
  const had = caps.get(el)
  const box = el.parentElement
  if (!says || !box) return void (had && (had.button.remove(), had.gone.disconnect(), caps.delete(el)))
  const button = had?.button ?? document.createElement('button')
  if (!had) {
    button.type = 'button'
    button.className = 'pinch-cap'
    button.dataset.tip = 'Back to its own size'
    button.onclick = () => {
      if ('send' in el) try { void (el as WebviewTag).send('laki-pinch-reset') } catch { /* not attached: the style below is all there is */ }
      else (el as HTMLIFrameElement).contentWindow?.postMessage({ laki: 'artPinchReset' }, '*')
      unpinched(el)
    }
    const gone = new MutationObserver(() => el.parentElement !== box && (button.remove(), gone.disconnect(), caps.delete(el)))
    gone.observe(box, { childList: true })
    caps.set(el, { button, gone })
    box.append(button)
  }
  button.textContent = `${says} ✕`
  button.ariaLabel = `Zoomed ${says}: back to its own size`
}
export const pinchOf = (el: HTMLElement | null) => Number(el?.style.scale) || 1
export const unpinched = (el: HTMLElement) => pinched(el, { z: 1, x: 0, y: 0 })
export function pinchWebview(v: WebviewTag) {
  v.addEventListener('did-navigate', () => unpinched(v)) // a page our script isn't in (a PDF, an error) couldn't say it
  v.addEventListener('ipc-message', e => void (e.channel === 'laki-pinch' && pinched(v, e.args[0])))
}
