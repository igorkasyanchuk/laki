// R73: a round that failed on the way (the network, a 429, a 5xx) is sent again, the same messages,
// after its Retry-After (a minute at most) or 2, 4 and 8 s (LAKI_AI_RETRY_MS: tests'), 3 times at most; any other 4xx
// and a streamed error never; a Stop ends the wait at once. say: the quiet line meanwhile
type Failed = Error & { status?: number; retryAfter?: string; net?: true }
const retryWaits = () => (process.env.LAKI_AI_RETRY_MS ?? '2000,4000,8000').split(',').map(Number).filter(n => n >= 0)
const afterOf = (h?: string) => (h === undefined ? undefined : /^\d+$/.test(h.trim()) ? Number(h) * 1000 : (d => (Number.isFinite(d) ? Math.max(0, d - Date.now()) : undefined))(Date.parse(h)))
export async function retried<T>(f: () => Promise<T>, signal: AbortSignal, say: (k: number, n: number, why: string) => void): Promise<T> {
  const waits = retryWaits()
  for (let k = 0; ; k++) {
    try {
      return await f()
    } catch (e) {
      const x = e as Failed
      if (signal.aborted || k >= waits.length || !(x.net || x.status === 429 || (x.status ?? 0) >= 500)) throw e
      say(k + 1, waits.length, x.message)
      const ms = Math.min(afterOf(x.retryAfter) ?? waits[k], 60_000)
      await new Promise<void>((ok, no) => {
        const t = setTimeout(ok, ms)
        signal.addEventListener('abort', () => (clearTimeout(t), no(new Error('stopped'))), { once: true })
      })
    }
  }
}
