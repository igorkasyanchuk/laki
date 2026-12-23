// M29: a shared tab (remote.ts shareStart, shareServe) closed or stopped halfway through a start or a read. In this process, on
// a data folder of its own, with the fake cloudflared first on PATH
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

const home = mkdtempSync(join(tmpdir(), 'laki-share-'))
mkdirSync(join(home, 'bin'))
symlinkSync(join(import.meta.dirname, 'cloudflared'), join(home, 'bin/cloudflared'))
Object.assign(process.env, { HOME: home, LAKI_HOME: join(home, 'data'), PATH: `${join(home, 'bin')}:${process.env.PATH}`, FAKE_LOG: join(home, 'fake.log') }) // before the daemon's modules load: never yours
const { until } = await import('./helpers.ts')
const { sessions, state } = await import('../src/daemon/core.ts')
const { shareLink, shareStart, stopShares } = await import('../src/daemon/remote.ts')

test('M29: a tab closed as its share starts gets no link; a share stopped, or past its hours, while its screen is read answers 404', async t => {
  t.after(() => (stopShares(), rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })))
  Object.assign(state, { reminders: [], schedules: [], runs: [] }) // what a started daemon's has, for its view
  let read: (() => void) | undefined // a read of the screen under way, held till this
  let hold = false
  const session = { flushed: () => (hold ? new Promise<void>(ok => (read = ok)) : Promise.resolve()), screenText: () => 'what it shows' }
  for (const id of ['t1', 't2', 't3']) state.tabs.push({ id, workspace: 'w', kind: 'agent', preset: 'shell', name: id } as (typeof state.tabs)[number]), sessions.set(id, session as never)

  const starting = shareStart({ tab: 't3' })
  state.tabs = state.tabs.filter(x => x.id !== 't3')
  await assert.rejects(starting, /its tab was closed meanwhile/)
  assert.equal(shareLink('t3'), undefined)

  await shareStart({ tab: 't2' }) // it keeps the server up as the other one stops
  for (const [ext, how] of [['', 'stop'], ['.md', 'stop'], ['.json', 'stop'], ['.md', 'until']]) {
    hold = false
    const { url } = await shareStart({ tab: 't1', hours: 1 })
    const at = `http://127.0.0.1:${/fake-(\d+)/.exec(url)![1]}${new URL(url).pathname}${ext}`
    hold = true
    read = undefined
    const answer = fetch(at)
    await until(() => read, 'its screen being read')
    const now = Date.now
    if (how === 'stop') stopShares({ tab: 't1' })
    else Date.now = () => now() + 2 * 3600e3
    read!()
    const r = await answer.finally(() => (Date.now = now))
    assert.deepEqual([r.status, (await r.text()).includes('what it shows')], [404, false], `${ext || 'the page'}: ${how}`)
    assert.equal(shareLink('t1'), undefined)
  }
})
