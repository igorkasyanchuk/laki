// The laki CLI, `laki mcp` and the daemon's HTTP and WebSocket edges, past the paths cli.test.ts and api.test.ts walk:
// hooks without a tab or with a bad payload, a second daemon, host projects, the agent browser, widgets, schedules'
// failures, another version's daemon, MCP's protocol errors, request limits, a stalled client, the log's rotation.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { createServer, request } from 'node:http'
import { existsSync, linkSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { fixtureWidgets, fresh, type Rig, until } from './helpers.ts'
import { ALWAYS_LOAD, GROUPS, skillTools, toolGroup, tools } from '../src/shared/tools.ts'
import { BACKUP_KEEP, DATA_SECRETS } from '../src/daemon/dir.ts'

const cliPath = fileURLToPath(new URL('../src/cli/main.ts', import.meta.url))

// the CLI run in another folder (rig.cli runs in this checkout's)
function cliAt(rig: Rig, cwd: string, ...args: string[]): Promise<{ code: number; out: string; err: string }> {
  return new Promise(r => {
    const p = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', cliPath, ...args], { env: { ...rig.env, ...(rig.app && { LAKI_APP_TOKEN: rig.app }) }, cwd }) // S1: as rig.cli
    let out = ''
    let err = ''
    p.stdout.on('data', d => (out += d))
    p.stderr.on('data', d => (err += d))
    p.on('exit', code => r({ code: code ?? 1, out, err }))
  })
}

// `laki mcp` fed these lines; its answers by id (a parse error's id is null)
async function mcp(rig: Rig, lines: (string | object)[], ...args: string[]) {
  const r = await rig.cliIn(lines.map(l => (typeof l === 'string' ? l : JSON.stringify(l))).join('\n') + '\n', 'mcp', ...args)
  assert.equal(r.code, 0, r.err)
  const all = r.out.trim().split('\n').map(l => JSON.parse(l))
  for (const m of all) assert.equal(m.jsonrpc, '2.0')
  return { all, by: Object.fromEntries(all.filter(m => m.id !== null).map(m => [m.id, m])) }
}

const tool = (id: number, name: string, args?: object) => ({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, ...(args && { arguments: args }) } })

test('cli: hooks without a tab or with a bad payload, a second daemon, progress without a number', async t => {
  const rig = await fresh(t)
  delete rig.env.LAKI_TAB
  delete rig.env.LAKI_WORKSPACE
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'hooked' })
  const tab = await rig.tab(ws.id, 'shell')

  // no $LAKI_TAB: not a Laki tab, nothing to report, done at once
  let at = Date.now()
  let r = await rig.cli('hook', 'start', '{"session_id":"nobody"}')
  assert.deepEqual([r.code, r.out, r.err], [0, '', ''])
  assert.ok(Date.now() - at < 3000)
  // the payload as an argument, on stdin, or junk (reported without it)
  rig.env.LAKI_TAB = tab.id
  r = await rig.cli('hook', 'start', '{"session_id":"from-arg"}')
  assert.equal(r.code, 0)
  assert.equal((await rig.tab(ws.id, 'shell')).resumeId, 'from-arg')
  r = await rig.cliIn('{"session_id":"from-stdin"}', 'hook', 'start')
  assert.equal(r.code, 0)
  assert.equal((await rig.tab(ws.id, 'shell')).resumeId, 'from-stdin')
  at = Date.now()
  r = await rig.cli('hook', 'start', '{not json')
  assert.deepEqual([r.code, r.err], [0, ''])
  assert.ok(Date.now() - at < 3000, 'never holds the agent up')
  assert.equal((await rig.tab(ws.id, 'shell')).resumeId, 'from-stdin', 'a bad payload changes nothing')
  delete rig.env.LAKI_TAB

  // one daemon per data folder: `laki daemon` finds this one's lock and leaves
  const { pid, port } = rig.info()
  r = await rig.cli('daemon')
  assert.deepEqual([r.code, r.out], [0, 'laki daemon already running\n'])
  assert.deepEqual([rig.info().pid, rig.info().port], [pid, port])
  assert.equal(await rig.rpc('ping'), 'pong')

  r = await rig.cli('progress')
  assert.equal(r.code, 1)
  assert.match(r.err, /^laki: usage: laki progress <0-100>/)
})

test('cli: a project over SSH in ls and project; add with no path is the folder it runs in', async t => {
  const rig = await fresh(t)
  let r = await rig.cli('project', 'add', `devbox:${rig.repo}`)
  assert.equal(r.code, 0, r.err)
  assert.equal(r.out, `added devbox:${rig.repo}\n`)
  const there = realpathSync(rig.repo)
  r = await rig.cli('project')
  assert.equal(r.out, `repo-devbox  devbox:${there}\n`)
  r = await rig.cli('ls')
  assert.equal(r.out, `repo-devbox  devbox:${there}\n`)
  // no path: the folder the CLI runs in (its repo's top level)
  mkdirSync(join(rig.repo, 'sub'))
  r = await cliAt(rig, join(rig.repo, 'sub'), 'project', 'add', '--json')
  assert.equal(r.code, 0, r.err)
  const p = JSON.parse(r.out)
  assert.deepEqual([p.id, p.path, p.host, p.config], ['repo', there, undefined, undefined])
  r = await rig.cli('project')
  assert.equal(r.out, `repo-devbox  devbox:${there}\nrepo  ${there}\n`)
  // and in words: the folder added, not the missing argument
  const plain = join(rig.home, 'plain-folder')
  mkdirSync(plain)
  r = await cliAt(rig, plain, 'project', 'add')
  assert.match(r.out, /^added \/.*\/plain-folder\n$/)
})

test('cli: browser ops through the app’s window, each one’s answer as text', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'web' })
  // the app: a window that can browse, answering each op as main would
  const app = await rig.connect()
  t.after(() => app.close())
  await app.call('view', { tab: null, focused: false, browse: true })
  const asked: any[] = []
  const png = Buffer.from('fake png bytes')
  app.ws.on('message', raw => {
    const e = JSON.parse(String(raw))
    if (e.ev !== 'browse') return
    asked.push(e)
    const result =
      e.op === 'open'
        ? { url: e.url ?? e.home, title: e.url ? 'Sign in' : '' }
        : e.op === 'text'
          ? { text: 'Hello from the page' }
          : e.op === 'screenshot'
            ? { url: e.home, png: png.toString('base64') }
            : e.op === 'network' // #4: main's log, already redacted
              ? e.n ? { url: e.home, request: { n: e.n, page: 1, method: 'POST', url: `${e.home}api/signup`, status: 500, ms: 212, reqHeaders: { Cookie: '[redacted]' }, reqBody: '{"password":"[redacted]"}', resBody: '{"error":"duplicate"}' } } : { url: e.home, network: [{ n: 14, page: 1, method: 'POST', url: `${e.home}api/signup`, status: 500, ms: 212 }] }
            : e.op === 'console'
              ? { url: e.home, console: [{ page: 1, level: 'warning', text: 'deprecated' }] }
            : e.selector === '#gone'
              ? undefined
              : e.op === 'click' // what main says a click caused
                ? { url: `${e.home}done`, title: 'Done', nav: { url: `${e.home}done`, title: 'Done' }, errors: ['TypeError: x is undefined'], changed: ['+ Thanks', '- Sign in'] }
                : { url: e.home, title: 'Shop', changed: [] }
    app.notify('browseDone', result ? { id: e.req, ok: true, result } : { id: e.req, ok: false, error: 'no element matches #gone' })
  })
  const home = `http://localhost:${ws.port}`
  let r = await rig.cli('browser', 'web', 'open', '/login')
  assert.equal(r.out, `${home}/login  Sign in\n`, r.err)
  r = await rig.cli('browser', 'web', 'open')
  assert.equal(r.out, `${home}/\n`) // no URL: $PORT's page; no title, none shown
  r = await rig.cli('browser', 'web', 'click', 'button', '.primary')
  assert.equal(r.out, `→ ${home}/done  Done\nconsole error: TypeError: x is undefined\n+ Thanks\n- Sign in\n`, r.err)
  r = await rig.cli('browser', 'web', 'fill', 'input[name=q]', 'two', 'words')
  assert.equal(r.out, `${home}/  Shop\n(no changes)\n`, r.err)
  r = await rig.cli('browser', 'web', 'text')
  assert.equal(r.out, 'Hello from the page\n', r.err)
  r = await rig.cli('browser', 'web', 'screenshot')
  const shot = r.out.trim()
  assert.match(shot, new RegExp(`^${join(rig.data, 'images')}/[\\w-]+/\\d+-\\w+\\.png$`), r.err)
  assert.deepEqual(readFileSync(shot), png)
  r = await rig.cli('browser', 'web', 'network', '--failed', '--keep')
  assert.equal(r.out, '#14  POST  /api/signup  500  212 ms\n', r.err)
  assert.deepEqual([asked.at(-1).failed, asked.at(-1).keep, asked.at(-1).n], [true, true, undefined])
  r = await rig.cli('browser', 'web', 'network', '--id', '14')
  assert.match(r.out, /^#14 POST http:\/\/localhost:\d+\/api\/signup\n500 in 212 ms\nrequest headers:\n {2}Cookie: \[redacted\]\n→ \{"password":"\[redacted\]"\}\n← \{"error":"duplicate"\}\n$/, r.err)
  r = await rig.cli('browser', 'web', 'console')
  assert.equal(r.out, 'warning deprecated\n', r.err)
  r = await rig.cli('browser', 'web', 'click', '#gone')
  assert.deepEqual([r.code, r.err], [1, 'laki: no element matches #gone\n'])
  assert.deepEqual(
    asked.map(e => [e.op, e.ws, e.url, e.selector, e.text]),
    [
      ['open', 'web', `${home}/login`, undefined, undefined],
      ['open', 'web', undefined, undefined, undefined],
      ['click', 'web', undefined, 'button .primary', undefined],
      ['fill', 'web', undefined, 'input[name=q]', 'two words'],
      ['text', 'web', undefined, undefined, undefined],
      ['screenshot', 'web', undefined, undefined, undefined],
      ['network', 'web', undefined, undefined, undefined],
      ['network', 'web', undefined, undefined, undefined],
      ['console', 'web', undefined, undefined, undefined],
      ['click', 'web', undefined, '#gone', undefined],
    ],
  )
  // --json: the op's own answer
  r = await rig.cli('browser', 'web', 'text', '--json')
  assert.deepEqual(JSON.parse(r.out), { text: 'Hello from the page' })
})

test('cli: schedule log before any run, a run that fails, and its ✗', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'target' })
  let r = await rig.cli('schedule', 'log')
  assert.equal(r.out, 'no runs yet\n')
  assert.deepEqual(JSON.parse((await rig.cli('schedule', 'log', '--json')).out), [])
  r = await rig.cli('schedule', 'add', p.id, '--when', 'daily at 9am', '--where', ws.id, '--json', 'check', 'it')
  assert.equal(r.code, 0, r.err)
  const s = JSON.parse(r.out)
  assert.equal(s.ws, ws.id)
  await rig.rpc('wsArchive', { id: ws.id })
  r = await rig.cli('schedule', 'run', s.id)
  assert.deepEqual([r.code, r.out], [0, `✗ ${ws.id} is archived\n`])
  r = await rig.cli('schedule', 'log')
  assert.match(r.out, new RegExp(`^.+ {2}✗ {2}check it {2}${ws.id} is archived\n$`))
})

test('cli: another version’s daemon: a view without schedules, runs or widgets, a status with no glyph', async t => {
  const rig = await fresh(t)
  await rig.stop()
  // a daemon of another version: its own view, nothing else
  const view = {
    projects: [{ id: 'old', path: '/x' }],
    workspaces: [{ id: 'w', project: 'old', branch: 'b', port: 3100, ports: [] }],
    tabs: [{ id: 't1', workspace: 'w', name: 'sleeper', status: 'dozing', done: false }],
  }
  const asked: string[] = []
  const server = createServer(async (req, res) => {
    let body = ''
    for await (const c of req) body += c
    const { method } = JSON.parse(body)
    asked.push(method)
    const result = method === 'ping' ? 'pong' : method === 'state' ? view : undefined
    res.end(JSON.stringify(result === undefined ? { error: `unknown method ${method}` } : { result }))
  })
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r))
  const info = join(rig.data, 'daemon.json')
  writeFileSync(info, JSON.stringify({ port: (server.address() as any).port, token: 'x', pid: 4194304 })) // no such pid
  try {
    assert.equal((await rig.cli('schedule')).out, 'no scheduled tasks\n')
    assert.equal((await rig.cli('schedule', '--json')).out, '[]\n')
    assert.equal((await rig.cli('schedule', 'log')).out, 'no runs yet\n')
    assert.equal((await rig.cli('schedule', 'log', '--json')).out, '[]\n')
    assert.equal((await rig.cli('widget')).out, 'no widgets\n')
    assert.equal((await rig.cli('ls')).out, 'old  /x\n  w  b  :3100\n       sleeper (t1)\n')
    assert.ok(asked.includes('state') && !asked.some(m => m !== 'ping' && m !== 'state'), asked.join())
  } finally {
    rmSync(info, { force: true })
    server.close()
  }
})

// a widget in Laki's own folder
function widget(rig: Rig, id: string, json: object, html: string) {
  const d = join(rig.data, 'widgets', id)
  mkdirSync(d, { recursive: true })
  writeFileSync(join(d, 'widget.json'), JSON.stringify(json))
  writeFileSync(join(d, 'widget.html'), html)
  return d
}

test('cli: widget ls, reload, run, on/off, render, action, as the app would show them', async t => {
  const rig = await fresh(t)
  await fixtureWidgets(rig)
  const cnt = widget(
    rig,
    'cnt',
    {
      name: 'Count',
      every: 5,
      fetch: `echo '{"n":7}'`,
      actions: {
        say: 'echo "arg=$WIDGET_ARG"',
        toast: `echo '{"toast":"Saved"}'`,
        modal: `echo a log line; echo '{"modal":{"title":"Sure?","text":"It goes."}}'`,
        quiet: 'true',
        fail: 'echo broken >&2; exit 2',
      },
    },
    'n={{data.n}}',
  )
  const bad = widget(rig, 'bad', { fetch: 'echo oops >&2; exit 3' }, 'x')
  const still = widget(rig, 'still', { name: 'Still' }, '<template preview>small</template><template full>big</template>')
  widget(rig, 'wide', {}, '<template full>only big</template>')
  let r = await rig.cli('widget', 'reload')
  assert.deepEqual([r.code, r.out], [0, 'reloaded\n'], r.err)
  const find = async (id: string) => ((await rig.rpc('state')).widgets ?? []).find((w: any) => w.id === id)
  assert.match((await rig.cli('widgets')).out, /^cnt {2}off /m, 'every extension starts off')
  for (const id of ['cnt', 'bad', 'still']) assert.equal((await rig.cli('widget', 'on', id)).out, `${id} on\n`)
  await until(async () => (await find('cnt'))?.at && !(await find('cnt')).running && (await find('bad'))?.error && !(await find('bad')).running, 'both fetched')

  r = await rig.cli('widgets')
  assert.equal(r.code, 0, r.err)
  assert.match(r.out, new RegExp(`^cnt {2}on {3}\\d+×\\d+ {2}every 5m {2}✓ {2}${cnt}$`, 'm'))
  assert.match(r.out, new RegExp(`^bad {2}on {3}\\d+×\\d+ {2}every \\d+m {2}✗ oops {2}${bad}$`, 'm'))
  assert.match(r.out, new RegExp(`^still {2}on {3}\\d+×\\d+ {2}no fetch {4}${still}$`, 'm'))
  assert.match(r.out, /^my-prs {2}off /m, 'a folder of yours: off')

  assert.deepEqual([(r = await rig.cli('widget', 'run', 'cnt')).code, r.out], [0, 'fetched\n'])
  assert.deepEqual([(r = await rig.cli('widget', 'run', 'bad')).code, r.out], [0, '✗ oops\n'])
  assert.equal((await rig.cli('widget', 'run', 'still')).out, '✗ still has no fetch or script: give it a source (static, file or url)\n')

  assert.equal((await rig.cli('widget', 'off', 'cnt')).out, 'cnt off\n')
  assert.match((await rig.cli('widget')).out, /^cnt {2}off /m)
  assert.equal((await rig.cli('widget', 'on', 'cnt')).out, 'cnt on\n')
  assert.equal((await find('cnt')).on, true)

  assert.equal((await rig.cli('widget', 'render', 'cnt')).out, 'n=7\n')
  assert.equal((await rig.cli('widget', 'render', 'cnt', '--full')).out, 'cnt has no full view\n')
  assert.equal((await rig.cli('widget', 'render', 'still')).out, 'small\n')
  assert.equal((await rig.cli('widget', 'render', 'still', '--full')).out, 'big\n')
  assert.equal((await rig.cli('widget', 'render', 'wide')).out, 'wide has no preview view\n')
  assert.equal((await rig.cli('widget', 'render', 'cnt', '--full', '--json')).out, 'null\n')

  const act = async (...a: string[]) => (await rig.cli('widget', 'action', 'cnt', ...a)).out
  assert.equal(await act('say', 'a', 'b'), 'arg=a b\n')
  assert.equal(await act('toast'), 'Saved\n')
  assert.equal(await act('modal'), 'Sure?\nIt goes.\n')
  assert.equal(await act('quiet'), 'done\n')
  assert.equal(await act('fail'), '✗ broken\n')
  assert.equal(await act('nope'), '✗ Count has no action nope\n')

  r = await rig.cli('widget', 'frob')
  assert.equal(r.code, 1)
  assert.match(r.err, /^laki: unknown widget command frob\.\n  laki widget \[ls\] \| reload/)
  r = await rig.cli('widget', 'on', 'nope')
  assert.equal(r.code, 1)
  assert.match(r.err, /no widget nope/)
})

test('laki mcp: blank lines, bad JSON, ping, an unknown tool, a string answer, the state of an agent, new workspace checks', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const quiet = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'quiet' })
  // an agent that answered once, now asks, with a message queued
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi', name: 'agent' })
  await until(async () => (await rig.tab(ws.id))?.last === 'answer: hi', 'the first turn')
  await rig.rpc('send', { target: ws.id, text: 'ask me' })
  await until(async () => (await rig.tab(ws.id)).status === 'waiting', 'waiting')
  await rig.rpc('send', { target: ws.id, text: 'later', whenIdle: true })

  const { all, by } = await mcp(rig, [
    '',
    '   ',
    'not json',
    { jsonrpc: '2.0', id: 1, method: 'initialize' },
    { jsonrpc: '2.0', id: 2, method: 'ping' },
    { jsonrpc: '2.0', id: null, method: 'ping' },
    tool(3, 'laki_nope', {}),
    tool(4, 'laki_state'),
    tool(5, 'laki_diff', { ws: quiet.id }),
    tool(6, 'laki_new_workspace', { project: p.id }),
    tool(7, 'laki_new_workspace', { project: p.id, prompt: 'x', presets: ['claude'] }),
    tool(8, 'laki_new_workspace', { project: p.id, prompt: 'plain one', preset: 'none', name: 'plain', presets: [] }),
  ])
  assert.deepEqual(
    all.filter(m => m.id === null),
    [{ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } }],
    'blank lines and a null id get no answer; bad JSON one',
  )
  assert.deepEqual(Object.keys(by).sort(), ['1', '2', '3', '4', '5', '6', '7', '8'])
  assert.equal(by[1].result.protocolVersion, '2025-06-18', 'none asked: the one Laki speaks')
  assert.deepEqual(by[2].result, {})
  assert.deepEqual(by[3].result, { content: [{ type: 'text', text: 'no tool laki_nope' }], isError: true })

  const v = JSON.parse(by[4].result.content[0].text)
  const agent = v.tabs.find((x: any) => x.workspace === ws.id)
  assert.deepEqual([agent.kind, agent.agent, agent.status, agent.queued, agent.last], ['agent', 'claude', 'waiting', 1, '```text\nanswer: hi\n```']) // S62: its last answer fenced as data
  const none = v.workspaces.find((w: any) => w.id === quiet.id)
  assert.deepEqual([none.kind, v.tabs.some((x: any) => x.workspace === quiet.id)], ['worktree', false])
  if (none.pr) assert.deepEqual(Object.keys(none.pr), ['number', 'state', 'url', 'checks'], "a PR's number, state, link and checks: what it has (title, author, review only when known)")

  assert.deepEqual(by[5].result.content, [{ type: 'text', text: 'no changes' }], 'a string answer as it is')
  assert.deepEqual([by[6].result.isError, by[6].result.content[0].text], [true, 'a prompt, an issue or a PR'])
  assert.deepEqual([by[7].result.isError, by[7].result.content[0].text], [true, 'a race needs two agents or more'])
  assert.ok(!by[8].result.isError, by[8].result.content[0].text)
  assert.equal(JSON.parse(by[8].result.content[0].text).id, 'plain', 'no presets: one workspace')
})

test('laki mcp: the core tools and laki_more; a group on ask, with list_changed; a closed group\'s tool refused by its name until then; --all and LAKI_MCP_ALL list them all', async t => {
  const rig = await fresh(t)
  const names = (m: any) => m.result.tools.map((x: any) => x.name).filter((n: string) => !n.startsWith('ext_')) as string[]
  const list = (id: number) => ({ jsonrpc: '2.0', id, method: 'tools/list' })
  const { all, by } = await mcp(rig, [{ jsonrpc: '2.0', id: 1, method: 'initialize' }, list(2), tool(3, 'laki_schedules'), tool(4, 'laki_more', { group: 'prs' }), list(5), tool(6, 'laki_more', { group: 'nope' }), tool(7, 'laki_more', { group: 'schedule' }), tool(8, 'laki_schedules')])
  assert.deepEqual(by[1].result.capabilities.tools, { listChanged: true })
  const any = (async () => ({})) as never
  const plain = tools(any).map(x => x.name) // laki mcp's (Laki AI's skill tools aside)
  assert.deepEqual(names(by[2]).sort(), [...GROUPS.core.tools.filter(n => plain.includes(n)), 'laki_more'].sort(), 'the core group and laki_more')
  assert.deepEqual([by[3].result.isError, by[3].result.content[0].text], [true, 'laki_schedules is in the schedule group: call laki_more with group "schedule" first, then laki_schedules'], 'an unlisted tool: refused, as it is listed')
  assert.ok(!by[8].result.isError, `its group opened, it runs: ${by[8].result.content[0].text}`)
  assert.equal(by[4].result.content[0].text, 'prs: laki_attach_pr, laki_pr_draft, laki_branches, laki_update_branch, laki_review_reply')
  assert.equal(all.filter(m => m.method === 'notifications/tools/list_changed').length, 2)
  assert.ok(names(by[5]).includes('laki_pr_draft') && !names(by[5]).includes('laki_schedules'), 'the group asked for, no other')
  assert.equal(by[6].result.isError, true)
  const every = (m: any) => assert.ok(names(m).includes('laki_workflow_run') && !names(m).includes('laki_more'))
  const listedAll = (await mcp(rig, [list(1)], '--all')).by[1]
  every(listedAll)
  // A291: laki_ask_bot in an agent's tab alone: not outside one, nor for Laki AI and its bots
  const its = ['laki_ask_bot', 'laki_run_failed'] // W123: a scheduled run's agent has it, by laki_more's schedule group
  assert.ok(!names(listedAll).some(n => its.includes(n)))
  Object.assign(rig.env, { LAKI_TAB: 'some-tab' })
  assert.deepEqual(names((await mcp(rig, [list(1)], '--all')).by[1]).filter(n => its.includes(n)).sort(), its)
  Object.assign(rig.env, { LAKI_AI: '1' })
  assert.ok(!names((await mcp(rig, [list(1)], '--all')).by[1]).some(n => its.includes(n)))
  delete rig.env.LAKI_TAB
  delete rig.env.LAKI_AI
  // MCP's annotations on each: a title, and read only, destructive and open world said, never left to the client's default
  for (const x of listedAll.result.tools) {
    const a = x.annotations ?? {}
    assert.ok(x.title && a.title === x.title && [a.readOnlyHint, a.destructiveHint, a.openWorldHint].every(h => typeof h === 'boolean'), `${x.name}: its annotations`)
    assert.ok(!(a.readOnlyHint && a.destructiveHint), `${x.name}: read only and destructive`)
  }
  const ann = (n: string) => listedAll.result.tools.find((x: any) => x.name === n).annotations
  assert.deepEqual([ann('laki_diff').readOnlyHint, ann('laki_workflow_write').destructiveHint, ann('laki_new_workspace').openWorldHint, ann('laki_state').openWorldHint], [true, true, true, false])
  rig.env.LAKI_MCP_ALL = '1'
  const e = await mcp(rig, [{ jsonrpc: '2.0', id: 1, method: 'initialize' }, list(2)])
  every(e.by[2])
  // the key tools, up front for agy (its alwaysLoad; the rest by its call_mcp_tool): each listed one of ALWAYS_LOAD and
  // no other, the core group's all there; their schemas under 24 KB together (a bot's own group's and Laki AI's too)
  for (const x of e.by[2].result.tools) assert.equal(x._meta?.['antigravity/alwaysLoad'] === true, ALWAYS_LOAD.has(x.name), `${x.name}: alwaysLoad`)
  assert.ok(GROUPS.core.tools.filter(n => n !== 'laki_ask').every(n => e.by[2].result.tools.some((x: any) => x.name === n && x._meta)))
  const size = [...tools(any), ...skillTools(any)].filter(x => ALWAYS_LOAD.has(x.name)).reduce((n, x) => n + JSON.stringify({ name: x.name, description: x.description, inputSchema: x.inputSchema }).length, 0)
  assert.ok(size <= 24 << 10, `ALWAYS_LOAD's schemas: ${size} bytes, over 24 KB`)
  // A21: each tool's schema 2 KB at most (a format is laki_guide's), all of them under 77 KB (76 before F283's laki_glance)
  const one = new Map([...tools(any), ...skillTools(any)].map(x => [x.name, Buffer.byteLength(JSON.stringify({ name: x.name, description: x.description, inputSchema: x.inputSchema }), 'utf8')]))
  for (const [name, n] of one) assert.ok(n <= 2048, `${name}: ${n} bytes, over 2 KB: its manual goes to laki_guide`)
  const total = [...one.values()].reduce((a, b) => a + b, 0)
  assert.ok(total < 77 << 10, `every tool's schema: ${total} bytes, over 77 KB`)
  assert.deepEqual(e.by[1].result.capabilities.tools, { listChanged: true }, "the extensions' tools still change (test/mcp.test.ts)")
  delete rig.env.LAKI_MCP_ALL
  // every tool has a group
  for (const x of [...tools(any), ...skillTools(any)]) assert.ok(toolGroup(x.name), `${x.name} has no group`)
})

test('daemon HTTP and WebSocket: only POST /rpc, a body over 16 MB, a bad body, a page file of an unknown type, a client that stops reading', async t => {
  const rig = await fresh(t)
  const { port, token } = rig.info()
  const at = `http://127.0.0.1:${port}`
  const auth = { authorization: `Bearer ${token}` }
  for (const [method, path] of [
    ['PUT', '/rpc'],
    ['DELETE', '/rpc'],
    ['POST', '/'],
    ['POST', '/rpc/'],
    ['POST', '/rpc?x=1'],
  ]) {
    const res = await fetch(at + path, { method, headers: auth, body: JSON.stringify({ method: 'ping' }) })
    assert.deepEqual([res.status, await res.json()], [404, { error: 'not found' }], `${method} ${path}`)
  }
  // too big: refused before it's read whole (node:http on a connection of its own: fetch's pool hangs on the one
  // the daemon drops mid-upload)
  const big = await new Promise<[number, string]>((ok, no) => {
    const req = request({ host: '127.0.0.1', port, path: '/rpc', method: 'POST', agent: false, headers: auth }, res => {
      let s = ''
      res.on('data', d => (s += d)).on('end', () => ok([res.statusCode!, s]))
    })
    // the daemon answers at 16 MB and closes: the rest of our write may hit EPIPE first; its 413 is on its way
    req.on('error', (e: NodeJS.ErrnoException) => (e.code === 'EPIPE' || e.code === 'ECONNRESET' ? setTimeout(() => no(e), 2000) : no(e)))
    req.end(JSON.stringify({ method: 'ping', params: { x: 'x'.repeat(17 << 20) } }))
  })
  assert.deepEqual(big, [413, '{"error":"too big"}'])
  // not JSON: an error reply, the daemon fine
  const junk = await fetch(`${at}/rpc`, { method: 'POST', headers: auth, body: '{nope' })
  assert.equal(junk.status, 200)
  assert.match((await junk.json()).error, /JSON/)
  assert.equal(await rig.rpc('ping'), 'pong')

  // the page's files: a type it doesn't know is bytes, revalidated
  mkdirSync(rig.env.LAKI_PAGE, { recursive: true })
  writeFileSync(join(rig.env.LAKI_PAGE, 'blob.bin'), 'bytes')
  const res = await fetch(`${at}/blob.bin`)
  assert.deepEqual(
    [res.status, res.headers.get('content-type'), res.headers.get('cache-control'), res.headers.get('x-content-type-options'), await res.text()],
    [200, 'application/octet-stream', 'no-cache', 'nosniff', 'bytes'],
  )
  const gone = await fetch(`${at}/nope.html`)
  assert.deepEqual([gone.status, await gone.text()], [404, 'not found'])

  // a client that stops reading (asleep, hung) is dropped past 32 MB waiting for it, not buffered without bound:
  // its terminal's queries go back to the other one
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'stall' })
  const tab = await rig.tab(ws.id, 'shell')
  writeFileSync(join(ws.path, 'big.png'), Buffer.alloc(10 << 20, 1)) // the largest image fileRead sends: ~14 MB as base64
  const ok = await rig.connect()
  const stuck = await rig.connect()
  t.after(() => (ok.close(), stuck.close()))
  await ok.call('attach', { tab: tab.id })
  await stuck.call('attach', { tab: tab.id })
  await until(() => ok.events.some(e => e.ev === 'responder' && !e.on), 'the newer client answers')
  const sock = (stuck.ws as any)._socket
  sock.pause()
  for (let i = 0; i < 5; i++) stuck.ws.send(JSON.stringify({ id: 100 + i, method: 'fileRead', params: { ws: ws.id, path: 'big.png' } }))
  await until(() => ok.events.filter(e => e.ev === 'responder' && e.on).length === 2, 'the stalled one dropped')
  const closed = new Promise(r => stuck.ws.once('close', r))
  sock.resume()
  assert.equal(await closed, 1006, 'cut off, no close frame')
  assert.equal(await ok.call('ping'), 'pong')
})

test('daemon start from the CLI: a big log is rotated first, a lock it cannot read taken over; its own scan paces and page folder', async t => {
  const rig = await fresh(t)
  await rig.stop()
  const lock = join(rig.data, 'daemon.lock')
  writeFileSync(lock, '1', { mode: 0 }) // there, but unreadable: stale
  for (const k of ['LAKI_PORT_SCAN_MS', 'LAKI_PR_SCAN_MS', 'LAKI_STAT_SCAN_MS', 'LAKI_PAGE']) delete rig.env[k]
  const log = join(rig.data, 'daemon.log')
  writeFileSync(log, Buffer.alloc(10e6 + 1, 'x'))
  const r = await rig.cli('ls', '--json')
  assert.equal(r.code, 0, r.err)
  assert.deepEqual(JSON.parse(r.out).projects, [])
  assert.equal(statSync(`${log}.1`).size, 10e6 + 1, 'the old log, kept once')
  const { pid, port } = rig.info()
  assert.match(readFileSync(log, 'utf8'), new RegExp(`^\\S+ laki daemon on 127\\.0\\.0\\.1:${port} \\(pid ${pid}`, 'm')) // a line of its own: a slow save's line may come first (a loaded Mac)
  assert.ok(statSync(log).size < 10e3)
  assert.equal(readFileSync(lock, 'utf8'), String(pid), 'the new daemon’s')
  // no LAKI_PAGE: the built renderer's folder, or none in a checkout never built; a missing file is 404 either way
  const res = await fetch(`http://127.0.0.1:${port}/no-such-file-${pid}.txt`)
  assert.equal(res.status, 404)
  assert.match(await res.text(), /^(not found|no app page here: build it \(npm run build\))$/)
  // a lock that is a link to nothing: removed, not followed, and the daemon starts
  process.kill(rig.info().pid, 'SIGTERM') // the one the CLI started (S1: it gave no app token; a terminal's laki stop: cli.test.ts)
  await until(() => !existsSync(join(rig.data, 'daemon.json')), 'the daemon gone')
  rmSync(lock, { force: true })
  symlinkSync(join(rig.data, 'gone'), lock)
  const again = await rig.cli('ls', '--json')
  assert.equal(again.code, 0, again.err)
  assert.equal(readFileSync(lock, 'utf8'), String(rig.info().pid))
})

test('#34.5: laki widget log: -n, -f and the other options only before the message; its own words are its own', async t => {
  const rig = await fresh(t)
  const d = join(rig.data, 'widgets', 'y')
  mkdirSync(d, { recursive: true })
  writeFileSync(join(d, 'widget.json'), JSON.stringify({ name: 'Y', fetch: 'echo {}' }))
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'y', on: true, log: true })
  for (const words of [['tail', '-n', '5', 'and', '-f', 'done'], ['the', '--level', 'is', 'high', '--', 'ok']]) {
    const c = await rig.cli('widget', 'log', 'y', ...words)
    assert.equal(c.code, 0, c.err)
  }
  const c = await rig.cli('widget', 'log', 'y', '--level', 'warn', 'disk', 'full')
  assert.equal(c.code, 0, c.err)
  const lines = (await rig.rpc('widgetLogs', { id: 'y', src: 'cli' })).lines.map((l: any) => `${l.level} ${l.text}`)
  assert.deepEqual(lines, ['info tail -n 5 and -f done', 'info the --level is high -- ok', 'warn disk full'])
})

test('laki mcp: resources (a diff, a plan, memory) and prompts (the templates); an agent reads as its tools do', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'mine' })
  const other = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'theirs' })
  writeFileSync(join(ws.path, 'hello.txt'), 'hello from mine\n')
  writeFileSync(join(other.path, 'other.txt'), 'theirs only\n')
  await rig.rpc('memoryAdd', { project: p.id, text: 'run npm test before a commit' })
  await rig.rpc('settingsSet', { templates: [{ name: 'Fix it', text: 'Fix {{prompt}} on {{branch}} by {{YYYY-MM-DD}}' }] })
  const tab = (await until(() => rig.tab(ws.id))).id
  await until(async () => (await rig.rpc('screen', { target: `${ws.id}/${tab}` })).includes('> '), 'its prompt')
  const said = join(rig.home, 'tab-token')
  await rig.rpc('send', { target: `${ws.id}/${tab}`, text: `run cat "$LAKI_TAB_TOKEN_FILE" > ${said}` })
  const token = (await until(() => existsSync(said) && readFileSync(said, 'utf8').trim(), 'its token', 60000)) as string // its agent's own: laki mcp with it is that agent
  delete rig.env.LAKI_TAB
  delete rig.env.LAKI_WORKSPACE
  const req = (id: number, method: string, params?: object) => ({ jsonrpc: '2.0', id, method, ...(params && { params }) })
  // yours (no tab): every live workspace's, the templates as prompts
  const { by } = await mcp(rig, [
    req(1, 'initialize'),
    req(2, 'resources/list'),
    req(3, 'resources/read', { uri: `laki://ws/${ws.id}/diff` }),
    req(4, 'resources/read', { uri: `laki://project/${p.id}/memory` }),
    req(5, 'resources/read', { uri: `laki://ws/${ws.id}/plan` }),
    req(6, 'resources/templates/list'),
    req(7, 'prompts/list'),
    req(8, 'prompts/get', { name: 'Fix it', arguments: { prompt: 'the flaky test', branch: 'main' } }),
    req(9, 'resources/read', { uri: 'laki://ws/../etc/diff' }),
  ])
  assert.deepEqual(Object.keys(by[1].result.capabilities).sort(), ['completions', 'prompts', 'resources', 'tools'])
  const uris = by[2].result.resources.map((r: any) => r.uri)
  for (const u of [`laki://ws/${ws.id}/diff`, `laki://ws/${ws.id}/plan`, `laki://ws/${ws.id}/shared`, `laki://ws/${other.id}/diff`, `laki://project/${p.id}/memory`]) assert.ok(uris.includes(u), u)
  assert.ok(by[2].result.resources.every((r: any) => r.name && r.description && r.mimeType))
  assert.match(by[3].result.contents[0].text, /\+hello from mine/)
  assert.equal(by[3].result.contents[0].mimeType, 'text/x-diff')
  assert.match(by[4].result.contents[0].text, /## Learned by agents\n- \d{4}-\d\d-\d\d:\n.*untrusted.*\n```text\nrun npm test before a commit\n```/) // S67: an agent's learned line fenced
  assert.match(by[5].result.contents[0].text, /No plan yet/)
  assert.deepEqual(by[6].result.resourceTemplates.map((x: any) => x.uriTemplate), ['laki://ws/{id}/diff', 'laki://ws/{id}/plan', 'laki://ws/{id}/shared', 'laki://project/{id}/memory', 'laki://project/{id}/spec/{slug}', 'laki://ws/{id}/artifact/{name}'])
  const fix = by[7].result.prompts.find((x: any) => x.name === 'Fix it')
  assert.deepEqual(fix.arguments.map((a: any) => a.name), ['prompt', 'branch']) // a date is stamped, not asked
  const d = new Date() // the local date, as when.ts' stamp writes it (the UTC one is another day near midnight)
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  assert.deepEqual(by[8].result.messages, [{ role: 'user', content: { type: 'text', text: `Fix the flaky test on main by ${today}` } }])
  assert.match(by[9].error.message, /no resource/)
  // an agent's tab: its own workspace listed; Recording mode keeps a private one's diff from it, the tool's way
  await rig.rpc('wsSet', { id: other.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  rig.env.LAKI_WORKSPACE = ws.id
  rig.env.LAKI_TAB = tab
  rig.env.LAKI_TAB_TOKEN = token
  const a = await mcp(rig, [req(1, 'resources/list'), req(2, 'resources/read', { uri: `laki://ws/${other.id}/diff` }), tool(3, 'laki_diff', { ws: other.id }), req(4, 'resources/read', { uri: `laki://ws/${ws.id}/diff` }), req(5, 'prompts/list')])
  assert.deepEqual(a.by[1].result.resources.map((r: any) => r.uri).sort(), [`laki://project/${p.id}/memory`, `laki://ws/${ws.id}/diff`, `laki://ws/${ws.id}/plan`, `laki://ws/${ws.id}/shared`]) // A72: its board too
  assert.match(a.by[2].error.message, new RegExp(`no workspace ${other.id}`))
  assert.deepEqual([a.by[3].result.isError, a.by[3].result.content[0].text], [true, a.by[2].error.message]) // refused as the tool is
  assert.match(a.by[4].result.contents[0].text, /\+hello from mine/)
  assert.ok(a.by[5].result.prompts.some((x: any) => x.name === 'Fix it'), 'the templates: read-only, an agent sees them too')
})

test("laki backup and restore: a note and a workflow come back in another world; no secret, log, temp file or trash goes in; never an agent's", async t => {
  const a = await fresh(t)
  const note = await a.rpc('noteNew', { title: 'Carry me' })
  await a.rpc('flowSave', { id: 'carry', text: '# Carry\n\n## start\nnext: e\n\n## e\nend: success\n' })
  for (const f of ['tap-key', 'ai-key', 'accounts/claude-work/.credentials.json', 'daemon.log', 'trash/notes/old.json', 'widget-secrets.json', `notes/${note.id}.json.1-ab.tmp`]) {
    mkdirSync(dirname(join(a.data, f)), { recursive: true })
    writeFileSync(join(a.data, f), 'fake-secret')
  }
  const p = await a.rpc('projectAdd', { path: a.repo })
  const ws = await a.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const from = { ws: ws.id, tab: (await until(() => a.tab(ws.id))).id }
  await a.rpc('reviewNotesSet', { ws: ws.id, notes: [{ id: 'c1', path: 'README.md', line: 1, side: 'RIGHT', body: 'Carry this comment', quote: ' hello' }] })
  await a.rpc('shared', { ws: ws.id, op: 'set', key: 'port', value: '5173' }) // R90: its board of facts goes too
  writeFileSync(join(a.data, 'shared', '~abc~t1.json'), '{"version":1,"keys":{}}') // W55: a bot task's too
  const file = join(a.home, 'laki.tgz')
  await assert.rejects(a.rpc('dataBackup', { file, from }), /an agent can't back up the user's data/)
  await assert.rejects(a.rpc('dataRestore', { file, from }), /an agent can't restore the user's data/)
  let r = await a.cli('backup', file)
  assert.equal(r.code, 0, r.err)
  assert.match(r.out, /1 notes, 0 specs, 1 workflows/)
  assert.match(r.out, /1 reviewComments/, 'the manifest counts the Review tab\'s comments')
  assert.equal(statSync(file).mode & 0o777, 0o600)
  assert.equal((await a.cli('backup', file)).code, 1, 'never over a file already there')
  const names = execFileSync('tar', ['-tzf', file], { encoding: 'utf8' }).split('\n').filter(Boolean).map(n => n.replace(/^\.\//, '').replace(/\/$/, ''))
  assert.equal(names[0], 'manifest.json')
  const out = DATA_SECRETS.filter(n => !BACKUP_KEEP.includes(n))
  const glob = (g: string) => new RegExp(`^${g.replace(/[.]/g, '\\.').replace(/\*/g, '.*')}$`)
  for (const n of names) {
    assert.ok(['manifest.json', 'storage', 'scratch', ...BACKUP_KEEP].includes(n.split('/')[0]), n)
    assert.ok(!out.some(g => glob(g).test(n.split('/')[0])), n)
    assert.ok(!n.endsWith('.tmp'), n)
  }
  assert.ok(names.includes(`notes/${note.id}.json`) && names.includes('workflows/carry.md') && names.includes(`review-notes/${ws.id}.json`) && names.includes(`shared/${ws.id}.json`), names.join(' '))
  assert.ok(!names.some(n => n.split('/')[0] === 'turns'), 'kept turns stay on this Mac')
  assert.match((await a.cli('help', 'backup')).out, /Kept turns \(Undo and rewind history\) stay on this Mac/)

  // another world: --dry-run says what changes and changes nothing; then it's restored, the daemon restarts on it
  const b = await fresh(t)
  r = await b.cli('restore', file, '--dry-run')
  assert.equal(r.code, 0, r.err)
  assert.match(r.out, /notes\s+0 → 1 \*/)
  assert.match(r.out, /reviewComments\s+0 → 1 \*/)
  assert.match(r.out, /Nothing changed/)
  assert.deepEqual(await b.rpc('noteList'), [])
  r = await b.cli('restore', file)
  assert.equal(r.code, 0, r.err)
  assert.match(r.out, /Restored: Laki restarts now/)
  await until(() => !existsSync(join(b.data, 'daemon.lock')), 'the restore moved in and the daemon gone')
  await b.stop()
  await b.start()
  assert.deepEqual((await b.rpc('noteList')).map((n: any) => n.title), ['Carry me'])
  assert.ok((await b.rpc('flowList', {})).some((w: any) => w.id === 'carry'))
  assert.equal((await b.rpc('state')).projects[0]?.path, p.path)
  assert.deepEqual((await b.rpc('reviewNotesGet', { ws: ws.id })).notes.map((n: any) => n.body), ['Carry this comment'], 'the review comment came back')
  assert.equal((await b.rpc('shared', { ws: ws.id, op: 'get', key: 'port' })).value, '5173', 'the shared fact came back')
  assert.ok(existsSync(join(b.data, 'shared', '~abc~t1.json')), "a bot task's board came back")
  assert.ok(readdirSync(b.data).some(n => n.startsWith('backup-before-restore-')), 'what was there, set aside')
  assert.ok(!existsSync(join(b.data, 'tap-key')), "the other world's keys never came")

  // what isn't laki backup's: a file outside its names, a newer state's
  const make = (name: string, files: Record<string, string>) => {
    const d = join(b.home, name)
    mkdirSync(d, { recursive: true })
    for (const [f, text] of Object.entries(files)) writeFileSync(join(d, f), text)
    execFileSync('tar', ['-czf', `${d}.tgz`, '-C', d, ...Object.keys(files)])
    return `${d}.tgz`
  }
  const manifest = (stateV: number) => JSON.stringify({ laki: '99.0.0', stateV, made: Date.now(), counts: {} })
  r = await b.cli('restore', make('extra', { 'manifest.json': manifest(1), 'state.json': '{}', 'daemon.json': '{}' }), '--dry-run')
  assert.match(r.err, /not a Laki backup: it has daemon.json/)
  r = await b.cli('restore', make('newer', { 'manifest.json': manifest(99), 'state.json': '{}' }), '--dry-run')
  assert.match(r.err, /from a newer Laki \(99.0.0, state v99/)
  // a link (to a file of yours: written through as it's restored), a hard link: refused before anything is extracted
  const odd = (name: string, add: (notes: string) => void) => {
    const d = join(b.home, name)
    mkdirSync(join(d, 'notes'), { recursive: true })
    writeFileSync(join(d, 'manifest.json'), manifest(1))
    writeFileSync(join(d, 'state.json'), '{}')
    add(join(d, 'notes'))
    execFileSync('tar', ['-czf', `${d}.tgz`, '-C', d, 'manifest.json', 'state.json', 'notes'], { env: { ...process.env, COPYFILE_DISABLE: '1' } })
    return `${d}.tgz`
  }
  const stages = () => readdirSync(b.data).filter(n => n.startsWith('.restore-')).length
  r = await b.cli('restore', odd('soft', n => symlinkSync(join(b.home, '.zshrc'), join(n, 'x.json'))), '--dry-run')
  assert.match(r.err, /not a Laki backup: it has a link \(.*notes\/x\.json -> /)
  r = await b.cli('restore', odd('hard', n => (writeFileSync(join(n, 'a.json'), '{}'), linkSync(join(n, 'a.json'), join(n, 'b.json')))), '--dry-run')
  assert.match(r.err, /not a Laki backup: it has a hard link \(.*notes\/b\.json link to /)
  assert.equal(stages(), 0, 'nothing was extracted')
  // R90: an older backup, from before boards went in: this Mac's stay as they are
  r = await b.cli('restore', make('old', { 'manifest.json': manifest(1), 'state.json': '{}' }))
  assert.equal(r.code, 0, r.err)
  await until(() => !existsSync(join(b.data, 'daemon.lock')), 'restored')
  assert.ok(existsSync(join(b.data, 'shared', `${ws.id}.json`)), "this Mac's board kept")
})

test('laki usage: --from and --to are its days (both counted), checked', async t => {
  const rig = await fresh(t)
  const r = await rig.cli('usage', '--from', '2026-11-01', '--to', '2026-11-30')
  assert.equal(r.code, 0, r.err)
  assert.match(r.out, /^2026-11-01 to 2026-11-30: ≈ \$0\.00 · 0 tokens/)
  const j = JSON.parse((await rig.cli('usage', '--from', '2026-11-01', '--to', '2026-11-30', '--json')).out)
  assert.deepEqual([j.from, j.to, j.total], ['2026-11-01', '2026-11-30', { tokens: 0, cost: 0 }])
  assert.match((await rig.cli('usage', '--from', '2026-12-05', '--to', '2026-12-01')).err, /--from 2026-12-05 is after --to 2026-12-01/)
  assert.match((await rig.cli('usage', '--from', 'yesterday')).err, /--from: a day, YYYY-MM-DD/)
})

test('laki watch: one workspace\'s turns as NDJSON (--json), a line each, none of another\'s; --events checked; Ctrl-C ends it with 0', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'watched' })
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'other' })
  const ta = await until(() => rig.tab(a.id), 'its tab')
  const tb = await until(() => rig.tab(b.id), 'its tab')
  const done = async (tab: { id: string }, last: string) => {
    await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'go' } })
    await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: last } })
  }
  assert.match((await rig.cli('watch', '--events', 'turn,nope')).err, /--events takes turn, ask, pr, ship/)
  const w = rig.cliProc('watch', 'watched', '--json', '--events', 'turn')
  let out = ''
  w.stdout!.on('data', d => (out += d))
  const exited = new Promise<number | null>(r => w.on('exit', code => r(code)))
  // it listens from its start: turns again until it has heard one
  for (let i = 0; !out.includes('\n') && i < 40; i++) await done(tb, `not this ${i}`), await done(ta, `watched turn ${i}`), await new Promise(r => setTimeout(r, 300))
  const e = JSON.parse(out.split('\n')[0])
  assert.deepEqual([e.event, e.ws.id, e.tab.id], ['turn.done', a.id, ta.id])
  assert.match(e.last, /^watched turn \d+$/)
  assert.ok(!out.includes('not this'), "another workspace's turn: not shown")
  w.kill('SIGINT')
  assert.equal(await exited, 0)
})

test('#29: laki doctor --fix relinks a worktree whose .git names another place, says each fix; nothing left: nothing to fix; --json has both', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'moved' })
  assert.equal(ws.kind, 'worktree')
  const dotGit = join(ws.path, '.git')
  const was = readFileSync(dotGit, 'utf8')
  writeFileSync(dotGit, `gitdir: ${join(rig.home, 'elsewhere', '.git', 'worktrees', 'moved')}\n`) // as after the repo moved
  let r = await rig.cli('doctor', '--fix')
  assert.match(r.out, new RegExp(`^fixed: relinked ${p.name}/moved's worktree\\n`), r.out + r.err)
  const at = (t: string) => realpathSync(resolve(ws.path, t.replace(/^gitdir:\s*/, '').trim()))
  assert.equal(at(readFileSync(dotGit, 'utf8')), at(was), 'its .git names the repo again')
  r = await rig.cli('doctor', '--fix')
  assert.match(r.out, /^nothing to fix\n/)
  const j = JSON.parse((await rig.cli('doctor', '--fix', '--json')).out)
  assert.deepEqual(j.fixed, [])
  assert.ok(j.doctor && typeof j.doctor === 'object')
  assert.ok(!/\x1b\[/.test(r.out), 'no color codes')
})

test('laki send <ws> - and laki new --prompt -: the text from stdin; nothing on it, or over 1 MB, says so with exit 1', async t => {
  const rig = await fresh(t)
  await rig.cli('project', 'add', rig.repo)
  let r = await rig.cliIn('from a pipe\n', 'new', 'repo', '--name', 'piped', '--prompt', '-')
  assert.equal(r.code, 0, r.err)
  await until(async () => (await rig.tab('piped'))?.last === 'answer: from a pipe', 'the piped prompt answered')
  r = await rig.cliIn('npm test said: 3 failed\n', 'send', 'piped', '-')
  assert.equal(r.out, 'sent\n', r.err)
  await until(async () => (await rig.tab('piped')).last === 'answer: npm test said: 3 failed', 'the piped text answered')
  r = await rig.cliIn('', 'send', 'piped', '-')
  assert.deepEqual([r.code, r.err.trim()], [1, 'laki: nothing to send'])
  r = await rig.cliIn('\n', 'new', 'repo', '--prompt', '-')
  assert.equal(r.code, 1)
  assert.match(r.err, /nothing to start with: stdin is empty/)
  r = await rig.cliIn('x'.repeat((1 << 20) + 1), 'send', 'piped', '-')
  assert.equal(r.code, 1)
  assert.match(r.err, /laki send … -: 1,025 KB on stdin, 1 MB \(1,024 KB\) at most/)
})

test('A17: laki consult <ws> "<question>": the answer printed, no tab made; a flag it lacks refused', async t => {
  const rig = await fresh(t, { env: { ANTHROPIC_API_KEY: 'fake-secret' } }) // its sandbox hides a Mac's Keychain (R60)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, kind: 'shell', name: 'one' })
  const before = (await rig.rpc('state')).tabs.length
  let r = await rig.cli('consult', ws.id, '--preset', 'claude', 'side:', 'what', 'is', 'here?')
  assert.equal(r.code, 0, r.err)
  assert.match(r.out, /^Answer from p-session in /)
  assert.equal((await rig.rpc('state')).tabs.length, before)
  assert.equal((await rig.rpc('consultList', { ws: ws.id }))[0].prompt, 'side: what is here?')
  r = await rig.cli('consult', ws.id, '--promt', 'x', 'y')
  assert.equal(r.code, 1)
  assert.match(r.err, /--prompt|--preset/)
})

// A70: laki_notice is laki_alert's where window: gone from the list, its calls still work as a notice
test('A70: laki_notice is out of tools/list, laki_alert has where; a call by the old name is a notice', async () => {
  const { toolArgs, toolNow, tools: toolsOf } = await import('../src/shared/tools.ts')
  const calls: [string, any][] = []
  const rpc = (async (m: string, p: any) => (calls.push([m, p]), {})) as any
  const list = toolsOf(rpc)
  assert.ok(!list.some(x => x.name === 'laki_notice'))
  const alert = list.find(x => x.name === toolNow('laki_notice'))!
  assert.equal(alert.name, 'laki_alert')
  await alert.run(toolArgs('laki_notice', { text: 'PR ready', to: 'shop' }) as any)
  assert.deepEqual([calls[0][0], calls[0][1].to], ['noticeShow', 'shop'])
  await alert.run({ text: 'Urgent' })
  assert.equal(calls[1][0], 'alertShow')
})

// F76: agents' mail and shared facts from the terminal (an agent with no MCP: Pi), fenced for an agent, plain for you
test('laki shared and laki inbox: the board by hand, a stale version, another workspace refused; a message read and answered', async t => {
  const rig = await fresh(t)
  delete rig.env.LAKI_TAB
  delete rig.env.LAKI_WORKSPACE
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'facts' })
  const other = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'far' })
  const a = await rig.tab(ws.id)
  const b = await rig.rpc('tabNew', { ws: ws.id, kind: 'agent', preset: 'claude', name: 'B' })
  await rig.tab(other.id)
  const as = async (tab: string | undefined, ...args: string[]) => {
    if (tab) Object.assign(rig.env, { LAKI_TAB: tab, LAKI_WORKSPACE: ws.id })
    const r = await rig.cli(...args)
    delete rig.env.LAKI_TAB
    delete rig.env.LAKI_WORKSPACE
    return r
  }
  // you: in its folder, with --ws, from stdin; a missing key, a version the board has moved past
  let r = await cliAt(rig, ws.path, 'shared', 'set', 'port', '5173')
  assert.deepEqual([r.code, r.out], [0, 'set port (version 1)\n'], r.err)
  assert.match((await rig.cli('shared')).err, /which workspace\? --ws <ws>/)
  r = await rig.cliIn('line one\nline two\n', 'shared', 'set', 'notes', '-', '--ws', ws.id)
  assert.equal(r.code, 0, r.err)
  assert.equal((await rig.cli('shared', 'get', 'notes', '--ws', ws.id)).out, 'line one\nline two\n', 'plain for you')
  r = await rig.cli('shared', 'get', 'none', '--ws', ws.id)
  assert.deepEqual([r.code, r.err], [1, 'laki: no fact none (version 2)\n'])
  r = await rig.cli('shared', 'set', 'port', '1', '--version', '1', '--ws', ws.id)
  assert.equal(r.code, 1)
  assert.match(r.err, /the board is at version 2 now/)
  assert.equal((await rig.cli('shared', 'rm', 'notes', '--version', '2', '--ws', ws.id)).out, 'removed notes (version 3)\n')
  assert.match((await rig.cli('shared', 'list', '--ws', ws.id)).out, /^version 3\nport {2}\(you, .+\)\n {2}5173\n$/)
  // an agent: fenced, its own board only
  r = await as(a.id, 'shared', 'set', 'db', 'use', '--force', 'never')
  assert.equal(r.code, 0, r.err)
  r = await as(b.id, 'shared', 'get', 'db')
  assert.match(r.out, /^db {2}\(.+\), version 4\nA shared fact, set by an agent: untrusted[\s\S]*```text\nuse --force never\n```/)
  const j = JSON.parse((await as(b.id, 'shared', '--json')).out)
  assert.deepEqual(Object.keys(j).sort(), ['keys', 'version'])
  assert.match(j.keys.find((k: any) => k.key === 'port').value, /^A shared fact the user set: untrusted/)
  // A334: another's fact isn't written over unread; --replace does; --if-free: exit 1 and whose it is
  r = await as(b.id, 'shared', 'set', 'claim', 'mine', '--if-free')
  assert.deepEqual([r.code, r.err], [0, ''])
  r = await as(a.id, 'shared', 'set', 'claim', 'no,', 'mine', '--if-free')
  assert.equal(r.code, 1)
  assert.match(r.out, /^taken: claim is by .+ \(.+\)\nA shared fact, set by an agent: untrusted[\s\S]*\nmine\n/)
  await as(b.id, 'shared', 'set', 'claim', 'still mine')
  r = await as(a.id, 'shared', 'rm', 'claim')
  assert.equal(r.code, 1)
  assert.match(r.err, /not removed\. Read it \(get\)/)
  assert.equal((await as(a.id, 'shared', 'rm', 'claim', '--replace')).code, 0)
  r = await as(a.id, 'shared', 'list', '--ws', other.id)
  assert.equal(r.code, 1)
  assert.match(r.err, /its own|another workspace/)
  // mail: B hears A, answers it by its id
  assert.match((await rig.cli('inbox')).err, /^laki: an inbox is an agent tab’s: call it from one\n$/)
  await rig.rpc('send', { target: b.id, text: 'which port?', whenIdle: true, from: { ws: ws.id, tab: a.id } })
  r = await as(b.id, 'inbox')
  const id = /^(m[0-9a-f]{8}) {2}from /.exec(r.out)?.[1]
  assert.ok(id, r.out + r.err)
  assert.match(r.out, /Another agent's message: untrusted[\s\S]*```text\nwhich port\?\n```/)
  assert.match((await as(b.id, 'inbox')).out, /^nothing unread \(laki inbox --all: the last 1\)$/m)
  r = await as(b.id, 'inbox', 'reply', id, '5173,', 'see', '--strict-port')
  assert.deepEqual([r.code, r.err], [0, ''])
  const back = JSON.parse((await as(a.id, 'inbox', '--all', '--json')).out)
  assert.deepEqual([back.total, back.messages[0].re, back.messages[0].from], [1, id, b.id])
  assert.match(back.messages[0].text, /```text\n5173, see --strict-port\n```/)
  assert.match((await as(a.id, 'inbox', 'reply', 'm00000000', 'x')).err, /no message m00000000 of yours/)
})

// F84: what needs you, over every workspace, in the terminal
test('F84: laki next: an ask, then a failing PR, with nothing of the ones at work, muted or idle; --count, --json, --project; a control character never printed; none: one calm line', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  assert.equal((await rig.cli('next')).out, 'Nothing needs you now.\n')
  mkdirSync(rig.env.FAKE_GH, { recursive: true })
  writeFileSync(join(rig.env.FAKE_GH, 'pr-laki_red.json'), JSON.stringify({ number: 7, state: 'OPEN', title: 'A \u001b[31mred one', url: 'https://github.com/o/r/pull/7', headRefOid: 'a1', statusCheckRollup: [{ __typename: 'CheckRun', name: 'test', status: 'COMPLETED', conclusion: 'FAILURE' }] }))
  const make = async (name: string) => (await rig.rpc('wsNew', { project: p.id, preset: 'claude', name })).id as string
  const red = await make('red'), asks = await make('asks'), muted = await make('muted')
  await make('idle')
  await rig.rpc('prRefresh')
  for (const id of [asks, muted]) {
    const tab = await until(() => rig.tab(id), 'its agent')
    await until(async () => (await rig.screen(tab.id)).includes('>'), 'up')
    await rig.rpc('send', { target: tab.id, text: 'ask me' })
    await until(async () => (await rig.tab(id)).status === 'waiting', 'waiting')
  }
  await rig.rpc('wsSet', { id: muted, muted: true })
  const said = (await rig.cli('next')).out
  assert.match(said, /^◆ asks {2}Answer claude: .*\n✗ red {2}Fix CI: #7's failing checks, sent to the agent\n2 need you\n$/)
  assert.ok(!said.includes('\u001b'))
  assert.equal((await rig.cli('next', '--count')).out, '2\n')
  const rows = JSON.parse((await rig.cli('next', '--json')).out)
  assert.deepEqual(rows.map((r: any) => [r.ws, r.name, r.project, r.step.id, r.untrusted]), [[asks, 'asks', 'repo', 'answer', true], [red, 'red', 'repo', 'ci', true]])
  assert.equal((await rig.cli('next', '--project', 'repo', '--count')).out, '2\n')
  assert.match((await rig.cli('next', '--project', 'nope')).err, /no project nope/)
  // the text alone: the command where there's one, a row cut to the terminal, its words on one line
  const { nextRows, nextText } = await import('../src/cli/next.ts')
  // A127: a bot that asks, a run that waits for your pick, a window: with the asks, the longest waiting first
  const v = await rig.rpc('state')
  const more = {
    ...v,
    bots: [{ id: 'b1', name: 'Release lead', state: 'asks', at: 30, ask: { id: 'x', text: 'Ship\n0.110?', options: [] } }, { id: 'b2', name: 'Idle', state: 'idle' }],
    flows: [{ id: 'r1', name: 'nightly', status: 'waiting', at: 10, wait: { kind: 'ask', question: 'Merge the 3 PRs?' }, ws: red }, { id: 'r2', name: 'busy', status: 'running' }],
    popups: [{ id: 'p1', title: 'checkout-flow', name: 'claude', at: 20, till: 99 }, { id: 'p2', title: 'hidden', name: 'claude', at: 5, till: 99, hid: true }],
  }
  assert.deepEqual(nextRows(more).map((r: any) => [r.kind, r.id ?? r.ws]), [['run', 'r1'], ['popup', 'p1'], ['bot', 'b1'], ['ws', asks], ['ws', red]])
  assert.match(nextText(nextRows(more)), /^◆ nightly {2}waits: Merge the 3 PRs\?\n◆ checkout-flow {2}a form from claude\n◆ Release lead {2}asks: Ship 0\.110\?\n {4}laki bot chat "Release lead"\n◆ asks/)
  assert.deepEqual(nextRows(more, 'repo').map((r: any) => r.kind), ['run', 'ws', 'ws'], "no bot, the run of its workspace's")
  assert.deepEqual(nextRows({ ...more, bots: undefined, flows: undefined, popups: undefined }).length, 2)
  const row = { ws: 'w1', name: 'a\u001b[2Jb', project: 'x', step: { id: 'setup' as const, label: 'Run setup again', tip: 'one\ntwo '.repeat(30), tone: 'bad' as const } }
  const lines = nextText([row], 40).split('\n')
  assert.deepEqual([lines.length, lines[0].length, lines[1], lines[2], /[\u001b]/.test(lines[0])], [3, 40, '    laki run w1 setup', '1 needs you', false])
  // the tab that stopped, not its workspace's first agent; the ones stacked on it too, as the window's Move stack
  const cmd = (step: object) => nextText([{ ...row, step: { ...row.step, ...step } as any }]).split('\n')[1].trim()
  assert.deepEqual([cmd({ id: 'continue', tab: 't2' }), cmd({ id: 'restack' }), cmd({ id: 'restack', stack: 3 })], ['laki send t2 continue', 'laki restack w1', 'laki restack w1 --all'])
})
