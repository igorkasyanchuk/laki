// F269: what a start of the hook and the CLI loads
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { test } from 'node:test'
import { tmp } from './tmp.ts'

test('F269: conn.ts loads node:http without undici (fetch, WebSocket): the hook starts once a tool call', t => {
  const home = tmp(t, 'conn')
  const said = execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', '--input-type=module', '-e', `await import(${JSON.stringify(new URL('../src/shared/conn.ts', import.meta.url).href)}); console.log(process.moduleLoadList.join('\\n'))`], { env: { PATH: process.env.PATH, HOME: home, LAKI_HOME: join(home, 'data') } }).toString()
  assert.match(said, /_http_client/)
  assert.doesNotMatch(said, /undici/)
})
