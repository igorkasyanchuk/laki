// The app's updates (Settings › General › Updates, the app menu's Check for Updates…): the releases repo's newest
// release, at launch and every 4 hours while Settings says so, or when asked. Nothing downloads until you click: on a
// Developer ID signed Mac through Electron's autoUpdater (Squirrel.Mac, the release's update-mac-<arch>.json), then
// Restart to update; on Linux an AppImage Laki may replace by its own download and swap (appimage.ts: the release's
// SHA256SUMS.txt checks it, no updater package); anywhere else Download is the release's page. The daemon outlives it:
// its yellow bar, as before. ponytail: no beta channel
import { app, autoUpdater, net, session } from 'electron'
import type { Session } from 'electron'
import { execFile } from 'node:child_process'
import { readFileSync, statSync } from 'node:fs'
import { writeAtomic } from '../shared/conn.ts'
import { dirname, join } from 'node:path'
import { backOf, backSteps, feedName, proxyOf, proxyWhy, RELEASES, type Release, releaseFor, releaseOf, UPDATE_EVERY, type UpdateState, verdict } from '../shared/update.ts'
import type { UpdateProxy } from '../shared/update.ts'
import { localFeed } from './updateFeed.ts'
import { appImageBack, appImageGet, appImageOf, appImageSwap, appImageTidy, backWhy, keptOf } from './appimage.ts'
import { goBack, keepNow, keepWait, kept as keptBack, refused, stopForBack } from './back.ts'

const linux = process.platform === 'linux'
const some = linux || (process.platform === 'darwin' && process.arch === 'x64') // an Intel Mac's and Linux's: made in every tenth minor only (E82)
const appImage = () => (app.isPackaged ? appImageOf() : undefined) // an AppImage this copy may replace
const keptLinux = () => join(app.getPath('userData'), 'previous-appimage.json') // the .previous one's version
const relaunch = (f: string) => (app.relaunch({ execPath: f, args: process.argv.slice(1) }), app.quit()) // before-quit: its windows close for good

// update.json: `told`, the last version the app was told about (one toast each); `skip`, the one Skip the delay once let in
const toldFile = () => join(app.getPath('userData'), 'update.json')
const kept = (): { told?: string; skip?: string; pass?: string } => {
  try {
    return JSON.parse(readFileSync(toldFile(), 'utf8'))
  } catch {
    return {}
  }
}
const keep = (o: { told?: string; skip?: string; pass?: string }) => {
  try {
    writeAtomic(toldFile(), JSON.stringify({ ...kept(), ...o }), 0o600)
  } catch {} // unwritable: it may be told again, the check still answered
}
// Squirrel.Mac replaces only a signed app: a Developer ID one (an ad-hoc build, a dev run: Download instead)
const bundle = () => join(app.getPath('exe'), '..', '..', '..') // Laki.app/Contents/MacOS/Laki
export const signed = (): Promise<boolean> =>
  !app.isPackaged || process.platform !== 'darwin'
    ? Promise.resolve(false)
    : new Promise(r => execFile('/usr/bin/codesign', ['-dv', '--verbose=2', bundle()], (_e, _out, err) => r(/Authority=Developer ID Application:/.test(String(err)))))

// a proxy that asks for a name and password (Outbound proxy's http://name:password@host:port): net.fetch raises no
// login, so these go through net.request, whose login is answered here, for that proxy only (isProxy, its host and
// port), once a request; never logged, never kept but in memory
function authed(ses: Session, url: string, o: RequestInit | undefined, p: UpdateProxy): Promise<Response> {
  return new Promise((ok, no) => {
    const sig = o?.signal
    if (sig?.aborted) return no(sig.reason)
    const req = net.request({ url, session: ses, method: o?.method ?? 'GET', redirect: 'follow' })
    new Headers(o?.headers).forEach((v, k) => req.setHeader(k, v))
    let ctl: ReadableStreamDefaultController<Uint8Array> | undefined // its stream ends with an abort too: a reader never waits on for good
    const end = (e: unknown) => {
      try {
        ctl?.error(e)
      } catch {}
    }
    sig?.addEventListener('abort', () => (req.abort(), end(sig.reason), no(sig.reason)), { once: true })
    let asked = false
    req.on('login', (a, cb) => (a.isProxy && !asked && a.host === p.host && a.port === p.port ? ((asked = true), cb(p.user, p.pass)) : cb()))
    req.on('response', res => {
      const body = new ReadableStream<Uint8Array>({
        start: c => {
          ctl = c
          res.on('data', d => c.enqueue(new Uint8Array(d)))
          res.on('end', () => c.close())
          res.on('error', e => end(e))
          res.on('aborted', () => end(new Error('the download was cut short')))
        },
      })
      const h = new Headers()
      for (const [k, v] of Object.entries(res.headers)) for (const x of [v].flat()) h.append(k, x)
      try {
        ok(new Response([204, 205, 304].includes(res.statusCode) ? null : body, { status: res.statusCode, headers: h }))
      } catch (e) {
        no(e) // a status a Response can't hold (outside 200 to 599)
      }
    })
    req.on('error', no)
    req.end()
  })
}

export function updater(send: (s: UpdateState) => void) {
  let s: UpdateState = { version: app.getVersion(), status: 'idle', install: false, ...(linux && app.commandLine.hasSwitch('no-sandbox') && { sandboxOff: true }) }
  const set = (next: Partial<UpdateState>) => send((s = { ...s, found: undefined, ...next }))
  const known = (linux ? Promise.resolve(!!appImage()) : signed()).then(install => void (s.install = install))
  let part: string | undefined // Linux: the checked download, until Restart to update
  if (linux) (f => f && appImageTidy(f))(appImage())
  let soon: ReturnType<typeof setTimeout> | undefined // the launch's check
  let every: ReturnType<typeof setInterval> | undefined
  let autoOn: boolean | undefined
  let launched = false
  let wired = false
  let delay = 0 // Settings' Update delay, days
  let fetched: Release | null | undefined // the last check's newest release (null: none published; undefined: no check yet)
  // Settings › General › Outbound proxy: the check and every download through it, in a session of its own (the windows'
  // untouched), never around it (fixed_servers: no direct fallback; its errors said as the proxy's: proxyWhy); one that
  // asks for a password gets the address's (authed). Squirrel.Mac's download too: from a server on 127.0.0.1 fed through
  // it (updateFeed.ts). None set: the system's, Squirrel's own way
  let proxied = ''
  let ready: Promise<unknown> = Promise.resolve()
  let via = (u: string, o?: RequestInit) => net.fetch(u, o)
  function proxy(url: string) {
    if (url === proxied) return
    proxied = url
    const p = proxyOf(url)
    if (!p) return void (via = (x, o) => (url.trim() ? Promise.reject(new Error("your Outbound proxy's address isn't one Laki can use: nothing went around it")) : net.fetch(x, o)))
    const ses = session.fromPartition('laki-update')
    const set = ses.setProxy({ mode: 'fixed_servers', proxyRules: p.rules, proxyBypassRules: '<local>' })
    ready = set.catch(() => {})
    // not set: nothing goes (the session would go direct, around it)
    via = (x, o) => set.then(() => (p.user !== undefined ? authed(ses, x, o, p) : ses.fetch(x, o))).then(r => (r.status === 407 ? Promise.reject(new Error('407')) : r)).catch(e => Promise.reject(new Error(proxyWhy(e, p))))
  }
  let feedStop: (() => void) | undefined // the 127.0.0.1 feed of the download under way (a proxy's)

  // auto: a scheduled check, the only kind that announces a version, and only one no check saw before (update.json)
  async function check(auto = false) {
    if (s.status === 'checking' || s.status === 'downloading' || s.status === 'ready') return s
    set({ status: 'checking', error: undefined }) // before any await: a second check meanwhile returns this one's state
    await known
    await ready
    try {
      const r = await via(`https://api.github.com/repos/${RELEASES}/releases${some ? '?per_page=100' : '/latest'}`, { headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(30_000) })
      if (!r.ok && r.status !== 404) throw new Error(`GitHub answered ${r.status}`)
      fetched = !r.ok ? null : some ? releaseFor(await r.json(), process.arch, process.platform) : releaseOf(await r.json(), process.arch, process.platform) // 404: no release published yet
      s.checked = Date.now()
      judge(auto)
    } catch (e) {
      set({ status: 'error', error: `Couldn't check: ${(e as Error).message}` })
    }
    return s
  }

  // the last check's release against this version and the delay: offered, held until it's old enough, or none
  function judge(auto: boolean) {
    const latest = fetched
    const v = verdict(latest, s.version, kept(), delay)
    if (!latest || v === 'none') return set({ status: 'none', latest: undefined, held: undefined, passed: undefined })
    if (v === 'passed') return set({ status: 'none', latest: undefined, held: undefined, passed: latest.version }) // R7: yours to skip; a newer one is offered
    if (typeof v === 'number') return set({ status: 'none', latest: undefined, passed: undefined, held: { version: latest.version, until: v } }) // not told yet: its toast comes when it's offered
    const fresh = kept().told !== latest.version // seen by any check: no toast for it later
    if (fresh) keep({ told: latest.version })
    set({ status: 'available', latest, found: auto && fresh, held: undefined, passed: undefined })
  }

  // R7: Skip this version (the one offered), and Offer it again; update.json keeps it, so a restart remembers
  function pass(on = true) {
    if (on ? s.status !== 'available' || !s.latest : !s.passed) return s
    keep({ pass: on ? s.latest!.version : '' })
    judge(false)
    return s
  }

  // Settings' Skip the delay once: the held release is offered now (kept by its version, so a restart remembers it)
  function skip() {
    if (!s.held) return s
    keep({ skip: s.held.version })
    judge(false)
    return s
  }

  // only a signed Mac with the release's feed, or an AppImage Laki may replace with the release's own; the renderer opens
  // the release's page otherwise
  function download() {
    if (s.status !== 'available' && s.status !== 'error') return s
    if (!s.latest || !s.install || !s.latest.feed) return s
    if (linux) {
      const f = appImage()
      if (!f) return set({ status: 'error', error: "This copy isn't an AppImage Laki can replace: download it instead" }), s
      const v = s.latest.version
      set({ status: 'downloading', error: undefined, bytes: undefined })
      let told = 0 // its bytes so far to Settings, 5 a second at most
      const progress = (got: number, all: number) => s.status === 'downloading' && Date.now() - told >= 200 && ((told = Date.now()), set({ bytes: { got, all } }))
      void appImageGet({ f, base: `https://github.com/${RELEASES}/releases/download/v${v}`, version: v, arch: process.arch, fetch: (u, o) => via(u, o), progress }).then(
        p => ((part = p), set({ status: 'ready', back: undefined, bytes: undefined })),
        (e: Error) => set({ status: 'error', error: `The download failed: ${e.message}`, bytes: undefined }),
      )
      return s
    }
    if (!wired) {
      wired = true
      const done = () => (feedStop?.(), (feedStop = undefined))
      autoUpdater.on('update-downloaded', () => (done(), set({ status: 'ready' }), void keepNow().then(() => set({ back: undefined })))) // #G1: this version kept for Go back (the one kept before: gone)
      autoUpdater.on('update-not-available', () => (done(), set({ status: 'error', error: `The release has no update for this Mac` })))
      autoUpdater.on('error', e => (done(), set({ status: 'error', error: `The download failed: ${e.message}` })))
    }
    const feed = `https://github.com/${RELEASES}/releases/download/v${s.latest.version}/${feedName(process.arch)}`
    const go = (url: string) => {
      try {
        autoUpdater.setFeedURL({ url, serverType: 'json' })
        autoUpdater.checkForUpdates() // Squirrel downloads what the feed names, then update-downloaded
      } catch (e) {
        feedStop?.()
        set({ status: 'error', error: `The download failed: ${(e as Error).message}` }) // Squirrel refused it at once
      }
    }
    set({ status: 'downloading', error: undefined })
    if (!proxied.trim()) return go(feed), s
    // a proxy set: the feed and zip through it, Squirrel from 127.0.0.1; it can't be reached, the download fails here
    feedStop?.()
    void ready
      .then(() => localFeed({ fetch: via, feed }))
      .then(
        f => ((feedStop = f.close), go(f.url)),
        e => set({ status: 'error', error: `The download failed: ${(e as Error).message}` }),
      )
    return s
  }

  // the app quits (its windows close for good: main's before-quit-for-update) and opens again as the new version
  let installing = false
  async function install() {
    if (s.status !== 'ready' || installing) return s
    installing = true // a second click while the copy finishes: nothing more
    if (linux) {
      const f = appImage()
      try {
        if (!f || !part) throw new Error('The download is gone: update again')
        appImageSwap(f, part, app.getVersion(), keptLinux())
        relaunch(f)
      } catch (e) {
        set({ status: 'error', error: `Couldn't update: ${(e as Error).message}` })
      } finally {
        installing = false
      }
      return s
    }
    await keepWait() // #G1: the copy of this version, a few seconds at most
    try {
      autoUpdater.quitAndInstall()
    } finally {
      installing = false // it quits now; one that failed (Squirrel's error event) may be tried again after a new download
    }
    return s
  }

  // #G1: Settings' Go back to <version>: shown once the kept copy checks out (looked at once, a little after the first
  // ask for the state: codesign reads the whole bundle); going back skips the version it leaves
  let looked = false
  function lookBack() {
    if (looked) return
    looked = true
    if (linux) return void (f => (k => k && !backWhy(app.getVersion(), k) && set({ back: backOf(k) }))(f && keptOf(f, keptLinux())))(appImage())
    setTimeout(() => void refused().then(why => (k => !why && k && set({ back: backOf(k) }))(keptBack()), () => {}), 10_000).unref()
  }
  async function back(): Promise<string> {
    if (linux) {
      const f = appImage(), v = app.getVersion()
      const why = f ? backWhy(v, keptOf(f, keptLinux())) : 'Going back is for an AppImage Laki updated'
      if (why) return set({ back: undefined }), why
      // R384: the Mac's order (backSteps): the daemon stopped first, the data you picked in (R257); one that won't stop: nothing swapped
      return (
        (await backSteps({
          stop: stopForBack,
          undo: () => {},
          swap: () => {
            try {
              return appImageBack(f!, v, keptLinux())
            } catch (e) {
              return `Couldn't go back: ${(e as Error).message}`
            }
          },
          note: () => keep({ pass: v }), // the version it leaves: not offered again until a newer one
          relaunch: () => relaunch(f!),
        })) ?? ''
      )
    }
    const why = await goBack(v => keep({ pass: v }))
    if (why) set({ back: undefined })
    return why ?? ''
  }

  // Settings' Check for updates: at launch (once, a little after), then every UPDATE_EVERY; off stops both. The
  // same again (a window's reload) keeps the timer. `days`: Settings' Update delay; `proxyUrl`: its Outbound proxy
  function auto(on: boolean, days = 0, proxyUrl = '') {
    proxy(proxyUrl)
    if (days !== delay) {
      delay = days // a new delay judges the last check's release again, nothing fetched
      if (fetched !== undefined && (s.status === 'none' || s.status === 'available')) judge(false)
    }
    if (on === autoOn) return
    autoOn = on
    clearTimeout(soon)
    clearInterval(every)
    if (!on) return
    if (!launched) soon = setTimeout(() => ((launched = true), void check(true)), 10_000)
    every = setInterval(() => void check(true), UPDATE_EVERY)
  }

  // #7: this bundle replaced while it runs (brew upgrade --cask, a dmg copied over): its Info.plist as it started, looked
  // at as the window comes forward and before a page loads (state); a newer one: Restart (install) opens it. A Mac's
  // packaged app only (ponytail: a Linux deb or rpm's binary the same way when there is one)
  const plist = join(dirname(process.execPath), '..', 'Info.plist')
  const plistAt = app.isPackaged && process.platform === 'darwin' ? (() => { try { return statSync(plist).mtimeMs } catch { return 0 } })() : 0
  function replaced() {
    if (!plistAt || s.replaced) return
    try {
      if (statSync(plist).mtimeMs === plistAt) return
      const v = /<key>CFBundleShortVersionString<\/key>\s*<string>([^<]+)<\/string>/.exec(readFileSync(plist, 'utf8'))?.[1]
      if (v && v !== s.version) set({ replaced: v, found: true }) // found: the app's toast, once
    } catch {} // mid-copy: the next look
  }
  async function installOrRestart() {
    if (s.replaced) return relaunch(process.execPath), s
    return install()
  }
  return { state: () => (lookBack(), replaced(), s), check, download, install: installOrRestart, skip, pass, auto, back, replaced }
}
