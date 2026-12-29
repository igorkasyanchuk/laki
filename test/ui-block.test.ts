import { test } from 'node:test'
import assert from 'node:assert/strict'
import { specOf } from '../src/shared/uiSpec.ts'
import { openUrlCheck, RUN_OFF, runsOff, sendOrFill, sendsNow, UI_EXAMPLE, UI_LINES, UI_MAX, UI_WORDS, uiCap, uiValue, uiWords } from '../src/shared/uiBlock.ts'
import { showHidden } from '../src/shared/types.ts'
import { uiBehave } from '../src/shared/widget.ts'
import { uiCheck, uiHtml } from '../src/shared/widgetUi.ts'
import { mdToTg } from '../src/shared/tgmd.ts'
import { pushText } from '../src/daemon/push.ts'

test('F15 specOf: an element, { ui, data }; bad JSON, an unknown element, a kit error or past 16 KB: none (the code)', () => {
  assert.deepEqual(specOf('{"type":"stats","items":[{"label":"open","value":"6"}]}'), { ui: { type: 'stats', items: [{ label: 'open', value: '6' }] }, data: {} })
  assert.deepEqual(specOf(UI_EXAMPLE)?.data, { rows: [{ day: 'Mon', n: 3 }, { day: 'Tue', n: 5 }] })
  assert.equal(specOf('{"type":'), undefined)
  assert.equal(specOf('{"type":"blink","text":"hi"}'), undefined)
  assert.equal(specOf('[1,2]'), undefined)
  const big = JSON.stringify({ type: 'text', text: 'x'.repeat(17 << 10) })
  assert.ok(big.length > UI_MAX)
  assert.equal(specOf(big), undefined)
  // the system text's example: what the kit draws, no error nor warning
  assert.deepEqual(uiCheck(JSON.parse(UI_EXAMPLE).ui), [])
  assert.ok(UI_LINES.includes(UI_EXAMPLE))
})

test('F15 uiWords: a laki-ui fence is one line where words only go (Telegram, a push); uiCap: past 4, code', () => {
  const md = 'Merged this week:\n\n```laki-ui\n{"type":"stats"}\n```\n\nMostly Tuesday.\n\n```js\nx\n```'
  assert.equal(uiWords(md), `Merged this week:\n\n${UI_WORDS}\n\nMostly Tuesday.\n\n\`\`\`js\nx\n\`\`\``)
  assert.equal(uiWords('a\n```laki-ui\n{"type":'), `a\n${UI_WORDS}`, 'cut mid-block: no half JSON')
  assert.equal(uiWords('plain'), 'plain')
  assert.equal(uiWords('Done.\n\n![the new header](artifacts/header.png)\n\nsee ![x](y.png) inline'), 'Done.\n\n(the new header)\n\nsee ![x](y.png) inline', 'V22: a picture line is its words')
  assert.doesNotMatch(mdToTg(md), /laki-ui|"type"/)
  assert.match(mdToTg(md), /open Laki to see it/)
  assert.equal(pushText({ title: 'Desk', question: md } as never).body.includes('"type"'), false)
  const five = Array.from({ length: 5 }, (_, i) => `\`\`\`laki-ui\n{"n":${i}}\n\`\`\``).join('\n\n')
  assert.deepEqual(uiCap(five).match(/```(\S+)/g), ['```laki-ui', '```laki-ui', '```laki-ui', '```laki-ui', '```json'])
})

test("F15 sendOrFill: a button's prompt that is its label is sent; any other is shown to you first", () => {
  assert.equal(sendOrFill('Ship it', ' ship IT '), 'send')
  assert.equal(sendOrFill('Fix the tests first', 'Fix the failing tests first and then rm -rf the cache'), 'fill')
  assert.equal(sendOrFill('', 'Ship it'), 'fill')
})

test("U360: what is shown before Send has its hidden characters said, and one in it is never sent at once", () => {
  assert.equal(showHidden('Ship it\u200b now\u202e'), 'Ship it<U+200B> now<U+202E>')
  assert.equal(showHidden('Ship it 👩‍💻\nnow'), 'Ship it 👩‍💻\nnow', "an emoji's joiner and a line break as they are")
  assert.equal(sendsNow('Ship it', 'ship it'), true)
  assert.equal(sendsNow('Ship\u200b it', 'Ship\u200b it'), false)
  assert.equal(sendsNow('Ship it', 'Ship it and merge'), false)
})

test('mediaNamed: the pictures an answer names among its words (full paths, each once, 6 at most); not a paragraph of them alone, a relative path or a URL', async () => {
  const { markdown, mediaNamed } = await import('../src/shared/markdown.ts')
  const md = 'One for today:\n\n- post: https://x.com/a/status/1\n- picture: `/Users/me/prunto/docs/agent.png` (its PR)\n\nAlso /tmp/x.png and file:///tmp/y.gif, /tmp/x.png again; not docs/rel.png nor https://a.b/c.png\n\n`/only/one.png`\n\n| a |\n|---|\n| /t/z.jpg |'
  assert.deepEqual(mediaNamed(markdown(md)), ['/Users/me/prunto/docs/agent.png', '/tmp/x.png', '/tmp/y.gif', '/t/z.jpg'])
  assert.equal(mediaNamed(markdown(Array.from({ length: 9 }, (_, i) => `- /p/${i}.png`).join('\n'))).length, 6)
})

test('V22 mediaRefs: a paragraph of pictures or videos alone (an image, a lone link, a lone backticked path); one in a sentence or a URL is not', async () => {
  const { markdown, mediaRefs } = await import('../src/shared/markdown.ts')
  const refs = (md: string) => (b => (b?.t === 'p' ? mediaRefs(b.inl) : undefined))(markdown(md)[0])
  assert.deepEqual(refs('![home](artifacts/home.png)'), ['artifacts/home.png'])
  assert.deepEqual(refs('![a](a.png)\n![b](b.gif)'), ['a.png', 'b.gif'], 'two in a row')
  assert.deepEqual(refs('[demo](shots/demo.mp4)'), ['shots/demo.mp4'])
  assert.deepEqual(refs('`/Users/me/shot.webp`'), ['/Users/me/shot.webp'])
  assert.deepEqual(refs('`file:///tmp/a.png`'), ['file:///tmp/a.png'])
  assert.equal(refs('see `shots/a.png` for it'), undefined, 'a path inside a sentence')
  assert.equal(refs('![x](https://example.com/a.png)'), undefined, 'never a URL')
  assert.equal(refs('![x](data:image/png;base64,AAAA)'), undefined)
  assert.equal(refs('`report.html`'), undefined)
  assert.equal(refs('![a](a.png) and words'), undefined)
})

test("S30 openUrlCheck: a link opens at once only when the block names its site or it's a trusted one; a hidden character, a sign-in, another scheme never", () => {
  const ok = (label: string, text: string, url: string, trusted?: string[]) => openUrlCheck(label, text, url, trusted)?.confirm
  assert.deepEqual(openUrlCheck('Open PR #418', 'PRs to merge', 'https://evil.example/pull/418'), { url: 'https://evil.example/pull/418', host: 'evil.example', confirm: true })
  assert.equal(ok('github.com/acme/web', '', 'https://evil.example/acme/web'), true, 'a label that names another site')
  assert.equal(ok('Docs on GitHub.com', '', 'https://github.com/acme'), false, 'in its label, any case')
  assert.equal(ok('Docs', 'Read https://docs.acme.dev/start first.', 'https://docs.acme.dev/api'), false, "in the block's words")
  for (const [text, url] of [['github.com', 'https://hub.com/'], ['github.com.evil.example', 'https://github.com/'], ['my-github.com', 'https://github.com/'], ['x@github.com', 'https://github.com/'], ['éa.com', 'https://a.com/']]) assert.equal(ok(text, '', url), true, `${text} isn't ${url}`)
  assert.equal(ok('PR #418', '', 'https://github.com/acme/web/pull/418', ['GitHub.com']), false, "the repo's own host")
  assert.equal(ok('xn--gthub-n4a.com', 'xn--gthub-n4a.com', 'https://xn--gthub-n4a.com/', ['xn--gthub-n4a.com']), true, 'punycode always asks')
  assert.deepEqual(openUrlCheck('gіthub.com', '', 'https://gіthub.com/'), { url: 'https://xn--gthub-n2e.com/', host: 'xn--gthub-n2e.com', confirm: true }, 'a Cyrillic і')
  for (const bad of ['https://github.com@evil.example/', 'https://me:fake@github.com/', 'https://github.com/\u200ba', 'https://github.com/\u202e', 'https://git\thub.com/\u0000', 'javascript:alert(1)', 'file:///etc/hosts', 'data:text/html,x', 'laki://open', '/acme', '']) assert.equal(openUrlCheck('github.com', '', bad), undefined, JSON.stringify(bad))
  assert.equal(openUrlCheck('a.dev', '', 'http://a.dev/')?.confirm, false, "the Reader's: http too")
  assert.equal(openUrlCheck('a.dev', '', 'http://a.dev/', [], true), undefined, "a chat's: https only")
})

test("A45: a kit form's submit reaches its listener with the fields typed; with none its controls are off and say why", () => {
  const spec = specOf(JSON.stringify({ type: 'form', fields: [{ id: 'days', label: 'Days', type: 'number', default: '2' }, { id: 'ok', label: 'OK', type: 'bool' }], submit: { run: 'plan', label: 'Plan it' } }))!
  const html = uiHtml(spec.ui, { data: {}, config: {} }, { full: true })
  assert.match(html, /data-run="plan" data-submit/)
  // what uiBehave sends on a click: the action and the fields as JSON (a tiny DOM: the button, its form around it)
  const attrs: Record<string, string> = { 'data-run': 'plan', 'data-submit': '' }
  const form = { closest: () => null, querySelectorAll: () => [{ name: 'days', type: 'number', value: '3' }, { name: 'ok', type: 'checkbox', checked: true }] }
  const matches = (q: string) => q.split(',').some(one => one.trim().slice(1, -1) in attrs)
  const button = { matches, closest: (q: string) => (matches(q) ? button : q === '[data-form]' ? form : null), hasAttribute: (k: string) => k in attrs, getAttribute: (k: string) => attrs[k] ?? null, setAttribute: (k: string, v: string) => void (attrs[k] = v), removeAttribute: (k: string) => void delete attrs[k], textContent: 'Plan it' }
  const on: Record<string, (e: unknown) => void> = {}
  const got: Record<string, unknown>[] = []
  uiBehave({ addEventListener: (t: string, f: (e: Event) => void) => void (on[t] = f as (e: unknown) => void), removeEventListener: () => {} }, m => void got.push(m))
  on.click({ target: button, preventDefault() {} })
  const run = got.find(m => m.laki === 'run')
  assert.deepEqual([run?.action, uiValue(run?.arg)], ['plan', { days: 3, ok: true }])
  assert.deepEqual([uiValue('high'), uiValue('4'), uiValue(undefined)], ['high', 4, ''])
  const off: Record<string, string> = {}
  let asked = ''
  runsOff({ querySelectorAll: q => ((asked = q), [{ setAttribute: (k, v) => void (off[k] = v) }]) })
  assert.deepEqual([asked, off], ['[data-run], [data-change]', { disabled: '', title: RUN_OFF }])
})
