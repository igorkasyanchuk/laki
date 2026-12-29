// F90: the Mac's battery while agents work (macOS's pmset only; elsewhere: none). batteryTick, every 5 minutes, only while
// a turn runs: under LOW and on battery, one notice in Laki's window and one push, how many work and Stop all N; not again
// until it charges or is past OVER. Stop all stops those it named: others began meanwhile, it asks again (queue.ts stopAll).
// Keep awake itself isn't changed. <home>/test-battery: a test's charge, on battery (a rig's daemon only)
// ponytail: the warned one is forgotten with a restart, so a new daemon may say it once more
import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { alertShow } from './alerts.ts'
import { log, state } from './core.ts'
import { inRig } from './dir.ts'
import { phoneBattery } from './phone.ts'
import { runningNow, stopAll } from './queue.ts'

const LOW = 20
const OVER = 30
export async function battery(): Promise<{ pct: number; discharging: boolean } | undefined> {
  if (inRig()) return readFile(join(homedir(), 'test-battery'), 'utf8').then(s => ({ pct: Number(s), discharging: true }), () => undefined)
  if (process.platform !== 'darwin') return
  const out = await promisify(execFile)('pmset', ['-g', 'batt'], { timeout: 5000 }).then(r => r.stdout, () => '')
  const m = /(\d+)%;\s*([\w ]+)/.exec(out)
  return m ? { pct: Number(m[1]), discharging: m[2].trim() === 'discharging' } : undefined
}
export const lowBattery = async () => (b => !!b?.discharging && b.pct < LOW)(await battery())

let told: (() => void) | undefined // the warned spell's end: its notice goes with it
export async function batteryTick() {
  const n = runningNow()
  if (!n && !told) return
  const b = await battery()
  if (!b) return // pmset didn't answer (a busy Mac), or no battery: nothing known, so a warned spell isn't over
  if (!b.discharging || b.pct > OVER) return told?.(), void (told = undefined)
  if (b.pct >= LOW || told || !n) return
  const over = new Promise<void>(ok => (told = ok))
  const title = `Battery at ${b.pct}%, ${working(n)}`
  log(`battery low: ${b.pct}%, ${working(n)}`)
  phoneBattery(title)
  void ask(title, n, over).catch(e => log(`battery low: ${(e as Error).message}`))
}
const working = (n: number) => `${n} agent${n === 1 ? ' is' : 's are'} working`
async function ask(title: string, n: number, gone: Promise<void>): Promise<void> {
  const stop = `Stop all ${n}`
  const text = `${state.settings?.keepAwake ? 'Laki keeps the Mac awake: plug' : 'Plug'} it in, or stop them now. Stopped ones keep their tabs and chats.`
  const a = (await alertShow({ title, text, choices: ['Keep going', stop], gone }, 'notice', 'Laki')) as { choice?: string }
  if (a.choice !== stop) return
  const now = runningNow()
  if (now && now !== n) return ask(working(now)[0].toUpperCase() + working(now).slice(1), now, gone)
  if (now) stopAll(undefined, n, 'you, on low battery')
}
