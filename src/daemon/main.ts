// The terminal host: owns PTYs, state and scans; outlives the app. Reached over 127.0.0.1 only:
// POST /rpc (Authorization: Bearer <token>) and a WebSocket at /ws?token=<token>. The token lives in
// <data>/daemon.json (0600); a browser page can't read it, and an Origin that isn't ours is refused anyway.
import { ART_PICK } from '../shared/artPick.ts'
import './starterEnv.ts' // first: the starter's git and npm variables gone before any module reads process.env
import { earlyHost } from './ptyEarly.ts' // second: the pty host starting beside the daemon's other modules as they load
import { execFileSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { chmodSync, closeSync, existsSync, fstatSync, linkSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync, writeSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { Socket } from 'node:net'
import { dirname, extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { WebSocketServer } from 'ws'
import { chatImport, chatList } from './chats.ts'
import { aiHooks, aiResume, tgRpcs, askExplain, promptBlame, speakSum, reviewSteps, promptQuestions, promptImprove, agentChat, aiAnswer, aiCredits, aiUsage, aiAsk, aiHelp, aiOpenApp, aiShot, aiChatRm, aiChats, aiContinue, aiEndpointKey, aiEndpointTest, aiForget, aiImage, aiKey, aiNew, aiOpen, aiPermission, aiQuestion, aiState, aiStop, aiTick, aiUnqueue, studioChatRm, studioChats, voiceModels, voiceSuggest, voiceText, voiceWords } from './ai.ts'
import { planChat } from '../shared/plans.ts'
import { readCapped, readJson, rotateLog, writeAtomic } from '../shared/conn.ts'
import { envAllowOf, envSplit } from '../shared/env.ts'
import * as clientLogMod from './clientLog.ts'
import { HostPty, ptyClose, ptyEarly, ptyGone, ptyOn, ptySent } from './ptyHost.ts'
import { aiTotals, API, HIDDEN, isAgent, isHiddenEvent, MASK, masked, maskSettings, neverAsks, onlyProjects, type Project, recorded, type Settings, type Tab, type View, type Workspace, unmasked } from '../shared/types.ts'
import { manifestOf } from '../shared/pwa.ts'
import { CAPS, oldName } from '../shared/caps.ts'
import { VERSION } from '../shared/version.ts'
import { meme } from './fun.ts'
import { getPublic } from './netAddr.ts'
import { type Sent, viewDiff } from '../shared/viewPatch.ts'
import { artBlocked, artCsp, artHostOk } from '../shared/artHosts.ts'
import * as core from './core.ts'
import { folderMove } from './folderMove.ts'
import { outFetch, outProxyOk } from './outProxy.ts'
import { unanswered, unansweredHeard, unansweredTick } from './unanswered.ts'
import * as agentCliMod from './agentCli.ts'
import * as uninstallMod from './uninstall.ts'
import * as screensMod from './screens.ts'
import * as backupMod from './dataBackup.ts'
import * as gitTidyMod from './gitTidy.ts'
import * as baseSyncMod from './baseSync.ts'
import * as askStreak from './askStreak.ts'
import { signIn } from './signin.ts'
import { mcpAuthTick, mcpSignIn } from './mcpAuth.ts'
import { mcpShareHttp, mcpShareLogs, mcpShareStop } from './mcpShare.ts'
import * as shipMod from './ship.ts'
import * as archiveMod from './archive.ts'
import { dir, inRig } from './dir.ts'
import { clockSet } from '../shared/clock.ts'
import { safeCrash, safeLeave, safeOn, safeStart, safeStop } from './safe.ts'
import * as scheduleMod from './schedule.ts'
import * as hostsMod from './hosts.ts'
import * as prMod from './pr.ts'
import * as filesMod from './files.ts'
import * as remoteMod from './remote.ts'
import * as e2e from './e2e.ts'
import { pinDecide, type Pins, pinPrint } from '../shared/pins.ts'
import { activity, activityList, clip80 } from './remoteLog.ts'
import { agentDid, agentLogOf } from './agentLog.ts'
import { agentCalls, toolCount, toolDaysSave } from './toolDays.ts'
import { CONFIRM, confirmKnown, confirmOf, type ConfirmWhat, TICKET_MS } from '../shared/confirm.ts'
import * as resourcesMod from './resources.ts'
import * as artifactsMod from './artifacts.ts'
import * as canvasMod from './canvas.ts'
import * as metersMod from './meters.ts'
import { hostScan, usageScan, usageScanStop } from './usageScan.ts'
import * as phoneMod from './phone.ts'
import * as tgMod from './telegram.ts'
import { subOk } from './push.ts'
import { policy, policyTick } from './policy.ts'
import * as ticks from './ticks.ts'
import { hookAdd, hookExpose, hookList, hookRm, hookSecret, hookStop, inboundStart } from './inbound.ts'
import { ticketTick } from './tickets.ts'
import { agentCommands, refreshSkills, skills, skillSet } from './skill.ts'
import { accountAdd, accountRm, accountSet, accountViews, agentModels, quotaSourceRm, quotaSourceSet, quotaToken, usageWho } from './accounts.ts'
import { quotaUsage, usage, withForecast } from './usage.ts'
import { chatWithApps, mcpAppCall, mcpPage } from './mcpApps.ts'
import { planEdit, planFile, planFileRm, planGet, planList, planNew, planPage, planRm, planSave, planUndo, planUpload, planWrite } from './plans.ts'
import { noteFile, noteGet, noteList, noteNew, noteRestore, noteRm, noteSave, noteTrashTidy, noteUpload, todoListGet, todoListSave } from './notes.ts'
import { checkAgain, checkStop, checkTidy, goalClear, goalSet, proofShot } from './verify.ts'
import { contextExcise } from './excise.ts'
import { reviewDiff, reviewMark, longStop, longTurnTick, sideAsk, sideNew, sideState, tabHandover, turnDiff, turnFork, turnList, turnRewind, turnsDrop, turnsKept, turnsTidy, turnUndo } from './turns.ts' // turnStarts, turnEnds: each turn's changes, the next prompt
import { alertAnswer, alertMacOnly, alertShow, alertsLoad, alertsSeen, noticesTo } from './alerts.ts'
import { capRaises, capTick } from './cap.ts'
import { suggest, suggestAnswer } from './suggest.ts'
import { kcWarm, keychainOn, setHeadless, setWrapper, wrapping } from './keychain.ts'
import { envNames, envPreWrap } from './envKeys.ts'
import { elicitAnswer } from './elicit.ts'
import { wsTools } from './wsTools.ts'
import { gatedBrowse, gateLog } from './browserGate.ts'
import { scriptLogs } from './scriptLogs.ts'
import { secretAsk, secretForget, secretGive, secretKeep, secretsTidy } from './secrets.ts'
import { flowAnswer, flowEvent, flowTest, flowForget, flowGet, flowHistory, flowList, flowPause, flowRestore, flowResume, flowRevert, flowRm, flowSave, flowStart, flowStop, flowHold, flowFirst, flowStopAll, flowTick, flowTrash, flowTrashTidy, flowTrust, flowTrustDiff, flowWaitEnd, flowExport, flowImport, flowImportSave } from './workflow.ts'
import { eventsWait, factsTick, scanWidgets, stopAgents, widgetRemix, widgetRestore, widgetTrash, widgetTrashTidy, widgetSlug, widgetUndo, widgetAction, widgetEvent, widgetGrantRm, widgetPush, widgetStreamStop, widgetAsks, widgetPermission, widgetToolAnswer, answered, widgetToolCall, widgetTools, widgetCheck, widgetDev, widgetFileSave, widgetFiles, urlKeyOk, widgetMock, widgetNew, widgetFromTerm, widgetPage, widgetReload, widgetRender, widgetRm, widgetRun, widgetRuns, widgetAnnotations, widgetStore, widgetTerm, termStop, widgetSet, widgetsStop, widgetTick, widgetWhat, widgetWrite, widgetFull, widgetLogs, widgetLog, widgetLogClear, widgetEmit, widgetEvents } from './widgets.ts'
import { memoryCompact, memoryCompactLog, memoryTick } from './memory.ts'
import { device, sim, simSweep } from './device.ts'
import { agentContext, agentContextOpen, mcpImport } from './sees.ts'
import { SAVE_MS, saveWrites } from './stateSave.ts'
import { stackMove, stackNew, wsRestack } from './stack.ts'
import { wsFlowDraft } from './flowDraft.ts'
import { trashKeep, untrash, wsTrashList, wsTrashRestore, wsTrashRm, wsTrashTidy } from './wsTrash.ts'
import { AGENT_NO, AGENT_OK, AGENT_OWN, AGENT_SETTINGS_OK, CLIENT_READ, CLIENT_SCOPE, CLIENT_WS, clientMethod, REMOTE_KEYS, REMOTE_NO, REMOTE_OK, TELEGRAM_OK } from './gates.ts'
import * as clientsMod from './clients.ts'
clockSet(inRig()) // a test's daemon: LAKI_NOW, its clock (shared/clock.ts), before any tick reads it
// settingsSet and projectSet in the order they came: one waiting on its secrets' wrap (envPreWrap, the app's window: 3 s
// at most) holds the next, so an older save never lands over a newer one (Settings sends them all)
let setTurn: Promise<unknown> = Promise.resolve()
const inTurn = <T>(f: () => Promise<T>) => {
  const r = setTurn.then(f)
  setTurn = r.catch(() => {})
  return r
}

// a daemon a tab started (its laki CLI) is no tab's: what it runs (a widget's laki new, Laki AI's agents) comes from no workspace
delete process.env.LAKI_WORKSPACE
delete process.env.LAKI_TAB
delete process.env.LAKI_TAB_TOKEN_FILE // S13: Laki AI's codex's laki mcp's
delete process.env.LAKI_TAB_TOKEN // S12: nor that tab's: what the daemon starts (Laki AI's laki mcp, the pty host) would call as its agent
delete process.env.LAKI_APP_TOKEN // S1: nor the app's (a test's CLI has it), whatever this daemon's starter had
delete process.env.LAKI_CLIENT_TOKEN // T1: nor a trusted client's (a CLI it ran started this daemon): never in an agent's or a shell's env
delete process.env.LAKI_CLIENT_TOKEN_FILE
const appPipe = process.env.LAKI_APP_PIPE === '3' // S1: the app (or the test rig) reads the app's token on fd 3
delete process.env.LAKI_APP_PIPE
mkdirSync(dir, { recursive: true, mode: 0o700 })
chmodSync(dir, 0o700) // state, queued messages and agents' answers live here

// ---------- single instance: a lock file with our pid. It's hard-linked from a file already holding the
// pid, so no one ever reads it empty and takes a starting daemon's lock for a stale one. A stale one (its pid dead, or
// another program's) is renamed aside, not removed: of starters that found it at once, one moves it and the others find
// it gone; one that moved a lock other than the one it judged (another starter's, made meanwhile) puts it back. Before
// that, a daemon whose daemon.json port still answers /rpc's ping is live whatever the lock's pid says (one reused, a
// pid from another namespace): refused. Replacing a stale lock is one starter at a time (lockDir: mkdir is atomic; one
// left by a starter that died is taken after LOCK_DIR_STALE), so a put-back never meets a third starter's lock
const lockPath = join(dir, 'daemon.lock')
const lockDir = `${lockPath}.d`
const LOCK_DIR_STALE = 10e3
// a live process running the daemon (node …/daemon/main.ts, Electron-as-node …/daemon.js, or `laki daemon`)
function isDaemon(pid: number) {
  try {
    return /daemon(\.js|\/main\.ts)|\sdaemon\s*$/m.test(execFileSync('ps', ['-p', String(pid), '-o', 'command='], { encoding: 'utf8' }))
  } catch {
    return false
  }
}

// the lock as it is now: its pid and its file (inode) together, read through one descriptor; a link to nothing: no ino;
// none: gone
function lockNow(): { pid: number; ino?: number } | undefined {
  let fd: number | undefined
  try {
    fd = openSync(lockPath, 'r')
    return { ino: fstatSync(fd).ino, pid: Number(readFileSync(fd, 'utf8').trim()) || 0 }
  } catch {
    return lstatSync(lockPath, { throwIfNoEntry: false }) ? { pid: 0 } : undefined
  } finally {
    if (fd !== undefined) closeSync(fd)
  }
}
// daemon.json's port answers a ping with its token: a daemon runs there
async function answering(): Promise<boolean> {
  try {
    const { port, token } = JSON.parse(readFileSync(join(dir, 'daemon.json'), 'utf8')) as { port: number; token: string }
    const r = await fetch(`http://127.0.0.1:${port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ method: 'ping', params: {} }), signal: AbortSignal.timeout(1500) })
    return (await r.json())?.result === 'pong'
  } catch {
    return false
  }
}
async function takeLock(): Promise<boolean> {
  const tmp = `${lockPath}.${process.pid}`
  const aside = `${lockPath}.stale.${process.pid}`
  writeFileSync(tmp, String(process.pid))
  try {
    for (let i = 0; i < 50; i++) {
      try {
        linkSync(tmp, lockPath)
        return true
      } catch {}
      const was = lockNow()
      if (!was) continue // gone meanwhile (another starter set it aside): try again
      if (was.pid && was.pid !== process.pid && isDaemon(was.pid)) return false
      if (await answering()) return false
      try {
        mkdirSync(lockDir) // one starter replaces it at a time
      } catch {
        if (Date.now() - (statSync(lockDir, { throwIfNoEntry: false })?.mtimeMs ?? Date.now()) > LOCK_DIR_STALE) rmSync(lockDir, { recursive: true, force: true }) // its starter died in there
        await new Promise(r => setTimeout(r, 50))
        continue // another starter is at it: try again, and read what it made
      }
      try {
        if (lockNow()?.ino !== was.ino) continue // changed meanwhile: judged again
        renameSync(lockPath, aside) // stale: dead, or its pid now belongs to another program
        if (was.ino !== undefined && statSync(aside, { throwIfNoEntry: false })?.ino !== was.ino)
          try {
            linkSync(aside, lockPath) // not the one judged stale: back
          } catch {}
        rmSync(aside, { force: true })
      } catch {
        // moved meanwhile: try again
      } finally {
        rmSync(lockDir, { recursive: true, force: true })
      }
    }
    return false
  } finally {
    rmSync(tmp, { force: true })
    rmSync(aside, { force: true })
  }
}
if (!(await takeLock())) {
  console.log('laki daemon already running')
  process.exit(0)
}
safeStart() // safe mode after three young deaths in a row (safe.ts)
outFetch() // Settings' Outbound proxy: the daemon's fetch through it while one is set (outProxy.ts)

const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a)

core.adoptLoginPath(!!process.env.LAKI_FROM_APP) // the app's: its login shell's PATH; any: the agents' aliases there
// the Keychain's values read together, not one sync spawn each as the state loads; the state only parsed here (readJson
// would set an unreadable one aside before core.load's own handling of it)
if (keychainOn()) await kcWarm([...envNames((() => { try { return JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8')) } catch {} })()), 'openrouter', 'endpoint', 'widget-secrets', 'telegram'])
core.load()
alertsLoad() // the notices kept, and what waited as the last daemon went (alerts.ts)
policyTick() // a managed policy: before any tab starts again (spawnTab checks it), then every 5 minutes
core.writeHooks()
ptyEarly(earlyHost)
await core.ptyAdopt() // R6: terminals that outlived the last daemon (settings.ptyHost), before the rest start again
await core.netProxyUp().catch((e: Error) => log(`wrapper sandbox's network proxy: ${e.message}`)) // its port and passwords: a kept terminal's go on
core.restoreAll()
flowResume() // workflow runs back at their blocks (safe mode: once you leave it, flowTick's)
scanWidgets()
try {
  refreshSkills()
  core.cliRefresh()
} catch (e) {
  log(`skills: ${(e as Error).message}`)
}

const token = randomBytes(32).toString('hex')
// S1: the app's own: the user's. Never on disk: the app that starts this daemon reads it on fd 3 (LAKI_APP_PIPE), an
// app that finds it running asks for it (appPair: its process checked), and its window gets it from main (conn IPC)
const appToken = randomBytes(32).toString('hex')
// Browsers always send Origin on a WebSocket; node clients (CLI, hooks, Electron main) send none.
// app://laki: the built app's pages (S9: main serves out/renderer on it; file:// pages are any file's on the disk).
// LAKI_DEV_ORIGIN: a dev renderer's, on this Mac only (launchctl setenv reaches a daemon the CLI starts too)
const origins = new Set(['app://laki', ...(process.env.LAKI_DEV_ORIGIN?.split(',').filter(o => /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(o)) ?? [])])
// remote access (core.ts) adds its page's origin and its own token while it runs
const originOk = (o: string | undefined) => o === undefined || origins.has(o) || (!!o && o === remoteMod.remoteOrigin())
const { same } = remoteMod
// remote access's token only from its page: a client with no Origin (curl past Cloudflare's sign-in) needs ours
// ponytail: any program of the same user can read daemon.json's token: a Keychain item or a peer check if that matters
// M5: remote access's Origin takes its token only: ours with it would skip the caller check (whoCalls) as a phone's page
const tokenOk = (t: string | null | undefined, o: string | undefined) => !!t && (!!o && o === remoteMod.remoteOrigin() ? remoteMod.accessOk(t) : same(t, token) || same(t, appToken))
const isApp = (t: string | null | undefined, o: string | undefined) => !!t && !(!!o && o === remoteMod.remoteOrigin()) && same(t, appToken)
// the Host a request names: this daemon's own address, or remote access's while it runs. A page on another site whose
// name was pointed at 127.0.0.1 (DNS rebinding) names its own: turned away on every route
let port = 0
// D5: the address the tunnel says a remote request came from (CF-Connecting-IP, Tailscale's login), for the log and the
// Mac's notice only: shown, never decided on (the sealed-call counter's is farWho's)
const ipOf = (req: IncomingMessage) => {
  const h = (k: string) => String(req.headers[k] ?? '').split(',')[0].trim()
  return [h('cf-connecting-ip') || h('x-forwarded-for'), h('tailscale-user-login')].filter(Boolean).join(' ').replace(/[^\w.:@ -]/g, '').slice(0, 80)
}
// S14: the address a failed sealed call counts against (sealedFailed): X-Forwarded-For's last entry, the hop the proxy
// added (Cloudflare and Tailscale serve both append it: its first ones and CF-Connecting-IP behind Tailscale are the
// client's to pick), else CF-Connecting-IP, else the socket's
const farWho = (req: IncomingMessage) => (String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1)!.trim() || String(req.headers['cf-connecting-ip'] ?? '').trim() || req.socket.remoteAddress || '?').slice(0, 80)
const hostOk = (h: string | undefined) => h === `127.0.0.1:${port}` || h === `localhost:${port}` || (!!h && h === (o => o && new URL(o).host)(remoteMod.remoteOrigin()))

// the app's page, for remote access: the built renderer (out/renderer, next to the built daemon; from source, after a
// build; LAKI_PAGE: that folder instead, as tests do). Its files hold no secrets: the token comes in the link.
const here = dirname(fileURLToPath(import.meta.url))
const pageDir = process.env.LAKI_PAGE || [join(here, '../renderer'), join(here, '../../out/renderer')].find(d => existsSync(join(d, 'assets'))) // built: from source, ../renderer is the dev page
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' }
function page(path: string, res: ServerResponse) {
  let file = ''
  let body: Buffer | undefined
  try {
    file = pageDir ? normalize(join(pageDir, path === '/' ? 'index.html' : decodeURIComponent(path))) : ''
    if (file.startsWith(pageDir + sep)) body = readFileSync(file) // nothing outside it
  } catch {}
  if (!body) {
    res.writeHead(404, { 'content-type': 'text/plain' })
    return res.end(pageDir ? 'not found' : 'no app page here: build it (npm run build)')
  }
  // the page itself never from the cache (a tab brought back, Back): it goes through Cloudflare's sign-in again, and
  // doesn't load without one, its every other request turned away. A build's file with its content's hash in its name
  // (assets/index-B3x_k9aZ.js) never changes: kept a year, never asked again
  const html = extname(file) === '.html'
  const hashed = /^\/assets\/[^/]+-[\w-]{8,}\.[a-z0-9]+$/i.test(path)
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': html ? 'no-store' : hashed ? 'public, max-age=31536000, immutable' : 'no-cache', 'x-content-type-options': 'nosniff' })
  res.end(body)
}

// M4: the remote page as an app (docs/dev/remote.md): its manifest and service worker at a stable address only
// (remoteMod.pwaOn: an installed app keeps its origin), its icons while remote access runs; 404 otherwise. The Laki
// theme's colors
const PWA_ICONS = new Set(['/icon-192.png', '/icon-512.png', '/apple-touch-icon.png'])
export const PWA = new Set([...PWA_ICONS, '/manifest.webmanifest', '/sw.js'])
const MANIFEST = JSON.stringify(manifestOf()) // shared/pwa.ts: with its shortcuts (#new, #needs, #last)
// the service worker: the static shell only (/assets/, the icons: network first, the cache when it fails), never the
// API, the socket, /pin, /push, /tap or the page itself (no-store: it goes through the sign-in); a navigation with no
// network (or a tunnel's 5xx: the Mac unreachable) gets the offline page. A push sets the icon's badge (its badge: nextStep.ts badgeOf) as it shows; a notification's action posts its tap to /tap; a click elsewhere opens the app.
// Versioned by the page's build, so an update's assets replace the old ones
const OFFLINE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Laki: offline</title><style>html{-webkit-text-size-adjust:100%;text-size-adjust:100%}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#171412;color:#ece6df;font:16px -apple-system,system-ui,sans-serif;text-align:center}p{color:#a39a90;max-width:20em;margin:8px auto 20px}button{font:inherit;padding:10px 18px;border-radius:10px;border:0;background:#ff7a45;color:#1a0f08}</style><main><h1>Offline: your Mac is not reachable</h1><p>Laki runs on your Mac. Wake it, check its connection and that remote access is on, then try again.</p><button onclick="location.reload()">Try again</button></main>`
// #P1: the page itself came changed on the way (pinned, its hash differs): this instead, nothing of it run
const CHANGED = OFFLINE.replace(/<title>.*<\/title>/, '<title>Laki: changed on the way</title>').replace(/<main>.*<\/main>/, "<main><h1>Stop: this page was changed on the way</h1><p>It isn't what your Mac serves: something between them (the tunnel's provider) changed it. Close this page, and use remote access again only once you know why.</p></main>")
const swJs = () => `const CACHE = 'laki-shell-${(() => { try { return statSync(join(pageDir ?? '', 'index.html')).mtimeMs } catch { return 0 } })()}'
const SHELL = ['/icon-192.png', '/icon-512.png', '/apple-touch-icon.png']
const OFFLINE = ${JSON.stringify(OFFLINE)}
const CHANGED = ${JSON.stringify(CHANGED)}
// #P1 (pins.ts in shared): the daemon's list of the page's files, given in its sealed socket; LIST holds it and the cache
// that has its files (laki-pin-<n>), the one switch point of a swap
const META = 'laki-pins'
const LIST = '/.laki-pins'
const decide = (${pinDecide.toString()})
let pins
const pinsRead = () => (pins !== undefined ? Promise.resolve(pins) : caches.open(META).then(c => c.match(LIST)).then(r => (r ? r.json() : null)).then(p => (pins = p), () => (pins = null)))
const hashOf = buf => crypto.subtle.digest('SHA-256', buf).then(d => btoa(String.fromCharCode(...new Uint8Array(d))))
const tell = m => self.clients.matchAll({ includeUncontrolled: true }).then(cs => cs.forEach(c => c.postMessage(m)))
let taking = Promise.resolve() // one take at a time: two pages' at once would leave a cache behind
const pinsTakeOne = next => (taking = taking.then(() => pinsTake(next), () => pinsTake(next)))
async function pinsTake(next) {
  const old = await pinsRead()
  if (old && old.v === next.v) return { swap: true, bad: [], same: true }
  const was = old ? await caches.open(old.cache) : undefined
  const had = was ? (await was.keys()).map(r => new URL(r.url).pathname) : []
  const want = {}
  for (const p of new Set(['/', ...had])) if (next.files[p]) want[p] = next.files[p] // what it had (and the page): the rest checked as it's asked for
  const got = {}
  const bodies = {}
  const paths = Object.keys(want)
  for (let i = 0; i < paths.length; i += 6)
    await Promise.all(paths.slice(i, i + 6).map(async p => {
      let r = was && old.files[p] === want[p] ? await was.match(p) : undefined
      if (!r) r = await fetch(p, { cache: 'no-store', credentials: 'same-origin', redirect: 'error' }).catch(() => undefined)
      if (!r || !r.ok) return
      const buf = await r.arrayBuffer()
      got[p] = await hashOf(buf)
      bodies[p] = new Response(buf, { headers: { 'content-type': r.headers.get('content-type') || 'application/octet-stream' } })
    }))
  const d = decide(want, got)
  if (!d.swap) return d
  const name = 'laki-pin-' + Date.now()
  const c = await caches.open(name)
  for (const p of paths) await c.put(p, bodies[p])
  pins = { v: next.v, files: next.files, cache: name }
  await (await caches.open(META)).put(LIST, new Response(JSON.stringify(pins), { headers: { 'content-type': 'application/json' } }))
  if (old) await caches.delete(old.cache)
  return { ...d, replaced: !!old }
}
// a pinned path: its cached copy; one not cached yet only once the network's matches (cached then); a mismatch told
async function pinned(r, path) {
  const p = await pinsRead()
  if (!p || !p.files[path]) return undefined
  const c = await caches.open(p.cache)
  const hit = await c.match(path)
  if (hit) return hit
  const res = await fetch(r, path === '/' ? { cache: 'no-store' } : {}).catch(() => undefined)
  if (!res) return Response.error() // a listed one is never served unchecked
  if (!res.ok) return res
  const buf = await res.clone().arrayBuffer()
  if ((await hashOf(buf)) !== p.files[path]) return tell({ pinBad: [path] }), Response.error()
  await c.put(path, res.clone())
  return res
}
// the page (/ only): what the network answered checked against the list, then the kept copy in its place
async function pinnedPage(res) {
  const p = await pinsRead()
  if (!p || !p.files['/']) return res
  const c = await caches.open(p.cache)
  let kept = await c.match('/')
  if (!kept) {
    const buf = await res.arrayBuffer()
    if ((await hashOf(buf)) !== p.files['/']) return tell({ pinBad: ['/'] }), new Response(CHANGED, { status: 409, headers: { 'content-type': 'text/html; charset=utf-8' } })
    kept = new Response(buf, { headers: { 'content-type': 'text/html; charset=utf-8' } })
    await c.put('/', kept.clone())
  }
  return new Response(kept.body, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } })
}
self.addEventListener('message', e => {
  const next = e.data && e.data.pins
  if (!next || typeof next.v !== 'string' || !next.files || typeof next.files !== 'object') return
  const port = e.ports && e.ports[0]
  e.waitUntil(pinsTakeOne(next).then(d => port && port.postMessage(d), x => port && port.postMessage({ swap: false, bad: [], error: String(x) })))
})
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && !k.startsWith('laki-pin')).map(k => caches.delete(k)))).then(() => self.clients.claim())))
self.addEventListener('fetch', e => {
  const r = e.request
  const u = new URL(r.url)
  if (r.method !== 'GET' || u.origin !== location.origin) return
  const off = () => new Response(OFFLINE, { headers: { 'content-type': 'text/html; charset=utf-8' } })
  // a navigation: the network's answer first (a sign-in's redirect, the tunnel's 5xx: the Mac unreachable); the page
  // itself (/), pinned: the kept index.html in place of what came. Any other address (an artifact's page) as it came
  if (r.mode === 'navigate') return e.respondWith(fetch(r).then(res => (res.status >= 500 ? off() : u.pathname === '/' && res.ok && res.type === 'basic' ? pinnedPage(res) : res), off))
  if (!u.pathname.startsWith('/assets/') && !SHELL.includes(u.pathname)) return
  e.respondWith(pinned(r, u.pathname).then(x => x || fetch(r).then(res => {
    if (res.ok && res.type === 'basic' && !res.redirected) { const c = res.clone(); caches.open(CACHE).then(x => x.put(r, c)) }
    return res
  }).catch(() => caches.match(r).then(x => x || Response.error()))))
})
self.addEventListener('push', e => {
  let d = {}
  try { d = e.data ? e.data.json() : {} } catch {}
  const n = navigator.setAppBadge && typeof d.badge === 'number' ? (d.badge > 0 ? navigator.setAppBadge(d.badge) : navigator.clearAppBadge()).catch(() => {}) : undefined // the icon's count: what waits for you
  e.waitUntil(Promise.all([self.registration.showNotification(d.title || 'Laki', { body: d.body || '', tag: d.tag, renotify: !!d.tag, icon: '/icon-192.png', data: d, actions: (d.actions || []).map(a => ({ action: a.tap, title: a.title })) }), n]))
})
self.addEventListener('notificationclick', e => {
  e.notification.close()
  if (e.action) return e.waitUntil(fetch('/tap', { method: 'POST', body: e.action, credentials: 'same-origin' }))
  const u = e.notification.data && e.notification.data.url // D4: remote access's link
  if (typeof u === 'string' && u.startsWith('https://')) return e.waitUntil(clients.openWindow(u))
  e.waitUntil(clients.matchAll({ type: 'window' }).then(l => (l[0] ? l[0].focus() : clients.openWindow('/'))))
})
`
// #P1: the remote page's files and their SHA-256 (shared/pins.ts): / (index.html), assets/, the icons, the manifest and
// sw.js as served; again once the page's build changes (index.html's mtime: an update while this daemon runs)
let pinsMemo: { at: number; pins: Pins } | undefined
remoteMod.pagePrint.fn = () => pinPrint(pinsNow()?.files['/'])
export function pinsNow(): Pins | undefined {
  if (!pageDir) return undefined
  let at = 0
  try {
    at = statSync(join(pageDir, 'index.html')).mtimeMs
  } catch {
    return undefined
  }
  if (pinsMemo?.at === at) return pinsMemo.pins
  const h = (b: Buffer | string) => createHash('sha256').update(b).digest('base64')
  const files: Record<string, string> = { '/': h(readFileSync(join(pageDir, 'index.html'))), '/sw.js': h(swJs()), '/manifest.webmanifest': h(MANIFEST) }
  const walk = (d: string, rel: string) => {
    for (const f of readdirSync(d, { withFileTypes: true })) f.isDirectory() ? walk(join(d, f.name), `${rel}${f.name}/`) : f.isFile() && (files[`${rel}${f.name}`] = h(readFileSync(join(d, f.name))))
  }
  if (existsSync(join(pageDir, 'assets'))) walk(join(pageDir, 'assets'), '/assets/')
  for (const p of PWA_ICONS) if (existsSync(join(pageDir, p))) files[p] = h(readFileSync(join(pageDir, p)))
  pinsMemo = { at, pins: { v: h(JSON.stringify(Object.entries(files).sort())), files } }
  return pinsMemo.pins
}
// #P1: a device's worker found a page file that isn't the one this Mac serves (pinned, its hash differs): the tunnel
// changed it on the way. A notice with Stop remote access, once an hour
let pinBadAt = 0
function pinBad(device: string, bad: unknown) {
  const paths = (Array.isArray(bad) ? bad : []).filter((p): p is string => typeof p === 'string').map(p => p.slice(0, 120)).slice(0, 5)
  log(`remote access: device ${device}'s page found ${paths.join(', ') || 'a file'} changed on the way`)
  if (Date.now() - pinBadAt < 3_600_000) return
  pinBadAt = Date.now()
  void Promise.resolve(alertShow({ title: "Remote access: the page was changed on the way", text: `A paired device got ${paths.join(', ') || 'a page file'} different from what this Mac serves: the tunnel's provider (or something between) may be altering it. The device refused it.`, choices: ['Stop remote access', 'Keep it on'] }, 'notice', 'Laki', undefined, ['Stop remote access']))
    .then(a => (a as { choice?: string }).choice === 'Stop remote access' && remoteMod.remoteStop())
    .catch(() => {})
}
function pwaPage(path: string, res: ServerResponse) {
  const no = () => (res.writeHead(404, { 'content-type': 'text/plain' }), res.end('not found'))
  if (PWA_ICONS.has(path)) return remoteMod.remoteOn() ? page(path, res) : no()
  if (!remoteMod.pwaOn()) return no()
  res.writeHead(200, path === '/sw.js' ? { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-cache', 'service-worker-allowed': '/' } : { 'content-type': 'application/manifest+json', 'cache-control': 'no-cache' })
  res.end(path === '/sw.js' ? swJs() : MANIFEST)
}

// GET /artifact/<key>/<ws>/<path>: a file of a workspace's Artifacts for the app's viewer (an HTML report, its CSS,
// scripts and pictures beside it: the key is in the path, so its relative links carry it). Sandboxed, an origin of its
// own: it reads nothing of the daemon's or other files. S18: scripts, styles and fonts from three CDNs (Chart.js and the
// like), pictures and media only from its folder, any other host once the user allows it (shared/artHosts.ts artCsp: for
// this report, artifactAllow, in memory; always, settings.artifactHosts), so an agent's page can't put what it knows in
// a picture's or a script's URL to a host of its choosing; artifactHosts tells the viewer what it blocked. fetch and
// XHR only to its own folder here (connect-src by path), so a report reads the JSON beside it, never the workspace's
// other artifacts. ponytail: 50 MB a file
const ART_TYPES: Record<string, string> = { ...TYPES, '.htm': 'text/html; charset=utf-8', '.mjs': 'text/javascript', '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.csv': 'text/plain; charset=utf-8', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.woff': 'font/woff', '.ttf': 'font/ttf', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.pdf': 'application/pdf' }
// L7: an extension's https picture for the app window, whose CSP takes none from elsewhere (GitHub's avatars aside):
// fetched here, https all the way, an image's type only, 10 MB at most; the key the view gives (imgKey). An SVG is a
// picture in an <img> (no scripts); opened on its own, its CSP runs none either
const IMG = /^image\/(png|jpe?g|gif|webp|avif|svg\+xml|x-icon|vnd\.microsoft\.icon)\b/i
// an https address on the internet, by its name: no IP literal of this Mac or a private network, no localhost (the
// picture proxy then checks what the name resolves to: netAddr.ts)
const PRIVATE_HOST = /^(localhost|.*\.localhost|.*\.local|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|169\.254\.|0\.|\[)/i
const webOk = (u: string) => URL.canParse(u) && (x => x.protocol === 'https:' && !PRIVATE_HOST.test(x.hostname))(new URL(u))
// S5: Send test's address: on the internet (webOk), or this Mac's own relay (webhookUrl's http exception); a Test never
// reaches your network's (a router's page, a NAS) with Laki's request. A bad URL: webhookUrl's own words
const webhookOk = (u: unknown) => {
  if (typeof u !== 'string' || !URL.canParse(u.trim())) return
  const x = new URL(u.trim())
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(x.hostname) && x.protocol === 'https:' && PRIVATE_HOST.test(x.hostname)) throw new Error("the webhook's address must be on the internet (or this Mac's own relay)")
}
async function imgPage(q: URLSearchParams, res: ServerResponse) {
  const no = (code: number, text: string) => (res.writeHead(code, { 'content-type': 'text/plain' }), res.end(text))
  if (!urlKeyOk(q.get('k') ?? '', 'img')) return no(401, 'bad key')
  const u = q.get('u') ?? ''
  if (!webOk(u)) return no(400, 'an https picture only')
  try {
    // redirects one at a time, each https and not this Mac's or the LAN's, by name and by address, each fetched at the
    // address checked (a picture's link can't make the daemon ask them, nor a name that resolves to one: netAddr.ts)
    let r: IncomingMessage | undefined
    const signal = AbortSignal.timeout(15000)
    for (let at = u, n = 0; n < 5; n++) {
      try {
        r = await getPublic(at, signal, { accept: 'image/*' })
      } catch (e) {
        if (/isn't on the internet/.test(String((e as Error).message))) return no(400, 'an https picture on the internet only')
        throw e
      }
      const code = r.statusCode ?? 0
      const to = code >= 300 && code < 400 && r.headers.location
      if (!to) break
      r.resume()
      at = new URL(to, at).href
      if (!webOk(at)) return no(502, 'not a picture')
      r = undefined
    }
    const type = r?.headers['content-type'] ?? ''
    const code = r?.statusCode ?? 0
    if (!r || code < 200 || code > 299 || !IMG.test(type)) return r?.resume(), no(502, 'not a picture')
    if (Number(r.headers['content-length']) > 10 << 20) return r.resume(), no(413, 'over 10 MB')
    const { buf: body, cut } = await readCapped({ body: r }, 10 << 20)
    if (cut) return r.destroy(), no(413, 'over 10 MB')
    res.writeHead(200, { 'content-type': type, 'content-security-policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'", 'cache-control': 'private, max-age=3600', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' })
    res.end(body)
  } catch {
    no(502, 'not reached')
  }
}

// GET /worktree/<key>/<ws>/<path>: the same for a file of the workspace's worktree (View as page: a changed HTML file,
// its relative CSS, scripts and pictures), under a key of its own. No connect-src at all: a page at the worktree's root
// would have the whole of it as "its own folder", so its scripts fetch nothing (what it loads by a tag still loads), and
// no CORS for its JSON (a JSON module would read any of the worktree's). Only at this Mac's own address: never through
// remote access's tunnel, where the key in the path is all that would guard the source
const artAllowed = new Map<string, string[]>() // a report's hosts allowed for it (Allow for this report), by artKeyOf; ponytail: until the daemon restarts, 500 at most
const artKeyOf = (wt: boolean, ws: string, path: string) => `${wt ? 'worktree' : 'artifact'}\0${ws}\0${path}`
const artHostsFor = (key: string) => [...new Set([...(core.state.settings?.artifactHosts ?? []).filter(artHostOk), ...(artAllowed.get(key) ?? [])])]
// what a report's page loads that its CSP blocks (the viewer's bar), and the hosts it has now
function artifactHosts(p: { ws?: unknown; path?: unknown; wt?: unknown }) {
  const [ws, path, wt] = [String(p?.ws ?? ''), String(p?.path ?? ''), p?.wt === true]
  const allowed = artHostsFor(artKeyOf(wt, ws, path))
  if (!/\.html?$/i.test(path)) return { blocked: [], allowed }
  const file = wt ? filesMod.worktreeFile(ws, path) : filesMod.artifactFile(ws, path)
  if (statSync(file).size > 50 << 20) return { blocked: [], allowed }
  return { blocked: artBlocked(readFileSync(file, 'utf8'), allowed), allowed }
}
// Allow for this report: these hosts in its page's CSP from now on (the viewer loads it again)
function artifactAllow(p: { ws?: unknown; path?: unknown; wt?: unknown; hosts?: unknown }) {
  const hosts = Array.isArray(p?.hosts) ? p.hosts : []
  if (!hosts.length || hosts.length > 50 || !hosts.every(artHostOk)) throw new Error('hosts: names on the internet (cdn.example.com), 50 at most')
  const key = artKeyOf(p?.wt === true, String(p?.ws ?? ''), String(p?.path ?? ''))
  if (!artAllowed.has(key) && artAllowed.size >= 500) artAllowed.delete(artAllowed.keys().next().value!)
  artAllowed.set(key, [...new Set([...(artAllowed.get(key) ?? []), ...hosts.map(h => h.toLowerCase())])])
  return { allowed: artHostsFor(key) }
}
// pick: the viewer's Comment mode (#3): an HTML page with the picker added (shared/artPick.ts)
function artifactPage(path: string, origin: string | undefined, host: string | undefined, res: ServerResponse, pick = false) {
  const no = (code: number, text: string) => (res.writeHead(code, { 'content-type': 'text/plain' }), res.end(text))
  const m = /^\/(?:artifact|worktree)\/([0-9a-f]+)\/([\w.-]+)\/(.+)$/.exec(path)
  const wt = path.startsWith('/worktree/')
  if (wt && host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) return no(404, 'not there')
  if (!m || !urlKeyOk(m[1], `${wt ? 'worktree' : 'artifact'}:${m[2]}`)) return no(401, 'bad key') // that workspace's key only
  let body: Buffer
  let file: string
  try {
    file = wt ? filesMod.worktreeFile(m[2], decodeURIComponent(m[3])) : filesMod.artifactFile(m[2], decodeURIComponent(m[3]))
    if (statSync(file).size > 50 << 20) return no(413, 'over 50 MB')
    body = readFileSync(file)
  } catch {
    return no(404, 'not there')
  }
  res.writeHead(200, {
    'content-type': ART_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
    // fetch: its own folder and under it (hostOk checked the host; a raw ; or , in the path can't add a directive), not
    // the rest of the storage folder
    'content-security-policy': (csp => (host && !wt ? `${csp}; connect-src ${host}${path.slice(0, path.lastIndexOf('/') + 1).replace(/[;,\s]/g, encodeURIComponent)}` : csp))(artCsp(artHostsFor(artKeyOf(wt, m[2], decodeURIComponent(m[3]))))),
    'cache-control': 'no-store',
    'referrer-policy': 'no-referrer',
    'x-content-type-options': 'nosniff',
    ...(origin === 'null' && !(wt ? /^(text\/html|application\/json)/ : /^text\/html/).test(ART_TYPES[extname(file).toLowerCase()] ?? '') && { 'access-control-allow-origin': 'null' }), // its page's module scripts and fonts: CORS loads, from its opaque origin (sandboxed: Origin null)
  })
  res.end(pick && /^text\/html/.test(ART_TYPES[extname(file).toLowerCase()] ?? '') ? Buffer.concat([body, Buffer.from(ART_PICK)]) : body)
}

// ---------- the API: same methods over HTTP and WebSocket

// a call's params as the request has them (JSON): each read narrowed where it's used
type Params = Record<string, unknown>
// a call's from (an agent's tab: { ws, tab }), as its request has it
const fromTab = (f: unknown) => (f && typeof f === 'object' && 'tab' in f ? f.tab : undefined)
type Handler = (p: any, c?: core.Conn) => unknown
// a handler's params as its function takes them, and what the daemon adds to every call (an agent's from)
type In<F extends (p: never, ...a: never[]) => unknown> = NonNullable<Parameters<F>[0]> & { from?: unknown }
// T14: satisfies, not a type: each method's own name, params and result stay its own (Api, shared/api.ts)
const api = {
  ping: p => (p.caps ? { pong: true, api: API, caps: CAPS, version: VERSION } : 'pong'), // plain: 'pong', as every CLI's alive() wants; version: A9's laki --version
  state: (p, c) => (v => (c && own.get(c)?.() ? v : masked(v)))((v => (p?.byClient && clientsMod.clientWho(p.byClient)?.projects ? onlyProjects(v, clientsMod.clientWho(p.byClient)!.projects!) : v))(core.agentCaller(p?.from) || p?.byClient ? recorded(core.view()) : core.view())), // T1: a trusted client's too, kept to its projects // S7: an agent's, in Recording mode: no private workspace (whoCalls asks who only then); S3: its secrets only to your own window (own)
  projectAdd: p => core.projectAdd(p.path, !core.agentCaller(p.from)), // an agent's: never out of the archive
  projectClone: p => core.projectClone(p.url, p.into), // U7: yours only (FROM, AGENT_NO)
  projectNew: p => core.projectNew(p.name, p.into), // #10: yours only, as projectClone
  projectRm: async p => (await rmAsk(p, `remove the project ${core.findProject(String(p.id ?? '')).name}`, 'Its workspaces list, notes and settings in Laki go; the folder stays.'), core.projectRm(p.id)),
  projectArchive: p => core.projectArchive({ project: p.project, on: p.on !== false }),
  updateIdle: p => core.updateWhenIdle({ on: p.on, caller: p.caller }),
  agentModels: p => agentModels({ agent: p.agent, preset: p.preset }),
  projectSet: p => inTurn(async () => (p?.config && typeof p.id === 'string' && (await envPreWrap({ projects: [{ id: core.findProject(p.id).id, config: p.config }] })), core.projectSet(p.id, p))), // its secret env values wrapped before its save (envKeys.ts)
  memoryAdd: p => core.memoryAdd({ ...p, tab: p.from?.tab ?? p.tab }), // an agent's (auto-memory), or --mine (yours: agentNo); by: the tab found by its process
  memoryRm: (p: In<typeof core.memoryRm>) => core.memoryRm(p), // an agent's only
  projectFile: p => core.projectFileConfig(p.id),
  projectTrust: (p: In<typeof core.projectTrust>) => core.projectTrust(p),
  branches: async p => (async r => ({ ...r, stray: r.main ? await baseSyncMod.strays(core.findProject(p.project), r.main).catch(() => undefined) : undefined }))(await core.branches(p.project)), // stray: commits only on the local main (#5)
  baseSync: ({ from: _, ...p }) => baseSyncMod.baseSync(p), // #5: New workspace's Sync, and its Undo
  csMachines: (p: In<typeof hostsMod.csMachines>) => hostsMod.csMachines(p),
  wsNew: p => stackNew(p, q => core.wsNew(yours(core.byCaller(q)))), // on: stacked on that workspace's branch (stack.ts)
  flowDraft: (p: In<typeof wsFlowDraft>) => wsFlowDraft(p), // Save as a workflow: a draft from a workspace's run, not saved
  wsRestack: (p: In<typeof wsRestack>) => wsRestack(p), // a stacked one's Move onto <base>, once its parent's PR merged
  stackMove: (p: In<typeof stackMove>) => stackMove(p), // Move stack (n): it and the ones stacked on it, a level at a time
  quickNew: (p: In<typeof core.quickNew>) => core.quickNew(p),
  wsRm: async p => (await wsRmAsk(p), (trashed => core.wsRm(p.id, { dropArtifacts: p.dropArtifacts === true }).then(() => (turnsTidy(), trashed ? { ok: true, trashed } : undefined), e => Promise.resolve(trashed && untrash(String(p.id))).then(() => Promise.reject(e))))(await trashKeep(core.findWs(String(p.id ?? ''))))), // trashKeep (wsTrash.ts): first, its files still there; { trashed }: the toast's Undo; the delete failed: out of the trash again // turnsTidy: its kept turns' refs (F1); dropArtifacts (C5): its artifacts not kept
  wsPeek: p => core.wsPeek(p.id), // what Delete would take with it (the app's question)
  overlapCheck: p => filesMod.overlapCheck(String(p.ws ?? '')).then(cs => (me => (me ? cs.filter(c => !c.ws || c.ws === me || !(w => w && phoneMod.hidden(w))(core.state.workspaces.find(w => w.id === c.ws))) : cs))(core.agentCaller(p.from))), // the workspace menu's Check overlaps: one worktree's now, the radar on or off (an agent's: Recording mode's hidden ones left out)
  wsStat: (p: In<typeof filesMod.wsStat>) => filesMod.wsStat(p), // a row's hover card: its diff's size now
  wsArchive: p => core.wsArchive(p.id, { ifClean: !!p.ifClean || !!core.agentCaller(p.from), force: p.force === true, from: p.from }), // R1: an agent's only with nothing uncommitted; // { held }: a gate said no (force: yours only)
  doctor: () => core.doctor(),
  diagnostics: p => (notAgent(p, 'read the diagnostics (they hold the logs)'), core.diagnostics()), // R6: laki doctor --bundle, Copy diagnostics
  agentContext: p => (notAgent(p, "read what an agent sees (the user's rule files and MCP servers)"), agentContext(p)), // F6: Settings › Agents & profiles' What it sees, Info's
  agentContextOpen: p => (notAgent(p, 'open a rule file in the editor'), agentContextOpen(p)),
  hookTick: p => core.hookTick(p?.now), // tests move the clock
  hooksSeen: () => core.hooksSeen(), // Settings › Agents & profiles: each agent's last hook
  wsFan: p => core.wsFan(yours(core.byCaller(p))),
  // F15: your answer counted toward a rule's suggestion (askStreak.ts): the ask as it was before it's answered
  answer: async p => {
    unansweredHeard(p?.tab) // answered: not a question it moved past (unanswered.ts)
    const t = core.state.tabs.find(x => x.id === p?.tab)
    const perm = t && core.rt.get(t.id)?.perm
    const r = await core.answer(p)
    core.touched(p?.tab, p?.from)
    askStreak.answered(t?.workspace, perm, r.picked)
    return r
  },
  unread: p => core.unread(p.tab),
  seen: p => core.seen(p.tab), // the Needs you list's Seen: its ● cleared, as a look does
  show: p => core.show({ ...p, tab: p.from?.tab ?? p.tab }), // laki show: a card under the caller's own tab (its process's, when it's in one)
  showDone: p => core.showDone(String(p.tab ?? '')), // its ✕
  suggest: (p: In<typeof suggest>) => suggest(p), // #5: laki suggest: an agent's suggested task, a card under its tab (daemon/suggest.ts)
  branchCard: (p: In<typeof prMod.branchCard>) => prMod.branchCard(p), // #8: the Branch changed card's Keep or Switch back
  suggestAnswer: (p: In<typeof suggestAnswer>) => suggestAnswer(p), // its card's Start, Dismiss, and Edit first's workspace made (started): yours
  browse: (p: In<typeof core.browse>) => gatedBrowse(p), // #8: a risky step asks first (browserGate.ts)
  browserGateLog: () => gateLog(), // #8: Settings › Browsers' recent decisions
  timer: (p: In<typeof core.timer>) => core.timer(p),
  browseDone: (p: In<typeof core.browseDone>) => core.browseDone(p),
  wsRestore: p => core.wsRestore(p.id).then(core.wsOut),
  wsFork: p => core.wsFork(p.id),
  tabNew: async ({ caller, from, run: _run, hops: _hops, cwd: _cwd, cwdOf, ...p }) => { // run, hops: a workflow run's (core.Cause), never an RPC's; cwd: only cwdOf's shell's
    const by = core.agentCaller(caller) ?? core.saidFrom(from) // as wsNew's (byCaller)
    // an agent's: no command of its own, but a plain one (an orchestrator's dev server, laki new --tab) once you allow it
    // what addTab would refuse (no such workspace, a preset, a model…): before any question
    const at = core.findWs(String(p.ws ?? ''))
    if (at.archived) throw new Error(`${at.name ?? at.id} is archived: restore it first`)
    const spec = core.tabSpec(at, p)
    await core.modelKnown(spec.preset, spec.kind === 'agent' ? spec.model || spec.pr?.model?.trim() : undefined, at, p.preset)
    const cwd = cwdOf === undefined ? undefined : await core.shellCwd(p.ws, cwdOf)
    if (by && p.cmd?.trim() && (!p.preset || p.preset === 'custom')) await cmdAsk(caller, by, at.id, p.cmd)
    else if (by) core.agentNoCmd(p)
    if (p.prompt) await crossAsk({ ws: p.ws, from: caller }, 'send', null, p.prompt) // a prompt into another workspace: asked, as a send is
    // #7: an agent in a suspended workspace: its Resume first (Docker, Postgres up), as a woken one's; a failed one, said
    if (spec.kind === 'agent') await resourcesMod.resumeFirst(at).then(fail => fail && core.wsLog(at, `its Resume script failed (${fail}): the new agent starts anyway`))
    // its tab.new: the agent's (MCP's from alone: its preset unknown; MCP outside Laki and Laki AI say so themselves)
    const t = core.addTab(p.ws, { ...p, cwd, agent: core.callerAgent(caller) ?? (by ? 'agent' : core.agentIn(p.agent)) })
    core.layoutPlace(t, p.beside, p.edge) // beside a pane, or the one you're on (settings.splitNew)
    return t
  },
  layoutSet: (p: In<typeof core.layoutSet>) => core.layoutSet(p),
  layoutMove: (p: In<typeof core.layoutMove>) => core.layoutMove(p),
  tabFocus: (p: In<typeof core.tabFocus>) => core.tabFocus(p),
  uiDo: (p: In<typeof core.uiDo>) => core.uiDo(p), // Q13: Laki AI's laki_ui: the app's window shows a tab, a page, full screen, a panel, or closes a page
  todoAdd: (p: In<typeof scheduleMod.todoAdd>) => scheduleMod.todoAdd(p),
  todoRm: (p: In<typeof scheduleMod.todoRm>) => scheduleMod.todoRm(p),
  memoryCompact: (p: In<typeof memoryCompact>) => memoryCompact(p),
  memoryCompactLog: (p: In<typeof memoryCompactLog>) => memoryCompactLog(p),
  memoryTick: p => memoryTick(p.now), // tests move the clock
  cliState: () => core.cliState(),
  cliInstall: () => core.cliInstall(),
  cliRemove: () => core.cliRemove(),
  reminderAdd: (p: In<typeof scheduleMod.reminderAdd>) => scheduleMod.reminderAdd(p),
  reminderSet: (p: In<typeof scheduleMod.reminderSet>) => scheduleMod.reminderSet(p),
  reminderRm: (p: In<typeof scheduleMod.reminderRm>) => scheduleMod.reminderRm(p),
  reminderTick: p => scheduleMod.reminderTick(p.now), // tests move the clock
  tabClose: async p => {
    const t = core.findTab(String(p.id ?? ''))
    core.closeTab(t.id, { cwd: await core.shellCwd(t.workspace, t.id) }) // kept for ⇧⌘T, a shell with its folder
    // a terminal (a project's, or the rail's Terminals) goes with its last tab: no empty row left in the sidebar
    const ws = core.state.workspaces.find(w => w.id === t.workspace)
    if (ws?.term && !ws.archived && !core.state.tabs.some(x => x.workspace === ws.id)) await core.wsRm(ws.id)
  },
  tabReopen: (p: In<typeof core.tabReopen>) => core.tabReopen(p),
  reviewNotesGet: p => core.reviewNotesGet(p), // R10: the Review tab's unsent comments, per workspace
  reviewNotesSet: (p: In<typeof core.reviewNotesSet>) => core.reviewNotesSet(p),
  tabDraft: (p: In<typeof core.tabDraft>) => core.tabDraft(p), // { tab, text? }: the Reader's unsent text
  failDismiss: (p: In<typeof core.failDismiss>) => core.failDismiss(p), // { tab }: the Reader's and Needs you's Dismiss
  tabSnooze: (p: In<typeof core.tabSnooze>) => core.tabSnooze(p), // { tab, until? }: Needs you's ✕ (none: until it asks something new) and Snooze (a time); null: back now
  projectNetAllow: (p: In<typeof core.projectNetAllow>) => core.projectNetAllow(p), // { project, host, rm? }: a sandboxed agent's network list here (the card's Allow this domain)
  unanswered: (p: In<typeof unanswered>) => unanswered(p), // Needs you › Unanswered: { id, answer } | { id, dismiss } | { project, days } (unanswered.ts)
  folderMove: (p: In<typeof folderMove>) => folderMove(p), // { project, path? } | { ws, path }: a project's folder moved (the view's gone): Change folder, Check again; a worktree's (folderMove.ts)
  wsRepair: (p: In<typeof core.wsRepair>) => core.wsRepair(p), // { ws, how: recreate | relink | forget }: T13, a broken worktree (the view's broken)
  tabBell: (p: In<typeof core.tabBell>) => core.tabBell(p), // { id (a tab or a target) | ws, on }: T16's one-time bell (the user's, a phone's too)
  tabUnbox: (p: In<typeof core.tabUnbox>) => core.tabUnbox(p), // { tab }: a command its sandbox stopped (the view's boxed): restarted once without it, its chat resumed
  gateRestart: p => core.gateRestart({ tab: p.tab }), // S8: claude tabs started before a tool gate was on, the idle ones again (resumed)
  tabMode: (p: In<typeof core.tabMode>) => core.tabMode(p), // { tab, mode }: a running claude's permission mode, ⇧⇥ pressed for it
  hookList: () => hookList(), // Settings › Webhooks (inbound.ts)
  hookAdd: (p: In<typeof hookAdd>) => hookAdd(p),
  hookRm: (p: In<typeof hookRm>) => hookRm(p),
  hookSecret: (p: In<typeof hookSecret>) => hookSecret(p),
  hookExpose: (p: In<typeof hookExpose>) => hookExpose(p),
  tabSet: ({ from: _, ...p }) => core.tabSet(p), // from: whoCalls' (an agent names its own tab only: agentNo)
  settingsSet: ({ from: _, ...p }) => inTurn(async () => ('allowHeadless' in p && (p.allowHeadless = setHeadless(p.allowHeadless)), await envPreWrap({ settings: p }), core.settingsSet(outProxyOk(p)))), // from: whoCalls', not a setting; its secret env values wrapped before its save (envKeys.ts); With Laki closed's names first (keychain.ts setHeadless)
  storageInfo: () => core.storageInfo(), // Settings › General › Storage: its folder and size
  storageTidy: p => core.storageTidy(p.now), // tests move the clock
  presetSave: async p => (await presetAsk(p), core.presetSave(p)), // laki preset: one profile; an agent's asked in the app first
  openIn: ({ from: _, ...p }) => core.openIn(p as Parameters<typeof core.openIn>[0]), // from: whoCalls' (agentNo: no file of an agent's opened by its default app)
  apps: () => core.apps(),
  termShells: (p: In<typeof core.termShells>) => core.termShells(p), // Settings › Terminal › Shell: the shells to pick from, the login one; check: one path checked (settingsSet's own check)
  wsSet: async p => core.wsOut(core.wsSet(await renameAsk(p))),
  reorder: (p: In<typeof core.reorder>) => core.reorder(p),
  imageSave: p => core.imageSave(p),
  bgSet: (p: In<typeof core.bgSet>) => core.bgSet(p), // Settings › Appearance › Background image
  bgGet: () => core.bgGet(),
  fileSave: p => core.fileSave(p),
  prFix: (p: In<typeof prMod.prFix>) => prMod.prFix(p), // { ws, what, job? }: job: only that check's
  wsUpdate: (p: In<typeof prMod.wsUpdate>) => prMod.wsUpdate(p), // F8 { ws, how?: 'rebase' | 'resolve' | 'continue' | 'abort' }: its base merged in (or its agent told to), or rebased onto; a paused rebase, merge, cherry-pick or revert to its agent, continued or aborted; an agent: its own workspace's only
  prLog: (p: In<typeof prMod.prLog>) => prMod.prLog(p), // { ws, job }: a failing check's log, its steps named (Info's Log)
  logs: (p: In<typeof core.logs>) => core.logs(p), // development mode's: ws:<id> or widget:<id> (an agent's: its own workspace's, agentNo)
  scriptLogs: () => scriptLogs(), // development mode's setup and teardown runs, the last 30 workspaces' (yours: AGENT_NO)
  progress: p => core.progress(p),
  tabHandover: (p: In<typeof tabHandover>) => tabHandover(p), // a tab's Continue in Codex / Claude Code
  turnDiff: p => (turnsSeen(p), turnDiff(p)), // Changes' This turn
  turnUndo: async p => (r => (core.streakReset(core.state.tabs.find(x => x.id === p?.tab)?.workspace ?? '', 'a turn undone'), r))(await turnUndo(p)), // the Reader's card's Undo
  turnList: p => (turnsSeen(p), turnList(p)), // F1: a workspace's kept turns (the strip under a tab, Changes' picker)
  turnRewind: async p => (r => (core.streakReset(p?.ws ?? core.state.tabs.find(x => x.id === p?.tab)?.workspace ?? '', 'a rewind'), r))(await turnRewind(p)), // its files as before turn n
  turnFork: (p: In<typeof turnFork>) => turnFork(p), // a new workspace on turn n's files
  contextExcise: (p: In<typeof contextExcise>) => contextExcise(p), // a Claude chat's heavy tool outputs; ids: forked without them, in a new tab
  sideAsk: (p: In<typeof sideAsk>) => sideAsk(p), // Side chat: a question about an agent's work beside it (its chat forked)
  sideState: (p: In<typeof sideState>) => sideState(p),
  sideNew: (p: In<typeof sideNew>) => sideNew(p),
  alertShow: p => alertShow(p), // laki alert: a card on screen; with choices, resolves as you pick (alerts.ts)
  noticeShow: p => alertShow(p, 'notice'), // laki notice: the same card inside Laki's window, kept until answered or closed
  alertAnswer: (p: In<typeof alertAnswer>) => alertAnswer(p),
  secretAsk: p => secretAsk(p), // laki secret: resolves as you answer (secrets.ts)
  secretGive: (p: In<typeof secretGive>) => secretGive(p),
  elicitAnswer: (p: In<typeof elicitAnswer>) => elicitAnswer(p), // #1: an MCP server's card answered
  wsTools: (p: In<typeof wsTools>) => wsTools(p), // #6: a workspace's MCP servers and skills
  secretForget: (p: In<typeof secretForget>) => secretForget(p), // Settings' kept secrets: Remove (the user's)
  secretKeep: (p: In<typeof secretKeep>) => secretKeep(p), // a prompt box's Pass as a secret: the value into a 0600 file, its path back (the user's, a phone's)
  secretsTidy: p => secretsTidy(p.now), // tests move the clock
  prAttach: (p: In<typeof prMod.prAttach>) => prMod.prAttach(p), // the app's Attach PR, related's Make primary: { ws, pr: a URL or number }
  prDetach: (p: In<typeof prMod.prDetach>) => prMod.prDetach(p), // { ws }: its linked PR to related (not its own)
  phoneTick: () => phoneMod.phoneTick(), // answers from the phone now (tests: not every 5 s)
  prList: (p: In<typeof prMod.prList>) => prMod.prList(p), // Laki AI's laki_prs: a project's open PRs
  prRefresh: () => prMod.scanPRs(), // every PR again now (the status bar's Refresh): one scan at a time, so autoPR never sends twice
  webhookTest: ({ from: _, ...p }) => (webhookOk(p.url), phoneMod.webhookTest(p)), // S5: yours only (AGENT_NO), and not your network's
  telegramSet: ({ from: _, ...p }) => tgMod.telegramSet(p), // Settings › Telegram: the bot's token (getMe), its level and switches, Unpair; yours only (AGENT_NO, REMOTE_NO, no client's)
  telegramPair: () => tgMod.telegramPair(), // a one-time code for 10 minutes: its t.me link, for your window's QR only
  telegramTest: () => tgMod.telegramTest(), // Send test, to the paired chat
  telegramLog: (p: In<typeof tgMod.telegramLog>) => tgMod.telegramLog(p), // what was done from Telegram, newest first (its own log, as remoteLog's)
  uiReset: () => core.uiReset(),
  portKill: (p: In<typeof resourcesMod.portKill>) => resourcesMod.portKill(p),
  meme: () => meme(),
  promptQuestions: (p: In<typeof promptQuestions>) => promptQuestions(p), // Ask me first (the New workspace page): the user's and their phone's
  speakSum: (p: In<typeof speakSum>) => speakSum(p), // Q15: the talk pill's conversation: a long answer in a sentence, by Laki AI
  promptImprove: (p: In<typeof promptImprove>) => promptImprove(p), // ✨ Improve my prompt (a prompt box): the user's and their phone's
  askExplain: (p: In<typeof askExplain>) => askExplain(p), // the ? on an ask's card: what its command does, by Laki AI; the user's and their phone's
  promptBlame: (p: In<typeof promptBlame>) => promptBlame(p), // a diff hunk's Prompt?: which of your messages asked for it, by Laki AI; the user's and their phone's
  reviewSteps: (p: In<typeof reviewSteps>) => reviewSteps(p), // R13: the Review tab's Walk through, by Laki AI; the user's and their phone's
  artifactHosts: (p: In<typeof artifactHosts>) => artifactHosts(p), // S18: what a report's page loads that its CSP blocks
  artifactAllow: (p: In<typeof artifactAllow>) => artifactAllow(p), // S18: Allow for this report
  aiAsk: ({ from, ...p }, c) => (core.agentCaller(from) ? aiAsk(byAgent(from, p), asAgent(from)) : (core.promptKeep(p.text), aiAsk(p, aiRpcOf(c)))), // a remote ask's tools: the phone's gates (REMOTE_NO, D7's level), a queued one's too (its own rpc) // Laki's own AI (yours: its text in your prompts' history): its tools call this API here; from: whoCalls'
  aiUnqueue: (p: In<typeof aiUnqueue>) => aiUnqueue(p), // a message sent while it answered, taken back before it goes
  aiState: ({ from, ...p }) => (core.agentCaller(from) ? { ...aiState({ chat: agentChat(String(from.tab)) }), calls: [], totals: aiTotals([]) } : aiState(p)), // an agent's: its own chat (S2), not yours, your calls or what they cost; chat: a spec's or brainstorm's (planChat), else the AI page's
  aiShot: ({ from, ...p }) => aiShot(core.agentCaller(from) ? { ...p, chat: agentChat(String(from.tab)) } : p), // the skill's laki_screenshot: the screen, an app's window or the simulator, only while Laki AI works; an agent's call: its own chat's, never yours
  aiOpenApp: ({ from, ...p }) => aiOpenApp(core.agentCaller(from) ? { ...p, chat: agentChat(String(from.tab)) } : p), // laki_open_app: an app on the Mac, a web address
  aiHelp: (p: In<typeof aiHelp>) => aiHelp(p), // laki_help: Laki's guide, the parts a question is about
  aiQuestion: (p: In<typeof aiQuestion>) => aiQuestion(p), // the skill's laki_ask and laki_remove: a question with buttons, only while an ask works
  aiPermission: p => (p.ext ? widgetPermission(p) : aiPermission(p)), // laki mcp's laki_permission (claude -p's permission prompt): Allow / Deny in the chat (an extension's: the app's dialog), waited for
  aiAnswer: (p, c) => aiAnswer(p, aiRpcOf(c)), // the AI page's buttons: a removal is done here, on Yes
  aiNew: ({ from, ...p }) => aiNew(core.agentCaller(from) ? { chat: agentChat(String(from.tab)) } : p), // an agent's: its own chat; the AI page's: the chat it ends kept among the earlier ones (aiChats)
  aiChats: () => aiChats(),
  aiOpen: (p: In<typeof aiOpen>) => aiOpen(p),
  aiChatRm: (p: In<typeof aiChatRm>) => aiChatRm(p),
  aiImage: (p: In<typeof aiImage>) => aiImage(p), // a message's pasted image as a data URL
  aiStop: ({ from, ...p }) => aiStop(core.agentCaller(from) ? { chat: agentChat(String(from.tab)) } : { chat: p.chat }), // quit: shutdown's alone
  aiContinue: (p: In<typeof aiContinue>) => aiContinue(p), // an ended chat (a spec's, unused 12 hours) taken up again
  aiTick: p => aiTick(p.now), // tests move the clock
  aiKey: (p: In<typeof aiKey>) => aiKey(p),
  aiEndpointKey: (p: In<typeof aiEndpointKey>) => aiEndpointKey(p),
  aiEndpointTest: () => aiEndpointTest(),
  voiceWords: () => voiceWords(), // #V9: the phrases Laki Speech expects (main's talk key)
  voiceSuggest: () => voiceSuggest(), // #V9: Settings › Voice's Suggest: words for Your words
  voiceText: (p: In<typeof voiceText>) => voiceText(p), // Settings › Voice's cloud: { audio: WAV in base64 } → { text }
  voiceModels: () => voiceModels(), // Q11: OpenRouter's speech-to-text models and prices now (its public list), kept an hour
  send: async p => {
    text(p.text, 'text')
    const mode = p.mode as (typeof core.SEND_MODES)[number] | undefined // #4: laki send --queue/--steer/--interrupt
    if (mode !== undefined && !core.SEND_MODES.includes(mode)) throw new Error(`mode: ${core.SEND_MODES.join(', ')}`)
    agentSend(p)
    await crossAsk(p, 'send')
    core.touched(p.target, p.from)
    return mode ? core.sendMode(p, mode) : core.send(p)
  },
  prompts: () => core.promptList(), // your prompts, newest first: the prompt boxes' history
  chatList: (p: In<typeof chatList>) => chatList(p), // Import chats: Claude Code's and Codex's sessions in the project's folders, outside Laki
  chatImport: (p: In<typeof chatImport>) => chatImport(p),
  queueClear: async p => (await crossAsk(p, 'send', p.target, ''), core.clearQueue(p.target)),
  queueSet: async p => (await crossAsk(p, 'send', p.tab, Array.isArray(p.queue) ? p.queue.join('\n\n') : ''), core.queueSet(p)), // the queue strip's edit, reorder, remove
  stopAll: p => core.stopAll(typeof p?.tab === 'string' ? p.tab : undefined), // U8: every agent turn under way gets Esc; tab: that one's only (Q12's laki_stop); yours only (FROM, AGENT_NO)
  queueResume: async p => (await crossAsk(p, 'send', p.tab, ''), core.queueResume(p.tab)), // a queue Stop all held
  dndSet: p => core.dndSet(p), // U8: Do not disturb { minutes | until | off }; yours only
  queueNow: async p => (await crossAsk(p, 'send', p.tab, ''), core.queueNow(p.tab)), // its Send now: the turn stopped, the first one typed
  hook: ({ key: _, ...p }) => core.hook(p), // hookWho's first
  worktreeList: p => core.worktreeList(p.project),
  worktreeImport: (p: In<typeof core.worktreeImport>) => core.worktreeImport(p),
  diff: p => (turnsSeen(p), p.since === true ? reviewDiff(p) : filesMod.diff(p.ws, p.uncommitted === true, typeof p.since === 'string' ? p.since : undefined)), // uncommitted: against HEAD (Changes' and Review's Uncommitted); since true: from your last review's mark (R11), a sha: only what changed after that commit of the branch (Changes' Since)
  reviewMark: (p: In<typeof reviewMark>) => reviewMark(p), // R11: Since I reviewed's mark, the user's
  baseBranches: p => filesMod.baseBranches(p.ws), // Changes' base menu
  wsBase: (p: In<typeof filesMod.wsBase>) => filesMod.wsBase(p),
  files: p => filesMod.files(p.ws, p.project, { ignored: p.ignored === true, ...(typeof p.under === 'string' && { under: p.under }) }),
  fileNew: (p: In<typeof filesMod.fileNew>) => filesMod.fileNew(p),
  fileRead: (p: In<typeof filesMod.fileRead>) => filesMod.fileRead(p),
  fileSearch: (p: In<typeof filesMod.fileSearch>) => filesMod.fileSearch(p), // the finder's Text: git grep in the worktree
  fileSearchAll: (p: In<typeof filesMod.fileSearchAll>) => filesMod.fileSearchAll(p), // the finder's All in the project: each workspace's, grouped
  dbRead: p => filesMod.dbRead(p), // #1: a SQLite database's tables, a table's rows, a read-only query (db.ts)
  mcpShareLogs: (p: In<typeof mcpShareLogs>) => mcpShareLogs(p), // a shared MCP server's stderr, masked (Settings' Logs)
  mcpImport: (p: In<typeof mcpImport>) => mcpImport(p), // #6: the agents' own MCP servers, listed, then the picked ones copied into Settings' (sees.ts)
  sourceGuess: p => filesMod.sourceGuess(p), // F5: the Preview's picked element's likely files
  tabPath: (p: { tab: string; path: string }) => filesMod.tabPath(String(p.tab ?? ''), String(p.path ?? '')).then(path => ({ path })), // a terminal's relative path ⌘-clicked: where it is (the shell's folder now, up)
  imageRead: (p: In<typeof filesMod.imageRead>) => filesMod.imageRead(p), // a terminal link's picture anywhere on this Mac (its hover card)
  artifactList: p => artifactsMod.artifactList(p.ws),
  linkRm: p => (notAgent(p, "take a kept link off (the user's, in the gallery)"), artifactsMod.linkRm(p.ws, String(p.url ?? ''))), // a kept link taken off (the gallery's right click)
  fileWrite: (p: In<typeof filesMod.fileWrite>) => filesMod.fileWrite(p),
  hunkUndo: async p => (r => (core.streakReset(p?.ws, 'a revert'), r))(await filesMod.hunkUndo(p)), // Changes' Revert: a hunk or lines of it, a whole file; hunkRedo is its Undo
  fileUndo: async p => (r => (core.streakReset(p?.ws, 'a revert'), r))(await filesMod.fileUndo(p)),
  hunkRedo: (p: In<typeof filesMod.hunkRedo>) => filesMod.hunkRedo(p),
  skills: () => skills(),
  agentCommands: (p: In<typeof agentCommands>) => agentCommands(p), // the prompt boxes' / menu
  skillSet: (p: In<typeof skillSet>) => skillSet(p),
  prComment: (p: In<typeof prMod.prComment>) => prMod.prComment(p),
  prReview: (p: In<typeof prMod.prReview>) => prMod.prReview(p),
  issueList: (p: In<typeof prMod.issueList>) => prMod.issueList(p),
  prAct: (p: In<typeof prMod.prAct>) => prMod.prAct({ ws: p.ws, act: p.act, method: p.method, deleteBranch: p.deleteBranch, head: p.head, force: p.force === true, from: p.from }),
  mergeQueueStart: p => prMod.mergeQueueStart({ wss: p.wss }), // the user's only (gates.ts AGENT_NO): each PR's project allows merging, its merge gates apply
  mergeQueueStop: p => prMod.mergeQueueStop({ project: p.project }),
  usageDays: async () => (usageScan(true), void hostScan(), (async u => ({ ...u, ai: await aiUsage(Date.now() - u.keep * 864e5) }))(metersMod.usageDays())), // the Usage page: tokens and $ by day, agent, model and workspace (every chat on this Mac: the machine scan, kept as it is now, a new one when due), and Laki AI's by what made each call
  commits: p => filesMod.commits(p.ws), // the side panel's Commits: what the branch adds, each pushed or not
  commitDiff: p => filesMod.commitDiff(p.ws, p.sha),
  prDraft: (p: In<typeof prMod.prDraft>) => prMod.prDraft({ ws: p.ws, draft: p.draft === true }), // { ws, draft }: Convert to draft / Ready for review
  prLabels: (p: { ws: string }) => prMod.prLabels(p.ws),
  ghCard: (p: In<typeof prMod.ghCard>) => prMod.ghCard(p), // a GitHub PR's or issue's card: a link hovered in a terminal
  prLabel: (p: In<typeof prMod.prLabel>) => prMod.prLabel(p),
  prThreads: (p: { ws: string; all?: boolean }) => prMod.prThreads(p.ws, p.all === true), // all: everyone's comments (the full review's)
  prTalk: (p: { ws: string }) => prMod.prTalk(p.ws), // the PR's conversation and review summaries, everyone's
  prSay: (p: In<typeof prMod.prSay>) => prMod.prSay(p), // a comment on the PR's conversation, as you (the full review's GitHub tab)
  prThreadReply: (p: In<typeof prMod.prThreadReply>) => prMod.prThreadReply(p), // a reply on a review thread, as you (the side panel's GitHub tab)
  issueView: ({ from: _, ...p }: In<typeof prMod.issueView> & { from?: unknown }) => prMod.issueView(p), // #1: the side panel's Issue tab: the issue (or PR) it was started from
  issueComment: ({ from: _, ...p }: In<typeof prMod.issueComment> & { from?: unknown }) => prMod.issueComment(p), // …and a comment on it, as you
  // #8: a workspace's canvas (canvas.ts): its frames, put, removed, moved, kept as an artifact, exported, a frame's picture
  canvasRead: ({ from: _, ...p }: In<typeof canvasMod.canvasRead>) => canvasMod.canvasRead(p),
  canvasPut: ({ from: _, ...p }: In<typeof canvasMod.canvasPut>) => canvasMod.canvasPut(p),
  canvasRm: ({ from: _, ...p }: In<typeof canvasMod.canvasRm>) => canvasMod.canvasRm(p),
  canvasMove: ({ from: _, ...p }: In<typeof canvasMod.canvasMove>) => canvasMod.canvasMove(p),
  canvasKeep: ({ from: _, ...p }: In<typeof canvasMod.canvasKeep>) => canvasMod.canvasKeep(p),
  canvasExport: ({ from: _, ...p }: In<typeof canvasMod.canvasExport>) => canvasMod.canvasExport(p),
  canvasShot: ({ from: _, ...p }: In<typeof canvasMod.canvasShot>) => canvasMod.canvasShot(p),
  prThreadResolve: (p: In<typeof prMod.prThreadResolve>) => prMod.prThreadResolve(p), // resolve or unresolve one, a reply first when given
  blame: (p: In<typeof filesMod.blame>) => filesMod.blame(p), // the full review's: a file's lines' commits, old (the base's) or new (the worktree's)
  fileWeb: (p: In<typeof filesMod.fileWeb>) => filesMod.fileWeb(p), // a file's page on origin's site, at the base or the branch
  prDiff: (p: { ws: string }) => prMod.prDiff(p.ws),
  prFile: (p: { ws: string; path: string }) => prMod.prFile(p.ws, p.path), // a file at the PR's head: the full review's expand arrows on PR #n
  prFiles: (p: { ws: string }) => prMod.prFiles(p.ws),
  prViewed: (p: In<typeof prMod.prViewed>) => prMod.prViewed(p),
  run: p => core.runDev(p.ws, p.script, core.callerAgent(p.caller)), // an agent's: its tab.new the agent's
  device: (p: In<typeof device>) => device(p), // laki screen's: the iOS Simulator and apps' windows
  sim: p => sim(p), // the side panel's Simulator: iOS Simulators and Android (adb) devices
  cloudflared: (o: { ws?: string }) => remoteMod.cloudflared(o),
  aiCredits: () => aiCredits(), // Usage's OpenRouter part: credits left, the key's spend
  usage: (p?: { now?: number }) => Promise.all([usage(core.state.settings?.usage, usageWho(), p?.now, metersMod.statusLimits), quotaUsage(core.state.settings?.quotaSources, quotaToken, p?.now)]).then(([a, b]) => withForecast([...a, ...b], p?.now)), // claude's status line's, while fresh; a quota source's accounts after; left: each window's minutes to 100% (forecast.ts)
  quotaSourceSet: (p: In<typeof quotaSourceSet>) => quotaSourceSet(p), // Settings › Usage › Add a quota source: its token to the Keychain
  quotaSourceRm: (p: In<typeof quotaSourceRm>) => quotaSourceRm(p),
  // laki limits, laki_limits: usage's own cache and back-off (no request the status bar's ring wouldn't make), only the
  // agents the managed policy allows. Recording mode: no account names, unless the caller's workspace isn't a private one
  limits: async (p?: { agent?: unknown; from?: { ws?: unknown; tab?: unknown } }) => {
    const only = policy()?.agents
    const list = await usage(core.state.settings?.usage, usageWho().filter(w => (!p?.agent || w.agent === p.agent) && (!only || only.includes(w.agent))), undefined, metersMod.statusLimits)
    const ws = core.state.workspaces.find(w => w.id === core.agentCaller(p?.from))
    return core.state.settings?.recording && (!ws || phoneMod.hidden(ws)) ? list.map(u => ({ ...u, name: undefined, account: undefined })) : list
  },
  accounts: () => accountViews(),
  accountAdd: (p: In<typeof accountAdd>) => accountAdd(p),
  accountSet: (p: In<typeof accountSet>) => accountSet(p),
  accountRm: (p: In<typeof accountRm>) => accountRm(p),
  accountLogin: (p: In<typeof core.accountLogin>) => core.accountLogin(p),
  agentUpdate: (p: In<typeof agentCliMod.agentUpdate>) => agentCliMod.agentUpdate(p), // A9: Settings' Versions (and the new-workspace page's warning on a model too new for claude): its update in a tab
  agentVersions: (p: In<typeof agentCliMod.agentVersions>) => agentCliMod.agentVersions(p),
  keptList: () => artifactsMod.keptList(), // C5: Artifacts of deleted workspaces
  keptRm: (p: In<typeof artifactsMod.keptRm>) => artifactsMod.keptRm(p),
  signIn: p => signIn({ tab: p.tab, act: p.act }),
  mcpSignIn: p => mcpSignIn({ tab: p.tab, name: p.name, act: p.act }), // an MCP server's band: Sign in (the agent's own login), Dismiss
  keptOpen: (p: In<typeof artifactsMod.keptOpen>) => artifactsMod.keptOpen(p),
  dataBackup: p => backupMod.dataBackup(p).then(r => (backupMod.weeklyOffer(r.file), r)), // laki backup: the user's data in a .tgz (dataBackup.ts); the weekly one offered once after
  dataRestore: p => backupMod.dataRestore(p, () => shutdown()), // laki restore: dryRun says what changes; else staged, moved in as the daemon restarts
  uninstall: p => uninstallMod.uninstall(p, () => shutdown()), // B3: Uninstall Laki's rows; run: removed (stop: the daemon too, now)
  skillOpen: (p: In<typeof metersMod.skillOpen>) => metersMod.skillOpen(p), // B7: a skill a tab's chat loaded, its SKILL.md in the editor // A9: each agent CLI's version, the newest, how it updates
  tabAccount: (p: In<typeof core.tabAccount>) => core.tabAccount(p),
  resources: () => resourcesMod.resources(),
  shareStart: (p: In<typeof remoteMod.shareStart>) => remoteMod.shareStart(p), // a tab's read-only page, for anyone with its link
  shareStop: p => remoteMod.stopShares({ tab: core.resolveTarget(String(p.tab ?? '')).id }),
  // Resources' Stop for what the daemon runs (resources' others): Laki AI's ask, a tunnel, remote access, an extension's stream or agent
  resourceStop: p => {
    const k = String(p.key ?? '')
    const t = k.match(/^tunnel:(.+):(\d+)$/)
    if (k === 'ai') return aiStop()
    if (k === 'remote') return remoteMod.remoteStop()
    if (k === 'share') return remoteMod.stopShares()
    if (k === 'tunnel:named') return remoteMod.stopTunnels(undefined, true) // the permanent tunnels' one cloudflared: all of them
    if (k.startsWith('stream:')) return widgetStreamStop(k.slice(7))
    if (k.startsWith('term:')) return termStop(k.slice(5)) // K1: an extension's terminal
    if (k.startsWith('agent:')) return stopAgents(k.slice(6)) // an extension's agent runs
    if (t) return remoteMod.tunnelStop({ ws: t[1], port: Number(t[2]) })
    throw new Error(`nothing to stop called ${k}`)
  },
  sleepTick: p => resourcesMod.sleepTick(p?.now), // tests move the clock
  spareTick: p => (!process.env.LAKI_TEST_PARENT ? undefined : p?.peek ? { making: core.spareBusy() } : core.spareTick()), // tests': the tick now, or how many are being made
  archiveIdleTick: p => prMod.archiveIdleTick(process.env.LAKI_TEST_PARENT ? p?.now : undefined), // tests move the clock; nobody else: a far-off now would archive every clean worktree
  longTurnTick: p => longTurnTick(p?.now), // tests move the clock
  longStop: (p: In<typeof longStop>) => longStop(p), // { tab }: a long turn's notification's Stop
  tabSleep: p => resourcesMod.sleepNow(p.tab),
  load: () => resourcesMod.loadNow(), // #1: laki load: the Mac's memory pressure and load now, a level while either is up
  tabWake: p => resourcesMod.wake(p.tab), // a pane already on it: a look doesn't attach again
  tunnelStart: async p => (await exposeAsk(p), remoteMod.tunnelStart(p)), // S7: an agent's asks you, unless the project says who
  tunnelStop: (p: In<typeof remoteMod.tunnelStop>) => remoteMod.tunnelStop(p),
  tunnelCheck: (p: In<typeof remoteMod.tunnelCheck>) => remoteMod.tunnelCheck(p), // Settings › Tunnels: is the named tunnel ready
  ship: p => shipMod.ship(p.ws, p.message, { force: p.force === true, from: p.from, ...((p.allowSecrets === true || Array.isArray(p.allowSecrets)) && { allowSecrets: p.allowSecrets === true || p.allowSecrets.map(String) }), ...(Array.isArray(p.files) && { files: p.files.map(String) }), ...(typeof p.title === 'string' && { title: p.title }), ...(typeof p.body === 'string' && { body: p.body }), draft: p.draft === true, ...(typeof p.base === 'string' && { base: p.base }), ...(Array.isArray(p.reviewers) && { reviewers: p.reviewers.map(String) }), ...(typeof p.mode === 'string' && { mode: p.mode }), ...(typeof p.proof === 'boolean' && { proof: p.proof }), ...(p.walk === true && { walk: true }) }),
  shipDraft: p => shipMod.shipDraft(p.ws),
  screen: async p => (await crossAsk(p, 'screen'), core.screen(p.target, p.lines, p.by, p.all === true)),
  input: async (p, c) => (text(p.data, 'data'), await crossAsk(p, 'send', p.tab, p.data), unansweredHeard(p.tab), typed(p, String(p.tab), p.data), typeof p.data === 'string' && !p.data.includes('\x1b') && core.touched(p.tab, p.from), core.input(p.tab, p.data, c)),
  resize: (p, c) => core.resize(p.tab, p.cols, p.rows, c),
  view: (p, c) => c && (core.setView(c, p), alertsSeen(c), !c.remote && p?.focused && core.envAgain()), // the Keychain unlocked meanwhile: what it didn't give at start
  detach: (p, c) => c && core.sessions.get(p.tab)?.detach(c),
  watchLimits: p => core.watchLimits(p.now), // tests move the clock
  scheduleSet: ({ from, ...p }: In<typeof scheduleMod.scheduleSet>) => scheduleMod.scheduleSet(core.agentCaller(from) ? { ...p, on: false } : p), // an agent's: off, until you turn it on (M5)
  scheduleRm: async (p: { id: string; dependents?: 'off'; from?: unknown }) => (await rmAsk(p, `remove the scheduled task ${String(p.id ?? '')}`, 'It runs no more.'), scheduleMod.scheduleRm(p.id, p.dependents)),
  scheduleRun: (p: { id: string; from?: unknown }) => (notAgent(p, 'run a scheduled task now'), scheduleMod.scheduleRun(p.id)),
  scheduleCopy: (p: { id: string }) => scheduleMod.scheduleCopy(p?.id), // Duplicate: off, … (copy), no runs
  scheduleTick: (p: { now?: number }) => scheduleMod.scheduleTick(p.now), // tests move the clock
  eventTick: p => scheduleMod.eventTick(p.now), // T4: tasks on events
  scheduleRelease: (p: In<typeof scheduleMod.scheduleRelease>) => (notAgent(p, "start a fork's held run (the user does: Run it)"), scheduleMod.scheduleRelease(p)),
  pendingTick: p => scheduleMod.pendingTick(p.now),
  remoteStart: (p: In<typeof remoteMod.remoteStart>) => remoteMod.remoteStart(p),
  stateOwn: () => core.view(), // S3: the whole view, its secrets too (laki remote's link, a profile's env): yours only; state's is masked
  remoteStop: () => remoteMod.remoteStop(),
  remoteCheck: () => remoteMod.remoteCheck(), // D8: Settings' Check: its address reached from outside now (Tailscale: tailscale status)
  presence: (p: In<typeof phoneMod.presenceSet>) => phoneMod.presenceSet(p), // #1: the app's powerMonitor: idle seconds and the lock, for holding phone pushes at the Mac (phone.ts)
  screenLock: (p: In<typeof remoteMod.screenLock>) => remoteMod.screenLock(p), // D9: the app's powerMonitor: the Mac locked (true) or unlocked; remote access follows it (settings.remoteWhen)
  remoteLog: p => activityList(Math.min(1000, Math.max(1, Number(p?.n) || 200))), // D9: what was done remotely, newest first
  agentLog: p => agentLogOf(core.findWs(String(p?.ws ?? '')).id), // what its agents did through Laki, newest first (agentLog.ts)
  // safe mode's banner (safe.ts): without, a suspect turned off first (an extension, a workflow, a task); then all of
  // it starts again now: due tasks, later starts, extensions' fetches (workflows: flowTick's next)
  safeOff: (p: { without?: { kind?: unknown; id?: unknown; source?: unknown; project?: unknown }; now?: number }) => {
    const w = p?.without
    if (w && typeof w.id === 'string') {
      if (!['extension', 'task', 'workflow'].includes(String(w.kind))) throw new Error(`no suspect ${String(w.kind)}`)
      try {
        if (w.kind === 'extension') widgetSet({ id: w.id, on: false })
        else if (w.kind === 'task') scheduleMod.scheduleSet({ id: w.id, on: false })
        else flowPause({ id: w.id, source: w.source as never, project: typeof w.project === 'string' ? w.project : undefined, on: false }, 'turned off in safe mode')
      } catch (e) {
        if (!/^no (widget|scheduled task|workflow) /.test((e as Error).message)) throw e // gone since: nothing to turn off
      }
    }
    if (!safeLeave()) return { on: false }
    core.changed()
    void scheduleMod.scheduleTick(p.now).then(() => scheduleMod.pendingTick(p.now)).catch(e => log('safeOff', e))
    widgetTick()
    return { on: false }
  },
  agentCalls: () => agentCalls(), // what agents call: the last 7 days per method (calls, refused, errors, the last error), the tools none of whose methods they called (toolDays.ts); the user's
  prCosts: (p: In<typeof metersMod.prCosts>) => metersMod.prCosts(p), // Usage's cost per merged PR, for days
  wsSpend: (p: In<typeof metersMod.wsSpend>) => metersMod.wsSpend(p), // where a workspace's tokens went (shared/spend.ts): the user's; an agent's for its own workspace (agentNo)
  diskUsage: p => resourcesMod.diskUsage({ again: p?.again === true }), // Settings › Resources › Disk, laki doctor --disk (kept 10 minutes)
  diskTidy: p => resourcesMod.diskTidy(p ?? {}), // its three ways to make room; dry: what would go
  gitTidy: ({ from, ...p }) => gitTidyMod.gitTidy({ project: p.project, asked: true }), // B8: Tidy now (the Disk page): the user's
  gitTidyTick: p => gitTidyMod.gitTidyTick(process.env.LAKI_TEST_PARENT ? p?.now : undefined), // weekly per project; tests move the clock
  ticketMint: (p: In<typeof ticketMint>) => ticketMint(p), // Touch ID's (shared/confirm.ts): main's own process only, after the prompt (call())
  remotePair: () => remoteMod.remotePair(), // D3: Add a device
  remoteDeviceRm: (p: In<typeof remoteMod.remoteDeviceRm>) => remoteMod.remoteDeviceRm(p), // Revoke, Revoke all, Forget devices
  remoteDeviceSet: (p: In<typeof remoteMod.remoteDeviceSet>) => remoteMod.remoteDeviceSet(p), // D7: a device's Answer only
  // D6: a paired device's passkey (its page's only: c.device), set up just after pairing, then the unlock of each of
  // its pages (a challenge, then the signature or the PIN), which opens that connection (unlocked)
  passkeyOptions: (_p, c) => remoteMod.passkeyOptions(devOf(c)),
  passkeyRegister: (p, c) => remoteMod.passkeyRegister(devOf(c), p),
  passkeyChallenge: (_p, c) => remoteMod.passkeyChallenge(devOf(c)),
  passkeyUnlock: (p, c) => remoteMod.passkeyUnlock(devOf(c), p) && unlocked(c!),
  passkeyPin: (p, c) => remoteMod.passkeyPin(devOf(c), p?.pin, { ip: c?.ip }) && unlocked(c!), // ip: its wrong ones' address, as /pin's (D5)
  remoteTick: p => remoteMod.remoteTick(p.now), // tests move the clock
  archivedTidy: p => archiveMod.archivedTidy(p.now), // tests move the clock
  archivedKeep: (p: In<typeof archiveMod.archivedKeep>) => archiveMod.archivedKeep(p), // R8: the notice's Keep: archivedDays again from now
  shareTick: p => remoteMod.shareTick(p.now),
  tunnelTick: p => remoteMod.tunnelTick(p.now), // tests move the clock
  widgetRender: (p: In<typeof widgetRender>) => widgetRender(p),
  widgetSet: p => widgetSet(p),
  widgetLogs: (p: In<typeof widgetLogs>) => widgetLogs(p), // the Logs tab (every 2 s, from its cursor), laki widget logs, MCP's laki_extension_logs
  widgetLog: (p: In<typeof widgetLog>) => widgetLog(p), // laki widget log, a JS page's laki.log: nothing while its log is off
  widgetLogClear: async (p: In<typeof widgetLogClear> & { from?: unknown }) => (await rmAsk(p, `clear the extension ${String(p.id ?? '').slice(0, 80)}'s log`, "Its log goes: it can't be brought back."), widgetLogClear(p)), // the Logs tab's Clear; an agent's asks you
  widgetFull: (p: In<typeof widgetFull>) => widgetFull(p), // S10: a file the turn-on sheet cut, whole (Turn on waits for it)
  widgetWhat: p => widgetWhat(String(p.id)), // what turning one on runs, in words, and its files' hash (widgetSet's seen): laki widget what, the turn-on sheet
  widgetRun: p => widgetRun(p),
  widgetRm: async p => (await rmAsk(p, `delete the extension ${String(p.id ?? '').slice(0, 80)}`, 'It goes to the trash (laki widget trash): it can be restored from there.'), (r => (aiForget(`widget:${p.id}`), r))(await widgetRm(p))), // Settings' Delete: to the trash (Undo: widgetRestore); never MCP's nor Laki AI's; its studio chat with it, once it's gone
  widgetRestore: p => widgetRestore(p), // Undo of a delete, laki widget restore
  widgetTrash: () => widgetTrash(), // laki widget trash
  widgetUndo: ({ from, ...p }) => widgetUndo({ ...p, agent: !!core.agentCaller(from) }), // the studio's Undo and Undo to here
  widgetRemix: (p: In<typeof widgetRemix>) => widgetRemix(p), // Remix: a copy of any one, yours, Laki AI may change it
  widgetSlug: (p: In<typeof widgetSlug>) => widgetSlug(p), // the studio's first ask: a new one's id
  studioChats: () => studioChats(), // the studio's chats, newest first: the app shows where you left off
  studioChatRm: (p: In<typeof studioChatRm>) => studioChatRm(p),
  widgetAction: (p: In<typeof widgetAction>) => widgetAction(p),
  widgetReload: () => widgetReload(),
  widgetFiles: (p: In<typeof widgetFiles>) => widgetFiles(p),
  widgetFileSave: (p: In<typeof widgetFileSave>) => widgetFileSave(p),
  widgetWrite: ({ from, by, chat, ...p }) => widgetWrite({ ...p, agent: by !== 'ai' || !!core.agentCaller(from), page: by === 'ai' && chat === `widget:${p.id}` }), // Laki AI's (aiRpc's by and chat) and MCP's: a new one saved off; agent: any other writer (an agent's tab, an MCP client outside Laki); page: Laki AI in its page's chat, the user's
  widgetTick: p => widgetTick(p.now), // tests move the clock
  factsTick: () => factsTick(), // tests: workspace facts read now
  widgetTrashTidy: p => widgetTrashTidy(p.now), // tests move the clock
  widgetPush: (p: In<typeof widgetPush>) => widgetPush(p),
  widgetEmit: async p => (await crossAsk(p, 'emit'), widgetEmit(p)), // laki widget emit, MCP's laki_extension_emit: custom.<name>; an agent's into another workspace asks first (#3)
  widgetEvents: () => widgetEvents(), // laki widget events: the last 50, what each reached
  widgetTools: p => widgetTools({ ws: p.ws }), // ws: the caller's workspace (a repo's only in its project's)
  widgetToolCall: (p: In<typeof widgetToolCall>) => widgetToolCall(p),
  widgetToolAnswer: (p: In<typeof widgetToolAnswer>) => widgetToolAnswer(p),
  widgetGrantRm: (p: In<typeof widgetGrantRm>) => widgetGrantRm(p),
  widgetRuns: (p: In<typeof widgetRuns>) => widgetRuns(p), // the inspector's Runs, Env, fixtures; laki widget dev's lines
  widgetTerm: (p: In<typeof widgetTerm>) => widgetTerm(p), // K1: a term element's live terminal, started as a window shows it
  widgetStore: p => widgetStore(p), // M1: an extension's own store: a JS page's laki.store, laki widget store
  widgetAnnotations: (p: In<typeof widgetAnnotations>) => widgetAnnotations(p), // P6: a workspace's notes on diff lines from its on extensions
  widgetMock: (p: In<typeof widgetMock>) => widgetMock(p), // the inspector's sample data: by hand or a fixture, off
  widgetDev: (p: In<typeof widgetDev>) => widgetDev(p), // laki widget dev: link, unlink, list
  widgetNew: (p: In<typeof widgetNew>) => widgetNew(p), // laki widget new, Settings › Extensions › New ▾: a starter, yours, on
  widgetFromTerm: (p: In<typeof widgetFromTerm>) => widgetFromTerm(p), // C1: a shell tab's Make a tile from this command: yours, off
  widgetCheck: (p: In<typeof widgetCheck>) => widgetCheck(p), // laki widget check, the inspector's Check (run: its fetch once), MCP's (never runs)
  // T14: notes' params typed (each its function's): rpc('noteGet', { idd }) fails the typecheck
  noteList: (p: In<typeof noteList>) => noteList(p), // notes: notes.ts
  noteGet: (p: In<typeof noteGet>) => noteGet(p),
  noteNew: (p: In<typeof noteNew>) => noteNew(p),
  noteSave: (p: In<typeof noteSave>) => noteSave(p),
  noteRm: async p => (core.agentCaller(p.from) && (await rmAsk(p, 'delete a note of yours', `${String((() => { try { return noteGet(p)?.title } catch {} })() || p.id || '').slice(0, 120)}: it goes to the trash for 30 days.`)), noteRm(p)), // S5: an agent's asks you
  noteRestore: (p: In<typeof noteRestore>) => noteRestore(p), // the newest of it in the trash, back (Notes' Undo)
  noteUpload: (p: In<typeof noteUpload>) => noteUpload(p),
  noteFile: (p: In<typeof noteFile>) => noteFile(p),
  todoListGet: () => todoListGet(), // To-dos: notes.ts
  todoListSave: (p: In<typeof todoListSave>) => todoListSave(p),
  planList: (p: In<typeof planList>) => planList(p), // specs and brainstorms: plans.ts
  planNew: (p: In<typeof planNew>) => planNew(p),
  planGet: (p: In<typeof planGet>) => planGet(p),
  planSave: async (p: In<typeof planSave> & { from?: unknown }) => (await rmAsk(p, `overwrite the ${p.kind === 'brainstorm' ? 'brainstorm' : 'spec'} ${String(p.slug ?? '').slice(0, 80)}`, "Its README.md is written over with what the agent sends, and laki plan edit's undo goes."), planSave(p)), // the editor's save; an agent's asks you (laki plan write and edit are its own)
  planFile: (p: In<typeof planFile>) => planFile(p),
  planUpload: (p: In<typeof planUpload>) => planUpload(p),
  planWrite: (p: In<typeof planWrite>) => planWrite(p), // MCP's and Laki AI's laki_plan_write: never the editor's own files
  planEdit: (p: In<typeof planEdit>) => planEdit(p), // laki_plan_edit: the spec or brief itself, undone by planUndo
  planUndo: (p: In<typeof planUndo>) => planUndo(p),
  planFileRm: async (p: In<typeof planFileRm>) => {
    await rmAsk(p, `delete ${String(p.path ?? '').slice(0, 80)} from the ${p.kind === 'brainstorm' ? 'brainstorm' : 'spec'} ${String(p.slug ?? '').slice(0, 80)}`, "The file goes: it can't be brought back.") // S5: an agent's asks you
    planFileRm(p)
  },
  planRm: async (p: In<typeof planRm> & { name?: string }) => {
    await rmAsk(p, `delete the ${p.kind === 'brainstorm' ? 'brainstorm' : 'spec'} ${String(p.slug ?? p.name ?? '').slice(0, 80)}`, "Its folder and its chat go: it can't be brought back.") // S5: an agent's asks you
    const chat = planChat({ ...p, project: core.findProject(p.project).id }) // chats are by the project's id
    planRm(p) // the app's Delete, after its confirm: never MCP's nor Laki AI's; its chat goes too
    aiForget(chat)
  },
  chatRead: (p: In<typeof chatWithApps>) => chatWithApps(p), // Reader view: meters.ts, with its MCP Apps (mcpApps.ts)
  chatSearch: (p: In<typeof metersMod.chatSearch>) => metersMod.chatSearch(p), // Search chats: every chat Laki knows (meters.ts)
  // laki events (widgetEvents.ts eventsWait): Laki's events as extensions get them, long-polled (wait: 25 s at most). An
  // agent's tab: its own workspace's only; Recording mode: no private workspace's (anyone's); remote access: none
  events: p => {
    const own = core.agentCaller(p?.from)
    const veil = !!core.state.settings?.recording
    const hid = (id?: string) => (w => !!w && (!!w.private || !!core.state.projects.find(x => x.id === w.project)?.private))(id ? core.state.workspaces.find(x => x.id === id) : undefined)
    const list = (v: unknown) => (Array.isArray(v) ? v.map(String).filter(Boolean) : typeof v === 'string' && v ? v.split(',').map(s => s.trim()).filter(Boolean) : undefined)
    const ws = list(p?.ws)?.map(r => core.findWs(r).id)
    return eventsWait({ after: Number.isInteger(p?.after) ? p.after : undefined, ws, type: list(p?.type), wait: Math.max(0, Math.min(25, Number(p?.wait) || 0)) * 1000, ok: id => (own ? id === own : true) && !(veil && hid(id)) })
  },
  mcpAppCall: (p: In<typeof mcpAppCall>) => mcpAppCall(p), // an MCP App's own tool call, once you allowed it
  bgOutput: (p: In<typeof metersMod.bgOutput>) => metersMod.bgOutput(p), // the Reader's chips: a background task's output
  checkAgain: (p: In<typeof checkAgain>) => checkAgain(p), // Done means checked: verify.ts
  goalSet: ({ from, ...p }) => goalSet(p), // A1b: a goal Laki runs for an agent with no /goal (verify.ts); the user's
  goalClear: ({ from, ...p }) => goalClear(p),
  proofShot: (p: In<typeof proofShot>) => proofShot(p), // the Proof card's screenshot: the app's Preview
  checkStop: (p: In<typeof checkStop>) => checkStop(p),
  flowList: (p: In<typeof flowList>) => flowList(p), // workflows: workflow.ts
  flowSave: ({ caller, ...p }: In<typeof flowSave> & { caller?: { ws?: unknown; tab?: unknown } }) => flowSave(core.agentCaller(caller) ? { ...p, by: 'agent' } : p), // an agent's tab: marked, never trusted
  flowTrust: ({ caller, ...p }: In<typeof flowTrust> & { caller?: { ws?: unknown; tab?: unknown } }) => { // the editor's Allow: a project's workflow as the sheet showed it; never an agent's (it'd let its own file run)
    if (core.agentCaller(caller)) throw new Error("an agent can't trust a workflow: it's the user's (ask them)")
    return flowTrust(p)
  },
  flowPause: ({ caller, ...p }: In<typeof flowPause> & { caller?: { ws?: unknown; tab?: unknown } }) => { // Turn on again (or pause): the user's; an agent's would let a failing one start itself again
    if (core.agentCaller(caller)) throw new Error("an agent can't pause or turn on a workflow: it's the user's (ask them)")
    return flowPause(p)
  },
  flowRm: ({ caller, ...p }: In<typeof flowRm> & { caller?: { ws?: unknown; tab?: unknown } }) => flowRm(core.agentCaller(caller) ? { ...p, by: 'agent' } : p), // the app's Delete: to the trash, a toast's Undo is flowRestore; an agent's: back as an agent's
  flowRestore: ({ caller, ...p }: In<typeof flowRestore> & { caller?: { ws?: unknown; tab?: unknown } }) => flowRestore(core.agentCaller(caller) ? { ...p, by: 'agent' } : p), // an agent's: marked its own, as its save is
  flowTrash: () => flowTrash(), // laki flow trash
  flowTrashTidy: (p: { now?: number }) => flowTrashTidy(p.now), // tests move the clock
  wsTrashList: () => wsTrashList(), // Settings › Resources › Deleted workspaces
  wsTrashRestore: (p: In<typeof wsTrashRestore>) => wsTrashRestore(p), // its Restore, the delete toast's Undo
  wsTrashRm: (p: In<typeof wsTrashRm>) => wsTrashRm(p), // its Delete, Delete all
  wsTrashTidy: (p: { now?: number }) => wsTrashTidy(p.now), // tests move the clock
  saveBurst: async (p: { n?: number }) => { // a test's: n saves in a row, the writes they made (stateSave.ts' debounce)
    if (!inRig()) throw new Error("a test's daemon only")
    const was = saveWrites()
    for (let i = 0; i < Math.min(Number(p.n) || 100, 10_000); i++) core.save()
    await new Promise(r => setTimeout(r, SAVE_MS * 3))
    return saveWrites() - was
  },
  flowHistory: (p: In<typeof flowHistory>) => flowHistory(p), // the editor's History…: its versions, or one's text (at)
  flowRevert: ({ caller, ...p }: In<typeof flowRevert> & { caller?: { ws?: unknown; tab?: unknown } }) => flowRevert(core.agentCaller(caller) ? { ...p, by: 'agent' } : p), // #14: an agent's is its save: marked, never trusted
  flowStart: ({ caller, ...p }: In<typeof flowStart> & { caller?: { ws?: unknown; tab?: unknown } }) => flowStart(core.agentCaller(caller) ? { ...p, by: 'agent', editor: false } : p), // the CLI in an agent's tab is an agent's start
  flowEvent: ({ caller, ...p }: In<typeof flowEvent> & { caller?: { ws?: unknown; tab?: unknown } }) => flowEvent(core.agentCaller(caller) ? { ...p, by: 'agent', editor: false, agent: core.callerAgent(caller) } : p), // tried as if on an event: an agent's try is an agent's event
  flowStop: async (p: In<typeof flowStop> & { from?: unknown }) => (await runAsk(p, 'stop'), flowStop(p)),
  flowHold: (p: In<typeof flowHold>) => (p?.on === false && notAgent(p, 'resume a workflow run the user paused'), flowHold(p)), // Pause after this block (on: true), Resume (on: false): the user's
  flowFirst: (p: In<typeof flowFirst>) => (notAgent(p, 'move a workflow run ahead of the queue'), flowFirst(p)), // Run First: a queued run goes next
  flowAnswer: (p: In<typeof flowAnswer>) => (notAgent(p, "answer a workflow's question"), flowAnswer(p)),
  flowTest: (p: In<typeof flowTest>) => flowTest(p), // the inspector's Test: one AI call, decision or webhook, alone
  flowGet: (p: In<typeof flowGet>) => flowGet(p),
  flowTrustDiff: (p: In<typeof flowTrustDiff>) => flowTrustDiff(p), // the trust sheet: what you allowed and what's there now; the user's
  flowForget: async (p: In<typeof flowForget> & { from?: unknown }) => (await runAsk(p, 'delete'), flowForget(p)),
  flowTick: (p: { now?: number }) => flowTick(p.now), // tests move the clock
  flowExport: (p: In<typeof flowExport>) => flowExport(p), // W10: a workflow as a clean file to share: its text, what changed, the inputs
  flowImport: (p: In<typeof flowImport>) => flowImport(p), // W10: read one: its inputs, what it would do; nothing saved or run
  flowImportSave: (p: In<typeof flowImportSave>) => flowImportSave(p), // W10: saved as yours with its inputs, turned off
  flowWaitEnd: (p: In<typeof flowWaitEnd>) => flowWaitEnd(p), // W9: a run waiting for a time: Continue now, or Cancel (stops it); the user's
  termAnswer: (p: In<typeof termAnswer>) => termAnswer(p), // S1: Allow this terminal / Deny, from the app's window only (call's check)
  termList: () => core.termList(), // S1: the terminals allowed (Settings › Security › Terminals), the app's window only
  termRevoke: p => (r => (log(`a terminal revoked: ${String(p?.key).split(':')[0]}`), r))(core.termRevoke(p?.key)), // its next call asks again
  clientAdd: (p: Parameters<typeof clientAsk>[1]) => clientAsk('add', p), // T1: a trusted client, once you say yes in Laki's window
  clientRotate: (p: Parameters<typeof clientAsk>[1]) => clientAsk('rotate', p), // a new token (its scopes too), asked the same way
  clientRm: (p: { id: string; from?: unknown }) => (c => (log(`trusted client ${c.label}: revoked`), clientLogMod.clientLogDrop(c.id), c))(clientsMod.clientRm(p.id)), // at once: no ask, it only takes away
  clientList: () => clientsMod.clientList().map(c => ({ ...c, use: clientUseOf(c), today: clientLogMod.callsToday(c.id) })),
  remoteKeep: p => remoteMod.remoteKeep(typeof p?.now === 'number' ? p.now : undefined), // T10: its idle clock starts over (the window's line, the push's Keep)
  clientLog: (p: { id?: string; refused?: boolean }) => ({ lines: p.id ? clientLogMod.clientLogOf(clientsMod.clientFind(p.id).id, p.refused === true).slice(0, 2000) : [], unknown: clientLogMod.unknownTokens() }), // T12: { id, refused? }: what it did, newest first; calls with a token nobody has today // T9, T11: last call, calls, days left, unused; its limits and what it uses of them now
  clientAnswer: (p: In<typeof clientAnswer>) => clientAnswer(p), // the window's Allow / Deny (call's check: the app's token only)
  kcWrapper: (p: { on?: boolean }, c) => (typeof p?.on === 'boolean' && wrapperSet(c, p.on), { on: wrapping(), keychain: keychainOn() }), // keychain.ts: this window wraps the Keychain's values (main's safeStorage), or no longer (the app's token only); none said: only whether this daemon keeps them there (the window asks main only then)
  kcWrapped: (p: { req?: string; value?: unknown; error?: unknown }) => void (w => w && (typeof p?.value === 'string' ? w.ok(p.value) : w.no(new Error(String(p?.error ?? 'refused')))))(wraps.get(String(p?.req))), // its answer to a kcWrap
  clientWho: (p: { byClient?: string }) => (p.byClient ? clientsMod.clientWho(p.byClient) : null), // laki mcp's: the calling client's scopes (call() sets byClient)
  shutdown: p => void setTimeout(() => shutdown(p?.keep === true), 50), // keep: R6, the pty host's terminals go on (laki stop --keep)
} satisfies Record<string, Handler>
export type Api = typeof api
const table: Record<string, Handler> = api // a name looked up at run time

// a settingsSet that changes one of these (sent back unchanged is fine: Settings saves them all)
const changes = (p: Params, keys: (k: string) => boolean) => Object.keys(p ?? {}).some(k => keys(k) && JSON.stringify(p[k]) !== JSON.stringify((core.state.settings as any)?.[k]))
// an agent's: every setting but the look and layout (gates.ts AGENT_SETTINGS_OK); what call() and whoCalls add is no setting
const CALL_KEYS = new Set(['from', 'caller', 'byClient', 'now', 'touchTicket', 'cid'])
const agentSettingsNo = (p: Record<string, unknown>) => changes(p, k => !AGENT_SETTINGS_OK.has(k) && !CALL_KEYS.has(k))
// S11: and what puts something on the internet, or runs later or in every new workspace, as you: a tunnel, a share that
// never ends, a project's scripts, a scheduled task. A shell tab stays (the phone's own terminal: it's the user, signed in)
const SCRIPT_KEYS = ['setup', 'teardown', 'suspend', 'resume', 'run', 'test', 'lint', 'format', 'deploy', 'ticket', 'check', 'actions', 'env', 'mcp'] // mcp: a server is a command agents run
// a projectSet's config replaces the whole: a key left out clears it, an env value sent back masked (S3) is the one kept
const norm = (k: string, v: unknown, cur: any): unknown => {
  const back = (env: object, was: Record<string, unknown> | undefined) => Object.fromEntries(Object.entries(env).map(([n, y]) => [n, y === MASK ? was?.[n] : y]))
  const x = typeof v === 'string' ? v.trim() || undefined : k === 'env' && v && typeof v === 'object' ? back(v, cur?.env) : k === 'mcp' && Array.isArray(v) ? v.map(s => (s?.env && typeof s.env === 'object' ? { ...s, env: back(s.env, (cur?.mcp as { name?: string; env?: Record<string, unknown> }[] | undefined)?.find(c => c?.name === s.name)?.env) } : s)) : (v ?? undefined)
  return x && typeof x === 'object' && !Object.keys(x).length ? undefined : x // none and empty alike
}
const scriptsChange = (p: Params) => (c => !!c && typeof c === 'object' && (cur => SCRIPT_KEYS.some(k => JSON.stringify(norm(k, (Object.entries(c).find(([x]) => x === k) ?? [])[1], cur)) !== JSON.stringify(norm(k, cur?.[k], cur))))((core.state.projects.find(x => x.id === p.id) as any)?.config))(p?.config)
const remoteNo = (method: string, p: Params) =>
  REMOTE_NO.has(method) ||
  (method === 'widgetSet' && (p?.on === true || p?.net === true || p?.source !== undefined)) ||
  (method === 'settingsSet' && changes(p, k => REMOTE_KEYS.test(k))) ||
  (method === 'shareStart' && Number(p?.hours ?? 0) === 0) ||
  (method === 'projectSet' && (scriptsChange(p) || p?.allow !== undefined || p?.alwaysAsk !== undefined)) || // F14: a project's auto-answer rules, F15: its Always ask for: the Mac's own
  (method === 'alertAnswer' && alertMacOnly(p) && BOUND_PICKS.includes(String(p?.choice))) // T13: a bound client's Revoke or Allow this program

// M5: a local client's caller by its process (core.tabOfPeer), for the methods that ask who: what the CLI and laki mcp
// say (from, caller: $LAKI_TAB) only names a tab; a process in a tab is that tab's, an agent's whatever its env says.
// Every local connection, its Origin or not (any tab can read daemon.json's token and say Origin: app://laki), but remote
// access's page (its own token, REMOTE_NO) and the app's (its own token, S1: never looked up). Looked up once per connection as a method first needs it (a WebSocket's
// as it opens), a hook's only without its key (hookWho); nothing found, or the client gone before the answer (its port may be another
// process's by then), is refused: it fails closed. S1: so is one in no tab with no terminal of its own (setsid and a
// double fork out of its tab, launchctl submit): only the app's token (appToken), a terminal of yours or the daemon's
// own children are you (core.tabOfPeer); an agent tab's token is that agent whatever its tree (S12: LAKI_TAB_TOKEN).
// FROM: from is the caller ({ ws, tab }); CALLER: caller is
const FROM = new Set(['wsFork', 'prFix', 'sourceGuess', 'wsPeek', 'wsStat', 'overlapCheck', 'prLog', 'fileWeb', 'speakSum', 'tabPath', 'canvasShot', 'canvasExport', 'canvasKeep', 'canvasMove', 'canvasRm', 'canvasPut', 'canvasRead', 'issueComment', 'issueView', 'baseSync', 'flowDraft', 'wsRestack', 'stackMove', 'saveBurst', 'wsTrashList', 'wsTrashRestore', 'wsTrashRm', 'wsTrashTidy', 'files', 'fileSearch', 'fileRead', 'dbRead', 'artifactList', 'diff', 'commitDiff', 'commits', 'blame', 'turnDiff', 'turnList', 'prFile', 'prDiff', 'prFiles', 'branchCard', 'fileSearchAll', 'kcWrapper', 'kcWrapped', 'mcpImport', 'mcpShareLogs', 'suggest', 'suggestAnswer', 'tabSnooze', 'artifactHosts', 'artifactAllow', 'flowTrustDiff', 'askExplain', 'promptBlame', 'reviewSteps', 'aiCredits', 'scheduleCopy', 'promptQuestions', 'promptImprove', 'gitTidy',
  'gitTidyTick', 'goalSet', 'goalClear', 'flowExport', 'flowImport', 'flowImportSave', 'flowWaitEnd', 'dataBackup', 'dataRestore', 'signIn', 'mcpSignIn', 'keptOpen', 'keptRm',
  'uninstall', 'skillOpen', 'secretKeep', 'secretForget', 'wsSpend', 'prCosts', 'wsRepair', 'folderMove', 'unanswered', 'tabBell', 'remoteKeep', 'clientLog', 'clientAdd', 'clientRotate', 'clientRm', 'clientList',
  'clientAnswer', 'events', 'agentLog', 'agentCalls', 'ticketMint', 'diskUsage', 'diskTidy', 'chatSearch', 'mergeQueueStart', 'mergeQueueStop', 'aiShot', 'aiOpenApp',
  'safeOff', 'reviewMark', 'reviewNotesGet', 'reviewNotesSet', 'archivedKeep', 'termAnswer', 'termList', 'termRevoke', 'screenLock', 'presence', 'remoteLog', 'diagnostics',
  'agentContext', 'agentContextOpen', 'stateOwn', 'aiState', 'aiNew', 'aiStop', 'aiChats', 'aiOpen', 'aiChatRm', 'aiUnqueue', 'aiContinue', 'studioChatRm',
  'voiceText', 'voiceWords', 'voiceSuggest', 'browserGateLog', 'projectClone', 'projectNew', 'wsUpdate', 'stopAll', 'dndSet', 'longStop', 'limits', 'tabDraft', 'tabMode', 'accountRm', 'quotaSourceSet', 'quotaSourceRm', 'tabAccount', 'imageRead', 'tabReopen',
  'hookAdd', 'hookRm', 'hookSecret', 'hookExpose', 'alertShow', 'noticeShow', 'alertAnswer', 'flowFirst', 'flowHold', 'wsSet', 'prompts', 'sideAsk', 'chatList',
  'chatImport', 'turnUndo', 'turnRewind', 'turnFork', 'contextExcise', 'tabHandover', 'secretAsk', 'secretGive', 'elicitAnswer', 'wsTools', 'show', 'linkRm', 'tabSet', 'presetSave', 'wsArchive', 'prAct',
  'prDraft', 'ship', 'shipDraft', 'send', 'screen', 'scheduleSet', 'scheduleRun', 'scheduleRelease', 'flowAnswer', 'widgetSet', 'widgetCheck', 'widgetRun',
  'widgetAction', 'widgetStore', 'widgetDev', 'widgetEmit', 'widgetToolCall', 'widgetNew', 'widgetFromTerm', 'widgetTerm', 'widgetRestore', 'widgetToolAnswer',
  'aiAnswer', 'answer', 'input', 'attach', 'widgetFileSave', 'remoteStart', 'settingsSet', 'memoryCompact', 'projectSet', 'projectTrust', 'memoryAdd',
  'queueClear', 'queueSet', 'queueNow', 'queueResume', 'tunnelStart', 'prReview', 'prComment', 'prSay', 'prThreadReply', 'prThreadResolve', 'prThreads', 'prTalk', 'widgetWrite', 'widgetUndo',
  'aiAsk', 'chatRead', 'shutdown', 'checkAgain', 'checkStop', 'proofShot', 'worktreeImport', 'bgSet', 'sideNew', 'uiReset', 'projectArchive', 'projectAdd',
  'wsBase', 'bgOutput', 'mcpAppCall', 'agentUpdate', 'wsRm', 'projectRm', 'scheduleRm', 'shareStart', 'fileWrite', 'fileNew', 'fileUndo', 'hunkUndo', 'hunkRedo',
  'tabClose', 'openIn', 'gateRestart', 'tabUnbox', 'projectNetAllow', 'aiKey', 'aiEndpointKey', 'aiEndpointTest', 'cliInstall', 'cliRemove', 'remoteStop',
  'remotePair', 'remoteDeviceRm', 'remoteDeviceSet', 'webhookTest', 'telegramSet', 'telegramPair', 'telegramTest', 'telegramLog', 'resourceStop', 'flowTest', 'prAttach', 'prDetach', 'prLabel', 'portKill', 'quickNew',
  'planRm', 'planFileRm', 'noteRm', 'widgetRm', 'noteList', 'noteGet', 'noteFile', 'noteNew', 'noteSave', 'noteRestore', 'noteUpload', 'todoListGet', 'todoListSave',
  'hookTick', 'memoryTick', 'reminderTick', 'storageTidy', 'secretsTidy', 'phoneTick', 'aiTick', 'sleepTick', 'spareTick',
  'archiveIdleTick', 'longTurnTick', 'watchLimits', 'scheduleTick', 'eventTick', 'pendingTick', 'remoteTick', 'archivedTidy', 'shareTick', 'tunnelTick',
  'widgetTick', 'factsTick', 'widgetTrashTidy', 'flowTrashTidy', 'flowTick', 'prViewed', 'aiImage', 'sideState', 'studioChats', 'skillSet', 'accountAdd',
  'accountLogin', 'accountSet', 'tabSleep', 'passkeyOptions', 'passkeyRegister', 'passkeyChallenge', 'passkeyUnlock', 'passkeyPin',
  'shareStop', 'tunnelStop', 'flowStop', 'flowForget', 'widgetGrantRm', 'widgetLogClear', 'planSave', 'logs', 'scriptLogs'])
const CALLER = new Set(['updateIdle', 'tabNew', 'wsNew', 'wsFan', 'run', 'flowSave', 'flowStart', 'flowEvent', 'flowTrust', 'flowPause', 'flowRevert', 'flowRm', 'flowRestore'])
// S5: OPEN: what any caller may call, as it is (reads of the view and of a workspace's own facts, the ticks tests move,
// a connection's own view and size, the hook: hookWho's). Every method of api is in FROM, CALLER or OPEN, checked as
// the daemon loads (below api): a new one is classified, never open by default
const OPEN = new Set(['load', 'keptList', 'agentVersions', 'clientWho', 'voiceModels', 'ping', 'state', 'agentModels', 'memoryRm', 'projectFile', 'branches',
  'csMachines', 'doctor', 'hooksSeen', 'unread', 'seen', 'showDone', 'browse', 'timer', 'browseDone', 'wsRestore',
  'layoutSet', 'layoutMove', 'tabFocus', 'todoAdd', 'todoRm', 'memoryCompactLog', 'cliState', 'reminderAdd', 'reminderSet', 'reminderRm', 'failDismiss',
  'hookList', 'storageInfo', 'apps', 'termShells', 'reorder', 'uiDo', 'imageSave', 'bgGet', 'fileSave', 'progress',
  'prList', 'prRefresh', 'meme', 'aiHelp', 'aiQuestion', 'aiPermission', 'hook', 'worktreeList', 'baseBranches',
  'skills', 'agentCommands', 'issueList', 'usageDays', 'prLabels', 'ghCard',
  'device', 'sim', 'cloudflared', 'usage', 'accounts', 'resources', 'tabWake', 'tunnelCheck',
  'resize', 'view', 'detach', 'remoteCheck', 'widgetRender', 'widgetLogs', 'widgetLog', 'widgetWhat', 'widgetFull', 'widgetTrash',
  'widgetRemix', 'widgetSlug', 'widgetReload', 'widgetFiles', 'widgetPush', 'widgetEvents', 'widgetTools', 'widgetRuns', 'widgetAnnotations',
  'widgetMock', 'planList', 'planNew', 'planGet', 'planFile', 'planUpload', 'planWrite', 'planEdit', 'planUndo', 'flowList', 'flowTrash', 'flowHistory',
  'flowGet'])
const peers = new WeakMap<Socket, ReturnType<typeof core.peerWho>>() // per connection: a CLI call's, laki mcp's, the app's
const trees = new WeakMap<Socket, Promise<void>>() // per connection: its tab's agent looked for (core.treeAgent)
const local = new WeakMap<core.Conn, Socket>() // a WebSocket client but remote access's: its socket
const own = new WeakMap<core.Conn, () => boolean>() // S3: a connection known to be yours (not an agent's process, not remote access's)
const apps = new WeakSet<core.Conn>() // S1: a WebSocket with the app's token: the app's window
const peerOf = (sock: Socket) => {
  let t = peers.get(sock)
  if (!t) {
    const p = (t = core.peerWho(sock.remotePort ?? 0))
    peers.set(sock, p)
    p.catch(() => peers.get(sock) === p && peers.delete(sock)) // not found: asked again at the next call, not refused for good
  }
  return t
}
// S12: who a connection is: the tab its process is found in; with an agent tab's token (known), that tab when its
// process is in no tab or can't be found (a detached child's, a launchd job's: the point of the token), but a process
// found in another tab is that one's (a token read out of another tab's environment names its reader, not its owner)
// why a socket's caller couldn't be told (callerOf), for its refusal and daemon.log: WHO, or otherLaki's
const whyNot = new WeakMap<Socket, string>()
const whySaid = new Set<string>()
const refuseWho = (sock: Socket, method: string) => {
  const why = whyNot.get(sock) ?? core.WHO
  if (why === core.WHO || !whySaid.has(why)) log(`${method} refused: ${why} (port ${sock.remotePort})${why === core.WHO ? '' : ': said once'}`), whySaid.add(why)
  return new Error(why)
}
// a window of another Laki than the one the daemon runs from (a build opened over the installed one's daemon, or the
// other way round): said so, with what to do, where WHO alone was a puzzle. Its "who's calling" stays: App's Restart
// and main's update read it. ponytail: macOS's bundles only (an AppImage's path says no app)
async function otherLaki(pid?: number) {
  if (!pid || process.platform !== 'darwin') return
  const exe = (await core.run('/bin/ps', ['-o', 'comm=', '-p', String(pid)]).catch(() => ({ stdout: '' }))).stdout.trim()
  const app = (x: string) => /^(.*?\.app)\/Contents\//.exec(x)?.[1]
  const theirs = app(exe)
  const ours = app(process.execPath)
  if (!theirs || theirs === ours || !existsSync(join(theirs, 'Contents', 'Resources', 'app', 'out', 'main', 'daemon.js'))) return
  return `couldn't tell who's calling: this window is another Laki (${theirs}) than the one Laki's daemon runs from (${ours ?? process.execPath}). Restart the daemon from this window to use it, or quit this one and open that`
}
const callerOf = async (sock: Socket, known?: Tab) => {
  const who = await peerOf(sock).catch(async (e: Error & { pid?: number }) => (whyNot.set(sock, (await otherLaki(e.pid)) ?? e.message), null))
  const peer = who && who.tab
  if (!known && who?.term) await termAsk(who.term) // S1: a terminal of its own: yours once you allowed it
  return known ? (peer && peer.id !== known.id ? peer : known) : peer
}
// S1: a process in no tab with a terminal of its own may be an agent that left its tab and gave itself a pty (script,
// expect, a tmux server): its first call that asks who waits (60 s at most) for Allow this terminal in Laki's window,
// once per terminal (core.termOk: its tty and its session's leader). Calls made together share the one ask; the app's
// windows alone see it and answer (termAnswer, the app's token). No window: refused at once, saying why
const TERM_WAIT = () => Number(process.env.LAKI_TERM_WAIT) || 60_000
const termAsks = new Map<string, { msg: { ev: 'termAsk'; req: string }; done: Promise<boolean>; answer: (allow: boolean) => void }>() // by the terminal's key
const NO_TERM = "this terminal isn't allowed to act as you yet"
async function termAsk(term: core.Term) {
  if (core.termOk(term)) return core.termSeen(term) // its last call (Settings › Security › Terminals; 12 hours without one: asked again)
  let a = termAsks.get(term.key)
  if (!a) {
    const windows = [...core.clients].filter(c => apps.has(c))
    if (!windows.length) throw new Error(`${NO_TERM}, and Laki's window isn't open to allow it: open Laki, then try again`)
    const msg = { ev: 'termAsk' as const, req: randomBytes(8).toString('hex'), tty: term.tty, cmd: term.cmd, chain: term.chain }
    let answer = (_: boolean) => {}
    const done = new Promise<boolean>(ok => {
      const timer = setTimeout(() => ok(false), TERM_WAIT())
      answer = allow => (clearTimeout(timer), ok(allow))
    }).then(allow => {
      termAsks.delete(term.key)
      if (allow) core.termAllow(term)
      for (const c of core.clients) if (apps.has(c)) c.send({ ev: 'termDone', req: msg.req })
      return allow
    })
    termAsks.set(term.key, (a = { msg, done, answer }))
    for (const c of windows) c.send(msg)
    log(`a terminal asks to act as you: ${term.tty} (${term.chain.join(' < ')})`)
  }
  if (!(await a.done)) throw new Error(`${NO_TERM}: Allow it in Laki's window (it asked there), then try again`)
}
const termAsksTo = (c: core.Conn) => apps.has(c) && (termAsks.forEach(a => c.send(a.msg)), clientAsks.forEach(a => c.send(a.msg)), clientExpiring(c)) // a window that opened meanwhile

// T1: a trusted client (clients.ts) made, or rotated with its scopes, only once you say yes in Laki's window: clientAsk to
// the app's windows alone, answered by clientAnswer with the app's token (call() checks it, as termAnswer's), else no in
// TERM_WAIT. Asked from your own terminal (S1's: allowed) or the app; never from a tab (an agent's is AGENT_NO, and a
// shell tab's typing may be an agent's: #1), a client's token (not a scope: clientNo) or remote access (REMOTE_NO). No
// window: refused at once. #TODO: Settings › Trusted clients lists them, with add, rotate and revoke (the app's own ask)
const clientAsks = new Map<string, { msg: { ev: 'clientAsk'; req: string }; answer: (allow: boolean, never?: boolean, bind?: boolean) => void }>()
async function clientAsk(what: 'add' | 'rotate', p: { from?: { tab?: unknown }; id?: unknown; label?: unknown; scopes?: unknown; projects?: unknown; expires?: unknown; limits?: unknown; bind?: unknown }) {
  if (p.from?.tab) throw new Error("a trusted client is added from your own terminal, not from a Laki tab (an agent may be typing there)")
  const was = what === 'rotate' ? clientsMod.clientFind(p.id) : undefined
  const label = was?.label ?? clientsMod.labelOf(p.label)
  const scopes = was && p.scopes === undefined ? was.scopes : clientsMod.scopesOf(p.scopes)
  // only these projects (ids, names or paths; all: every one again), else the ones it had; shown on the card
  const said = p.projects === undefined || p.projects === null || p.projects === '' ? undefined : (Array.isArray(p.projects) ? p.projects : String(p.projects).split(',')).map(x => String(x).trim()).filter(Boolean)
  const projects = said ? (said.length === 1 && said[0] === 'all' ? undefined : [...new Set(said.map(x => core.findProject(x).id))]) : was?.projects
  if (!was && clientsMod.clientList().some(c => c.label.toLowerCase() === label.toLowerCase())) throw new Error(`${label} is a client already: laki client rotate gives it a new token`)
  // T9: its token lasts 90 days (or --expires), from now; never only if you pick that on the card. T11: its limits (a
  // rotate keeps the ones it had unless it names new ones)
  const asked = clientsMod.expiresOf(p.expires)
  const limits = clientsMod.limitsOf(p.limits, was ? clientsMod.limitsFor(was) : clientsMod.LIMITS)
  const windows = [...core.clients].filter(c => apps.has(c))
  if (!windows.length) throw new Error(`Laki's window isn't open to allow ${label}: open Laki, then try again`)
  const msg = { ev: 'clientAsk' as const, req: randomBytes(8).toString('hex'), what, label, scopes: scopes.map(s => `${s}: ${clientsMod.SCOPES[s]}`), ...(projects && { projects: projects.map(id => core.state.projects.find(x => x.id === id)?.name ?? id) }), days: asked === 'never' ? clientsMod.EXPIRE_DAYS : asked, ...(asked === 'never' && { never: true }), limits: `${limits.wsPerHour} workspaces an hour, ${limits.agentsAtOnce} agents at once, ${limits.sendsPerMinute} messages a minute`, file: clientsMod.tokenPath(was?.id ?? clientsMod.clientIdFor(label)), ...(p.bind === true && { bind: true }) }
  log(`trusted client ${label}: ${what} asked in the window (${scopes.join(', ') || 'reads only'})`)
  let never = false
  let bind = p.bind === true // T13: --bind, or the card's Allow, bound
  const allow = await new Promise<boolean>(ok => {
    const timer = setTimeout(() => ok(false), TERM_WAIT())
    clientAsks.set(msg.req, { msg, answer: (a, n, b) => (clearTimeout(timer), (never = !!n && asked === 'never'), (bind ||= !!b), ok(a)) })
    for (const c of windows) c.send(msg)
  })
  clientAsks.delete(msg.req)
  for (const c of core.clients) if (apps.has(c)) c.send({ ev: 'clientDone', req: msg.req })
  if (!allow) throw new Error(`${label} wasn't ${what === 'add' ? 'added' : 'given a new token'}: not allowed in Laki's window`)
  if (was && !clientsMod.clientList().some(c => c.id === was.id)) throw new Error(`${label} was revoked while its new token waited for Allow: laki client add makes it again`)
  const made = clientsMod.clientMint(label, scopes, was?.id, projects, { expires: never ? 'never' : asked === 'never' ? clientsMod.EXPIRE_DAYS : asked, limits, bind })
  log(`trusted client ${label}: ${what === 'add' ? 'added' : 'rotated'} (${scopes.join(', ') || 'reads only'}${projects ? `; projects ${projects.join(', ')}` : ''})`)
  return made
}
const clientAnswer = (p: { req?: unknown; allow?: unknown; never?: unknown; bind?: unknown }) => void clientAsks.get(String(p?.req))?.answer(p?.allow === true, p?.never === true, p?.bind === true) // never: the card's Allow, never expires (only offered when --expires never asked)
// T1: a trusted client's call: the tab its process runs in when it's in one (S12's rule: a token read out of a file
// names its reader, not its owner), for what asks who; else the client, within its scopes (clientNo), as itself: what
// its env says (from, caller) is dropped, byClient (its id) set; call() drops any byClient an RPC says. A process that
// can't be found is refused (WHO). Each call that changed something or was refused: a line in daemon.log
const clientPeers = new WeakMap<Socket, Promise<Tab | undefined>>()
async function clientCalls(sock: Socket, method: string, p: unknown, c: clientsMod.Client) {
  if (c.bind || c.bound) await clientBound(sock, method, p, c) // T13: first, whatever it calls: a process in a tab with it is another program too
  if (takesFrom(method) || CALLER.has(method)) {
    if (!clientPeers.has(sock)) clientPeers.set(sock, core.peerTab(sock.remotePort ?? 0)) // once per connection (laki mcp keeps one), as peerOf
    const tab = await clientPeers.get(sock)!.catch(() => (clientPeers.delete(sock), null))
    if (tab === null || sock.readableEnded || sock.destroyed) {
      log(`client ${c.label}: ${method} refused: ${core.WHO} (port ${sock.remotePort})`)
      throw new Error(core.WHO)
    }
    if (tab) {
      log(`client ${c.label}'s token from a process in ${tab.id}: that tab's call`)
      return whoCalls(sock, method, p)
    }
  }
  const o: Record<string, unknown> = { ...(p && typeof p === 'object' ? p : {}), from: undefined, caller: undefined, byClient: c.id }
  try {
    if (clientsMod.expired(c)) throw new Error(`${c.label}'s token expired on ${new Date(clientsMod.expiryOf(c)!).toDateString()}: laki client rotate ${c.id} gives it a new one`)
    clientsMod.clientUsed(c.id)
    clientNo(method, o, c)
  } catch (e) {
    clientLine(method, o, e)
    throw e
  }
  return o
}
// T13: a bound client's call: the program it comes from (its process by its socket, once per connection) is the one
// its token is bound to, else refused, a line in its log and one notice per program in Laki's window: Revoke, or Allow
// this program (it's bound to that one then; the Mac's choices, not remote access's). A caller that can't be placed:
// refused (fails closed)
const clientProgs = new WeakMap<Socket, Promise<clientsMod.Prog | undefined>>()
const boundTold = new Set<string>() // client id and program: its notice sent
const BOUND_PICKS = ['Revoke', 'Allow this program']
const ownExe = (() => { try { return realpathSync(process.execPath) } catch { return process.execPath } })() // Laki's helper (or node): its CLI's calls are their starter's
async function clientBound(sock: Socket, method: string, p: unknown, c: clientsMod.Client) {
  if (!clientProgs.has(sock)) clientProgs.set(sock, core.peerPid(sock.remotePort ?? 0).then(pid => clientsMod.progBehind(pid, ownExe)).catch(() => undefined)) // through laki mcp: the program that started it
  const prog = await clientProgs.get(sock)!
  const why = prog ? clientsMod.bindCheck(c, prog) : `${c.label}'s token is bound to its program, and Laki can't tell which program this call came from: refused`
  if (!why) return
  clientLine(method, { ...(p && typeof p === 'object' ? p : {}), byClient: c.id }, new Error(why))
  if (prog) boundNotice(c, prog)
  throw new Error(why)
}
function boundNotice(c: clientsMod.Client, prog: clientsMod.Prog) {
  const k = `${c.id}\n${prog.path}\n${prog.team ?? ''}`
  if (boundTold.has(k)) return
  boundTold.add(k)
  const name = clientsMod.progName(prog.path)
  const text = `A call with ${c.label}'s token came from ${name} (${prog.path}${prog.team ? `, team ${prog.team}` : ''}), not ${c.bound?.name ?? 'its program'}: refused. Revoke its token if you didn't give it to ${name}.`
  void Promise.resolve(alertShow({ title: `${c.label}: another program`, text, choices: BOUND_PICKS }, 'notice', 'Laki', undefined, BOUND_PICKS))
    .then(a => {
      boundTold.delete(k) // answered or gone: its next refusal tells again
      const choice = (a as { choice?: string }).choice
      if (!clientsMod.clientList().some(x => x.id === c.id)) return
      if (choice === 'Revoke') clientsMod.clientRm(c.id), clientLogMod.clientLogDrop(c.id), log(`trusted client ${c.label}: revoked (another program used its token)`)
      else if (choice === 'Allow this program') clientsMod.clientBindTo(c.id, prog), log(`trusted client ${c.label}: bound to ${name} now`)
    })
    .catch(() => boundTold.delete(k))
}
// T1: what a trusted client may call: the reads (CLIENT_READ) and its scopes' methods (CLIENT_SCOPE). Without cmd: agents
// only (no command, terminal, command profile or none; no terminal's screen or send, no ! line, no keys without Enter);
// without yolo: no agent that never asks, by the mode it names or its profile's (as an agent's own laki new: agentNoCmd),
// none outside its sandbox, no message into one running so (a prompt there is as strong as a command). No gate overridden
// (force) and no secret check skipped. What asks you in the app still does: a handler's own asks, Touch ID
type ClientCall = { kind?: unknown; preset?: unknown; presets?: unknown; cmd?: unknown; perm?: unknown; sandbox?: unknown; target?: unknown; enter?: unknown; text?: unknown; force?: unknown; allowSecrets?: unknown; codespace?: unknown; forkOf?: unknown; resume?: unknown; id?: unknown; ws?: unknown; project?: unknown }
// T1: a trusted client's call is held by the rules agents already pass, a scope lifting one named refusal: the method
// (gates.ts clientMethod: the reads, its scopes' methods), Recording mode (hiddenNo), then without cmd a command of its
// own (core.ownCmd), a terminal's screen or send, keys without Enter, editing keys or a ! line (bangNo, boxNo's);
// without yolo an agent that never asks (core.startsAskless, as an agent's laki new; per preset for a race) or outside
// its sandbox, or a send into one running so (a prompt there is as strong as a command). Never force or allowSecrets
// (core.gated's "never overrides a gate"), nor a codespace (billed). An ask's answer is core.send's own rule (agentSend
// sets agent for a client); what asks you in the app still does
function clientNo(method: string, p: ClientCall, c: clientsMod.Client) {
  const has = (s: string) => (c.scopes as string[]).includes(s)
  const no = (what: string, scope?: string) => {
    throw new Error(`${c.label} can't ${what}: ${scope ? `that takes the ${scope} scope (it has ${c.scopes.join(', ') || 'reads only'}): laki client rotate ${c.id} --scopes …` : 'no trusted client can (do it in Laki)'}`)
  }
  const m = clientMethod(method, c.scopes)
  if (m) no(`call ${method}`, m.scope)
  clientHidden(method, p)
  clientProject(method, p, c)
  if (p.force === true || (p.allowSecrets !== undefined && p.allowSecrets !== false)) no('override a gate or the secret check') // any method's, by the parameter: one that gains a force later too
  if (method === 'wsNew' || method === 'wsFan' || method === 'tabNew') {
    if (p.codespace !== undefined) no('start a cloud workspace (a codespace, billed to you)')
    // a chat by its id (claude's --resume, --fork-session) may be another project's or a hidden one's; no tab says whose
    if (p.forkOf !== undefined || p.resume !== undefined) no('fork or resume a chat by its id (it may be any project\'s)')
    const tab = method === 'tabNew'
    for (const preset of method === 'wsFan' && Array.isArray(p.presets) ? p.presets : [p.preset]) {
      const q = { preset: typeof preset === 'string' && preset ? preset : tab ? 'shell' : undefined, cmd: typeof p.cmd === 'string' ? p.cmd : undefined, perm: typeof p.perm === 'string' ? p.perm : undefined } // a tab with none: a shell (tabSpec's)
      if (!has('cmd') && core.ownCmd(q)) no('start a command of its own (--cmd, or a command profile)', 'cmd')
      if (!has('yolo') && (core.startsAskless(q) || p.sandbox === false)) no(`start an agent that never asks (bypass permissions, or approvals off) or outside its sandbox`, 'yolo')
    }
  }
  if (method === 'send' || method === 'screen') {
    const t = core.resolveTarget(String(p.target ?? ''))
    if (!has('cmd') && !core.tracked(t)) no(`${method === 'send' ? 'send to' : 'read'} ${t.name}, a terminal`, 'cmd')
    if (method === 'send' && !has('cmd')) (why => why && no(why, 'cmd'))(p.enter === false ? 'send keys without Enter' : bangNo(String(p.text ?? ''), t.name))
    if (method === 'send' && !has('yolo') && core.tabNeverAsks(t)) no(`send to ${t.name}: it runs in a mode that never asks`, 'yolo')
  }
  clientLimit(method, p, c)
}
// T11: a client's limits (clients.ts Limits), after its scopes: workspaces and agent tabs it starts in a sliding hour
// (wsNew, wsFan: each fanned agent, tabNew with an agent), its agents running or waiting at once (its workspaces' agent
// tabs, read from the state: right after a restart too), its messages in a sliding minute. Counted as a call is let
// through (one that then fails still counts). A refusal says which limit and when it frees; daemon.log once a minute per
// client, the window one quiet line the first time in an hour. Reads aren't limited
const clientUse = new Map<string, { ws: number[]; sends: number[]; logged?: number; told?: number }>()
const SEND_MS = (inRig() && Number(process.env.LAKI_CLIENT_SEND_MS)) || 60_000 // a test's daemon: a shorter minute
function clientLimit(method: string, p: ClientCall, c: clientsMod.Client) {
  const lim = clientsMod.limitsFor(c)
  const now = Date.now()
  const u = clientUse.get(c.id) ?? { ws: [], sends: [] }
  clientUse.set(c.id, u)
  u.ws = u.ws.filter(at => now - at < 3600_000)
  u.sends = u.sends.filter(at => now - at < SEND_MS)
  const at = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', ...(ms - now < 120_000 && { second: '2-digit' }), hourCycle: 'h23' })
  const over = (text: string) => {
    if (now - (u.logged ?? 0) >= 60_000) (u.logged = now), log(`client ${c.label}: ${method} refused: ${text}`)
    if (now - (u.told ?? 0) >= 3600_000) (u.told = now), broadcastApps({ ev: 'clientQuiet', text: `${c.label} hit a limit: ${text}` })
    throw new Error(`${c.label} reached its limit of ${text}`)
  }
  if (method === 'send') {
    if (u.sends.length >= lim.sendsPerMinute) over(`${lim.sendsPerMinute} messages a minute: next at ${at(u.sends[0] + SEND_MS)}`)
    u.sends.push(now)
    return
  }
  const agents = method === 'wsFan' && Array.isArray(p.presets) ? p.presets.length : method === 'tabNew' ? ((name, pr) => (pr ? pr.agent !== 'command' : isAgent(name)) ? 1 : 0)(String(p.preset ?? ''), core.presetNamed(String(p.preset ?? ''))) /* an agent's own name starts it too (tabSpec) */ : method === 'wsNew' ? (p.preset === 'none' || p.preset === 'shell' ? 0 : 1) : 0
  if (!agents && method !== 'wsNew') return
  const count = Math.max(1, agents)
  if (count > lim.wsPerHour) over(`${lim.wsPerHour} workspaces an hour (this one asks for ${count})`)
  if (u.ws.length + count > lim.wsPerHour) over(`${lim.wsPerHour} workspaces an hour${count > 1 ? ` (this one asks for ${count})` : ''}: next at ${at(u.ws[u.ws.length + count - lim.wsPerHour - 1] + 3600_000)}`)
  const mine = new Set(core.state.workspaces.filter(w => w.client === c.label && !w.archived).map(w => w.id))
  const live = core.state.tabs.filter(t => mine.has(t.workspace) && t.kind === 'agent' && ['running', 'waiting'].includes(core.tabStatus(t.id))).length
  if (agents && live + agents > lim.agentsAtOnce) over(`${lim.agentsAtOnce} agents at once (${live} running or waiting${agents > 1 ? `, this one asks for ${agents}` : ''}): one frees as an agent's turn ends or its workspace is archived`)
  for (let i = 0; i < count; i++) u.ws.push(now)
}
const broadcastApps = (m: object) => { for (const c of core.clients) if (apps.has(c)) c.send(m) }
// what a client uses of its limits now: workspaces in the last hour, agents running or waiting, messages in the last minute
function clientUseOf(c: { id: string; label: string }) {
  const now = Date.now()
  const u = clientUse.get(c.id)
  const mine = new Set(core.state.workspaces.filter(w => w.client === c.label && !w.archived).map(w => w.id))
  return { wsHour: u?.ws.filter(at => now - at < 3600_000).length ?? 0, agents: core.state.tabs.filter(t => mine.has(t.workspace) && t.kind === 'agent' && ['running', 'waiting'].includes(core.tabStatus(t.id))).length, sendsMinute: u?.sends.filter(at => now - at < SEND_MS).length ?? 0 }
}
// T9: a client whose token ends within 7 days: one quiet line in the window, once a day each (as a window connects)
const expiryTold = new Map<string, number>()
function clientExpiring(c: core.Conn) {
  const now = Date.now()
  for (const x of clientsMod.clientList())
    if (x.daysLeft !== undefined && x.daysLeft <= 7 && now - (expiryTold.get(x.id) ?? 0) >= 86400_000) {
      expiryTold.set(x.id, now)
      c.send({ ev: 'clientQuiet', text: x.daysLeft ? `${x.label}'s token ends in ${x.daysLeft} day${x.daysLeft === 1 ? '' : 's'}: laki client rotate ${x.id}` : `${x.label}'s token has ended: laki client rotate ${x.id}` })
    }
}
// T1: what a client's call names, by the parameter its method reads (gates.ts CLIENT_WS): a project, or a workspace
// (a send's or screen's target's: its tab's) and the words a missing one gets
const quiet = <T,>(f: () => T) => { try { return f() } catch { return undefined } }
function clientNamed(method: string, p: ClientCall): { project?: Project; ws?: Workspace; gone?: string } {
  const key = CLIENT_WS[method]
  if (key === 'project') return { project: quiet(() => core.findProject(String(p.project ?? ''))), gone: `no project ${String(p.project ?? '')}` }
  if (key === 'target') {
    const ref = String(p.target ?? '')
    const ws = core.state.workspaces.find(w => w.id === quiet(() => core.resolveTarget(ref))?.workspace)
    return { ws, gone: ref.startsWith('@') ? `no agent is named ${ref} (laki agents lists the names)` : `no workspace ${ref.split('/')[0]}` }
  }
  if (key === 'id' || key === 'ws') return { ws: quiet(() => core.findWs(String(p[key] ?? ''))), gone: `no workspace ${String(p[key] ?? '')}` }
  return {}
}
// T1: a client kept to some projects: a call into another (a new workspace's project, the workspace or tab it names)
// is refused; its state lists only its own (onlyProjects)
function clientProject(method: string, p: ClientCall, c: clientsMod.Client) {
  if (!c.projects) return
  const n = clientNamed(method, p)
  const proj = n.project?.id ?? n.ws?.project
  if (proj && !c.projects.includes(proj)) {
    const name = (id: string) => core.state.projects.find(x => x.id === id)?.name ?? id
    throw new Error(`${c.label} works in ${c.projects.map(name).join(', ')} only, not ${name(proj)}: laki client rotate ${c.id} --projects …`)
  }
}
// T1: Recording mode for a client: hiddenNo (no workspace of its own) on the workspace its call names, a private project
// for a new one, in a missing one's words; state is recorded() already
function clientHidden(method: string, p: ClientCall) {
  if (!core.state.settings?.recording) return
  const n = clientNamed(method, p)
  if (n.project?.private || (n.ws && phoneMod.hidden(n.ws))) throw new Error(n.gone)
}
function clientLine(method: string, p: Record<string, unknown>, e?: unknown) {
  // T12: its own log (clientLog.ts): the workspace, tab or project it named (the parameter its method reads), never text
  const key = CLIENT_WS[method]
  const target = key ? (v => (typeof v === 'string' && v ? v.slice(0, 120) : undefined))(p[key]) : undefined
  clientLogMod.clientDid(String(p.byClient), { method, ...(target && { target }), ok: e === undefined, ...(e !== undefined && { why: core.firstLine(e).slice(0, 200) }) }, CLIENT_READ.has(method))
  if (e === undefined && CLIENT_READ.has(method)) return // reads aren't in daemon.log (as agentLog's)
  log(`client ${clientsMod.clientName(p.byClient)}: ${method}${(w => (w ? ` (${w})` : ''))(agentWhat(p))}${e === undefined ? '' : ` refused: ${core.firstLine(e)}`}`)
}
// keychain.ts' wrapping, by an app window that can (kcWrapper: main's safeStorage, a Developer ID build): a kcWrap
// event each over its socket, answered by kcWrapped; WRAP_WAIT (3 s) at most, else keychain.ts keeps the value plain, or
// unread. The value goes to the window and back only (its socket is the app's, on 127.0.0.1); never logged
const wrappers = new Set<core.Conn>()
const wraps = new Map<string, { ok: (v: string) => void; no: (e: Error) => void }>()
const WRAP_WAIT = () => Number(process.env.LAKI_WRAP_WAIT_MS) || 3000
function wrapVia(op: 'wrap' | 'unwrap', value: string) {
  const c = [...wrappers].find(w => core.clients.has(w))
  if (!c) return Promise.reject(new Error('no app window'))
  const req = randomBytes(8).toString('hex')
  return new Promise<string>((ok, no) => {
    const done = () => (clearTimeout(timer), wraps.delete(req))
    const timer = setTimeout(() => (done(), no(new Error('the app took too long'))), WRAP_WAIT())
    wraps.set(req, { ok: v => (done(), ok(v)), no: e => (done(), no(e)) })
    c.send({ ev: 'kcWrap', req, op, value })
  })
}
function wrapperSet(c: core.Conn | undefined, on: boolean) {
  if (c) on ? wrappers.add(c) : wrappers.delete(c)
  for (const w of wrappers) if (!core.clients.has(w)) wrappers.delete(w)
  setWrapper(wrappers.size ? wrapVia : undefined)
}
// the app's answer (its token only: call() checks before anyone is looked up)
const termAnswer = (p: Params) => void [...termAsks.values()].find(a => a.msg.req === p?.req)?.answer(p?.allow === true)
// the CLI's own question while its call waits (not a method of api: it reads the socket, as appPair does)
const termHeld = async (sock: Socket) => (who => !!who?.term && termAsks.has(who.term.key))(await core.peerWho(sock.remotePort ?? 0).catch(() => undefined))
// S7: what Recording mode keeps from an agent in another workspace: the state's private rows, a private workspace's
// kept turns (their prompts, their diffs) and its diff (laki diff, MCP's laki_diff and laki://ws/<id>/diff); its files,
// database, commits, blame and artifacts by readsOwn's hiddenNo (OWN_READS), its screen and a send by crossAsk's
const RECORDED = new Set(['state', 'turnList', 'turnDiff', 'diff'])
// a workspace Recording mode hides is none to a caller outside it (an agent of another workspace; a trusted client, with
// none of its own: clientHidden), in a missing one's words
const hiddenNo = (me: string | undefined, ws: Workspace | undefined, ref: string) => {
  if (ws && ws.id !== me && phoneMod.hidden(ws)) throw new Error(`no workspace ${ref}`)
}
const turnsSeen = (p: Params) => {
  const me = core.agentCaller(p?.from)
  if (!me) return
  // resolved as the method resolves it (findWs, findTab: an id's unique prefix too), else a prefix would pass unseen
  let ws: Workspace | undefined
  try {
    ws = p?.ws !== undefined ? core.findWs(String(p.ws)) : core.findWs(core.findTab(String(p?.tab ?? '')).workspace)
  } catch {} // none: the method's own error says so
  hiddenNo(me, ws, String(p?.ws ?? p?.tab ?? ''))
}
// S7: the state too while Recording mode hides something (only then: every laki ls would pay the lookup)
const takesFrom = (method: string) => FROM.has(method) || (RECORDED.has(method) && !!core.state.settings?.recording && (core.state.workspaces.some(w => w.private) || core.state.projects.some(x => x.private)))
// Laki AI asked by an agent (laki ai from its tab) acts as that agent, not as you: each call it makes carries the
// agent's from (caller), as whoCalls gives the agent's own, and passes agentNo; so the asks (rm, another workspace's
// tabs) and the refusals are the ones the agent's own call gets. Its message says who asked, and never waits in the
// queue (a queued one runs with the rpc of the ask before it: yours)
// Laki AI's tools as their asker calls: the Mac's (a window, the CLI) one rpc, each remote access socket its own (its
// gates), the same one each time, so a message queued behind another's ask runs with its own sender's (ai.ts drain)
// and one sender's in a row stay one ask
const localAi = (method: string, params: unknown) => call(method, params) as Promise<any>
aiHooks.local = localAi // ai.ts: the queue it keeps across a restart runs with it
aiResume() // what you'd sent to the AI page's chat before a restart goes now
const remoteAi = new WeakMap<core.Conn, typeof localAi>()
const aiRpcOf = (c?: core.Conn) => (!c?.remote ? localAi : (remoteAi.get(c) ?? (r => (remoteAi.set(c, r), r))((method: string, params: unknown) => call(method, params, c) as Promise<any>)))
const asAgent = (from: Params) => (method: string, params: Params) => {
  method = oldName(method)
  const me = { ws: from.ws, tab: from.tab }
  const o = params && typeof params === 'object' ? params : {}
  const p = takesFrom(method) ? { ...o, from: { ...(o.from && typeof o.from === 'object' ? o.from : {}), ...me } } : CALLER.has(method) ? { ...o, caller: me } : o
  try {
    agentNo(method, p)
  } catch (e) {
    agentLine(method, p, e)
    throw e
  }
  return call(method, p) as Promise<any>
}
function byAgent<T extends { text?: string; queue?: boolean }>(from: Params, p: T): T {
  const tab = core.state.tabs.find(t => t.id === from.tab)
  const ws = core.state.workspaces.find(w => w.id === tab?.workspace)
  return { ...p, chat: agentChat(String(from.tab)), queue: false, text: `[Asked by the agent ${tab?.name ?? 'in a tab'} in the workspace ${ws?.name ?? ws?.id ?? '?'}, not by the user: act with that agent's rights]\n${p.text ?? ''}` }
}
async function whoCalls<P>(sock: Socket, method: string, p: P, known?: Tab, app = false): Promise<P | Params> {
  const from = takesFrom(method)
  if (!from && !CALLER.has(method)) return p
  if (app) return p // S1: the app's token: yours, no lookup; a from it says only makes it stricter
  const tab = await callerOf(sock, known)
  if (tab === null || sock.readableEnded || sock.destroyed) throw refuseWho(sock, method) // a legit caller refused shows in daemon.log
  const o: Params = p && typeof p === 'object' ? { ...p } : {}
  const said = from ? o.from : o.caller // a process in no tab: what its env says (the CLI's caller())
  // #14: a shell tab's agent, whatever runs in front; once per connection, as its peer (a window's keys are calls)
  if (!trees.has(sock)) trees.set(sock, core.treeAgent(tab || core.state.tabs.find(t => t.id === fromTab(said))))
  await trees.get(sock)
  if (!tab) return p
  const me = { ws: tab.workspace, tab: tab.id }
  return from ? { ...o, from: { ...(o.from && typeof o.from === 'object' ? o.from : {}), ...me } } : { ...o, caller: me }
}
// from: FROM's (whoCalls'), caller: CALLER's; the other one an RPC says only makes it stricter
const notAgent = (p: Params, what: string) => {
  if (core.agentCaller(p.from) ?? core.agentCaller(p.caller)) throw new Error(`an agent can't ${what}: it's the user's (ask them)`)
}
// a sandboxed agent's calls: what it starts is sandboxed too, and nothing of its own runs outside the sandbox: no
// terminal (a shell tab or workspace, keys or a send into one, a ! line that Claude Code or Codex runs as a command), no
// Run ▾ action (its script reads the worktree the agent writes). A command it asks for runs once you allow it (tabNew's
// cmdAsk). ponytail: the Done check's scripts, a scheduled task's agent (its profile's sandbox) and git hooks a repo keeps
// in its tree (husky's core.hooksPath) still run outside it, as the user
// the editor's and Changes' writes (files.ts): the daemon's own, outside any sandbox and any agent's permission prompts
const FILE_EDITS = new Set(['fileWrite', 'fileNew', 'fileUndo', 'hunkUndo', 'hunkRedo'])
// S7: what runs a file it wrote as a page or a program: its default app, or a browser (its page's scripts, on file://)
const fileApp = (app: unknown) => app === 'default' || (typeof app === 'string' && Object.hasOwn(core.BROWSERS, app))
const GIT_PATH = /(^|[\\/])\.git([\\/]|$)/i // .git/config, .git/hooks: what git runs as you
// what a message typed into an agent may not hold (boxNo's, a client's without cmd: clientNo): editing keys and other
// controls (arrows, Backspace, ⌃U…: with them `a!`, ←, ⌫ leaves a ! first, in one call or over several; core's noKeys
// strips them before typing, C1's too, so \x01!cmd would land as !cmd), and a ! line (claude's and codex's command mode)
const bangNo = (text: string, name: string) =>
  /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(text) ? `send editing keys into ${name} (they could make a ! line its agent runs as a command)` : /(?:^|[\r\n])[ \t]*!/.test(text) ? `send a ! line (${name}'s agent runs it as a command)` : undefined
function boxNo(method: string, p: Params) {
  if (!core.boxedCaller(p.caller) && !core.boxedCaller(p.from)) return
  const no = (what: string) => {
    throw new Error(`a sandboxed agent can't ${what}: it would run outside its sandbox (ask the user)`)
  }
  if (method === 'tabNew' && (p.kind === 'shell' || (!p.kind && !(typeof p.cmd === 'string' && p.cmd.trim()) && (!p.preset || p.preset === 'shell')))) no('open a terminal')
  if (method === 'wsNew' && (p.preset || core.state.settings?.agent) === 'shell') no('open a terminal') // a race's: refused as no agent (wsFan)
  if (method === 'quickNew' && p.kind !== 'browsers') no('open a terminal') // S5: a Terminals workspace's
  if (method === 'openIn' && p.file && fileApp(p.app)) no('open a file in a browser or with its default app') // S7
  if ((method === 'tabNew' || method === 'wsNew' || method === 'wsFan') && p.sandbox !== false) p.sandbox = true // false: agentNo's refusal; an agent without one (grok…): modelCheck's
  // a fork starts what its workspace's resumable claude tab is (its mode, its sandbox), else a terminal: a sandboxed one's own
  // workspace's only (agentNo's; hidden: none, first), and only into a sandbox
  if (method === 'wsFork') (ws => (hiddenNo(core.agentCaller(p.from), ws, String(p.id ?? '')), ws.id === core.agentCaller(p.from) && core.forkAgent(ws.id)?.sandbox !== true && no('fork a workspace into a terminal or an agent outside a sandbox')))(core.findWs(String(p.id ?? '')))
  if (method === 'run') no('start a Run ▾ action')
  if (method === 'wsUpdate') no('update a branch through Laki (the merge and its git hooks run outside its sandbox)')
  if (method === 'projectAdd') no('add a project (a repo it made, its hooks and config run as you once a workspace starts there)')
  if (method === 'tabReopen') no('reopen a closed tab (a terminal, or an agent outside its sandbox)')
  if (FILE_EDITS.has(method)) no('change files through Laki (the daemon writes them, not its sandbox)')
  if (method === 'wsRm' || method === 'projectRm' || method === 'scheduleRm') no(`remove a ${method === 'wsRm' ? 'workspace' : method === 'projectRm' ? 'project' : 'scheduled task'}`)
  if (method === 'send' || method === 'input') {
    const tab = core.resolveTarget(String((method === 'send' ? p.target : p.tab) ?? ''))
    if (!(tab.kind === 'agent' && core.tracked(tab))) no(method === 'send' ? `send into ${tab.name}, a terminal` : `type into ${tab.name}, a terminal`)
    const why = bangNo(String((method === 'send' ? p.text : p.data) ?? ''), tab.name)
    if (why) no(why)
  }
}
// M5: the user's alone, from an agent's tab (by its process): answering an ask (an extension's, Laki AI's, an agent's
// menu: its own included), an extension's files, a PR review or comment (gh posts it as you), remote access, memory's compaction (N11: it goes to a model), the settings remote access can't change either, and keys
// into a tab whose agent asks something (they'd answer it). N15: a project's trust and its config (setup, teardown, run,
// env, actions, PR switches: what runs in every new workspace, outside the agent's mode) and the memory list every
// agent starts with (an agent adds learned ones through memoryAdd, never the user's: --mine); its notes, name, groups
// and looks stay an agent's to change, and projectTrust's read (no hash). prThreads' all and prTalk: everyone's
// comments, for you to read; an agent gets only trusted reviewers' (autoPR's rule). laki stop: every session ends; the
// Done check's Check again and Stop: its scripts and its verdict are the user's. ponytail: an agent with a shell can still
// kill the daemon by daemon.json's pid; per-tab tokens and a user of its own are the real fix
// every refusal by name reads a from (or caller) the daemon filled in: one missing from FROM would be the caller's to say,
// and an agent that leaves it out gets through. Checked as the daemon loads, so every test run fails on it
for (const k of Object.keys(AGENT_NO)) if (!FROM.has(k) && !CALLER.has(k)) throw new Error(`AGENT_NO's ${k} isn't in FROM: an agent could leave its from out`)
// and every one a branch decides by whose it is (AGENT_OWN: an agent's own workspace's, or a worker's): its caller filled
// in too, never one the agent says (a read of another workspace with no from would pass as yours)
for (const k of AGENT_OWN) if (!FROM.has(k) && !CALLER.has(k)) throw new Error(`AGENT_OWN's ${k} isn't in FROM or CALLER: an agent could leave its from out and pass as the user`)
// each method is an agent's to call (AGENT_OK), the user's (AGENT_NO) or decided by a branch of agentNo's or boxNo's
// (AGENT_OWN), and remote access's at Full (REMOTE_OK) or not (REMOTE_NO): one class each, none left out (gates.ts)
const classed = (what: string, sets: [string, Iterable<string>][]) => {
  const names = sets.map(([n]) => n).join(', ')
  for (const k of Object.keys(api)) {
    const inside = sets.filter(([, s]) => (s instanceof Set ? s.has(k) : [...s].includes(k))).map(([n]) => n)
    if (inside.length !== 1) throw new Error(`api's ${k} is in ${inside.length ? inside.join(' and ') : `none of ${names}`}: classify it for ${what} (src/daemon/gates.ts)`)
  }
  for (const [n, s] of sets) for (const k of s) if (!Object.hasOwn(api, k)) throw new Error(`${n}'s ${k} isn't a method of api`)
}
classed('agents', [['AGENT_OK', AGENT_OK], ['AGENT_NO', new Set(Object.keys(AGENT_NO))], ['AGENT_OWN', AGENT_OWN]])
classed('remote access', [['REMOTE_OK', REMOTE_OK], ['REMOTE_NO', REMOTE_NO]])
// T1: every method a client may call says which parameter names its workspace (gates.ts CLIENT_WS): one added to a scope later can't go unchecked
for (const k of [...CLIENT_READ, ...Object.values(CLIENT_SCOPE).flat()]) if (!Object.hasOwn(CLIENT_WS, k)) throw new Error(`a trusted client's ${k} isn't in CLIENT_WS: say which parameter names its workspace (src/daemon/gates.ts)`)

// D7: remote access's answer level (a device's, else the session's: remote.ts levelOf), an allowlist as S5's for agents:
// reading (the view, screens, diffs, chats, turns, files), answering (asks, Laki AI's questions, alerts, a workflow's
// ask, a secret asked for), a message to an agent tab, Laki AI, a new agent (never a command, a mode that never asks or
// no sandbox), a workspace's name, color and pins, timers and reminders. true: as it is; a function: why not, or ''.
// Every method of api is in ANSWER or ANSWER_NO, checked as the daemon loads: a new one is classified, never allowed by
// default. Laki AI's tools for a remote ask go through the same gates (aiAsk's rpc with its Conn)
// a new tab's or workspace's agent: its profile's, else what it names; none: wsNew's default agent, tabNew's a shell (tabSpec)
const agentOf = (p: Params, tab: boolean) => (name => (name ? core.presetNamed(name)?.agent ?? name : ''))(typeof p?.preset === 'string' && p.preset ? p.preset : tab ? '' : core.state.settings?.agent || 'claude')
const NEW_KEYS = new Set(['caller', 'from', 'fromTab', 'project', 'ws', 'preset', 'cmd', 'prompt', 'name', 'base', 'on', 'local', 'another', 'model', 'effort', 'perm', 'fast', 'sandbox', 'issue', 'pr', 'place', 'named', 'guessed', 'link', 'linked', 'vars', 'startAt', 'beside', 'edge', 'focus', 'agent', 'noSetup'])  // agent: who started it, as said (Laki AI's laki_new_workspace); noSetup: its setup script skipped
const newOk = (tab: boolean) => (p: Params) => {
  const extra = Object.keys(p ?? {}).find(k => !NEW_KEYS.has(k))
  if (extra) return extra
  if (typeof p?.cmd === 'string' && p.cmd.trim()) return 'a command'
  if (typeof p?.prompt === 'string' && /^\s*!/m.test(p.prompt)) return "a command (a line that starts with ! is the agent's shell)" // as sendOk's
  const agent = agentOf(p, tab)
  if (!isAgent(agent)) return agent ? `${agent}: not an agent` : 'a shell'
  if (p?.perm !== undefined && neverAsks(agent, String(p.perm))) return 'a mode that never asks'
  return p?.sandbox === false ? 'no sandbox' : ''
}
// a message to an agent: whole (no keys without Enter, which could build one in pieces), and not its shell mode (a line
// that starts with ! runs as a command in claude, codex and agy, with no ask)
const sendOk = (p: Params) => {
  let t: Tab
  try {
    t = core.resolveTarget(String(p?.target ?? ''))
  } catch (e) {
    return (e as Error).message
  }
  if (!core.tracked(t)) return "a shell's (only an agent's)"
  if (p?.enter === false) return 'keys without Enter'
  return /^\s*!/m.test(String(p?.text ?? '')) ? "a command (a line that starts with ! is the agent's shell)" : '' // any line: without bracketed paste each goes as its own
}
const WS_SET = new Set(['id', 'name', 'color', 'pinned', 'railPin', 'from', 'asked'])
const ANSWER: Record<string, true | ((p: Params) => string)> = {
  flowTrustDiff: true, // the trust sheet's diff: it reads
  askExplain: true, // the ? on an ask's card, from the phone too: it reads, it answers nothing
  promptBlame: true, // a diff hunk's Prompt?: it reads (its Revise & send fix is a send)
  reviewSteps: true, // R13: Walk through, from the phone too: it reads the diff, it changes nothing
  artifactHosts: true, // S18: the viewer's bar on the phone too
  artifactAllow: true, // S18: Allow for this report, from the phone's viewer (Always is settingsSet's, gated as it is)
  aiCredits: true, // Usage's OpenRouter part, from the phone too
  keptList: true,
  agentVersions: true,
  reviewMark: true, // R11: a review sent from the phone marks it too
  agentLog: true, // what its agents did, read from the phone too
  agentCalls: true, // what agents call, read from the phone too
  wsSpend: true, // where a workspace's tokens went, read from the phone too
  prCosts: true, // Usage's cost per merged PR, from the phone too
  secretKeep: true, // the phone's prompt box keeps a pasted secret in a file too
  diskUsage: true, // Disk, read from the phone too
  reviewNotesGet: true, // R10: the Review tab's comments, read and kept from the phone too
  reviewNotesSet: true,
  voiceText: true, // the mic on the phone's prompt boxes (Reader's too): your words written down, nothing sent; Telegram's Answer has it
  ...Object.fromEntries('canvasRead issueView voiceModels ping state agentModels projectFile branches csMachines wsPeek overlapCheck wsStat doctor hooksSeen unread seen tabSnooze showDone tabFocus uiDo memoryCompactLog cliState storageInfo apps termShells bgGet prLog logs scriptLogs progress turnDiff turnList sideState prList prRefresh meme aiState aiChats aiImage worktreeList diff baseBranches files fileRead fileSearch fileSearchAll dbRead sourceGuess \
artifactList skills agentCommands issueList usageDays commits commitDiff prLabels ghCard prThreads prTalk blame fileWeb prDiff prFile prFiles cloudflared usage limits accounts resources screen view resize detach widgetRender widgetLogs widgetFull widgetWhat studioChats widgetFiles widgetEvents widgetTools widgetRuns widgetAnnotations planList planGet planFile noteList noteGet noteFile todoListGet \
chatRead chatSearch bgOutput flowList flowGet flowHistory prompts chatList hookList passkeyOptions passkeyRegister passkeyChallenge passkeyUnlock passkeyPin imageSave failDismiss answer aiAnswer widgetToolAnswer flowAnswer secretGive elicitAnswer wsTools aiAsk aiNew aiStop aiUnqueue aiOpen aiContinue timer reminderAdd reminderSet reminderRm tabDraft'.split(' ').map(k => [k, true] as const)),
  send: sendOk,
  answer: p => (typeof p?.say === 'string' && p.say.trim() ? 'say why (a message to the agent)' : ''), // No, and say why: a full device's
  wsNew: newOk(false),
  tabNew: newOk(true),
  wsSet: p => Object.keys(p ?? {}).find(k => !WS_SET.has(k)) ?? '',
  alertAnswer: p => (alertMacOnly(p) ? 'raise or remove a spend cap' : ''), // cap.ts' choices that raise it: the Mac's
  // Needs you › Unanswered: Dismiss, or one of its choices; your own words are a message to the agent, a project's days its setting
  unanswered: p => (p?.project !== undefined ? "a project's setting" : p?.dismiss === true || core.state.unanswered?.find(u => u.id === p?.id)?.options.some(o => o.replace(/\s+/g, ' ').trim() === String(p?.answer ?? '').replace(/\s+/g, ' ').trim()) ? '' : 'your own words (a message to the agent)'),
}
const ANSWER_NO = new Set(['speakSum', 'tabPath', 'canvasShot', 'canvasExport', 'canvasKeep', 'canvasMove', 'canvasRm', 'canvasPut', 'issueComment', 'baseSync', 'flowDraft', 'wsRestack', 'stackMove', 'saveBurst', 'wsTrashList', 'wsTrashRestore', 'wsTrashRm', 'wsTrashTidy', 'load', 'voiceWords', 'voiceSuggest', 'browserGateLog', 'branchCard', 'quotaSourceSet', 'quotaSourceRm', 'safeOff', 'kcWrapper', 'kcWrapped', 'mcpImport', 'mcpShareLogs', 'suggest', 'suggestAnswer', 'scheduleCopy', 'promptQuestions', 'promptImprove', 'secretForget', 'gitTidy', 'gitTidyTick', 'goalSet', 'goalClear', 'flowExport', 'flowImport', 'flowImportSave',
  'flowWaitEnd', 'dataBackup', 'dataRestore', 'signIn', 'mcpSignIn', 'keptOpen', 'keptRm', 'uninstall', 'skillOpen', 'wsRepair', 'folderMove', 'tabBell', 'remoteKeep', 'clientLog',
  'tabUnbox', 'projectNetAllow', 'clientAdd', 'clientRotate', 'clientRm', 'clientList', 'clientAnswer', 'clientWho', 'events', 'ticketMint', 'diskTidy',
  'mergeQueueStart', 'mergeQueueStop', 'aiShot', 'aiOpenApp', 'aiHelp', 'archivedKeep', 'termAnswer', 'termList', 'termRevoke', 'diagnostics', 'agentContext',
  'agentContextOpen', 'remoteDeviceSet', 'projectAdd', 'projectClone', 'projectNew', 'projectRm', 'projectArchive', 'updateIdle', 'projectSet',
  'memoryAdd', 'memoryRm', 'projectTrust', 'quickNew', 'wsRm', 'wsArchive', 'hookTick', 'wsFan', 'show', 'browse', 'browseDone', 'wsRestore', 'wsFork',
  'layoutSet', 'layoutMove', 'todoAdd', 'todoRm', 'memoryCompact', 'memoryTick', 'cliInstall', 'cliRemove', 'reminderTick', 'tabClose', 'tabReopen',
  'gateRestart', 'tabMode', 'hookAdd', 'hookRm', 'hookSecret', 'hookExpose', 'tabSet', 'settingsSet', 'storageTidy', 'presetSave', 'openIn', 'reorder', 'bgSet',
  'fileSave', 'prFix', 'wsUpdate', 'tabHandover', 'turnUndo', 'turnRewind', 'turnFork', 'contextExcise', 'sideAsk', 'sideNew', 'alertShow', 'noticeShow', 'secretAsk',
  'secretsTidy', 'prAttach', 'prDetach', 'phoneTick', 'webhookTest', 'telegramSet', 'telegramPair', 'telegramTest', 'telegramLog', 'uiReset', 'portKill', 'aiQuestion', 'aiPermission', 'aiChatRm', 'aiTick', 'aiKey',
  'aiEndpointKey', 'aiEndpointTest', 'chatImport', 'queueClear', 'queueSet', 'stopAll', 'queueResume', 'dndSet', 'queueNow', 'hook',
  'worktreeImport', 'wsBase', 'fileNew', 'imageRead', 'linkRm', 'fileWrite', 'hunkUndo', 'fileUndo', 'hunkRedo', 'skillSet', 'prComment', 'prReview', 'prAct',
  'prDraft', 'prLabel', 'prSay', 'prThreadReply', 'prThreadResolve', 'prViewed', 'run', 'device', 'sim', 'accountAdd', 'accountSet', 'accountRm', 'accountLogin', 'agentUpdate', 'tabAccount',
  'shareStart', 'shareStop', 'resourceStop', 'sleepTick', 'spareTick', 'archiveIdleTick', 'longTurnTick', 'longStop', 'tabSleep', 'tabWake', 'tunnelStart',
  'tunnelStop', 'tunnelCheck', 'ship', 'shipDraft', 'input', 'watchLimits', 'scheduleSet', 'scheduleRm', 'scheduleRun', 'scheduleTick', 'eventTick',
  'scheduleRelease', 'pendingTick', 'remoteStart', 'stateOwn', 'remoteStop', 'remotePair', 'remoteDeviceRm', 'remoteTick', 'remoteCheck', 'screenLock', 'presence',
  'remoteLog', 'archivedTidy', 'shareTick', 'tunnelTick', 'widgetSet', 'widgetLog', 'widgetLogClear', 'widgetRun', 'widgetRm', 'widgetRestore', 'widgetTrash',
  'widgetUndo', 'widgetRemix', 'widgetSlug', 'studioChatRm', 'widgetAction', 'widgetStore', 'widgetReload', 'widgetFileSave', 'widgetWrite', 'widgetTick',
  'factsTick', 'widgetTrashTidy', 'widgetPush', 'widgetEmit', 'widgetToolCall', 'widgetGrantRm', 'widgetMock', 'widgetDev', 'widgetNew', 'widgetFromTerm',
  'widgetTerm', 'widgetCheck', 'noteNew', 'noteSave', 'noteRestore', 'noteRm', 'noteUpload', 'todoListSave', 'planNew', 'planSave', 'planUpload', 'planWrite', 'planEdit', 'planUndo',
  'planRm', 'planFileRm', 'mcpAppCall', 'checkAgain', 'checkStop', 'proofShot', 'flowSave', 'flowTrust', 'flowPause', 'flowRm', 'flowRestore', 'flowTrash', 'flowTrashTidy',
  'flowRevert', 'flowStart', 'flowEvent', 'flowStop', 'flowHold', 'flowFirst', 'flowTest', 'flowForget', 'flowTick', 'shutdown'])
for (const k of Object.keys(api)) if (Object.hasOwn(ANSWER, k) === ANSWER_NO.has(k)) throw new Error(`api's ${k} is ${ANSWER_NO.has(k) ? 'in ANSWER and ANSWER_NO' : 'in neither ANSWER nor ANSWER_NO'}: classify it for remote access's answer level (D7)`)
for (const k of [...Object.keys(ANSWER), ...ANSWER_NO]) if (!Object.hasOwn(api, k)) throw new Error(`ANSWER's or ANSWER_NO's ${k} isn't a method of api`)
// Telegram's (telegram.ts tgHooks.call): only TELEGRAM_OK's methods, at the level each needs, with ANSWER's checks of
// what a call says (an agent tab's whole message, never a ! line; no say), then as the user's own call
for (const k of Object.keys(TELEGRAM_OK)) if (!Object.hasOwn(api, k)) throw new Error(`TELEGRAM_OK's ${k} isn't a method of api`)
tgMod.tgHooks.ai = (p, rpc) => (tgRpcs.add(rpc), aiAsk(p, rpc)) // Laki AI from the chat: its tools through rpc, telegram.ts' act (this gate); its backend Settings › AI › From Telegram's
tgMod.tgHooks.aiPick = (p, rpc) => (tgRpcs.add(rpc), aiAnswer(p, rpc)) as Promise<{ text?: string }> // a tap on its laki_ask's button: a plain question's pick, its next answer
// its open laki_ask: the AI page's chat's last message, a plain question not answered yet (one Laki acts on: the Mac's)
tgMod.tgHooks.aiAsked = () => (m => (m?.ask && m.ask.picked === undefined && !m.ask.act && !m.ask.perm ? { id: m.ask.id, text: m.text, options: m.ask.options } : undefined))(aiState({}).chat.at(-1))
// what a Telegram call may say beyond its method: one tab's Stop, never every turn; prAct's merge, never another act or force
const TG_SAYS: Record<string, (p: Params) => string> = {
  stopAll: p => (typeof p?.tab === 'string' && p.tab ? '' : 'every turn at once'),
  prAct: p => (p?.act === 'merge' && p.force !== true && p.deleteBranch === undefined ? '' : `${String(p?.act)}: only a merge`),
  aiQuestion: p => (p?.act ? 'a question Laki acts on (archive, delete, run, an extension): ask it on the Mac' : ''),
}
tgMod.tgHooks.call = (method, p) => {
  const need = Object.hasOwn(TELEGRAM_OK, method) ? TELEGRAM_OK[method] : undefined
  if (!need || !tgMod.levelAtLeast(need)) return Promise.reject(new Error(`not from Telegram (${method}): do it on the Mac`))
  const ok = Object.hasOwn(TG_SAYS, method) ? TG_SAYS[method] : Object.hasOwn(ANSWER, method) ? ANSWER[method] : true
  const why = ok === true ? '' : ok(p)
  if (why) return Promise.reject(new Error(`not from Telegram: ${why}`))
  return call(method, p)
}
const answerNo = (method: string, p: Params) => {
  const ok = Object.hasOwn(ANSWER, method) ? ANSWER[method] : undefined
  const why = ok === undefined ? method : ok === true ? '' : ok(p)
  if (why) throw new Error(`answer only from here (${why === method ? method : `${method}: ${why}`}): do that on the Mac itself, or give this device full access there (Settings › Remote access)`)
}
// S5: deny unless allowed: every method says who may call it (FROM, CALLER) or that anyone may (OPEN)
for (const k of Object.keys(api)) if (!FROM.has(k) && !CALLER.has(k) && !OPEN.has(k)) throw new Error(`api's ${k} isn't in FROM, CALLER or OPEN: classify it (docs/dev/api.md)`)
// Shift-Tab moves a tab to a mode that asks less (tabMode's key). As a terminal sends it: CSI Z with any parameters, or a
// Tab by CSI u or modifyOtherKeys. keyTail: per tab, an agent's keys that end in the start of one, so \x1b then [Z in two
// calls is refused too; a plain Esc goes through, only what would finish the key doesn't. Only input moves it: a send may
// just be queued, and queueNow's Esc is one the agent asked for.
// ponytail: these bytes only. A key rebound in claude's keybindings.json, a slash command typed (/permissions), and an
// agent with a shell posing as a process in no tab get past it; per-tab tokens are the real fix (AGENT_NO's note)
const SHIFT_TAB = /\x1b\[(?:[\d:;]*Z|9[\d:]*;[\d:;]*u|27;\d+;9~)/ // 9[\d:]*: kitty's alternate keys (9:9;2u)
const KEY_START = /\x1b(?:\[[\d:;]*)?$/
const keyTail = new Map<string, string>()
function shiftTabNo(p: Params, tab: string, text: string, keep = true) {
  const all = (keyTail.get(tab) ?? '') + text
  if (SHIFT_TAB.test(all)) notAgent(p, 'change a permission mode')
  if (!keep) return
  const start = KEY_START.exec(all)?.[0]
  if (start) keyTail.set(tab, start)
  else keyTail.delete(tab)
}
// what goes to a terminal is a string: the checks here read String(x), and node-pty writes an array as its bytes
// ([27, 91, 90] is "27,91,90" to a pattern and Shift-Tab to the agent), so anything else is refused before them
function text(v: unknown, what: string) {
  if (typeof v !== 'string') throw new Error(`${what} must be a string`)
}
// a /laki comment's task (T4): a login it lists that the task as it is doesn't
const newLogin = (p: Params) => {
  const was = new Set(core.state.schedules?.find(x => x.id === p?.id)?.trigger?.logins ?? [])
  const t = p?.trigger as { logins?: unknown } | undefined
  return Array.isArray(t?.logins) && t.logins.some(x => !was.has(String(x).trim().replace(/^@/, '').toLowerCase()))
}
// S16: what an agent reads of a workspace through the daemon (its files and their list, a database, a diff, its commits,
// blame, kept turns, its PR's files; its storage folder's too): its own, or a worker it started (laki new from its tab:
// crossAsk's rule, the orchestrator's laki diff), as its sandbox reads no other worktree (wrap.ts denies the data
// folder). All FROM: the caller is its process's (whoCalls), never a from it typed. files: no project's root (T17); #8's
// canvas calls write too, its own workspace's canvas only
const OWN_READS = new Set(['canvasRead', 'canvasPut', 'canvasRm', 'canvasMove', 'canvasKeep', 'canvasExport', 'canvasShot', 'flowDraft', 'files', 'fileSearch', 'fileRead', 'dbRead', 'artifactList', 'diff', 'commitDiff', 'commits', 'blame', 'turnDiff', 'turnList', 'prFile', 'prDiff', 'prFiles', 'sourceGuess', 'wsPeek', 'wsStat', 'overlapCheck', 'prLog', 'fileWeb'])
// a workspace's thing an agent acts on (a share, a tunnel, a run, an extension's Always there): its own workspace's or a
// worker's it started (laki new from its tab); Recording mode's hidden one is none (hiddenNo, first)
const ownWs = (me: string, ws: Workspace | undefined, ref: string) => (hiddenNo(me, ws, ref), !!ws && (ws.id === me || ws.from === me))
function readsOwn(method: string, p: Params, me: string) {
  const no = () => new Error("an agent can read its own workspace's files, diffs and turns only (and a worker's it started)")
  // Recording mode's hidden one is none (hiddenNo, first: no refusal tells it's there); a tab names its workspace too
  // (turnDiff reads the tab's, whatever ws says): each one said is checked
  const check = (ref: string, ws: Workspace) => (hiddenNo(me, ws, ref), ws.id === me || ws.from === me)
  if (method === 'files' && p.project !== undefined) throw no()
  if (method === 'wsPeek') p = { ws: p.id } // its workspace by id
  if ((p.ws !== undefined || p.tab === undefined) && !check(String(p.ws ?? ''), core.findWs(String(p.ws ?? '')))) throw no()
  if (p.tab !== undefined && !check(String(p.tab), core.findWs(core.findTab(String(p.tab)).workspace))) throw no()
}
function agentNo(method: string, p: Params) {
  if (method === 'input') text(p.data, 'data')
  if (method === 'send') text(p.text, 'text')
  boxNo(method, p)
  if (method === 'settingsSet' && (remoteNo(method, p) || agentSettingsNo(p))) notAgent(p, 'change that setting')
  else if (method === 'scheduleSet' && (o => !!o && typeof o === 'object' && 'kind' in o && o.kind === 'cmd')(p?.onlyIf)) notAgent(p, "set a command as a scheduled task's run condition (it runs as the user)") // T3: the built-in conditions are fine
  else if (method === 'scheduleSet' && newLogin(p)) notAgent(p, 'add a login that may start a scheduled task by a /laki comment') // its own gh login and the ones you listed are fine
  else if (method === 'scheduleSet' && p?.maxMinutes === 0 && core.state.schedules?.find(x => x.id === p.id)?.maxMinutes !== 0) notAgent(p, "turn off a scheduled task's time limit (settings.scheduleMaxMinutes is the user's too)") // T8: 1 to 1440 minutes is fine; a task already without one, sent back as it is, too
  else if (method === 'updateIdle' && p.on !== false && core.agentCaller(p.caller) && (core.state.settings?.updateCheck === false || (core.state.settings?.updateDelay ?? 0) > 0)) throw new Error("an agent can't update Laki while Check for updates is off or an Update delay is set: it's the user's (ask them)") // its caller, not from (CALLER)
  else if (method === 'projectSet' && (p.config !== undefined || p.memory !== undefined || p.inRepo !== undefined)) notAgent(p, `change a project's ${p.config !== undefined ? 'scripts, env and settings' : p.memory !== undefined ? 'memory list (laki memory add adds to it)' : 'notes and memory place (in its repo or in Laki)'}`)
  else if ((method === 'wsSet' || method === 'projectSet') && p.private !== undefined) notAgent(p, 'change what Recording mode hides')
  else if (method === 'projectSet' && p.muted !== undefined) notAgent(p, "mute or unmute a project (what reaches the user: theirs)")
  else if (method === 'wsSet' && p?.cap !== undefined && capRaises(p.id, p.cap)) notAgent(p, 'raise or remove a spend cap') // a lower one is fine
  else if ((method === 'projectSet' && p?.cap !== undefined) || (method === 'presetSave' && p.set && typeof p.set === 'object' && 'cap' in p.set)) notAgent(p, "change a project's or a profile's spend cap")
  else if (method === 'presetSave' && p.set && typeof p.set === 'object' && 'net' in p.set) notAgent(p, "change a profile's network (what its sandbox lets it reach)")
  else if (method === 'presetSave' && p.set && typeof p.set === 'object' && 'envAllow' in p.set) notAgent(p, "let secret-looking variables through to agents")
  else if (method === 'presetSave' && p.set && typeof p.set === 'object' && 'wrap' in p.set) notAgent(p, "change a profile's wrapper sandbox")
  else if (method === 'projectSet' && p.allow !== undefined) notAgent(p, "change a project's auto-answer rules (what Laki allows for every agent: the user's, in Settings)")
  else if (method === 'projectSet' && p.alwaysAsk !== undefined) notAgent(p, "change what a project always asks for (the user's, in Settings)")
  else if (method === 'projectSet' && p.costWarn !== undefined) notAgent(p, "change a project's cost warning (the user's, in Settings)")
  else if (method === 'projectSet' && p.keepRunning !== undefined) notAgent(p, "change whether a host's tabs keep running (the user's, in Settings)")
  else if (method === 'wsSet' && p.important !== undefined) notAgent(p, 'mark a workspace important (its asks come as cards over every app: the user picks which)')
  else if (method === 'projectTrust' && p.hash !== undefined) notAgent(p, "trust a project's .laki.json")
  else if (method === 'memoryAdd' && p.auto === false) notAgent(p, "add to a project's memory as the user's (laki memory add without --mine keeps it as learned)")
  else if (method === 'input' && core.asking(String(p.tab))) notAgent(p, 'type into a tab that asks something')
  else if (method === 'input' && core.agentCaller(p.from)) shiftTabNo(p, String(p.tab), String(p.data ?? ''))
  else if (method === 'send' && core.agentCaller(p.from)) {
    const id = core.resolveTarget(String(p.target ?? '')).id
    shiftTabNo(p, id, core.noKeys(String(p.text ?? '')), false) // send strips escapes, but its text can finish an Esc that input left
    if (p.mode === 'interrupt' || p.mode === 'steer') keyTail.set(id, '\x1b') // #4: either may press Esc for the agent, as queueNow's
  }
  else if (method === 'queueNow' && core.agentCaller(p.from)) keyTail.set(core.resolveTarget(String(p.tab ?? '')).id, '\x1b') // it presses Esc for the agent
  else if (method === 'tabMode') notAgent(p, 'change a permission mode')
  else if (method === 'tabDraft') notAgent(p, "read or change what the user is typing")
  else if (method === 'prAct' && (p.act === 'approve' || p.act === 'close' || p.act === 'merge' || p.act === 'revert' || p.act === 'ci' || p.act === 'nudge')) notAgent(p, p.act === 'ci' ? "approve a fork PR's held CI runs as you (its code would run in your CI)" : p.act === 'nudge' ? 'ask reviewers again as you' : `${p.act} a PR as you${p.act === 'merge' ? ' (turn on Merge when green yourself)' : ''}`) // S3: merge too: code into the base with no one reading it
  else if (method === 'wsSet' && ['autoFix', 'autoReview', 'autoMerge', 'autoLand'].some(k => p[k] !== undefined)) notAgent(p, "turn a workspace's PR switches on or off (Fix CI, Address reviews, Merge when green: the user's, in the status bar)")
  else if (method === 'prDraft' && core.agentCaller(p.from) && core.agentCaller(p.from) !== core.findWs(String(p.ws ?? '')).id) throw new Error("an agent can draft or ready its own workspace's PR only")
  else if ((method === 'prAttach' || method === 'prDetach' || method === 'prLabel') && core.agentCaller(p.from) && core.agentCaller(p.from) !== core.findWs(String(p.ws ?? '')).id) throw new Error("an agent can attach, detach or label its own workspace's PR only") // S5
  else if (method === 'portKill' && core.agentCaller(p.from) && core.agentCaller(p.from) !== core.findWs(String(p.ws ?? '')).id) throw new Error("an agent can stop what listens in its own workspace only") // S5
  else if (method === 'tabReopen' && core.agentCaller(p.from) && core.agentCaller(p.from) !== core.findWs(String(p.ws ?? '')).id) throw new Error('an agent can reopen a closed tab in its own workspace only')
  else if (method === 'prThreads' && p.all === true) notAgent(p, "read everyone's PR comments (only trusted reviewers' go to agents)")
  else if ((method === 'wsNew' || method === 'tabNew') && p.sandbox === false) notAgent(p, "start an agent outside its profile's sandbox")
  else if (method === 'ship' && p.allowSecrets !== undefined && p.allowSecrets !== false) notAgent(p, 'ship past the secret check (the user says what is not a secret)')
  else if (method === 'aiAsk' && String(p.chat ?? '').startsWith('widget:')) notAgent(p, "ask in an extension's page chat (what Laki AI changes there stays on)")
  else if (method === 'tunnelStart' && p.host !== undefined) notAgent(p, 'make a permanent tunnel (a public address that stays, a DNS record of yours)')
  else if (method === 'tabSet' && p.clip !== undefined) notAgent(p, 'let a tab copy to the clipboard (the user answers that)')
  else if (method === 'tabSet' && fromTab(p.from) !== p.id) notAgent(p, p.alias !== undefined ? "name another agent's tab (laki name names your own)" : "rename, color or mute a tab that isn't its own") // an alias: else it could take a name and its messages; S11: the rest too (a muted tab's asks go unseen)
  else if (FILE_EDITS.has(method) && core.agentCaller(p.from)) {
    // S2: its own workspace's files (it writes those itself anyway), never git's own: another's is the user's to change
    if (core.findWs(String(p.ws ?? '')).id !== core.agentCaller(p.from)) throw new Error("an agent can change files in its own workspace only (ask the user)")
    if (GIT_PATH.test(String(p.path ?? ''))) throw new Error("an agent can't change a workspace's .git through Laki")
  }
  else if (method === 'wsUpdate' && core.agentCaller(p.from) && core.findWs(String(p.ws ?? '')).id !== core.agentCaller(p.from)) throw new Error('an agent can update its own workspace only')
  else if (method === 'wsFork' && core.agentCaller(p.from) && (me => (ref => (ws => (hiddenNo(me, ws, ref), ws.id !== me))(core.findWs(ref)))(String(p.id ?? '')))(core.agentCaller(p.from)!)) throw new Error('an agent can fork its own workspace only')
  else if (method === 'prFix' && core.agentCaller(p.from) && !ownWs(core.agentCaller(p.from)!, core.findWs(String(p.ws ?? '')), String(p.ws ?? ''))) throw new Error("an agent can send its own workspace's PR fixes to its agent only (and a worker's it started)") // a prompt into another's agent
  else if (method === 'wsSpend' && core.agentCaller(p.from) && core.findWs(String(p.ws ?? '')).id !== core.agentCaller(p.from)) throw new Error("an agent can read its own workspace's spend only")
  else if (OWN_READS.has(method) && core.agentCaller(p.from)) readsOwn(method, p, core.agentCaller(p.from)!)
  else if (method === 'logs' && core.agentCaller(p.from) && !String(p.key ?? '').startsWith('widget:') && !(k => k.startsWith('ws:') && (ref => ownWs(core.agentCaller(p.from)!, core.findWs(ref), ref))(k.slice(3)))(String(p.key ?? ''))) throw new Error("an agent can read its own workspace's log only (and a worker's it started)") // new (every wsNew's asks) neither; an unknown one: findWs' no workspace, as a hidden one's (hiddenNo)
  else if (method === 'tabClose' && core.agentCaller(p.from) && core.findTab(String(p.id ?? '')).workspace !== core.agentCaller(p.from)) throw new Error('an agent can close tabs in its own workspace only')
  else if (method === 'shareStop' && core.agentCaller(p.from) && !ownWs(core.agentCaller(p.from)!, core.state.workspaces.find(w => w.id === core.resolveTarget(String(p.tab ?? '')).workspace), String(p.tab ?? ''))) throw new Error("an agent can stop sharing its own workspace's tabs only")
  else if (method === 'tunnelStop' && core.agentCaller(p.from) && !ownWs(core.agentCaller(p.from)!, core.findWs(String(p.ws ?? '')), String(p.ws ?? ''))) throw new Error("an agent can stop its own workspace's tunnels only")
  else if (method === 'widgetGrantRm' && core.agentCaller(p.from) && !ownWs(core.agentCaller(p.from)!, core.findWs(String(p.ws ?? '')), String(p.ws ?? ''))) throw new Error("an agent can take back an extension's Always in its own workspace only")
  else if (method === 'openIn' && p.file && fileApp(p.app)) notAgent(p, `open a file ${p.app === 'default' ? 'with its default app' : 'in a browser'} (a page it wrote would run outside Laki; laki show opens it in the viewer)`) // S7: a browser too
  else if (AGENT_NO[method]) notAgent(p, AGENT_NO[method])
}
// M5: an agent's send or screen into another workspace's tab: asked in the app first, as an extension's tool is (Always:
// from that workspace into that one, until Laki restarts). ponytail: kept in memory
const crossOk = new Set<string>()
// #1: an agent's send goes to agents (agent: true, as MCP's laki_send), or into a terminal of its own workspace, which is
// then the agent's (core.agentTyped): what it runs there isn't yours. Another workspace's terminal is refused before any
// ask. Yours gives it back
// a new workspace's prompt, yours (no agent's tab asked: byCaller's from; no agent said, as MCP and Laki AI do), into
// your prompts' history
const yours = <T extends { from?: string; agent?: string; prompt?: string; byClient?: string }>(p: T) => (p.from || p.agent || p.byClient || core.promptKeep(p.prompt), p) // T1: a trusted client's isn't yours either
function agentSend(p: Params) {
  const tab = core.resolveTarget(String(p.target ?? ''))
  const by = core.agentCaller(p.from)
  if (by) delete p.steer // into a running turn is your follow-ups' only: an agent's waits its turn (an Enter typed now could answer a menu just drawn)
  if (p.byClient) {
    // T1: a client's too (vars: agent variables are Laki's own sends', never an RPC's); to an agent it's an agent's message,
    // so core.send refuses a tab that asks as it types (no gap after a check); a terminal (cmd) not while its agent asks
    delete p.steer
    delete p.vars
    if (core.tracked(tab)) p.agent = true
    else if (core.asking(tab.id)) throw new Error(`${tab.name} is asking the user something: only they answer it`)
  }
  if (!by) {
    core.youTyped(tab.id, String(p.text ?? ''))
    if (p.enter !== false && !p.by && !p.byClient && core.tracked(tab)) core.promptKeep(p.text, tab.workspace) // a prompt you sent an agent (not an insert, a command, Laki AI's or a side chat's: by)
  }
  else if (core.tracked(tab)) p.agent = true
  else if (tab.workspace !== by) throw new Error(`${tab.name} isn't an agent, and it's in another workspace: an agent's messages go to agents only (ask the user to run it there)`)
  else core.agentTyped(tab.id)
}
// keys: an agent's into a terminal of its own workspace make it the agent's (as a send does); yours give it back
function typed(p: Params, tab: string, data: string) {
  if (core.agentCaller(p.from)) core.agentTyped(tab)
  else core.youTyped(tab, data, true)
}
// keys (input) ask as a send does, a terminal attached to as a screen read; an event (emit, #3) with another workspace's
// ws: its workflows and extensions run there, so it asks as a send does (target: the event, text: its data)
// a workspace as findWs takes it (an id's start too), else by its name: the one the call goes to
const wsRef = (ref: string) => {
  try {
    return core.findWs(ref).id
  } catch {
    return core.state.workspaces.find(w => w.name === ref)?.id
  }
}
// laki preset from an agent's tab: a profile's args and env run in every tab started on it (a mode that never asks too),
// so the user says yes in the app first, the whole profile shown; once only (no Always)
async function presetAsk(p: Params) {
  const by = core.agentCaller(p.from)
  if (!by) return
  const name = String(p.name ?? '')
  const what = p.rm ? 'remove' : p.add ? 'add' : 'change'
  if (!core.clients.size) throw new Error(`to ${what} a profile the user says yes in Laki's window, and it isn't open: ask them to do it in Settings › Agents & profiles`)
  const was = core.presets().find(x => x.name === name)
  // the whole of it, never cut: a long value (a model's name) would push a mode that never asks out of sight
  const set = p.set && typeof p.set === 'object' ? p.set : {}
  const whole = JSON.stringify(p.rm ? (was ?? { name }) : { ...(was ?? { name, agent: 'claude' }), ...set }, null, 2)
  const text = p.rm || !Object.keys(set).length ? whole : `What changes:\n${JSON.stringify(set, null, 2)}\n\nThe profile then:\n${whole}`
  const agent = core.state.tabs.find(t => t.id === fromTab(p.from))?.name ?? 'An agent'
  const ws = core.state.workspaces.find(w => w.id === by)?.name ?? by
  const how = await answered({ ev: 'toolAsk', req: randomBytes(8).toString('hex'), cross: 'preset', agent, from: ws, to: '', target: `${what} the profile ${name}`, text, ws: by, tab: fromTab(p.from) })
  if (how !== 'once') throw new Error(`${what} the profile ${name}: ${how === 'deny' ? 'the user said no' : 'no answer from the user'}`)
}
// S2: an agent's laki rm (a workspace, a project, a scheduled task): the user says yes in the app first, what goes with
// it shown; once only. A worker it started itself (laki new from its tab) it may delete unasked, as it may write to it
async function rmAsk(p: Params, what: string, text: string, cross: 'remove' | 'expose' = 'remove') {
  const by = core.agentCaller(p.from)
  if (!by) return
  if (!core.clients.size) throw new Error(`to ${what.replace(/\?$/, '')} the user says yes in Laki's window, and it isn't open: ask them to do it`)
  const agent = core.state.tabs.find(t => t.id === fromTab(p.from))?.name ?? 'An agent'
  const ws = core.state.workspaces.find(w => w.id === by)?.name ?? by
  const how = await answered({ ev: 'toolAsk', req: randomBytes(8).toString('hex'), cross, agent, from: ws, to: '', target: what, text, ws: by, tab: fromTab(p.from) })
  if (how !== 'once') throw new Error(`${what}: ${how === 'deny' ? 'the user said no' : 'no answer from the user'}`)
}
// an agent's stop or delete of a workflow run: its own workspace's (or a worker's it started) as it is; any other (another
// workspace's, one queued with none yet) asks you, as a removal does. A hidden workspace's run is none (flowGet's words)
async function runAsk(p: Params, what: 'stop' | 'delete') {
  const me = core.agentCaller(p.from)
  if (!me) return
  const r = flowGet({ id: String(p.id ?? '') })
  const ws = core.state.workspaces.find(w => w.id === (r.ws ?? r.pick))
  try {
    if (ws && ownWs(me, ws, '')) return
  } catch {
    throw new Error(`no workflow run ${r.id}`)
  }
  await rmAsk(p, `${what} the workflow run ${r.id} (${String(r.flow.name ?? r.workflow).slice(0, 80)})`, what === 'stop' ? 'Its agents stay as they are, in their tabs.' : 'It goes off the list; its workspace and tabs stay.')
}
// S7: an agent's Expose to the world: the project's `expose` (who gets in) is the rule when it has one (remote.ts holds
// every caller to it); without one, the user says yes in the app first, who and how long shown; once only
async function exposeAsk(p: Params) {
  const by = core.agentCaller(p.from)
  if (!by) return
  const ws = core.findWs(String(p.ws ?? ''))
  if (core.projectConfig(ws).expose?.trim()) return
  const port = Number(p.port)
  const mails = Array.isArray(p.mails) ? p.mails.map(String).filter((m: string) => m.trim()) : []
  const hours = Number(p.hours ?? 8)
  await rmAsk(p, `Expose localhost:${port} to the world?`, `${mails.length ? `Only ${mails.join(', ')} (Cloudflare emails each a code)` : 'Anyone with the link'}, ${hours ? `for ${hours} hour${hours === 1 ? '' : 's'}` : 'until you stop it'}: ${ws.name ?? ws.id}'s :${port} at a public address.`, 'expose')
}
// S11: --asked is the agent's own word. Its rename of a workspace you named asks you; said yes, it's asked
async function renameAsk(p: any) {
  if (!core.agentCaller(p.from)) return p
  const { asked: _, ...q } = p
  const w = q.name === undefined ? undefined : core.findWs(String(q.id ?? ''))
  if (!w?.named || !p.asked || !String(q.name ?? '').trim() || q.auto) return q // no --asked: core's refusal says how
  await rmAsk(p, `rename the workspace ${w.name ?? w.id} to ${String(q.name).trim().slice(0, 80)}`, 'You named it, so its name stays unless you say so.')
  return { ...q, asked: true }
}
async function wsRmAsk(p: Params) {
  const by = core.agentCaller(p.from)
  if (!by) return
  const ws = core.findWs(String(p.id ?? ''))
  const n = (await core.wsPeek(ws.id).catch(() => ({}))) as { dirty?: number; ahead?: number; unpushed?: number }
  if (ws.from === by && ws.id !== by && !n.dirty && !n.unpushed) return // R1: its own worker, with nothing only there
  const lost = [n.dirty ? `${n.dirty} uncommitted file${n.dirty === 1 ? '' : 's'}` : '', n.unpushed ? `${n.unpushed} commit${n.unpushed === 1 ? '' : 's'} on no remote` : ''].filter(Boolean).join(', ')
  await rmAsk(p, `delete the workspace ${ws.name ?? ws.id}`, `Its folder and its tabs go${ws.id === by ? ' (its own: the agent ends with it)' : ''}.${lost ? ` With it: ${lost}.` : ''}`)
}
async function crossAsk(p: Params, kind: 'send' | 'screen' | 'emit', target: unknown = p.target, text: unknown = p.text) {
  const by = core.agentCaller(p.from)
  if (!by) return
  const name = (id: string) => core.state.workspaces.find(w => w.id === id)?.name ?? id
  const tab = kind === 'emit' || target === null ? undefined : core.resolveTarget(String(target ?? '')) // null: a new tab (tabNew's prompt)
  const to = tab ? tab.workspace : wsRef(String(p.ws ?? ''))
  // Recording mode: a private workspace's screen or terminal is none to an agent of another (no question, so its name
  // never shows), in a missing one's words
  if (kind !== 'emit' && to) hiddenNo(by, core.state.workspaces.find(w => w.id === to), String(target ?? p.ws ?? '').split('/')[0])
  // its own, or one it started (a worker: laki new from its tab, from), whose prompt it wrote anyway: no question
  if (!to || to === by || (kind !== 'emit' && core.state.workspaces.find(w => w.id === to)?.from === by) || crossOk.has(`${kind}:${by}>${to}`)) return
  const what = tab ? tab.name : kind === 'emit' ? `custom.${String(p.name ?? '').replace(/^custom\./, '')}` : 'a new agent tab'
  if (!core.clients.size) throw new Error(`${name(to)} is another workspace: the user allows that in Laki's window, and it isn't open`)
  const agent = core.state.tabs.find(t => t.id === fromTab(p.from))?.name ?? 'An agent'
  const said = kind === 'send' ? String(text ?? '') : kind === 'emit' ? JSON.stringify(p.data ?? {}) : undefined
  const how = await answered({ ev: 'toolAsk', req: randomBytes(8).toString('hex'), cross: kind, agent, from: name(by), to: name(to), target: what, text: said && said.length > 2000 ? `${said.slice(0, 2000)}\n… and ${said.length - 2000} more characters` : said, ws: by, tab: fromTab(p.from) })
  if (how === 'always') crossOk.add(`${kind}:${by}>${to}`)
  else if (how !== 'once') throw new Error(`${tab ? `${tab.name} is in ${name(to)}` : `${what} is for ${name(to)}`}, another workspace: ${how === 'deny' ? 'the user said no' : 'no answer from the user'}`)
}

// an agent's command in a new terminal tab (tabNew's cmd): it runs as you, past the agent's own permission prompts, so
// you allow it in the app each time (no Always); no window, no answer or a no: refused
const CMD_ASK = 2000
// and padding that would push its end out of the dialog's sight (macOS hides its scrollbar): a blank line, or more rows
// than it shows (each line's, wrapped at about 50 characters: spaces between words count)
const BLANK = /\n[ \t]*\n/
const CMD_ROWS = 20
const rowsOf = (cmd: string) => cmd.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 50)), 0)
async function cmdAsk(from: Params, by: string, ws: string, cmd: string) {
  const name = (id: string) => core.state.workspaces.find(w => w.id === id)?.name ?? id
  const to = ws
  if (HIDDEN.test(cmd)) throw new Error("the command has characters the user couldn't see (a control, direction or zero-width one): ask them to run it, or put it in a script") // you allow what you read
  if (cmd.length > CMD_ASK) throw new Error(`the command is longer than ${CMD_ASK} characters, too long to show the user whole: ask them to run it, or put it in a script`) // you allow what you read, all of it
  if (BLANK.test(cmd) || rowsOf(cmd) > CMD_ROWS) throw new Error(`the command has blank lines, or more than the ${CMD_ROWS} rows the ask shows, too much to show the user whole: ask them to run it, or put it in a script`)
  if (!core.clients.size) throw new Error("an agent's command runs once the user allows it in Laki's window, and it isn't open: ask the user to run it")
  const agent = core.state.tabs.find(t => t.id === from?.tab)?.name ?? 'An agent'
  const how = await answered({ ev: 'toolAsk', req: randomBytes(8).toString('hex'), cross: 'cmd', agent, from: name(by), to: name(to), target: 'a command', text: cmd, ws: by, tab: from?.tab })
  if (how !== 'once') throw new Error(`${how === 'deny' ? 'the user said no to' : 'no answer from the user for'} the command: ask them to run it themselves`)
}

// a tab's state (laki hook) comes from that tab's agent: with its start's key (LAKI_HOOK, core's spawnTab), else from a
// process of that tab or of none (yours: laki hook typed, a test's). Another tab's process, or a key that isn't this
// start's, is refused: it would end that agent's turn (its queue delivered, a workflow's block ended with words it chose,
// the Done check), run the tool gates on input it chose and fire tool.call. A hook is looked up only without its key
// (whoCalls never does: one per tool call). ponytail: the key is in the agent's env, which a process of yours can
// read; per-tab users are the real fix
async function hookWho(sock: Socket, p: Params, known?: Tab, app = false) {
  if (p.key !== undefined) {
    if (core.hookOk(String(p.tab ?? ''), p.key)) return
    throw new Error("not this tab's start: a tab's state comes from its own agent")
  }
  if (app) return
  const tab = await callerOf(sock, known)
  if (tab === null || sock.readableEnded || sock.destroyed) throw new Error(whyNot.get(sock) ?? core.WHO)
  if (tab && tab.id !== p.tab) {
    log(`hook refused: ${tab.id} reported ${String(p.tab).slice(0, 40)}'s state`)
    throw new Error("a tab's state comes from its own agent")
  }
}

// the ticks' now (storageTidy, archivedTidy, scheduleTick…): a test's daemon only (dir.ts' inRig); any other caller's
// clock is the Mac's, else a date years ahead deletes every storage folder's files at once
const TEST_CLOCK = inRig() && process.env.LAKI_TEST_CLOCK !== '0' // 0: a test's daemon that takes none (api.test's)

// D9: remote access's activity log (remoteLog.ts): every remote call but these reads, after it went through. D7's
// ANSWER table's reads (and the passkey's steps: remote.ts logs an unlock itself); what a full-level page does beyond
// ANSWER is a change. A line names the workspace and tab and what was done: a message's or prompt's first 80
// characters, never a secret's value; a terminal's keys once a minute per tab ('input')
const READS = new Set('canvasRead issueView flowTrustDiff aiCredits wsSpend prCosts agentLog agentCalls diskUsage voiceModels ping state agentModels projectFile branches csMachines wsPeek overlapCheck wsStat doctor hooksSeen unread seen showDone tabFocus uiDo memoryCompactLog cliState storageInfo apps termShells bgGet prLog logs scriptLogs progress turnDiff turnList sideState prList prRefresh meme aiState aiChats aiImage worktreeList \
diff baseBranches files fileRead fileSearch fileSearchAll dbRead sourceGuess artifactList skills agentCommands issueList usageDays commits commitDiff prLabels ghCard prThreads prTalk blame fileWeb prDiff prFile prFiles cloudflared usage limits accounts resources screen view resize detach widgetRender widgetLogs widgetFull widgetWhat studioChats widgetFiles widgetEvents widgetTools widgetRuns widgetAnnotations planList planGet \
planFile noteList noteGet noteFile todoListGet chatRead chatSearch bgOutput flowList flowGet flowHistory prompts chatList hookList passkeyOptions passkeyRegister passkeyChallenge passkeyUnlock passkeyPin failDismiss'.split(' '))
for (const k of READS) if (!Object.hasOwn(ANSWER, k)) throw new Error(`READS' ${k} isn't one of ANSWER's (D7): D9 logs what it doesn't call a read`)
const tabWords = (id: unknown) => {
  try {
    const t = core.resolveTarget(String(id ?? ''))
    const w = core.state.workspaces.find(x => x.id === t.workspace)
    return `${w?.name ?? t.workspace} · ${t.name}`
  } catch {
    return String(id ?? '').slice(0, 60)
  }
}
const keysSaid = new Map<string, number>() // 'input': the last line per tab
function remoteLine(method: string, p: Params): string | undefined {
  if (method === 'send') return `to ${tabWords(p.target)}: "${clip80(p.text)}"`
  if (method === 'answer') return `answered ${tabWords(p.tab)}: ${clip80(p.label ?? p.pick ?? p.n ?? (p.text !== undefined ? 'its own words' : ''))}`
  if (method === 'secretGive') return `gave ${tabWords(p.tab ?? p.id)} the secret it asked for`
  if (method === 'elicitAnswer') return `answered ${tabWords(p.tab)}'s MCP server: ${p.action}`
  if (method === 'wsNew') return `new workspace${p.project ? ` in ${p.project}` : ''}${p.prompt ? `: "${clip80(p.prompt)}"` : ''}`
  if (method === 'tabNew') return `new tab in ${p.ws ?? '?'}${p.prompt ? `: "${clip80(p.prompt)}"` : ''}`
  if (method === 'aiAsk') return `asked Laki AI: "${clip80(p.text)}"`
  if (method === 'input') {
    const tab = String(p.tab ?? '')
    if (Date.now() - (keysSaid.get(tab) ?? 0) < 60_000) return undefined
    keysSaid.set(tab, Date.now())
    return `typed in ${tabWords(tab)}'s terminal`
  }
  const where = p?.ws ?? p?.tab ?? p?.target ?? p?.id
  return `${method}${typeof where === 'string' && where ? ` (${where.slice(0, 60)})` : ''}`
}
const deviceName = (id?: string) => (id && core.state.remoteDevices?.find(d => d.id === id)?.name) || 'the link’s page'

// Touch ID (shared/confirm.ts): main mints a ticket once the prompt passed (ticketMint: the app's token from main's own
// process, appPeer; a test's daemon: the rig's), the renderer's call carries it as touchTicket. With settings.touchId on,
// a CONFIRM call without a live one for that action is refused, whoever makes it: the CLI, a phone, an agent, the app's
// own token. A ticket is used once (tried for another action, it's gone too) and lives TICKET_MS; touchTicket is taken
// off every call before its handler
const tickets = new Map<string, { what: ConfirmWhat; until: number }>()
function ticketMint(p: { what?: unknown; now?: unknown }) {
  if (!confirmKnown(p.what)) throw new Error(`a ticket for what? ${Object.keys(CONFIRM).join(', ')}`)
  const now = Date.now()
  for (const [k, t] of tickets) if (t.until < now) tickets.delete(k)
  const ticket = randomBytes(24).toString('hex')
  tickets.set(ticket, { what: p.what, until: (typeof p.now === 'number' ? p.now : now) + TICKET_MS })
  return { ticket }
}
function ticketNo(method: string, params: unknown) {
  if (!params || typeof params !== 'object') return params
  const { touchTicket, ...p } = params as Record<string, unknown>
  if (!core.state.settings?.touchId) return 'touchTicket' in params ? p : params
  const what = confirmOf(method, p, { touchId: true, presets: core.presets(), agent: core.state.settings?.agent, telegram: core.state.telegram?.level })
  if (!what) return 'touchTicket' in params ? p : params
  const t = typeof touchTicket === 'string' ? tickets.get(touchTicket) : undefined
  if (typeof touchTicket === 'string') tickets.delete(touchTicket)
  if (!t || t.what !== what || t.until < Date.now()) throw new Error(`to ${CONFIRM[what]}, Laki asks for Touch ID first (Settings › General): do it in Laki's window`)
  return p
}

// agentLog.ts: an agent's tab's call (its from, else its caller: whoCalls' own) that changed something (not one of READS,
// nor its own hooks, its events or an attach), or was refused, with why. agentWhat: the call's names and ids only, a
// value of AGENT_WHAT's keys that is a short plain string or a number; never a prompt, a message, a file's text or env
const AGENT_QUIET = new Set(['hook', 'events', 'attach'])
const AGENT_WHAT = ['ws', 'id', 'tab', 'target', 'project', 'preset', 'name', 'act', 'kind', 'mode', 'path', 'file', 'branch', 'base', 'pr', 'script', 'widget', 'action', 'event', 'flow', 'port']
type Who = { ws?: unknown; tab?: unknown }
const agentWhat = (p: Record<string, unknown>) =>
  AGENT_WHAT.flatMap(k => (v => ((typeof v === 'string' && v && v.length <= 120 && !/[\n\r\0]/.test(v)) || (typeof v === 'number' && Number.isFinite(v)) ? [`${k} ${v}`] : []))(p[k])).join(', ') || undefined
const agentKeys = new Map<string, number>() // input: once a minute per tab, as remote access's log
function agentLine(method: string, params: unknown, e?: unknown) {
  try {
    const p = (params && typeof params === 'object' ? params : {}) as Record<string, unknown> & { from?: Who; caller?: Who }
    const by = core.agentCaller(p.from) ? p.from : core.agentCaller(p.caller) ? p.caller : undefined
    if (!by || (e === undefined && (READS.has(method) || AGENT_QUIET.has(method)))) return
    const tab = String(by.tab)
    if (method === 'input' && e === undefined) {
      if (Date.now() - (agentKeys.get(tab) ?? 0) < 60_000) return
      agentKeys.set(tab, Date.now())
    }
    agentDid({ at: Date.now(), tab, ws: core.agentCaller(by)!, method, what: agentWhat(p), ...(e !== undefined && { refused: core.firstLine(e).slice(0, 200) }) })
  } catch {}
}

// toolDays.ts: a call by an agent (its tab's token, S12: known; else the from or caller whoCalls found), counted; its
// hooks aside (Laki's, not the agent's choice). Sync and in a try: nothing awaited, never a call's failure
function toolTally(method: string, params: unknown, known: Tab | undefined, how: 'ok' | 'refused' | 'error', e?: unknown) {
  try {
    if (method === 'hook') return
    const p = (params && typeof params === 'object' ? params : {}) as { from?: unknown; caller?: unknown }
    if (core.agentTab(known && { tab: known.id }) || core.agentCaller(p.from) || core.agentCaller(p.caller)) toolCount(method, how, e)
  } catch {}
}
// known: the agent's tab a call's token is of (S12, /rpc only); app: the call came with the app's token (S1)
// a blocked event loop (a hung daemon: main pings it, the window says so): a tick more than 2 s late is one line in the
// log, with how late and the API methods running or begun in the last two looks (the one that blocked is among them: a
// sync stretch ends before the look, and the look can run before the ticker's late tick, which it then sees one look
// later), at most once a minute. A ticker of its own, not monitorEventLoopDelay: that histogram's reset() forgets its
// last tick too, so a look run after a block but before the histogram's late tick lost the block for good
const running: string[] = []
let begun = new Set<string>()
let begunBefore = new Set<string>()
const TICK = Math.min(500, Math.max(50, Math.floor((Number(process.env.LAKI_LOOP_REPORT_MS) || 2000) / 4)))
let tickAt = performance.now()
let worst = 0
setInterval(() => {
  const now = performance.now()
  worst = Math.max(worst, now - tickAt - TICK)
  tickAt = now
}, TICK).unref()
let lateSaid = 0
setInterval(() => {
  const ms = worst
  worst = 0
  const who = [...new Set([...running, ...begun, ...begunBefore])].slice(0, 6)
  begunBefore = begun
  begun = new Set()
  if (ms <= 2000 || Date.now() - lateSaid < 60_000) return
  lateSaid = Date.now()
  log(`the event loop was blocked for ${(ms / 1000).toFixed(1)} s (API methods running then: ${who.join(', ') || 'none'})`)
}, Number(process.env.LAKI_LOOP_REPORT_MS) || 2000).unref() // tests' shorter
// a remote page's outbox (renderer outbox.ts): a send or an answer it may send again after a lost reply carries its own
// id (cid); the last CIDS of each device (else of the connection; /rpc's: rpc) are kept with their call: a repeat gets
// its answer and isn't done again. A call that failed is forgotten (its retry runs)
const CIDS = 100
const cids = new Map<string, Map<string, Promise<unknown>>>()
async function once(c: core.Conn | undefined, cid: string, run: () => Promise<unknown>) {
  const who = c?.device ?? (c ? `conn ${c.id}` : 'rpc')
  const kept = cids.get(who) ?? (cids.set(who, new Map()), cids.get(who)!)
  const was = kept.get(cid)
  if (was) return was
  const p = run()
  kept.set(cid, p)
  if (kept.size > CIDS) kept.delete(kept.keys().next().value!)
  p.catch(() => kept.get(cid) === p && kept.delete(cid))
  return p
}
// the busy calls that only touch the view's own state (an agent's hooks, keys, what you looked at, a pane's size): their
// save waits its SAVE_MS with the rest (stateSave.ts); any other call's answer comes once what it changed is written
const SAVE_LATER = new Set(['hook', 'input', 'resize', 'seen', 'unread', 'tabFocus', 'layoutSet', 'layoutMove', 'progress', 'view', 'detach', 'ping', 'presence', 'chatRead', 'widgetLogs', 'diff', 'termHeld', 'widgetRender', 'widgetRuns', 'usage', 'usageDays', 'resources', 'alerts', 'aiState'])
const flushSave = () => {
  try {
    core.saveFlush()
  } catch (e) {
    log('state not saved', e) // the call itself went through: its answer stands, the next save tries again
  }
}
async function call(method: string, params: any, c?: core.Conn, remote = !!c?.remote, sock = c && local.get(c), known?: Tab, app = !!c && apps.has(c), client?: clientsMod.Client) {
  method = oldName(method) // note.list → noteList, before every check keyed by the name: an alias passes the same ones
  if (params && typeof params === 'object' && 'byClient' in params) params = { ...params, byClient: undefined } // T1: the daemon's to say (clientCalls)
  const h = Object.hasOwn(table, method) ? table[method] : undefined
  if (!h) throw new Error(`unknown method ${method}`)
  if (!TEST_CLOCK && params && typeof params === 'object' && 'now' in params) params = { ...params, now: undefined }
  if (method === 'settingsSet' && params && typeof params === 'object') params = unmasked(params, core.state.settings ?? {}) // S3: the masks a masked view's Settings sends back are the values it has
  if (remote && remoteNo(method, params)) throw new Error(`not over remote access: do that on the Mac itself (${method})`)
  if (remote && remoteMod.levelOf(c?.device) === 'answer') answerNo(method, params) // D7
  if ((method === 'termAnswer' || method === 'termList' || method === 'termRevoke') && !app) throw new Error("only Laki's window allows a terminal") // before whoCalls: an unapproved terminal's would ask about itself
  if (method === 'clientAnswer' && !app) throw new Error("only Laki's window allows a trusted client") // T1: as termAnswer's
  if ((method === 'kcWrapper' || method === 'kcWrapped') && !app) throw new Error("only Laki's window wraps the Keychain's values") // its token only
  if (client && sock) params = await clientCalls(sock, method, params, client)
  else if (sock) params = await whoCalls(sock, method, params, known, app)
  let r
  let ran = false // its method began: a throw after is its error, before it a gate's refusal (toolDays.ts)
  try {
    if (sock) agentNo(method, params ?? {})
    if (method === 'ticketMint' && !(app && sock && (inRig() || (process.platform === 'darwin' && (await core.appPeer(sock.remotePort ?? 0)))))) throw new Error("only Laki's app makes a Touch ID ticket, as it asks for Touch ID")
    params = ticketNo(method, params)
    if (sock && method === 'hook') await hookWho(sock, params ?? {}, known, app)
    // alerts.ts: a card that waits goes with its caller (its socket closed: a tool's timeout, a killed CLI); gone is
    // the daemon's alone, never a caller's
    let left: (() => void) | undefined
    if (method === 'alertShow' || method === 'noticeShow') params = { ...(params && typeof params === 'object' ? params : {}), gone: sock && !sock.destroyed ? new Promise<void>(r => (sock.once('close', r), (left = () => sock.off('close', r)))) : undefined }
    running.push(method)
    begun.add(method)
    try {
      if (process.env.LAKI_TEST_BUSY === method) for (const end = Date.now() + 3000; Date.now() < end; ); // a test's blocked event loop (restart.test.ts)
      const cid = (method === 'send' || method === 'answer') && typeof params?.cid === 'string' && params.cid ? params.cid.slice(0, 64) : undefined
      ran = true
      r = cid ? await once(c, cid, async () => h(params ?? {}, c)) : await h(params ?? {}, c)
    } finally {
      running.splice(running.lastIndexOf(method), 1)
      left?.()
    }
  } catch (e) {
    agentLine(method, params, e)
    toolTally(method, params, known, ran ? 'error' : 'refused', e)
    if (params?.byClient) clientLine(method, params, e)
    throw e
  }
  if (!SAVE_LATER.has(method)) flushSave() // what it changed is on disk as it answers (stateSave.ts)
  agentLine(method, params)
  toolTally(method, params, known, 'ok')
  if (params?.byClient) clientLine(method, params)
  if (remote && !READS.has(method)) (line => line && activity({ device: deviceName(c?.device), method, line }))(remoteLine(method, params ?? {})) // D9
  // S3: the settings these answer with, whole only to you (your window, your own CLI call): an agent's, remote access's
  // and Laki AI's get them as the view has them
  if ((method === 'settingsSet' || method === 'presetSave') && r && !(c ? own.get(c)?.() : sock && !remote && !core.agentCaller(params?.from)))
    return method === 'settingsSet' ? maskSettings(r as Settings) : maskSettings({ presets: r as Settings['presets'] }).presets
  return r
}

const server = createServer(async (req, res) => {
  const reply = (code: number, body: unknown) => {
    const text = JSON.stringify(body) // before the head: a body that won't serialize becomes an error reply
    res.writeHead(code, { 'content-type': 'application/json' })
    res.end(text)
  }
  if (!hostOk(req.headers.host)) return reply(421, { error: 'host not allowed' })
  // #5: a shared MCP server (mcpShare.ts): an agent's MCP client, its tab's key in the path; never a page's (no Origin)
  if (req.url?.startsWith('/mcp/')) return req.headers.origin ? reply(403, { error: 'origin not allowed' }) : void mcpShareHttp(req, res, new URL(req.url, 'http://x').pathname).catch(e => !res.headersSent && reply(500, { error: (e as Error).message }))
  if (req.method === 'GET') {
    const u = new URL(req.url ?? '/', 'http://x')
    const w = /^\/widget\/([\w.-]+)$/.exec(u.pathname) // a JS widget's page: its own key, its own CSP
    const plan = u.pathname.startsWith('/plan/') // a brainstorm's prototype: the same
    if (u.pathname.startsWith('/mcp-app/')) return void mcpPage(u.pathname, u.searchParams).then(r => (res.writeHead(r.code, r.headers), res.end(r.body))) // an MCP App's page (mcpApps.ts): its own key, its own CSP
    if (u.pathname.startsWith('/artifact/') || u.pathname.startsWith('/worktree/')) return artifactPage(u.pathname, req.headers.origin, req.headers.host, res, u.searchParams.get('pick') === '1') // an artifact in the app's viewer: the key in its path
    if (u.pathname === '/img') return imgPage(u.searchParams, res) // an extension's picture for the app window: the view's key
    if (PWA.has(u.pathname)) return pwaPage(u.pathname, res) // M4: the page as an app, while remote access runs
    if (!w && !plan) return page(u.pathname, res) // no secrets: any origin
    const r = w ? widgetPage(w[1], u.searchParams) : planPage(u.pathname, u.searchParams)
    res.writeHead(r.code, r.headers)
    return res.end(r.body)
  }
  if (!originOk(req.headers.origin)) return reply(403, { error: 'origin not allowed' })
  // remote access's PIN (remoteMod.remotePin): from its page only, with the link's key in the body
  if (req.method === 'POST' && req.url === '/pin') {
    if (!req.headers.origin || req.headers.origin !== remoteMod.remoteOrigin()) return reply(403, { error: 'origin not allowed' })
    let body = ''
    for await (const chunk of req) {
      body += chunk
      if (body.length > 4096) return reply(413, { error: 'too big' })
    }
    try {
      // D3: a paired device's cookie; D5: the address the tunnel says it came from (ipOf)
      const { cookie, ...out } = remoteMod.remotePin(JSON.parse(body) ?? {}, { cookie: req.headers.cookie, ua: String(req.headers['user-agent'] ?? '').slice(0, 400), ip: ipOf(req) })
      if (cookie) res.setHeader('set-cookie', cookie) // HttpOnly: the page never reads it
      return reply(200, out)
    } catch (e) {
      return reply(200, { error: (e as Error).message })
    }
  }
  // M4: a paired device's Web Push ({}: the key to subscribe with; { sub }: its subscription, a browser vendor's push
  // service's; { off: true }) and its notification's taps (/tap: nonce:n:sig, as ntfy's): from the page's origin, with
  // the device's cookie (remoteMod.deviceOf: a stable address, not expired)
  if (req.method === 'POST' && (req.url === '/push' || req.url === '/tap')) {
    if (!req.headers.origin || req.headers.origin !== remoteMod.remoteOrigin()) return reply(403, { error: 'origin not allowed' })
    const id = remoteMod.deviceOf(req.headers.cookie)
    if (!id) return reply(401, { error: 'not a paired device' })
    let body = ''
    for await (const chunk of req) {
      body += chunk
      if (body.length > 8192) return reply(413, { error: 'too big' })
    }
    if (req.url === '/tap') return phoneMod.tapIn(body).then(() => reply(200, { ok: true }), e => reply(400, { error: (e as Error).message }))
    try {
      const o = JSON.parse(body || '{}') ?? {}
      if (o.off === true) return remoteMod.devicePush(id, undefined), reply(200, { ok: true })
      if (o.sub === undefined) return reply(200, { key: phoneMod.vapid().pub })
      if (!subOk(o.sub)) return reply(400, { error: "not a subscription from a browser's push service" })
      remoteMod.devicePush(id, o.sub)
      return reply(200, { ok: true })
    } catch (e) {
      return reply(400, { error: (e as Error).message })
    }
  }
  if (req.method !== 'POST' || req.url !== '/rpc') return reply(404, { error: 'not found' })
  // S12: a tab's own token (LAKI_TAB_TOKEN, this start's: core's spawnTab) is as good as ours, and an agent tab's says
  // who calls: that tab, whatever its process tree became (setsid, a double fork, launchctl) and whatever its env says.
  // A shell tab's only lets the call in: who typed there is looked up as before (an agent's ps reads its env). Never
  // from remote access's page, and not on the WebSocket (the app's)
  const bearer = req.headers.authorization?.replace(/^Bearer /, '')
  const far = !!req.headers.origin && req.headers.origin === remoteMod.remoteOrigin()
  const mine = far ? undefined : core.tabOfToken(bearer)
  // T1: a trusted client's token (clients.ts): /rpc only, never remote access's page; one revoked or unknown says so
  const client = far || mine ? undefined : clientsMod.clientOf(bearer)
  if (!far && !mine && !client && clientsMod.isClientToken(bearer)) {
    // T12: counted, with its caller once the peer lookup says; never the token
    clientLogMod.unknownToken()
    void core.peerWho(req.socket.remotePort ?? 0).then(w => clientLogMod.unknownBy(w.tab ? `a Laki tab (${w.tab.id})` : w.term?.cmd), () => {})
    return reply(401, { error: clientsMod.CLIENT_GONE })
  }
  const device = far && !tokenOk(bearer, req.headers.origin) ? remoteMod.deviceOf(req.headers.cookie) : undefined // D3: a paired device's cookie, from its origin only
  if (device && remoteMod.deviceLocks(device)) return reply(423, { error: 'this device unlocks on its page first (a passkey)' }) // D6: no call outside an unlocked page's socket
  if (!mine && !client && !device && !tokenOk(bearer, req.headers.origin)) return reply(401, { error: 'bad token' })
  const app = isApp(bearer, req.headers.origin)
  // S14: remote access's /rpc is sealed: a salt of the page's own in x-laki-e2e (never one seen in the last 10 minutes),
  // its body a frame (e2e.ts), the answer one too. A clear call: refused (426). An address whose sealed calls keep
  // failing is refused a while (429: sealedFailed)
  const who = far ? farWho(req) : ''
  if (far && (failsOf(who)?.n ?? 0) >= FAILS_MAX) return reply(429, { error: 'too many failed calls: try again in a minute' })
  const salt = far ? saltOf(req.headers['x-laki-e2e']) : undefined
  if (far && !salt) return req.headers['x-laki-e2e'] ? (sealedFailed(who), reply(400, { error: 'a salt seen before: a replay' })) : reply(426, { error: OLD_PAGE })
  if (salt) res.once('close', () => saltsBusy.delete(salt.h)) // reserved while its body streams and opens: kept by then (saltKeep), or free again
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    chunks.push(chunk)
    if ((size += chunk.length) > 16 << 20) return reply(413, { error: 'too big' })
  }
  let body = Buffer.concat(chunks).toString()
  let sealedCh: e2e.Channel | undefined
  if (salt) {
    const f = e2e.first(remoteMod.e2eSecrets(req.headers.cookie), salt.b, Buffer.concat(chunks))
    if (!f) return sealedFailed(who), reply(400, { error: 'not sealed with its key' })
    sealedCh = f.ch
    body = String(f.plain)
  }
  const sealedAt = sealedCh ? Number((() => { try { return JSON.parse(body)?.at } catch { return NaN } })()) : 0
  const reply2 = (code: number, o: object) => (sealedCh ? (res.writeHead(code, { 'content-type': 'application/octet-stream' }), res.end(sealedCh.seal(JSON.stringify(o)))) : reply(code, o))
  if (sealedCh && !(Math.abs(Date.now() - sealedAt) <= SEALED_AGE)) return sealedFailed(who), reply2(400, { error: "a sealed call from more than 5 minutes ago: a replay, or this Mac's clock is off" })
  if (far) remoteMod.remoteSeen() // T10: a device used it
  const unkept = salt && saltKeep(salt.h)
  if (unkept) return reply2(503, { error: unkept })
  try {
    const { method, params } = JSON.parse(body)
    // S1: the app's token for the app's own process, with daemon.json's: a daemon it didn't start (appPeer checks it)
    if (method === 'termHeld') return reply(200, { result: !far && (await termHeld(req.socket)) }) // S1: the CLI's own, while its call waits for Allow this terminal
    if (method === 'appPair') return reply(200, !far && !mine && !client && !app && (await core.appPeer(req.socket.remotePort ?? 0)) ? { result: { token: appToken } } : { error: "only Laki's app gets its token" })
    // remote access's: a Conn of its own (no socket to look up), its device's for D7's level
    reply2(200, { result: (await (far ? call(method, params, { id: 0, remote: true, ...(device && { device }), send: () => {} }) : call(method, params, undefined, false, req.socket, mine?.kind === 'agent' ? mine : undefined, app, client))) ?? null })
  } catch (e) {
    reply2(200, { error: (e as Error).message })
  }
})
// S14: a sealed /rpc's salt (16 bytes, base64), once: one seen in the last 10 minutes is a replay; its body's at (when the
// page sealed it) within 5 minutes of now, so one older than the salts kept is refused too. A salt is kept only once its
// call opened with the page's key and its at passed (saltKeep): the tunnel sees the bearer and this header, and junk
// from it never fills the map. While its body streams it's reserved (saltsBusy): two copies in flight can't both pass.
// None younger than 2 × SEALED_AGE is dropped: full, a call is refused (503). A restart forgets none: they're kept in
// <data>/e2e-salts.json (0600). Not "refuse an at before this daemon's start": a phone whose clock is a minute behind
// would be refused for a minute after every start
const SEALED_AGE = 300e3
const SALTS_MAX = 20000
const SALTS_FILE = join(dir, 'e2e-salts.json')
const saltsSeen = new Map<string, number>(
  Object.entries((readJson<Record<string, number>>(SALTS_FILE) ?? {}) as Record<string, unknown>)
    .filter((e): e is [string, number] => typeof e[1] === 'number' && Date.now() - e[1] <= 2 * SEALED_AGE)
    .sort((a, b) => a[1] - b[1]), // oldest first, as saltKeep drops them
)
const saltsBusy = new Set<string>()
let saltsUnkept = false // the last write failed: said once in daemon.log
// kept by its bytes' own spelling: the 22nd character's low 4 bits aren't the salt's, so 16 spellings decode to one salt
function saltOf(s: unknown): { h: string; b: Buffer } | undefined {
  if (typeof s !== 'string' || !/^[A-Za-z0-9+/]{22}==$/.test(s)) return undefined
  const b = Buffer.from(s, 'base64')
  const h = b.toString('base64')
  if (saltsSeen.has(h) || saltsBusy.has(h)) return undefined
  saltsBusy.add(h)
  return { h, b }
}
// its call opened and is recent: kept, on disk too before the call runs; '' then, else why it's refused (503): full of
// live salts, or the file couldn't be written (fails closed: run without it, a restart would forget the salt and a
// replay of the call would run again)
function saltKeep(h: string): string {
  const now = Date.now()
  for (const [k, at] of saltsSeen) if (now - at > 2 * SEALED_AGE) saltsSeen.delete(k)
  else break // oldest first: the rest are newer
  if (saltsSeen.size >= SALTS_MAX) return 'too many sealed calls in the last 10 minutes: try again in a few'
  saltsSeen.set(h, now)
  saltsBusy.delete(h)
  try {
    writeAtomic(SALTS_FILE, JSON.stringify(Object.fromEntries(saltsSeen)), 0o600)
    saltsUnkept = false
  } catch (e) {
    saltsSeen.delete(h) // not kept: the same call may come again once the file can be written
    if (!saltsUnkept) log(`e2e salts not kept: ${(e as Error).message}: sealed calls refused till a write works`) // once till then
    saltsUnkept = true
    return "this Mac couldn't save the call's replay guard (e2e-salts.json): try again in a moment"
  }
  return ''
}
// a failed sealed call (a salt again, not its key, too old), by the address the tunnel says (ipOf; one that lies dodges
// it: saltKeep is what holds against a flood): FAILS_MAX in a minute and that address is refused till the minute's out.
// ponytail: FAILS_KEPT addresses at most, the oldest forgotten
const FAILS_MAX = 20
const FAILS_KEPT = 1000
const fails = new Map<string, { n: number; at: number }>()
const failsOf = (who: string) => (f => (f && Date.now() - f.at < 60e3 ? f : undefined))(fails.get(who))
function sealedFailed(who: string) {
  const f = failsOf(who) ?? { n: 0, at: Date.now() }
  f.n++
  fails.delete(who)
  fails.set(who, f)
  if (fails.size > FAILS_KEPT) fails.delete(fails.keys().next().value!)
}
const OLD_PAGE = 'Laki was updated: remote access is end to end now. Open a new link from Laki on your Mac (Settings › Remote access).'

// L15: a refused WebSocket logged once per address and Origin, then how many more once a minute: a page that retries
// for good doesn't fill daemon.log (it rotates past 10 MB as it runs too: logTick)
const refused = new Map<string, number>() // the ones since the last minute's line
let refusedStop: (() => void) | undefined
function refusedWs(who: string) {
  const n = refused.get(who)
  if (n === undefined) log('refused websocket', who)
  refused.set(who, (n ?? -1) + 1)
  refusedStop ??= ticks.register('refusedWs', 60000, () => {
    for (const [k, more] of refused) more ? (log(`refused websocket ${k}: ${more} more in the last minute`), refused.set(k, 0)) : refused.delete(k)
    if (!refused.size) refusedStop?.(), (refusedStop = undefined)
  }, { unref: true })
}

// D3: a paired device's sockets, by its id: closed the moment it's revoked or expires
const devSocks = new Map<import('ws').WebSocket, string>()
// D6: what a locked page (a passkey device's, before its unlock) may call and be sent
const UNLOCK = new Set(['ping', 'passkeyChallenge', 'passkeyUnlock', 'passkeyPin'])
const LOCK_EVS = new Set(['locked', 'passkey'])
// a locked page gets how to unlock and the answers to the calls it made while locked (asked), not one made before
const lockOk = (c: core.Conn, m: unknown) => typeof m === 'object' && m !== null && !Buffer.isBuffer(m) && (LOCK_EVS.has((m as any).ev) || ((m as any).ev === undefined && !!c.asked?.has((m as any).id)))
const devOf = (c?: core.Conn) => {
  if (!c?.device) throw new Error("a paired device's page only")
  return c.device
}
// locked: its page asks (pin: Use PIN instead is there); unlocked: the state and what waits, as a page that opened
const lockedSay = (c: core.Conn) => c.send({ ev: 'locked', pin: remoteMod.pinFallback() })
// locked again (its idle minutes): off its terminals too, so none waits on it as their responder (its page attaches
// again as it unlocks: api.ts' open)
function lock(c: core.Conn) {
  c.locked = true
  c.asked = new Set()
  for (const s of core.sessions.values()) s.detach(c)
  lockedSay(c)
}
function unlocked(c: core.Conn) {
  if (!c.locked) return true
  c.locked = false
  c.asked = undefined
  c.at = Date.now()
  core.hello(c)
  widgetAsks(c)
  noticesTo(c)
  return true
}
// D6: a passkey device's page with no call for its idle minutes locks (its next call would too): told at once
// and a locked one whose lock is gone for good (passkeys turned off, its passkey gone: lockGone) opens
function idleLock(now = Date.now()) {
  const idle = remoteMod.idleMs()
  for (const c of core.clients)
    if (c.device && c.locked && remoteMod.lockGone(c.device)) unlocked(c)
    else if (c.device && idle > 0 && !c.locked && remoteMod.deviceLocks(c.device) && now - (c.at ?? now) > idle) lock(c)
}
// just paired: its page offers to set a passkey up
const offer = (c: core.Conn) => c.device && remoteMod.passkeyOffer(c.device) && c.send({ ev: 'passkey', offer: true })
remoteMod.onGone(ids => {
  for (const [ws, id] of devSocks) if (ids.includes(id)) ws.close(4401, 'revoked')
})
// remote access's sockets (a page token's and the paired devices'): closed as it stops
const farSocks = new Set<import('ws').WebSocket>()
remoteMod.onStopped(() => {
  for (const ws of farSocks) ws.close(4401, 'remote access stopped')
})
const wss = new WebSocketServer({ noServer: true, maxPayload: 34 << 20 }) // an attached 25 MB file (fileSave), in base64. ponytail: /rpc stays at 16 MB: the app's own go over the socket
let clientSeq = 0
server.on('upgrade', (req: IncomingMessage, socket, head) => {
  const url = new URL(req.url ?? '', 'http://x')
  // S11: remote access's page sends its token in its first message, never in the URL (a proxy's or Cloudflare's log
  // would keep it); the app and the CLI may keep ?token=
  const far = !!req.headers.origin && req.headers.origin === remoteMod.remoteOrigin()
  if (url.pathname !== '/ws' || !hostOk(req.headers.host) || !originOk(req.headers.origin) || (!far && !tokenOk(url.searchParams.get('token'), req.headers.origin))) {
    refusedWs(`${req.socket.remoteAddress ?? '?'} ${req.headers.origin ?? '(no origin)'}`)
    socket.end('HTTP/1.1 401 Unauthorized\r\n\r\n')
    return
  }
  wss.handleUpgrade(req, socket, head, ws => {
    if (!far) return opened(ws)
    // S14: its salt in clear, then its first message within 5 s, sealed (e2e.ts): { auth: <its token> }; a clear one
    // (a page from before S14) or one no secret opens closes it, nothing else sent
    const salt = e2e.salt()
    ws.send(JSON.stringify({ e2e: 1, salt: salt.toString('base64') }))
    const late = setTimeout(() => ws.close(4401, 'no auth'), 5000)
    ws.once('message', (raw, binary) => {
      clearTimeout(late)
      if (!binary) return ws.close(4426, OLD_PAGE)
      // its first frame: the page's own 16 bytes of salt, then the sealed auth; the key from both salts, so neither side's
      // old session can be played to the other
      const frame = Buffer.isBuffer(raw) ? raw : Buffer.concat(raw as Buffer[])
      const f = frame.length > 16 ? e2e.first(remoteMod.e2eSecrets(req.headers.cookie), Buffer.concat([salt, frame.subarray(0, 16)]), frame.subarray(16)) : undefined
      let said: unknown
      try {
        said = f && JSON.parse(String(f.plain))?.auth
      } catch {}
      if (f && typeof said === 'string' && tokenOk(said, req.headers.origin)) return opened(ws, undefined, f.ch)
      const device = f && remoteMod.deviceOf(req.headers.cookie) // D3: a paired device: its cookie, with the Origin checked above
      if (device) return opened(ws, device, f.ch)
      refusedWs(`${req.socket.remoteAddress ?? '?'} ${req.headers.origin} (${f ? 'a bad auth message' : 'not sealed with its key'})`)
      ws.close(4401, f ? 'bad token' : 'bad key')
    })
  })
  function opened(ws: import('ws').WebSocket, device?: string, ch?: e2e.Channel) {
    if (device) devSocks.set(ws, device), ws.once('close', () => devSocks.delete(ws))
    if (far) farSocks.add(ws), ws.once('close', () => farSocks.delete(ws))
    const locked = !!device && remoteMod.deviceLocks(device) // D6: its page unlocks first (a passkey, or the PIN)
    const app = isApp(url.searchParams.get('token'), req.headers.origin) // S1: the app's window: yours, never looked up
    // S7: its process is in an agent's tab, couldn't be found, or it's remote access's page (a phone is on camera too): in
    // Recording mode its state has no private workspace. Until its process is known, in that mode: as an agent's
    let agent = !app && (far || !!core.state.settings?.recording)
    let known = far || app // a local one's first state waits for whose it is (hello below): none before it, masked then whole
    let mine = app // S3: its process is known and in no agent's tab (your window, your own listener): the view's secrets go to it
    let wsTerm: core.Term | undefined // S1: a terminal of its own: the secrets only while it's allowed (Revoke, 12 hours idle: masked from the next state on)
    const mineNow = () => mine && (!wsTerm || core.termOk(wsTerm))
    const c: core.Conn = {
      id: ++clientSeq,
      ...(url.searchParams.get('patch') === '1' && { patch: true }), // P2: the renderer's (api.ts): states as patches
      remote: far,
      ...(device && { device, at: Date.now(), ip: ipOf(req) }),
      ...(locked && { locked: true, asked: new Set() }),
      send: msg => {
        if (ws.readyState !== ws.OPEN) return
        if (c.locked && !lockOk(c, msg)) return // D6: locked, nothing of Laki's but how to unlock and its calls' answers
        // a stalled client (asleep, hung): drop it rather than buffer without bound; it reconnects and
        // re-attaches from a snapshot
        if (ws.bufferedAmount > 32 << 20) return ws.terminate()
        const isState = typeof msg === 'string' ? msg.startsWith('{"ev":"state"') : (msg as { ev?: unknown })?.ev === 'state'
        // S7: in Recording mode a private workspace's events (its turns, asks, notices, output) as its state: none
        if (!isState && agent && core.state.settings?.recording && isHiddenEvent(typeof msg === 'string' ? JSON.parse(msg) : msg, core.state)) return
        if (isState && !known) return
        if (isState) {
          const m = (typeof msg === 'string' ? JSON.parse(msg) : msg) as { ev: 'state'; view: View; snap?: Sent; json?: string }
          const yours = mineNow() // a state only: termOk per message would run on every byte of a screen
          const needsMask = !yours || (agent && !!core.state.settings?.recording)
          const view = needsMask
            ? (v => (far && v.remote ? { ...v, remote: { ...v.remote, level: remoteMod.levelOf(c.device) } } : v))((v => (yours ? v : masked(v)))(agent ? recorded(m.view) : m.view))
            : m.view
          if (c.patch) {
            // P2: what changed since its last, as this client sees it (masked or not); the whole view first (hello)
            const d = viewDiff(c.sent, view as unknown as Record<string, unknown>, needsMask ? undefined : m.snap)
            c.sent = d.sent
            if (!d.msg) return
            msg = d.msg
          } else msg = needsMask ? { ev: 'state', view } : (m.json ??= JSON.stringify({ ev: 'state', view }))
        }
        const text = typeof msg === 'string' ? msg : JSON.stringify(msg)
        ws.send(ch ? ch.seal(text) : text) // S14: remote access's, sealed
      },
    }
    // looked up as it opens: the app's first keys don't wait. In Recording mode the first state waits for it (S7)
    if (app) apps.add(c)
    const who = c.remote ? undefined : (local.set(c, req.socket), app ? undefined : peerOf(req.socket).then(({ tab: t, term }) => void ((agent = !!t && !!core.agentCaller({ ws: t.workspace, tab: t.id })), (mine = !agent), (wsTerm = term)), () => void (agent = true))) // S1: a terminal not allowed yet: no secrets
    own.set(c, () => mineNow())
    core.clients.add(c)
    // the first state once it's known whose it is (S3: yours has the secrets, and it draws it once); remote's at once
    // a slow lookup (lsof under load): a masked one meanwhile, so the window isn't left with none
    const first = () => ((known = true), core.clients.has(c) && (c.locked ? lockedSay(c) : (core.hello(c), offer(c))))
    if (who) {
      const late = setTimeout(first, 500)
      void who.then(() => (clearTimeout(late), first()))
    } else first()
    const dk = device && ch ? remoteMod.deviceKeyNew(req.headers.cookie) : undefined // S14: a paired device's own key, given inside its sealed socket (its next visits have no link)
    if (dk) ws.send(ch!.seal(JSON.stringify({ ev: 'e2e-device', key: dk.toString('base64') }))) // past a locked page's filter: it can't come in again without it
    if (device && ch && remoteMod.pwaOn()) (p => p && ws.send(ch.seal(JSON.stringify({ ev: 'pins', ...p }))))(pinsNow()) // #P1: the page's files' hashes, sealed only (a quick tunnel: no worker to pin them)
    if (!c.remote) core.envAgain()
    if (!c.locked) widgetAsks(c), noticesTo(c), termAsksTo(c) // an extension's asks still waiting: this window shows them too; and the notices up (D6: a locked page's once it unlocks)
    if (core.clients.size === 1) widgetTick(undefined, 'open'), scheduleMod.reminderTick(), widgetEvent('app.open') // the app is back: what fell due meanwhile
    ws.on('message', async (raw, binary) => {
      let m: { id?: number; method: string; params?: any }
      try {
        m = JSON.parse(ch ? String(ch.open(binary ? (raw as Buffer) : Buffer.alloc(0))) : String(raw)) // S14: a frame that isn't sealed, a wrong tag or a counter seen: the socket closes
        if (ch) remoteMod.remoteSeen() // T10: a device's frame
      } catch (e) {
        if (ch) ws.close(4400, (e as Error).message.slice(0, 100))
        return
      }
      if (m.method === 'pinBad') return void (c.device && ch && pinBad(c.device, m.params?.bad)) // #P1: its worker's report, a paired device's sealed socket only (no api method: nothing else may say it); a locked page's too (it can't unlock past the warning)
      // D6: a paired device's page: its last call kept; a passkey one's locked again after its idle minutes, and while
      // locked only the unlock calls (even with remote access stopped meanwhile); one whose lock is gone for good opens
      if (c.device) {
        const now = Date.now()
        if (c.locked && remoteMod.lockGone(c.device)) unlocked(c)
        else if (!c.locked && remoteMod.deviceLocks(c.device) && remoteMod.idleMs() > 0 && now - (c.at ?? now) > remoteMod.idleMs()) lock(c)
        if (c.locked && m.id !== undefined) c.asked?.add(m.id)
        if (c.locked && !UNLOCK.has(m.method)) return m.id !== undefined && c.send({ id: m.id, error: 'locked: unlock with Face ID, Touch ID or the PIN' })
        c.at = now
      }
      if (m.method === 'attach') {
        const sock = local.get(c)
        try {
          if (sock) await crossAsk(await whoCalls(sock, 'attach', { target: m.params?.tab }, undefined, apps.has(c)), 'screen') // another workspace's terminal: asked, as a screen read
        } catch (e) {
          return c.send({ id: m.id, error: (e as Error).message })
        }
        try {
          resourcesMod.wake(m.params?.tab) // a look wakes an agent put to sleep
        } catch (e) {
          log('wake', e) // its folder gone: the old screen, which says so
        }
        const s = core.sessions.get(m.params?.tab)
        if (!s) return c.send({ id: m.id, error: `no session ${m.params?.tab}` })
        if (m.params.cols) core.resize(s.tab, m.params.cols, m.params.rows)
        const ro = m.params.ro === true // K1: an extension's terminal shown only: no keys, no replies
        return s.attach(
          c,
          m.params.cols,
          m.params.rows,
          r => c.send(r ? { id: m.id, result: { ...r, responder: !ro, exited: s.exited } } : { id: m.id, error: 'superseded by a newer attach' }),
          ro,
        )
      }
      try {
        const result = await call(m.method, m.params, c)
        if (m.id !== undefined) c.send({ id: m.id, result: result ?? null })
      } catch (e) {
        if (m.id !== undefined) c.send({ id: m.id, error: (e as Error).message })
      }
    })
    ws.on('close', () => {
      core.clients.delete(c)
      cids.delete(`conn ${c.id}`)
      if (wrappers.has(c)) wrapperSet(c, false) // the last wrapping window gone: plain from now (keychain.ts)
      for (const s of core.sessions.values()) s.detach(c)
    })
  }
})

const listening = new Promise<void>(r => server.once('listening', () => r()))
void remoteMod
  .reapChildren()
  .catch(e => log('reapChildren', e)) // L14: tunnels a crashed daemon left running
  .then(() => listening) // tunnelsBack skips the daemon's own port: known once it listens
  .then(() => (remoteMod.remoteBack(), remoteMod.tunnelsBack())) // then the ones state.json kept (remote access first: My domain's on the tunnels' connector): after them, so none of theirs is stopped
  .catch(e => log('tunnelsBack', e))
// an install from before hideSecrets: asked once, in Laki's window (a notice kept until answered), to turn it on
if (core.askSecrets.on) {
  const held = envSplit(core.plainEnv(), envAllowOf('claude', core.presetNamed('claude')?.envAllow)).held
  if (held.length)
    void Promise.resolve()
      .then(() => alertShow({ title: 'Secret-looking variables reach your agents', text: `Laki was started with ${held.length} (${held.slice(0, 4).join(', ')}${held.length > 4 ? '…' : ''}), and every agent gets them. Hide them? An agent's own sign-in key and what you set in Settings, a project or a profile still go through.`, choices: ['Hide them', 'Not now'] }, 'notice', 'Laki'))
      .then(a => (a as { choice?: string; timedOut?: boolean }).timedOut || core.settingsSet({ hideSecretsAsked: true, ...((a as { choice?: string }).choice === 'Hide them' && { hideSecrets: true }) }))
      .catch(e => log(`hideSecrets: no notice (${(e as Error).message})`))
}
// R9: an install from before the pty host's default: asked once, as hideSecrets is (its terminals in the daemon meanwhile)
if (core.askPty.on)
  void Promise.resolve()
    .then(() => alertShow({ title: 'Keep terminals alive when Laki restarts?', text: "Your agents' terminals then run in a process of their own: Laki's updates and restarts leave them running, and they come back as they were. New terminals from then on.", choices: ['Turn on', 'Not now'] }, 'notice', 'Laki'))
    .then(a => (a as { timedOut?: boolean }).timedOut || core.settingsSet({ ptyHostAsked: true, ...((a as { choice?: string }).choice === 'Turn on' && { ptyHost: true }) }))
    .catch(e => log(`ptyHost: no notice (${(e as Error).message})`))
// T10: remote access about to turn itself off: a push with Keep and a line in the window; off: a notice with Turn on again
remoteMod.remoteHooks.warn = text => (phoneMod.phoneRemoteIdle(text), broadcastApps({ ev: 'remoteIdle', text }))
remoteMod.remoteHooks.off = (text, again) =>
  void Promise.resolve()
    .then(() => alertShow({ title: 'Remote access is off', text: `${text}. Your devices stay paired.`, choices: ['Turn on again', 'OK'] }, 'notice', 'Laki'))
    .then(a => (a as { choice?: string }).choice === 'Turn on again' && again())
    .catch(e => log(`remote access: ${(e as Error).message}`))
phoneMod.remoteKeepHook.fn = () => void remoteMod.remoteKeep()
phoneMod.remotePage.fn = () => (v => (v?.url && !v.open ? v.url : undefined))(remoteMod.remoteView()) // a workflow ask's More: the origin alone
// R8: an archived workspace deleted within a day: a notice in Laki's window (kept until answered), Keep postpones it
Object.assign(resourcesMod.turnsOf, { kept: turnsKept, drop: turnsDrop }) // Disk's kept turns (resources.ts turnsOf: no import of turns.ts there)
archiveMod.soonSay.fn = ws => {
  const what = ws.soon?.what ?? []
  const text = `It was archived ${core.state.settings?.archivedDays} days ago and goes tomorrow${what.length ? `: ${what.join(' and ')} go to the trash` : ' (its branch stays)'}.`
  void Promise.resolve()
    .then(() => alertShow({ title: `${ws.name ?? ws.id} will be deleted`, text, choices: ['Keep', 'OK'], to: ws.id }, 'notice', 'Laki'))
    .then(a => (a as { choice?: string }).choice === 'Keep' && archiveMod.archivedKeep({ ws: ws.id }))
    .catch(e => log(`${ws.id}: no notice (${(e as Error).message})`))
}
await Promise.race([core.termStart().catch(() => {}), new Promise(r => setTimeout(r, 3000))]) // S1: the terminal that started this daemon is yours from the start (ps slow: not waited past 3 s)
server.listen(Number(process.env.LAKI_PORT || 0), '127.0.0.1', () => {
  const addr = server.address()
  port = typeof addr === 'object' && addr ? addr.port : 0
  const info = join(dir, 'daemon.json')
  writeFileSync(info, JSON.stringify({ port, token, pid: process.pid }), { mode: 0o600 })
  chmodSync(info, 0o600)
  if (appPipe)
    try {
      if (fstatSync(3).isSocket() || fstatSync(3).isFIFO()) writeSync(3, `${appToken}\n`) // S1: to the app that started us
      closeSync(3)
    } catch {}
  log(`laki daemon on 127.0.0.1:${port} (pid ${process.pid}, data ${dir})`)
  remoteMod.setDaemonPort(port)
  void tgMod.tgStart() // Settings › Telegram: its bot's name once, the long poll while it's paired
  // H4.5: idle, nobody looking: no client connected, or no window shown and no agent running (ticks.ts' slow and pause).
  // Not in the rig, where tests call with no window: LAKI_IDLE=1 tests it
  if (!inRig() || process.env.LAKI_IDLE === '1') ticks.setIdle(() => !core.clients.size || (![...core.clients].some(c => c.view?.shown !== false) && !core.state.tabs.some(t => core.rt.get(t.id)?.status === 'running')))
  ticks.register('snoozeTick', 60000, () => core.snoozeTick(), { idle: 'keep' }) // Needs you's snoozes, back on time
  ticks.register('scanPorts', Number(process.env.LAKI_PORT_SCAN_MS || 5000), resourcesMod.scanPorts, { idle: 'slow' })
  const prMs = Number(process.env.LAKI_PR_SCAN_MS) // tests' pace; else each minute, scanning every settings.prScan minutes
  ticks.register('prTick', prMs || 60000, () => (prMs ? prMod.scanPRs(process.env.LAKI_PR_BG === '1') : prMod.prTick()), { idle: 'slow' }) // LAKI_PR_BG: tests of the timer's own (bg) scans
  ticks.register('diskTick', 30_000, () => void (core.diskFullNow() && core.save()), { idle: 'keep' }) // R4: a full disk: the state written once there's room
  ticks.register('mcpAuthTick', Number(process.env.LAKI_MCP_AUTH_MS) || 20_000, () => mcpAuthTick(), { idle: 'slow' }) // an MCP server that needs a sign-in, read off a claude or codex tab's screen (mcpAuth.ts)
  ticks.register('loadTick', Number(process.env.LAKI_LOAD_MS) || 30_000, () => resourcesMod.loadTick(), { idle: 'slow' }) // #1: short on memory or overloaded
  ticks.register('simSweep', Number(process.env.LAKI_SIM_SWEEP_MS) || 60_000, () => simSweep(), { idle: 'keep' }) // #6: devices nobody uses, to sleep (while nobody looks above all)
  ticks.register('diskLowTick', Number(process.env.LAKI_DISK_LOW_MS) || 5 * 60_000, () => resourcesMod.diskLowTick(), { idle: 'slow' }) // before it's full: a notice once a low spell (tests' shorter)
  ticks.register('dndTick', 20_000, () => core.dndTick(), { idle: 'keep' }) // U8: Do not disturb ends on time, its digest shown
  ticks.register('logTick', 1_800_000, () => void rotateLog(join(dir, 'daemon.log'), true), { idle: 'keep', unref: true }) // R3: past 10 MB while it runs too (copied to .1, then cut: stdout stays open on it), not only at its start
  ticks.register('ghHour', 3_600_000, core.ghHour) // Laki's own gh calls, an hour's, in its log
  ticks.register('screensSave', screensMod.SCREEN_EVERY(), () => screensMod.screensSave(), { idle: 'slow' }) // #S1: shell tabs' screens whose output changed, kept for a restart
  ticks.register('backupTick', Number(process.env.LAKI_BACKUP_MS) || 3_600_000, () => void backupMod.backupTick(), { idle: 'keep' }) // #B2: the weekly backup, when it's due (tests: LAKI_BACKUP_MS, both the tick and the week)
  ticks.register('sweepRunning', Number(process.env.LAKI_SWEEP_MS) || 2000, core.sweepRunning, { idle: 'slow' }) // tests' shorter
  ticks.register('unansweredTick', 2000, () => unansweredTick()) // questions an agent moved past, for Needs you › Unanswered (only projects with it on)
  ticks.register('hookTick', 30000, () => core.hookTick(), { idle: 'slow' }) // hooks not heard: a tab's strip says so
  ticks.register('shellTick', 2000, core.shellTick, { idle: 'pause' })
  ticks.register('sleepTick', 60000, () => resourcesMod.sleepTick(), { idle: 'slow' })
  ticks.register('longTurnTick', 60000, () => longTurnTick())
  ticks.register('ticketTick', Number(process.env.LAKI_TICKET_TICK_MS || 30000), () => ticketTick(), { idle: 'slow' }) // linked tickets: each due workspace's script
  ticks.register('policyTick', 300000, policyTick)
  ticks.register('scanStats', Number(process.env.LAKI_STAT_SCAN_MS || 10000), filesMod.scanStats, { idle: 'slow' })
  ticks.register('scanOverlaps', Number(process.env.LAKI_OVERLAP_MS || 15000), filesMod.scanOverlaps, { idle: 'slow' }) // Collision radar
  ticks.register('meterTick', Number(process.env.LAKI_METER_MS || 10000), () => (metersMod.meterTick(), capTick()), { idle: 'slow' }) // claude's and codex's transcripts: the tabs' context and usage
  ticks.register('watchLimits', 30000, () => core.watchLimits())
  ticks.register('usageScan', Number(process.env.LAKI_SCAN_MS || 15 * 60_000), () => (usageScan(), void hostScan()), { unref: true }) // every agent chat on this Mac (settings.usageAll), and on its SSH hosts (hourly)
  ticks.register('remoteTick', 15000, () => (remoteMod.remoteTick(), idleLock()))
  ticks.register('shareTick', 15000, () => remoteMod.shareTick())
  ticks.register('tunnelTick', 15000, () => remoteMod.tunnelTick())
  scheduleMod.runOutcomes() // T1: a scheduled run's end, from its tab's turns
  ticks.register('scheduleTick', 30000, () => scheduleMod.scheduleTick())
  ticks.register('eventTick', Number(process.env.LAKI_EVENT_TICK_MS || 180000), () => scheduleMod.eventTick(), { idle: 'slow' }) // T4: GitHub's events for tasks on them
  ticks.register('pendingTick', 30000, () => scheduleMod.pendingTick())
  ticks.register('reminderTick', 30000, () => scheduleMod.reminderTick())
  ticks.register('memoryTick', 1800000, () => memoryTick())
  ticks.register('archiveIdleTick', 1800000, () => prMod.archiveIdleTick())
  ticks.register('gitTidyTick', 3600000, () => gitTidyMod.gitTidyTick()) // B8: a project's git, weekly
  core.gitTidyMod.loose = gitTidyMod.gitLoose
  ticks.register('spareTick', 600000, () => core.spareTick()) // F7: each project's spare worktree made, kept at the checkout's commit, or removed with the setting
  ticks.register('widgetTick', 30000, () => widgetTick(), { idle: 'slow' })
  ticks.register('factsTick', Number(process.env.LAKI_FACTS_MS) || 10000, () => factsTick(), { idle: 'pause' }) // workspace facts read again (tests' faster)
  ticks.register('flowTick', 5000, () => flowTick())
  ticks.register('aiTick', 600000, () => aiTick()) // a spec's or brainstorm's chat unused 12 hours ends
  ticks.register('agentVersionsTick', 6 * 3600e3, () => void agentCliMod.agentVersionsTick(), { idle: 'slow' }) // A9: the agent CLIs' newest (a dot on Settings)
  setTimeout(() => void agentCliMod.agentVersionsTick(), 60e3).unref()
  inboundStart() // issue.labeled's poll, the webhook server (inbound.ts)
  ticks.register('tidy', 3600000, () => (core.imagesTidy(), core.storageTidy(), archiveMod.archivedTidy(), widgetTrashTidy(), flowTrashTidy(), void wsTrashTidy(), noteTrashTidy(), checkTidy(), secretsTidy(), turnsTidy(), metersMod.statusTidy())) // pasted images past settings.imageDays, storage folders' files past storageDays, archived workspaces past archivedDays, deleted extensions past 30 days
  setTimeout(() => (archiveMod.archivedTidy(), widgetTrashTidy(), flowTrashTidy(), void wsTrashTidy(), noteTrashTidy(), checkTidy(), void scheduleMod.pendingTick(), core.state.settings?.bgRefresh !== false && !safeOn() && prMod.scanPRs().catch(() => {})), 2000)
  // a test's daemon (the rig's LAKI_TEST_PARENT: its test process, which the CLI's autostart passes on too) goes with
  // it, so a test run killed midway leaves none behind
  const parent = Number(process.env.LAKI_TEST_PARENT)
  if (parent)
    ticks.register('testParent', Number(process.env.LAKI_PARENT_MS) || 2000, () => {
      try {
        process.kill(parent, 0)
      } catch {
        shutdown() // ESRCH: gone; EPERM: its pid is another user's process now
      }
    })
})

// keep (R6): the pty host's terminals aren't ended: the next daemon takes them back (core.ptyAdopt)
function shutdown(keep: unknown = false) {
  const kept = keep === true && ptyOn() // a signal's name otherwise
  log(kept ? 'shutting down, the terminals kept' : 'shutting down')
  ticks.stopAll()
  hookStop()
  remoteMod.tunnelsDown() // kept in state.json: they come back with the next daemon
  remoteMod.stopShares()
  mcpShareStop(true) // #5: the shared MCP servers' processes
  usageScanStop() // the machine scan: what it applied saved, the ledger first
  metersMod.daysWrite() // the Usage page's days, written a moment after each read
  remoteMod.remoteDown() // kept in state.json too (D2)
  flowStopAll() // a run block's command
  aiStop({ quit: true }) // its claude -p or codex would go on, and their laki mcp start a daemon again; what waits is kept for the next start
  hostsMod.stopHosts()
  widgetsStop() // dev mode's watchers
  core.queued.clear() // a restart's tabs not started yet: none starts now (each keeps its `again` for the next start)
  try {
    core.keepShells() // what the shells run, for the next start
  } catch (e) {
    log('keeping shells', e) // the stop goes on
  }
  toolDaysSave() // what agents called, kept as it stops (toolDays.ts)
  safeStop() // a clean stop: no crash (safe.ts)
  try {
    screensMod.screensSave(true) // #S1: each shell tab's screen, for the next start
  } catch (e) {
    log('keeping screens', e)
  }
  const ends: Promise<unknown>[] = [] // what the exit waits for, 300 ms at most: the terminals' ends, the host's frames written out, the last log lines
  for (const s of core.sessions.values()) if (!kept || !(s.pty instanceof HostPty)) (s.exited || ends.push(new Promise(r => s.pty.onExit(r))), s.kill())
  ends.push(kept ? ptySent() : ptyGone().catch(() => {})) // a stop ends the terminals, the host's too: one still being connected to as well (dialed, told to quit)
  core.sessions.clear() // their exits aren't ones to act on (onExit)
  try {
    core.saveStop() // what's waiting written now, nothing after: a restore's staged state.json moves in as it ends (backupMod.apply)
  } catch (e) {
    log('state not saved', e)
  }
  rmSync(join(dir, 'daemon.json'), { force: true })
  const restoring = backupMod.restoring() // the lock kept until it's moved in: a daemon started meanwhile stops at once
  if (!restoring && lockNow()?.pid === process.pid) rmSync(lockPath, { force: true }) // ours only: another daemon's (one that took it) stays
  server.close()
  for (const o of [process.stdout, process.stderr]) ends.push(new Promise(r => o.write('', r)))
  void Promise.race([Promise.all(ends), new Promise(r => setTimeout(r, 300))]).then(() => (uninstallMod.wipe(), backupMod.apply(), restoring && rmSync(lockPath, { force: true }), process.exit(0))) // B3: the data folder too, when Uninstall Laki said so; a restore's data moved in
}
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
if (inRig()) process.on('SIGUSR2', () => ptyClose(true)) // a test's daemon only (test/ptyhost.test.ts): its pty host connection dropped, as a bad frame drops it
// a stdout or stderr whose reader is gone (a test's rig ended, laki serve | head): its lines dropped. Unheard, the EPIPE is an
// uncaught error whose log line fails again: a loop at 100% CPU that never lets the daemon end
for (const s of [process.stdout, process.stderr]) s.on('error', () => {})
process.on('uncaughtException', e => (log('uncaught', e), flushSave(), core.troubled(e), safeCrash())) // R6: counted, in the view's trouble: the app's bar
process.on('unhandledRejection', e => (log('unhandled', e), core.troubled(e), safeCrash()))
