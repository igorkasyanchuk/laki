// K6: a chart's ticks at round steps, threshold lines, a line over time by each row's at, a point's click with its row,
// x labels; each point's tooltip as data-tip, shown by uiBehave by it (a line's dot where the point is)
import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { uiBehave } from '../src/shared/widget.ts'
import { uiCheck, uiHtml } from '../src/shared/widgetUi.ts'

const ctx = (data: unknown) => ({ data, config: {}, at: 0 })
const d = [3, 40, 97].map((v, i) => ({ day: `d${i}`, v }))

test('chart: ticks at round steps, the scale widened to them; a min stays', () => {
  const html = uiHtml({ type: 'chart', each: 'd', x: '{{day}}', y: '{{v}}', ticks: 5 }, ctx({ d }), { full: true })
  const labels = [...html.matchAll(/<span style="top:[\d.]+%">(\d+)<\/span>/g)].map(m => m[1])
  assert.deepEqual(labels, ['0', '20', '40', '60', '80', '100'])
  assert.match(html, /<div class="k-ch-axis ticks"><span class="k-ch-w">100<\/span>/, 'the widest label holds the column’s width')
  assert.equal((html.match(/<line class="grid"/g) ?? []).length, 6, 'a grid line each')
  const kept = uiHtml({ type: 'chart', each: 'd', y: '{{v}}', ticks: 5, min: 3 }, ctx({ d }), { full: true })
  assert.deepEqual([...kept.matchAll(/<span style="top:[\d.]+%">(\d+)<\/span>/g)].map(m => m[1]), ['20', '40', '60', '80', '100'], 'min 3: no tick under it')
  assert.doesNotMatch(uiHtml({ type: 'chart', each: 'd', y: '{{v}}', ticks: 5 }, ctx({ d }), { cells: [3, 0.5] }), /ticks/, 'a line: none')
})

test('chart: thresholds as dashed lines in their tone, in sight, labeled', () => {
  const html = uiHtml({ type: 'chart', each: 'd', y: '{{v}}', threshold: [{ value: 150, label: 'SLO', tone: 'bad' }, { value: 50 }], ticks: 0 }, ctx({ d }), { full: true })
  assert.equal((html.match(/class="k-ch-th"/g) ?? []).length, 2)
  assert.match(html, /<line class="k-ch-th" x1="0" x2="100" y1="2.0" y2="2.0"[^>]*style="color:var\(--error/, '150 is the top now')
  assert.match(html, /<span class="k-ch-thl" style="top:5.0%;color:var\(--error[^"]*">SLO<\/span>/)
  assert.match(html, /<div class="k-ch-axis"><span>150<\/span>/)
  assert.match(JSON.stringify(uiCheck({ type: 'chart', each: 'd', y: '{{v}}', threshold: [{ label: 'x' }, true] }, { d })), /threshold\[0\].*its value.*threshold\[1\]/)
  assert.deepEqual(uiCheck({ type: 'chart', each: 'd', y: '{{v}}', threshold: ['{{limit}}', 80] }, { d, limit: 60 }), [], 'a template or a number')
})

test('chart: the full view: bars each named and with its number, round marks up the side, a line about 6 labels', () => {
  const rows = ['R', 'C', 'P', 'M', 'K', 'U', 'X'].map((x, i) => ({ x, n: [3, 2, 8, 5, 2, 3, 14][i] }))
  const html = uiHtml({ type: 'chart', kind: 'bars', each: 'r', x: '{{x}}', y: '{{n}}', label: 'Open cards by section' }, ctx({ r: rows }), { full: true })
  assert.deepEqual([...html.matchAll(/<span class="c" style="left:([\d.]+)%;max-width:14.3%" data-tip="(\w)">\w<\/span>/g)].map(m => m[2]), ['R', 'C', 'P', 'M', 'K', 'U', 'X'], 'every bar its own label, under it')
  assert.deepEqual([...html.matchAll(/class="k-ch-val" style="[^"]*">(\d+)<\/span>/g)].map(m => Number(m[1])), [3, 2, 8, 5, 2, 3, 14], 'each bar its number')
  assert.match(html, /<div class="k-ch-head"><span>Open cards by section<\/span><\/div>/, 'no last bar’s number as the chart’s')
  assert.deepEqual([...html.matchAll(/<span style="top:[\d.]+%">(\d+)<\/span>/g)].map(m => Number(m[1])), [0, 5, 10, 15], 'round marks, not only its top and 0')
  const quiet = uiHtml({ type: 'chart', kind: 'bars', each: 'r', x: '{{x}}', y: '{{n}}', values: false, ticks: 0, xticks: 2 }, ctx({ r: rows }), { full: true })
  assert.doesNotMatch(quiet, /k-ch-val/, 'values: false, none')
  assert.match(quiet, /<div class="k-ch-axis"><span>14<\/span><span>0<\/span>/, 'ticks 0: the top and bottom only')
  assert.doesNotMatch(uiHtml({ type: 'chart', kind: 'bars', each: 'r', x: '{{x}}', y: '{{n}}' }, ctx({ r: rows }), { cells: [2, 2] }), /k-ch-val|class="c"/, 'a tile as it was')
  const many = uiHtml({ type: 'chart', kind: 'bars', each: 'r', x: '{{x}}', y: '{{n}}' }, ctx({ r: Array.from({ length: 30 }, (_, i) => ({ x: `d${i}`, n: i })) }), { full: true })
  assert.equal(many.match(/<span class="c"/g)?.length, 15, 'past 16 bars every 2nd named')
  assert.doesNotMatch(many, /k-ch-val/, 'past 24 bars, no numbers over them')
  const line = uiHtml({ type: 'chart', each: 'r', x: '{{x}}', y: '{{n}}' }, ctx({ r: Array.from({ length: 20 }, (_, i) => ({ x: `d${i}`, n: i })) }), { full: true })
  assert.equal(line.match(/<div class="k-ch-xt">[\s\S]*?<\/div>/)?.[0].match(/<span/g)?.length, 6, 'a line: about 6 labels along it')
  const week = uiHtml({ type: 'chart', each: 'r', x: '{{x}}', y: '{{n}}' }, ctx({ r: rows }), { full: true })
  assert.equal(week.match(/<div class="k-ch-xt">[\s\S]*?<\/div>/)?.[0].match(/<span/g)?.length, 7, 'up to 8 points: each its label')
  assert.match(html, /<div class="k-ch-body xt vals"/, 'room over the bars for their numbers, the scale still round')
})

test('chart: a line over time by its rows’ at, sorted; time labels; the head’s value the latest', () => {
  const t = Date.parse('2026-11-10T00:00:00Z')
  const rows = [
    { at: new Date(t + 3 * 3600_000).toISOString(), v: 30 },
    { at: new Date(t).toISOString(), v: 10 },
    { at: String(t + 3600_000), v: 20 }, // ms as text
  ]
  const html = uiHtml({ type: 'chart', each: 'r', y: '{{v}}', xticks: 4, label: 'reqs' }, ctx({ r: rows }), { full: true })
  assert.match(html, /<polyline points="0.0,38.0 33.3,20.0 100.0,2.0"/, 'placed by time, in its order')
  assert.match(html, /<b>30<\/b>/, 'the latest')
  assert.equal((html.match(/<div class="k-ch-xt">(.*?)<\/div>/)?.[1].match(/<span/g) ?? []).length, 4)
  assert.match(html, /data-tip="\d\d:\d\d\n10" data-px="0.0"/, 'its time in the tooltip')
  const h = (x: string) => Number(/k-ch-body[^"]*" style="height:(\d+)px/.exec(x)?.[1])
  const cell = (o: object) => uiHtml({ type: 'chart', each: 'r', y: '{{v}}', ...o }, ctx({ r: rows }), { cells: [2, 2] })
  assert.equal(h(cell({ xticks: 3, xlabel: 'time', ylabel: 'reqs' })), h(cell({})) - 37, 'a cell: its labels inside its height')
  const plain = uiHtml({ type: 'chart', each: 'r', y: '{{v}}' }, ctx({ r: rows.map(({ v }) => ({ v })) }), { full: true })
  assert.match(plain, /<polyline points="0.0,[\d.]+ 50.0,[\d.]+ 100.0,/, 'no at: by place')
  assert.match(uiHtml({ type: 'chart', kind: 'bars', each: 'r', y: '{{v}}' }, ctx({ r: rows }), { full: true }), /<rect x=/, 'bars stay bars')
})

test('chart: run on a point with its row as JSON; the check', () => {
  const html = uiHtml({ type: 'chart', kind: 'bars', each: 'd', x: '{{day}}', y: '{{v}}', run: 'open' }, ctx({ d }), { full: true })
  assert.match(html, /<rect class="k-ch-slot"[^>]* data-run="open" data-arg="\{&quot;day&quot;:&quot;d0&quot;,&quot;v&quot;:3\}"\/>/)
  assert.match(uiHtml({ type: 'chart', kind: 'pie', each: 'd', x: '{{day}}', y: '{{v}}', run: 'open' }, ctx({ d }), {}), /<circle[^>]* data-tip="d1: 40 \(29%\)" data-run="open"/)
  assert.match(uiHtml({ type: 'chart', kind: 'hbars', each: 'd', x: '{{day}}', y: '{{v}}', run: 'open' }, ctx({ d }), {}), /class="k-hb" data-row data-tip="d2: 97" data-run="open"/)
  assert.doesNotMatch(uiHtml({ type: 'chart', each: 'd', y: '{{v}}', run: 'open' }, ctx({ d }), { cells: [3, 0.5] }), /data-run/, 'a line: nothing to click')
  assert.match(JSON.stringify(uiCheck({ type: 'chart', each: 'd', y: '{{v}}', run: 'nope' }, { d }, { actions: ['open'] })), /runs nope, which isn't one of widget.json's actions/)
  assert.deepEqual(uiCheck({ type: 'chart', each: 'd', y: '{{v}}', run: 'open', ticks: 4, xticks: 3, xlabel: 'day', ylabel: 'ms', threshold: [{ value: 50, tone: 'warn' }] }, { d }, { actions: ['open'] }), [])
})

test('chart: uiBehave shows a point’s tooltip by it, a line’s dot at it, gone as the pointer leaves', () => {
  const on: Record<string, (e: unknown) => void> = {}
  uiBehave({ addEventListener: (t: string, f: any) => (on[t] = f), removeEventListener: () => {} }, () => {})
  const made: any[] = []
  const el = (cls = '') => {
    const kids: any[] = []
    const e: any = { className: cls, style: {}, attrs: {} as Record<string, string>, kids, removed: false }
    e.setAttribute = (k: string, v: string) => (e.attrs[k] = v)
    e.getAttribute = (k: string) => e.attrs[k] ?? null
    e.appendChild = (x: any) => (kids.push(x), x)
    e.remove = () => (e.removed = true)
    e.getBoundingClientRect = () => ({ left: 100, top: 50, width: 7, height: 7 })
    e.offsetWidth = 40
    e.offsetHeight = 20
    return e
  }
  const ch = el('k-chart')
  const plot = el('k-ch-plot')
  plot.attrs['data-hc'] = 'red'
  const slot = el()
  Object.assign(slot.attrs, { 'data-tip': 'Tue\n280 ms', 'data-px': '50.0', 'data-py': '20.0' })
  const live = () => [...ch.kids, ...plot.kids].filter(x => !x.removed)
  ch.ownerDocument = { createElement: () => (x => (made.push(x), x))(el()) }
  ch.querySelector = (q: string) => live().find(x => q.split(', ').some(c => c === `.${x.className}`)) ?? null
  ch.querySelectorAll = (q: string) => live().filter(x => q.split(', ').some(c => c === `.${x.className}`))
  ch.getBoundingClientRect = () => ({ left: 0, top: 0, width: 300, height: 100 })
  slot.closest = (q: string) => (q === '.k-chart [data-tip]' ? slot : q === '.k-chart' ? ch : q === '.k-ch-plot' ? plot : null)
  on.mouseover({ type: 'mouseover', target: slot, clientX: 10, clientY: 10 })
  const tip = made.find(x => x.className === 'k-ch-tip')
  const dot = made.find(x => x.className === 'k-ch-hov')
  assert.equal(tip.textContent, 'Tue\n280 ms')
  assert.equal(tip.attrs.role, 'tooltip')
  assert.deepEqual([dot.style.left, dot.style.top, dot.style.background], ['50.0%', '20.0%', 'red'])
  assert.deepEqual([tip.style.left, tip.style.top], ['83.5px', '26px'], 'centered over the dot, above it')
  on.mouseout({ type: 'mouseout', target: slot, relatedTarget: { closest: () => slot } })
  assert.ok(!tip.removed, 'to the next point: it stays')
  on.mouseout({ type: 'mouseout', target: slot, relatedTarget: null })
  assert.ok(tip.removed && dot.removed)
})

test('chart: one series\' bars one color; colors (2 or more) give each bar the next, a tone map wins', () => {
  const fills = (o: object) => [...uiHtml({ type: 'chart', kind: 'bars', each: 'd', x: '{{day}}', y: '{{v}}', ...o }, ctx({ d }), { full: true }).matchAll(/<rect [^>]*style="color:([^"]+)"/g)].map(m => m[1])
  assert.equal(new Set(fills({})).size, 1)
  assert.equal(new Set(fills({ colors: ['blue'] })).size, 1, 'one color: all of them')
  const three = fills({ colors: ['blue', 'orange', '#d73a4a'] })
  assert.equal(new Set(three).size, 3)
  assert.equal(three[2], '#d73a4a')
  assert.match(fills({ colors: ['blue', 'orange'], tone: { d0: 'bad' } })[0], /--error/)
  const legend = uiHtml({ type: 'chart', kind: 'bars', each: 'd', x: '{{day}}', y: '{{v}}', colors: ['blue', 'orange', '#d73a4a'], legend: true }, ctx({ d }), { full: true })
  assert.deepEqual([...legend.matchAll(/<span><i style="background:[^"]+"><\/i>([^<]+)<\/span>/g)].map(m => m[1]), ['d0', 'd1', 'd2'], 'a legend names each bar in its color')
})
