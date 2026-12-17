// Frosted's selects are customizable (looks/frosted.css: appearance: base-select, the menus' glass list), and one of
// those is as wide as its picked option, not its widest as a native one is: one as wide as its words (width: auto)
// would change width with each pick. So each such select gets its widest option's width as --sel-w (the CSS' min
// width, capped at its box's room), measured as its options change: one rule for every select, no list of the ones
// to leave native. One sized by its CSS (a set width, a stretch) is left alone: it's wider or narrower than its own
// words. Only where base-select is (Chromium 135+) and only in Frosted, the one look that makes them customizable
const OK = typeof CSS !== 'undefined' && !!CSS.supports?.('appearance', 'base-select')
let seen = new WeakMap<HTMLSelectElement, string>() // its options' labels, as last measured
let ctx: CanvasRenderingContext2D | null | undefined
let queued = false
let last = 0

function measure(s: HTMLSelectElement) {
  const labels = Array.from(s.options, o => o.label)
  const key = labels.join('\n')
  if (seen.get(s) === key || !s.offsetWidth) return // the same, or not laid out (hidden): measured once it shows
  ctx ??= document.createElement('canvas').getContext('2d')
  if (!ctx) return
  const st = getComputedStyle(s)
  ctx.font = `${st.fontStyle} ${st.fontWeight} ${st.fontSize} ${st.fontFamily}`
  const w = (t: string) => ctx!.measureText(t).width
  const pad = parseFloat(st.paddingLeft) + parseFloat(st.paddingRight) + parseFloat(st.borderLeftWidth) + parseFloat(st.borderRightWidth)
  const had = parseFloat(s.style.getPropertyValue('--sel-w')) || 0
  // as wide as its words now (the picked one's, or the widest's once set): width: auto; else its CSS sizes it
  // (or the widest's: still native, Frosted's file not in yet)
  const widest = Math.max(0, ...labels.map(w))
  const own = [w(s.selectedOptions[0]?.label ?? '') + pad, widest + pad].some(x => Math.abs(s.offsetWidth - x) <= 6) || (had > 0 && Math.abs(s.offsetWidth - had) <= 1)
  seen.set(s, key)
  if (!own) return void (had && (s.style.removeProperty('--sel-w'), s.removeAttribute('data-own-w')))
  // width: auto: its box takes that width too (frosted.css); one that fills its column (100%) and is that wide by chance
  // still grows with it
  if (!had) s.toggleAttribute('data-own-w', s.computedStyleMap?.().get('width')?.toString() === 'auto')
  s.style.setProperty('--sel-w', `${Math.ceil(widest + pad + 2)}px`)
}
function scan() {
  queued = false
  last = performance.now()
  if (document.documentElement.dataset.look !== 'frosted') return
  for (const s of document.querySelectorAll<HTMLSelectElement>('select:not([multiple], [size])')) measure(s)
}
// before the next paint (a new select never shows at its picked width first); ponytail: at most every 100 ms while
// the page changes a lot (the Reader streaming), so a select added then may show its picked width for a frame or two
const soon = () => {
  if (queued) return
  queued = true
  const wait = 100 - (performance.now() - last)
  if (wait > 0) setTimeout(() => requestAnimationFrame(scan), wait)
  else requestAnimationFrame(scan)
}
// main.tsx's: a page's selects as they're added or changed; the look, the type size or the theme changed: all again
export function selectWidthStart() {
  if (!OK) return
  new MutationObserver(soon).observe(document.body, { childList: true, subtree: true })
  new MutationObserver(() => ((seen = new WeakMap()), soon())).observe(document.documentElement, { attributes: true })
  soon()
}
