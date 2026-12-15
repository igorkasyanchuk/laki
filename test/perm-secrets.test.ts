// X1: a secret in a permission ask: said in the tab's ask, masked; never one Allow safe, a rule, a hotkey or a spoken
// yes answers; nothing on an everyday command, one that reads it from the environment, or a file that had it already
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Ask } from '../src/shared/types.ts'
import { allowRuleOf, bulkOk, hotkeyAnswer, letsSecret, ruleFrom, secretText, spokenMode, streakOf } from '../src/shared/ask.ts'
import { cardPick } from '../src/shared/talk.ts'
import { inboxCards, inboxOf } from '../src/shared/tray.ts'
import { permSecrets } from '../src/daemon/share.ts'
import { fresh, until } from './helpers.ts'

const FAKE = 'sk_live_fakefakefake1234' // Stripe's shape, no real one
const options = [{ n: 1, label: 'Yes' }, { n: 2, label: 'No' }]

test('permSecrets: what an ask puts in, masked, each once; not what the file had, nor what the environment gives', () => {
  const key = { kind: 'API key', redacted: 'sk_l••••' }
  assert.deepEqual(permSecrets({ command: `curl -u ${FAKE}: https://api.example.com && echo ${FAKE}` }), [key])
  assert.deepEqual(permSecrets({ command: `${'x '.repeat(3000)}${FAKE}` }), [key], "past what the card's line shows")
  assert.deepEqual(permSecrets({ file_path: 'a.ts', old_string: 'const k = env.K', new_string: `const k = '${FAKE}'` }), [key])
  assert.deepEqual(permSecrets({ file_path: 'a.ts', edits: [{ old_string: 'a', new_string: 'b' }, { old_string: 'c', new_string: FAKE }] }), [key])
  assert.deepEqual(permSecrets({ file_path: 'a.ts', content: `k = '${FAKE}'\n` }, ''), [key])
  assert.deepEqual(permSecrets({ channel: '#eng', opts: { text: `it is ${FAKE}` } }), [key], "an MCP tool's, however deep")
  assert.deepEqual(permSecrets({ command: 'export DB_PASSWORD=fake-secret-9' }).map(s => s.redacted), ['DB_PASSWORD=••••'])
  // none: taken out, there already, read from elsewhere, an everyday command
  assert.deepEqual(permSecrets({ old_string: `k = '${FAKE}'`, new_string: 'k = env.K' }), [])
  assert.deepEqual(permSecrets({ old_string: `k = '${FAKE}'`, new_string: `key = '${FAKE}'` }), [])
  assert.deepEqual(permSecrets({ content: `k = '${FAKE}'\nmore\n` }, `k = '${FAKE}'\n`), [])
  for (const command of ['npm test', 'git commit -m "Token refresh"', 'GITHUB_TOKEN=$(gh auth token) npm publish', 'API_KEY="$API_KEY" node x.js', 'MY_SECRET=${SECRET} ./run', "node -e 'const API_KEY=process.env.API_KEY'", 'git show 44a5b44b0c1d6d5480dadbab3e7e3001ccfe3901'])
    assert.deepEqual(permSecrets({ command }), [], command)
  assert.deepEqual(permSecrets(undefined), [])
  // code: a type or a call is no secret, one given to the call is
  for (const new_string of ['type Env = { OPENAI_API_KEY: string }', 'const ACCESS_TOKEN = readToken()', 'const API_KEY = await vault.get(name)']) assert.deepEqual(permSecrets({ new_string }), [], new_string)
  assert.deepEqual(permSecrets({ new_string: `const API_KEY = decode('${FAKE}')` }), [key])
  assert.deepEqual(permSecrets({ new_string: 'DB_PASSWORD=ab(cd1234' }).length, 1, 'no call')
  assert.deepEqual(permSecrets({ rows: Array.from({ length: 200_000 }, (_, i) => i), text: FAKE }), [key], 'a long list')
})

test('an ask with a secret: nothing answers it but you; a plain one as before', () => {
  const ask = { tool: 'Bash', what: `curl -u ${FAKE}: example.com`, options, at: 1 }
  const has: { status: string; ask: Ask } = { status: 'waiting', ask: { ...ask, secrets: permSecrets({ command: ask.what }) } }
  const none: typeof has = { status: 'waiting', ask: { ...ask, what: 'npm test' } }
  const rules = [{ id: 'r', tool: 'Bash', pattern: 'curl *' }, { id: 's', tool: 'Bash', pattern: 'npm test' }] as unknown as Parameters<typeof allowRuleOf>[0]
  assert.deepEqual([bulkOk(has), allowRuleOf(rules, has), spokenMode(has), hotkeyAnswer(has), ruleFrom(has.ask), cardPick('yes', has)], [false, undefined, 'laki', 'refuse:a secret in it', '', { refuse: 'a secret in it' }])
  assert.deepEqual([bulkOk(none), allowRuleOf(rules, none)?.pattern, spokenMode(none), hotkeyAnswer(none), ruleFrom(none.ask)], [true, 'npm test', 'auto', 'allow', 'npm test'])
  assert.equal(secretText(has.ask), 'Contains a secret: API key (sk_l••••)')
  assert.equal(secretText(none.ask), '')
  const said = { tool: 'Bash', what: `echo ${FAKE}` } // allowed five times: never suggested as a rule, which would hold it
  assert.deepEqual([streakOf(said)?.pattern, streakOf({ ...said, secrets: has.ask.secrets })], [`echo ${FAKE}`, undefined])
  assert.deepEqual(['Yes', "Yes, and don't ask again for: curl *", 'No', 'No, and tell Claude what to do differently (esc)'].map(l => letsSecret(has.ask, l)), [true, true, false, false])
  // the Inbox's card: its words, and not among Allow N safe
  const view = (t: object) => ({ workspaces: [{ id: 'w' }], tabs: [{ id: 'w/1', workspace: 'w', kind: 'agent', name: 'claude', ...t }] }) as unknown as Parameters<typeof inboxOf>[0]
  const [a, b] = [has, none].map(t => inboxCards(inboxOf(view(t)))[0])
  assert.deepEqual([a.secret, a.safe, b.secret, b.safe], ['Contains a secret: API key (sk_l••••)', undefined, undefined, true])
})

test("a PermissionRequest with a secret: the tab's ask has its kind and it masked, no rule answers it, the log never has it; a plain one has none", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, allow: [{ tool: 'Bash', pattern: 'curl *' }], alwaysAsk: ['*.env'] })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const { id } = await rig.tab(ws.id)
  await until(async () => />\s*$/m.test(await rig.screen(id)), 'claude up')
  await rig.rpc('send', { target: id, text: `perm bash :: curl -u ${FAKE}: example.com -o x.env` })
  const asked = await until(async () => (x => x.ask?.options.length && x)(await rig.tab(ws.id)), 'it asks')
  assert.deepEqual(asked.ask.secrets, [{ kind: 'API key', redacted: 'sk_l••••' }])
  assert.match(rig.out, /always-ask .*curl -u ••••: example\.com/)
  assert.ok(!rig.out.includes(FAKE))
  await rig.rpc('answer', { tab: id, n: asked.ask.options.at(-1).n, label: asked.ask.options.at(-1).label })
  await until(async () => (await rig.tab(ws.id)).status !== 'waiting', 'answered')
  await rig.rpc('send', { target: id, text: 'perm bash :: npm init -y' })
  const plain = await until(async () => (x => x.ask?.what === 'npm init -y' && x)(await rig.tab(ws.id)), 'it asks again')
  assert.equal(plain.ask.secrets, undefined)
})
