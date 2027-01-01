// A brainstorm with long files nearly stuck the app: every DOM change restyled every element in the window (90 ms a
// change). A :has() on a frame that styles a * (or a :not()) under it, beside a :has() Blink can't follow by class
// (:only-child, :nth-child, :disabled: BlockNote's, Mantine's, ours), does that. BlockNote's suggested edits' rules
// are left out by src/renderer/postcss.config.mjs; ours never style a * under a :has().
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import postcss from 'postcss'

// styles.css' rules only a lazy page uses, in a file it imports: they load with it, out of the first load (npm run size)
// E22: every other style sheet of the renderer's (top level), found, not listed: a new one is checked as it lands. The
// core ones are named where each test takes them (styles.css, fonts.css, components.css, looks-base.css, plans.css,
// workflows.css, floater.css: a test leaves one out where its own rule differs, said there)
const CORE = ['styles.css', 'fonts.css', 'components.css', 'looks-base.css', 'plans.css', 'workflows.css', 'floater.css']
const PAGES = readdirSync(new URL('../src/renderer/src/', import.meta.url)).filter(f => f.endsWith('.css') && !CORE.includes(f)).sort()

// looks-base.css and every look's own file (looks/<look>.css: themes.ts lookCss)
const LOOKS = ['looks-base.css', ...readdirSync(new URL('../src/renderer/src/looks/', import.meta.url)).map(f => `looks/${f}`)]
test("BlockNote's suggested edits left out; its slash menu and what's grouped with them stay", async () => {
  const file: string = '../src/renderer/postcss.config.mjs' // a string: no types for it
  const { default: config } = await import(file)
  const css = '.a,.bn-suggestion-node>.b{color:red}.bn-suggestion-node:has(.x)>*{color:blue}.bn-suggestion-mark--delete{color:gray}.bn-block-content:not(.bn-suggestion-node *) .p:has(.q){color:green}.bn-suggestion-menu-item{color:pink}'
  const out = (await postcss(config.plugins).process(css, { from: undefined })).css
  assert.equal(out, '.a{color:red}.bn-block-content .p:has(.q){color:green}.bn-suggestion-menu-item{color:pink}')
})

test('no * or :not() under a :has() in our stylesheets', () => {
  const under = /:has\((?:[^()]|\([^()]*\))*\)\)?[^,{]*?[ >~+]\s*(\*|:not\()/ // ponytail: commas inside :is() split too, harmless here
  for (const f of ['styles.css', 'fonts.css', 'components.css', ...LOOKS, 'plans.css', 'workflows.css', 'floater.css', ...PAGES]) {
    const css = readFileSync(new URL(`../src/renderer/src/${f}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    for (const sel of css.match(/[^{};]+(?=\{)/g) ?? []) for (const s of sel.split(',')) assert.ok(!under.test(s), `${f}: ${s.trim()}`)
  }
  // the two that did it would be caught
  assert.ok(under.test(".app[data-dz~='chrome'] .main:has(> .settings-page) > :not(.settings-page"))
  assert.ok(under.test('.page-body:has(.bn-container) :is(.notes-side > *'))
})

// E8: :has() on the document's root: each change anywhere weighs every element again
test('no :has() on :root or html in our stylesheets', () => {
  const dir = new URL('../src/renderer/src/', import.meta.url)
  const root = /(?:^|[\s,>+~(])(?::root|html)(?:[.#[][^\s:,{]*)*:has\(/
  const files = readdirSync(dir, { recursive: true }).map(String).filter(f => f.endsWith('.css'))
  assert.ok(files.length > 20)
  for (const f of files) for (const sel of readFileSync(new URL(f, dir), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').match(/[^{};]+(?=\{)/g) ?? []) assert.ok(!root.test(sel), `${f}: ${sel.trim()}: start at .app, or mark the frame`)
  for (const bad of [':root:has(.app.electron:not(.full)) .x', 'html:has(dialog)', ".a, html.mac:has(.b)", ':root[data-x]:has(.y)']) assert.ok(root.test(bad), bad)
  for (const ok of ['.app:has(.x) .y', ':root[data-look] .x:has(.y)']) assert.ok(!root.test(ok), ok)
})

// a pseudo-element inherits its element's drag and, last in tree order, drags over its no-drag buttons: Grain's ::after
// made the rail's buttons a window drag in Electron (no click, no pointer)
test('no pseudo-element is a drag region', () => {
  const css = readFileSync(new URL('../src/renderer/src/styles.css', import.meta.url), 'utf8')
  assert.match(css, /^::before, ::after \{ -webkit-app-region: none; \}$/m)
})

// B1: the type scale. A size in px is one of --fs-1…5; its own only under 10px (badges) or over 22px (display numbers);
// em, rem, inherit, a setting's variable and a calc() are relative to something else
test('every font-size is a step of the type scale', () => {
  for (const f of ['styles.css', 'fonts.css', 'components.css', ...LOOKS, 'plans.css', 'workflows.css', ...PAGES]) {
    const css = readFileSync(new URL(`../src/renderer/src/${f}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    for (const [, v] of css.matchAll(/font-size:\s*([^;}]+)/g)) {
      const px = /^(\d+(?:\.\d+)?)px( !important)?$/.exec(v.trim())
      assert.ok(!px || +px[1] < 10 || +px[1] > 22, `${f}: font-size: ${v.trim()} (use var(--fs-1…5))`)
    }
  }
})

// themes.ts gateRules: a rule only for another look or motion than <html>'s gets a selector nothing has
test("a look's or motion's rules are told apart by their selectors", async () => {
  const { selectorsOf, gateOf } = await import('../src/renderer/src/themes.ts')
  assert.deepEqual(selectorsOf('a, :is(.b, .c) d, [x="1,2"] e'), ['a', ':is(.b, .c) d', '[x="1,2"] e'])
  assert.deepEqual(gateOf('[data-look="aqua"] :is(.menu, .modal)'), { attr: 'look', values: ['aqua'] })
  assert.deepEqual(gateOf('html[data-look="aqua"] .tab, [data-look="neon"] .tab'), { attr: 'look', values: ['aqua', 'neon'] })
  assert.deepEqual(gateOf('html[data-motion="high"] .menu'), { attr: 'motion', values: ['high'] })
  assert.deepEqual(gateOf(':where([data-look="aqua"]) button, :where([data-look="aqua"]) select'), { attr: 'look', values: ['aqua'] })
  assert.equal(gateOf(':where([data-look="aqua"], .x) button'), undefined) // not only for it
  assert.equal(gateOf('[data-look="aqua"] .tab, .tab'), undefined) // one of them for every look
  assert.equal(gateOf('html:not(.theme-font)[data-look] .tab'), undefined)
  assert.equal(gateOf('[data-look="aqua"] .tab, html[data-motion="high"] .tab'), undefined)
})

// V2: styles.css on the design tokens (its :root): space (--sp-*: a raw px only 0, a 1px hairline or a layout-sized 20px
// and up), corners (--r-*), elevation (--lift-*: no raw black drop shadow; rings, insets and glows of a color stay),
// stacking (--z-*: a raw z-index only within a part, under 10), type (a font: shorthand's size a --fs-* step, display
// sizes over 22px aside; no font-size under 11px). looks.css follows later
test("V2: styles.css' spacing, corners, shadows, stacking and type are tokens", () => {
  const css = ['styles.css', ...PAGES].map(f => readFileSync(new URL(`../src/renderer/src/${f}`, import.meta.url), 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^:root \{[\s\S]*?\n\}/, '')
  const inner = (v: string) => { let s = v; for (let i = 0; i < 4; i++) s = s.replace(/\b(calc|clamp|min|max|env|var)\([^()]*\)/g, ''); return s }
  const bad: string[] = []
  for (const [, p, v] of css.matchAll(/(?<![-\w])(gap|row-gap|column-gap|padding(?:-[a-z-]+)?)\s*:\s*([^;}]+)/g))
    for (const [, n] of inner(v).matchAll(/(?<![\w.-])(\d+(?:\.\d+)?)px/g)) if (+n !== 1 && +n < 20) bad.push(`${p}: ${v.trim()}`)
  for (const [, v] of css.matchAll(/(?<![-\w])border(?:-[a-z]+)*-radius\s*:\s*([^;}]+)/g)) if (/\d+(\.\d+)?px/.test(inner(v))) bad.push(`border-radius: ${v.trim()}`)
  for (const [, v] of css.matchAll(/(?<![-\w])box-shadow\s*:\s*([^;}]+)/g))
    for (const part of v.split(/,(?![^(]*\))/)) if (/^\s*-?[\d.]+(px)?\s+[1-9][\d.]*px\s+[\d.]+px(\s+-?[\d.]+px)?\s+(rgba\(0,\s*0,\s*0|rgb\(0 0 0|color-mix\(in srgb, #000)/.test(part)) bad.push(`box-shadow: ${part.trim()}`)
  for (const [, v] of css.matchAll(/(?<![-\w])z-index\s*:\s*(-?\d+)\s*[;}!]/g)) if (+v > 9) bad.push(`z-index: ${v}`)
  for (const [, v] of css.matchAll(/(?<![-\w])font\s*:\s*([^;}]+)/g)) for (const [, n] of v.matchAll(/(?<![\w./-])(\d+(?:\.\d+)?)px(?!\s*\))/g)) if (+n <= 22 && !new RegExp(`/${n}px`).test(v)) bad.push(`font: ${v.trim()}`)
  for (const [, n] of css.matchAll(/(?<![-\w])font-size\s*:\s*(\d+(?:\.\d+)?)px/g)) if (+n < 11) bad.push(`font-size: ${n}px`)
  for (const [, w] of css.matchAll(/(?<![-\w])font-weight\s*:\s*(\d+)/g)) if (!['400', '600', '700'].includes(w)) bad.push(`font-weight: ${w}`)
  assert.deepEqual(bad, [])
})

// V6: the other style sheets' corners are tokens too (0, 50% and the pill allowed); looks/ keeps each look's own shapes
test("V6: no raw border-radius outside the looks' files", () => {
  const bad: string[] = []
  for (const f of ['styles', 'components', 'plans', 'workflows', 'floater', 'ship']) {
    const css = readFileSync(new URL(`../src/renderer/src/${f}.css`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^:root \{[\s\S]*?\n\}/m, '')
    const inner = (v: string) => { let s = v; for (let i = 0; i < 4; i++) s = s.replace(/\b(calc|clamp|min|max|var)\([^()]*\)/g, ''); return s }
    for (const [, v] of css.matchAll(/(?<![\w])-?-?(?:bn-)?border(?:-[a-z]+)*-radius\s*:\s*([^;}]+)/g)) if (/\d+(\.\d+)?(px|rem|em)/.test(inner(v)) && !/^999px$/.test(v.trim())) bad.push(`${f}.css: ${v.trim()}`)
  }
  assert.deepEqual(bad, [])
})

// concentric corners (styles.css --r-out, --pad, --r-in): what sits at a container's edge inside takes --r-in, not a
// raw radius token, so it follows the container's own and its padding (Square: square through --rs)
test('concentric corners: the inner pieces of capsules, menus, ⌘K, dialogs and Needs you cards take --r-in', () => {
  const css = ['styles', 'ship'].map(f => readFileSync(new URL(`../src/renderer/src/${f}.css`, import.meta.url), 'utf8')).join('\n') // ship.css: the Ship sheet's, out of the first load
  for (const sel of ['.menu-item', '.palette-item', '.actions.capsule .ib', '.reader-switch.capsule button', '.ship-check', '.need-opts button, .need-acts button', '.status .sb-group > button']) {
    const rule = css.split('\n').find(l => l.startsWith(`${sel} {`))
    assert.ok(rule, `a rule for ${sel}`)
    assert.match(rule!, /border-radius: var\(--r-in\);/, sel)
  }
  assert.match(css, /--r-in: max\(var\(--r-xs\), calc\(var\(--r-out\) - var\(--pad\)\)\)/)
})

// Density scales space and control heights only: type, hairlines and corners stay
test('no rule multiplies a type size (--fs-*) by --density', () => {
  for (const f of ['styles.css', 'components.css', ...LOOKS, 'plans.css', ...PAGES]) {
    const css = readFileSync(new URL(`../src/renderer/src/${f}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    for (const decl of css.split(/[;{}]/)) assert.ok(!(/var\(--fs-\d/.test(decl) && /--density/.test(decl)), `${f}: ${decl.trim()}`)
  }
})

// the arrow over controls (--cur-act with Pointing hand over buttons off, macOS's habit): with no hand to say a thing is clickable, each control that sets
// it has a :hover of its own, an element's base one (button:hover), or a reason it needs none
const NO_HOVER: Record<string, string> = {
  '.sim-screen img': "the simulator's screen: a click is a tap on it",
  'input.color-pick': "a native color well: macOS's own look",
  ".cal-when > input[type='datetime-local']": "a native date field: macOS's own look",
  '.sp-viewed input': 'a native checkbox',
  '.ach-toast': 'a toast that fades by itself; a click opens Achievements',
  '.cmap': "a picture's map: the pointer's position is what's picked",
}
test('every control with the arrow (--cur-act) has a hover state', () => {
  const split = (sel: string) => {
    const out: string[] = []
    let depth = 0, cur = ''
    for (const c of sel) {
      if (c === '(') depth++
      if (c === ')') depth--
      if (c === ',' && !depth) out.push(cur.trim()), (cur = '')
      else cur += c
    }
    return [...out, cur.trim()].filter(Boolean)
  }
  const sels: string[] = []
  const acts: string[] = []
  for (const f of ['styles.css', 'components.css', 'plans.css', ...PAGES]) {
    const root = postcss.parse(readFileSync(new URL(`../src/renderer/src/${f}`, import.meta.url), 'utf8'))
    root.walkRules(r => {
      const parts = split(r.selector)
      sels.push(...parts)
      if (r.nodes.some(n => n.type === 'decl' && n.prop === 'cursor' && n.value.includes('--cur-act'))) acts.push(...parts)
    })
  }
  const hovers = sels.filter(s => s.includes(':hover')).flatMap(h => (m => (m ? split(m[1]).map(x => `${x}:hover${m[2]}`) : [h]))(/^:is\((.*)\):hover(.*)$/.exec(h)))
  const tagHover = (s: string) => (t => !!t && hovers.some(h => h === `${t}:hover` || h.startsWith(`${t}:hover`) || h.startsWith(`${t}:not(`)))(/(?:^|[\s>+~])([a-z]+)(?:[.[:][^\s>+~]*)?$/.exec(s)?.[1])
  const missing = acts.filter(s => !s.includes(':hover') && !NO_HOVER[s] && !hovers.some(h => h.includes(`${s}:hover`) || h.includes(`${s}:is(:hover`) || h.includes(`${s}:not(`) && h.includes(':hover')) && !tagHover(s))
  assert.deepEqual(missing, [])
})

// iOS Safari inflates text in landscape unless the root says not to; the prefixed one is the one it reads
test('the root rule keeps text at its size on a phone (text-size-adjust, both forms)', () => {
  const css = readFileSync(new URL('../src/renderer/src/styles.css', import.meta.url), 'utf8')
  const root = /^:root \{([^}]*)\}/m.exec(css)?.[1] ?? ''
  assert.match(root, /(^|\s)-webkit-text-size-adjust: 100%;/)
  assert.match(root, /(^|\s)text-size-adjust: 100%;/)
})

test("the Review tab's file head: its secondary buttons quiet by opacity, never display (their room stays, Tab reaches them)", () => {
  const root = postcss.parse(readFileSync(new URL('../src/renderer/src/review.css', import.meta.url), 'utf8'))
  const decls = (sel: string) => {
    const out: Record<string, string> = {}
    root.walkRules(r => {
      if (r.parent?.type === 'atrule') return // the touch screen's swap (⋯) is its own
      if (r.selectors.includes(sel)) r.walkDecls(d => void (out[d.prop] = d.value))
    })
    return out
  }
  const rest = decls('.fr-file-acts')
  assert.equal(rest.opacity, '0')
  assert.equal(rest['pointer-events'], 'none')
  assert.notEqual(rest.display, 'none')
  assert.match(rest.transition ?? '', /var\(--t-[a-z]+\)/, 'its fade on the motion tokens')
  const shown = decls('.fr-file-acts[data-show]')
  assert.equal(shown.opacity, '1')
  assert.equal(shown.display, undefined)
  // shown on the row's hover and keyboard focus
  let lit = false
  root.walkRules(r => void (r.selectors.some(s => /\.sp-row:is\(:hover, :focus-within\) \.fr-file-acts/.test(s)) && (lit = true)))
  assert.ok(lit, 'on :hover and :focus-within')
})

test("a Needs you card's morph (::view-transition-*(*.need)) runs on the motion tokens, no raw durations", () => {
  const root = postcss.parse(readFileSync(new URL('../src/renderer/src/styles.css', import.meta.url), 'utf8'))
  let n = 0
  root.walkRules(r => {
    if (!r.selectors.some(s => s.includes('(*.need)'))) return
    n++
    r.walkDecls(/^animation-(duration|timing-function)$/, d => {
      assert.doesNotMatch(d.value, /\d+m?s\b(?![^(]*\))/, `${d.prop}: ${d.value}`)
      assert.match(d.value, /var\(--(t-|spring)/, `${d.prop} on a token: ${d.value}`)
    })
  })
  assert.ok(n >= 2, 'the group and its snapshots')
})

test('a lifted drag (.lift) is drawn from tokens: its shadow, fill and stacking; Motion: None and Reduce motion keep only the shadow', () => {
  const css = readFileSync(new URL('../src/renderer/src/styles.css', import.meta.url), 'utf8')
  const rule = /^\.lift \{([^}]*)\}/m.exec(css)?.[1] ?? ''
  assert.match(rule, /box-shadow: var\(--lift-3\);/)
  assert.match(rule, /background: var\(--panel\);/)
  assert.match(rule, /z-index: var\(--z-drag\);/)
  assert.doesNotMatch(rule, /#[0-9a-f]{3,8}\b|rgba?\(|\d+px/i, 'no raw colors or sizes')
  assert.match(css, /html\[data-motion='none'\] \.lift \{ transform: none; \}/)
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.lift \{ transform: none; \} \}/)
  assert.match(css, /\[data-lifted\] \{ visibility: hidden; \}/, 'the item a gap of its height, not gone')
})

// as `w ? import('./NewWindow').then(…) : import('./App').then(…)` the minifier merged the two preloads into one with
// App's files only: a floated window (the AI window) never loaded its own chunks' CSS, ai.css (its thread past the window)
test("main.tsx awaits each window's import on its own: each preloads its own CSS", () => {
  const src = readFileSync(new URL('../src/renderer/src/main.tsx', import.meta.url), 'utf8')
  assert.match(src, /= await import\('\.\/App'\)/)
  assert.match(src, /= await import\('\.\/NewWindow'\)/)
  assert.doesNotMatch(src, /[?:]\s*import\('\.\/(App|NewWindow)'\)/, 'no import of either in a ternary')
})

// V2: Frosted's traffic-light room (the list's head up past the lights, the list and the rail under their row) is the
// left side's: with the sidebar on the right the lights are over the main card, so none of it applies there
test("frosted: the traffic lights' .side-head, .sidebar and .rail room leaves out .side-right", () => {
  const f = readFileSync(new URL('../src/renderer/src/looks/frosted.css', import.meta.url), 'utf8')
  const rules = f.split('\n').filter(l => /var\(--lights-h\)/.test(l) && /(\.side-head|\.sidebar|\.rail) \{/.test(l))
  assert.ok(rules.length >= 3, rules.join('\n'))
  for (const r of rules) assert.match(r, /\.side-right/, r)
})


// V4: the screen's cards and the Inbox (ask.html, standalone): the theme's colors for a diff's lines, a well token for
// boxes and buttons (no black mixed in: muddy in a light theme), a neutral light-mode drop
test('ask.html: diff colors and wells from the theme, no hardcoded ones past its defaults', () => {
  const f = readFileSync(new URL('../src/renderer/ask.html', import.meta.url), 'utf8')
  const rules = f.split('\n').filter(l => !/^\s*:root \{ --bg:/.test(l)).join('\n')
  assert.doesNotMatch(rules, /#9ece6a|#f7768e|#000 22%|rgb\(20 20 40/)
  assert.match(f, /\.diff \.a \{ color: var\(--done\)/)
  assert.match(f, /:root\[data-light\] \{ --well:/)
  assert.match(f, /:is\(button\.opt, [^)]*\.inbox-filter[^)]*\) \{ corner-shape: squircle/)
})

// V10 (V21's): a label trimmed to its capitals (text-box: trim-both cap alphabetic) gives the trim back as padding, so it
// keeps its height: each such rule sets padding-block too, but a :where() one (a display, the trim alone) whose
// padding is the next rule's; the tags, keys' caps, Review's counts and the Reader's tool pill among them
test('text-box trim: every trimmed label gives it back as padding', () => {
  const files = ['styles.css', 'review.css', 'reader.css'].map(f => readFileSync(new URL(`../src/renderer/src/${f}`, import.meta.url), 'utf8').replace(/\/\*[^]*?\*\//g, ''))
  const rules = files.flatMap(f => [...f.matchAll(/([^{};]+)\{([^{}]*text-box: trim-both cap alphabetic[^{}]*)\}/g)].map(m => ({ sel: m[1].trim(), body: m[2] })))
  for (const r of rules) if (!r.sel.startsWith(':where(')) assert.match(r.body, /padding-block: calc\(/, r.sel)
  const sels = rules.map(r => r.sel).join(' | ')
  for (const s of ['.tag', ':is(.help, .palette-foot, .tip-keys) kbd', '.fr-counts', '.rd-tool-pill']) assert.ok(sels.includes(s), s)
})

// V6: the bleed takes back from the list as much as it gives the main card's children, so no terminal under a page or
// the Reader resizes as it comes and goes; glass off for Reduce transparency
test('frosted bleed: the list gives back what the main card insets, its glass off for Reduce transparency', () => {
  const css = readFileSync(new URL('../src/renderer/src/looks/frosted.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const rule = (sel: string) => new RegExp(`${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`).exec(css)?.[1] ?? ''
  const at = "[data-look='frosted'] .app[data-dz][data-bleed]"
  assert.match(rule(`${at} .sidebar`), /margin-right: calc\(-1 \* var\(--side-w\) - var\(--f-gap\)\)/)
  assert.match(rule(`${at} .main > :not(.settings-page)`), /margin-inline-start: calc\(var\(--side-w\) \+ var\(--f-gap\)\)/)
  assert.match(rule(`${at} .main > .settings-page`), /padding-inline-start: calc\(\(var\(--side-w\) \+ var\(--f-gap\)\) \/ var\(--zoomed, 1\)\)/) // Settings and Help are zoomed whole, the list isn't
  assert.match(css, /prefers-reduced-transparency: reduce\) \{ \[data-look='frosted'\] \.app\[data-dz\]\[data-bleed\] \.sidebar \{ background: linear-gradient\(var\(--side\) 0 0\), var\(--bg\);[^}]*backdrop-filter: none/) // solid under a gradient theme's see-through --side too
})

// V18: in the background (html.away) the floating glass settles: more opaque, a softer shadow; never its place or size,
// and only where its glass is on (not under Reduce transparency or more contrast)
test('frosted away: the bleed list and the Reader capsule settle, their geometry kept', () => {
  const css = readFileSync(new URL('../src/renderer/src/looks/frosted.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const block = /@media \(prefers-reduced-transparency: no-preference\) and \(prefers-contrast: no-preference\) \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? ''
  const side = /html\.away\[data-look='frosted'\] \.app\[data-dz\]\[data-bleed\] \.sidebar \{([^}]*)\}/.exec(block)?.[1] ?? ''
  const cap = /html\.away:not\(\.opaque, \.glass-full\)\[data-look='frosted'\] \.composer\.capsule \{([^}]*)\}/.exec(block)?.[1] ?? ''
  assert.match(side, /background: color-mix\(in oklch, var\(--side\) 84%, transparent\)/)
  assert.match(side, /box-shadow: [^;]*var\(--lift-1\)/)
  assert.match(cap, /box-shadow: [^;]*var\(--lift-1\)/)
  for (const r of [side, cap]) assert.doesNotMatch(r, /(^|;)\s*(margin|width|height|inset|top|left|padding)[\w-]*\s*:/, 'no geometry')
})

// V39: the line over the Reader's box and a bot's live strip are the composer's own first row: one surface, one blur
test('V39: the strips in a composer have no glass of their own; one that waits lights its top rim', () => {
  const read = (f: string) => readFileSync(new URL(`../src/renderer/src/${f}`, import.meta.url), 'utf8')
  for (const [f, sel] of [['reader.css', '.rd-pulse'], ['bots.css', '.bot-live']])
    postcss.parse(read(f)).walkRules(r => r.selector === sel && r.walkDecls(d => assert.ok(!/^(backdrop-filter|box-shadow)$/.test(d.prop) && !(d.prop === 'background' && d.value !== 'none'), `${sel} { ${d.prop}: ${d.value} }: the composer's glass is its`)))
  assert.match(read('styles.css'), /\.composer > :is\(\.rd-pulse, \.bot-live\)\[data-tone='waiting'\]::before \{[^}]*var\(--waiting\)/)
  assert.match(read('Reader.tsx'), /<form className="rd-box composer capsule"[\s\S]{0,400}\{tab\.status === 'idle' && pulse/)
  assert.match(read('Bots.tsx'), /<Composer ref=\{(?:lift|boxRef)\}[^\n]*\n\s*<BotLiveStrip /)
})

const sheet = (f: string) => readFileSync(new URL(`../src/renderer/src/${f}`, import.meta.url), 'utf8')
test('V46: Motion: High gives a dialog, a menu and a toast no entry of their own (the @starting-style rules do); V45: the cards at a click spring', () => {
  const bad: string[] = []
  for (const f of ['styles.css', 'components.css', ...LOOKS])
    postcss.parse(sheet(f)).walkRules(r => {
      if (r.selector.includes("data-motion='high'") && /\.(modal|modal-sheet|menu|toast|side-panel|shown-pop)\b(?![-\w])/.test(r.selector)) r.walkDecls(/^animation/, d => void bad.push(`${f}: ${r.selector} { ${d.prop}: ${d.value} }`))
      r.walkDecls(/^animation/, d => void (/\bm-pop\b/.test(d.value) && /sheet/.test(r.selector) && bad.push(`${f}: ${r.selector}`)))
    })
  assert.deepEqual(bad, [])
  for (const [f, c] of [['ask-pop.css', '.ask-pop'], ['review.css', '.sym-pop']]) assert.match(sheet(f), new RegExp(`prefers-reduced-motion: no-preference\\) \\{\\s*html:not\\(\\[data-motion='none'\\]\\) \\${c} \\{ transform-origin: var\\(--ox, 50%\\) var\\(--oy, 100%\\);[^}]*scale 160ms var\\(--spring\\)`))
})
test("V47, V49, V51: Frosted's board cards move and keep their lit edge, the corner's cards are glass as a toast, its floats' corners two tokens", () => {
  const board = sheet('board.css')
  assert.match(board, /\[data-look='frosted'\] \.board-card \{ transition: scale [^;]*, translate [^;]*, box-shadow [^;]*; \}/)
  assert.match(board, /@media \(hover: hover\) \{ html\[data-motion='high'\]\[data-look='frosted'\] \.board-card:hover \{ box-shadow: inset 0 1px 0 var\(--f-hi\), var\(--lift-2\); \}/)
  const frosted = sheet('looks/frosted.css')
  for (const m of frosted.match(/:is\([^)]*\.toast\b[^)]*\)[^{]*\{/g) ?? []) assert.ok(m.includes('.shown-pop'), `a glass rule for .toast and not .shown-pop: ${m}`)
  assert.doesNotMatch(sheet('styles.css'), /\.shown-pop \{[^}]*animation/)
  assert.deepEqual(frosted.match(/border-radius:[^;}]*\b(13|16)px[^;}]*/g), null, 'a float’s corner is --f-float-r or --f-menu-r')
  assert.match(frosted, /@supports \(corner-shape: squircle\) \{ \[data-look='frosted'\] \{ --f-float-r: var\(--rs, calc\(16px \* 1\.25\)\)/)
})
test('V44, V50: a quick reply ⌥ sends is tinted; a thought folds as a tool run does, with a hollow dot', () => {
  assert.match(sheet('styles.css'), /\.term-reply\.alt-send \[data-quick\] \{[^}]*var\(--accent\)/)
  assert.match(sheet('styles.css'), /:is\(\.rd-tool, \.rd-thought\)::details-content/)
  assert.match(sheet('looks/frosted.css'), /\.rd-thought::before \{[^}]*border: 1\.5px solid/)
})

// E22: every var(--name) with no fallback in the renderer's style sheets names a property something sets: a rule's
// --name:, or the code's ('--name' in a style or setProperty, a template's `--prefix-${…}`). One that nothing sets is
// an empty value at run time (a color gone, a corner sharp): --text, --font, --purple, --raised, --r-lg were
test('E22: every var(--x) without a fallback is declared somewhere', () => {
  const dir = new URL('../src/renderer/src/', import.meta.url)
  const files = readdirSync(dir, { recursive: true }).map(String)
  const text = (f: string) => readFileSync(new URL(f, dir), 'utf8')
  const css = files.filter(f => f.endsWith('.css')).map(f => [f, text(f).replace(/\/\*[\s\S]*?\*\//g, '')] as const)
  const code = files.filter(f => /\.(tsx?|html)$/.test(f)).map(text)
  const declared = new Set<string>()
  const prefixes: string[] = []
  for (const [, t] of css) for (const [, n] of t.matchAll(/(--[\w-]+)\s*:/g)) declared.add(n)
  for (const t of code) {
    for (const [, n] of t.matchAll(/['"`](--[a-z][\w-]*)['"`]/g)) declared.add(n)
    for (const [, p] of t.matchAll(/`(--[\w-]+-)\$\{/g)) prefixes.push(p)
  }
  const unset = (t: string) => [...t.matchAll(/var\(\s*(--[\w-]+)\s*\)/g)].map(m => m[1]).filter(n => !declared.has(n) && !prefixes.some(p => n.startsWith(p)))
  assert.deepEqual(css.flatMap(([f, t]) => unset(t).map(n => `${f}: ${n}`)), [])
  assert.deepEqual(unset('.x { color: var(--nope); margin: var(--nope-two, 0) }'), ['--nope'], 'one nothing sets is caught; one with a fallback is not')
})

// V67 (V63's guard on the rest): a blur on these pages is only where glass may be: under Reduce transparency off and
// Increase contrast off, and never with Glass full or Opaque (the window's own glass, or none); else a solid fill
test('V67: no backdrop-filter on the pages outside the glass guard', () => {
  const MQ = '@media (prefers-reduced-transparency: no-preference) and (not (prefers-contrast: more))'
  const unguarded = (f: string, raw: string) => {
    const css = raw.replace(/\/\*[\s\S]*?\*\//g, '') // a comment's ; or { is no rule's
    const out: string[] = []
    const stack: string[] = []
    let start = 0
    for (let i = 0; i < css.length; i++) {
      const ch = css[i]
      if (ch === '{') stack.push(css.slice(start, i).trim()), (start = i + 1)
      else if (ch === '}') stack.pop(), (start = i + 1)
      else if (ch === ';') start = i + 1
      else if (css.startsWith('backdrop-filter:', i) && !/^backdrop-filter:\s*none/.test(css.slice(i, i + 30))) {
        const sel = stack.at(-1) ?? ''
        if (!stack.some(p => p.startsWith(MQ)) || !/:not\(\.glass-full, \.opaque\)/.test(sel)) out.push(`${f}: ${sel.slice(0, 80)}`)
      }
    }
    return out
  }
  const files = ['board.css', 'schedules.css', 'plans.css', 'workflows.css', 'bots.css', 'desk.css'] // review.css' notes head: V63's own
  assert.deepEqual(files.flatMap(f => unguarded(f, sheet(f))), [])
  assert.deepEqual(unguarded('x.css', ".a { backdrop-filter: blur(4px); }"), ['x.css: .a'], 'one unguarded is found')
})

// V68: a gallery preview's frame takes the theme's background till its page paints (no white box in dark), white then
test('V68: the gallery frame is the theme till its page paints', () => {
  const css = sheet('artifacts.css')
  assert.match(css, /\.art-gframe \{[^}]*background: var\(--bg\)/)
  assert.match(css, /\.art-gframe\.painted \{ background: #fff; \}/)
  assert.match(readFileSync(new URL('../src/renderer/src/Artifacts.tsx', import.meta.url), 'utf8'), /className="art-gframe" onLoad=\{e => e\.currentTarget\.classList\.add\('painted'\)\}/)
})

// V71: the flat cards beside glass take Frosted's fill, highlight and edge
test('V71: Frosted styles the batch, the shown cards, the extension chips and Ship blocks', () => {
  for (const [f, sel] of [['bots.css', '.bot-batch'], ['reader.css', '.rd-shown'], ['reader.css', '.rd-ext-item'], ['shown.css', '.shown-answer'], ['ship.css', '.ship-check, .ship-split']])
    assert.match(sheet(f), new RegExp(`\\[data-look='frosted'\\] (:is\\()?${sel.replace(/[.()]/g, '\\$&')}\\)? \\{[^}]*var\\(--f-fill\\)[^}]*var\\(--f-hi\\)`), `${f}: ${sel}`)
})

// V72: FullReview's Next pill is solid, with a line for its edge, under Increase contrast and in Opaque
test('V72: the Next file pill is solid with Increase contrast and in Opaque', () => {
  const css = sheet('review.css')
  assert.match(css, /@media \(prefers-contrast: more\) \{ \[data-look='frosted'\] \.app:not\(\.narrow\) \.full-review > \.fr-next \{ background: var\(--panel\); backdrop-filter: none; border: 1px solid var\(--line\); \} \}/)
  assert.match(css, /html\.opaque\[data-look='frosted'\] \.app:not\(\.narrow\) \.full-review > \.fr-next \{ background: var\(--panel\); backdrop-filter: none; border: 1px solid var\(--line\); \}/)
})

// V73: the pointer's light (ui.tsx LIT_FROST) on the empty workspace's cards, My Desk's tiles and Conflicts' cards, each
// with its gradient under the motion and transparency guards
test('V73: the cursor light reaches the start cards, desk tiles and conflict cards', () => {
  const ui = readFileSync(new URL('../src/renderer/src/ui.tsx', import.meta.url), 'utf8')
  const lit = /const LIT_FROST = "([^"]*)"/.exec(ui)?.[1] ?? ''
  for (const [sel, f] of [['.ready-start', 'looks/frosted.css'], ['.desk-tile', 'desk.css'], ['.cf-place', 'conflicts.css']]) {
    assert.ok(lit.includes(sel), `LIT_FROST: ${sel}`)
    assert.match(sheet(f), new RegExp(`prefers-reduced-motion: no-preference\\) and \\(prefers-reduced-transparency: no-preference\\) \\{ html:not\\(\\[data-motion='none'\\]\\)\\[data-look='frosted'\\] ${sel.replace('.', '\\.')}[^{]*\\[data-lit\\] \\{ background-image: radial-gradient`), f)
  }
  assert.match(sheet('desk.css'), /\.desk-size:hover \{/)
})

// V74: the Reader's prompt list is one of the menus in Frosted: in every rule that draws .menu's surface
test('V74: the prompt list has the menus’ surface in Frosted', () => {
  const css = sheet('looks/frosted.css')
  for (const m of css.match(/:is\(\.menu, [^)]*\.toast\b[^)]*\)[^{]*\{/g) ?? []) assert.ok(m.includes('.rd-peek'), `a surface rule for .menu and not .rd-peek: ${m}`)
  assert.match(css, /\[data-look='frosted'\] \.rd-peek \{ --r-out: var\(--f-menu-r\); \}/)
  assert.match(css, /\.rd-peek :is\(li, \.rd-peek-q\) \{ border-color: transparent; border-radius: var\(--r-in\); \}/)
})

// V75: a PDF note's number on any color of a page; Frosted's PDF bar a flat pill, solid under Reduce transparency
test('V75: a PDF mark has a light ring, the PDF bar a surface in Frosted with no blur', () => {
  const css = sheet('pdfView.css')
  assert.match(css, /\.pdf-mark > \.art-n \{[^}]*box-shadow: 0 0 0 2px #fff;/)
  assert.match(css, /\[data-look='frosted'\] \.pdf-bar \{[^}]*border-radius: var\(--r-pill\); background: var\(--f-fill\); \}/)
  assert.match(css, /prefers-reduced-transparency: reduce\) \{ \[data-look='frosted'\] \.pdf-bar \{ background: var\(--panel\); \} \}/)
  assert.doesNotMatch(css, /backdrop-filter/)
})

// V76: the strips over the prompt are inset cards in Frosted: no blur (a terminal is beside them), solid with a line when asked
test('V76: Frosted draws the prompt strips as cards, solid under Reduce transparency and more contrast', () => {
  const css = sheet('looks/frosted.css')
  assert.match(css, /\[data-look='frosted'\] \.queue-strip \{ margin: 0 var\(--sp-3\) var\(--sp-3\); border-top: none; border-radius: var\(--r-l\); background: var\(--f-fill-up\); box-shadow: inset 0 1px 0 var\(--f-hi\)/)
  const solid = "\\.queue-strip \\{ border: 1px solid var\\(--line\\); background: var\\(--side\\); \\}"
  assert.match(css, new RegExp(`@media \\(prefers-reduced-transparency: reduce\\), \\(prefers-contrast: more\\) \\{ \\[data-look='frosted'\\] ${solid} \\}`))
  assert.match(css, new RegExp(`html\\.contrast\\[data-look='frosted'\\] ${solid}`))
  for (const r of css.replace(/\/\*[\s\S]*?\*\//g, '').match(/[^{}]*\.queue-strip[^{}]*\{[^}]*\}/g) ?? []) assert.doesNotMatch(r, /backdrop-filter:/)
})

// V77: with more contrast a pick has a ring in the accent: the row, the tab, ⌘K's item, or the fill that slides under them
test('V77: Frosted rings what is picked under more contrast, in both scopes and nowhere else', () => {
  const css = sheet('looks/frosted.css')
  const ring = 'box-shadow: inset 0 0 0 2px var(--accent);'
  const [cls, media] = [css.slice(css.indexOf('/* V77')).split('@media (prefers-contrast: more) {')[0], css.slice(css.indexOf('/* V77')).split('@media (prefers-contrast: more) {')[1]?.split('\n}')[0] ?? '']
  for (const [at, part] of [["html.contrast[data-look='frosted']", cls], ["html[data-look='frosted']", media]])
    for (const rule of [
      `${at} :is(.ws.sel:not(.ws-picked), :is(.tabbar > .tab-list > .tab, .tabstrip .tab).sel, .palette-item.sel) { ${ring} }`,
      `${at} :is(.project-ws.slid > .ws:not(.ws-picked), .tab-list.slid > .tab, .palette-list.slid .palette-item).sel { box-shadow: none; }`,
      `${at} :is(.project-ws, .tab-list, .palette-list).slid::before { ${ring} }`,
    ]) assert.ok(part.includes(rule), rule)
  assert.equal(css.split(ring).length - 1, 4, 'the ring in those four rules only')
})

// V78: every float in Frosted has the menus' or the dialogs' edge and corners; none gets a blur of its own by it
test('V78: the small floats share the menus’ and dialogs’ edge and corners in Frosted', () => {
  const css = sheet('looks/frosted.css')
  const small = ['.link-peek', '.ws-peek', '.nw-start-pop', '.pi-complete', '.web-pick', '.ach-toast']
  const big = ['.whats-new', '.help-card']
  const rule = (body: string) => css.split('\n').find(l => l.includes(body)) ?? ''
  for (const c of [...small, ...big])
    for (const body of ['{ border: 1px solid var(--f-edge); background: color-mix(in srgb, var(--panel)', '{ --lg-fill: color-mix(in srgb, var(--panel) min(100%, calc(var(--surface-a) + 22%))', '{ --lg-fill: color-mix(in srgb, var(--panel) min(100%, calc(var(--surface-a) + 8%))', '{ box-shadow: inset 0 1px 0 var(--f-hi), var(--f-lift); }', '{ --lit-fill: linear-gradient(var(--panel), var(--panel)); background: var(--lit-fill) padding-box, var(--lg-rim) border-box; box-shadow: var(--gf-lift); }'])
      assert.ok(rule(body).includes(c), `${c}: ${body}`)
  for (const c of small) assert.ok(rule('{ border-radius: var(--f-menu-r); }').includes(c), c)
  for (const c of big) assert.ok(rule('{ border-radius: var(--f-float-r); }').includes(c), c)
  assert.match(css, /\[data-look='frosted'\] \.ai-float, \[data-look='frosted'\] \.ai-float > \.ai-window \{ border-radius: var\(--f-float-r\); \}/)
  for (const l of css.split('\n')) if (/backdrop-filter: (?!none)/.test(l)) for (const c of [...small.filter(x => x !== '.ws-peek'), ...big]) assert.ok(!l.includes(c), `a blur for ${c}: ${l.slice(0, 120)}`)
})

// V79: Frosted draws its checkboxes and radios; each state has a rule, all in the look's own scope and none in forced colors
test('V79: a checkbox and a radio are drawn in Frosted, each state with a rule', () => {
  const css = sheet('looks/frosted.css')
  const from = css.indexOf('@media (forced-colors: none) {')
  const block = css.slice(from, css.indexOf('\n}', from))
  assert.match(block, /appearance: none;[^}]*width: 14px; min-width: 14px; height: 14px;/)
  for (const s of [':checked', ':indeterminate', ':disabled', ':focus-visible']) assert.match(block, new RegExp(`\\[data-look='frosted'\\] input[^{]*${s}[^{]*\\{`), s)
  assert.match(block, /html\.contrast\[data-look='frosted'\] input[^{]*\{ border-width: 1px; \}/)
  assert.match(block, /@media \(prefers-contrast: more\) \{ \[data-look='frosted'\] input[^{]*\{ border-width: 1px; \} \}/)
  for (const l of block.split('\n').slice(1)) assert.ok(l.includes("[data-look='frosted'] input"), `in the look's scope: ${l.slice(0, 80)}`)
  for (const l of block.split('\n').slice(1)) assert.ok(l.includes(':not(.shown-radio'), `never a hidden one: ${l.slice(0, 80)}`)
})

// V80: the Reader's ▲▼ and prompt list one capsule in Frosted, quiet by color, never clipped (its list opens out of it)
test('V80: the Reader prompt buttons are one capsule in Frosted', () => {
  const css = sheet('looks/frosted.css')
  const group = /\[data-look='frosted'\] \.rd-jump \{([^}]*)\}/.exec(css)?.[1] ?? ''
  for (const s of ['background: var(--cap-bg);', 'box-shadow: var(--cap-lift, var(--lift-1));', '--r-out: var(--r-pill);', 'opacity: 1;']) assert.ok(group.includes(s), s)
  assert.doesNotMatch(group, /backdrop-filter|overflow|\d+px/)
  assert.match(css, /\[data-look='frosted'\] \.rd-jump > button \{ border: none; border-radius: var\(--r-in\);[^}]*color: var\(--muted\); \}/)
  assert.match(css, /\.rd-jump > button:is\(:hover, :focus-visible, \.on\) \{[^}]*color: var\(--fg\); \}/)
})

// V81: Usage's tiles and chart are Settings' glass cards in Frosted, with no blur
test('V81: Usage’s tiles and chart take Frosted’s card', () => {
  const css = sheet('usage.css')
  assert.match(css, /\[data-look='frosted'\] :is\(\.usage-tiles > div, \.usage-chart\) \{ border-color: var\(--f-edge\); border-radius: var\(--rs, 14px\); background: var\(--f-fill\); box-shadow: inset 0 1px 0 var\(--f-hi\), var\(--f-up\); \}/)
  assert.doesNotMatch(css, /backdrop-filter/)
})

// no blur under Increase contrast (styles.css): every float is solid there, in full glass too (its rule after, as strong)
test('Frosted: what floats is solid under Increase contrast', () => {
  const css = sheet('looks/frosted.css')
  const l = css.split('\n').find(x => x.startsWith("@media (prefers-contrast: more) { html[data-look][data-look][data-look='frosted'] :is(.menu,")) ?? ''
  assert.match(l, /--lit-fill: linear-gradient\(var\(--panel\), var\(--panel\)\); background: var\(--lit-fill\) padding-box/)
  const all = css.split('\n').find(x => x.includes('{ border: 1px solid var(--f-edge); background: color-mix(in srgb, var(--panel)')) ?? ''
  for (const c of all.match(/\.[a-z-]+(?=[,)])/g) ?? []) assert.ok(l.includes(c), c)
  assert.ok(css.indexOf(l) > css.indexOf('backdrop-filter: var(--overlay-blur)'), 'after full glass')
})

test('Frosted: a Done check that failed keeps a red line round its card', () => {
  const css = sheet('looks/frosted.css')
  assert.match(css, /\[data-look='frosted'\] \.queue-strip:is\(\.s-failed, \.s-over\) \{ box-shadow: inset 0 0 0 1px color-mix\(in srgb, var\(--error\)/)
  assert.match(css, /html\.contrast\[data-look='frosted'\] \.queue-strip:is\(\.s-failed, \.s-over\) \{ border-color: var\(--error\); \}/)
})

// V84: the measure in the query is --rd-measure's (a container query reads no variable), and the row is the pill's height
test('V84: a narrow Reader gives Copy and Reply a row under the last line, a touch screen and a wide one as they were', () => {
  const css = sheet('reader.css')
  const measure = /\.reader \{ --rd-measure: (\w+); \}/.exec(css)?.[1]
  assert.ok(css.includes(`@media not (pointer: coarse) { @container (max-width: calc(${measure} + 144px)) { .rd-agent:has(> .msg-acts) { padding-bottom: calc(var(--h-s) + 2 * var(--sp-1) + 2px); } } }`))
  assert.match(css, /\.reader-scroll \{[^}]*container-type: size;/)
  assert.match(css, /@media \(pointer: coarse\) \{ \.rd-agent > \.msg-acts \{ position: static;/)
})

test('V85: Latest is a glass float in Frosted, solid where glass is off, with no height of its own; it and Replying rise in', () => {
  const css = sheet('looks/frosted.css').split('\n').filter(l => l.includes('.rd-end > .rd-chip'))
  const blur = css.filter(l => l.includes('backdrop-filter'))
  assert.equal(blur.length, 1)
  assert.ok(blur[0].startsWith("@media (prefers-reduced-transparency: no-preference) and (not (prefers-contrast: more)) { html:not(.glass-full, .opaque, .contrast)[data-look='frosted'] .rd-end"))
  for (const l of css.filter(l => l !== blur[0])) assert.doesNotMatch(l, /background/) // solid elsewhere: .rd-chip's own panel
  const reader = sheet('reader.css')
  assert.match(reader, /\.rd-end \{[^}]*height: 0; \}/)
  const motion = reader.slice(reader.indexOf('/* V85')).split('\n').slice(1, 5).join('\n')
  assert.ok(motion.startsWith('@media (prefers-reduced-motion: no-preference) {'))
  assert.match(motion, /:is\(\.rd-end > \.rd-chip, \.rd-box > \.rd-re\) \{ transition: [^}]*var\(--spring\); \}/)
  assert.equal(motion.match(/html:not\(\[data-motion='none'\]\)/g)?.length, 3)
})

test('V86: a bot’s card answers the pointer in Frosted: its hover comes after the glass that hid it, solid, in Needs you too', () => {
  const css = sheet('bots.css')
  const glass = css.indexOf("[data-look='frosted'] :is(.bot-starter, .bot-art-view, .bot-mem, .bot-routine, .bot-card, .bot-dock, .bots-digest) { border-color: transparent;")
  for (const card of ['.bot-card', '.bot-starter']) {
    const hover = css.indexOf(`[data-look='frosted'] ${card}:hover`)
    assert.ok(glass > 0 && hover > glass, card)
    assert.match(css.slice(hover, css.indexOf('}', hover)), /background-color: color-mix\(in srgb, var\(--\w+\) \d+%, var\(--panel\)\)/, card)
  }
  assert.doesNotMatch(/\[data-look='frosted'\] \.bot-col-needs \.bot-card \{([^}]*)\}/.exec(css)?.[1] ?? '', /background/)
})

test('V87: the Scheduled page’s lists take Frosted’s card, solid where the form is; Needs retry keeps its edge, a miss its color', () => {
  const css = sheet('schedules.css')
  const all = ':is(.sched-form, .sched-example, .schedules .sched-list)'
  const card = css.indexOf(`[data-look='frosted'] ${all} { border-color: transparent; border-radius: var(--r-l);`)
  const edge = css.indexOf("[data-look='frosted'] .schedules .sched-list.sched-retry { border-left-color: var(--waiting); }")
  assert.ok(card > 0 && edge > card, 'the edge after the card, which clears its borders')
  assert.ok(css.includes(`@media (prefers-reduced-transparency: reduce) { [data-look='frosted'] ${all} { background: var(--panel); } }`))
  assert.match(css, /\.sched-run\.missed \.sched-run-dot \{ color: var\(--waiting\);/)
})

test('V89: back and forward slide the page alone, each its own way, on the page switch’s timing; nothing without a transition', () => {
  const css = sheet('components.css')
  assert.match(css, /html\[data-travel\] \{ --go: -24px; \} html\[data-travel='back'\] \{ --go: 24px; \}/)
  assert.match(css, /html\[data-travel\] \.main > \.settings-page \{ view-transition-name: none; \}/)
  for (const l of css.split('\n').filter(l => l.includes('data-travel') && l.includes('::view-transition'))) for (const m of l.match(/::view-transition-[a-z]+\([^)]*\)/g) ?? []) assert.match(m, /\(laki-page\)$/, l)
  assert.match(css, /@keyframes vt-go-out \{ to \{ opacity: 0; translate: var\(--go\) 0; \} \}/)
  const ui = sheet('ui.tsx')
  const morph = ui.slice(ui.indexOf('export function pageMorph'))
  assert.ok(morph.indexOf('if (!morphOk()) return fn()') < morph.indexOf('way(go)'), 'Motion: None, Reduce motion, a window away, ui-smoke: no slide')
  assert.match(sheet('App.tsx'), /pageMorph\(\(\) => \{\n\s*h\.going = JSON\.stringify\(to\)\n[^}]*setDialogNow\(to\.d\)/, 'one transition, none inside it')
})

// R164: the accent as it is may not read as a thin line (1.4:1 in Brutalist), and html.away greys it with the fills
test("R164: every field's caret is the accent as text (--accent-ink), one rule for all; html.away leaves it", () => {
  const files = readdirSync(new URL('../src/renderer/src/', import.meta.url), { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.css'))
  const rules = files.flatMap(f => [...readFileSync(new URL(`../src/renderer/src/${f}`, import.meta.url), 'utf8').matchAll(/caret-color:\s*([^;}]+)/g)].map(m => `${f}: ${m[1].trim()}`))
  assert.deepEqual(rules.sort(), ['broadcast.css: var(--fg)', 'styles.css: transparent', 'styles.css: var(--accent-ink)'], "a caret's color of its own: the shared rule's, unless there's a reason")
  assert.match(readFileSync(new URL('../src/renderer/src/styles.css', import.meta.url), 'utf8'), /:where\(input, textarea, \[contenteditable\]\) \{ caret-color: var\(--accent-ink\); \}/)
  for (const f of files) assert.doesNotMatch(readFileSync(new URL(`../src/renderer/src/${f}`, import.meta.url), 'utf8'), /\.away[^{}]*\{[^}]*--accent-ink:/, f)
})

// V92: .rd-steps was the Reader's plan row in components.css and its opened tool steps in reader.css: each took the other's
// padding. A bare .name { … } in two sheets of the first load is one name for two things, or one thing in two places
test('V92: no class has a rule of its own in two of the first load\'s style sheets', () => {
  // one element each, its second rule beside what it goes with
  const SHARED: Record<string, string> = {
    '.voice-bar': "components.css gives it a solid ground over a chat",
    '.rd-you': 'styles.css places its actions, with the side chat\'s bubble',
    '.rd-agent': 'styles.css skips drawing one out of sight, with the other long lists',
    '.rd-peek': "styles.css gives it the floating cards' surface",
  }
  const main = readFileSync(new URL('../src/renderer/src/main.tsx', import.meta.url), 'utf8')
  const files = [...main.matchAll(/^import '\.\/([\w-]+\.css)'/gm)].map(m => m[1])
  assert.ok(files.length > 4, 'main.tsx\' sheets found')
  const at = new Map<string, Set<string>>()
  for (const f of files)
    postcss.parse(readFileSync(new URL(`../src/renderer/src/${f}`, import.meta.url), 'utf8')).each(n => {
      if (n.type === 'rule') for (const s of n.selectors) if (/^\.[\w-]+$/.test(s)) at.set(s, (at.get(s) ?? new Set()).add(f))
    })
  const twice = [...at].filter(([s, l]) => l.size > 1 && !(s in SHARED)).map(([s, l]) => `${s}: ${[...l].join(', ')}`)
  assert.deepEqual(twice, [], 'rename one, or put both in one file; shared on purpose: in SHARED, with why')
})

// U170: hidden still scrolls when a focus or a scrollIntoView asks: the whole window went up, a bare band under it. The
// walk (npm run test:ui) tries it on every page; this holds the rules it rests on
test("U170: the window's frame is clipped, never only hidden", () => {
  const read = (f: string) => readFileSync(new URL(`../src/renderer/src/${f}`, import.meta.url), 'utf8')
  const css = read('styles.css')
  assert.match(css, /^html \{ overflow: hidden; \}$/m)
  assert.match(css, /^body \{ position: relative; overflow: hidden; overflow: clip; \}$/m)
  for (const f of ['styles.css', 'components.css', 'looks-base.css', 'looks/frosted.css']) for (const m of read(f).matchAll(/^([^{}@/]*(?:\.main|\.app|#root|\.settings-page))\s*\{([^}]*)\}/gm)) assert.ok(!/overflow(-y)?: hidden/.test(m[2]), `${f}: ${m[1].trim()} hides what's past it: clip, so nothing scrolls it`)
})

test('U170: more pins than the window is tall scroll in the rail, and what scrolls the frame all the same is put back', () => {
  const read = (f: string) => readFileSync(new URL(`../src/renderer/src/${f}`, import.meta.url), 'utf8')
  assert.match(read('styles.css'), /^\.rail-list \{[^}]*overflow: hidden auto;/m)
  assert.match(read('main.tsx'), /^holdFrame\(\)/m) // the walk's frame-long tries it
})

test('V97: an answer’s headings have a scale of their own, no line and no padding; a page inside one and every other Markdown keep the document’s', () => {
  const css = sheet('reader.css')
  const all = String.raw`:is\(\.rd-agent, \.ai-body\) > \.md :is\(h1, h2, h3, h4, h5, h6\):not\(\.md-code-doc \*\)`
  assert.match(css, new RegExp(`${all} \\{[^}]*padding: 0; border: 0;`))
  assert.match(css, /> \.md :is\(h4, h5, h6\):not\(\.md-code-doc \*\) \{ color: color-mix\(in srgb, var\(--fg\) 70%, var\(--muted\)\)/, 'between the ink and the muted text, whose contrast every theme is held to')
  assert.match(sheet('styles.css'), /\n\.md h1 \{ font-size: 1\.7em;[^}]*border-bottom/)
})

test('V98: a Show you form’s cards, rows and pair take Frosted’s glass, solid with less transparency or more contrast; its check rises in under the motion guards', () => {
  const css = sheet('shown.css')
  const on = String.raw`:is\(\.shown-card, \.shown-group, \.shown-pair\)`
  assert.match(css, new RegExp(`\\[data-look='frosted'\\] ${on} \\{[^}]*var\\(--f-fill\\)[^}]*var\\(--f-hi\\)[^}]*var\\(--f-up\\)`))
  assert.match(css, new RegExp(`@media \\(prefers-reduced-transparency: reduce\\), \\(prefers-contrast: more\\) \\{ \\[data-look='frosted'\\] ${on} \\{ background: var\\(--panel\\); border: 1px solid`))
  assert.match(css, new RegExp(`html\\.contrast\\[data-look='frosted'\\] ${on} \\{ background: var\\(--panel\\); border: 1px solid`))
  assert.match(css, /prefers-reduced-motion: no-preference\) \{[^@]*\.shown-card\.on::after \{ transition: scale [^}]*@starting-style \{ scale: 0\.6; \}/)
})

test('V99: nothing in a tool run scrolls by itself: no height cap, no overflow on its steps or their output', () => {
  const css = sheet('reader.css')
  for (const sel of ['.rd-steps', '.rd-tool pre']) {
    const rule = new RegExp(`\\n${sel.replace('.', '\\.')} \\{([^}]*)\\}`).exec(css)?.[1]
    assert.ok(rule, sel)
    assert.doesNotMatch(rule, /max-height|overflow(-[xy])?:/, sel)
  }
})

test('V104: a scroll made in code asks still() first: a bare behavior: smooth ignores Motion: None and Reduce motion', () => {
  const dir = new URL('../src/renderer/src/', import.meta.url)
  const bare = readdirSync(dir).filter(f => /\.tsx?$/.test(f) && /behavior:\s*['"]smooth/.test(readFileSync(new URL(f, dir), 'utf8')))
  assert.deepEqual(bare, [])
})

test("U356: Needs you's plain rows are its cards: no background, edge or button colors of their own, in any look", () => {
  for (const f of ['styles.css', 'components.css', ...LOOKS]) {
    const css = readFileSync(new URL(`../src/renderer/src/${f}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    for (const [, sel, body] of css.matchAll(/([^{}]*need-unans[^{}]*)\{([^}]*)\}/g)) assert.doesNotMatch(body, /background|border|box-shadow|(?:^|[ ;])color/, `${f}: ${sel.trim()}`)
  }
  const needs = readFileSync(new URL('../src/renderer/src/Needs.tsx', import.meta.url), 'utf8')
  assert.equal(needs.match(/className="need-unans(?:-acts)?"/g), null)
  assert.ok(needs.match(/className="need need-unans"/g)!.length >= 9)
})

// V112: the sidebar's extension tiles are My Desk's cards in Frosted, solid where glass is off; the bars' strips untouched
test('V112: the sidebar’s extension tiles are cards in Frosted, solid under Reduce transparency, more contrast and Opaque', () => {
  const css = sheet('looks/frosted.css')
  const desk = /:is\(\.desk-tile, \.bot-page-card\):not\(\.big\) \{ (border-radius: [^;]+; background: [^;]+;)/.exec(css)![1]
  const tile = /\[data-look='frosted'\] \.widget-grid > \.widget \{ margin: 0; border: none; ([^}]*)\}/.exec(css)![1]
  assert.ok(tile.startsWith(desk), 'the same corners and fill')
  assert.doesNotMatch(tile, /backdrop-filter/)
  assert.match(css, /@media \(prefers-reduced-transparency: reduce\), \(prefers-contrast: more\) \{ \[data-look='frosted'\] \.widget-grid > \.widget \{ border: 1px solid var\(--line\); background: var\(--panel\); \}/)
  assert.match(css, /html:is\(\.opaque, \.contrast\)\[data-look='frosted'\] \.widget-grid > \.widget \{ border: 1px solid var\(--line\); background: var\(--panel\); \}/)
  assert.doesNotMatch(css, /\.widget-strip/)
})

// V131: the Calendar's days are glass tiles in Frosted, solid with a line where glass is off, and no other look's rule moved
test('V131: the Calendar has Frosted’s tiles and their solid fallback', () => {
  const css = sheet('calendar.css')
  assert.match(css, /\[data-look='frosted'\] \.cal-day \{ border: 1px solid transparent; border-radius: var\(--r-l\); background: var\(--f-fill\); box-shadow: inset 0 1px 0 var\(--f-hi\), var\(--lift-1\); \}/)
  assert.match(css, /@media \(prefers-reduced-transparency: reduce\), \(prefers-contrast: more\) \{ \[data-look='frosted'\] \.cal-day \{ border-color: var\(--line\); background: var\(--panel\); \} \}/)
  assert.match(css, /html:is\(\.opaque, \.contrast\)\[data-look='frosted'\] \.cal-day \{ border-color: var\(--line\); background: var\(--panel\); \}/)
  assert.match(css, /\[data-look='frosted'\] :where\(\.cal-day\)\.past \{/, 'no stronger than the solid fallback after it')
  assert.match(css, /\[data-look='frosted'\] \.cal-grid \.cal-day\.today \{ border-color: var\(--accent\); \}/, "today's ring over the solid tiles' line")
  assert.doesNotMatch(css, /backdrop-filter/)
  assert.match(css, /\n\.cal-day \{[^}]*border-right: 1px solid var\(--line\)/, 'the other looks’ lines')
})

// V132: the start-up screen: dots and lines drift behind the mark, by transform alone, still with Reduce motion
test('V132: the splash has no spinner; what moves moves by transform, and stands with Reduce motion', () => {
  const css = sheet('styles.css')
  assert.doesNotMatch(css, /loading-ring|loading-spin/)
  assert.match(css, /@keyframes loading-cross \{ from \{ transform: translateX\(-\d+vw\); \} to \{ transform: translateX\(\d+vw\); \} \}/)
  const cell = /\.loading-bg b \{[^}]*0 0 \/ (\d+)px \1px;/.exec(css)?.[1]
  assert.match(css, new RegExp(`@keyframes loading-dots \\{ to \\{ transform: translate\\(${cell}px, ${cell}px\\); \\} \\}`), 'one cell of the grid a turn: no seam')
  const still = /@media \(prefers-reduced-motion: reduce\) \{ (\.loading, [^{]*)\{ animation: none; \}/.exec(css)![1]
  for (const c of ['.loading-bg', '.loading-bg i', '.loading-bg b', '.loading-mark img']) assert.ok(still.split(',').some(x => x.trim() === c), c)
})
