// S28: another Laki's asks (X10, servers.ts): secrets' shapes masked as they're read, their text your own window's alone
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SERVER_API, snapOf } from '../src/daemon/servers.ts'
import { masked, type ServerView, type View } from '../src/shared/types.ts'

const token = ['ghp', 'Zq8fake0Not1Real2Token3xY4wV5uT6sR7'].join('_') // a GitHub token's shape, no real one
const there = (question?: string) => ({ api: SERVER_API, projects: [{ id: 'p', name: 'shop' }], workspaces: [{ id: 'w', name: 'fix', project: 'p' }], tabs: [{ id: 't', workspace: 'w', name: 'claude', status: 'waiting', ...(question !== undefined && { ask: { question, options: [] } }) }] }) as unknown as View

test("a server's ask: a token in it masked before it's cut to 200 characters; none: that it waits", () => {
  const q = snapOf('box', there(`Bash: curl -H "Authorization: Bearer ${token}" https://x.dev`)).asks![0].question
  assert.ok(!q.includes('Zq8fake0') && q.startsWith('Bash: curl'), q)
  const late = snapOf('box', there(`${'x'.repeat(190)} ${token}`)).asks![0].question
  assert.ok(!late.includes('ghp_Zq8'), late)
  assert.equal(late.length <= 200, true)
  assert.equal(snapOf('box', there()).asks![0].question, 'waits for you')
})

test("masked: no server's ask text; which tab waits, its state and workspaces stay", () => {
  const snap = snapOf('box', there('Deploy to production?'))
  const servers: ServerView[] = [{ id: 's', name: 'box', url: 'https://x.dev', ...snap }, { id: 'd', name: 'off', url: 'https://y.dev', state: 'down', why: 'out of reach' }]
  const v = { servers, projects: [], workspaces: [], tabs: [], settings: {} } as unknown as View
  const m = masked(v)
  assert.deepEqual(m.servers![0], { ...servers[0], asks: [{ ws: 'w', tab: 't', agent: 'claude', question: 'waits for you' }] })
  assert.deepEqual(m.servers![1], servers[1])
  assert.equal(v.servers![0].asks![0].question, 'Deploy to production?', 'the view itself as it was')
})
