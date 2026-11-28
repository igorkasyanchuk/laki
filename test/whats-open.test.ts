// Settings › Security › What's open (shared/whatsOpen.ts): nothing open; each kind with its close; the riskiest first,
// then the most recently used; unused after 30 days; a client not bound. No daemon: test:fast
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { whatsOpen, type OpenFrom } from '../src/shared/whatsOpen.ts'

const DAY = 86_400_000
const now = 1_800_000_000_000
const none: OpenFrom = { tabs: [], workspaces: [] }
const tab = (id: string, share?: { url: string; until?: number }) => ({ id, name: `tab ${id}`, workspace: 'w', kind: 'agent', ...(share && { share }) }) as unknown as OpenFrom['tabs'][number]

test("whatsOpen: nothing open is no row; a profile that asks, a stopped tunnel's workspace, an expired device and an off Telegram aren't open", () => {
  assert.deepEqual(whatsOpen(none, {}, [], now), [])
  const quiet = {
    ...none,
    tabs: [tab('a')],
    workspaces: [{ id: 'w', name: 'w', tunnels: [] }] as unknown as OpenFrom['workspaces'],
    remoteDevices: [{ id: 'd', name: 'Old phone', addedAt: now - 9 * DAY, seenAt: now - DAY, until: now - 1 }],
    telegram: { token: true, off: true, user: { name: 'me', at: now - DAY } } as OpenFrom['telegram'],
    presets: [{ name: 'claude', agent: 'claude', perm: 'acceptEdits' }],
  } as OpenFrom
  assert.deepEqual(whatsOpen(quiet, {}, [], now), [])
})

test("whatsOpen: each kind, its close, the riskiest first then the latest used; unused and not bound", () => {
  const v = {
    tabs: [tab('t1', { url: 'https://x.trycloudflare.com/s/secret-id', until: now + DAY })],
    workspaces: [{ id: 'w', name: 'fix-cart', tunnels: [{ port: 3000, url: 'https://y.trycloudflare.com' }, { port: 4000, url: 'https://z.trycloudflare.com', mails: ['me@example.com'] }] }] as unknown as OpenFrom['workspaces'],
    remote: { mail: 'me@example.com', level: 'full', until: now + DAY },
    remoteDevices: [
      { id: 'p1', name: 'Phone', addedAt: now - 60 * DAY, seenAt: now - 2 * DAY, until: now + DAY },
      { id: 'p2', name: 'iPad', addedAt: now - 90 * DAY, seenAt: now - 40 * DAY, until: now + DAY, level: 'answer' },
    ],
    telegram: { token: true, level: 'answer', bot: { username: 'laki_bot', name: 'Laki' }, user: { name: 'Igor', at: now - 5 * DAY } } as OpenFrom['telegram'],
    presets: [{ name: 'yolo', agent: 'claude', args: '--dangerously-skip-permissions' }, { name: 'off one', agent: 'codex', args: '--dangerously-bypass-approvals-and-sandbox', off: true }, { name: 'safe', agent: 'codex' }],
  } as OpenFrom
  const clients = [
    { id: 'c1', label: 'Grok bot', scopes: ['create', 'send'], at: now - 100 * DAY, lastAt: now - 60 * DAY },
    { id: 'c2', label: 'My script', scopes: ['create'], at: now - 3 * DAY, lastAt: now - 3600_000, bind: true as const, bound: { name: 'node' } },
    { id: 'c3', label: 'Reader', scopes: [], at: now - DAY },
  ]
  const rows = whatsOpen(v, {}, clients, now)
  assert.deepEqual(
    rows.map(r => [r.id, r.risk]),
    [
      ['share:t1', 'anyone'],
      ['tunnel:w:3000', 'anyone'],
      ['remote', 'full'], // used by its latest device, 2 days ago
      ['device:p1', 'full'],
      ['client:c1', 'full'],
      ['profile:yolo', 'full'],
      ['client:c2', 'bound'], // an hour ago
      ['device:p2', 'bound'],
      ['telegram', 'bound'],
      ['tunnel:w:4000', 'bound'],
      ['client:c3', 'read'],
    ],
  )
  const by = Object.fromEntries(rows.map(r => [r.id, r]))
  // each closes by the method its own page calls; a profile opens where it's changed
  assert.deepEqual(by.remote.act, { call: 'remoteStop', label: 'Stop', ask: 'Stop remote access? Every page and device it lets in is cut off at once.' })
  assert.deepEqual(by['device:p1'].act, { call: 'remoteDeviceRm', params: { id: 'p1' }, label: 'Revoke' })
  assert.deepEqual(by.telegram.act, { call: 'telegramSet', params: { unpair: true }, label: 'Unpair' })
  assert.equal((by['client:c1'].act as { call: string }).call, 'clientRm')
  assert.deepEqual(by['share:t1'].act, { call: 'shareStop', params: { tab: 't1' }, label: 'Stop sharing' })
  assert.deepEqual(by['tunnel:w:3000'].act, { call: 'tunnelStop', params: { ws: 'w', port: 3000 }, label: 'Stop' })
  assert.deepEqual(by['profile:yolo'].act, { open: 'presets', label: 'Change it' })
  // unused: last used over 30 days ago (or, never used, made that long ago)
  assert.deepEqual(rows.filter(r => r.unused).map(r => r.id), ['client:c1', 'device:p2'])
  // not bound: a client that isn't (nor asked to be on its first use)
  assert.deepEqual(rows.filter(r => r.notBound).map(r => r.id), ['client:c1', 'client:c3'])
  // nothing secret: no link, token or address beyond the port and names
  assert.doesNotMatch(JSON.stringify(rows), /trycloudflare|secret-id/)
  // remote access for anyone with the link: the riskiest of all
  assert.equal(whatsOpen({ ...none, remote: { mail: '', open: true } }, {}, [], now)[0].risk, 'anyone')
})
