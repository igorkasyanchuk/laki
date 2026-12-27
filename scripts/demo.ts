// A throwaway demo world for trying the UI: temp LAKI_HOME and HOME, a temp git repo, fake claude/codex/gh
// (test/fakes) first on PATH, and a daemon serving the dev renderer origin. Prints the URL to open.
//   node --experimental-strip-types scripts/demo.ts [dir]      stop: LAKI_HOME=<dir>/data laki stop
// LAKI_DEMO_RICH=1: more to show (the README's GIF): three projects in colors, groups, a PR per workspace with its
// checks, reviewers and authors' pictures (GitHub's own octocat and hubot, dependabot)
import './leave-tab.ts'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { crc32, deflateSync } from 'node:zlib'
import { pdf } from '../test/onePdf.ts'
import { zip } from '../test/zip.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
const home = process.argv[2] ?? mkdtempSync('/tmp/laki-demo-')
mkdirSync(home, { recursive: true })
const repo = join(home, 'shop')
// LAKI_DEV_ORIGIN: another renderer port than 5199 (the URL printed is its first)
const origins = process.env.LAKI_DEV_ORIGIN || 'http://127.0.0.1:5199,http://localhost:5199'
Object.assign(process.env, {
  HOME: home,
  LAKI_HOME: join(home, 'data'),
  // <dir>/bin: link test/cloudflared there to try Expose to the world
  PATH: `${join(home, 'bin')}:${join(root, 'test/fakes')}:${dirname(process.execPath)}:/usr/bin:/bin:/usr/sbin:/sbin`,
  SHELL: join(root, 'test/fakes/tsh'),
  FAKE_LOG: join(home, 'fake.log'),
  FAKE_TURN_MS: '4000',
  FAKE_SCRIPT: join(home, 'scripts.json'),
  FAKE_GH: join(home, 'gh'),
  LAKI_DEV_ORIGIN: origins,
  GIT_AUTHOR_NAME: 'demo',
  GIT_AUTHOR_EMAIL: 'demo@example.invalid',
  GIT_COMMITTER_NAME: 'demo',
  GIT_COMMITTER_EMAIL: 'demo@example.invalid',
})
for (const k of Object.keys(process.env)) if (k.startsWith('CLAUDE') || k.startsWith('ELECTRON_')) delete process.env[k]
// what each workspace's agent says (test/fakes/script.cjs): the real one's look, a summary for its finished card, no
// echo of its arguments or the temp folder's path
const script = (summary: string, ...lines: string[]) => ({ summary, lines })
writeFileSync(
  join(home, 'scripts.json'),
  JSON.stringify({
    'fix-cart-total': script('Totals round to cents now, so 0.1 + 0.2 shows as 0.30. Added a test for it.', '⏺ Read(src/cart.js)\n  ⎿  Read 6 lines', '⏺ Update(src/cart.js)\n  ⎿  Updated src/cart.js with 2 additions and 1 removal', '⏺ Write(src/cart.test.js)\n  ⎿  Wrote 2 lines', '⏺ Bash(npm test)\n  ⎿  ✔ 4 tests passed'),
    'checkout-flow': script('The checkout is one page now: address, delivery and payment.', '⏺ Read(src/checkout.js)\n  ⎿  Read 31 lines', '⏺ Update(src/checkout.js)\n  ⎿  Updated src/checkout.js with 18 additions and 9 removals'),
    'rate-limiter': script('Added a rate limiter to the public API: 60 requests a minute per key.', '⏺ Read(server.js)\n  ⎿  Read 48 lines', '⏺ Write(src/limit.js)\n  ⎿  Wrote 38 lines', '⏺ Update(server.js)\n  ⎿  Updated server.js with 3 additions', '⏺ Bash(npm test)\n  ⎿  ✔ 12 tests passed'),
    'webhook-retries': script('Failed webhooks retry five times, waiting 1, 2, 4, 8 and 16 seconds.', '• Explored\n  └ Read webhooks.js', '• Edited webhooks.js (+31 -4)', '• Ran npm test\n  └ 9 passed'),
    'onboarding-screens': script('Built the three onboarding screens: Welcome, Permissions and Ready.', '⏺ Read(App.tsx)\n  ⎿  Read 22 lines', '⏺ Write(screens/Welcome.tsx)\n  ⎿  Wrote 64 lines', '⏺ Write(screens/Permissions.tsx)\n  ⎿  Wrote 71 lines', '⏺ Update(App.tsx)\n  ⎿  Updated App.tsx with 9 additions and 2 removals'),
    'push-notifications': script('Push notifications are in, behind a switch in Settings.', '• Explored\n  └ Read App.tsx', '• Edited notify.ts (+56 -0)'),
    '*': script('Done.'),
  }),
)
// a chat's token use over the last days, outside Laki (the Usage page's rows: its scan reads every agent chat here)
const used = (d: number, id: string, i: number, o: number) => `${JSON.stringify({ type: 'assistant', timestamp: new Date(Date.now() - d * 864e5).toISOString(), cwd: '/Users/demo/code/shop', requestId: `r_${id}`, message: { id, model: 'claude-opus-5-5', usage: { input_tokens: i, output_tokens: o } } })}\n`
mkdirSync(join(home, '.claude/projects/-Users-demo-code-shop'), { recursive: true })
writeFileSync(join(home, '.claude/projects/-Users-demo-code-shop/demo-usage.jsonl'), used(3, 'u1', 42000, 3100) + used(1, 'u2', 18000, 2400) + used(0, 'u3', 26000, 1900))
const { appToken, ensureDaemon, rpc } = await import('../src/shared/conn.ts')

const git = (...a: string[]) => execFileSync('git', a, { cwd: repo })
// a PR with a failing check, for the status bar and the info panel
mkdirSync(join(home, 'gh'), { recursive: true })
const ago = (s: number) => new Date(Date.now() - s * 1000).toISOString()
const check = (name: string, conclusion: string, status = 'COMPLETED', secs = 0) => ({ __typename: 'CheckRun', name, status, conclusion, detailsUrl: `https://github.com/acme/shop/actions/runs/1/job/${name.length}`, startedAt: ago(600), completedAt: status === 'COMPLETED' ? ago(600 - secs) : '0001-01-01T00:00:00Z' })
writeFileSync(
  join(home, 'gh/pr.json'),
  JSON.stringify({
    number: 42, state: 'OPEN', url: 'https://github.com/acme/shop/pull/42', title: 'Cart: totals with discounts', author: { login: 'ann' }, isDraft: false,
    headRefOid: 'abc123', reviewDecision: 'CHANGES_REQUESTED', mergeable: 'CONFLICTING', additions: 120, deletions: 14, updatedAt: ago(3600),
    reviews: [{ author: { login: 'carol' }, state: 'APPROVED' }, { author: { login: 'bob' }, state: 'CHANGES_REQUESTED' }],
    body: '## Summary\n\nAdds **discount codes** to the cart, checked at `total()`.\n\n- percent and fixed discounts\n- one code per order\n- tests for both\n\n## Testing\n\n```sh\nnpm test\n```\n\nSee [the design doc](https://example.invalid/design) for the rules.',
    statusCheckRollup: [check('lint', 'SUCCESS', 'COMPLETED', 18), check('test (node 22)', 'FAILURE', 'COMPLETED', 72), check('build', 'SUCCESS', 'COMPLETED', 141), check('e2e', '', 'IN_PROGRESS'), check('deploy preview', 'SKIPPED')],
  }),
)
// the failing check's log (Info's Log) and gh pr checks' answer (its Send to the agent)
const step = (name: string, lines: string[]) => lines.map(l => `test (node 22)\t${name}\t${ago(60)} ${l}`)
writeFileSync(
  join(home, 'gh/run.log'),
  [
    ...step('Run npm ci', ['added 312 packages in 9s']),
    ...step('Run npm test', ['> shop@1.0.0 test', '> node --test', '', '\x1b[32m✔ total sums prices\x1b[0m (0.8ms)', '\x1b[31m✖ total rounds to cents\x1b[0m (1.2ms)', '  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:', '', '  0.30000000000000004 !== 0.3', '', '      at TestContext.<anonymous> (file:///home/runner/work/shop/shop/src/cart.test.js:4:10)', 'ℹ tests 2', 'ℹ pass 1', 'ℹ fail 1', '##[error]Process completed with exit code 1.']),
  ].join('\n') + '\n',
)
writeFileSync(join(home, 'gh/checks.json'), JSON.stringify([{ name: 'test (node 22)', bucket: 'fail', link: check('test (node 22)', 'FAILURE').detailsUrl }]))
// review threads, for the side panel's Review tab; the PR's files as you've marked them viewed, for Changes
const said = (login: string, body: string, secs = 7200) => ({ author: { login, __typename: 'User' }, authorAssociation: 'MEMBER', body, createdAt: ago(secs) })
writeFileSync(
  join(home, 'gh/graphql.json'),
  JSON.stringify({ data: { viewer: { login: 'demo' }, repository: { pullRequest: { id: 'PR_demo', files: { nodes: [{ path: 'src/cart.js', viewerViewedState: 'VIEWED' }, { path: 'src/cart.test.js', viewerViewedState: 'UNVIEWED' }], pageInfo: { hasNextPage: false } }, reviewThreads: { nodes: [
    { id: 't1', isResolved: false, isOutdated: false, path: 'src/cart.js', line: 2, comments: { nodes: [said('ann', 'Round to cents before summing, or `0.1 + 0.2` shows up in totals:\n\n```suggestion\n  const cents = items.reduce((s, i) => s + Math.round(i.price * 100), 0)\n```')] } },
    { id: 't2', isResolved: false, isOutdated: true, path: 'src/cart.test.js', line: 5, comments: { nodes: [said('bob', 'Add a case for an empty cart.'), said('demo', 'On it.', 600)] } },
    { id: 't3', isResolved: true, isOutdated: false, path: 'README.md', line: 1, comments: { nodes: [said('ann', 'Typo.')] } },
    { id: 't4', isResolved: false, isOutdated: false, path: 'src/cart.js', line: 3, comments: { nodes: [{ ...said('dana', 'Would `Math.round(cents) / 100` read clearer here?', 3000), authorAssociation: 'NONE' }] } }, // not a member: the full review shows it, the agent never gets it
  ] },
  // the full review's GitHub tab: the conversation and the reviews' summaries (prTalk)
  comments: { nodes: [{ author: { login: 'carol' }, body: 'Thanks! The discount rules look right to me.', createdAt: ago(5400), url: 'https://github.com/acme/shop/pull/42#issuecomment-1' }] },
  reviews: { nodes: [{ author: { login: 'carol' }, body: '', state: 'APPROVED', submittedAt: ago(5000), url: 'https://github.com/acme/shop/pull/42#pullrequestreview-1' }, { author: { login: 'bob' }, body: 'A test for the empty cart, please.', state: 'CHANGES_REQUESTED', submittedAt: ago(4000), url: 'https://github.com/acme/shop/pull/42#pullrequestreview-2' }] },
  } } } }),
)
mkdirSync(join(repo, 'src'), { recursive: true })
git('init', '-q', '-b', 'main')
writeFileSync(join(repo, 'README.md'), '# shop\n\nA tiny shop.\n')
writeFileSync(join(repo, 'src/cart.js'), 'export function total(items) {\n  return items.reduce((s, i) => s + i.price, 0)\n}\n')
writeFileSync(
  join(repo, '.laki.json'),
  JSON.stringify({ setup: 'echo installing deps…; sleep 2; echo done', teardown: 'echo bye', run: `exec node -e 'require("http").createServer((q,r)=>r.end("shop on "+process.env.PORT)).listen(process.env.PORT,()=>console.log("http://localhost:"+process.env.PORT))'` }, null, 2),
)
git('add', '-A')
git('commit', '-qm', 'init')
// a second author in the base, for the full review's blame; origin for Open on remote
writeFileSync(join(repo, 'src/cart.js'), 'export function total(items) {\n  return items.reduce((s, i) => s + i.price, 0)\n}\n\nexport const empty = () => []\n')
execFileSync('git', ['commit', '-qam', 'An empty cart'], { cwd: repo, env: { ...process.env, GIT_AUTHOR_NAME: 'Bob Builder' } })
git('remote', 'add', 'origin', 'git@github.com:acme/shop.git')

const info = await ensureDaemon({}, true) // S1: as the app: its token, which the page needs (yours)
const p = await rpc('projectAdd', { path: repo })
await rpc('projectTrust', { id: p.id, hash: (await rpc<{ hash: string }>('projectTrust', { id: p.id })).hash }) // its .laki.json, as you would in the app
const a = await rpc('wsNew', { project: p.id, preset: 'claude', name: 'fix-cart-total', prompt: 'fix the cart total rounding' })
const b = await rpc('wsNew', { project: p.id, preset: 'codex', name: 'dark-mode' })
const c = await rpc('wsNew', { project: p.id, preset: 'claude', name: 'checkout-flow' })
for (const w of [a, b, c]) await rpc('tabNew', { ws: w.id })
// LAKI_DEMO_MANY=30: that many workspaces in all (the window's redraws with a long sidebar), each a claude tab and a shell
for (let i = 4; i <= Number(process.env.LAKI_DEMO_MANY ?? 0); i++) await rpc('tabNew', { ws: (await rpc<{ id: string }>('wsNew', { project: p.id, preset: 'claude', name: `more-${i}` })).id })
await new Promise(r => setTimeout(r, 3000))
// some changes to look at in the diff
writeFileSync(join(a.path, 'src/cart.js'), 'export function total(items) {\n  const cents = items.reduce((s, i) => s + Math.round(i.price * 100), 0)\n  return cents / 100\n}\n\nexport const empty = () => []\n')
writeFileSync(join(a.path, 'src/cart.test.js'), "import { total } from './cart.js'\nconsole.assert(total([{ price: 0.1 }, { price: 0.2 }]) === 0.3)\n")
await rpc('run', { ws: a.id, anyway: true }) // its port may be your own Laki's
// what its agents kept: the status bar's Artifacts
const kept = (await rpc<{ workspaces: { id: string; storage?: string }[] }>('state')).workspaces.find(w => w.id === a.id)?.storage
// a Word document (the walk's art-doc): a heading, two items, a table
function docx() {
  const p = (t: string, pr = '') => `<w:p><w:pPr>${pr}</w:pPr><w:r><w:t>${t}</w:t></w:r></w:p>`
  const li = (t: string) => p(t, '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>')
  const row = (...c: string[]) => `<w:tr>${c.map(x => `<w:tc>${p(x)}</w:tc>`).join('')}</w:tr>`
  const body = `${p('Q4 plan', '<w:outlineLvl w:val="0"/>')}${p('What the shop ships before the holidays.')}${li('Coupons at checkout')}${li('Dark mode')}<w:tbl>${row('Month', 'Orders')}${row('October', '1,204')}</w:tbl>`
  return zip({ 'word/document.xml': `<?xml version="1.0"?><w:document xmlns:w="w"><w:body>${body}</w:body></w:document>` })
}
if (kept) for (const [f, text] of [['smoke/report.md', '# Smoke test\n\nAll pages load.\n'], ['smoke/home.txt', 'home ok\n'], ['links.md', '- https://example.invalid/artifact\n'], ['reports/totals.pdf', pdf(2)], ['reports/plan.docx', docx()]]) mkdirSync(dirname(join(kept, f)), { recursive: true }), writeFileSync(join(kept, f), text)
// a page's two screenshots, before and after (laki_show: the evals' and test:ui's): a bar, a card, its button moved
function png(w: number, h: number, at: (x: number, y: number) => [number, number, number]) {
  const raw = Buffer.concat(Array.from({ length: h }, (_, y) => Buffer.from([0, ...Array.from({ length: w }, (_, x) => at(x, y)).flat()])))
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data])
    const [len, crc] = [Buffer.alloc(4), Buffer.alloc(4)]
    len.writeUInt32BE(data.length), crc.writeUInt32BE(crc32(body))
    return Buffer.concat([len, body, crc])
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(w, 0), head.writeUInt32BE(h, 4), head.set([8, 2], 8)
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
if (kept) for (const [f, btn, left] of [['cart-before', [150, 158, 170], 60], ['cart-after', [46, 125, 250], 420]] as const) {
  mkdirSync(join(kept, 'screenshots'), { recursive: true })
  writeFileSync(join(kept, `screenshots/${f}.png`), png(640, 400, (x, y) => (y < 48 ? [32, 38, 52] : x > 40 && x < 600 && y > 80 && y < 360 ? (x > left && x < left + 150 && y > 300 && y < 340 ? [...btn] : [255, 255, 255]) : [238, 241, 246])))
}
await rpc('send', { target: c.id, text: 'ask before deleting' })
if (process.env.LAKI_DEMO_RICH) {
  type W = { id: string; branch: string; path: string }
  const pr = (branch: string, o: Record<string, unknown>) => writeFileSync(join(home, 'gh', `pr-${branch.replace(/\//g, '_')}.json`), JSON.stringify({ state: 'OPEN', isDraft: false, headRefOid: 'def456', reviewDecision: '', mergeable: 'MERGEABLE', mergeStateStatus: 'CLEAN', updatedAt: ago(1800), reviews: [], body: '', ...o }))
  const pass = [check('lint', 'SUCCESS', 'COMPLETED', 21), check('test', 'SUCCESS', 'COMPLETED', 95), check('build', 'SUCCESS', 'COMPLETED', 130)]
  const repoOf = (name: string, file: string) => {
    const dir = join(home, name)
    mkdirSync(dir, { recursive: true })
    for (const a of [['init', '-q', '-b', 'main'], ['remote', 'add', 'origin', `git@github.com:acme/${name}.git`]]) execFileSync('git', a, { cwd: dir })
    writeFileSync(join(dir, file), `// ${name}\n`)
    execFileSync('git', ['add', '-A'], { cwd: dir })
    execFileSync('git', ['commit', '-qm', 'init'], { cwd: dir })
    return dir
  }
  const ws = async (project: string, name: string, preset: string, prompt?: string) => rpc<W>('wsNew', { project, preset, name, ...(prompt && { prompt }) })
  // shop: the PRs to look at, a group each way
  await rpc('projectSet', { id: p.id, color: 'orange', icon: 'cart' })
  const d = await ws(p.id, 'deps-bump', 'none')
  pr(a.branch, { ...JSON.parse(readFileSync(join(home, 'gh/pr.json'), 'utf8')), author: { login: 'octocat' }, reviews: [{ author: { login: 'hubot' }, state: 'CHANGES_REQUESTED' }] })
  pr(b.branch, { number: 57, url: 'https://github.com/acme/shop/pull/57', title: 'Dark mode for the storefront', author: { login: 'octocat' }, reviewDecision: 'APPROVED', reviews: [{ author: { login: 'hubot' }, state: 'APPROVED' }], additions: 342, deletions: 61, statusCheckRollup: pass })
  pr(d.branch, { number: 61, url: 'https://github.com/acme/shop/pull/61', title: 'Bump vite from 6.2 to 6.3', author: { login: 'app/dependabot', is_bot: true }, additions: 12, deletions: 12, statusCheckRollup: [check('lint', 'SUCCESS', 'COMPLETED', 19), check('test', '', 'IN_PROGRESS')] })
  pr(c.branch, { number: 63, url: 'https://github.com/acme/shop/pull/63', title: 'One-page checkout', author: { login: 'hubot' }, isDraft: true, additions: 88, deletions: 9, statusCheckRollup: [check('lint', 'SUCCESS', 'COMPLETED', 17)] })
  const sep = (name: string, color: string) => ({ id: `sep-${name.toLowerCase().replace(/\W/g, '')}`, name, color })
  const [review, build] = [sep('In review', 'blue'), sep('Building', 'green')]
  await rpc('projectSet', { id: p.id, seps: [review, build], rows: [review.id, a.id, b.id, d.id, build.id, c.id] })
  // api and mobile: two more projects, an agent at work in each
  const api = await rpc<{ id: string }>('projectAdd', { path: repoOf('api', 'server.js') })
  await rpc('projectSet', { id: api.id, color: 'teal', icon: 'server' })
  const rl = await ws(api.id, 'rate-limiter', 'claude', 'add a rate limiter to the public API')
  const wh = await ws(api.id, 'webhook-retries', 'codex', 'retry failed webhooks with backoff')
  pr(rl.branch, { number: 108, url: 'https://github.com/acme/api/pull/108', title: 'Rate limit the public API', author: { login: 'octocat' }, reviewDecision: 'APPROVED', reviews: [{ author: { login: 'hubot' }, state: 'APPROVED' }, { author: { login: 'octocat' }, state: 'COMMENTED' }], additions: 214, deletions: 30, statusCheckRollup: pass })
  pr(wh.branch, { number: 111, url: 'https://github.com/acme/api/pull/111', title: 'Retry failed webhooks with backoff', author: { login: 'hubot' }, reviewDecision: 'REVIEW_REQUIRED', additions: 97, deletions: 4, statusCheckRollup: [check('lint', 'SUCCESS', 'COMPLETED', 20), check('test', 'FAILURE', 'COMPLETED', 64), check('build', 'SUCCESS', 'COMPLETED', 120)] })
  const mob = await rpc<{ id: string }>('projectAdd', { path: repoOf('mobile', 'App.tsx') })
  await rpc('projectSet', { id: mob.id, color: 'purple', icon: 'smartphone' })
  const ob = await ws(mob.id, 'onboarding-screens', 'claude', 'build the three onboarding screens')
  const pn = await ws(mob.id, 'push-notifications', 'codex', 'ask before adding push notifications')
  pr(ob.branch, { number: 24, url: 'https://github.com/acme/mobile/pull/24', title: 'Onboarding: three screens', author: { login: 'octocat' }, isDraft: true, additions: 410, deletions: 2, statusCheckRollup: [check('lint', 'SUCCESS', 'COMPLETED', 25), check('test', '', 'IN_PROGRESS')] })
  pr(pn.branch, { number: 27, url: 'https://github.com/acme/mobile/pull/27', title: 'Push notifications', author: { login: 'hubot' }, reviewDecision: 'APPROVED', reviews: [{ author: { login: 'octocat' }, state: 'APPROVED' }], additions: 156, deletions: 18, statusCheckRollup: pass })
  for (const w of [api, mob]) await rpc('projectTrust', { id: w.id, hash: (await rpc<{ hash: string }>('projectTrust', { id: w.id })).hash }).catch(() => {})
  await rpc('prRefresh', {}).catch(() => {})
}
console.log(JSON.stringify({ home, token: appToken(), url: `${origins.split(',')[0]}/#port=${info.port}&token=${appToken() ?? info.token}` }))
