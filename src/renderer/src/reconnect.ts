// the socket's reconnects (api.ts): how long to wait after a close, and what a page coming back (visible again, the
// network back: a phone's tab thawed) does at once. Pure: test/reconnect.test.ts
export const PROBE_MS = 1500 // an open socket's ping: no answer by then, it's a frozen one (iOS Safari keeps OPEN)
// the remote page waits longer each time (1, 2, 4… up to 10 s), the Mac's window a second
export const backoffMs = (fails: number, remote: boolean) => (remote ? Math.min(1000 * 2 ** Math.max(0, fails - 1), 10000) : 1000)
// readyState (WebSocket's: 0 connecting, 1 open, 2 closing, 3 closed; none: never made), sealed: open and its first
// view's channel up (remote access's E2E handshake done). connect: now, the backoff's wait dropped and its count reset;
// probe: a ping, a reconnect if it doesn't answer in PROBE_MS; none: it's on its way (its handshake: left alone)
export function onResume(readyState: number | undefined, sealed: boolean): 'connect' | 'probe' | 'none' {
  if (readyState === undefined || readyState >= 2 || readyState === 0) return 'connect'
  return sealed ? 'probe' : 'none'
}
