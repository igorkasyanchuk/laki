// U126: a click on a terminal shows and focuses the terminal, never a browser (renderer termLinks.ts)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { linkTo, pageOf, railPick, urlOpens } from '../src/renderer/src/termLinks.ts'

const w = (id: string, kind: string) => ({ id, kind })
const pick = (kind: string, live: ReturnType<typeof w>[], last?: string) => railPick(kind, live, live, last, x => x.kind)

test('railPick: that kind’s last one, else its first; none of it: none, never another kind’s', () => {
  const page = w('p1', 'browsers')
  assert.equal(pick('shells', [page]), undefined, 'a browser open and no terminal')
  assert.equal(pick('browsers', [w('t1', 'shells')]), undefined, 'and the other way')
  const all = [page, w('t1', 'shells'), w('t2', 'shells'), w('p2', 'browsers')]
  assert.equal(pick('shells', all, 't2'), 't2', 'the last one')
  assert.equal(pick('shells', all, 'closed'), 't1', 'closed since: the first')
  assert.equal(pick('browsers', all, 'p2'), 'p2')
  assert.equal(pick('shells', all, 'p1'), 't1', 'the last id is another kind’s by now')
  assert.equal(pick('shells', []), undefined)
})

test('urlOpens: in the app ⌘-click only, an app with the mouse or not; a tap in a browser elsewhere', () => {
  assert.equal(urlOpens({ metaKey: false }, true), false)
  assert.equal(urlOpens({ metaKey: true }, true), true)
  assert.equal(urlOpens({ metaKey: false }, false), true)
})

test("C64: a localhost link goes to Laki's browser when the setting says so, ⌥ the other way; a sign-in, a public site, a file never", () => {
  for (const u of ['http://localhost:5173/', 'http://127.0.0.1:3000/a?b=1', 'http://[::1]:8080', 'https://fix-login.localhost:7443/x', 'http://a.b.localhost'])
    assert.deepEqual([linkTo(u, 'laki', false), linkTo(u, 'laki', true), linkTo(u, undefined, false), linkTo(u, 'out', true)], ['laki', 'out', 'out', 'laki'], u)
  for (const u of ['https://github.com/a/b', 'http://localhost.evil.com', 'http://notlocalhost', 'http://user@evil.com/localhost', 'https://auth.example.com/?redirect_uri=http://localhost:3000', 'http://localhost:3000/authorize?redirect_uri=http%3A%2F%2Flocalhost', 'file:///etc/hosts', 'javascript:alert(1)', 'http://192.168.1.4:3000', 'nope'])
    for (const set of ['laki', undefined] as const) for (const alt of [true, false]) assert.equal(linkTo(u, set, alt), 'out', u)
  const pages = [{ id: 'ws' }, { id: 'blank', browser: 'about:blank' }, { id: 'a', browser: 'http://localhost:5173/x' }] as { id: string; browser?: string }[]
  assert.equal(pageOf(pages, 'http://localhost:5173/x/#top')?.id, 'a', 'the page it has already')
  assert.equal(pageOf(pages, 'http://localhost:5173/y'), undefined)
})
