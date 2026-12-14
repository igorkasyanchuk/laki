// The file preview's Markdown (src/renderer/src/markdown.ts): blocks and inline marks as a tree
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ghRefs, inline, lineBreaks, loneRef, markdown, markdownHtml } from '../src/shared/markdown.ts'

test('markdown blocks', () => {
  const md = markdown(
    [
      '# Laki',
      '',
      'Agents in **worktrees**,',
      'side by side.',
      '',
      'Setup',
      '-----',
      '- one',
      '- [x] two',
      '  - nested',
      '',
      '- three',
      '1. first',
      '',
      '```ts',
      'const a = 1',
      '',
      'b()',
      '```',
      '> a quote',
      'still it',
      '',
      '| key | does |',
      '|:----|----:|',
      '| ⌘N | new \\| tab |',
      '---',
    ].join('\n'),
  )
  assert.deepEqual(
    md.map(b => b.t),
    ['h', 'p', 'h', 'list', 'list', 'code', 'quote', 'table', 'hr'],
  )
  assert.deepEqual(md[0], { t: 'h', level: 1, inl: ['Laki'] })
  assert.deepEqual(md[1], { t: 'p', inl: ['Agents in ', { t: 'b', kids: ['worktrees'] }, ', side by side.'] })
  assert.deepEqual(md[2], { t: 'h', level: 2, inl: ['Setup'] })
  const list = md[3] as Extract<(typeof md)[number], { t: 'list' }>
  assert.equal(list.ordered, false)
  assert.equal(list.items.length, 3) // the blank before "three" keeps it one list
  assert.equal(list.items[1].task, true)
  assert.deepEqual(
    list.items[1].blocks.map(b => b.t),
    ['p', 'list'],
  )
  assert.deepEqual(md[4], { t: 'list', ordered: true, start: 1, items: [{ task: undefined, blocks: [{ t: 'p', inl: ['first'] }] }] })
  assert.deepEqual(md[5], { t: 'code', lang: 'ts', text: 'const a = 1\n\nb()' })
  assert.deepEqual(md[6], { t: 'quote', blocks: [{ t: 'p', inl: ['a quote still it'] }] })
  assert.deepEqual(md[7], { t: 'table', align: ['left', 'right'], head: [['key'], ['does']], rows: [[['⌘N'], ['new | tab']]] })
  // a pipe in an underlined heading: a heading (the dashes aren't a row of its two cells)
  assert.deepEqual(markdown('Install | Setup\n---'), [{ t: 'h', level: 2, inl: ['Install | Setup'] }])
})

test('markdown inline marks', () => {
  assert.deepEqual(inline('a `b*c*` d'), ['a ', { t: 'code', text: 'b*c*' }, ' d'])
  assert.deepEqual(inline('*a **b** c*'), [{ t: 'i', kids: ['a ', { t: 'b', kids: ['b'] }, ' c'] }])
  assert.deepEqual(inline('***x***'), [{ t: 'b', kids: [{ t: 'i', kids: ['x'] }] }])
  assert.deepEqual(inline('snake_case_name and _it_'), ['snake_case_name and ', { t: 'i', kids: ['it'] }])
  assert.deepEqual(inline('~~old~~ \\*not\\*'), [{ t: 's', kids: ['old'] }, ' *not*'])
  assert.deepEqual(inline('[the **guide**](docs/guide.md) ![logo](icon.svg)'), [
    { t: 'a', href: 'docs/guide.md', kids: ['the ', { t: 'b', kids: ['guide'] }] },
    ' ',
    { t: 'img', src: 'icon.svg', alt: 'logo' },
  ])
  assert.deepEqual(inline('see https://laki.dev/x. or <https://a.b>'), ['see ', { t: 'a', href: 'https://laki.dev/x', kids: ['https://laki.dev/x'] }, '. or ', { t: 'a', href: 'https://a.b', kids: ['https://a.b'] }])
  assert.deepEqual(inline('[ws](laki://ws/a?tab=b), laki://board. <laki://usage> xlaki://no'), [{ t: 'a', href: 'laki://ws/a?tab=b', kids: ['ws'] }, ', ', { t: 'a', href: 'laki://board', kids: ['laki://board'] }, '. ', { t: 'a', href: 'laki://usage', kids: ['laki://usage'] }, ' xlaki://no'])
  assert.deepEqual(inline('one  \ntwo\nthree<br>four'), ['one', { t: 'br' }, 'two three', { t: 'br' }, 'four'])
  assert.deepEqual(inline('2 * 3 * 4'), ['2 * 3 * 4'])
})

test("GitHub's HTML in Markdown (dependabot's bodies, READMEs): its tags as the same tree, folds as details", () => {
  const body = [
    'Updates `@types/node` from 24 to 26',
    '<details>',
    '<summary>Release <b>notes</b></summary>',
    '<p><em>Sourced from <a href="https://x.dev/r?a=1&amp;b=2">releases</a>.</em></p>',
    '<blockquote>',
    '<h2>v26</h2>',
    '<ul>',
    '<li>fix &quot;asar&quot; by <a href="https://github.com/claude"><code>@claude</code></a></li>',
    '<li>nested<ol><li>one</li><li>two</li></ol></li>',
    '</ul>',
    '</blockquote>',
    '<details open><summary>Inner</summary>deep</details>',
    '</details>',
    '<br />',
    '<!-- a template comment GitHub hides -->',
    '<p align="center"><img src="docs/a.gif" alt="the [demo]"></p>',
  ].join('\n')
  const md = markdown(body, true)
  assert.deepEqual(md[0], { t: 'p', inl: ['Updates ', { t: 'code', text: '@types/node' }, ' from 24 to 26'] })
  const d = md[1] as any
  assert.equal(d.t, 'details')
  assert.equal(d.open, false)
  assert.deepEqual(d.summary, ['Release ', { t: 'b', kids: ['notes'] }])
  assert.deepEqual(d.blocks[0], { t: 'p', inl: [{ t: 'i', kids: ['Sourced from ', { t: 'a', href: 'https://x.dev/r?a=1&b=2', kids: ['releases'] }, '.'] }] })
  const q = d.blocks[1]
  assert.equal(q.t, 'quote')
  assert.deepEqual(q.blocks[0], { t: 'h', level: 2, inl: ['v26'] })
  const items = q.blocks[1].items
  assert.deepEqual(items[0].blocks, [{ t: 'p', inl: ['fix "asar" by ', { t: 'a', href: 'https://github.com/claude', kids: [{ t: 'code', text: '@claude' }] }] }])
  assert.deepEqual(items[1].blocks[1], { t: 'list', ordered: true, start: 1, items: [{ task: undefined, blocks: [{ t: 'p', inl: ['one'] }] }, { task: undefined, blocks: [{ t: 'p', inl: ['two'] }] }] })
  assert.deepEqual(d.blocks[2], { t: 'details', open: true, summary: ['Inner'], blocks: [{ t: 'p', inl: ['deep'] }] })
  assert.deepEqual(md.slice(2), [{ t: 'p', inl: [{ t: 'br' }] }, { t: 'p', inl: [{ t: 'img', src: 'docs/a.gif', alt: 'the demo' }] }])
  // code stays as written: a span's tags, a fence's, <code>'s entities as text; prose keeps a tag it doesn't know
  assert.deepEqual(markdown('use `<details>` and `&amp;` in Vec<String>', true), [{ t: 'p', inl: ['use ', { t: 'code', text: '<details>' }, ' and ', { t: 'code', text: '&amp;' }, ' in Vec<String>'] }])
  assert.deepEqual(markdown('```html\n<details><summary>x</summary></details>\n```', true), [{ t: 'code', lang: 'html', text: '<details><summary>x</summary></details>' }])
  assert.deepEqual(markdown('<code>&lt;div&gt;</code> &lt;b&gt;', true), [{ t: 'p', inl: [{ t: 'code', text: '<div>' }, ' <b>'] }])
  assert.deepEqual(markdown('<pre>a &lt; b\n`x`</pre>', true), [{ t: 'code', lang: '', text: 'a < b\n`x`' }])
  assert.deepEqual(markdown('<script>alert(1)</script>hi <span>there</span>', true), [{ t: 'p', inl: ['hi there'] }])
  assert.deepEqual(markdown('<a href="javascript:alert(1)">x</a>', true)[0], { t: 'p', inl: [{ t: 'a', href: 'javascript:alert%281%29', kids: ['x'] }] }) // a link the renderers never follow
  assert.deepEqual(markdown('add <b>CSV</b> <details>'), [{ t: 'p', inl: ['add <b>CSV</b> <details>'] }], 'without html (what people and agents say): tags stay text')
  assert.deepEqual(markdown('<a href="https://x.dev/a b(c)">x</a>', true)[0], { t: 'p', inl: [{ t: 'a', href: 'https://x.dev/a%20b%28c%29', kids: ['x'] }] })
  assert.deepEqual(markdown('see https://x.dev/?a=1&amp;b=2 &amp; <a data-href="no" href="https://y.dev">y</a><code></code>', true), [{ t: 'p', inl: ['see ', { t: 'a', href: 'https://x.dev/?a=1&b=2', kids: ['https://x.dev/?a=1&b=2'] }, ' & ', { t: 'a', href: 'https://y.dev', kids: ['y'] }] }])
  assert.deepEqual(markdown('a\0b', true), [{ t: 'p', inl: ['ab'] }]) // a NUL of its own is no marker
  // a stray backtick is no code span past its paragraph: the HTML after it still reads
  assert.deepEqual(markdown("don't ` here\n\n<details><summary>N</summary>\n\n<a href=\"https://x.dev\">x</a> `c`\n</details>", true)[1], { t: 'details', open: false, summary: ['N'], blocks: [{ t: 'p', inl: [{ t: 'a', href: 'https://x.dev', kids: ['x'] }, ' ', { t: 'code', text: 'c' }] }] })
  assert.deepEqual(markdown('</details> <summary>x</summary>\n\ntext', true), [{ t: 'p', inl: ['text'] }]) // strays: nothing
})

test('lineBreaks: a card\'s line breaks kept (a link at a line\'s end too), not in a fence, a heading or before a list', () => {
  const h = markdownHtml(lineBreaks('Report ready: **59**\nhttps://example.com/r\nlast\n\n- a\n- b\n\n# T\nx\n```\nc1\nc2\n```'))
  assert.match(h, /<p>Report ready: <strong>59<\/strong><br> ?<a href="https:\/\/example.com\/r"[^>]*>https:\/\/example.com\/r<\/a><br> ?last<\/p>/)
  assert.doesNotMatch(h, /<li>[^<]*<br>|a<br>/) // a list's items stay as they are
  assert.match(h, /<h1>T<\/h1><p>x<\/p>/)
  assert.match(h, /<pre><code>c1\nc2<\/code><\/pre>/)
  assert.doesNotMatch(markdownHtml(lineBreaks('one\\\ntwo  \nthree')), /&lt;br|<br><br>/) // a break already: not another
})

test('tableAs: Copy a table as Markdown, CSV or HTML', async () => {
  const { markdown, tableAs } = await import('../src/shared/markdown.ts')
  const b = markdown('| Endpoint | p95 | Errors |\n|:--|--:|:-:|\n| `/login` | 120 | 0.1% |\n| [search](https://x.dev) | 4,80 | a "b" \\| c |')[0] as any
  assert.equal(b.t, 'table')
  assert.equal(tableAs(b, 'md'), '| Endpoint | p95 | Errors |\n| :--- | ---: | :---: |\n| /login | 120 | 0.1% |\n| search | 4,80 | a "b" \\| c |')
  assert.equal(tableAs(b, 'csv'), 'Endpoint,p95,Errors\n/login,120,0.1%\nsearch,"4,80","a ""b"" | c"')
  const h = tableAs(b, 'html')
  assert.match(h, /^<table><thead><tr><th style="text-align:left">Endpoint<\/th><th style="text-align:right">p95<\/th><th style="text-align:center">Errors<\/th><\/tr><\/thead><tbody>/)
  assert.match(h, /<td style="text-align:left"><code>\/login<\/code><\/td>/)
  assert.match(h, /a &#34;b&#34; \| c/)
  assert.doesNotMatch(tableAs(markdown('| a |\n|---|\n| <script>x</script> |')[0] as any, 'html'), /<script>/, 'escaped')
})

test("ghRefs: an answer's #812, owner/repo#12, PR 812, PRs 812 and 815, issue 12 as GitHub links; a date, C#7, a path's and no repo's stay text", () => {
  const at = (n: number, k = 'issues', r = 'me/laki') => `https://github.com/${r}/${k}/${n}`
  assert.deepEqual(ghRefs('Fixed in #812, see acme/api#12.', 'me/laki'), ['Fixed in ', { text: '#812', href: at(812) }, ', see ', { text: 'acme/api#12', href: at(12, 'issues', 'acme/api') }, '.'])
  assert.deepEqual(ghRefs('PRs 812 and 815 are open', 'me/laki'), ['PRs ', { text: '812', href: at(812, 'pull') }, ' and ', { text: '815', href: at(815, 'pull') }, ' are open'])
  assert.deepEqual(ghRefs('PRs 812, 815 and #820', 'me/laki').filter(x => typeof x !== 'string').map(x => (x as { text: string }).text), ['812', '815', '#820'])
  assert.deepEqual(ghRefs('issue 12 and pull request 13', 'me/laki'), ['issue ', { text: '12', href: at(12) }, ' and pull request ', { text: '13', href: at(13, 'pull') }])
  for (const t of ['Released PR 12, 2024', 'C#7 and abc#12', 'see src/foo/bar#12', 'color #0a0', 'a&#12;'])
    assert.deepEqual(ghRefs(t, 'me/laki'), [t], t)
  assert.deepEqual(ghRefs('no repo #5 but o/r#6'), ['no repo #5 but ', { text: 'o/r#6', href: at(6, 'issues', 'o/r') }])
  assert.deepEqual(ghRefs('see example.com/docs#3', 'me/laki'), ['see example.com/docs#3']) // a site's anchor, not a repo's
  // in code and in a link it's never text the Reader splits: inline() keeps those apart
  assert.deepEqual(inline('`#812` and [PR 9](https://x.y)').map(x => (typeof x === 'string' ? 'text' : x.t)), ['code', 'text', 'a'])
})

test("math: Pandoc's dollar rules ($5 and $10 stay text), $$ on its own lines a block, as written in a page of text", () => {
  const m = (tex: string, display?: boolean) => ({ t: 'math', tex, ...(display && { display }) })
  assert.deepEqual(inline('Euler: $e^{i\\pi}+1=0$, and $x$.'), ['Euler: ', m('e^{i\\pi}+1=0'), ', and ', m('x'), '.'])
  for (const t of ['costs $5 and $10 now', 'US$5 and US$10', '$ x$ and $x $', 'a $ b', '$$ $$']) assert.deepEqual(inline(t), [t], t)
  assert.deepEqual(inline('pay \\$5 here $a\\$b$'), ['pay $5 here ', m('a\\$b')], 'escaped: a dollar; in TeX: its own')
  assert.deepEqual(inline('`$x$` is code'), [{ t: 'code', text: '$x$' }, ' is code'])
  assert.deepEqual(inline('inline $$a^2$$ here'), ['inline ', m('a^2', true), ' here'])
  assert.deepEqual(markdown('Before\n\n$$\n\\int_0^1 x\\,dx\n- 1\n$$\n\nAfter'), [{ t: 'p', inl: ['Before'] }, { t: 'math', tex: '\\int_0^1 x\\,dx\n- 1' }, { t: 'p', inl: ['After'] }], 'a line like a list item inside it stays TeX')
  assert.deepEqual(markdown('$$ a+b $$'), [{ t: 'math', tex: 'a+b' }])
  assert.deepEqual(markdown('$$a$$ then text'), [{ t: 'p', inl: [m('a', true), ' then text'] }])
  assert.deepEqual(markdown('$$ unclosed\n\nnext'), [{ t: 'p', inl: ['$$ unclosed'] }, { t: 'p', inl: ['next'] }], 'a blank line ends it')
  assert.equal(markdownHtml('Area $\\pi r^2$\n\n$$\nx<y\n$$'), '<p>Area $\\pi r^2$</p><p>$$x&#60;y$$</p>')
})

test("loneRef: a line that is only a link, a picture, a backticked path or a bare absolute one (a bot's page: its card)", () => {
  const one = (s: string) => (b => (b.t === 'p' ? loneRef(b.inl) : undefined))(markdown(s)[0])
  assert.deepEqual(one('/Users/x/.laki/bots/a1/artifacts/audit.html'), { ref: '/Users/x/.laki/bots/a1/artifacts/audit.html', as: 'code' })
  assert.deepEqual(one('`/tmp/a.html`'), { ref: '/tmp/a.html', as: 'code' })
  assert.deepEqual(one('[page](/tmp/a.html)'), { ref: '/tmp/a.html', as: 'a' })
  assert.equal(one('see /tmp/a.html'), undefined)
  assert.equal(one('a/b.html'), undefined)
})
