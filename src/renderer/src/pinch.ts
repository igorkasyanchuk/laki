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
export const pinched = (el: HTMLElement, v: unknown) => void Object.assign(el.style, pinchStyle(v), { transformOrigin: '0 0' })
export const pinchOf = (el: HTMLElement | null) => Number(el?.style.scale) || 1
export const unpinched = (el: HTMLElement) => pinched(el, { z: 1, x: 0, y: 0 })
export function pinchWebview(v: WebviewTag) {
  v.addEventListener('did-navigate', () => unpinched(v)) // a page our script isn't in (a PDF, an error) couldn't say it
  v.addEventListener('ipc-message', e => void (e.channel === 'laki-pinch' && pinched(v, e.args[0])))
}
