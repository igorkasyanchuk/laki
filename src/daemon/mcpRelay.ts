// #8: an MCP sign-in for an agent on an SSH host: its sign-in page ends on http://localhost:<port>/callback, which a
// browser on this Mac sends here, where nothing listens. A click on that sign-in link in a host's tab (Term.tsx, before
// it opens) asks for a relay: a listener on this Mac's 127.0.0.1:<port>, for that path and the link's state only, gone
// after its one callback or 5 minutes. The callback goes to the host's localhost:<port> through a -L forward on the
// host's connection (nothing installed there), and the page says how it went. No token (a browser's redirect has
// none): the state, the path, 127.0.0.1 and the 5 minutes are its gate. ponytail: a link copied by hand into a browser
// isn't seen (the click is)
import { createServer, request, type Server } from 'node:http'
import { createServer as netServer } from 'node:net'
import { state, wsLog } from './core.ts'
import { hosts, sshForward } from './hosts.ts'

const RELAY_MS = 5 * 60_000
const relays = new Map<number, { server: Server; state: string; done: (kill?: boolean) => void }>() // by port

// the link's own callback: its redirect_uri on this machine, and its state
export function signInOf(url: string): { port: number; path: string; state: string } | undefined {
  try {
    const u = new URL(url)
    const r = new URL(u.searchParams.get('redirect_uri') ?? '')
    const st = u.searchParams.get('state')
    if (u.protocol !== 'https:' || r.protocol !== 'http:' || !/^(localhost|127\.0\.0\.1)$/.test(r.hostname) || !r.port || !st) return
    return { port: Number(r.port), path: r.pathname || '/', state: st }
  } catch {
    return undefined
  }
}

const page = (title: string, text: string) =>
  `<!doctype html><meta charset="utf-8"><title>${title}</title><body style="font:16px system-ui;margin:20vh auto;max-width:32em;text-align:center"><h2>${title}</h2><p>${text}</p></body>`
const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const freePort = () => new Promise<number>((ok, no) => { const s = netServer().once('error', no).listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => ok(port)) }) })

// a host tab's sign-in link, as you click it: { port } once its callback is caught here; nothing for any other link
export async function mcpRelay(p: { tab?: unknown; url?: unknown }) {
  const tab = state.tabs.find(t => t.id === p.tab)
  const ws = tab && state.workspaces.find(w => w.id === tab.workspace)
  const s = typeof p.url === 'string' ? signInOf(p.url) : undefined
  if (!tab || !ws?.host || ws.codespace !== undefined || !hosts.has(ws.host) || !s) return { relay: false }
  const host = ws.host
  const old = relays.get(s.port)
  if (old?.state === s.state) return { relay: true, port: s.port } // the same link again
  if (old) await new Promise(ok => (old.server.once('close', ok), old.done(true))) // another sign-in's: this one now
  const server = createServer((req, res) => {
    const u = new URL(req.url ?? '/', `http://localhost:${s.port}`)
    const say = (code: number, title: string, text: string) => (res.writeHead(code, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }), res.end(page(title, text)))
    if (u.pathname !== s.path) return say(404, 'Not here', 'Laki is waiting for a sign-in’s callback on another path.')
    if (u.searchParams.get('state') !== s.state) return say(400, 'Not this sign-in', 'This isn’t the sign-in Laki is waiting for: start it again from the tab.')
    done() // no other callback: this one's answer still goes
    if (!state.tabs.some(t => t.id === tab.id)) return say(410, 'Sign-in cancelled', `The tab on ${esc(host)} closed before the sign-in finished.`)
    void (async () => {
      const local = await freePort()
      const L = `${local}:localhost:${s.port}`
      try {
        await sshForward(host, L)
        const r = await new Promise<{ status: number; body: string }>((ok, no) => {
          const q = request({ host: '127.0.0.1', port: local, path: `${u.pathname}${u.search}`, method: 'GET', headers: { host: `localhost:${s.port}` }, timeout: 20_000 }, a => {
            let body = ''
            a.setEncoding('utf8').on('data', c => (body = (body + c).slice(0, 2000))).on('end', () => ok({ status: a.statusCode ?? 0, body }))
          })
          q.on('error', no).on('timeout', () => q.destroy(new Error('no answer in 20 s'))).end()
        })
        const ok = r.status < 400
        wsLog(ws, `${tab.name}: an MCP sign-in's callback relayed to ${host}: ${ok ? 'taken' : `${r.status}`}`)
        say(ok ? 200 : 502, ok ? `Signed in on ${esc(host)}` : 'The sign-in didn’t finish', ok ? 'You can close this tab.' : `${esc(host)} answered ${r.status}: ${esc(r.body.replace(/<[^>]*>/g, ' ').trim().slice(0, 300))}`)
      } catch (e) {
        wsLog(ws, `${tab.name}: an MCP sign-in's callback didn't reach ${host}: ${(e as Error).message}`)
        say(502, 'The sign-in didn’t finish', `Laki couldn’t reach the sign-in on ${esc(host)}: ${esc((e as Error).message)}. Start it again from the tab.`)
      } finally {
        sshForward(host, L, false).catch(() => {}) // gone with the connection anyway
      }
    })()
  })
  const t = setTimeout(() => done(true), RELAY_MS)
  t.unref()
  const done = (kill = false) => (clearTimeout(t), server.close(), kill && server.closeAllConnections(), relays.get(s.port)?.server === server && relays.delete(s.port))
  await new Promise<void>((ok, no) => server.once('error', no).listen(s.port, '127.0.0.1', () => ok())).catch(e => {
    clearTimeout(t)
    throw new Error(`localhost:${s.port} is taken on this Mac (${(e as NodeJS.ErrnoException).code}): the sign-in's callback can't reach ${host}`)
  })
  relays.set(s.port, { server, state: s.state, done })
  wsLog(ws, `${tab.name}: waiting 5 minutes for an MCP sign-in's callback on localhost:${s.port}, for ${host}`)
  return { relay: true, port: s.port }
}
