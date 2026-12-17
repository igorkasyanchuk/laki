// Pictures from other sites in an answer (an agent's in the Reader, Laki AI's and a bot's in their chat): none loads by
// itself, as its address can carry words out (a prompt-injected agent) or tell who looks (a tracking pixel). A box says
// where it's from; a click loads it, and it stays loaded for this window's life. Settings › Security › Load web pictures
// in answers: Always skips the box. They come through the daemon's /img (https only), as an extension's do: the window's
// own CSP lets none in
import { useSyncExternalStore } from 'react'

const told = new Set<() => void>()
const tell = () => told.forEach(f => f())
// L7: how the app window reads a picture from elsewhere (App sets it: the daemon's /img, with the view's key); none: dropped
let via: ((url: string) => string) | undefined
export const imagesVia = (f?: (url: string) => string) => {
  const moved = f?.('') !== via?.('') // the daemon's port or the view's key: pictures on the page ask again
  via = f
  if (moved) queueMicrotask(tell)
}
export const imageVia = (url: string) => via?.(url)

let always = false
const loaded = new Set<string>()
export const picsAlways = (on: boolean) => void (on !== always && ((always = on), queueMicrotask(tell)))
export const picLoad = (url: string) => (loaded.add(url), tell())
export const picOn = (url: string) => always || loaded.has(url)
// where to load it from, '' when it can't be; and whether it may
export const useWebPic = (url: string) => ({ src: useSyncExternalStore(onTold, () => (/^https:/i.test(url) && via?.(url)) || ''), on: useSyncExternalStore(onTold, () => picOn(url)) })
const onTold = (f: () => void) => (told.add(f), () => void told.delete(f))
export const picHost = (url: string) => (URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, '') : '')

// a laki-ui block's pictures (UiBlock: the kit's HTML, cleaned, not in the page yet so nothing has loaded): each from
// elsewhere a box in its place; a click puts the picture back. GitHub's avatars load: the kit makes their addresses
// from a login alone
export function gatePics(root: ParentNode) {
  for (const img of root.querySelectorAll('img')) {
    const src = img.getAttribute('src') ?? ''
    const url = /^data:/i.test(src) ? '' : ((URL.canParse(src, location.href) && new URL(src, location.href).searchParams.get('u')) || src)
    if (!url || picOn(url) || picHost(url) === 'avatars.githubusercontent.com') continue
    const box = document.createElement('button')
    box.type = 'button'
    box.className = 'k-pic-ask'
    box.title = url
    box.textContent = [`Load picture · ${picHost(url)}`, img.alt].filter(Boolean).join(' · ')
    box.addEventListener('click', e => (e.preventDefault(), e.stopPropagation(), picLoad(url), box.replaceWith(img))) // never the card's link under it
    img.replaceWith(box)
  }
}
