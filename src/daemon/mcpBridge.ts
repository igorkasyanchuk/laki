// A bot in its sandbox can't read daemon.json (the daemon's key to everything), so its laki mcp runs out here, reached
// through this turn's unix socket (nc -U) in a 0700 folder of its own in the temp folder, made before the socket is. What
// connects must first send the turn's nonce (32 random bytes, hex) as a line, from a 0600 file only its sandbox may read
// (keyFile: the data folder's, ai.ts boxOf reads it): `{ cat <file>; cat; } | nc -U <socket>`. Anything else (another
// process of yours that finds the socket, before the bot's CLI or after) gets nothing: closed at a wrong first line or
// none in FIRST_MS, before laki mcp starts. One connection at a time (its CLI's). All of it gone as the turn ends
import type { ChildProcess } from 'node:child_process'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { createServer, type Socket } from 'node:net'
import type { Duplex } from 'node:stream'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { killGroup, spawnGroup } from './resources.ts'

type Server = { command: string; args: string[]; env: Record<string, string> }
export type Bridge = { path: string; key: string; server: Server; close: () => void }
const FIRST = 128 // the first line's bytes at most (the nonce's 64 and its newline)
const FIRST_MS = 2000

// m: the laki mcp (or a bot's own tool's command, botTools.ts) to run per connection, or what serves one itself, giving its end; keyFile: writes the nonce to a 0600 file and gives its path; spawned: each one run;
// gate: what stands between its CLI and the server (botTools.ts toolGate), the server's side back
export async function mcpBridge(m: (Omit<Server, 'env'> & { env: NodeJS.ProcessEnv; cwd?: string; cleanEnv?: true /* env alone, none of the daemon's (a bot's own tool's) */; err?: (text: string) => void /* its stderr (a Test's); unset: dropped */ }) | ((sock: Duplex) => () => void), keyFile: (nonce: string) => string, spawned: (c: ChildProcess) => void = () => {}, gate?: (sock: Socket) => Duplex): Promise<Bridge> {
  const box = mkdtempSync(join(realpathSync(tmpdir()), 'laki-mcp-')) // 0700, before any socket is in it
  const path = join(box, 'mcp.sock')
  const nonce = randomBytes(32).toString('hex')
  let key = ''
  const kids = new Set<ChildProcess>()
  let held = false
  const srv = createServer(sock => {
    let buf = Buffer.alloc(0)
    const late = setTimeout(() => sock.destroy(), FIRST_MS)
    const first = (d: Buffer) => {
      buf = Buffer.concat([buf, d])
      const nl = buf.indexOf(10)
      if (nl < 0) return void (buf.length >= FIRST && sock.destroy())
      sock.off('data', first).pause()
      clearTimeout(late)
      const line = buf.subarray(0, nl)
      const want = Buffer.from(nonce)
      if (held || line.length !== want.length || !timingSafeEqual(line, want)) return void sock.destroy() // nothing served, held as it was
      held = true
      const rest = buf.subarray(nl + 1) // what came after the line, first
      if (gate && rest.length) sock.unshift(rest)
      const end = gate ? gate(sock) : sock // the server's side of it
      if (typeof m === 'function') {
        if (rest.length && !gate) sock.unshift(rest)
        const stop = m(end)
        return void (sock.on('close', () => ((held = false), stop())), end.resume())
      }
      const c = spawnGroup(m.command, m.args, { cwd: m.cwd, env: m.cleanEnv ? m.env : { ...process.env, ...m.env }, stdio: ['pipe', 'pipe', m.err ? 'pipe' : 'ignore'] })
      if (m.err) c.stderr!.setEncoding('utf8').on('data', m.err)
      kids.add(c)
      spawned(c)
      if (rest.length && !gate) c.stdin!.write(rest)
      end.pipe(c.stdin!).on('error', () => killGroup(c))
      c.stdout!.pipe(end)
      sock.on('close', () => ((held = false), killGroup(c)))
      c.on('exit', () => (kids.delete(c), sock.destroy()))
      c.on('error', () => (kids.delete(c), sock.destroy())) // not started (its program gone): that connection closed, the daemon as it was
    }
    sock.on('data', first).on('error', () => sock.destroy()).on('close', () => clearTimeout(late))
  })
  const close = () => {
    srv.close()
    kids.forEach(killGroup)
    rmSync(box, { recursive: true, force: true })
    if (key) rmSync(key, { force: true })
  }
  try {
    key = keyFile(`${nonce}\n`)
    await new Promise<void>((ok, no) => srv.once('error', no).listen(path, () => ok()))
  } catch (e) {
    close()
    throw e
  }
  const server = { command: '/bin/sh', args: ['-c', '{ cat "$1"; exec cat; } | exec /usr/bin/nc -U "$2"', 'laki-mcp', key, path], env: {} }
  return { path, key, server, close }
}
