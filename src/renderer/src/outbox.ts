// The outbox: the remote page's (remote access), and the Mac's window's while its socket is down a moment (a daemon
// restart or an update: outDesk, OUT_DESK). A
// send, an answer or a new workspace (the New workspace page's) whose call failed as the socket went down, or got no
// reply in OUT_WAIT, waits here, mirrored to IndexedDB (each call's params as given: a send's text and switches, an
// answer's option or pick, a new workspace's prompt and agent; never a token: the page's own are its cookie's), so a
// phone that kills the page keeps it; shown with Not sent yet and Cancel (OutboxStrip.tsx). Nothing that deletes or
// merges ever waits here. Once the page is back and has a view (api.ts), they go again in order: a message as typed; an answer
// only while its ask still waits (its tab waiting since the same moment: needAt), else dropped and said; never while
// the page is locked (api.ts: only after its state comes, D6). Each carries
// its own id (cid): one that got there but lost its reply is applied once (the daemon keeps the last 100 of each device
// or connection: main.ts). Older than OUT_MAX: dropped, said. Nothing else is kept. Pure: outAdd, outDrop, outReplay, outText (units-more)
export type OutItem = { cid: string; at: number; method: OutMethod; tab: string; params: Record<string, unknown>; ask?: number } // params: the call's, whole (its cid aside)
export type OutMethod = 'send' | 'answer' | 'wsNew' // tab: a new workspace's project
export const OUT_METHODS: readonly string[] = ['send', 'answer', 'wsNew']
export type OutNote = { cid: string; text: string; why: string }
export const OUT_MAX = 30 * 60e3
export const OUT_DESK = 2 * 60e3 // the Mac's window: a reconnect is seconds, so 2 minutes at most
export const OUT_WAIT = 15e3
const GONE = /^(not connected|disconnected|no reply)$/ // the socket's, not the daemon's: kept

// the socket's own failure in the Mac's window for a call never queued (rm, merge, ship…: only send, answer and wsNew
// wait): said so, at once; the daemon's own no as it is
export const reconnecting = (e: unknown) => (/^(not connected|disconnected)$/.test((e as Error)?.message ?? '') ? new Error("Laki's daemon is reconnecting: not done. Try again in a moment") : e)
export const outAdd = (box: OutItem[], it: OutItem) => [...box.filter(x => x.cid !== it.cid), it]
export const outDrop = (box: OutItem[], cid: string) => box.filter(x => x.cid !== cid)
// what goes again now, in order, and what's dropped (and why): too old, or an answer whose ask is over
export function outReplay(box: OutItem[], now: number, waitingSince: (tab: string) => number | undefined, max = OUT_MAX) {
  const go: OutItem[] = []
  const dropped: { item: OutItem; why: string }[] = []
  for (const it of box)
    if (now - it.at > max) dropped.push({ item: it, why: `Not sent: it waited over ${Math.round(max / 60e3)} minutes` })
    else if (it.method === 'answer' && (it.ask === undefined || waitingSince(it.tab) !== it.ask)) dropped.push({ item: it, why: 'This question was already answered or is gone' })
    else go.push(it)
  return { go, dropped }
}
// what an item sends: its call's params as given, with its id
export const outParams = (it: OutItem) => ({ ...it.params, cid: it.cid })
export const outText = (it: OutItem) => (p => (it.method === 'send' ? String(p.text ?? '') : it.method === 'wsNew' ? `New workspace: ${String(p.prompt ?? p.name ?? '').slice(0, 80)}` : `Answer: ${String(p.label ?? p.n ?? (p.pick === 'last' ? 'Deny' : 'Allow'))}`))(it.params)
const itemOk = (x: unknown): x is OutItem => !!x && typeof x === 'object' && typeof (x as OutItem).cid === 'string' && OUT_METHODS.includes((x as OutItem).method) && typeof (x as OutItem).params === 'object' && !!(x as OutItem).params

// ---------- the page's own (not pure): the box, its notes, who's told
let desk = false // the Mac's window (api.ts outDesk): 2 minutes, no reply timeout (a call there may take long), its own words
export const outDesk = () => void (desk = true)
export const outIsDesk = () => desk
let box: OutItem[] = []
let notes: OutNote[] = []
let sending: string | undefined // the one going now (outFlush): Sending…, the rest Queued offline
let snap: { box: OutItem[]; notes: OutNote[]; sending?: string } = { box, notes }
const subs = new Set<() => void>()
function put(next: OutItem[], more: OutNote[] = notes) {
  box = next
  notes = more
  snap = { box, notes, sending }
  void outLoad().then(() => idbPut(box)) // after the saved one is read in: never over it
  for (const f of subs) f()
}
// IndexedDB (laki-outbox › kv › box): this browser's, on this device; none there (a private window): this page's alone.
// ponytail: the Mac's windows share one (app://): each shows and sends the others' too (the daemon's once applies a cid
// once, main.ts); a box per window if that ever confuses
let db: Promise<IDBDatabase | undefined> | undefined
const idb = () =>
  (db ??= new Promise(ok => {
    try {
      const r = indexedDB.open('laki-outbox', 1)
      r.onupgradeneeded = () => r.result.createObjectStore('kv')
      r.onsuccess = () => ok(r.result)
      r.onerror = () => ok(undefined)
    } catch {
      ok(undefined)
    }
  }))
const idbPut = (v: OutItem[]) =>
  idb().then(d => {
    try {
      d?.transaction('kv', 'readwrite').objectStore('kv').put(v, 'box')
    } catch {}
  })
// what a page before this one kept (api.ts calls it as the remote page starts): first, then this page's
let loaded: Promise<void> | undefined
export const outLoad = () =>
  (loaded ??= idb().then(
    d =>
      d &&
      new Promise<void>(ok => {
        try {
          const q = d.transaction('kv').objectStore('kv').get('box')
          q.onsuccess = () => {
            const saved = (Array.isArray(q.result) ? (q.result as unknown[]) : []).filter(itemOk)
            if (saved.length) put(box.reduce(outAdd, saved))
            ok()
          }
          q.onerror = () => ok()
        } catch {
          ok()
        }
      }),
  ))
export const outbox = {
  get: () => snap,
  on: (f: () => void) => (subs.add(f), () => void subs.delete(f)),
  cancel: (cid: string) => put(outDrop(box, cid)),
  seen: (cid: string) => put(box, notes.filter(x => x.cid !== cid)),
}

const timed = <T>(p: Promise<T>) => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error('no reply')), OUT_WAIT))])
const cidNew = () => (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`).slice(0, 40)

// a send or an answer: done now, else kept (the socket's failure only; the daemon's no is the caller's, as before)
export async function outCall(raw: (m: string, p: object) => Promise<unknown>, method: OutMethod, params: Record<string, unknown>, askOf: (tab: string) => number | undefined) {
  const cid = cidNew()
  try {
    return await (desk ? raw(method, { ...params, cid }) : timed(raw(method, { ...params, cid })))
  } catch (e) {
    if (!GONE.test((e as Error).message)) throw e
    const tab = String((method === 'send' ? params.target : method === 'wsNew' ? params.project : params.tab) ?? '')
    const it: OutItem = { cid, at: Date.now(), method, tab, params: JSON.parse(JSON.stringify(params)) as Record<string, unknown>, ...(method === 'answer' && { ask: askOf(tab) }) }
    put(outAdd(box, it))
    return { kept: cid }
  }
}

// back and with a view: what waits goes, in order; the socket going again stops it there (the rest wait on)
let flushing = false
export async function outFlush(raw: (m: string, p: object) => Promise<unknown>, waitingSince: (tab: string) => number | undefined) {
  await outLoad()
  if (flushing || !box.length) return
  flushing = true
  let sent = 0
  try {
    const { go, dropped } = outReplay(box, Date.now(), waitingSince, desk ? OUT_DESK : OUT_MAX)
    if (dropped.length) put(box.filter(x => !dropped.some(d => d.item.cid === x.cid)), [...notes, ...dropped.map(d => ({ cid: d.item.cid, text: outText(d.item), why: d.why }))])
    for (const it of go) {
      if (!box.some(x => x.cid === it.cid)) continue // cancelled meanwhile
      try {
        sending = it.cid
        put(box)
        await timed(raw(it.method, outParams(it)))
        sending = undefined
        sent++
        put(outDrop(box, it.cid))
      } catch (e) {
        sending = undefined
        if (GONE.test((e as Error).message)) {
          put(box) // Sending… back to Queued offline
          break
        }
        put(box.filter(x => x.cid !== it.cid), [...notes, { cid: it.cid, text: outText(it), why: `Not sent: ${(e as Error).message}` }])
      }
    }
  } finally {
    flushing = false
    if (sent) put(box, [...notes, { cid: `sent-${Date.now()}`, text: sent === 1 ? 'What you queued went' : `The ${sent} things you queued went`, why: desk ? "Sent now that Laki's daemon is back" : 'Sent now that the Mac is back' }])
  }
}
