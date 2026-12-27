// C45: codex exec's web search off for one Laki AI ask or one consult: only with the flag and the value this Mac's
// `codex exec --help` lists, nothing of codex's own config written; the next call as before
import assert from 'node:assert/strict'
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { fresh, until } from './helpers.ts'

const HELP = `Run Codex non-interactively

Usage: codex exec [OPTIONS] [PROMPT]

Options:
      --json
          Print events
      --web-search <MODE>
          Select the built-in web search mode for local exec. Full access can promote cached to live

          [possible values: disabled, cached, indexed, live]

      --strict-config
`
async function world(t: TestContext, help?: string) {
  const rig = await fresh(t, { env: { OPENAI_API_KEY: 'fake-secret' } })
  if (help) {
    await rig.stop()
    writeFileSync(join(rig.home, 'codex-exec-help'), help)
    await rig.start()
  }
  await rig.rpc('settingsSet', { ai: { ...(await rig.rpc('state')).settings.ai, backend: 'codex' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, kind: 'shell', name: 'one' })
  const runs = () => rig.fakeLog().filter((l: any) => l.bin === 'codex' && l.args?.[0] === 'exec').map((l: any) => l.args as string[])
  const ask = async (o: object = {}) => (await rig.rpc('aiAsk', { text: 'what is new', ...o }), await until(async () => !(await rig.rpc('aiState', {})).busy, 'its answer'))
  return { rig, ws, runs, ask }
}
const off = (a: string[]) => a.includes('--web-search') && a[a.indexOf('--web-search') + 1]

test("C45: web search off for one ask and one consult, said in each one's record; the next as before; no config file", async t => {
  const { rig, ws, runs, ask } = await world(t, HELP)
  await until(async () => (await rig.rpc('aiState', {})).webOff, 'its codex has the flag')
  await ask({ web: 'off' })
  await ask()
  assert.deepEqual(runs().map(off), ['disabled', false])
  assert.deepEqual((await rig.rpc('aiState', {})).calls.slice(0, 2).map((c: any) => c.web), [undefined, 'off'], 'newest first')
  await rig.rpc('tabConsult', { ws: ws.id, prompt: 'look', preset: 'codex', web: 'off' })
  await rig.rpc('tabConsult', { ws: ws.id, prompt: 'look again', preset: 'codex' })
  assert.deepEqual(runs().slice(2).map(off), ['disabled', false])
  assert.deepEqual((await rig.rpc('consultList', { ws: ws.id })).map((c: any) => c.web), [undefined, 'off'])
  await assert.rejects(rig.rpc('tabConsult', { ws: ws.id, prompt: 'look', preset: 'claude', web: 'off' }), /codex's alone, not claude's/)
  assert.ok(!existsSync(join(rig.home, '.codex', 'config.toml')))
})

test('C45: one that waited over a restart still goes with it off', async t => {
  const { rig, runs } = await world(t, HELP)
  await rig.stop()
  writeFileSync(join(rig.data, 'ai-chat.json'), JSON.stringify({ chat: [], queued: [{ text: 'what is new', images: [], web: 'off' }] }))
  await rig.start()
  await until(() => runs().length === 1, 'it went')
  assert.deepEqual(runs().map(off), ['disabled'])
})

for (const [what, help] of [['no flag', undefined], ['the flag without that value', HELP.replace('disabled, ', '')]] as const)
  test(`C45: a codex whose help has ${what}: no switch, the ask and the consult refused, argv as before`, async t => {
    const { rig, ws, runs, ask } = await world(t, help)
    await ask()
    assert.equal((await rig.rpc('aiState', {})).webOff, undefined)
    await assert.rejects(rig.rpc('aiAsk', { text: 'x', web: 'off' }), /can't turn web search off for one call/)
    await assert.rejects(rig.rpc('tabConsult', { ws: ws.id, prompt: 'look', preset: 'codex', web: 'off' }), /can't turn web search off for one call/)
    assert.deepEqual(runs().map(off), [false])
  })
