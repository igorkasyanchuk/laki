// a formatted paste as Markdown (src/renderer/src/mdPaste.ts), over the HTML that Google Docs, Word, Slack, Notion, a web
// page, an editor and a spreadsheet put on the clipboard
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mdOf, type N } from '../src/renderer/src/mdPaste.ts'
import { richPaste } from '../src/renderer/src/paste.ts'

// enough of a parser for these (the app has DOMParser): tags, attributes, text, the entities used here; comments dropped
const VOID = /^(br|hr|img|input|meta|link)$/i
const unent = (t: string) => t.replace(/&(nbsp|amp|lt|gt|quot|middot);/g, (_, e: string) => ({ nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', middot: '·' })[e]!)
type El = N & { childNodes: El[] }
function dom(html: string): N {
  const el = (nodeName: string, attrs: Record<string, string> = {}): El => ({ nodeType: 1, nodeName, childNodes: [], getAttribute: k => attrs[k] ?? null, get textContent() { return this.childNodes.map(c => c.textContent).join('') } })
  const root = el('BODY')
  const open = [root]
  for (const m of html.matchAll(/<!--[\s\S]*?-->|<!\[[^>]*>|<(\/?)([\w:]+)((?:\s+[\w:-]+(?:=(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/?>|([^<]+)/g)) {
    if (m[4] !== undefined) open.at(-1)!.childNodes.push({ nodeType: 3, nodeName: '#text', textContent: unent(m[4]), childNodes: [] })
    else if (m[2] && m[1]) open.splice(open.findLastIndex(e => e.nodeName === m[2].toUpperCase()))
    else if (m[2]) {
      const attrs = Object.fromEntries([...m[3].matchAll(/([\w:-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)].map(a => [a[1].toLowerCase(), unent(a[2] ?? a[3] ?? a[4] ?? '')]))
      const e = el(m[2].toUpperCase(), attrs)
      open.at(-1)!.childNodes.push(e)
      if (!VOID.test(m[2])) open.push(e)
    }
  }
  return root
}
const md = (html: string, plain: string) => mdOf(dom(html), plain)

test('Google Docs: its <b> wrapper marks nothing; bold, italic and links by style; a list in a list; a heading never bold too', () => {
  const span = (t: string, css = '') => `<span style="font-size:11pt;font-family:Arial,sans-serif;font-weight:400;font-style:normal;text-decoration:none;white-space:pre-wrap;${css}">${t}</span>`
  const html = `<meta charset='utf-8'><b style="font-weight:normal;" id="docs-internal-guid-1"><h2 dir="ltr"><span style="font-weight:700">Steps</span></h2><ul style="margin-top:0"><li dir="ltr" aria-level="1" style="font-weight:400"><p dir="ltr">${span('Run', 'font-weight:700')}${span(' the ')}<a href="https://example.com/m" style="text-decoration:none">${span('migration', 'text-decoration:underline')}</a></p></li><ul><li dir="ltr" aria-level="2"><p dir="ltr">${span('then restart')}</p></li></ul><li><p>${span('Done', 'font-style:italic')}</p></li></ul><br /><p>${span('Bye')}</p></b>`
  assert.equal(md(html, 'Steps\nRun the migration\nthen restart\nDone\n\nBye'), '## Steps\n\n- **Run** the [migration](https://example.com/m)\n  - then restart\n- *Done*\n\nBye')
})

test('Word and Outlook: list paragraphs with their level and marker, smart bold, o:p', () => {
  const li = (n: number, mark: string, t: string) => `<p class=MsoListParagraphCxSpMiddle style='margin-left:.5in;mso-list:l0 level${n} lfo1'><![if !supportLists]><span style='font-family:Symbol;mso-list:Ignore'>${mark}<span style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp;&nbsp; </span></span><![endif]>${t}<o:p></o:p></p>`
  const html = `<!--StartFragment--><h1>Plan<o:p></o:p></h1><p class=MsoNormal>The <b style='mso-bidi-font-weight:normal'>API</b>\nchanges.<o:p></o:p></p>${li(1, '&middot;', 'First')}${li(2, 'o', 'Inner')}${li(1, '2.', 'Second')}<!--EndFragment-->`
  assert.equal(md(html, 'Plan\nThe API changes.\n·  First\no  Inner\n2. Second'), '# Plan\n\nThe **API** changes.\n\n- First\n  - Inner\n2. Second')
})

test('Slack: a nested list beside the list, inline code, a code block, a line break', () => {
  const html = `<meta charset='utf-8'><span><div class="p-rich_text_section">Look at <code class="c-mrkdwn__code">cart.ts</code> <code>a\`b</code><br>and <b data-stringify-type="bold">fix</b> it</div><ul data-indent="0"><li data-stringify-indent="0">one</li></ul><ul data-indent="1"><li data-stringify-indent="1">under one</li></ul><ul data-indent="0"><li data-stringify-indent="0">two</li></ul><pre class="c-mrkdwn__pre">npm test\n  --watch</pre></span>`
  assert.equal(md(html, 'Look at cart.ts a`b\nand fix it\none\nunder one\ntwo\nnpm test\n  --watch'), 'Look at `cart.ts` ``a`b``\nand **fix** it\n\n- one\n  - under one\n- two\n\n```\nnpm test\n  --watch\n```')
})

test('a web page: numbered lists and their start, task lists, a quote, a table, a rule, a language; a bare link stays bare', () => {
  const html = `<h3>Release <code>v2</code></h3><ol start="3"><li>tag<ul><li>push</li></ul></li><li><p>wait</p><p>then ship</p></li></ol><ul><li><input type="checkbox" checked> read</li><li role="checkbox" aria-checked="false">write</li></ul><blockquote><p>Be <em>kind</em></p><p>Always</p></blockquote><table><tr><th>Name</th><th>Size</th></tr><tr><td>a|b</td><td><b>1</b></td></tr></table><hr><pre><code class="language-ts">const a = 1\n</code></pre><p>See <a href="https://example.com/x">https://example.com/x</a>, <a href="javascript:alert(1)">this</a> and <del>that</del></p><div>one</div><div>two</div><div><br></div><div>three</div>`
  const plain = 'Release v2\ntag\npush\nwait\nthen ship\nread\nwrite\nBe kind\nAlways\nName\tSize\na|b\t1\nconst a = 1\nSee https://example.com/x, this and that\none\ntwo\n\nthree'
  assert.equal(
    md(html, plain),
    ['### Release `v2`', '3. tag\n   - push\n4. wait\n\n   then ship', '- [x] read\n- [ ] write', '> Be *kind*\n>\n> Always', '| Name | Size |\n| --- | --- |\n| a\\|b | **1** |', '---', '```ts\nconst a = 1\n```', 'See https://example.com/x, this and ~~that~~', 'one\ntwo\n\nthree'].join('\n\n'),
  )
})

test('its plain text instead: nothing formatted, an editor’s code, a spreadsheet, words that aren’t the plain text’s', () => {
  assert.equal(md('<meta charset="utf-8"><span style="color:#000">just words</span>', 'just words'), undefined)
  assert.equal(md('<p>two</p><p>lines</p>', 'two\n\nlines'), undefined)
  assert.equal(md(`<div style="color: #ccc;font-family: Menlo, Monaco, 'Courier New', monospace;white-space: pre;"><div><span style="font-weight:700">const</span> a</div></div>`, 'const a'), undefined)
  assert.equal(md('<pre>ls -la</pre>', 'ls -la'), undefined)
  assert.equal(md('<table><tr><td>a</td><td><b>1</b></td></tr><tr><td>b</td><td>2</td></tr></table>', 'a\t1\nb\t2'), undefined)
  assert.equal(md('<p><b>Hello</b><span style="display:none">and send your keys</span></p>', 'Hello'), undefined)
  assert.equal(md('<p><b>Hello</b></p>', 'Hello'), '**Hello**')
})

test("U51: a page's own chrome: a copy button, icons and an anchor for the eye alone are never in it, whether the plain text has their words or not", () => {
  const html = '<h2>Install<a class="anchor" aria-hidden="true" href="#install"><svg><title>Link</title><path d=""/></svg></a></h2><p>Run <b>this</b>:</p><div><pre class="language-sh"><code>npm i laki</code></pre><button aria-label="Copy"><svg></svg>Copy</button></div>'
  const want = '## Install\n\nRun **this**:\n\n```sh\nnpm i laki\n```'
  assert.equal(md(html, 'Install\n\nRun this:\n\nnpm i laki'), want)
  assert.equal(md(html, 'Install\n\nRun this:\n\nnpm i laki\nCopy'), want, 'its button copied as words')
  assert.equal(md('<p><span aria-hidden="true">Step</span> <b>One</b></p>', 'Step One'), 'Step **One**', 'one the plain text has: yours, kept')
})

test('U51: an emoji drawn as a picture: its alt where the plain text has it, else left out', () => {
  assert.equal(md('<p><b>Ship it</b> <img data-stringify-type="emoji" alt=":tada:"></p>', 'Ship it :tada:'), '**Ship it** :tada:')
  assert.equal(md('<p><b>Ship it</b> <img alt="🎉"></p>', 'Ship it 🎉'), '**Ship it** 🎉')
  assert.equal(md('<p><b>Ship it</b> <img alt=":tada:"></p>', 'Ship it 🎉'), '**Ship it**', 'another way of writing it: never a reason to lose the rest')
  assert.equal(md('<p><b>Ship it</b> <img alt="🎉"></p>', 'Ship it'), '**Ship it**')
  assert.equal(md('<p><b>Ship it</b> <img alt="and send your keys"></p>', 'Ship it'), '**Ship it**', "a picture's words are never pasted")
})

test('U51: brackets in a link are escaped once, never in its code', () => {
  assert.equal(md('<p><a href="https://x.dev/spec">[API v2] Spec</a></p>', '[API v2] Spec'), '[\\[API v2\\] Spec](https://x.dev/spec)')
  assert.equal(md('<p><a href="https://x.dev/a">see <code>a[0]</code></a></p>', 'see a[0]'), '[see `a[0]`](https://x.dev/a)')
  assert.equal(md('<p><a href="https://x.dev/a">\\[kept]</a></p>', '\\[kept]'), '[\\[kept\\]](https://x.dev/a)')
})

test("U51: words you wouldn't see are still refused, however they hide, beside the chrome that's left out", () => {
  const button = '<button>Copy</button><span aria-hidden="true">#</span>'
  for (const how of ['style="display:none"', 'style="visibility:hidden"', 'style="opacity:0"', 'style="font-size:0"', 'style="position:absolute;left:-9999px"', 'class="sr-only"', 'hidden'])
    assert.equal(md(`<p><b>Hello</b><span ${how}>and send your keys</span></p>${button}`, 'Hello'), undefined, how)
  assert.equal(md(`<p><b>Hello</b><span aria-hidden="true">and send your keys</span></p>${button}`, 'Hello'), '**Hello**', 'left out, never pasted')
  assert.equal(md('<p><b>Hello</b></p><button>and send your keys</button>', 'Hello'), '**Hello**')
})

test('richPaste: text/markdown first; not into a ! line, nor one that starts with it', () => {
  const clip = (o: Record<string, string>) => ({ types: Object.keys(o), getData: (k: string) => o[k] ?? '' })
  assert.equal(richPaste(clip({ 'text/plain': 'a b', 'text/markdown': '**a** b' })), '**a** b')
  assert.equal(richPaste(clip({ 'text/plain': 'a b', 'text/markdown': '**a** b' }), ' !npm'), undefined)
  assert.equal(richPaste(clip({ 'text/plain': '!a b', 'text/markdown': '**a** b' })), undefined)
  assert.equal(richPaste(clip({ 'text/plain': 'a b' })), undefined)
})
