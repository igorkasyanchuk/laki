// T1: trusted clients: an app outside Laki (no tab, no terminal: what S1 refuses) drives it with a named, revocable token
// of its own: made only after Allow in Laki's window, its scopes enforced, a revoked one refused loudly, a token used from
// inside a tab that tab's call, laki mcp's tools cut to its scopes
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { constants, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { connect, fresh, seen, until } from './helpers.ts'

const cli = fileURLToPath(new URL('../src/cli/main.ts', import.meta.url))
const node = [process.execPath, '--experimental-strip-types', '--no-warnings']

test('T1: the store keeps only a hash; rotate and revoke kill the old token at once; scopes are checked', async () => {
  const home = mkdtempSync(join(tmpdir(), 'laki-clients-'))
  process.env.LAKI_HOME = home
  const c = await import('../src/daemon/clients.ts')
  const made = c.clientMint('Grok Bot', c.scopesOf(undefined))
  assert.equal(made.id, 'grok-bot')
  assert.deepEqual(made.scopes, ['create', 'send'])
  const token = readFileSync(made.file, 'utf8').trim()
  assert.match(token, /^lakic_[0-9a-f]{64}$/)
  assert.equal(statSync(made.file).mode & 0o777, 0o600)
  assert.equal(statSync(join(home, 'clients')).mode & 0o777, 0o700)
  assert.equal(statSync(join(home, 'clients.json')).mode & 0o777, 0o600)
  assert.ok(!readFileSync(join(home, 'clients.json'), 'utf8').includes(token.slice(6)), 'only its hash on disk')
  assert.equal(c.clientOf(token)?.label, 'Grok Bot')
  assert.equal(c.clientOf(token.slice(0, -1) + (token.endsWith('0') ? '1' : '0')) ?? c.clientOf('lakic_x') ?? c.clientOf(token.slice(6)), undefined)
  assert.throws(() => c.clientMint('grok bot', ['send']), /is a client already/)
  const again = c.clientMint('Grok Bot', ['send'], made.id)
  assert.equal(c.clientOf(token), undefined, 'the rotated-away token: gone')
  assert.deepEqual(c.clientOf(readFileSync(again.file, 'utf8').trim())?.scopes, ['send'])
  assert.throws(() => c.scopesOf('create,root'), /no scope root/)
  assert.deepEqual(c.scopesOf(['Send', 'send', 'yolo']), ['send', 'yolo'])
  // one's id and another's name: refused, never the id picked (review #12)
  const other = c.clientMint('Grok-Bot', ['send'])
  assert.equal(other.id, 'grok-bot-2')
  assert.throws(() => c.clientFind('grok-bot'), /grok-bot is Grok Bot's id \(grok-bot\) and Grok-Bot's name \(grok-bot-2\)/)
  assert.equal(c.clientFind('Grok Bot').id, 'grok-bot')
  c.clientRm('grok-bot-2')
  const left = readFileSync(again.file, 'utf8').trim()
  c.clientRm('GROK BOT')
  assert.equal(c.clientOf(left), undefined, 'revoked')
  assert.ok(!existsSync(again.file))
  assert.throws(() => c.clientRm('grok-bot'), /no client grok-bot/)
  // T13: two first calls at once, each with the client as it was before it waited for its program: only the first binds
  const b = c.clientMint('Race Bot', ['send'], undefined, undefined, { bind: true })
  const snap = c.clientOf(readFileSync(b.file, 'utf8').trim())!
  assert.equal(c.bindCheck(snap, { path: '/apps/a' }), '')
  assert.match(c.bindCheck(snap, { path: '/apps/b' }), /bound to a; this call came from b .*refused/, 'the later one: refused, not bound in its place')
  assert.equal(c.clientList().find(x => x.id === b.id)?.bound?.path, '/apps/a')
  rmSync(home, { recursive: true, force: true })
})

test("T1: a client from no tab and no terminal: added after Allow in the window, within its scopes, Created by its name; revoked: refused loudly; laki mcp's tools cut to its scopes", async t => {
  const rig = await fresh(t, { env: { LAKI_TERM_WAIT: '5000' } }) // the window's ask: no answer in 5 s is a no
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { templates: [{ name: 'Implement', text: 'Implement: {{prompt}}' }] })
  await rig.rpc('projectSet', { id: p.id, seps: [{ id: 'sep-im', name: 'Implementation' }], rows: ['sep-im'] })
  await rig.rpc('presetSave', { name: 'yolo', add: true, set: { agent: 'claude', perm: 'bypassPermissions' } })
  // a process as Grok Bot's shell is: setsid (no terminal), its parent in no tab, no tab's env
  const env: Record<string, string> = { ...rig.env }
  for (const k of ['LAKI_TAB', 'LAKI_WORKSPACE', 'LAKI_TAB_TOKEN', 'LAKI_TAB_TOKEN_FILE', 'LAKI_APP_TOKEN']) delete env[k]
  const loose = (extra: Record<string, string>, args: string[], stdin?: string) =>
    new Promise<{ code: number; out: string; err: string }>(ok => {
      const c = spawn(node[0], [...node.slice(1), cli, ...args], { env: { ...env, ...extra }, detached: true, stdio: [stdin === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'] })
      if (stdin !== undefined) c.stdin!.end(stdin)
      let out = ''
      let err = ''
      c.stdout!.on('data', d => (out += d))
      c.stderr!.on('data', d => (err += d))
      c.on('exit', code => ok({ code: code ?? 1, out, err }))
    })
  const make = ['new', p.id, '--name', 'test', '--group', 'Implementation', '--template', 'Implement', '--preset', 'claude', '--prompt', 'hello']
  // no token: as before, refused
  assert.match((await loose({}, make)).err, /couldn't tell who's calling/)

  // made only once you allow it in the window; Deny and no window refuse
  const app = await connect(rig)
  const added = rig.rpc('clientAdd', { label: 'Grok Bot' })
  const ask: any = await seen(app, (e: any) => e.ev === 'clientAsk', 'the window asked')
  assert.deepEqual([ask.what, ask.label, ask.scopes.length, ask.file], ['add', 'Grok Bot', 2, join(rig.data, 'clients', 'grok-bot.token')])
  await app.call('clientAnswer', { req: ask.req, allow: true })
  const c = await added
  assert.equal(statSync(c.file).mode & 0o777, 0o600)
  const denied = rig.rpc('clientAdd', { label: 'Other' }).catch(e => e)
  await app.call('clientAnswer', { req: (await seen(app, (e: any) => e.ev === 'clientAsk' && e.label === 'Other', 'asked again')).req, allow: false })
  assert.match(String(await denied), /Other wasn't added: not allowed in Laki's window/)
  await assert.rejects(rig.rpc('clientAdd', { label: 'Tabbed', from: { ws: 'w', tab: 't' } }), /from your own terminal, not from a Laki tab/)
  const file = { LAKI_CLIENT_TOKEN_FILE: c.file }
  // a client can't add one, nor answer the window's ask
  const token = readFileSync(c.file, 'utf8').trim()
  const post = async (method: string, params: object, bearer = token) => (await fetch(`http://127.0.0.1:${rig.info().port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${bearer}` }, body: JSON.stringify({ method, params }) })).json()
  assert.match((await post('clientAdd', { label: 'Mine' })).error, /Grok Bot can't call clientAdd: no trusted client can/)
  assert.match((await post('clientAnswer', { req: 'x', allow: true })).error, /only Laki's window allows a trusted client/)

  // with its token: the workspace, under its group, through the template, its agent started; Created by Grok Bot
  let r = await loose(file, make)
  assert.equal(r.code, 0, r.err)
  const ws = (await rig.rpc('state')).workspaces.find((w: any) => w.id === r.out.split(/\s/)[0])
  assert.equal(ws.client, 'Grok Bot')
  assert.deepEqual((await rig.rpc('state')).projects[0].rows, ['sep-im', ws.id])
  await until(() => rig.fakeLog().some((l: any) => l.bin === 'claude' && l.args.includes('Implement: hello')), 'its agent, through the template')
  assert.match((await loose(file, ['ls'])).out, /created by Grok Bot/)
  assert.match(rig.out, /client Grok Bot: wsNew \(project \S+, preset claude, name test\)/)
  const tab = (await until(() => rig.tab(ws.id))).id
  await until(async () => (await rig.rpc('screen', { target: `${ws.id}/${tab}` })).includes('> '), 'its prompt')
  r = await loose(file, ['send', ws.id, 'how is it going'])
  assert.equal(r.code, 0, r.err)
  assert.equal((await loose(file, ['wait', ws.id, '--timeout', '20s'])).code, 0)
  // outside its scopes: refused, saying which scope it takes
  const shell = (await rig.rpc('tabNew', { ws: ws.id, kind: 'shell' })).id
  const no: [string[], RegExp][] = [
    [['rm', ws.id], /can't call wsRm: that takes the remove scope \(it has create, send\)/],
    [['tab', ws.id, '--cmd', 'touch pwned'], /can't start a command of its own \(--cmd, or a command profile\): that takes the cmd scope/],
    [['new', p.id, '--name', 'y', '--perm', 'bypassPermissions', '--prompt', 'x'], /can't start an agent that never asks \(bypass permissions, or approvals off\) or outside its sandbox: that takes the yolo scope/],
    [['new', p.id, '--name', 'y2', '--preset', 'yolo', '--prompt', 'x'], /that takes the yolo scope/],
    [['send', `${ws.id}/${shell}`, 'ls'], /can't send to .*, a terminal: that takes the cmd scope/],
    [['send', ws.id, '!rm -rf .'], /can't send a ! line/],
    [['preset', 'add', 'x', '--agent', 'claude'], /no trusted client can/],
  ]
  for (const [args, why] of no) assert.match((await loose(file, args)).err, why, args.join(' '))
  assert.ok(!existsSync(join(ws.path, 'pwned')))
  assert.ok(!(await rig.rpc('state')).workspaces.some((w: any) => w.id === 'y' || w.id === 'y2'))
  assert.match(rig.out, /client Grok Bot: wsRm \(id \S+\) refused: Grok Bot can't call wsRm/)

  // laki mcp with its token: only its tools, new_workspace and send work, the others refused
  const msgs = [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'laki_new_workspace', arguments: { project: p.id, name: 'from-mcp', prompt: 'hi there', group: 'Implementation' } } },
    { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'laki_send', arguments: { target: ws.id, text: 'and now?' } } },
    { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'laki_archive', arguments: { ws: ws.id } } },
    { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'laki_state', arguments: {} } },
    { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'laki_schedules', arguments: {} } }, // the schedule group's: its scopes decide, no laki_more
    // A290: the board of facts is none of its reads: not listed, not in the templates, refused by name
    { jsonrpc: '2.0', id: 8, method: 'resources/list' },
    { jsonrpc: '2.0', id: 9, method: 'resources/templates/list' },
    { jsonrpc: '2.0', id: 10, method: 'resources/read', params: { uri: `laki://ws/${ws.id}/shared` } },
    { jsonrpc: '2.0', id: 11, method: 'resources/subscribe', params: { uri: `laki://ws/${ws.id}/shared` } },
    { jsonrpc: '2.0', id: 12, method: 'resources/read', params: { uri: `laki://ws/${ws.id}/plan` } },
    { jsonrpc: '2.0', id: 13, method: 'resources/read', params: { uri: `laki://ws/${ws.id}/diff` } },
  ]
  r = await loose(file, ['mcp'], msgs.map(m => JSON.stringify(m)).join('\n') + '\n')
  const res = Object.fromEntries(r.out.trim().split('\n').map(l => JSON.parse(l)).filter(m => m.id).map(m => [m.id, m]))
  assert.deepEqual(res[2].result.tools.map((x: any) => x.name).sort(), ['laki_ask_agent', 'laki_diff', 'laki_memory', 'laki_new_tab', 'laki_new_workspace', 'laki_schedules', 'laki_screen', 'laki_send', 'laki_state', 'laki_wait'])
  assert.equal(res[3].result.isError, undefined, res[3].result.content[0].text)
  assert.equal(res[4].result.isError, undefined, res[4].result.content[0].text)
  assert.match(res[5].result.content[0].text, /laki_archive isn't one of this client's tools/)
  assert.equal(res[6].result.isError, undefined)
  assert.equal(res[7].result.isError, undefined, res[7].result.content[0].text)
  const uris = res[8].result.resources.map((x: any) => x.uri)
  assert.ok(uris.includes(`laki://ws/${ws.id}/diff`) && uris.includes(`laki://ws/${ws.id}/plan`), uris.join(' '))
  assert.ok(![...uris, ...res[9].result.resourceTemplates.map((x: any) => x.uriTemplate)].some((u: string) => u.endsWith('/shared')))
  assert.equal(res[9].result.resourceTemplates.length, 5)
  for (const id of [10, 11]) assert.equal(res[id].error.message, "not one of this client's reads")
  for (const id of [12, 13]) assert.equal(typeof res[id].result.contents[0].text, 'string')
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === 'from-mcp')?.client, 'Grok Bot')

  // its token read by an agent in its tab: that agent's call (S12's rule), not the client's
  const out = join(rig.home, 'agent-out')
  await rig.rpc('send', { target: `${ws.id}/${tab}`, text: `run curl -s -H 'Authorization: Bearer ${token}' --data '{"method":"settingsSet","params":{"nextPrompt":true}}' http://127.0.0.1:${rig.info().port}/rpc > ${out}` })
  await until(() => existsSync(out) && readFileSync(out, 'utf8').includes('error'), 'the agent ran it', 60000)
  assert.match(readFileSync(out, 'utf8'), /an agent can't change that setting/)
  // the CLI in a tab with a client token too: the tab's own token wins
  writeFileSync(join(rig.home, 'cmd.sh'), `LAKI_CLIENT_TOKEN_FILE=${c.file} ${node.join(' ')} ${cli} ls > ${out}2 2>&1\n`)
  await rig.rpc('send', { target: `${ws.id}/${shell}`, text: `sh ${join(rig.home, 'cmd.sh')}` })
  await until(() => existsSync(`${out}2`) && readFileSync(`${out}2`, 'utf8').includes('its own token is used'), 'the tab ran it', 30000)

  // rotated: the old token refused at once; revoked: refused loudly, never daemon.json's instead, no second daemon
  const rotated = rig.rpc('clientRotate', { id: 'grok-bot', scopes: 'send' })
  await app.call('clientAnswer', { req: (await seen(app, (e: any) => e.ev === 'clientAsk' && e.what === 'rotate', 'rotate asked')).req, allow: true })
  const c2 = await rotated
  assert.deepEqual(c2.scopes, ['send'])
  assert.match((await post('state', {})).error, /this client's token was revoked or isn't known/)
  assert.match((await loose(file, ['new', p.id, '--prompt', 'x'])).err, /can't call wsNew: that takes the create scope \(it has send\)/)
  const t2 = readFileSync(c2.file, 'utf8').trim()
  await rig.rpc('clientRm', { id: 'Grok Bot' })
  const pid = rig.info().pid
  r = await loose({ LAKI_CLIENT_TOKEN: t2 }, ['ls'])
  assert.equal(r.code, 1)
  assert.match(r.err, /this client's token was revoked or isn't known/)
  assert.equal(rig.info().pid, pid, 'no daemon started for it')
  assert.match((await loose({ LAKI_CLIENT_TOKEN_FILE: join(rig.home, 'nope') }, ['ls'])).err, /LAKI_CLIENT_TOKEN_FILE: can't read/)
  assert.deepEqual(await rig.rpc('clientList'), [])
  // no window: refused at once
  await new Promise(ok => (app.ws.once('close', ok), app.ws.close()))
  await until(() => rig.rpc('clientAdd', { label: 'Late' }).then(() => false, e => /Laki's window isn't open to allow Late/.test(e.message)), 'refused with no window', 20000) // its close handled
})

// A281: a trusted client that asks an agent reads the answer to its own question, and nothing of another's
test('A281: a client with send asks an agent once, by its name, through laki ask and laki mcp, and reads the reply; without send, another project, Recording mode or a terminal: refused before anything is sent; another question: unread', async t => {
  const rig = await fresh(t, { env: { LAKI_TERM_WAIT: '5000' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const other = join(rig.home, 'other')
  execFileSync('git', ['clone', '-q', rig.repo, other], { env: rig.env })
  const p2 = await rig.rpc('projectAdd', { path: other })
  const app = await connect(rig)
  const env: Record<string, string> = { ...rig.env }
  for (const k of ['LAKI_TAB', 'LAKI_WORKSPACE', 'LAKI_TAB_TOKEN', 'LAKI_TAB_TOKEN_FILE', 'LAKI_APP_TOKEN']) delete env[k]
  const add = async (label: string, o: object) => {
    const made = rig.rpc('clientAdd', { label, ...o })
    await app.call('clientAnswer', { req: (await seen(app, (e: any) => e.ev === 'clientAsk' && e.what === 'add' && e.label === label, `${label} asked`)).req, allow: true })
    const { file } = await made
    const token = readFileSync(file, 'utf8').trim()
    return {
      post: async (method: string, params: object) => (await fetch(`http://127.0.0.1:${rig.info().port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ method, params }) })).json() as Promise<{ error?: string; result?: any }>,
      cli: (args: string[], stdin?: string) =>
        new Promise<{ code: number; out: string; err: string }>(ok => {
          const c = spawn(node[0], [...node.slice(1), cli, ...args], { env: { ...env, LAKI_CLIENT_TOKEN_FILE: file }, detached: true, stdio: [stdin === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'] })
          if (stdin !== undefined) c.stdin!.end(stdin)
          let [out, err] = ['', '']
          c.stdout!.on('data', d => (out += d))
          c.stderr!.on('data', d => (err += d))
          c.on('exit', code => ok({ code: code ?? 1, out, err }))
        }),
    }
  }
  const grok = await add('Grok Bot', { projects: [p.id] })
  const reader = await add('Reader', { scopes: 'create' })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const far = await rig.rpc('wsNew', { project: p2.id, preset: 'claude', name: 'far' })
  const tab = await until(() => rig.tab(ws.id), 'its agent') as any
  await until(() => rig.tab(far.id), 'the other agent')
  await until(async () => (await rig.screen(tab.id)).includes('> '), 'its prompt')
  const asked = async () => (await rig.rpc('screen', { target: tab.id, lines: 200 })).split('\n> A question from').length - 1

  // laki ask: one message in the agent, by the client's name, and its reply
  let r = await grok.cli(['ask', ws.id, 'verbatim port 5173'])
  assert.equal(r.code, 0, r.err)
  assert.match(r.out, /^answer: A question from Grok Bot, sent with laki ask\.[^]*port 5173\n$/, 'its reply')
  await until(async () => (await asked()) === 1, 'once')
  // laki mcp's laki_ask_agent the same
  const msgs = [{ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }, { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'laki_ask_agent', arguments: { target: ws.id, question: 'verbatim yes' } } }]
  r = await grok.cli(['mcp'], `${msgs.map(m => JSON.stringify(m)).join('\n')}\n`)
  const res = r.out.trim().split('\n').map(l => JSON.parse(l)).find(m => m.id === 2)
  assert.equal(res.result.isError, undefined, res.result.content[0].text)
  await until(async () => (await asked()) === 2, 'once more')

  // another's question, or one never sent: not read
  const text = 'hush: mine alone'
  await rig.rpc('send', { target: tab.id, text, whenIdle: true })
  for (const q of [{ tab: tab.id, text }, { tab: tab.id }, { tab: tab.id, text: 'never sent' }]) assert.match((await grok.post('askNow', q)).error!, /no question of yours like this .*don't send it again/)
  // refused before anything is sent
  const shell = (await rig.rpc('tabNew', { ws: ws.id, kind: 'shell' })).id
  assert.match((await reader.cli(['ask', ws.id, 'x?'])).err, /that takes the send scope/)
  assert.match((await reader.post('askNow', { tab: tab.id, text })).error!, /that takes the send scope/)
  assert.match((await grok.cli(['ask', far.id, 'x?'])).err, /works in .* only/)
  assert.match((await grok.cli(['ask', `${ws.id}/${shell}`, 'x?'])).err, /a terminal: that takes the cmd scope/)
  await rig.rpc('wsSet', { id: ws.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  assert.match((await grok.cli(['ask', ws.id, 'x?'])).err, /no workspace/)
  assert.match((await grok.post('askNow', { tab: tab.id, text })).error!, /no workspace/)
  await rig.rpc('settingsSet', { recording: false })
  assert.equal(await asked(), 2, 'nothing more was sent')
})

// review of #12: no scope answers an ask, a control key can't make a ! line, no force, no cloud workspace; Recording
// mode hides a private workspace by any id; a rotate revoked while it waits stays revoked
test('T1: a client never answers an ask, sends no control keys, forces nothing; Recording mode hides by id; a revoked rotate stays revoked', async t => {
  const rig = await fresh(t, { env: { LAKI_TERM_WAIT: '5000' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const app = await connect(rig)
  const add = async (label: string, scopes?: string) => {
    const made = rig.rpc('clientAdd', { label, ...(scopes && { scopes }) })
    await app.call('clientAnswer', { req: (await seen(app, (e: any) => e.ev === 'clientAsk' && e.what === 'add' && e.label === label, `${label} asked`)).req, allow: true })
    const token = readFileSync((await made).file, 'utf8').trim()
    return async (method: string, params: object) => (await fetch(`http://127.0.0.1:${rig.info().port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ method, params }) })).json()
  }
  const grok = await add('Grok Bot')
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const tab = (await until(() => rig.tab(ws.id))).id
  const target = `${ws.id}/${tab}`
  await until(async () => (await rig.screen(target)).includes('> '), 'its prompt')
  // a ! line however it's dressed: refused, nothing run
  for (const text of ['\x01!touch pwned', '\x1b!touch pwned', '\x9b!touch pwned']) assert.match((await grok('send', { target, text })).error, /Grok Bot can't send editing keys into .*: that takes the cmd scope/, JSON.stringify(text))
  assert.match((await grok('send', { target, text: '!touch pwned' })).error, /can't send a ! line/)
  // its agent asks (a permission menu): a send is refused, the menu stays, nothing picked; when_idle queues it for after
  await rig.rpc('send', { target, text: 'menu' })
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab).status === 'waiting', 'its menu')
  assert.match((await grok('send', { target, text: 'go on' })).error, /is asking the user something: only they answer it \(or send with when_idle\)/)
  assert.match((await grok('send', { target, text: 'go on', steer: true })).error, /is asking the user something/)
  assert.equal((await grok('send', { target, text: 'after', whenIdle: true })).result.queued, 1)
  assert.equal((await rig.rpc('state')).tabs.find((x: any) => x.id === tab).status, 'waiting')
  assert.ok(!(await rig.screen(target)).includes('picked:'), 'no option picked')
  assert.ok(!existsSync(join(ws.path, 'pwned')))
  // no force, whatever its scopes; no cloud workspace
  const shipper = await add('Shipper', 'create,ship,remove,cmd,send')
  assert.match((await shipper('prAct', { ws: ws.id, act: 'merge', force: true })).error, /Shipper can't override a gate, the secret check or the hook check: no trusted client can/)
  assert.match((await shipper('wsRm', { id: ws.id, force: true })).error, /can't override a gate/)
  assert.match((await shipper('wsNew', { project: p.id, name: 'cloud', codespace: '' })).error, /can't start a cloud workspace/)
  // Recording mode: a private workspace is none to it, by any id, in a missing one's words
  const hid = await rig.rpc('wsNew', { project: p.id, kind: 'local', name: 'hidden' })
  const htab = (await rig.rpc('tabNew', { ws: hid.id, kind: 'shell' })).id
  await rig.rpc('wsSet', { id: hid.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  assert.ok(!JSON.stringify((await grok('state', {})).result).includes(hid.id), 'not in its state')
  const said: [string, object][] = [['screen', { target: `${hid.id}/${htab}` }], ['screen', { target: htab }], ['send', { target: hid.id, text: 'hi' }], ['diff', { ws: hid.id }], ['wsStat', { ws: hid.id }], ['wsPeek', { id: hid.id }], ['tabNew', { ws: hid.id, preset: 'claude' }]]
  for (const [m, params] of said) assert.equal((await grok(m, params)).error, `no workspace ${m === 'screen' && !(params as any).target.includes('/') ? htab : hid.id}`, m)
  assert.equal((await grok('wsStat', { ws: 'nope' })).error, 'no workspace nope', 'a missing one: the same words')
  // what the other scopes name a workspace in: the same words (a client with remove, ship and cmd)
  const scoped: [string, object][] = [['wsPeek', { id: hid.id, ws: ws.id }], ['wsArchive', { id: hid.id, ws: ws.id }], ['wsRm', { id: hid.id, ws: ws.id }], ['wsArchive', { id: hid.id }], ['wsRm', { id: hid.id }], ['ship', { ws: hid.id, message: 'x' }], ['prAct', { ws: hid.id, act: 'draft' }], ['run', { ws: hid.id, script: 'run' }], ['send', { target: `${hid.id}/${htab}`, text: 'ls' }]]
  for (const [m, params] of scoped) assert.equal((await shipper(m, params)).error, `no workspace ${hid.id}`, m)
  // a private project: none for a new workspace either
  await rig.rpc('projectSet', { id: p.id, private: true })
  assert.equal((await shipper('wsNew', { project: p.id, prompt: 'x' })).error, `no project ${p.id}`)
  await rig.rpc('projectSet', { id: p.id, private: false })
  await rig.rpc('settingsSet', { recording: false })
  assert.equal((await grok('wsPeek', { id: hid.id })).error, undefined, 'shown again')
  // with cmd, a terminal is a target, but not while the agent running in it asks (claude typed in a shell tab)
  const sh = (await rig.rpc('tabNew', { ws: ws.id, kind: 'shell' })).id
  const shTarget = `${ws.id}/${sh}`
  assert.equal((await shipper('send', { target: shTarget, text: 'echo hi' })).error, undefined, 'a terminal: fine with cmd')
  await until(async () => /\nhi\n/.test(await rig.screen(shTarget)), 'its echo') // typed and run before the next keys
  // a claude typed there, at its permission menu as the real one draws it (its cursor hidden: askOf's rule); any key picks
  const bin = join(rig.home, 'shellbin')
  mkdirSync(bin)
  writeFileSync(join(bin, 'claude'), `#!/usr/bin/env node\nprocess.stdout.write('\\x1b[?25lBash command\\r\\n\\r\\n  rm -rf build\\r\\n\\r\\nDo you want to proceed?\\r\\n❯ 1. Yes\\r\\n  2. No\\r\\n')\nprocess.stdin.setRawMode(true)\nprocess.stdin.once('data', d => (process.stdout.write('\\x1b[?25hpicked: ' + JSON.stringify(String(d)) + '\\r\\n'), process.exit(0)))\n`, { mode: 0o755 })
  await rig.rpc('input', { tab: sh, data: `${join(bin, 'claude')}\r` })
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === sh).runs === 'claude', 'claude running in the shell tab')
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === sh).status === 'waiting', 'its menu in the shell tab')
  assert.match((await shipper('send', { target: shTarget, text: 'go on' })).error, /is asking the user something: only they answer it/)
  assert.ok(!(await rig.screen(shTarget)).includes('picked:'), 'nothing picked in the shell tab')
  // a rotate whose client is revoked while it waits for Allow: revoked it stays
  const rotated = rig.rpc('clientRotate', { id: 'shipper' }).catch(e => e)
  const ask: any = await seen(app, (e: any) => e.ev === 'clientAsk' && e.what === 'rotate' && e.label === 'Shipper', 'the rotate asked')
  await rig.rpc('clientRm', { id: 'shipper' })
  await app.call('clientAnswer', { req: ask.req, allow: true })
  assert.match(String(await rotated), /Shipper was revoked while its new token waited for Allow/)
  assert.deepEqual((await rig.rpc('clientList')).map((c: any) => c.id), ['grok-bot'])
})

// each scope: the same call allowed with it, refused without it naming it (review of #12: a test per scope)
test('T1: each scope lifts its own refusal: create, send, cmd, yolo, remove, ship; --projects keeps it to its own', async t => {
  const rig = await fresh(t, { env: { LAKI_TERM_WAIT: '5000' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const app = await connect(rig)
  const add = async (label: string, scopes: string) => {
    const made = rig.rpc('clientAdd', { label, scopes })
    await app.call('clientAnswer', { req: (await seen(app, (e: any) => e.ev === 'clientAsk' && e.label === label, `${label} asked`)).req, allow: true })
    const token = readFileSync((await made).file, 'utf8').trim()
    return async (method: string, params: object) => (await fetch(`http://127.0.0.1:${rig.info().port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ method, params }) })).json()
  }
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const tab = (await until(() => rig.tab(ws.id))).id
  await until(async () => (await rig.screen(`${ws.id}/${tab}`)).includes('> '), 'its prompt')
  const shell = (await rig.rpc('tabNew', { ws: ws.id, kind: 'shell' })).id
  const spare = async (name: string) => (await rig.rpc('wsNew', { project: p.id, kind: 'local', name, another: true })).id
  // [scope, the other scopes it needs, the call]: refused without the scope (naming it), not refused by the gate with it
  const rows: [string, string, string, () => Promise<object>][] = [
    ['create', '', 'wsNew', async () => ({ project: p.id, name: 'made', preset: 'claude', prompt: 'hi' })],
    ['send', '', 'send', async () => ({ target: `${ws.id}/${tab}`, text: 'hello' })],
    ['cmd', 'create', 'tabNew', async () => ({ ws: ws.id, cmd: 'true' })],
    ['cmd', 'send', 'send', async () => ({ target: `${ws.id}/${shell}`, text: 'true' })],
    ['yolo', 'create', 'wsNew', async () => ({ project: p.id, name: `y${Math.random().toString(36).slice(2, 6)}`, preset: 'claude', perm: 'bypassPermissions', prompt: 'hi' })],
    ['remove', '', 'wsArchive', async () => ({ id: await spare(`a${Math.random().toString(36).slice(2, 6)}`) })],
    ['ship', '', 'prAct', async () => ({ ws: ws.id, act: 'draft' })],
  ]
  for (const [i, [scope, also, method, params]] of rows.entries()) {
    const without = await add(`no-${i}`, also || (scope === 'remove' ? 'ship' : 'remove')) // '' would be the defaults
    const withIt = await add(`with-${i}`, [also, scope].filter(Boolean).join(','))
    assert.match(String((await without(method, await params())).error), new RegExp(`that takes the ${scope} scope`), `${method} without ${scope}`)
    const r = await withIt(method, await params())
    assert.doesNotMatch(String(r.error ?? ''), /scope|no trusted client can/, `${method} with ${scope}: ${r.error}`)
  }
  // kept to some projects (shown on the Allow card): another project's workspace, tab or new workspace refused; its state only its own
  const other = join(rig.home, 'other')
  mkdirSync(other)
  for (const a of [['init', '-q', '-b', 'main'], ['commit', '-q', '--allow-empty', '-m', 'init']]) execFileSync('git', a, { cwd: other, env: rig.env })
  const o = await rig.rpc('projectAdd', { path: other })
  const made = rig.rpc('clientAdd', { label: 'Kept', projects: o.name })
  const ask: any = await seen(app, (e: any) => e.ev === 'clientAsk' && e.label === 'Kept', 'Kept asked')
  assert.deepEqual(ask.projects, [o.name])
  await app.call('clientAnswer', { req: ask.req, allow: true })
  const kept = (await made) as { projects: string[]; file: string }
  assert.deepEqual(kept.projects, [o.id])
  const token = readFileSync(kept.file, 'utf8').trim()
  const as = async (method: string, params: object) => (await fetch(`http://127.0.0.1:${rig.info().port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ method, params }) })).json()
  const not = new RegExp(`Kept works in ${o.name} only, not ${p.name}`)
  for (const [m, params] of [['wsNew', { project: p.id, prompt: 'x' }], ['send', { target: `${ws.id}/${tab}`, text: 'hi' }], ['screen', { target: ws.id }], ['diff', { ws: ws.id }]] as [string, object][]) assert.match((await as(m, params)).error, not, m)
  const v = (await as('state', {})).result
  assert.deepEqual([v.projects.map((x: any) => x.id), v.workspaces.some((w: any) => w.project === p.id)], [[o.id], false])
  assert.equal((await as('wsNew', { project: o.id, name: 'theirs', preset: 'claude', prompt: 'hi' })).error, undefined)
  // the workspace a call acts on is the one checked: a ws of its own project beside another's id is no decoy (review)
  const keeper = rig.rpc('clientAdd', { label: 'Keeper', scopes: 'create,send,remove', projects: o.id })
  await app.call('clientAnswer', { req: (await seen(app, (e: any) => e.ev === 'clientAsk' && e.label === 'Keeper', 'Keeper asked')).req, allow: true })
  const kt = readFileSync((await keeper).file, 'utf8').trim()
  const keep = async (method: string, params: object) => (await fetch(`http://127.0.0.1:${rig.info().port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${kt}` }, body: JSON.stringify({ method, params }) })).json()
  const b = await spare('b-decoy')
  for (const m of ['wsPeek', 'wsArchive', 'wsRm']) assert.match((await keep(m, { id: b, ws: 'theirs' })).error, new RegExp(`Keeper works in ${o.name} only, not ${p.name}`), m)
  const bw = (await rig.rpc('state')).workspaces.find((w: any) => w.id === b)
  assert.ok(bw && !bw.archived, "the other project's workspace: neither archived nor gone")
  // a chat by its id (forkOf, resume): any project's, so never a client's, its own project's included
  for (const [m, params] of [['tabNew', { ws: 'theirs', preset: 'claude', forkOf: 'sess-any' }], ['wsNew', { project: o.id, forkOf: 'sess-any', prompt: 'x' }], ['tabNew', { ws: 'theirs', preset: 'claude', resume: 'sess-any' }]] as [string, object][])
    assert.match((await keep(m, params)).error, /Keeper can't fork or resume a chat by its id/, m)
})

test("T9, T11: a token ends (90 days; never only when picked on the card), rotate renews it; last call and calls; limits: workspaces an hour, agents at once (a fan whole, archive frees one), messages a minute; nobody but you raises them", async t => {
  const rig = await fresh(t, { env: { LAKI_TERM_WAIT: '5000', LAKI_CLIENT_SEND_MS: '3000' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const app = await connect(rig)
  const allow = async (method: string, params: object, never = false) => {
    const from = app.events.length
    const made = rig.rpc(method, params)
    const ask: any = await until(() => app.events.slice(from).find((e: any) => e.ev === 'clientAsk'), `${method} asked`)
    await app.call('clientAnswer', { req: ask.req, allow: true, ...(never && { never: true }) })
    return { made: await made, ask }
  }
  const DAY = 86400_000
  // added: 90 days unless said, never only when picked (asked with --expires never, the card offers it)
  const { made: a, ask } = await allow('clientAdd', { label: 'Bot', scopes: 'create,send,remove', limits: 'ws=3,agents=10,send=3' })
  assert.deepEqual([ask.days, ask.never, ask.limits], [90, undefined, '3 workspaces an hour, 10 agents at once, 3 messages a minute'])
  assert.deepEqual([a.daysLeft, a.limits], [90, { wsPerHour: 3, agentsAtOnce: 10, sendsPerMinute: 3 }])
  const forever = await allow('clientAdd', { label: 'Forever', expires: 'never' }, true)
  assert.deepEqual([forever.ask.never, forever.made.daysLeft], [true, undefined])
  const asked = await allow('clientAdd', { label: 'Asked', expires: 'never' }) // never asked, not picked: 90 days
  assert.equal(asked.made.daysLeft, 90)
  await assert.rejects(rig.rpc('clientAdd', { label: 'X', expires: 'soon' }), /--expires soon: 30d, 90d/)
  await assert.rejects(rig.rpc('clientAdd', { label: 'X', limits: 'ws=0' }), /--limits ws=0/)
  const token = readFileSync(a.file, 'utf8').trim()
  const post = async (method: string, params: object) => (await fetch(`http://127.0.0.1:${rig.info().port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ method, params }) })).json()
  const listed = async () => (await rig.rpc('clientList')).find((c: any) => c.id === 'bot')
  // a call: its last call and count
  assert.equal((await listed()).lastAt, undefined)
  await post('state', {})
  const one = await listed()
  assert.ok(one.lastAt > Date.now() - 60_000 && one.calls === 1, JSON.stringify(one))
  // workspaces an hour: the fourth refused, naming the limit and when it frees
  const made: string[] = []
  for (let i = 0; i < 3; i++) {
    const r = await post('wsNew', { project: p.id, preset: 'claude', prompt: 'hi', name: `w${i}` })
    assert.ok(r.result, JSON.stringify(r))
    made.push(r.result.id)
  }
  assert.match((await post('wsNew', { project: p.id, preset: 'claude', prompt: 'hi', name: 'w3' })).error, /Bot reached its limit of 3 workspaces an hour: next at \d\d:\d\d/)
  assert.deepEqual([(await listed()).use.wsHour, (await listed()).use.sendsMinute], [3, 0])
  // messages a minute (here 3 s): the fourth refused, then again after the window
  const tab = (await until(() => rig.tab(made[0]), 'its claude')).id
  await until(async () => (await rig.tab(made[0])).status === 'idle', 'idle')
  for (let i = 0; i < 3; i++) assert.ok((await post('send', { target: `${made[0]}/${tab}`, text: `hi ${i}`, whenIdle: true })).result !== undefined)
  assert.match((await post('send', { target: `${made[0]}/${tab}`, text: 'hi 3', whenIdle: true })).error, /Bot reached its limit of 3 messages a minute/)
  await until(async () => (await post('send', { target: `${made[0]}/${tab}`, text: 'later', whenIdle: true })).result !== undefined, 'sends again after the window', 8000)
  // agents at once: a second client, 2 at once; a fan of 3 is refused whole; archive frees a slot
  const b = (await allow('clientAdd', { label: 'Busy', scopes: 'create,send,remove', limits: 'agents=2,ws=50' })).made
  const bt = readFileSync(b.file, 'utf8').trim()
  const bpost = async (method: string, params: object) => (await fetch(`http://127.0.0.1:${rig.info().port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${bt}` }, body: JSON.stringify({ method, params }) })).json()
  const before = (await rig.rpc('state')).workspaces.length
  assert.match((await bpost('wsFan', { project: p.id, presets: ['claude', 'claude', 'claude'], prompt: 'slow' })).error, /Busy reached its limit of 2 agents at once \(0 running or waiting, this one asks for 3\)/)
  assert.equal((await rig.rpc('state')).workspaces.length, before, 'none of the fan made')
  const slow: string[] = []
  for (let i = 0; i < 2; i++) slow.push((await bpost('wsNew', { project: p.id, preset: 'claude', prompt: 'slow', name: `s${i}` })).result.id)
  await until(async () => (await Promise.all(slow.map(w => rig.tab(w)))).every((x: any) => x?.status === 'running'), 'both at work')
  assert.match((await bpost('wsNew', { project: p.id, preset: 'claude', prompt: 'slow', name: 's2' })).error, /Busy reached its limit of 2 agents at once/)
  const arch = await bpost('wsArchive', { id: slow[0] })
  assert.equal(arch.error, undefined, JSON.stringify(arch))
  const freed = await bpost('wsNew', { project: p.id, preset: 'claude', prompt: 'hi', name: 's3' })
  assert.ok(freed.result, JSON.stringify(freed))
  // nobody but you raises them: the client itself, an agent
  assert.match((await bpost('clientRotate', { id: 'busy', limits: 'agents=99' })).error, /Busy can't call clientRotate: no trusted client can/)
  await assert.rejects(rig.rpc('clientRotate', { id: 'busy', limits: 'agents=99', from: { ws: slow[1], tab: (await rig.tab(slow[1])).id } }), /a trusted client is added from your own terminal|an agent can't/)
  // rotate: a fresh 90 days, its limits kept unless named
  const st = JSON.parse(readFileSync(join(rig.data, 'clients.json'), 'utf8'))
  st.find((c: any) => c.id === 'bot').expires = Date.now() - 1000 // ended a second ago
  writeFileSync(join(rig.data, 'clients.json'), JSON.stringify(st))
  await rig.stop()
  await rig.start()
  const app2 = await connect(rig)
  assert.match((await post('state', {})).error, /Bot's token expired on .+: laki client rotate bot gives it a new one/)
  const rot = rig.rpc('clientRotate', { id: 'bot' })
  await app2.call('clientAnswer', { req: ((await seen(app2, (e: any) => e.ev === 'clientAsk' && e.what === 'rotate', 'rotate asked')) as any).req, allow: true })
  const r2 = await rot
  assert.deepEqual([r2.daysLeft, r2.limits.wsPerHour, r2.limits.agentsAtOnce], [90, 3, 10])
  assert.ok((await (await fetch(`http://127.0.0.1:${rig.info().port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${readFileSync(a.file, 'utf8').trim()}` }, body: JSON.stringify({ method: 'state', params: {} }) })).json()).result, 'its new token works')
  assert.ok(Math.abs(r2.expiresAt - (Date.now() + 90 * DAY)) < 60_000)
})

test("T12: each client's log: a refusal with its reason, 20 reads one line of 20, never a message's text; a revoked token counted, never kept; the log is yours alone", async t => {
  const rig = await fresh(t, { env: { LAKI_TERM_WAIT: '5000', LAKI_CLIENT_LOG_MS: '200' } }) // a folded line rewritten 0.2 s on, not 5
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const app = await connect(rig)
  const made = rig.rpc('clientAdd', { label: 'Logger' })
  await app.call('clientAnswer', { req: (await seen(app, (e: any) => e.ev === 'clientAsk', 'asked') as any).req, allow: true })
  const c = await made
  const token = readFileSync(c.file, 'utf8').trim()
  const post = async (method: string, params: object, bearer = token) => (await fetch(`http://127.0.0.1:${rig.info().port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${bearer}` }, body: JSON.stringify({ method, params }) })).json()
  const ws = (await post('wsNew', { project: p.id, preset: 'claude', prompt: 'hi', name: 'logged' })).result
  const tab = (await until(() => rig.tab(ws.id), 'its claude')).id
  await until(async () => (await rig.tab(ws.id)).status === 'idle', 'idle')
  for (let i = 0; i < 20; i++) await post('screen', { target: `${ws.id}/${tab}` })
  const SAID = 'the-secret-plan-42'
  assert.equal((await post('send', { target: `${ws.id}/${tab}`, text: SAID, whenIdle: true })).error, undefined)
  assert.match((await post('wsRm', { id: ws.id })).error, /can't call wsRm/)
  assert.match((await post('send', { target: `${ws.id}/${tab}`, text: `!${SAID}` })).error, /Logger can't/)
  const { lines } = await rig.rpc('clientLog', { id: 'logger' })
  const screens = lines.filter((l: any) => l.method === 'screen')
  assert.deepEqual(screens.map((l: any) => [l.target, l.n, l.ok]), [[`${ws.id}/${tab}`, 20, true]])
  assert.ok(lines.some((l: any) => l.method === 'wsRm' && !l.ok && /takes the remove scope/.test(l.why) && l.target === ws.id), JSON.stringify(lines))
  assert.ok(lines.some((l: any) => l.method === 'wsNew' && l.ok && l.target === p.id))
  const refused = (await rig.rpc('clientLog', { id: 'logger', refused: true })).lines
  assert.ok(refused.length === 2 && refused.every((l: any) => !l.ok), JSON.stringify(refused))
  await until(() => existsSync(join(rig.data, 'client-log', 'logger.jsonl')), 'its file')
  const file = await until(() => (f => (f.includes('"n":20') ? f : ''))(readFileSync(join(rig.data, 'client-log', 'logger.jsonl'), 'utf8')), 'its folded line written (0.2 s on here)')
  assert.ok(!file.includes(SAID) && !JSON.stringify(lines).includes(SAID), 'never the text it sent')
  assert.ok(file.includes('"n":20'), file)
  assert.equal(statSync(join(rig.data, 'client-log', 'logger.jsonl')).mode & 0o777, 0o600)
  assert.ok((await rig.rpc('clientList')).find((x: any) => x.id === 'logger').today >= 23)
  // the log is yours: an agent's call and a client's are refused
  await assert.rejects(rig.rpc('clientLog', { id: 'logger', from: { ws: ws.id, tab } }), /an agent can't read what a trusted client did/)
  assert.match((await post('clientLog', { id: 'logger' })).error, /Logger can't call clientLog/)
  // a revoked token: counted, its caller said when the lookup finds one; the token kept nowhere
  await rig.rpc('clientRm', { id: 'logger' })
  for (let i = 0; i < 3; i++) assert.match((await post('state', {})).error, /revoked or isn't known/)
  const u = (await rig.rpc('clientLog', {})).unknown
  assert.ok(u.n === 3 && u.last > Date.now() - 60_000, JSON.stringify(u))
  let kept = ''
  try {
    kept = execFileSync('grep', ['-rl', token.slice(6), rig.data], { encoding: 'utf8' })
  } catch {} // grep: none found
  assert.equal(kept, '', 'the token kept nowhere')
})

test('client recipes: each names the token file, never the token; mcp is JSON; scopes stay narrow; an unknown --for lists them', async t => {
  const { RECIPES, RECIPE_IDS, recipeOf, recipeText } = await import('../src/shared/clientRecipes.ts')
  const token = `lakic_${'ab'.repeat(32)}`
  const ctx = { tokenFile: "/Users/me/.laki/clients/it's-me.token", lakiBin: '/Users/me/.local/bin/laki', name: "Grok's Bot", home: '/Users/me' }
  assert.deepEqual([...RECIPE_IDS].sort(), ['launchd', 'mcp', 'raycast', 'script', 'shortcuts'])
  for (const id of RECIPE_IDS) {
    const r = RECIPES[id]
    const o = r.make(ctx)
    const all = [o.snippet, ...o.steps, ...(o.files ?? []).map(f => f.content), recipeText(r, o)].join('\n')
    assert.ok(all.includes(ctx.tokenFile) || all.includes(ctx.tokenFile.replace(/'/g, `'\\''`)), `${id}: names the token's file`)
    assert.ok(!all.includes(token) && !all.includes('lakic_'), `${id}: never a token`)
    for (const s of ['cmd', 'yolo', 'remove', 'ship']) assert.ok(!(r.scopes as string[]).includes(s), `${id}: no ${s}`)
  }
  assert.deepEqual(RECIPES.script.scopes, []) // a status script: reads only
  const mcp = JSON.parse(RECIPES.mcp.make(ctx).snippet)
  assert.deepEqual(mcp.mcpServers.laki, { command: ctx.lakiBin, args: ['mcp'], env: { LAKI_CLIENT_TOKEN_FILE: ctx.tokenFile } })
  assert.match(RECIPES.launchd.make(ctx).snippet, /<string>\/Users\/me\/.laki\/clients\/it's-me.token<\/string>/) // XML, the ' as is
  // its job runs the script by a path launchd can open: never ~ (launchd expands none); no home known (the window's): $HOME
  assert.match(RECIPES.launchd.make(ctx).snippet, /<string>-c<\/string><string>exec '\/Users\/me\/bin\/laki-grok-s-bot\.sh'<\/string>/)
  assert.match(RECIPES.launchd.make({ ...ctx, home: undefined }).snippet, /<string>exec &quot;\$HOME\/bin\/laki-grok-s-bot\.sh&quot;<\/string>/)
  assert.doesNotMatch(RECIPES.launchd.make({ ...ctx, home: undefined }).snippet, /<string>[^<]*~/)
  assert.match(RECIPES.raycast.make(ctx).snippet, /LAKI_CLIENT_TOKEN_FILE='\/Users\/me\/.laki\/clients\/it'\\''s-me.token'/) // shell-quoted
  assert.throws(() => recipeOf('nope'), /one of: mcp, raycast, launchd, shortcuts, script/)
  // the CLI: --for an unknown recipe says the known ones before anything is asked
  const rig = await fresh(t)
  const bad = await rig.cli('client', 'add', 'x', '--for', 'nope')
  assert.notEqual(bad.code, 0)
  assert.match(bad.err, /--for nope\? one of: mcp, raycast, launchd, shortcuts, script/)
  const list = await rig.cli('client', 'recipes')
  assert.match(list.out, /^mcp\s+An MCP client/m)
  assert.match(list.out, /^script\s+.*\(reads only\)$/m)
})

test("T13: a bound client's token works from the first program that uses it only: another's call refused, logged once, one notice; an unbound one as before", async t => {
  const rig = await fresh(t, { env: { LAKI_TERM_WAIT: '5000' } })
  const app = await connect(rig)
  const add = async (label: string, bind?: boolean) => {
    const added = rig.rpc('clientAdd', { label, ...(bind && { bind: true }) })
    const ask: any = await seen(app, (e: any) => e.ev === 'clientAsk' && e.label === label, `${label} asked`)
    assert.equal(!!ask.bind, !!bind, 'the card says it binds')
    await app.call('clientAnswer', { req: ask.req, allow: true })
    return added
  }
  const bound = await add('Bound Bot', true)
  assert.equal(bound.bind, true)
  const free = await add('Free Bot')
  // two programs: node's binary at two paths (an APFS clone: no copy made), each in no tab and no terminal (detached)
  const prog = (name: string) => {
    const at = join(rig.home, name, 'node')
    mkdirSync(join(rig.home, name))
    copyFileSync(process.execPath, at, constants.COPYFILE_FICLONE)
    return at
  }
  const [a, b] = [prog('prog-a'), prog('prog-b')]
  const { port } = rig.info()
  const call = (bin: string, file: string) =>
    new Promise<string>(ok => {
      const js = `fetch('http://127.0.0.1:${port}/rpc', { method: 'POST', headers: { authorization: 'Bearer ' + require('fs').readFileSync(${JSON.stringify(file)}, 'utf8').trim() }, body: JSON.stringify({ method: 'ping' }) }).then(r => r.json()).then(j => console.log(j.error ? 'error: ' + j.error : 'ok'), e => console.log('error: ' + e))`
      const c = spawn(bin, ['-e', js], { env: { PATH: process.env.PATH ?? '' }, detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
      let out = ''
      c.stdout!.on('data', d => (out += d))
      c.stderr!.on('data', d => (out += d))
      c.on('exit', () => ok(out.trim()))
    })
  assert.equal(await call(a, bound.file), 'ok', 'the first program: allowed, and bound to it')
  const listed = (await rig.rpc('clientList')).find((c: any) => c.id === bound.id)
  assert.ok(listed.bound?.path.endsWith('/prog-a/node') && listed.bound.name === 'node' && !listed.bind, JSON.stringify(listed))
  assert.equal(await call(a, bound.file), 'ok', 'it again')
  assert.match(await call(b, bound.file), /error: Bound Bot's token is bound to node.*prog-b\/node.*refused/)
  const refused = (await rig.rpc('clientLog', { id: bound.id, refused: true })).lines
  assert.equal(refused.length, 1, JSON.stringify(refused))
  const notice: any = await seen(app, (e: any) => e.ev === 'notice' && e.title === 'Bound Bot: another program', 'a notice in the window')
  assert.deepEqual(notice.choices, ['Revoke', 'Allow this program'])
  assert.match(await call(b, bound.file), /refused/)
  assert.equal(app.events.filter((e: any) => e.ev === 'notice' && e.title === 'Bound Bot: another program').length, 1, 'one notice per program')
  // Allow this program: bound to it now, the first one refused
  await app.call('alertAnswer', { id: notice.id, choice: 'Allow this program' })
  await until(async () => (await rig.rpc('clientList')).find((c: any) => c.id === bound.id).bound.path.endsWith('/prog-b/node'), 'bound to the other')
  assert.equal(await call(b, bound.file), 'ok')
  assert.match(await call(a, bound.file), /refused/)
  // unbound: any program, as before
  assert.equal(await call(a, free.file), 'ok')
  assert.equal(await call(b, free.file), 'ok')
  assert.equal((await rig.rpc('clientList')).find((c: any) => c.id === free.id).bound, undefined)
})

test("T13: a bound client's call through Laki's own CLI (laki mcp) is the program's that started it, not Laki's helper", async t => {
  const { progBehind } = await import('../src/daemon/clients.ts')
  const { realpathSync } = await import('node:fs')
  const dir = mkdtempSync(join(tmpdir(), 'laki-behind-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const host = join(dir, 'host') // an MCP host: another program (node's binary at another path)
  copyFileSync(process.execPath, host, constants.COPYFILE_FICLONE)
  writeFileSync(join(dir, 'cli.js'), 'setTimeout(() => {}, 20000)') // stands in for Laki's cli.js (laki mcp)
  const own = realpathSync(process.execPath)
  // the host starts laki mcp (own executable, cli.js); its pid is the child's, written out (stdout.write: console.log
  // colors a number under FORCE_COLOR, which node --test sets on a terminal: a release's run)
  const parent = spawn(host, ['-e', `const c = require('child_process').spawn(${JSON.stringify(process.execPath)}, [${JSON.stringify(join(dir, 'cli.js'))}], { stdio: 'ignore' }); process.stdout.write(c.pid + '\\n'); setTimeout(() => {}, 20000)`], { stdio: ['ignore', 'pipe', 'ignore'] })
  t.after(() => parent.kill())
  const pid = Number(await new Promise<string>(ok => parent.stdout!.once('data', d => ok(String(d).trim()))))
  t.after(() => { try { process.kill(pid) } catch {} })
  await until(async () => (await progBehind(pid, own))?.path === realpathSync(host), 'the host, not laki mcp')
  // a program that isn't Laki's CLI: itself
  assert.equal((await progBehind(parent.pid!, own))?.path, realpathSync(host))
  // own's binary running something else (not cli.js): itself
  assert.equal((await progBehind(process.pid, own))?.path, own)
})

// a shared interpreter's script (clients.ts scriptFrom): shown beside node, python… on the binding card and in Settings,
// never checked (binding is to the interpreter's executable)
test("a shared interpreter's script: its first argument that isn't a flag; inline code and a native program: none", async () => {
  const { scriptFrom } = await import('../src/daemon/clients.ts')
  assert.equal(scriptFrom('/opt/homebrew/bin/node', ['node', '--experimental-strip-types', 'script.ts']), 'script.ts')
  assert.equal(scriptFrom('/usr/local/bin/node', ['node', '--require', 'ts-node/register', '/srv/bot.js', '--port', '3']), '/srv/bot.js')
  assert.equal(scriptFrom('/usr/local/bin/node', ['node', '-e', 'require("x")']), undefined)
  assert.equal(scriptFrom('/usr/bin/python3.12', ['python3', '-u', 'agent.py']), 'agent.py')
  assert.equal(scriptFrom('/usr/bin/python3', ['python3', '-m', 'mytool', 'go']), '-m mytool')
  assert.equal(scriptFrom('/usr/bin/python3', ['python3', '-c', 'print(1)']), undefined)
  assert.equal(scriptFrom('/bin/zsh', ['zsh', '-c', 'laki ls']), undefined)
  assert.equal(scriptFrom('/bin/bash', ['bash', './run.sh']), './run.sh')
  assert.equal(scriptFrom('/Users/me/.bun/bin/bun', ['bun', 'run', 'index.ts']), 'index.ts')
  assert.equal(scriptFrom('/usr/local/bin/deno', ['deno', 'run', '--allow-net', 'main.ts']), 'main.ts')
  assert.equal(scriptFrom('/usr/bin/node', ['node', '--', 'x.js']), 'x.js')
  assert.equal(scriptFrom('/Applications/Grok.app/Contents/MacOS/Grok', ['Grok', 'whatever.js']), undefined, 'a native program')
  assert.equal(scriptFrom('/usr/bin/node', ['node']), undefined, 'a REPL')
})
