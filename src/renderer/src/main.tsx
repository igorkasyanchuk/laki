import type { ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { Boundary } from './ui'
import { holdFrame } from './frameHold'
import { exits } from './motion'
import { slideStart } from './slide'
import { selectWidthStart } from './selectWidth'
import { pwaStart } from './pwa'
import { clockPrefs, weekdayOfApple } from './clock'
import './styles.css'
import './reader.css' // the Reader's and the Usage page's, out of styles.css (first load, in its order)
import './usage.css'
import './artifacts.css' // the Artifacts strip, its big view and Larger (ArtifactsBar), out of styles.css too
import './fonts.css'
import './components.css'
import './looks-base.css' // a look's own rules: looks/<look>.css, as it's set (themes.ts lookCss)
import { lookStart } from './looks.ts'

// a phone's keyboard shrinks only the visual viewport (iOS Safari): the narrow layout fits what's left (--vh), in
// the page's pixels (× scale: a pinch-zoom shrinks the visual viewport too)
const w = new URLSearchParams(location.search).get('window') // main's new-workspace, AI and floating tab windows: the page alone
// E8: when the first sidebar row is painted, as performance's laki-sidebar mark (test:ui prints it; main window only)
if (!w) new MutationObserver((_, o) => document.querySelector('.sidebar .ws') && (o.disconnect(), requestAnimationFrame(() => performance.mark('laki-sidebar')))).observe(document, { childList: true, subtree: true })
exits(document.body) // V7: what floats fades out as it closes
// V17: Refraction's lens (styles.css html.lens): a displacement map 10px deep at each edge of the box (red across x,
// green across y, 0.5 none), so the backdrop there comes from further in; the two maps' sum blurred (T17), so where
// the strips meet at a corner the bend turns round it instead of a seam. #laki-lens-soft: half the depth, softer
// (Frosted's Reader box). Drawn by feImage, never from the backdrop:
// Chromium ignores a map made from what's behind (its SourceAlpha: tainted). Every window has it: a missing one drops
// the menus' blur too
const lensMap = (hi: string, mid: string, y: boolean) => {
  const g = y ? " x2='0' y2='1'" : ''
  const strips = y ? "<rect width='100%' height='10' fill='url(#a)'/><rect y='100%' width='100%' height='10' transform='translate(0 -10)' fill='url(#b)'/>" : "<rect width='10' height='100%' fill='url(#a)'/><rect x='100%' width='10' height='100%' transform='translate(-10)' fill='url(#b)'/>"
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='100%' height='100%'><defs><linearGradient id='a'${g}><stop stop-color='${hi}'/><stop offset='1' stop-color='${mid}'/></linearGradient><linearGradient id='b'${g}><stop stop-color='${mid}'/><stop offset='1' stop-color='#000'/></linearGradient></defs><rect width='100%' height='100%' fill='${mid}'/>${strips}</svg>`)}`
}
// and #laki-goo: Frosted's sliding thumb mid-move (looks/frosted.css): its alpha blurred and cut back to a hard edge
// (a drop it left bridges to it while within a few px, then snaps off), the accent through that, the thumb itself over it
document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="laki-lens" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feImage href="${lensMap('#f00', '#800000', false)}" preserveAspectRatio="none" result="x"/><feImage href="${lensMap('#0f0', '#008000', true)}" preserveAspectRatio="none" result="y"/><feComposite in="x" in2="y" operator="arithmetic" k2="1" k3="1" result="m0"/><feGaussianBlur in="m0" stdDeviation="2.5" edgeMode="duplicate" result="map"/><feDisplacementMap in="SourceGraphic" in2="map" scale="14" xChannelSelector="R" yChannelSelector="G"/></filter>\
<filter id="laki-lens-soft" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feImage href="${lensMap('#f00', '#800000', false)}" preserveAspectRatio="none" result="x"/><feImage href="${lensMap('#0f0', '#008000', true)}" preserveAspectRatio="none" result="y"/><feComposite in="x" in2="y" operator="arithmetic" k2="1" k3="1" result="m0"/><feGaussianBlur in="m0" stdDeviation="4" edgeMode="duplicate" result="map"/><feDisplacementMap in="SourceGraphic" in2="map" scale="7" xChannelSelector="R" yChannelSelector="G"/></filter>\
<filter id="laki-goo" x="-300%" y="-150%" width="700%" height="400%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="3" result="b"/><feComponentTransfer in="b" result="m"><feFuncA type="linear" slope="14" intercept="-5"/></feComponentTransfer><feFlood style="flood-color: var(--accent)"/><feComposite in2="m" operator="in" result="g"/><feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter></svg>`)
slideStart() // the picked segment's fill slides to the next (slide.ts)
selectWidthStart() // Frosted's customizable selects as wide as their widest option (selectWidth.ts)
// overlay scrollbars (macOS's Show scroll bars unless Always; off a Mac and on the phone page none: the thumb always):
// a scroller scrolled has data-scrolling until 900 ms after its last scroll event, one passive listener for all
const sb = (globalThis as { laki?: { scrollbars?: () => Promise<string>; onScrollbars?: (cb: (s: string) => void) => void } }).laki
const setSb = (s: string) => (document.documentElement.dataset.scrollbars = s)
void sb?.scrollbars?.().then(setSb, () => {})
sb?.onScrollbars?.(setSb)
// the Mac's 24-hour time and first weekday (main's sysClock) for text.ts' clock; App.tsx gives Settings' Time over it
const sc = (globalThis as { laki?: { clock?: () => Promise<{ cycle?: string; week?: number }>; onClock?: (cb: (c: { cycle?: string; week?: number }) => void) => void } }).laki
const setClock = (c?: { cycle?: string; week?: number }) => clockPrefs({ sys: c?.cycle, week: weekdayOfApple(c?.week) })
void sc?.clock?.().then(setClock, () => {})
sc?.onClock?.(setClock)
const scrolling = new WeakMap<Element, ReturnType<typeof setTimeout>>()
addEventListener(
  'scroll',
  e => {
    const el = e.target instanceof Element ? e.target : document.scrollingElement
    if (!el || el.classList.contains('xterm-viewport')) return // the terminal's own (xterm measures it once)
    if (!el.hasAttribute('data-scroller')) el.setAttribute('data-scroller', '')
    if (!el.hasAttribute('data-scrolling')) el.setAttribute('data-scrolling', '')
    clearTimeout(scrolling.get(el))
    scrolling.set(el, setTimeout(() => el.removeAttribute('data-scrolling'), 900))
  },
  { capture: true, passive: true },
)
if (!w) void pwaStart() // M4: remote access's page as an app
holdFrame() // U170
// typing: macOS hides the pointer until it moves, but :hover stays where it rests (a resize handle's accent line
// alone, between the sidebar and the terminal): hover lines hide from a key until the mouse moves (styles.css data-typing)
const root = document.documentElement
addEventListener('keydown', () => root.dataset.typing ?? (root.dataset.typing = ''), true)
addEventListener('pointermove', () => root.dataset.typing !== undefined && delete root.dataset.typing, { capture: true, passive: true })
// folds open by a click (a group's head, Earlier, Show more, a ? hint) grow to their height (styles.css html[data-unfold]):
// only then, never as the window first draws
let unfold: ReturnType<typeof setTimeout> | undefined
addEventListener('click', e => (e.target as Element | null)?.closest?.('[aria-expanded], .rd-more, .help-q') && ((root.dataset.unfold = ''), clearTimeout(unfold), (unfold = setTimeout(() => delete root.dataset.unfold, 400))), true)
const vv = window.visualViewport
// T8: the keyboard up (the visual viewport well short of the layout's): it covers the home indicator, so its safe-area
// inset goes (styles.css html[data-kb]), the message box right on the keyboard
vv?.addEventListener('resize', () => (root.style.setProperty('--vh', `${vv.height * vv.scale}px`), root.toggleAttribute('data-kb', innerHeight - vv.height * vv.scale > 120)))

// the default bundled fonts first (Latin, Latin Extended, Cyrillic): a terminal measures its cells and caches its
// glyphs as it opens; the other 10 terminal fonts warm after first paint so startup never blocks on unused families
const MORE = ['Fira Code', 'Cascadia Code', 'Source Code Pro', 'IBM Plex Mono', 'Geist Mono', 'Hack', 'Iosevka', 'Inconsolata', 'Roboto Mono', 'Victor Mono'].flatMap(f => [`13px "${f}"`, `bold 13px "${f}"`])
// E8: each window loads only what it draws (the app window App, a floated one NewWindow.tsx), while the fonts load
// each import awaited on its own: as `w ? import(a).then(…) : import(b).then(…)` the minifier merged the two preloads into
// one, given b's files only, so a floated window never loaded its own chunks' CSS (ai.css: the AI window's thread grew
// past it, no scrolling, no box). test/css.test.ts keeps it so
const page: Promise<ReactNode> = (async () => {
  if (!w) {
    const m = await import('./App')
    return <m.App />
  }
  const m = await import('./NewWindow')
  if (w === 'new') return <m.NewWindow />
  if (w === 'quick') return <m.QuickWindow />
  const { FloatNotices } = await import('./Shown')
  return w === 'ai' ? <><m.AiWindow /><FloatNotices /></> : w === 'bot' ? <><m.BotWindow /><FloatNotices /></> : w === 'tab' ? <><m.TabWindow /><FloatNotices /></> : w === 'sim' ? <><m.SimWindow /><FloatNotices /></> : w === 'panel' ? <><m.PanelWindow /><FloatNotices /></> : null
})()
Promise.all([...['13px "JetBrains Mono"', 'bold 13px "JetBrains Mono"', '13px Inter'].map(f => document.fonts.load(f, 'aĀЖ')), lookStart()])
  .catch(() => {})
  .then(() => page)
  .then(el => {
    if (w === 'new' || w === 'ai') document.title = w === 'new' ? 'New workspace — Laki' : 'Laki AI' // the window's title: a screen share's picker, the Window menu
    createRoot(document.getElementById('root')!).render(<Boundary>{el}</Boundary>) // a throw while drawing: a message and Reload, not a black window
    if (!w) {
      const warm = () => void Promise.all(MORE.map(f => document.fonts.load(f, 'aĀЖ'))).catch(() => {})
      if (typeof requestIdleCallback === 'function') requestIdleCallback(warm, { timeout: 2500 })
      else setTimeout(warm, 1500)
    }
  })
