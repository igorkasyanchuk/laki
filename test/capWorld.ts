// a daemon with an agent whose chat spends money as a test says (stop-why, cap-hold): its transcript, its turns, its strip
import assert from 'node:assert/strict'
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { TestContext } from 'node:test'
import type { TabStop, View } from '../src/shared/types.ts'
import { fresh, until } from './helpers.ts'

const usage = (id: string, output: number) => `${JSON.stringify({ type: 'assistant', timestamp: new Date().toISOString(), message: { id, model: 'claude-opus-4-6', usage: { input_tokens: 0, output_tokens: output } } })}\n` // $25 a million

export async function world(t: TestContext, env: Record<string, string> = {}) {
  const rig = await fresh(t, { env: { LAKI_METER_MS: '200', ...env } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const dir = join(rig.home, '.claude/projects/-tmp-repo')
  mkdirSync(dir, { recursive: true })
  let n = 0
  const agent = async (name: string, o: object = {}) => {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name, noSetup: true, ...o })
    const tab = await until(async () => (x => x?.resumeId && x)(await rig.tab(ws.id)), 'its chat')
    const chat = `chat-${++n}`
    const file = join(dir, `${chat}.jsonl`)
    writeFileSync(file, usage(`${chat}-0`, 4000)) // $0.10
    await rig.rpc('hook', { tab: tab.id, state: 'start', payload: { session_id: chat } })
    const now = async () => (await rig.rpc('state')).tabs.find((x: { id: string }) => x.id === tab.id) as View['tabs'][number]
    return {
      ws: ws.id as string, tab: tab.id as string, now,
      say: (o: object) => appendFileSync(file, `${JSON.stringify(o)}\n`),
      spend: (usd: number) => appendFileSync(file, usage(`${chat}-${Math.random()}`, usd * 40_000)),
      work: async (text = 'slow work') => (await rig.rpc('send', { target: tab.id, text }), await until(async () => /esc to interrupt/.test(await rig.screen(tab.id)) && (await now()).status === 'running', 'its turn'), await new Promise(r => setTimeout(r, 250))), // its keys read (raw mode)
      stopped: async (what = 'stopped, and why') => (await until(async () => (x => x.status === 'idle' && x.stopped)(await now()), what)) as TabStop,
      goes: async () => {
        const said = async () => (await rig.screen(tab.id)).split('answer: Continue').length
        const was = await said()
        await rig.rpc('stopGo', { tab: tab.id, go: true })
        assert.equal((await now()).stopped, undefined, 'its strip gone')
        await until(async () => (await said()) > was && (await now()).status === 'idle', 'it went on')
      },
    }
  }
  return { rig, p, agent }
}
