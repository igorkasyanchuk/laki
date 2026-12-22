// The selection slides (styles.css .slid): in the Terminal | Reader switch and the side panel's tabs, the picked item's
// fill or underline is the group's ::before, moved under the new pick with the spring when it changes (a segmented .seg
// group's pick is a solid fill of its own, standing still). One MutationObserver for the window (class and aria changes
// on a group's items, read only there); a group is drawn so only from its first change on, starting where the old pick
// was, so nothing slides as a page first draws or as a group's items come. An item come or gone, a change of its size
// (a tab's new title, Density, the zoom) or the window's puts them back without moving. Motion: Off / Reduce motion: styles.css' catch-all.
// The rail's list too, down it: its fill is the pick's icon's (.rail-icon), not the whole button with its word. In
// Frosted a segmented control's pick, Settings' section and My Desk's tab (V37, desk.css) slide too (looks/frosted.css: a thumb on the spring, a
// moment's stretch as it travels: data-moving, the rail's and the Reader's switch too); every other look keeps their fills standing still. A project's
// workspace row's pick (.sel) slides in the default look and Frosted, the tab bar's in Frosted (its capsule: the
// default's open tab is an underline in its own color, no fill), drawn as the list's ::before by styles.css and
// looks/frosted.css (its corners the pick's own: --ind-r, --ind-c); every other look draws its own. A tab or
// row come, gone or moved (a drag, another workspace's tabs) puts it back without moving, once rows gliding there
// (useFlip) have landed
import { animateSpring, springStop } from './spring.ts'
import { haptic } from './haptic.ts'
// V70: Conflicts' file tabs, Artifacts' kind chips and the Board's project filter slide in Frosted too (SLIDES_IN)
const FROSTED_ONLY = '.seg, .settings-nav, .desk-tabs, .cf-files, .art-chips, .board-filter'
export const GROUP = `.reader-switch, .sp-tabs, .rail-list, ${FROSTED_ONLY}, .tab-list, .project-ws, .shown-thumbs, .palette-list`
// V56: ⌘K's list: its picked row is in a group of its rows (.palette-group), not a child of the list itself
const pickOf = (g: Element) => g.querySelector(g.matches('.palette-list') ? '.palette-item.sel' : PICKED)
const groupOf = (el: Element) => (el.matches('.palette-item') ? el.closest('.palette-list') : el.parentElement)
const SLIDES_IN = 'frosted' // the look .seg, .settings-nav and .desk-tabs slide in
const LISTS_IN = new Set(['', 'frosted']) // the looks .project-ws slides in (.tab-list: SLIDES_IN's only)
const LISTS = '.tab-list, .project-ws'
const MOVING_MS = 180
const stillNow = () => document.documentElement.dataset.motion === 'none' || matchMedia('(prefers-reduced-motion: reduce)').matches // motion.ts still's (no import: test:fast reads this file)
const moving = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>()
const PICKED = ':scope > :is(.on, .sel, [aria-checked="true"], [aria-pressed="true"], [aria-selected="true"])'
// #26: a slide's time by how far it goes, in its items: 190 ms to the next one, up to 340 ms from 6 away on (a longer
// way, a longer swing); the ::before's translate takes it (--ind-t). Pure: test/units-more.test.ts
export const SLIDE_MS = [190, 340] as const
export const slideMs = (dist: number, unit: number) => Math.round(Math.min(SLIDE_MS[1], Math.max(SLIDE_MS[0], SLIDE_MS[0] + ((dist / Math.max(1, unit) - 1) / 5) * (SLIDE_MS[1] - SLIDE_MS[0]))))
// where its fill is now (mid-slide: on its way, not where it was going), in the group's px; none drawn: the last target
function fillAt(g: HTMLElement, was: number[]) {
  const t = getComputedStyle(g, '::before').translate
  if (!t || t === 'none') return was
  const [x, y = '0'] = t.split(' ')
  return [parseFloat(x) || 0, parseFloat(y) || 0]
}

// the fill's CSS transition under way (translate, on its ::before), if any
const ownTransition = (g: HTMLElement) => g.getAnimations({ subtree: true }).find((a): a is CSSTransition => a instanceof CSSTransition && a.transitionProperty === 'translate' && (a.effect as KeyframeEffect | null)?.pseudoElement === '::before')
// how fast the fill goes now (px/s), mid-transition: where it was a frame ago (its transition stepped back, then on)
function speedOf(g: HTMLElement, now: number[]) {
  const a = ownTransition(g)
  const t = Number(a?.currentTime)
  if (!a || !(t > 16)) return undefined
  a.currentTime = t - 16
  const then = fillAt(g, now)
  a.currentTime = t
  return now.map((x, i) => ((x - then[i]) * 1000) / 16)
}

// the pick's rect as it lands: one growing in (a new tab's v-tab, a scale from its left edge; a new row's v-row) or
// popping (v-sel) is read with its CSS animations' scale and moves held off (an !important wins over an animation), else
// the fill went to where it was mid-way and stayed there, a new tab's sticking out of its left by a fifth
const MOVES = ['scale', 'translate', 'rotate', 'transform']
function landed(t: HTMLElement) {
  if (!t.getAnimations().some(x => x instanceof CSSAnimation)) return t.getBoundingClientRect()
  const was = t.getAttribute('style')
  for (const p of MOVES) t.style.setProperty(p, 'none', 'important')
  const r = t.getBoundingClientRect()
  if (was === null) t.removeAttribute('style')
  else t.setAttribute('style', was)
  return r
}

const targetOf = (g: HTMLElement, el: Element) => ((g.matches('.rail-list') && el.querySelector<HTMLElement>(':scope > .rail-icon')) || el) as HTMLElement
// where the fill goes for a pick: x, y, width and height in the group's own px. Rects are on screen, zoomed (Settings'
// zoom: its text size, Pages size, ⌘+), and the px set are zoomed again inside it: back to its own px, else the fill
// lands short of the pick by that much. Its size from layout and its place from its center: a pressed button is scaled
// down (styles.css :active) as the click picks it
function boxOf(g: HTMLElement, t: HTMLElement) {
  const a = g.getBoundingClientRect()
  const b = landed(t)
  const z = a.width / g.offsetWidth || 1
  return [(b.left + b.width / 2 - a.left) / z - t.offsetWidth / 2 - g.clientLeft + g.scrollLeft, (b.top + b.height / 2 - a.top) / z - t.offsetHeight / 2 - g.clientTop + g.scrollTop, t.offsetWidth, t.offsetHeight]
}
const VARS = ['--ind-x', '--ind-y', '--ind-w', '--ind-h']

function place(g: HTMLElement, el: Element | null | undefined, still: boolean) {
  if (!el) return g.classList.remove('slid')
  const t = targetOf(g, el)
  const box = boxOf(g, t)
  const target = [g.style.getPropertyValue('--ind-x'), g.style.getPropertyValue('--ind-y')].map(v => parseFloat(v) || 0)
  const was = still ? target : fillAt(g, target) // a click while it slides: on from where it is, no jump back
  // V8: and at its speed (spring.ts): retargeted mid-way, a spring takes over from the CSS transition (whose new one
  // would start from rest: a hiccup); a click with the fill at rest keeps the transition (--spring)
  const retarget = !still && !stillNow() && Math.hypot(was[0] - target[0], was[1] - target[1]) > 0.5
  const vel = retarget ? speedOf(g, was) : undefined
  if (still) springStop(g, 'translate', '::before')
  if (still) g.setAttribute('data-still', '')
  VARS.forEach((v, i) => g.style.setProperty(v, `${box[i]}px`))
  if (g.matches(LISTS)) (cs => (g.style.setProperty('--ind-r', cs.borderRadius), g.style.setProperty('--ind-c', cs.getPropertyValue('corner-top-left-shape') || 'round')))(getComputedStyle(t)) // a pill's fill a pill: a squircle's corners stuck out of it
  if (still) void g.offsetWidth, g.removeAttribute('data-still') // drawn there at once, then free to move
  else {
    const [dx, dy] = [parseFloat(g.style.getPropertyValue('--ind-x')) - was[0], parseFloat(g.style.getPropertyValue('--ind-y')) - was[1]]
    g.style.setProperty('--ind-t', `${slideMs(Math.hypot(dx, dy), Math.abs(dx) >= Math.abs(dy) ? t.offsetWidth : t.offsetHeight)}ms`)
    if (retarget) {
      ownTransition(g)?.cancel() // the one the new place just started
      animateSpring(g, 'translate', { pseudo: '::before', from: was, to: [was[0] + dx, was[1] + dy], velocity: vel })
    }
  }
  if (!still && !stillNow() && g.matches('.seg, .settings-nav, .desk-tabs, .tab-list, .rail-list, .reader-switch')) {
    // where it was from where it goes (Frosted's drop left behind as it moves: looks/frosted.css f-drip)
    g.style.setProperty('--ind-dx', `${was[0] - parseFloat(g.style.getPropertyValue('--ind-x'))}px`)
    g.style.setProperty('--ind-dy', `${was[1] - parseFloat(g.style.getPropertyValue('--ind-y'))}px`)
    clearTimeout(moving.get(g))
    if (g.hasAttribute('data-moving')) g.removeAttribute('data-moving'), void g.offsetWidth // retargeted mid-way: its drop starts again from here
    g.setAttribute('data-moving', '')
    moving.set(g, setTimeout(() => g.removeAttribute('data-moving'), MOVING_MS))
  }
}

// a look that fills the side panel's pick its own way (looks/): its fill is the mark, an underline sliding over it
// would be a second one, so that group doesn't slide. Read as the look ends it: the transition skipped, else the new
// pick reads as it was a frame ago. The default's pick has none (an underline). ponytail:
// a sibling not under the mouse as the look's plain button (one under it may show its hover)
const bg = (e: HTMLElement) => {
  const t = e.style.transition
  e.style.transition = 'none'
  const cs = getComputedStyle(e)
  const v = { color: cs.backgroundColor, image: cs.backgroundImage }
  e.style.transition = t
  return { ...v, none: v.image === 'none' && (v.color === 'transparent' || /[,/]\s*0\)$/.test(v.color)), key: `${v.color} ${v.image}` }
}
function filled(g: HTMLElement, pick: Element | null) {
  if (g.matches('.tab-list')) return document.documentElement.dataset.look !== SLIDES_IN
  if (g.matches(LISTS)) return !LISTS_IN.has(document.documentElement.dataset.look ?? '') || !!g.closest('.sidebar[data-style="cards"]') // a card's border is its pick
  if (g.matches(FROSTED_ONLY)) return document.documentElement.dataset.look !== SLIDES_IN // its own fill elsewhere
  if (!(pick instanceof HTMLElement) || g.matches('.reader-switch, .rail-list, .shown-thumbs, .palette-list')) return false // a shown file's ring (shown.css) is its slide's;  the Reader switch's slide is a fill itself; the rail's pick is styles.css' or Frosted's (looks/frosted.css: its fill slides too)
  const plain = [...g.children].find((c): c is HTMLElement => c !== pick && c instanceof HTMLElement && c.tagName === pick.tagName && !c.matches(':hover'))
  const p = bg(pick)
  return !p.none && (!plain || bg(plain).key !== p.key) // a fill of its own, not the one every button has
}

// a group's size changed (an item came or went, Density, the zoom), or only its items' (SidePanel's tabs losing their
// words): its fill put back under the pick, without moving
export const slideAgain = (g: HTMLElement): void => {
  if (!g.isConnected || !g.classList.contains('slid')) return
  // rows gliding to their new place (useFlip's animate(), not a look's CSS animation): placed once they've landed
  const gliding = g.getAnimations({ subtree: true }).filter(a => !(a instanceof CSSAnimation) && !(a instanceof CSSTransition) && a.effect?.getComputedTiming().iterations !== Infinity)
  if (gliding.length) return void Promise.allSettled(gliding.map(a => a.finished)).then(() => slideAgain(g))
  place(g, pickOf(g), true)
}

export function slideStart() {
  // V12: another choice of a segmented control picked: the trackpad taps (haptic.ts, its own gap); the one on: none
  addEventListener('click', e => (e.target as Element | null)?.closest?.(`.seg > :not(${PICKED.replace(':scope > :is(', '').slice(0, -1)})`) && haptic('alignment'), true)
  // a group's size and its items' own: a tab whose title got shorter (the bar as wide as before) kept a fill over the +,
  // and one before the pick moved it from under its fill
  const sizes = new WeakMap<Element, string>() // its first report is its size as observed: not a change (the first slide plays)
  const ro = new ResizeObserver(es => {
    const seen = new Set<HTMLElement>()
    for (const e of es) {
      const was = sizes.get(e.target)
      sizes.set(e.target, `${e.contentRect.width}x${e.contentRect.height}`)
      const g = (e.target.classList.contains('slid') ? e.target : e.target.parentElement) as HTMLElement | null
      if (g && was !== undefined && was !== sizes.get(e.target)) seen.add(g)
    }
    // the pick made just now sized its tabs anew (its ×): its slide goes there already, on it goes
    for (const g of seen) if (off(g)) slideAgain(g)
  })
  const off = (g: HTMLElement) => (p => !p || boxOf(g, targetOf(g, p)).some((n, i) => Math.abs(n - parseFloat(g.style.getPropertyValue(VARS[i]))) > 0.5))(pickOf(g))
  const watch = (g: HTMLElement) => !g.matches('.palette-list') && [...g.children].forEach(c => ro.observe(c)) // ⌘K's rows are all one height
  const items = new MutationObserver(ms => new Set(ms.map(m => ((m.target as HTMLElement).closest('.palette-list') ?? m.target) as HTMLElement)).forEach(g => (slideAgain(g), watch(g)))) // an item came or went: the others moved (⌘K's filter: its pick gone, the pill too)
  new MutationObserver(ms => {
    const seen = new Set<HTMLElement>()
    for (const m of ms) {
      const g = groupOf(m.target as Element)
      if (!g || !(g instanceof HTMLElement) || !g.classList.length || seen.has(g) || !g.matches(GROUP)) continue
      seen.add(g)
      if (filled(g, pickOf(g))) {
        g.classList.remove('slid') // a look that fills it (one switched to as it showed, too)
        continue
      }
      if (!g.classList.contains('slid')) {
        // its first change: from the one that was picked (its old attribute said so)
        const was = ms.find(x => groupOf(x.target as Element) === g && /(^|\s)(on|sel)(\s|$)|true/.test(x.oldValue ?? '') && !(x.target as Element).matches(PICKED.replace(':scope > ', '')))
        if (!was) continue
        place(g, was.target as Element, true)
        g.classList.add('slid')
        ro.observe(g) // ponytail: never unobserved; a group gone is dropped with its element
        items.observe(g, { childList: true, subtree: g.matches('.palette-list') })
        watch(g)
      }
      place(g, pickOf(g), false) // after React's commit already: the new pick is there
    }
  }).observe(document.body, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['class', 'aria-checked', 'aria-pressed', 'aria-selected'] })
  let resizeRaf = 0
  addEventListener('resize', () => (resizeRaf ||= requestAnimationFrame(() => ((resizeRaf = 0), document.querySelectorAll<HTMLElement>('.slid').forEach(slideAgain))))) // an item's width with the group's the same, batched to one frame
  // another look: the tab bar's and the rows' fill back to the look's own where it draws one (filled)
  new MutationObserver(() => document.querySelectorAll<HTMLElement>('.tab-list.slid, .project-ws.slid').forEach(g => filled(g, null) && g.classList.remove('slid'))).observe(document.documentElement, { attributes: true, attributeFilter: ['data-look'] })
}
