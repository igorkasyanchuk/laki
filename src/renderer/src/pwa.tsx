// M4: remote access's page as an app on a phone (docs/dev/remote.md): only the page remote access serves (https, no app
// bridge). The daemon answers its manifest only at a stable address (Tailscale, My domain): there it registers the
// service worker and offers Add to Home Screen; at a quick tunnel's it says why not. Installed, Notifications turns on
// Web Push for this device (pushSub, over its sealed socket once unlocked: the daemon knows the device by it)
import { useEffect, useState, useSyncExternalStore } from 'react'
import { shareOf } from '../../shared/pwa'
import { api, type Msg, onPins, unb64u } from './api'
import { IconButton } from './ui'

const far = typeof window !== 'undefined' && location.protocol === 'https:' && !(window as { bridge?: unknown }).bridge
const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
let stable: boolean | undefined // the manifest answered
let offer: { prompt: () => Promise<unknown> } | undefined // Android's beforeinstallprompt, kept for Install
const subs = new Set<() => void>()
const tell = () => subs.forEach(f => f())
let seq = 0 // what useSyncExternalStore compares
const store = { on: (f: () => void) => (subs.add(f), () => void subs.delete(f)), now: () => seq }

// a share from another app (shared/pwa.ts shareOf): its prompt kept here, the address at the plain #new at once (App's
// router opens New task with it once the page is unlocked: takeShare)
let shared: string | undefined
export const takeShare = () => [shared, (shared = undefined)][0]
// a new ask while the page is on screen: a short buzz where the phone has one (Android; iOS has no vibrate)
export function buzz() {
  if (!far || document.visibilityState !== 'visible') return
  try {
    navigator.vibrate?.(10)
  } catch {}
}

export async function pwaStart() {
  if (!far) return
  const sh = shareOf(location.href)
  if (sh) (shared = sh.prompt), history.replaceState(history.state, '', sh.to)
  stable = !!(await fetch('/manifest.webmanifest', { cache: 'no-store' }).catch(() => null))?.ok
  // an app's tags only at a stable address: iOS makes a Home Screen app of any page with apple-mobile-web-app-capable
  const add = (tag: string, attrs: Record<string, string>) => document.head.append(Object.assign(document.createElement(tag), attrs))
  if (stable) {
    add('link', { rel: 'manifest', href: '/manifest.webmanifest' })
    add('link', { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' })
    add('meta', { name: 'apple-mobile-web-app-capable', content: 'yes' })
    add('meta', { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' })
    add('meta', { name: 'theme-color', content: '#171412' })
    window.addEventListener('beforeinstallprompt', e => (e.preventDefault(), (offer = e as unknown as typeof offer), seq++, tell()))
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.register('/sw.js').catch(() => {})
      navigator.serviceWorker.addEventListener('message', e => (Array.isArray(e.data?.pinBad) ? pinWarn(e.data.pinBad) : e.data?.type === 'laki-open' && typeof e.data.url === 'string' && window.dispatchEvent(new CustomEvent('laki-open', { detail: e.data.url })))) // #P1: a file asked for that isn't the Mac's; M3: a notification tapped with this page open (App.tsx)
      onPins(pinsGot)
    }
  }
  seq++
  tell()
}

// #P1 (shared/pins.ts): the daemon's list of this page's files, from its sealed socket, to the service worker, which keeps
// them; its answer: a file that isn't what the Mac serves (a warning over everything, the Mac told), or a newer list
// swapped in (an update: this page reloads as it)
function pinsGot(m: Msg) {
  if (typeof m.v !== 'string' || !m.files || typeof m.files !== 'object') return
  void navigator.serviceWorker.ready
    .then(reg => {
      const ch = new MessageChannel()
      ch.port1.onmessage = e => (e.data?.bad?.length ? pinWarn(e.data.bad) : e.data?.swap && e.data.replaced && location.reload())
      reg.active?.postMessage({ pins: { v: m.v, files: m.files } }, [ch.port2])
    })
    .catch(() => {})
}
let warned = false
function pinWarn(bad: string[]) {
  if (warned) return
  warned = true
  const report = (n = 0) => (api.connected ? api.send('pinBad', { bad: bad.slice(0, 5) }) : n < 120 && setTimeout(() => report(n + 1), 1000)) // once the socket is up (2 minutes at most)
  report()
  const box = document.createElement('div')
  box.className = 'pin-warn'
  box.setAttribute('role', 'alertdialog')
  const h = document.createElement('h2')
  h.textContent = 'Stop: this page was changed on the way'
  const p = document.createElement('p')
  p.textContent = `${bad.slice(0, 3).join(', ')} isn't what your Mac serves: something between them (the tunnel's provider) changed it. Laki kept the copy it trusts and told your Mac. Close this page, and use remote access again only once you know why.`
  box.append(h, p)
  document.body.append(box)
}

const push = (o: { sub?: object; off?: true }) => api.call<{ key?: string }>('pushSub', o)
async function notifyOn() {
  if (!('PushManager' in window) || !('serviceWorker' in navigator)) throw new Error('this browser has no web notifications: add Laki to the Home Screen first')
  if ((await Notification.requestPermission()) !== 'granted') throw new Error("notifications are off for Laki in this phone's settings")
  const reg = await navigator.serviceWorker.ready
  const { key = '' } = await push({})
  const s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64u(key) })
  await told(s).catch(async e => (await s.unsubscribe().catch(() => {}), Promise.reject(e))) // the Mac said no: not left on as if it took it
}
// this device's subscription to the Mac: again at each start too, as a device paired anew (or one whose subscription
// the Mac dropped) has none there while the browser still does
const told = (s: PushSubscription) => (j => push({ sub: { endpoint: j.endpoint, p256dh: j.keys?.p256dh, auth: j.keys?.auth } }))(s.toJSON())
const hid = (k: string) => {
  try {
    return localStorage.getItem(`laki.pwa.${k}`) === '1'
  } catch {
    return false
  }
}

// the bar at the sidebar's foot, the remote page only: Add to Home Screen (stable), why not (a quick tunnel), or,
// installed, Notifications. × hides each for good on this phone
export function PwaBar() {
  useSyncExternalStore(store.on, store.now)
  const [said, setSaid] = useState('')
  const [, redraw] = useState(0)
  const [on, setOn] = useState(false)
  // over its socket once open and unlocked, and again as it unlocks or opens anew (a locked page's call is refused)
  useEffect(() => {
    if (!far || !installed()) return
    const again = () => void navigator.serviceWorker?.ready.then(r => r.pushManager.getSubscription()).then(s => s && told(s).then(() => setOn(true))).catch(() => {})
    if (api.connected && !api.locked) again()
    return api.on(m => m.ev === 'open' && again())
  }, [])
  if (!far || stable === undefined) return null
  const kind = installed() ? (on || !('Notification' in window) ? '' : 'notify') : stable ? 'install' : 'unstable'
  if (!kind || hid(kind)) return null
  const off = () => {
    try {
      localStorage.setItem(`laki.pwa.${kind}`, '1')
    } catch {}
    redraw(n => n + 1)
  }
  const ios = /iPhone|iPad/.test(navigator.userAgent)
  return (
    <div className="timer-bar pwa-bar">
      <span className="timer-what">
        {kind === 'unstable'
          ? 'Add to Home Screen works with a stable address (Tailscale or My domain in Settings › Remote access on your Mac)'
          : kind === 'install'
            ? offer
              ? 'Laki as an app on this phone'
              : `Add Laki to your Home Screen: ${ios ? 'Share › Add to Home Screen' : "the browser's menu › Add to Home Screen"}`
            : said || 'Notifications when an agent needs you, with its choices'}
      </span>
      {kind === 'install' && offer && (
        <button type="button" className="btn small" onClick={() => void offer!.prompt().then(() => ((offer = undefined), seq++, tell()))}>
          Install
        </button>
      )}
      {kind === 'notify' && (
        <button type="button" className="btn small" onClick={() => (setSaid('Turning on…'), notifyOn().then(() => (setOn(true), setSaid('')), e => setSaid((e as Error).message)))}>
          Turn on
        </button>
      )}
      <IconButton icon="x" title="Hide it on this phone" onClick={off} />
    </div>
  )
}
