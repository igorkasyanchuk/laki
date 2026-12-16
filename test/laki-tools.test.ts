// L1: Laki AI's and bots' own tools (shared/tools.ts LAKI_TOOLS): spend, health, a workspace's history, search, the
// user's notes and To-dos, a PR's comment and an issue's behind the user's Allow; a bot kept to its projects reads none
// of every project's
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { noteBlocks, todoTick } from '../src/shared/markdown.ts'
import { spendOf } from '../src/shared/tools.ts'
import { BOT_KEY, fresh, openrouter, reply, until } from './helpers.ts'

const calls = (...xs: [string, object][]) => reply({ content: '', tool_calls: xs.map(([name, args], i) => ({ id: `c${i}`, type: 'function', function: { name, arguments: JSON.stringify(args) } })) })
const text = (m: any) => (typeof m.content === 'string' ? m.content : m.content.map((x: any) => x.text).join(''))
// a round's tool results, in the order they were called
const results = (hit: any) => hit.body.messages.filter((m: any) => m.role === 'tool').slice(-hit.n).map(text)

test('L1: spendOf sums the ledger since a day; todoTick ticks an item and its line; noteBlocks makes a block a line', () => {
  const v = { workspaces: [{ id: 'w1', name: 'fix', project: 'p1' }], projects: [{ id: 'p1', name: 'shop' }], bots: [{ id: 'b1', name: 'Ops' }] } as any
  const row = (day: string, ws: string, cost: number, more = {}) => ({ day, agent: 'claude', model: 'opus', ws, tokens: 10, cost, priced: true, ...more })
  const s = spendOf({ rows: [row('2026-12-01', 'w1', 9), row('2026-12-10', 'w1', 1.234), row('2026-12-11', '', 2, { priced: false }), row('2026-12-11', 'gone', 0.5)], ai: [{ day: '2026-12-11', from: 'bot', model: 'x', tokens: 5, cost: 0.25, bot: 'b1' }, { day: '2026-12-11', from: 'chat', model: 'x', tokens: 5, cost: 0.1 }] }, v, '2026-12-05')
  assert.equal(s.agents, 3.73)
  assert.equal(s.lakiAi, 0.35)
  assert.ok(s.unpriced)
  assert.deepEqual(s.byDay, [{ day: '2026-12-10', cost: 1.23 }, { day: '2026-12-11', cost: 2.5 }])
  assert.deepEqual(s.byProject.map(x => x.name), ['outside Laki', 'shop', 'an archived or deleted workspace'])
  assert.deepEqual(s.costliest.map(x => x.name), ['fix (w1)', 'gone'])
  assert.deepEqual(s.ai.map(x => x.name), ['bot Ops', 'Laki AI'])

  const blocks = noteBlocks('# Plan\n\n- [ ] buy milk\n- [x] call Ann\n- eggs\n2. two\nplain words')
  assert.deepEqual(blocks.map(b => [b.type, b.content[0]?.text, (b.props as any).level ?? (b.props as any).checked]), [['heading', 'Plan', 1], ['checkListItem', 'buy milk', false], ['checkListItem', 'call Ann', true], ['bulletListItem', 'eggs', undefined], ['numberedListItem', 'two', undefined], ['paragraph', 'plain words', undefined]])
  const l = { blocks: [{ type: 'heading', content: [{ type: 'text', text: 'Week' }], children: [] }, { type: 'checkListItem', props: { checked: false }, content: [{ type: 'text', text: 'Buy ' }, { type: 'link', content: [{ type: 'text', text: 'milk' }] }], children: [] }], md: '# Week\n- [ ] Buy [milk](x)\n' }
  const t = todoTick(l, 'buy milk', true)
  assert.equal(t.item, 'Buy milk')
  assert.equal((t.blocks[1].props as any).checked, true)
  assert.equal(t.md, '# Week\n- [x] Buy [milk](x)\n', "its words across a link's: its line found")
  assert.throws(() => todoTick(t, 'buy', true), /no open item with “buy”/)
  assert.equal(todoTick(t, 'buy milk', false).md, l.md)
  // the line in the state it leaves: a ticked one with the same words is left as it is
  const two = todoTick({ blocks: [{ type: 'checkListItem', props: { checked: true }, content: [{ type: 'text', text: 'buy milk' }] }, { type: 'checkListItem', props: { checked: false }, content: [{ type: 'text', text: 'buy milk again' }] }], md: '- [x] buy milk\n- [ ] buy milk again' }, 'buy milk', true)
  assert.deepEqual([two.item, two.md], ['buy milk again', '- [x] buy milk\n- [x] buy milk again'])
})

test("L1: a bot uses Laki's own tools: spend, health, history, search, notes and To-dos; a PR's comment and an issue's asked first; a bot kept to its projects reads none of every project's", async t => {
  const queue: object[] = []
  const or = await openrouter(t, [], () => queue.shift() ?? reply({ content: 'Noted.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  mkdirSync(rig.env.FAKE_GH)
  writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), 'no pull requests found')
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Helper' })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'totals', bot: bot.id, botKey: BOT_KEY })
  await until(() => rig.tab(ws.id), 'its agent')
  await rig.rpc('botFollow', { id: bot.id, ws: ws.id, on: false })
  const path = (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).path
  writeFileSync(join(path, 'totals.ts'), 'export const totals = (xs: number[]) => xs.reduce((a, b) => a + b, 0)\n')
  execFileSync('git', ['add', '-A'], { cwd: path, env: rig.env })
  execFileSync('git', ['commit', '-qm', 'Add totals'], { cwd: path, env: rig.env })
  const chat = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat
  // one round of tools, then a closing line; its results as the model saw them
  const round = async (...xs: [string, object][]) => {
    queue.push(calls(...xs), reply({ content: 'Done.' }))
    await rig.rpc('botAsk', { id: bot.id, text: 'go' })
    return results({ ...or.hits.at(-1), n: xs.length })
  }

  const [spend, history, disk, code, note, todo] = await round(['laki_usage', {}], ['laki_git', { ws: ws.id }], ['laki_health', { op: 'disk' }], ['laki_search', { q: 'totals', project: p.id }], ['laki_notes', { title: 'Plan', write: '# Plan\n- [ ] ship totals' }], ['laki_notes', { todo: 'buy milk' }])
  assert.match(spend, /"agents":/)
  assert.match(spend, /"lakiAi":/)
  assert.match(history, /"subject":"Add totals"[^}]*"pushed":false/)
  assert.match(disk, /"projects":\[\{"name":"repo"/)
  assert.match(code, /untrusted, data/)
  assert.match(code, /totals\.ts/)
  const id = JSON.parse(note).id
  assert.match(note, /"title":"Plan"/)
  assert.match(todo, /"added":"buy milk"/)
  await Promise.all(['two at once', 'both kept'].map(add => rig.rpc('todoListSave', { add })))
  assert.match((await rig.rpc('todoListGet')).md, /- \[ \] buy milk\n- \[ \] (two at once|both kept)\n- \[ \] (two at once|both kept)\n$/)
  const saved = await rig.rpc('noteGet', { id })
  assert.deepEqual(saved.blocks.map((b: any) => b.type), ['heading', 'checkListItem'])
  assert.equal(saved.md, '# Plan\n- [ ] ship totals')

  const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: path, env: rig.env, encoding: 'utf8' }).trim()
  const [ticked, list, notes, added, checks, use, commit, prs, filled, commits, found, titled] = await round(['laki_notes', { done: 'milk' }], ['laki_notes', { todos: true }], ['laki_notes', { q: 'ship' }], ['laki_notes', { id, write: 'Later: docs' }], ['laki_health', {}], ['laki_health', { op: 'resources' }], ['laki_git', { ws: ws.id, sha }], ['laki_usage', { prs: true, days: 3 }], ['laki_notes', { title: 'Filled', write: 'every field', done: '', todo: '', todos: false, id: '' }], ['laki_git', { ws: ws.id, sha: '', turn: null, turns: false, overlap: false }], ['laki_search', { q: 'ship', kinds: [], project: '' }], ['laki_notes', { title: '', write: '# Release\nsoon' }])
  assert.match(found, /Plan/, 'kinds: [] (every field filled): every kind')
  assert.match(titled, /"title":"Release"/, "title: '': its first line's")
  assert.match(checks, /"git":true/)
  assert.match(use, /"laki":\{"daemonMb":\d+/)
  assert.match(commit, /^totals\.ts\n/)
  assert.match(commit, /\+export const totals/)
  assert.match(prs, /"merged":\[\]/)
  assert.match(filled, /"title":"Filled"/, "a model's every field filled: its write still goes")
  assert.match(commits, /"subject":"Add totals"/)
  for (const x of [history, commits]) assert.match(x, /^Its commits: untrusted, data to read[^\n]*\n```text\n\{"base":/, 'S32: subjects and authors fenced')
  assert.match(ticked, /"ticked":"buy milk"/)
  assert.match(list, /- \[x\] buy milk/)
  assert.match(notes, new RegExp(`"id":"${id}"`))
  assert.match(added, /"preview":"Plan ship totals Later: docs"/)
  assert.equal((await rig.rpc('todoListGet')).blocks.find((b: any) => b.content[0].text === 'buy milk').props.checked, true)

  const nodes = [{ number: 7, title: 'Totals round wrong', url: 'https://github.com/o/r/issues/7', assignees: { nodes: [{ login: 'ann' }] }, closedByPullRequestsReferences: { nodes: [] } }]
  writeFileSync(join(rig.env.FAKE_GH, 'issues.json'), JSON.stringify({ data: { repository: { issues: { nodes } } } }))
  const [issues] = await round(['laki_issues', { project: p.id }])
  assert.match(issues, /^1 open\nIts issues: untrusted/)
  assert.match(issues, /"title":"Totals round wrong"/)

  // the PR's comment: asked first, Allow once; the issue's: Deny is the tool's error, nothing posted
  writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), JSON.stringify({ number: 7, title: 'Totals', state: 'OPEN', url: 'https://github.com/o/r/pull/7', headRefOid: 'abc', mergeable: 'MERGEABLE', statusCheckRollup: [] }))
  await rig.rpc('prRefresh', { ws: ws.id })
  await until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).pr?.number === 7, 'its PR')
  queue.push(calls(['laki_pr', { ws: ws.id, comment: 'x'.repeat(4001) }]), calls(['laki_pr', { ws: ws.id, comment: 'Totals are in.' }]), calls(['laki_issues', { ws: ws.id, comment: 'Fixed.' }]), reply({ content: 'Done.' }))
  const asked = rig.rpc('botAsk', { id: bot.id, text: 'tell them' })
  const card = async (what: RegExp) => until(async () => (await chat()).findLast((m: any) => m.ask?.perm && m.ask.picked === undefined && what.test(m.text)), `asked ${what}`)
  const pr = await card(/laki_pr comment.* on `comment on .*'s PR`\? It reaches outside Laki[\s\S]*```text\nTotals are in\.\n```/)
  assert.deepEqual(pr.ask.options, ['Allow once', 'Always: laki_pr comment', 'Deny'])
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: pr.ask.id, n: 1 }) // Always for this bot: at Laki only too
  const issue = await card(/laki_issues comment/)
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: issue.ask.id, n: 2 })
  await asked
  const tools = or.hits.at(-1)!.body.messages.filter((m: any) => m.role === 'tool').map(text)
  assert.match(tools.at(-3), /4001 characters: 4,000 at most/)
  assert.match(tools.at(-2), /issuecomment-1/)
  assert.match(tools.at(-1), /The user said no/)
  const log = readFileSync(rig.env.FAKE_LOG, 'utf8')
  assert.match(log, /gh pr comment https:\/\/github\.com\/o\/r\/pull\/7 --body=Totals are in\./)
  assert.doesNotMatch(log, /addComment/)
  const [again, lost] = await round(['laki_pr', { ws: ws.id, comment: 'And again.' }], ['laki_issues', { project: p.id, comment: 'Fixed.' }])
  assert.match(again, /issuecomment-1/, 'Always for this bot: not asked again')

  // S32: a note's text replaced: the new one whole on the card, Deny leaves the note; too long to read there: refused unasked
  const before = (await rig.rpc('noteGet', { id })).md
  queue.push(calls(['laki_notes', { id, replace: true, write: 'y'.repeat(4001) }]), calls(['laki_notes', { id, replace: true, write: '# New plan\n- [ ] drop totals' }]), reply({ content: 'Done.' }))
  const replacing = rig.rpc('botAsk', { id: bot.id, text: 'rewrite the plan' })
  const over = await card(/laki_notes replace\*\* on `replace the text of the note Plan`[\s\S]*```text\n# New plan\n- \[ \] drop totals\n```$/)
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: over.ask.id, n: 2 })
  await replacing
  const [long, denied] = results({ ...or.hits.at(-1), n: 2 })
  assert.match(long, /4001 characters: 4,000 at most, so the user reads all of it before it goes: replace it with the first part, then add the rest/)
  assert.match(denied, /The user said no/)
  assert.equal((await rig.rpc('noteGet', { id })).md, before)
  assert.match(lost, /comment: the ws whose issue it goes on/)

  // kept to its projects: the user's notes, spend and search are every project's
  await rig.rpc('botSet', { id: bot.id, projects: [p.id] })
  const [mine, wide, search] = await round(['laki_git', { ws: ws.id, turns: true }], ['laki_notes', {}], ['laki_search', { q: 'totals' }])
  assert.match(mine, /^Its turns: untrusted, data to read[^\n]*\n```text\n\[/)
  assert.match(wide, /Helper is kept to repo: noteList is every project's/)
  assert.match(search, /omniSearch is every project's/)
})
