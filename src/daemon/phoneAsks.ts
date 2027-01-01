// M47: the asks pushed with buttons (phone.ts awaiting), over a restart: <data>/phone-asks.json (0600, in DATA_SECRETS, in
// no backup), written SAVE ms after they change and as the daemon stops. A tab's menu or a workflow run's wait as a hash of
// its choices, its button's number, where its card is; never the question, its labels or a command. Another ask's (over)
// is only its card, to say it's over. Read once as the next daemon starts; phone.ts asksBack settles each: late till then
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { readJson, writeAtomic } from '../shared/conn.ts'
import { dir } from './dir.ts'
import type { SlackRef } from './slack.ts'

export type KeptAsk = { k: string; ws: string; agent: string; tab?: string; flow?: string; brk?: boolean; h?: string; deny?: number; guard?: true; until: number; hook?: boolean; tg?: boolean; sl?: boolean; msg?: number; slMsg?: SlackRef[]; over?: true }
const SAVE = 300
const FILE = join(dir, 'phone-asks.json')
export const keyHash = (key: string) => createHash('sha256').update(key).digest('hex')
let rows: (() => KeptAsk[]) | undefined
let timer: NodeJS.Timeout | undefined
let was = ''
let stopped = false

function write() {
  clearTimeout(timer)
  timer = undefined
  const now = JSON.stringify([...late.values(), ...(rows?.() ?? [])])
  if (stopped || now === was) return
  try {
    writeAtomic(FILE, now, 0o600)
    was = now
  } catch (e) {
    console.log(new Date().toISOString(), `phone-asks.json: ${(e as Error).message}`) // a full disk: tried again at the next one
  }
}
export function asksLater(of: () => KeptAsk[]) {
  rows = of
  if (!stopped) timer ??= setTimeout(write, SAVE).unref()
}
export const asksStop = () => (write(), (stopped = true)) // what comes after is the stop's own

const isKept = (x: unknown): x is KeptAsk => (r => !!r && typeof r.k === 'string' && typeof r.until === 'number' && typeof r.ws === 'string' && typeof r.agent === 'string')(x as KeptAsk | undefined)
const read = readJson<unknown>(FILE)
export const late = new Map<string, KeptAsk>((Array.isArray(read) ? read : []).filter(isKept).map(x => [x.k, x]))
// a tap on one still being looked at waits for that, 10 s at most
export async function asksSettled(k: string, ms = 10_000) {
  for (const end = Date.now() + ms; late.has(k) && Date.now() < end; ) await new Promise(r => setTimeout(r, 100))
  return !late.has(k)
}
