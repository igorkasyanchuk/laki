// A secret kept for next time (laki secret's card: Keep for this project or all projects): its value in the Keychain or a
// 0600 file of Laki's data, only its name in the view; the next ask of the same name shows it saved, one click gives it;
// the project's wins over the global one; Remove forgets it; an agent can't.
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { passSecrets, pickSecrets, secretsIn } from '../src/shared/secrets.ts'
import { fresh, until, shared } from './helpers.ts'

const world = shared() // one daemon for this file's tests (helpers.ts shared)

test('kept secrets: kept for a project or all, given with one click, the project one first, forgotten', async t => {
  const rig = await world(t)
  const repo2 = join(rig.home, 'two')
  cpSync(rig.repo, repo2, { recursive: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const p2 = await rig.rpc('projectAdd', { path: repo2 })
  const up = async (project: string) => {
    const ws = await rig.rpc('wsNew', { project, preset: 'claude' })
    const tab = await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'claude up')
    return { ws, tab }
  }
  const a = await up(p.id)
  const ask = async (who: { ws: any; tab: any }, label: string) => {
    const asked = rig.rpc('secretAsk', { label, from: { tab: who.tab.id } })
    asked.catch(() => {})
    const card = await until(async () => (await rig.tab(who.ws.id)).secret, 'the card')
    return { asked, card }
  }
  // kept for this project: the next ask of the same name (any case) says so, one click gives it
  const one = await ask(a, 'Stripe key')
  assert.equal(one.card.saved, undefined)
  await rig.rpc('secretGive', { id: one.card.id, value: 'sk_test_project', keep: 'project' })
  await one.asked
  const v = await rig.rpc('stateOwn') // your own window's: the names; the masked state (an agent's) has none
  assert.ok(!JSON.stringify(v).includes('sk_test_project'), 'never in the view')
  assert.deepEqual(v.secretsKept.map((k: any) => [k.scope, k.label]), [[p.id, 'Stripe key']])
  assert.equal((await rig.rpc('state')).secretsKept, undefined)
  const file = join(rig.data, 'secrets', `${p.id}.stripe-key`) // a dot: no slug has one, so no two (project, name) pairs share a file
  assert.equal(readFileSync(file, 'utf8').trim(), 'sk_test_project')
  assert.equal(statSync(file).mode & 0o777, 0o600)
  const two = await ask(a, 'stripe KEY')
  assert.equal(two.card.saved, 'project')
  await rig.rpc('secretGive', { id: two.card.id, saved: true })
  assert.equal(readFileSync((await two.asked).path, 'utf8'), 'sk_test_project')
  // another project: not this one's; kept for all projects, then the first project's own still wins there
  const b = await up(p2.id)
  const three = await ask(b, 'Stripe key')
  assert.equal(three.card.saved, undefined)
  await rig.rpc('secretGive', { id: three.card.id, value: 'sk_test_all', keep: 'all' })
  await three.asked
  const four = await ask(a, 'Stripe key')
  assert.equal(four.card.saved, 'project')
  await rig.rpc('secretGive', { id: four.card.id, saved: true })
  assert.equal(readFileSync((await four.asked).path, 'utf8'), 'sk_test_project')
  // Remove: the user's alone; forgotten, the next ask is the global one's
  await assert.rejects(rig.rpc('secretForget', { scope: p.id, label: 'Stripe key', from: { ws: a.ws.id, tab: a.tab.id } }), /an agent can't forget a kept secret/)
  await rig.rpc('secretForget', { scope: p.id, label: 'Stripe key' })
  const five = await ask(a, 'Stripe key')
  assert.equal(five.card.saved, 'all')
  await rig.rpc('secretGive', { id: five.card.id, saved: true })
  assert.equal(readFileSync((await five.asked).path, 'utf8'), 'sk_test_all')
  assert.deepEqual((await rig.rpc('stateOwn')).secretsKept.map((k: any) => k.scope), ['*'])
  // a card open as its kept one is removed: it says so (no Saved to click into an error)
  const six = await ask(a, 'Stripe key')
  assert.equal(six.card.saved, 'all')
  await rig.rpc('secretForget', { scope: '*', label: 'Stripe key' })
  await until(async () => (s => s && s.id === six.card.id && s.saved === undefined)((await rig.tab(a.ws.id)).secret), 'the card without Saved')
  await rig.rpc('secretGive', { id: six.card.id, refuse: true })
  await assert.rejects(six.asked)
  // a project removed: its kept ones go with it, values too; one added later under its name (its id) starts with none
  const seven = await ask(b, 'Deploy token')
  await rig.rpc('secretGive', { id: seven.card.id, value: 'dt_test', keep: 'project' })
  await seven.asked
  const dt = join(rig.data, 'secrets', `${p2.id}.deploy-token`)
  assert.equal(readFileSync(dt, 'utf8').trim(), 'dt_test')
  await rig.rpc('wsRm', { id: b.ws.id })
  await rig.rpc('projectRm', { id: p2.id })
  assert.deepEqual((await rig.rpc('stateOwn')).secretsKept ?? [], [])
  assert.ok(!existsSync(dt), 'its value gone')
})

test("kept secrets: who got one: each give's workspace newest first, the count, 20 kept; a card says the last give and a workspace's first; never to an agent", async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const up = async () => {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
    const tab = await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'claude up')
    return { ws, tab }
  }
  const ask = async (who: { ws: any; tab: any }) => {
    const asked = rig.rpc('secretAsk', { label: 'Stripe key', from: { tab: who.tab.id } })
    asked.catch(() => {})
    const card = await until(async () => (await rig.rpc('stateOwn')).tabs.find((x: any) => x.id === who.tab.id)?.secret, 'the card') // your own window's
    return { asked, card }
  }
  const kept = async () => (await rig.rpc('stateOwn')).secretsKept[0]
  const a = await up()
  const b = await up()
  // kept with its first give: a's
  const one = await ask(a)
  await rig.rpc('secretGive', { id: one.card.id, value: 'sk_test_given', keep: 'project' })
  await one.asked
  assert.deepEqual([(await kept()).count, (await kept()).given.map((g: any) => g.ws)], [1, [a.ws.id]])
  // b asks: its first time; the last give was a's
  const two = await ask(b)
  assert.equal(two.card.first, true)
  assert.equal(two.card.last.name, (w => w.name || w.id)((await rig.rpc('state')).workspaces.find((w: any) => w.id === a.ws.id)), 'its name as shown')
  // an agent's view (the masked one) has neither the list nor the last give's workspace
  const masked = (await rig.rpc('state')).tabs.find((x: any) => x.id === b.tab.id).secret
  assert.equal(masked.last, undefined)
  assert.equal((await rig.rpc('state')).secretsKept, undefined)
  await rig.rpc('secretGive', { id: two.card.id, saved: true })
  await two.asked
  const k = await kept()
  assert.equal(k.count, 2)
  assert.deepEqual(k.given.map((g: any) => g.ws), [b.ws.id, a.ws.id], 'the newest first')
  assert.ok(k.given[0].at >= k.given[1].at)
  // a asks again: not its first
  const three = await ask(a)
  assert.equal(three.card.first, false)
  await rig.rpc('secretGive', { id: three.card.id, saved: true })
  await three.asked
  // 20 kept, every one counted
  for (let i = 0; i < 20; i++) {
    const x = await ask(i % 2 ? a : b)
    await rig.rpc('secretGive', { id: x.card.id, saved: true })
    await x.asked
  }
  const all = await kept()
  assert.equal(all.count, 23)
  assert.equal(all.given.length, 20)
  assert.ok(!JSON.stringify(all).includes('sk_test_given'), 'no value')
  assert.ok(!JSON.stringify(all).includes('.laki-secrets'), 'no path')
})

test('S80: a /secret file a message not sent yet names is kept until a day after it goes; one nobody names goes at 24 hours', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'claude up')
  const secret = async (label: string, o = {}) => (await rig.rpc('secretKeep', { value: 'fake-secret', label, ws: ws.id, ...o })).path as string
  const [later, queued, waits, repeats, nobody, prefix] = [await secret('later'), await secret('queued'), await secret('waits', { ws: undefined }), await secret('repeats'), await secret('nobody'), await secret('prefix')]
  const hours = (n: number) => rig.rpc('secretsTidy', { now: Date.now() + n * 3600e3 })
  const l = await rig.rpc('laterAdd', { tab: tab.id, text: `sign in with ${later}. Not ${prefix}2`, at: Date.now() + 48 * 3600e3 })
  await rig.rpc('send', { target: tab.id, text: 'slow work' })
  await until(async () => (await rig.tab(ws.id)).status === 'running', 'at work')
  await rig.rpc('send', { target: tab.id, text: `then read "${queued}"`, whenIdle: true })
  const put = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: `use ${waits}`, startAt: Date.now() + 48 * 3600e3 })
  const task = await rig.rpc('scheduleSet', { project: p.id, preset: 'claude', prompt: `check with ${repeats}`, when: 'every day at 2am' })
  const left = () => [later, queued, waits, repeats, nobody, prefix].map(f => existsSync(f))
  assert.equal(await hours(25), 2, 'the one nobody names, and one that only starts another path')
  assert.deepEqual(left(), [true, true, true, true, false, false])
  assert.equal(readFileSync(later, 'utf8'), 'fake-secret')
  // named no more: a day after the last look, not at once
  await rig.rpc('laterRm', { id: l.id })
  await rig.rpc('queueClear', { target: tab.id })
  await rig.rpc('wsRm', { id: put.id })
  assert.equal(await hours(26), 0)
  assert.equal(await hours(50), 3)
  assert.deepEqual(left(), [false, false, false, true, false, false], 'a repeating task keeps its own')
  await rig.rpc('scheduleRm', { id: task.id })
  assert.equal(await hours(80), 1)
  assert.ok(!rig.out.includes('fake-secret'), 'no value in the log')
})

// R132: with no Keychain (the rig) a kept value waits in a file: read back after a restart as it was typed
test('R132: a kept secret with blanks at its ends, or of several lines, is given after a restart byte for byte', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const ask = async (label: string) => {
    const tab = await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'claude up')
    const asked = rig.rpc('secretAsk', { label, from: { tab: tab.id } })
    asked.catch(() => {})
    return { asked, card: await until(async () => (await rig.tab(ws.id)).secret, 'the card') }
  }
  const values = { Blanks: ' fake pa ss ', Lines: '  fake first\nfake second\n  ' }
  for (const [label, value] of Object.entries(values)) {
    const { asked, card } = await ask(label)
    await rig.rpc('secretGive', { id: card.id, value, keep: 'project' })
    assert.equal(readFileSync((await asked).path, 'utf8'), value, label)
  }
  await rig.stop()
  await rig.start()
  for (const [label, value] of Object.entries(values)) {
    const { asked, card } = await ask(label)
    assert.equal(card.saved, 'project')
    await rig.rpc('secretGive', { id: card.id, saved: true })
    assert.equal(readFileSync((await asked).path, 'utf8'), value, `${label}, after the restart`)
  }
})

for (const keep of [true, false])
  test(`R193: an ask for a secret is there after a restart, ${keep ? 'its terminal kept' : 'its agent started again'}: given, one message with its file; refused, one; the value nowhere else`, async t => {
    const rig = await fresh(t)
    if (keep) await rig.rpc('settingsSet', { ptyHost: true })
    const p = await rig.rpc('projectAdd', { path: rig.repo })
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
    const id = (await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'claude up')).id
    const its = async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === id)
    const again = async () => {
      if (keep) await rig.cli('stop', '--keep')
      else process.kill(rig.info().pid, 'SIGTERM')
      await until(() => !existsSync(join(rig.data, 'daemon.json')), 'stopped')
      await rig.start()
      return until(async () => (await its()).secret, 'its card again')
    }
    const file = join(rig.data, 'secret-asks.json')
    rig.rpc('secretAsk', { label: 'Stripe key', from: { tab: id } }).catch(() => {})
    await until(async () => (await its()).secret, 'the card')
    assert.equal(statSync(file).mode & 0o777, 0o600)
    const card = await again()
    assert.deepEqual([card.label, card.restarted], ['Stripe key', true])
    await until(async () => (await its()).status === 'idle', 'idle')
    await rig.rpc('secretGive', { id: card.id, value: 'fake-secret-r193' })
    const said = /The user gave .Stripe key.*?in (\S+) \(read/
    const got = await until(async () => said.exec((await rig.screen(id)).replace(/\n/g, '')), 'its message')
    assert.equal(readFileSync(got![1], 'utf8'), 'fake-secret-r193')
    assert.equal(statSync(got![1]).mode & 0o777, 0o600)
    assert.equal(existsSync(file), false, 'nothing open')
    for (const f of ['state.json', 'daemon.log', 'prompts.json']) if (existsSync(join(rig.data, f))) assert.ok(!readFileSync(join(rig.data, f), 'utf8').includes('fake-secret-r193'), f)
    assert.ok(!JSON.stringify(await rig.rpc('state')).includes('fake-secret-r193'))
    // refused: said once too; asked again since the restart: the new card alone
    rig.rpc('secretAsk', { label: 'GitHub token', from: { tab: id } }).catch(() => {})
    await until(async () => (await its()).secret, 'another')
    const two = await again()
    const live = rig.rpc('secretAsk', { label: 'github token', from: { tab: id } })
    live.catch(() => {})
    const three = await until(async () => (s => s && s.id !== two.id && s)((await its()).secret), 'asked again')
    assert.equal(three.restarted, undefined)
    await rig.rpc('secretGive', { id: three.id, refuse: true })
    await assert.rejects(live, /refused/)
    // past its time, or its tab gone: no card
    rig.rpc('secretAsk', { label: 'Old', from: { tab: id } }).catch(() => {})
    await until(async () => (await its()).secret, 'a third')
    process.kill(rig.info().pid, 'SIGTERM')
    await until(() => !existsSync(join(rig.data, 'daemon.json')), 'stopped')
    const l = JSON.parse(readFileSync(file, 'utf8'))
    writeFileSync(file, JSON.stringify([{ ...l[0], at: Date.now() - 16 * 60_000 }, { ...l[0], id: 'x', tab: 'gone' }]))
    await rig.start()
    await until(async () => !!(await its()), 'back')
    assert.equal((await its()).secret, undefined)
    assert.equal(existsSync(file), false)
  })

test("R193: after a restart: a shell's ask has no card (nobody there hears a message); an agent that ended keeps its card until it runs again", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const id = (await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'claude up')).id
  const sh = (await rig.rpc('tabNew', { ws: ws.id, kind: 'shell' })).id
  const of = async (tab: string) => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab)
  for (const [tab, label] of [[id, 'Stripe key'], [sh, 'Shell key']]) {
    rig.rpc('secretAsk', { label, from: { tab } }).catch(() => {})
    await until(async () => (await of(tab)).secret, label)
  }
  await rig.stop()
  await rig.start()
  const card = await until(async () => (await of(id)).secret, "the agent's card again")
  assert.equal((await of(sh)).secret, undefined, "the shell's: gone, as its command")
  await until(async () => (await of(id)).status === 'idle', 'idle')
  await rig.rpc('send', { target: id, text: 'exit' })
  await until(async () => (await of(id)).status === 'exited', 'ended')
  await assert.rejects(rig.rpc('secretGive', { id: card.id, value: 'fake-secret-ended' }), /isn't running/)
  assert.equal((await of(id)).secret?.id, card.id, 'not told: its card stays')
  assert.deepEqual(readdirSync(join(rig.data, 'ws-secrets', ws.id)), [], 'and no file of the value')
  await rig.rpc('secretGive', { id: card.id, refuse: true })
  assert.equal((await of(id)).secret, undefined, 'a no goes, nobody to tell')
})

test("R193: a restarted ask holds nothing back: its agent went on, so a permission your rule allows is still answered while the card is open", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, allow: [{ tool: 'Bash', pattern: 'npm test' }] })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const id = (await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'claude up')).id
  const its = async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === id)
  rig.rpc('secretAsk', { label: 'Stripe key', from: { tab: id } }).catch(() => {})
  await until(async () => (await its()).secret, 'the card')
  await rig.stop()
  await rig.start()
  await until(async () => (x => x.secret?.restarted && x.status === 'idle')(await its()), 'its card again, its agent up')
  await rig.rpc('send', { target: id, text: 'perm bash :: npm test' })
  await until(async () => /picked: Yes\b/.test(await rig.screen(id)), 'answered by the rule', 8000)
  assert.equal((await its()).secret.label, 'Stripe key', 'the card is still there')
  // one no rule answers: laki answer takes it too
  await until(async () => (await its()).status === 'idle', 'idle again')
  await rig.rpc('send', { target: id, text: 'perm bash :: npm run build' })
  await until(async () => (await its()).ask?.options.length, 'its next ask')
  assert.match((await rig.cli('answer', ws.id)).out, /npm run build/)
})

test("C57: /secret takes a 1Password reference: op's answer in the 0600 file, once; nowhere else; no op, a refusal, another window's or an agent's call: nothing attached", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const ref = 'op://Work/Stripe/key'
  const keep = (value: string, o = {}) => rig.rpc('secretKeep', { value, label: 'STRIPE_KEY', ws: ws.id, ...o })
  const kept = () => readdirSync(dirname(path)).length
  await assert.rejects(keep(ref), /op isn't installed: brew install 1password-cli/)
  mkdirSync(join(rig.home, 'bin'), { recursive: true })
  const op = (body: string) => writeFileSync(join(rig.home, 'bin', 'op'), `#!/bin/sh\necho "$@" >> "$HOME/op.args"\n${body}\n`, { mode: 0o755 })
  const value = ['fake', 'from', 'op'].join('-')
  op(`printf ${value}`)
  const { path } = await keep(` ${ref} `)
  assert.equal(readFileSync(path, 'utf8'), value)
  assert.equal(statSync(path).mode & 0o777, 0o600)
  assert.equal(readFileSync(join(rig.home, 'op.args'), 'utf8'), `read --no-newline ${ref}\n`, 'asked once')
  const spaced = await keep('"op://My Vault/Stripe live/api key"')
  assert.equal(readFileSync(spaced.path, 'utf8'), value, 'as 1Password copies one with spaces: quoted')
  assert.match(readFileSync(join(rig.home, 'op.args'), 'utf8'), /\nread --no-newline op:\/\/My Vault\/Stripe live\/api key\n$/)
  const n = kept()
  op(`echo ${value}; echo '[ERROR] 2026/12/31 01:02:03 authorization prompt dismissed, please try again' >&2; exit 1`)
  await assert.rejects(keep(ref), (e: Error) => e.message === "1Password's op: authorization prompt dismissed, please try again")
  op('exit 0')
  await assert.rejects(keep(ref), /field is empty/)
  op(`printf ${value}`)
  const cli = await fetch(`http://127.0.0.1:${rig.info().port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${rig.info().token}`, 'content-type': 'application/json' }, body: JSON.stringify({ method: 'secretKeep', params: { value: ref, label: 'X', window: true } }) })
  assert.ok((await cli.json()).error, "not the app's window")
  assert.equal(kept(), n, 'nothing attached by any of them')
  const plain = await keep('op://a b')
  assert.equal(readFileSync(plain.path, 'utf8'), 'op://a b', 'not a reference: a value as typed')
  await rig.rpc('save').catch(() => {})
  for (const [what, text] of [['the view', JSON.stringify(await rig.rpc('state'))], ['state.json', readFileSync(join(rig.data, 'state.json'), 'utf8')], ['the log', rig.out]] as const) assert.ok(!text.includes(value), what)
  assert.match(rig.out, /STRIPE_KEY kept from 1Password \(op:\/\/Work\/Stripe\/key\)/)
})

test("C58: several pasted secrets: each value once, one left as it is, a repeated one replaced everywhere, words typed meanwhile kept", () => {
  const key = (n: number) => `ghp_${String(n).repeat(3)}${'aB3'.repeat(11)}`
  const [a, b, c] = [key(1), key(2), key(3)]
  const text = `A=${a}\nB=${b}\nEXAMPLE=${c}\nagain ${a}`
  const spans = secretsIn(text)
  const all = pickSecrets(text, spans, new Set())
  assert.deepEqual(all.map(x => x.value), [a, b, c])
  assert.ok(all.every(x => x.kind === 'GitHub token' && !x.left))
  const picks = pickSecrets(text, spans, new Set([c]))
  assert.deepEqual(picks.map(x => !!x.left), [false, false, true])
  const sent = passSecrets(`${text} and go`, picks.filter(x => !x.left).map((x, i) => [x.value, `(file $${i})`]))
  assert.equal(sent, `A=(file $0)\nB=(file $1)\nEXAMPLE=${c}\nagain (file $0) and go`)
  assert.deepEqual(pickSecrets('', secretsIn(''), new Set([c])), [])
})
