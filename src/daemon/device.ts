// laki screen's device ops (the CLI, MCP's laki_device): what isn't a web page, on this Mac. The iOS Simulator: a
// screenshot (xcrun simctl), and with idb on PATH (installed by the user, as cloudflared is) its hands: tap, swipe,
// type, and describe (its accessibility tree, each element's frame in points). Any app's window: a screenshot of its
// frontmost one by the app's name (CoreGraphics' window list through JXA, then screencapture -l), and windows, what's
// open. A screenshot goes to images/ (imageSave) and comes back as its path, as the agent browser's does.
// click and keys (C22): a click at a spot of a window's screenshot, or text or one key, sent to that app alone
// ponytail: the first booted simulator only (no --udid); an app's frontmost window only
import { execFile, spawn } from 'node:child_process'
import { randomInt } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir, totalmem } from 'node:os'
import { basename, join } from 'node:path'
import { promisify } from 'node:util'
import { DEVICE_OPS, droidTexts, HAND_KEYS, handOp, handStrokes, HIDDEN, SIM_OPS, type SimCheck, type SimDev } from '../shared/types.ts'
import { changed, imageSave, log, onPath, state, wsLog } from './core.ts'
import { memLevel } from './resources.ts'

const run = promisify(execFile)
const said = (e: unknown) => String((e as { stderr?: string }).stderr || (e as Error).message || e).trim().split('\n').slice(-3).join(' ')

// the windows on screen, front to back, with their app: owners need no permission, titles need Screen Recording;
// rec: whether Laki has it (without it, screencapture -l gives the desktop, not the window)
const WINDOWS = `ObjC.import('CoreGraphics')
ObjC.import('AppKit')
ObjC.bindFunction('CGPreflightScreenCaptureAccess', ['bool', []])
const l = ObjC.castRefToObject($.CGWindowListCopyWindowInfo($.kCGWindowListOptionOnScreenOnly | $.kCGWindowListExcludeDesktopElements, 0))
const out = []
for (let i = 0; i < l.count; i++) {
  const w = l.objectAtIndex(i)
  const v = k => { const x = w.objectForKey(k); return x.isNil() ? undefined : x.js }
  const b = w.objectForKey('kCGWindowBounds')
  if (v('kCGWindowLayer') === 0) out.push({ id: v('kCGWindowNumber'), app: v('kCGWindowOwnerName'), title: v('kCGWindowName') || '', pid: v('kCGWindowOwnerPID'), bundle: ObjC.unwrap($.NSRunningApplication.runningApplicationWithProcessIdentifier(v('kCGWindowOwnerPID')).bundleIdentifier) || '', x: b.objectForKey('X').js, y: b.objectForKey('Y').js, width: b.objectForKey('Width').js, height: b.objectForKey('Height').js })
}
JSON.stringify({ rec: $.CGPreflightScreenCaptureAccess(), wins: out })`
export type Win = { id: number; app: string; title: string; width: number; height: number; pid?: number; bundle?: string; x?: number; y?: number }
async function windows(): Promise<{ rec: boolean; wins: Win[] }> {
  if (process.platform !== 'darwin') throw new Error("an app's window: macOS only")
  return JSON.parse((await run('osascript', ['-l', 'JavaScript', '-e', WINDOWS], { timeout: 10000 })).stdout)
}

// a PNG a command writes, into images/: at its size in points when known (a Retina capture is 2 or 3 times that), so
// a spot in the picture is where to tap; else at most SHOT_MAX pixels across. sips failing keeps it as it came
const SHOT_MAX = 1400
async function shot(cmd: string, args: (file: string) => string[], fail: (e: unknown) => string, size?: () => Promise<{ width: number; height: number } | undefined>, ws?: string) {
  const tmp = mkdtempSync(join(tmpdir(), 'laki-shot-'))
  const file = join(tmp, 'shot.png')
  try {
    await run(cmd, args(file), { timeout: 30000 }).catch(e => Promise.reject(new Error(fail(e))))
    const pts = await size?.().catch(() => undefined)
    const ok = pts && pts.width > 0 && pts.height > 0
    await run('sips', ok ? ['-z', String(Math.round(pts.height)), String(Math.round(pts.width)), file] : ['-Z', String(SHOT_MAX), file], { timeout: 15000 }).catch(() => {})
    return { path: imageSave({ data: readFileSync(file).toString('base64'), ext: 'png', ws }), points: !!ok }
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

// the main display whole (Laki AI's laki_screenshot): without Screen Recording it's the desktop's picture alone, so said
export async function screenShot() {
  if (!(await windows()).rec) throw new Error("Laki can't see the screen: System Settings › Privacy & Security › Screen & System Audio Recording, turn Laki on, then quit and open Laki again")
  return shot('screencapture', f => ['-x', '-m', f], e => `screencapture: ${said(e)}`)
}

const simctl = (args: string[]) => run('xcrun', ['simctl', ...args], { timeout: 30000 })
// a simulator's screen in points: its own env, its pixels over its scale (idb's describe-all names no app on iOS 27's
// home screen, and needs idb); kept per device, whose screen never changes
const simPts = new Map<string, { width: number; height: number }>()
async function simPoints(udid: string) {
  const kept = simPts.get(udid)
  if (kept) return kept
  const env = (k: string) => simctl(['getenv', udid, `SIMULATOR_MAINSCREEN_${k}`]).then(r => Number(r.stdout), e => Promise.reject(new Error(`xcrun simctl: ${said(e)}`)))
  const [w, h, s] = await Promise.all(['WIDTH', 'HEIGHT', 'SCALE'].map(env))
  if (!(w > 0 && h > 0 && s > 0)) throw new Error("simctl didn't say the screen's size")
  const pts = { width: w / s, height: h / s }
  simPts.set(udid, pts)
  return pts
}
// every booted simulator (laki screen takes the first, the panel lists them all)
async function bootedSims(): Promise<{ udid: string; name: string }[]> {
  const r = await simctl(['list', 'devices', 'booted', '-j']).catch(e => Promise.reject(new Error(`xcrun simctl: ${said(e)} (it needs Xcode, xcode-select pointing at it, and its license accepted)`)))
  return Object.values(JSON.parse(r.stdout).devices as Record<string, { udid: string; name: string; state: string }[]>).flat().filter(x => x.state === 'Booted')
}
async function booted(): Promise<{ udid: string; name: string }> {
  // #6: none up, one Laki put to sleep: woken for laki screen, as a look wakes it
  const sleeper = !(await bootedSims()).length && [...asleep].find(([, a]) => a.os === 'ios')?.[0]
  if (sleeper) await wake(sleeper, true)
  const d = (await bootedSims())[0]
  if (!d) throw new Error('no iOS Simulator is booted: open Simulator, or xcrun simctl boot <device>')
  return d
}
const num = (v: unknown, what: string) => {
  const n = Number(v)
  if (v === undefined || v === '' || !Number.isFinite(n)) throw new Error(`${what}: a number (points)`)
  return String(Math.round(n)) // whole points: idb's swipe takes no fractions
}
// idb ui <what> on that simulator; what's given after --, so text that starts with - is text
async function idb(what: string, udid: string, ...args: string[]) {
  try {
    return (await run('idb', ['ui', what, '--udid', udid, ...(what === 'describe-all' ? ['--json'] : ['--', ...args])], { timeout: 30000 })).stdout
  } catch (e) {
    if ((e as { code?: string }).code === 'ENOENT') throw new Error("tap, swipe, type and describe need idb: brew install facebook/fb/idb-companion, then pipx install fb-idb (Settings › Agent skill says if it's found)")
    throw new Error(`idb: ${said(e)}`)
  }
}

// Recording mode with something private: Laki's own windows show no title (a workspace's name) and no screenshot
// (main.ts' windowAsk refuses an agent's look in Recording mode at all; this holds for every caller)
const LAKI = /^(laki|electron)\b/i
const hiding = () => !!state.settings?.recording && (state.workspaces.some(w => w.private) || state.projects.some(x => x.private))
const veiled = (w: Win) => (hiding() && LAKI.test(w.app) ? { ...w, title: '' } : w)

// an app's window by its name: that app's frontmost, else the first whose app or title has it in
const windowMatch = (all: Win[], app: string) => all.find(x => x.app.toLowerCase() === app.toLowerCase()) ?? all.find(x => x.app.toLowerCase().includes(app.toLowerCase()) || x.title.toLowerCase().includes(app.toLowerCase()))
const NO_REC = "Laki can't see other apps' windows: System Settings › Privacy & Security › Screen & System Audio Recording, turn Laki on, then quit and open Laki again"
// the window a shot of app takes: by its id when main.ts windowAsk asked about that one (win: the daemon's, never the
// caller's), gone since then an error, never another; else matched now. named: by its app's name (windowMatch's first
// branch), which Always may hold for; a title's match is asked about every time
export async function windowFor(app: string, win?: number) {
  const { rec, wins } = await windows()
  if (!rec) throw new Error(NO_REC)
  const all = wins.map(veiled) // a private workspace's name in Laki's title is never matched either
  const w = win === undefined ? windowMatch(all, app) : all.find(x => x.id === win)
  if (!w) throw new Error(win === undefined ? `no window of ${app} on screen (laki screen windows lists them)` : `the window of ${app} you were asked about closed: nothing taken`)
  return { ...w, named: w.app.toLowerCase() === app.toLowerCase() }
}

// C22: the windows each tab took a picture of lately: a click or keys go only to one of them, its picture the caller's
// own and fresh (HAND_FRESH), so what it hits is what it saw
const HAND_FRESH = 2 * 60e3
const shotsOf = new Map<string, { w: Win; at: number }[]>() // by its tab ('': yours, from no tab)
// never, whatever was allowed: Laki itself, a terminal (it runs what's typed), the Mac's settings, passwords, the login
// window and the system's own prompts; by its name and by its bundle id (a name is in the Mac's language)
const HAND_NO =
  /^(laki|electron|kitty|ghostty|alacritty|warp|hyper|tabby|rio|passwords?|bitwarden|lastpass|dashlane|keepass\w*|enpass|nordpass|keeper\b.*|strongbox|roboform|loginwindow|securityagent|coreautha|coreservicesuiagent|usernotificationcenter|universalaccessauthwarn)$|^(laki|electron)\b|term(inal|2)?\b|system (settings|preferences)|keychain|password|1password|proton pass|localauthentication/i
const HAND_NO_ID =
  /^(dev\.laki\.|com\.github\.electron)|term(inal|2)?\b|kitty|ghostty|alacritty|^dev\.warp\.|^co\.zeit\.hyper|tabby|\.rio$|systempreferences|systemsettings|passwords|keychain|1password|agilebits|bitwarden|lastpass|dashlane|keepass|enpass|proton\.pass|nordpass|keepersecurity|strongbox|roboform|loginwindow|securityagent|localauthentication|coreautha|coreservicesuiagent|usernotificationcenter|universalaccessauthwarn/i
const HAND_TEXT = 500
// the window a click or keys go to: one this tab shot just now (asked: checked before the user was asked), still there,
// the same app and size; for keys its app's front one, which is where they go
export async function handWindow(p: { op?: unknown; app?: unknown; window?: unknown; x?: unknown; y?: unknown; text?: unknown; key?: unknown }, tab: string, asked = false): Promise<Win> {
  if (state.settings?.recording) throw new Error("no click or keys in another app in Recording mode: it's the user's")
  const app = String(p.app ?? '').trim()
  const id = Number(p.window)
  if (!app || !id) throw new Error(`${p.op}: app and window (the id its screenshot came with: laki screen shot <app>)`)
  const seen = shotsOf.get(tab)?.findLast(x => x.w.id === id && (asked || Date.now() - x.at < HAND_FRESH))?.w
  if (!seen) throw new Error(`${p.op}: take a screenshot of ${app} first (laki screen shot ${app}); its window id is good for 2 minutes`)
  if (seen.app.toLowerCase() !== app.toLowerCase()) throw new Error(`window ${id} is ${seen.app}'s, not ${app}'s`)
  if (HAND_NO.test(seen.app) || HAND_NO_ID.test(seen.bundle ?? '')) throw new Error(`no click or keys in ${seen.app}: it's the user's`)
  if (p.op === 'click') {
    const [x, y] = [Number(num(p.x, 'x')), Number(num(p.y, 'y'))]
    if (x < 0 || y < 0 || x >= seen.width || y >= seen.height) throw new Error(`${x},${y} is outside the window (${seen.width} x ${seen.height})`)
  } else if (p.key !== undefined && p.key !== '') {
    if (!Object.hasOwn(HAND_KEYS, String(p.key))) throw new Error(`key: ${Object.keys(HAND_KEYS).join(', ')}`)
  } else {
    const text = String(p.text ?? '')
    if (!text) throw new Error('keys: what text, or which key?')
    if (text.length > HAND_TEXT) throw new Error(`keys: ${HAND_TEXT} characters at most`)
    if (HIDDEN.test(text)) throw new Error("the text has characters the user couldn't see (a control, direction or zero-width one)")
  }
  const { wins } = await windows()
  const w = wins.find(x => x.id === id)
  if (!w || w.app !== seen.app) throw new Error(`that window of ${seen.app} closed: nothing sent. Take a new screenshot`)
  if (w.width !== seen.width || w.height !== seen.height) throw new Error(`that window of ${seen.app} changed size: nothing sent. Take a new screenshot`)
  if (p.op === 'keys' && wins.find(x => x.app === w.app)?.id !== id) throw new Error(`another window of ${w.app} is in front of it: click in this one first`)
  return w
}
// to that app's process alone, never through the screen's own pointer and keyboard. What it sends comes on stdin: an
// argument shows in ps. CGEventSetWindowLocation is not in the SDK's headers: without it a click lands nowhere. A character's
// UTF-16 units (0x94000100: little endian, no mark) go as bytes: JXA's Ref to a short holds one, half an emoji
// ponytail: the left button once, no shortcuts (a key has no modifiers); add them when an agent needs one
const HAND = `ObjC.import('Foundation')
ObjC.import('CoreGraphics')
ObjC.bindFunction('AXIsProcessTrusted', ['bool', []])
ObjC.bindFunction('CGEventSetWindowLocation', ['void', ['void *', 'double', 'double']])
ObjC.bindFunction('CGEventKeyboardSetUnicodeString', ['void', ['void *', 'unsigned long', 'void *']])
const o = JSON.parse($.NSString.alloc.initWithDataEncoding($.NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile, 4).js)
const src = $.CGEventSourceCreate(1)
const post = e => { $.CGEventPostToPid(o.pid, e); delay(0.01) }
const press = (code, ch) => [true, false].forEach(down => {
  const e = $.CGEventCreateKeyboardEvent(src, code, down)
  $.CGEventSetFlags(e, 0)
  if (ch) $.CGEventKeyboardSetUnicodeString(e, ch.length, $(ch).dataUsingEncoding(0x94000100).bytes)
  post(e)
})
if (!$.AXIsProcessTrusted()) 'no access'
else {
  if (o.at) [5, 1, 2].forEach(type => {
    const e = $.CGEventCreateMouseEvent(src, type, { x: o.x + o.at.x, y: o.y + o.at.y }, 0)
    $.CGEventSetIntegerValueField(e, 1, type === 5 ? 0 : 1)
    $.CGEventSetIntegerValueField(e, 51, o.id)
    $.CGEventSetWindowLocation(e, o.at.x, o.at.y)
    post(e)
  })
  if (o.code) press(o.code)
  for (const k of o.strokes || []) typeof k === 'number' ? press(k) : press(0, k)
  'ok'
}`
async function hand(w: Win, p: { op: string; x?: unknown; y?: unknown; text?: unknown; key?: unknown }) {
  const what = p.op === 'click' ? { at: { x: Number(num(p.x, 'x')), y: Number(num(p.y, 'y')) } } : p.key ? { code: HAND_KEYS[String(p.key) as keyof typeof HAND_KEYS] } : { strokes: handStrokes(String(p.text)) }
  const going = run('osascript', ['-l', 'JavaScript', '-e', HAND], { timeout: 30000 })
  going.child.stdin?.on('error', () => {}) // gone before it read: its own exit says why
  going.child.stdin?.end(JSON.stringify({ pid: w.pid, id: w.id, x: w.x, y: w.y, ...what }))
  // said without what was sent: an error's words are osascript's
  const out = await going.then(r => r.stdout.trim(), e => Promise.reject(new Error(`${p.op} in ${w.app}: ${said({ stderr: (e as { stderr?: string }).stderr, message: 'osascript failed' })}`)))
  if (out !== 'ok') throw new Error("Laki can't click or type in other apps: System Settings › Privacy & Security › Accessibility, turn Laki on")
}

// win, ws, tab: the daemon's own (main.ts), never the caller's: the window the user was asked about, the agent's workspace and tab
export async function device(p: { op: string; app?: string; x?: unknown; y?: unknown; x2?: unknown; y2?: unknown; text?: string; window?: unknown; key?: unknown; ws?: string; win?: number; tab?: string }) {
  const op = p.op as (typeof DEVICE_OPS)[number]
  if (!DEVICE_OPS.includes(op)) throw new Error(`screen: ${p.op}? one of ${DEVICE_OPS.join(', ')}`)
  const app = p.app?.trim()
  if (op === 'windows') return (await windows()).wins.map(veiled).map(({ id, app, title, width, height }) => ({ id, app, title, width, height }))
  if (op === 'shot' && app) {
    const w = await windowFor(app, p.win)
    if (hiding() && LAKI.test(w.app)) throw new Error("Laki's own window, while Recording mode hides private workspaces: no screenshot")
    const s = await shot('screencapture', f => ['-x', '-o', '-l', String(w.id), f], e => `screencapture: ${said(e)}. Laki needs Screen Recording: System Settings › Privacy & Security`, async () => w, p.ws)
    const { named: _, ...win } = w
    shotsOf.set(p.tab ?? '', [...(shotsOf.get(p.tab ?? '') ?? []).filter(x => x.w.id !== w.id).slice(-9), { w: win, at: Date.now() }])
    return { path: s.path, app: w.app, title: w.title, window: w.id, width: w.width, height: w.height }
  }
  if (handOp(op)) {
    const w = await handWindow(p, p.tab ?? '', p.win !== undefined)
    await hand(w, p)
    const line = `${op === 'click' ? 'clicked' : 'typed'} in ${w.app}` // never what was typed
    log(`device: ${p.tab ? `an agent (${p.tab})` : 'you'} ${line}`)
    if (p.ws) wsLog({ id: p.ws }, `an agent ${line}`)
    return { ok: true, app: w.app, title: veiled(w).title }
  }
  const sim = await booted()
  if (op === 'shot') {
    // at the screen's size in points: taps go by the picture
    const s = await shot('xcrun', f => ['simctl', 'io', sim.udid, 'screenshot', f], e => `xcrun simctl: ${said(e)}`, () => simPoints(sim.udid), p.ws)
    return { path: s.path, simulator: sim.name, ...(s.points && { note: "the picture's pixels are points: tap where you see it" }) }
  }
  if (op === 'tap') await idb('tap', sim.udid, num(p.x, 'x'), num(p.y, 'y'))
  else if (op === 'swipe') await idb('swipe', sim.udid, num(p.x, 'x'), num(p.y, 'y'), num(p.x2, 'x2'), num(p.y2, 'y2'))
  else if (op === 'type') {
    if (!p.text) throw new Error('type: what text?')
    await idb('text', sim.udid, p.text)
  } else {
    const out = await idb('describe-all', sim.udid)
    try {
      return JSON.parse(out)
    } catch {
      return out // an idb that prints something else
    }
  }
  return { ok: true, simulator: sim.name }
}

// The side panel's Simulator (SidePanel.tsx' DeviceTab): a booted iOS Simulator's or an Android emulator's (or a phone
// on adb's) screen, a frame at a time, and taps, swipes, typing and buttons into it. iOS: simctl's screenshot and idb's
// hands (as above); Android: adb's screencap and input. A device is ios:<udid> or android:<serial>; a spot comes as a
// fraction of the picture, made points (iOS: simPoints) or pixels (Android: the last
// frame's). On a Mac sips makes each frame a JPEG at most FRAME_MAX tall; elsewhere it goes as it came
// ponytail: a frame per call (the panel keeps two on their way, ~5 a second from an emulator) and input at 0.3-0.6 s a call, a
// drag one swipe at its release; a stream (serve-sim, idb or axe video-stream, scrcpy's server) and live touches next
const FRAME_MAX = 1000
const SIM_ID = /^(ios|android):(\w[\w.:-]{0,199})$/ // no leading -: it goes to simctl, idb and adb as an argument
// an Android SDK tool: on PATH, else in the SDK Android Studio installs ($ANDROID_HOME, $ANDROID_SDK_ROOT, its default
// folder), so adb and the emulator work with no PATH change
const sdkTool = (rel: string) => {
  if (onPath(basename(rel))) return basename(rel)
  const roots = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, join(homedir(), process.platform === 'darwin' ? 'Library/Android/sdk' : 'Android/Sdk')]
  return roots.map(r => r && join(r, rel)).find(f => f && existsSync(f)) || undefined
}
const NO_ADB = "adb isn't on PATH nor in Android Studio's SDK: install Android Studio (or brew install android-platform-tools)"
const adb = (serial: string | null, args: string[], timeout = 30000) =>
  run(sdkTool('platform-tools/adb') ?? 'adb', [...(serial ? ['-s', serial] : []), ...args], { timeout, encoding: 'buffer', maxBuffer: 64 << 20 }).catch(e =>
    Promise.reject(new Error((e as { code?: string }).code === 'ENOENT' ? NO_ADB : `adb: ${said({ stderr: String((e as { stderr?: Buffer }).stderr ?? ''), message: (e as Error).message })}`)),
  )
// adb's devices: the ready ones, and the ones that wait for you (USB debugging not allowed yet on the phone). #9: a
// phone on USB and Wi-Fi at once is one device, its USB one (keyed by its serial: ro.serialno, in an mDNS name's or asked)
const netSerial = new Map<string, string>()
export const onWifi = (serial: string) => /^[\d.]+:\d+$|^\[?[\da-f:]+\]?:\d+$|\._adb-tls-connect\._tcp\.?$/i.test(serial)
async function droidDevices() {
  let ready: { serial: string; name: string }[] = []
  const asks: string[] = []
  for (const l of String((await adb(null, ['devices', '-l'])).stdout).split('\n').slice(1)) {
    const m = /^(\S+)\s+(device|unauthorized)\b(.*)$/.exec(l.trim())
    if (m?.[2] === 'unauthorized') asks.push(m[1])
    else if (m) ready.push({ serial: m[1], name: /model:(\S+)/.exec(m[3])?.[1]?.replace(/_/g, ' ') ?? m[1] })
  }
  const usb = new Set(ready.filter(d => !onWifi(d.serial)).map(d => d.serial))
  if (usb.size) {
    for (const d of ready.filter(d => onWifi(d.serial) && !netSerial.has(d.serial)))
      netSerial.set(d.serial, /^adb-(\w+)-/.exec(d.serial)?.[1] ?? String((await adb(d.serial, ['shell', 'getprop', 'ro.serialno'], 5000).catch(() => ({ stdout: '' }))).stdout).trim())
    ready = ready.filter(d => !(onWifi(d.serial) && usb.has(netSerial.get(d.serial) ?? '')))
  }
  // an emulator by its virtual device (Pixel 10 API 37), not its model (sdk gphone64 arm64): the console's answer is
  // the name, then OK; anything else (KO, a console that wants its auth token) keeps the model. 5 s: a wedged console
  // would hold the list
  await Promise.all(
    ready
      .filter(d => /^emulator-\d+$/.test(d.serial))
      .map(async d => {
        const lines = String((await adb(d.serial, ['emu', 'avd', 'name'], 5000).catch(() => ({ stdout: '' }))).stdout).split(/\r?\n/).map(l => l.trim()).filter(Boolean)
        if (lines.length === 2 && lines[1] === 'OK' && lines[0] !== 'OK') d.name = lines[0].replace(/_/g, ' ')
      }),
  )
  return { ready, asks }
}
const asking = (serial: string) => `${serial} waits for you to allow USB debugging on it`

// #9: a phone paired over Wi-Fi (its Developer options › Wireless debugging › Pair device with QR code): Laki's QR names
// a pairing service and its code; adb's mDNS finds the phone offering it, then adb pair, then adb connect to its
// connect service on the same address. One pairing at a time, a step every 2 s: waiting, pairing, connecting,
// connected, failed (why), expired (10 min). Nothing on the network after a while: hint names macOS' Local Network
type PairState = 'waiting' | 'pairing' | 'connecting' | 'connected' | 'failed' | 'expired'
type Pair = { name: string; code: string; state: PairState; at: number; why?: string; hint?: string; host?: string; serial?: string; timer?: ReturnType<typeof setTimeout> }
let pairing: Pair | undefined
export const PAIR_MS = 10 * 60_000
const LAN_NO = /No route to host|Operation not permitted|EHOSTUNREACH|EPERM|Network is unreachable/i
const LAN_FIX = 'macOS keeps adb off the local network: System Settings › Privacy & Security › Local Network, turn on Laki (and your terminal, if adb was started there), then pair again'
const pairView = (p?: Pair) => (p ? { qr: `WIFI:T:ADB;S:${p.name};P:${p.code};;`, name: p.name, code: p.code, state: p.state, at: p.at, ...(p.why && { why: p.why }), ...(p.hint && { hint: p.hint }), ...(p.serial && { serial: p.serial }) } : { state: 'none' as const })
// adb mdns services: a line each, "<instance>\t<_adb-tls-pairing._tcp|_adb-tls-connect._tcp>\t<ip:port>"
export const mdnsOf = (out: string) =>
  out
    .split('\n')
    .map(l => l.trim().split(/\s+/))
    .filter(x => x.length >= 3 && /^_adb-tls-(pairing|connect)\._tcp\.?$/.test(x[1]))
    .map(([name, svc, addr]) => ({ name, kind: svc.includes('pairing') ? ('pairing' as const) : ('connect' as const), addr }))
async function pairStep(p: Pair) {
  if (pairing !== p || !['waiting', 'pairing', 'connecting'].includes(p.state)) return
  if (Date.now() - p.at > PAIR_MS) return void ((p.state = 'expired'), changed())
  try {
    const found = mdnsOf(String((await adb(null, ['mdns', 'services'], 10000)).stdout))
    if (p.state === 'waiting') {
      const svc = found.find(s => s.kind === 'pairing' && s.name === p.name)
      if (!svc && !found.length && Date.now() - p.at > 20_000) p.hint = `Nothing on the network answers yet. Is the phone on this Wi-Fi? If it is, ${LAN_FIX.replace(/^macOS/, 'macOS may keep')}`
      if (svc) {
        p.state = 'pairing'
        const out = String((await adb(null, ['pair', svc.addr, p.code], 30000)).stdout)
        if (!/Successfully paired/i.test(out)) throw new Error(out.trim() || 'adb pair said nothing')
        p.host = svc.addr.replace(/:\d+$/, '')
        p.state = 'connecting'
      }
    } else if (p.state === 'connecting') {
      const svc = found.find(s => s.kind === 'connect' && s.addr.replace(/:\d+$/, '') === p.host)
      if (svc) {
        const out = String((await adb(null, ['connect', svc.addr], 30000)).stdout)
        if (!/connected to/i.test(out)) throw new Error(out.trim() || 'adb connect said nothing')
        p.serial = svc.addr
        p.state = 'connected'
        p.hint = undefined
      }
    }
  } catch (e) {
    const m = (e as Error).message
    p.state = 'failed'
    p.why = LAN_NO.test(m) ? LAN_FIX : m
  }
  if (pairing === p && ['waiting', 'pairing', 'connecting'].includes(p.state)) p.timer = setTimeout(() => void pairStep(p), 2000)
}
async function pair(op: 'pair' | 'paired' | 'unpair') {
  if (op === 'paired') return pairView(pairing)
  if (pairing) clearTimeout(pairing.timer)
  pairing = undefined
  if (op === 'unpair') return pairView()
  // adb's mDNS first: off (an old adb, a server started without it), said at once, not after 10 minutes
  const check = await adb(null, ['mdns', 'check'], 10000).then(r => String(r.stdout), e => `ERROR: ${(e as Error).message}`)
  const p: Pair = { name: `laki-${randomInt(36 ** 6).toString(36).padStart(6, '0')}`, code: String(randomInt(1e6)).padStart(6, '0'), state: 'waiting', at: Date.now() }
  if (/error|unavailable|not (available|supported)/i.test(check)) Object.assign(p, { state: 'failed', why: LAN_NO.test(check) ? LAN_FIX : `adb can't look on the network (mDNS): ${check.trim().replace(/^ERROR:\s*/, '')}. Update Android's platform tools (brew upgrade android-platform-tools), then pair again` })
  pairing = p
  if (p.state === 'waiting') void pairStep(p)
  return pairView(p)
}

// Settings › Simulators: what each needs, checked on this Mac, with the fix for what's missing
const check = (os: SimCheck['os'], id: string, label: string, ok: boolean, says: string, fix?: string, warn?: boolean): SimCheck => ({ os, id, label, ok, says, ...(!ok && fix && { fix }), ...(!ok && warn && { warn }) })
async function iosChecks(): Promise<SimCheck[]> {
  if (process.platform !== 'darwin') return [check('ios', 'mac', 'macOS', false, 'iOS Simulators run on a Mac only', undefined, true)]
  const dev = await run('xcode-select', ['-p'], { timeout: 5000 }).then(r => r.stdout.trim(), () => '')
  const xcode = dev.includes('.app/Contents/Developer') // the Command Line Tools alone have no simulator
  const out = [check('ios', 'xcode', 'Xcode', xcode, xcode ? dev : `${dev ? `xcode-select points at ${dev}, which has no simulator` : "it isn't installed"}: get Xcode from the App Store, then`, 'sudo xcode-select -s /Applications/Xcode.app/Contents/Developer')]
  if (!xcode) return out
  const [runtimes, sims] = await Promise.all([
    simctl(['list', 'runtimes', 'available', '-j'])
      .then(r => (JSON.parse(r.stdout).runtimes as { name: string; platform?: string; isAvailable?: boolean }[]).filter(x => x.isAvailable !== false && (x.platform ?? x.name).startsWith('iOS')).map(x => x.name))
      .catch(e => new Error(said(e))),
    bootedSims().catch(() => []),
  ])
  if (runtimes instanceof Error) return [...out, check('ios', 'simctl', 'simctl', false, `${runtimes.message}: accept Xcode's license and let it finish installing`, 'sudo xcodebuild -license accept && sudo xcodebuild -runFirstLaunch')]
  const [idb, companion] = [onPath('idb'), onPath('idb_companion')]
  return [
    ...out,
    check('ios', 'simctl', 'simctl', true, "works: Xcode's license accepted"),
    check('ios', 'runtime', 'An iOS runtime', runtimes.length > 0, runtimes.join(', ') || 'none installed: Xcode › Settings › Components, or', 'xcodebuild -downloadPlatform iOS'),
    check('ios', 'booted', 'A simulator running', sims.length > 0, sims.map(s => s.name).join(', ') || 'none now: open Simulator (its File › Open Simulator picks the device)', 'open -a Simulator', true),
    check('ios', 'idb', 'idb, for taps and typing', idb && companion, idb && companion ? 'idb and idb_companion found' : `${[!idb && 'idb', !companion && 'idb_companion'].filter(Boolean).join(' and ')} not found: the screen shows, taps don't`, 'brew install facebook/fb/idb-companion && pipx install fb-idb', true),
  ]
}
async function droidChecks(): Promise<SimCheck[]> {
  const bin = sdkTool('platform-tools/adb')
  const out = [check('android', 'adb', 'adb', !!bin, bin === 'adb' ? 'on PATH' : bin ?? "not on PATH, nor in Android Studio's SDK: install Android Studio (its SDK has it), or", 'brew install android-platform-tools')]
  const emu = sdkTool('emulator/emulator')
  const avds = emu ? await avdsOf(emu) : []
  out.push(check('android', 'emulator', 'An emulator', avds.length > 0, avds.join(', ') || (emu ? 'no virtual device yet' : "the emulator isn't installed (a phone on USB works too)"), emu ? 'Android Studio › Device Manager › Create virtual device' : 'Android Studio › SDK Manager › SDK Tools › Android Emulator', true))
  if (!bin) return out
  const d = await droidDevices().catch(e => new Error((e as Error).message))
  if (d instanceof Error) return [...out, check('android', 'device', 'A device running', false, d.message)]
  const says = [d.ready.map(x => x.name).join(', '), ...d.asks.map(asking)].filter(Boolean).join('; ')
  const q = (s: string) => (/^[\w./-]+$/.test(s) ? s : `'${s.replace(/'/g, "'\\''")}'`) // a command to paste in a shell
  return [...out, check('android', 'device', 'A device running', d.ready.length > 0, says || 'none now: start an emulator, or plug in a phone with USB debugging on', emu && avds[0] && `${q(emu)} -avd ${q(avds[0])}`, true)]
}
// Android Studio's virtual devices, by name (the emulator's own log lines left out)
const avdsOf = (emu: string) => run(emu, ['-list-avds'], { timeout: 15000 }).then(r => r.stdout.split('\n').map(l => l.trim()).filter(l => l && !/^(INFO|WARNING|ERROR)\b/.test(l)), () => [] as string[])

// Settings › Simulators' Devices: every iOS Simulator this Mac has (simctl's available ones, iPhones and iPads, iOS
// runtimes only) and every Android virtual device, each running or not, running first, then the newest iOS; start boots
// one (simctl boot: no Simulator window, the panel shows it; the emulator -avd, left running on its own, as Android
// Studio's: -no-window, the panel's screen its only one, unless settings.emuWindow), stop shuts it down (simctl
// shutdown; adb emu kill)
const AVD_ID = /^avd:(\w[\w.-]{0,199})$/
const verOf = (r = '') => r.replace(/^\D+/, '').split('.').map(Number)
async function simDevices(): Promise<{ devices: SimDev[]; why: string[] }> {
  const why: string[] = []
  const ios = async () => {
    if (process.platform !== 'darwin') return []
    const r = await simctl(['list', 'devices', 'available', '-j']).catch(e => Promise.reject(new Error(`xcrun simctl: ${said(e)}`)))
    const out: SimDev[] = []
    for (const [rt, ds] of Object.entries(JSON.parse(r.stdout).devices as Record<string, { udid: string; name: string; state: string }[]>)) {
      const v = /SimRuntime\.iOS-([\d-]+)$/.exec(rt)?.[1] // not watchOS, tvOS or visionOS
      if (v) for (const d of ds) out.push({ id: `ios:${d.udid}`, name: d.name, os: 'ios', runtime: `iOS ${v.replace(/-/g, '.')}`, on: d.state === 'Booted' })
    }
    return out
  }
  const droid = async () => {
    const emu = sdkTool('emulator/emulator')
    if (!emu) return []
    const [avds, live] = await Promise.all([avdsOf(emu), droidDevices().then(d => d.ready, () => [])])
    return avds.map((a): SimDev => ({ id: `avd:${a}`, name: a.replace(/_/g, ' '), os: 'android', on: live.some(d => /^emulator-\d+$/.test(d.serial) && d.name === a.replace(/_/g, ' ')) }))
  }
  const [i, d] = await Promise.allSettled([ios(), droid()])
  if (i.status === 'rejected') why.push(`iOS: ${(i.reason as Error).message}`)
  if (d.status === 'rejected') why.push(`Android: ${(d.reason as Error).message}`)
  const devices = [...(i.status === 'fulfilled' ? i.value : []), ...(d.status === 'fulfilled' ? d.value : [])]
  const newer = (a: SimDev, b: SimDev) => {
    const [x, y] = [verOf(a.runtime), verOf(b.runtime)]
    for (let k = 0; k < Math.max(x.length, y.length); k++) if ((x[k] ?? 0) !== (y[k] ?? 0)) return (y[k] ?? 0) - (x[k] ?? 0)
    return 0
  }
  devices.sort((a, b) => +b.on - +a.on || (a.os === b.os ? newer(a, b) : a.os === 'ios' ? -1 : 1) || a.name.localeCompare(b.name, undefined, { numeric: true }))
  return { devices, why }
}
async function power(op: 'start' | 'stop', id: string, mine = false) {
  const avd = AVD_ID.exec(id)
  const d = avd ? undefined : deviceOf(id) // which device? before the budget
  if (d && d.os !== 'ios') throw new Error('start and stop: an iOS Simulator (ios:<udid>) or an Android virtual device (avd:<name>)')
  if (mine && op === 'start') await room(avd ? 'android' : 'ios', id) // #6: a start you asked for: within the budget
  if (op === 'stop') for (const k of [id, ...[...asleep.keys()].filter(k => !!asleep.get(k)?.avd && AVD_ID.exec(id)?.[1] === asleep.get(k)?.avd)]) asleep.delete(k), used.delete(k) // stopped on purpose: not asleep, nor Laki's once it's up again (an emulator by its AVD)
  if (avd) {
    if (op === 'start') {
      const emu = sdkTool('emulator/emulator')
      if (!emu) throw new Error("the Android emulator isn't installed: Android Studio › Settings › Languages & Frameworks › Android SDK › SDK Tools")
      spawn(emu, ['-avd', avd[1], ...(state.settings?.emuWindow ? [] : ['-no-window'])], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref()
      return { ok: true }
    }
    const name = avd[1].replace(/_/g, ' ')
    const d = (await droidDevices()).ready.find(x => /^emulator-\d+$/.test(x.serial) && x.name === name)
    if (d) await adb(d.serial, ['emu', 'kill'], 10000)
    return { ok: true }
  }
  // a first boot can take a minute
  await run('xcrun', ['simctl', op === 'start' ? 'boot' : 'shutdown', d!.id], { timeout: 120000 }).catch(e => {
    const m = said(e)
    if (!/current state: (Booted|Shutdown)/i.test(m)) throw new Error(`xcrun simctl: ${m}`) // already as asked
  })
  return { ok: true }
}

// #6: devices asleep when nobody uses them, within a memory budget. used: when each running device was last watched (a
// frame), driven (tap, swipe, type, key, a shot) or woken through Laki: Laki's to put to sleep, after Settings ›
// Simulators' minutes (15; 5 under memory pressure, 1 critical), never while a process names it (xcodebuild
// -destination id=…, simctl … <udid>, adb -s <serial>: a build or test at work). One never used through Laki is left
// alone, and so is one Laki put to sleep that came back up without it (Xcode's, the user's): it's theirs again.
// asleep: what Laki shut down, listed with asleep: true, woken by the next look, tap or laki screen. A start through
// Laki keeps the running ones within the budget (half the memory): the idlest of Laki's go first, else it says which
// hold the room. ponytail: a device's memory by estimate (an iOS Simulator ~2.2 GB, an emulator ~4 GB), not measured;
// an emulator wakes under a new serial when another took its port (the panel then picks it again)
const used = new Map<string, number>()
const asleep = new Map<string, { name: string; os: 'ios' | 'android'; avd?: string; at: number; waking?: boolean }>()
const MB_OF = { ios: 2200, android: 4000 }
type Live = { key: string; id: string; name: string; os: 'ios' | 'android' }
async function liveDevs(): Promise<Live[]> {
  const [ios, droid] = await Promise.allSettled([process.platform === 'darwin' ? bootedSims() : Promise.resolve([]), droidDevices()])
  return [
    ...(ios.status === 'fulfilled' ? ios.value.map(d => ({ key: `ios:${d.udid}`, id: d.udid, name: d.name, os: 'ios' as const })) : []),
    ...(droid.status === 'fulfilled' ? droid.value.ready.filter(d => /^emulator-\d+$/.test(d.serial)).map(d => ({ key: `android:${d.serial}`, id: d.serial, name: d.name, os: 'android' as const })) : []),
  ]
}
// the processes that name a device, not its own (the simulator's launchd_sim and its apps run from its folder; the
// emulator's qemu): a build, a test run, an agent's simctl or adb at work on it
async function namedBy(): Promise<string[]> {
  const r = await run('ps', ['-axo', 'command='], { maxBuffer: 16 << 20 }).catch(() => ({ stdout: '' }))
  return r.stdout.split('\n').filter(l => l && !/CoreSimulator\/Devices\/|launchd_sim|Simulator\.app\/|qemu-system|\/emulator\/|\bps -axo/.test(l))
}
const inUse = (d: Live, procs: string[]) => procs.some(l => (d.os === 'ios' ? l.includes(d.id) : new RegExp(`(-s\\s+|ANDROID_SERIAL=)${d.id}\\b`).test(l)))
async function sleepDev(d: Live, why: string) {
  if (d.os === 'ios') await power('stop', `ios:${d.id}`)
  else await adb(d.id, ['emu', 'kill'], 10000)
  used.delete(d.key)
  asleep.set(d.key, { name: d.name, os: d.os, ...(d.os === 'android' && { avd: d.name.replace(/ /g, '_') }), at: Date.now() })
  log(`sim: ${d.name} asleep (${why})`)
  changed()
}
// a device Laki put to sleep, up again (wait: till it's booted, a wake under way too; else started and answered at once)
const wakes = new Map<string, Promise<void>>()
async function wake(key: string, wait = false) {
  const a = asleep.get(key)
  let up = wakes.get(key)
  if (!up && a) {
    a.waking = true
    up = liveDevs()
      .then(live => (live.some(d => d.key === key || (d.os === 'android' && d.name === a.name)) ? undefined : power('start', a.os === 'ios' ? key : `avd:${a.avd}`))) // up already (Xcode's, Settings' Start): awake
      .then(() => void (asleep.delete(key), used.set(key, Date.now()), log(`sim: ${a.name} awake`), changed()))
      .catch(e => void ((a.waking = false), log(`sim: ${a.name} didn't wake: ${(e as Error).message}`)))
      .finally(() => wakes.delete(key))
    wakes.set(key, up)
  }
  if (wait) await up
}
const touch = (key: string) => void (asleep.has(key) ? wake(key) : used.set(key, Date.now()))
// every minute (main.ts' ticks): the devices Laki used, idle past their minutes and named by no process, to sleep
export async function simSweep(now = Date.now()) {
  const mins = state.settings?.simSleep ?? 15
  if (!mins || (!used.size && !asleep.size)) return
  const live = await liveDevs()
  for (const k of used.keys()) if (!wakes.has(k) && !live.some(d => d.key === k)) used.delete(k) // down without Laki (Xcode, Simulator): not Laki's to put to sleep once it's up again
  for (const [k, a] of asleep) if (!a.waking && live.some(d => d.key === k || (d.os === 'android' && d.name === a.name))) asleep.delete(k), changed() // up again without Laki: theirs
  const idle = (memLevel() >= 2 ? 1 : memLevel() >= 1 ? Math.min(5, mins) : mins) * 60_000
  const due = live.filter(d => used.has(d.key) && now - used.get(d.key)! >= idle)
  if (!due.length) return
  const procs = await namedBy()
  for (const d of due) if (!inUse(d, procs)) await sleepDev(d, `unused ${Math.round((now - used.get(d.key)!) / 60_000)} min`).catch(e => log(`sim: ${d.name} didn't sleep: ${(e as Error).message}`))
}
// a start through Laki: room for one more within the budget, the idlest of Laki's put to sleep first
async function room(os: 'ios' | 'android', id: string) {
  const pct = state.settings?.simBudget ?? 50
  if (!pct) return
  const budget = (totalmem() / (1 << 20)) * (pct / 100)
  const live = await liveDevs()
  if (live.some(d => d.key === id || (d.os === 'android' && `avd:${d.name.replace(/ /g, '_')}` === id))) return // up already: it takes no more room
  let sum = live.reduce((n, d) => n + MB_OF[d.os], MB_OF[os])
  if (sum <= budget) return
  const procs = await namedBy()
  const mine = live.filter(d => used.has(d.key) && !inUse(d, procs))
  const go: Live[] = [] // the idlest of Laki's first, only as many as make the room
  for (const d of [...mine].sort((a, b) => used.get(a.key)! - used.get(b.key)!)) if (sum > budget) go.push(d), (sum -= MB_OF[d.os])
  // not enough even with all of Laki's asleep, for others hold it: none put to sleep for nothing. Nobody else: it starts
  // alone, over the budget (a small machine, a low setting), not refused
  const held = live.filter(d => !mine.includes(d)).map(d => d.name)
  if (sum > budget && held.length) throw new Error(`no room for another ${os === 'ios' ? 'simulator' : 'emulator'} within ${pct}% of memory: ${held.join(', ')} hold it (Settings › Simulators › Keep devices within)`)
  for (const d of go) await sleepDev(d, 'room for another')
}

const deviceOf = (id: unknown) => {
  const m = SIM_ID.exec(String(id ?? ''))
  if (!m) throw new Error('which device? ios:<udid> or android:<serial>, from sim list')
  return { os: m[1] as 'ios' | 'android', id: m[2], key: m[0] }
}
const droidPx = new Map<string, { width: number; height: number }>() // an Android screen's pixels, as its last frame
const pngSize = (b: Buffer) => (b.length > 24 && b.readUInt32BE(12) === 0x49484452 ? { width: b.readUInt32BE(16), height: b.readUInt32BE(20) } : undefined)
// a JPEG's pixels: its first SOF segment's (not DHT C4, JPG C8, DAC CC), walking the segments from SOI
function jpegSize(b: Buffer) {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return
  for (let i = 2; i + 9 < b.length && b[i] === 0xff; i += 2 + b.readUInt16BE(i + 2)) {
    const m = b[i + 1]
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) }
  }
}
// a frame: Android's screencap -j (a JPEG, 2-5x quicker than its PNG: it's encoded on the device), else -p: a device
// whose -j fails while -p works has none (before Android 14), and gets -p for NO_JPEG (an emulator's serial is taken by
// the next one started). A shot (the agent's prompt) stays a PNG
const noJpeg = new Map<string, number>() // by device: when its -j failed
const NO_JPEG = 10 * 60_000
async function droidFrame(d: { id: string; key: string }, jpeg = true) {
  if (jpeg && !(Date.now() - (noJpeg.get(d.key) ?? -Infinity) < NO_JPEG)) {
    const jpg = await adb(d.id, ['exec-out', 'screencap', '-j']).then(r => r.stdout as Buffer, () => undefined)
    const px = jpg && jpegSize(jpg)
    if (px) return { buf: jpg, px, ext: 'jpg' }
  }
  const png = (await adb(d.id, ['exec-out', 'screencap', '-p'])).stdout as Buffer
  const px = pngSize(png)
  if (!px) throw new Error("adb screencap gave no picture: is the screen on?")
  if (jpeg) noJpeg.set(d.key, Date.now())
  return { buf: png, px, ext: 'png' }
}
const frac = (v: unknown, what: string) => {
  const n = Number(v)
  if (v === undefined || v === '' || !Number.isFinite(n) || n < 0 || n > 1) throw new Error(`${what}: a fraction of the picture, 0 to 1`)
  return n
}
const DROID_KEYS: Record<string, string> = { home: 'KEYCODE_HOME', back: 'KEYCODE_BACK', apps: 'KEYCODE_APP_SWITCH', lock: 'KEYCODE_POWER', enter: 'KEYCODE_ENTER', delete: 'KEYCODE_DEL', left: 'KEYCODE_DPAD_LEFT', right: 'KEYCODE_DPAD_RIGHT', up: 'KEYCODE_DPAD_UP', down: 'KEYCODE_DPAD_DOWN' }
// HID codes: Return, Backspace, the arrows
const IOS_KEYS: Record<string, string[]> = { home: ['button', 'HOME'], lock: ['button', 'LOCK'], enter: ['key', '40'], delete: ['key', '42'], right: ['key', '79'], left: ['key', '80'], down: ['key', '81'], up: ['key', '82'] }

export async function sim(p: { op: string; device?: string; x?: unknown; y?: unknown; x2?: unknown; y2?: unknown; text?: string; key?: string }) {
  const op = p.op as (typeof SIM_OPS)[number]
  if (!SIM_OPS.includes(op)) throw new Error(`sim: ${p.op}? one of ${SIM_OPS.join(', ')}`)
  if (op === 'check') return { checks: (await Promise.all([iosChecks(), droidChecks()])).flat() }
  if (op === 'devices') return simDevices().then(r => ({ ...r, devices: r.devices.map(d => (asleep.has(d.id) || [...asleep.values()].some(a => !!a.avd && `avd:${a.avd}` === d.id) ? { ...d, asleep: true as const } : d)) }))
  if (op === 'start' || op === 'stop') return power(op, String(p.device ?? ''), true)
  if (op === 'pair' || op === 'paired' || op === 'unpair') return pair(op)
  if (op === 'list') {
    const devices: { id: string; name: string; os: 'ios' | 'android' }[] = []
    const why: string[] = [] // what keeps one kind (or one phone) from being listed
    // both at once: adb's first call starts its server, a second or two
    const [ios, droid] = await Promise.allSettled([process.platform === 'darwin' ? bootedSims() : Promise.resolve([]), droidDevices()])
    if (ios.status === 'fulfilled') for (const d of ios.value) devices.push({ id: `ios:${d.udid}`, name: d.name, os: 'ios' })
    else why.push(`iOS: ${(ios.reason as Error).message}`)
    if (droid.status === 'rejected') why.push(`Android: ${(droid.reason as Error).message}`)
    else {
      for (const d of droid.value.ready) devices.push({ id: `android:${d.serial}`, name: d.name, os: 'android' })
      for (const s of droid.value.asks) why.push(`Android: ${asking(s)}`)
    }
    // #6: the ones Laki put to sleep, after the running ones: picked, a look wakes it
    return { devices: [...devices, ...[...asleep].filter(([k]) => !devices.some(d => d.id === k)).map(([id, a]) => ({ id, name: a.name, os: a.os, asleep: true as const, ...(a.waking && { waking: true as const }) }))], why }
  }
  const d = deviceOf(p.device)
  touch(d.key) // #6: watched or driven: awake for another while (asleep: woken)
  if (asleep.has(d.key)) throw new Error(asleep.get(d.key)!.waking ? 'Asleep · waking it up…' : 'Asleep · wakes as you look')
  if (op === 'shot' && d.os === 'ios') return { path: (await shot('xcrun', f => ['simctl', 'io', d.id, 'screenshot', f], e => `xcrun simctl: ${said(e)}`, () => simPoints(d.id))).path } // in points, as laki screen's
  if (op === 'frame' || op === 'shot') {
    const tmp = mkdtempSync(join(tmpdir(), 'laki-sim-'))
    try {
      let raw = join(tmp, 'raw.jpg')
      if (d.os === 'ios') await simctl(['io', d.id, 'screenshot', '--type=jpeg', raw]).catch(e => Promise.reject(new Error(`xcrun simctl: ${said(e)}`)))
      else {
        const f = await droidFrame(d, op === 'frame')
        droidPx.set(d.key, f.px)
        writeFileSync((raw = join(tmp, `raw.${f.ext}`)), f.buf)
      }
      if (op === 'shot') return { path: imageSave({ data: readFileSync(raw).toString('base64'), ext: raw.endsWith('.png') ? 'png' : 'jpg' }) } // for an agent's prompt: as it came
      const out = join(tmp, 'frame.jpg')
      const small = process.platform === 'darwin' && (await run('sips', ['-Z', String(FRAME_MAX), '-s', 'format', 'jpeg', '-s', 'formatOptions', '70', raw, '--out', out], { timeout: 15000 }).then(() => true, () => false))
      const type = small || raw.endsWith('.jpg') ? 'jpeg' : 'png'
      return { frame: `data:image/${type};base64,${readFileSync(small ? out : raw).toString('base64')}` }
    } finally {
      rmSync(tmp, { recursive: true, force: true })
    }
  }
  if (d.os === 'ios') {
    if (op === 'type') {
      if (p.text) await idb('text', d.id, p.text)
      return { ok: true }
    }
    if (op === 'key') {
      const k = IOS_KEYS[String(p.key)]
      if (!k) throw new Error(`key: on iOS, one of ${Object.keys(IOS_KEYS).join(', ')}`)
      await idb(k[0], d.id, k[1])
      return { ok: true }
    }
    const pts = await simPoints(d.id) // taps go by the screen in points
    const at = (x: unknown, y: unknown) => [String(Math.round(frac(x, 'x') * pts.width)), String(Math.round(frac(y, 'y') * pts.height))]
    if (op === 'tap') await idb('tap', d.id, ...at(p.x, p.y))
    else await idb('swipe', d.id, ...at(p.x, p.y), ...at(p.x2, p.y2))
    return { ok: true }
  }
  if (op === 'type') {
    for (const words of p.text ? droidTexts(p.text) : []) await adb(d.id, ['shell', 'input', 'text', words]) // shared/types.ts: a literal %s in calls of its own
    return { ok: true }
  }
  if (op === 'key') {
    const k = DROID_KEYS[String(p.key)]
    if (!k) throw new Error(`key: one of ${Object.keys(DROID_KEYS).join(', ')}`)
    await adb(d.id, ['shell', 'input', 'keyevent', k])
    return { ok: true }
  }
  const px = droidPx.get(d.key)
  if (!px) throw new Error('no frame of it yet: its size comes with one')
  const at = (x: unknown, y: unknown) => [String(Math.round(frac(x, 'x') * (px.width - 1))), String(Math.round(frac(y, 'y') * (px.height - 1)))]
  await adb(d.id, ['shell', 'input', ...(op === 'tap' ? ['tap', ...at(p.x, p.y)] : ['swipe', ...at(p.x, p.y), ...at(p.x2, p.y2), '300'])])
  return { ok: true }
}
