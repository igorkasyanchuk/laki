// R2: widget.json's needs: its programs looked for on the PATH its commands get, a Laki too old never runs it, and the
// checker asks for the programs its commands run
import { strict as assert } from 'node:assert'
import { chmodSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { binsIn } from '../src/shared/widgetSchema.ts'
import { fresh, until } from './helpers.ts'

const make = (rig: any, id: string, m: object) => {
  mkdirSync(join(rig.data, 'widgets', id), { recursive: true })
  writeFileSync(join(rig.data, 'widgets', id, 'widget.json'), JSON.stringify(m))
}
const find = async (rig: any, id: string) => (await rig.rpc('state')).widgets?.find((w: any) => w.id === id)

test('needs.bins: each looked for on its PATH, again as it is turned on; needs.laki newer than this build: never run', async t => {
  const rig = await fresh(t)
  make(rig, 'j', { name: 'J', fetch: 'echo "{}" | jqlaki .', needs: { bins: ['jqlaki', 'sh'] }, sample: {}, ui: { type: 'text', value: 'x' } })
  make(rig, 'new', { name: 'New', fetch: 'echo "{}"', needs: { laki: '99.0' }, sample: {}, ui: { type: 'text', value: 'x' } })
  await rig.rpc('widgetReload')
  let j = await find(rig, 'j')
  assert.deepEqual(j.needs, ['jqlaki', 'sh'])
  assert.deepEqual(j.missingBins, ['jqlaki'], 'sh is there, jqlaki not')
  const bin = join(rig.env.HOME, 'bin', 'jqlaki')
  writeFileSync(bin, '#!/bin/sh\ncat\n')
  chmodSync(bin, 0o755)
  await rig.rpc('widgetSet', { id: 'j', on: true })
  j = await find(rig, 'j')
  assert.equal(j.missingBins, undefined, 'looked for again as it was turned on')
  const n = await find(rig, 'new')
  assert.match(n.tooNew, /needs Laki 99\.0 or newer: this is \d/)
  await assert.rejects(rig.rpc('widgetSet', { id: 'new', on: true }), /New needs Laki 99\.0 or newer/)
  assert.equal((await rig.rpc('widgetRun', { id: 'new' })).ok, false, 'never run')
  // one file: <laki.needs>
  writeFileSync(join(rig.data, 'widgets', 'one.5m.sh'), '#!/bin/sh\n# <laki.needs>ghlaki jq laki 0.1</laki.needs>\n# <laki.sample>{}</laki.sample>\necho "{}"\n')
  chmodSync(join(rig.data, 'widgets', 'one.5m.sh'), 0o755)
  await rig.rpc('widgetReload')
  const one = await find(rig, 'one')
  assert.deepEqual(one.needs, ['ghlaki', 'jq'])
  assert.ok(one.missingBins.includes('ghlaki'))
  assert.equal(one.tooNew, undefined, 'laki 0.1: any build')
})

test('the checker warns at a program its commands run that needs.bins leaves out', async t => {
  const rig = await fresh(t)
  make(rig, 'c', { name: 'C', fetch: 'FOO=1 gh pr list --json n --jq ".[] | .n" | jq -s . && echo done', actions: { open: { run: 'cd x; python3 go.py' } }, needs: { bins: ['gh'] }, sample: {}, ui: { type: 'text', value: 'x' } })
  await rig.rpc('widgetReload')
  const { problems } = await rig.rpc('widgetCheck', { id: 'c' })
  const warns = problems.filter((p: any) => p.where.endsWith('needs') && p.level === 'warn').map((p: any) => p.text.split(':')[0])
  assert.deepEqual(warns.sort(), ['jq', 'python3'], 'gh listed; cd, echo builtins; .n in quotes skipped')
  assert.ok(!problems.some((p: any) => p.level === 'error'))
  make(rig, 'b', { name: 'B', needs: { bins: ['no way'], laki: 'soon' }, ui: { type: 'text', value: 'x' } })
  await rig.rpc('widgetReload')
  const b = (await rig.rpc('widgetCheck', { id: 'b' })).problems.filter((p: any) => p.level === 'error').map((p: any) => p.where)
  assert.deepEqual(b, ['widget.json needs.bins', 'widget.json needs.laki'])
})

test('binsIn: each segment’s first word, past assignments and sudo; not builtins, paths or what every Mac has', () => {
  assert.deepEqual(binsIn('A=1 B=2 jq . | sudo rg x && ./run.sh; $LAKI_CLI x; cat f | yq'), ['jq', 'rg', 'yq'])
  assert.deepEqual(binsIn('echo "$(node -v)" `deno --version`'), ['node', 'deno'])
  assert.deepEqual(binsIn('if test -f x; then gh api y; fi'), ['gh'])
  assert.deepEqual(binsIn('gh pr list 2>&1 | jq . >&2; rg x &>/dev/null'), ['gh', 'jq', 'rg'], 'a redirection’s & starts nothing')
})

// F125: Hide secrets holds for what extensions run: a secret-looking variable of the Mac's comes only by needs.env
test('F125: with Hide secrets on a fetch gets no secret-looking variable but the ones needs.env names; a failure and Check name it; off: as before', async t => {
  const rig = await fresh(t, { env: { FAKE_API_TOKEN: 'fake-secret', LAKI_WIDGET_LOG_MS: '20' } })
  const ui = { type: 'text', value: '{{v}}' }
  const base = { name: 'V', fetch: 'echo "{\\"v\\": \\"[$FAKE_API_TOKEN]\\", \\"own\\": \\"$WIDGET_KEY\\"}"', config: { key: { type: 'secret' } }, sample: {}, ui }
  make(rig, 'v', base)
  make(rig, 'bad', { name: 'Bad', fetch: 'test -n "$FAKE_API_TOKEN" || { echo no luck >&2; exit 3; }', sample: {}, ui })
  await rig.rpc('settingsSet', { hideSecrets: false })
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'v', on: true, config: { key: 'fake-own' } })
  const got = async () => {
    await until(async () => (await rig.rpc('widgetRun', { id: 'v' })).ok, 'it ran') // one under way as it's turned on: refused
    return JSON.parse((await rig.rpc('widgetRuns', { id: 'v', data: true })).data)
  }
  assert.deepEqual(await got(), { v: '[fake-secret]', own: 'fake-own' }, 'off: as before')
  await rig.rpc('settingsSet', { hideSecrets: true })
  assert.deepEqual(await got(), { v: '[]', own: 'fake-own' }, "on: held; its own secret's there")
  const warn = async (id: string) => (await rig.rpc('widgetCheck', { id })).problems.filter((p: any) => p.level === 'warn' && /Hide secrets/.test(p.text)).map((p: any) => p.text)
  assert.match((await warn('v'))[0], /^FAKE_API_TOKEN: Hide secrets keeps it from its commands: add it \("needs": \{ "env": \["FAKE_API_TOKEN"\] \}\)/)
  // one that fails for it says which
  await rig.rpc('widgetSet', { id: 'bad', on: true })
  await until(async () => (await rig.rpc('widgetRuns', { id: 'bad' })).runs.length > 0, 'it ran')
  const run = (await rig.rpc('widgetRuns', { id: 'bad' })).runs[0]
  assert.match(run.hint, /^Hide secrets keeps FAKE_API_TOKEN from it: name it in needs\.env/)
  assert.match(run.stderr, /no luck\n\[Laki\] Hide secrets keeps FAKE_API_TOKEN/)
  // named: it comes, and the sheet says so; never its value
  make(rig, 'v', { ...base, needs: { env: ['FAKE_API_TOKEN'] } })
  await rig.rpc('widgetReload')
  assert.equal((await got()).v, '[fake-secret]')
  assert.deepEqual(await warn('v'), [])
  assert.deepEqual((await find(rig, 'v')).needsEnv, ['FAKE_API_TOKEN'])
  const what = (await rig.rpc('widgetWhat', { id: 'v' })).text
  assert.match(what, /It gets these variables of this Mac's environment even with Hide secrets on: `FAKE_API_TOKEN`\./)
  assert.ok(!what.includes('fake-secret'))
  // let through and printed on stderr: masked in its runs
  make(rig, 'bad', { name: 'Bad', fetch: 'echo "with $FAKE_API_TOKEN" >&2; exit 3', needs: { env: ['FAKE_API_TOKEN'] }, sample: {}, ui })
  await rig.rpc('widgetReload')
  const last = await until(async () => (await rig.rpc('widgetRun', { id: 'bad' }), (r => /^with /.test(r?.stderr ?? '') && r)((await rig.rpc('widgetRuns', { id: 'bad' })).runs[0])), 'its new run')
  assert.match(last.stderr, /^with ••••/)
  // names only
  make(rig, 'n', { name: 'N', needs: { env: ['$NOPE'] }, ui: { type: 'text', value: 'x' } })
  await rig.rpc('widgetReload')
  assert.deepEqual((await rig.rpc('widgetCheck', { id: 'n' })).problems.filter((p: any) => p.level === 'error').map((p: any) => p.where), ['widget.json needs.env'])
})

test("F125: a repo's extension that adds a name to needs.env is off until you look again", async t => {
  const rig = await fresh(t, { env: { FAKE_API_TOKEN: 'fake-secret' } })
  const d = join(rig.repo, '.laki/extensions/v')
  const write = (needs?: object) => (mkdirSync(d, { recursive: true }), writeFileSync(join(d, 'widget.json'), JSON.stringify({ name: 'V', fetch: 'echo "{}"', sample: {}, ui: { type: 'text', value: 'x' }, ...(needs && { needs }) })))
  write()
  await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('widgetReload')
  const id = (await rig.rpc('state')).widgets.find((w: any) => w.name === 'V').id
  await rig.rpc('widgetSet', { id, on: true, seen: (await rig.rpc('widgetWhat', { id })).hash })
  assert.equal((await find(rig, id)).on, true)
  write({ env: ['FAKE_API_TOKEN'] })
  await rig.rpc('widgetReload')
  const w = await find(rig, id)
  assert.deepEqual([w.on, w.changed], [false, true])
  assert.match((await rig.rpc('widgetWhat', { id })).text, /`FAKE_API_TOKEN`/)
})

test('F125: a rewrite that only adds a name to needs.env turns it off, as a new command does', async t => {
  const rig = await fresh(t, { env: { FAKE_API_TOKEN: 'fake-secret' } })
  const write = (more: object) => rig.rpc('widgetWrite', { id: 'v', files: { 'widget.json': JSON.stringify({ name: 'V', fetch: 'echo "{}"', sample: {}, ui: { type: 'text', value: 'x' }, ...more }) } })
  await write({})
  await rig.rpc('widgetSet', { id: 'v', on: true, seen: (await rig.rpc('widgetWhat', { id: 'v' })).hash })
  await write({ description: 'Only its looks' })
  assert.equal((await find(rig, 'v')).on, true, 'what it runs is the same')
  await write({ needs: { env: ['FAKE_API_TOKEN'] } })
  assert.equal((await find(rig, 'v')).on, false)
})
