// Pictures from other sites in an answer wait for a click (renderer webPics.ts): what's loaded, what's always, and that
// a laki-ui block is gated before its HTML is in the page
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gatePics, picHost, picLoad, picOn, picsAlways } from '../src/renderer/src/webPics.ts'

// as much of a DOM as gatePics asks of one
class El {
  attrs: Record<string, string> = {}; className = ''; textContent = ''; title = ''; type = ''; alt = ''
  on?: (e: object) => void
  gone?: El
  tag: string
  constructor(tag: string) { this.tag = tag }
  getAttribute(k: string) { return this.attrs[k] ?? null }
  addEventListener(_: string, f: (e: object) => void) { this.on = f }
  replaceWith(x: El) { this.gone = x }
}
const img = (src: string, alt = '') => Object.assign(new El('img'), { attrs: { src }, alt })

test('gatePics: each picture from elsewhere a box with its site until a click; data: and GitHub avatars at once; a click stays on it', () => {
  Object.assign(globalThis, { document: { createElement: (t: string) => new El(t) }, location: { href: 'app://laki/index.html' } })
  const via = (u: string) => `http://127.0.0.1:5000/img?k=1&u=${encodeURIComponent(u)}`
  const url = 'https://www.evil.example/p.png?words=secret'
  const [far, data, av, again] = [img(via(url), 'a chart'), img('data:image/png;base64,AA=='), img(via('https://avatars.githubusercontent.com/octocat?s=40')), img(via(url))]
  const root = (l: El[]) => ({ querySelectorAll: () => l }) as unknown as ParentNode
  gatePics(root([far, data, av]))
  assert.deepEqual([far.gone?.className, far.gone?.textContent, far.gone?.title], ['k-pic-ask', 'Load picture · evil.example · a chart', url])
  assert.deepEqual([data.gone, av.gone], [undefined, undefined])
  assert.equal(picOn(url), false)
  let stopped = 0
  far.gone!.on!({ preventDefault: () => stopped++, stopPropagation: () => stopped++ })
  assert.deepEqual([picOn(url), far.gone!.gone, stopped], [true, far, 2], 'its picture back, the link under it not followed')
  gatePics(root([again]))
  assert.equal(again.gone, undefined, 'stays loaded')
  assert.equal(picOn(`${url}&more=1`), false, 'that address alone')
  picLoad('https://a.example/x.png')
  assert.equal(picOn('https://a.example/x.png'), true)
  picsAlways(true)
  assert.equal(picOn('https://b.example/y.png'), true)
  picsAlways(false)
  assert.equal(picHost('not a url'), '')
})

test('a laki-ui block is gated before it is in the page', () => {
  const src = readFileSync(new URL('../src/renderer/src/UiBlock.tsx', import.meta.url), 'utf8')
  assert.ok(src.indexOf('gatePics(drawn)') > 0 && src.indexOf('gatePics(drawn)') < src.indexOf('root.replaceChildren('))
})
