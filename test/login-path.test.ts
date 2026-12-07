// the daemon's PATH from your login shell (core.ts adoptLoginPath, the app's daemon: LAKI_FROM_APP): kept in
// <data>/login-path after a good read; a shell too slow or failing next time: the kept one, said in daemon.log and the doctor
import assert from 'node:assert/strict'
import { chmodSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { doctorRows } from '../src/shared/types.ts'
import { fresh } from './helpers.ts'

test("the login shell's PATH kept after a good read; a shell past its time: the kept PATH used, said in the log and the doctor", async t => {
  const rig = await fresh(t, { env: { LAKI_FROM_APP: '1', LAKI_LOGIN_MS: '3000' } })
  const file = join(rig.data, 'login-path')
  assert.equal(readFileSync(file, 'utf8'), rig.env.PATH, "the fake shell's PATH, kept")
  assert.equal(statSync(file).mode & 0o777, 0o600)
  assert.equal((await rig.rpc('doctor')).path.from, 'shell')
  // next start: a shell that sleeps past the time it has; the kept PATH has a cloudflared the daemon's own lacks
  await rig.stop()
  const bin = join(rig.home, 'kept-bin')
  mkdirSync(bin)
  writeFileSync(join(bin, 'cloudflared'), '#!/bin/sh\n')
  chmodSync(join(bin, 'cloudflared'), 0o755)
  writeFileSync(file, `${bin}:${rig.env.PATH}`)
  writeFileSync(join(rig.home, 'bin', 'slowsh'), '#!/bin/sh\nsleep 5\n')
  chmodSync(join(rig.home, 'bin', 'slowsh'), 0o755)
  Object.assign(rig.env, { SHELL: join(rig.home, 'bin', 'slowsh'), LAKI_LOGIN_MS: '300' })
  await rig.start()
  const d = await rig.rpc('doctor')
  assert.equal(d.path.from, 'kept')
  assert.match(d.path.why, /^timed out after 0\.\d s$/)
  assert.equal(d.cloudflared, true, 'the kept PATH is the one in use')
  assert.match(rig.out, /login shell .*slowsh timed out after 0\.\d s: using the PATH kept from its last good read/)
  const row = doctorRows(d).find(r => /^PATH/.test(r[1]))!
  assert.deepEqual(row.slice(0, 2), ['●', `PATH kept from an earlier start: your login shell ${d.path.why}`])
  assert.match(row[2] ?? '', /login shell's startup quicker/)
})
