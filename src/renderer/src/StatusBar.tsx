// the status bar (settings.statusBar, on unless false): under the terminals, or the wide one under everything (wideBar); App's, read from AppCtx
import type { AppCtx } from './appCtx'
import { type AgentUsage, cachedText, ctxItems, ctxPct, ctxText, level, levelWord, UsageButton, usageText } from './Usage'
import type { CtxParts } from '../../shared/types'
import { type AiCredits, aiOn, costWords, DISK_LOW, type MachineLoad, followedBy, madeBy, type WorkspaceView } from '../../shared/types'
import { BgButton } from './BgTasks'
import { WorkspacePulse } from './WorkspacePulse'
import { FLOW_ENDED } from '../../shared/flowWords'
import { Icon, IconButton, type MenuItem, MidText, Num } from './ui'
import { conflictWords, PRStatus } from './Info'
import { reviewFileGo } from './reviewFile'
import { LOCKFILE } from '../../shared/overlap'
import { tabAgent } from '../../shared/install'
import { TunnelButton } from './Tunnel'
import { TurnButton } from './TurnStrip'
import { WidgetStrip } from './Widgets'
import { api, bridge, openExternal } from './api'
import { clock, csWord, shortPath } from './text'
import { hasCap } from '../../shared/caps'
import { opLeft, opWords } from '../../shared/nextStep'
import { hhmm } from '../../shared/tray'
import { settingsOf, wsName } from './appCtx'
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { statusFit } from './toolbar'

// a page's own items in the wide bar (the Bots page's counts, List | Board, Pause all): a capsule at its start it
// portals into while open; none (the bar off, a phone's): the page keeps them itself
let slotEl: HTMLElement | null = null
const slotSubs = new Set<() => void>()
const slotRef = (el: HTMLElement | null) => void (slotEl !== el && ((slotEl = el), slotSubs.forEach(f => f())))
export const usePageSlot = () => useSyncExternalStore(f => (slotSubs.add(f), () => void slotSubs.delete(f)), () => slotEl)

// a Terminals workspace's: the Mac's free memory and disk (the daemon's machineFree) while shown, memory every 5 s,
// the disk every 5 min, none while the window is hidden (a look once it's back); amber under 10% of RAM or the
// disk-low mark (settings.diskLow, GB); an older daemon's refusal: nothing
type Free = { mem: number; memTotal: number; disk?: number; diskTotal?: number }
// memory in 1024³ (About This Mac's 24 GB), the disk in 10⁹ (Finder's)
const gb = (b: number, unit = 1e9) => `${(b / unit).toFixed(b < 10 * unit ? 1 : 0)} GB`
const GIB = 2 ** 30
function FreeNow({ low }: { low: number }) {
  const [f, setF] = useState<Free>()
  useEffect(() => {
    let diskAt = 0
    const look = () => {
      if (document.hidden) return
      const disk = Date.now() - diskAt >= 300_000
      if (disk) diskAt = Date.now()
      void api.call<Free>('machineFree', { disk }).then(r => setF(was => ({ ...was, ...r })), () => setF(undefined))
    }
    look()
    const t = setInterval(look, 5_000)
    document.addEventListener('visibilitychange', look)
    return () => (clearInterval(t), document.removeEventListener('visibilitychange', look))
  }, [])
  if (!f) return null
  return (
    <>
      <span className={`sb-free ${f.mem < f.memTotal / 10 ? 'warn' : ''}`} data-tip={`Memory: ${gb(f.mem, GIB)} free of ${gb(f.memTotal, GIB)}`}>
        <Icon name="memory" size={11} />
        {gb(f.mem, GIB)}
      </span>
      {f.disk !== undefined && (
        <span className={`sb-free ${low > 0 && f.disk < low * 1e9 ? 'warn' : ''}`} data-tip={`Disk: ${gb(f.disk)} free${f.diskTotal ? ` of ${gb(f.diskTotal)}` : ''}`}>
          <Icon name="hardDrive" size={11} />
          {gb(f.disk)}
        </span>
      )}
    </>
  )
}

// a word for two seconds in the status bar (Body's clipCopy: Copied N lines), from anywhere in the window
export const sbSay = (text: string) => window.dispatchEvent(new CustomEvent('laki-sb-say', { detail: text }))
function SbSay() {
  const [say, setSay] = useState('')
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined
    const on = (e: Event) => (clearTimeout(t), setSay(String((e as CustomEvent).detail)), (t = setTimeout(() => setSay(''), 2000)))
    window.addEventListener('laki-sb-say', on)
    return () => (clearTimeout(t), window.removeEventListener('laki-sb-say', on))
  }, [])
  return say ? <span className="sb-say muted small" role="status">{say}</span> : null
}

// #1: the Mac short on memory or overloaded (resources.ts loadTick), Settings › Layout › Memory warning on
// (settings.loadPill, off unless true): a pill till it clears, its menu the three agents
// holding the most memory, each to put to sleep, and Hide: till it clears (this spell), an hour, or today (kept in
// laki.loadHid: when it shows again; -1 till it clears)
const HID = 'laki.loadHid'
function LoadPill({ load, onSleep, onSleepAll, openMenu }: { load?: MachineLoad; onSleep: (tab: string) => void; onSleepAll?: () => void; openMenu: AppCtx['openMenu'] }) {
  const [hid, setHid] = useState(() => Number(localStorage.getItem(HID)) || 0)
  const hide = (until: number) => (localStorage.setItem(HID, String(until)), setHid(until))
  useEffect(() => void (!load && hid === -1 && (localStorage.removeItem(HID), setHid(0))), [load, hid]) // this spell's over: the next one shows
  if (!load || hid === -1 || hid > Date.now()) return null
  const what = load.why === 'memory' ? 'Memory is slowing agents down' : 'Mac overloaded'
  const head = load.why === 'memory' ? `Memory pressure: ${load.level === 2 ? 'severe' : 'elevated'}` : `Load: ${load.perCore.toFixed(1)} per core (${load.cores} cores)`
  const min = Math.max(1, Math.round((Date.now() - load.since) / 60000))
  const items: MenuItem[] = [
    { head: `${head} (${min} min)` },
    ...load.heavy.map(h => ({ label: `Sleep ${h.name}`, sub: `${h.agent ?? 'agent'} · ${(h.mb / 1024).toFixed(1)} GB`, icon: 'moon' as const, run: () => onSleep(h.tab) })),
    ...(onSleepAll ? [{ label: 'Sleep all idle agents', icon: 'moon' as const, run: onSleepAll }] : []),
    null,
    { head: 'Hide' },
    { label: 'Until it clears', run: () => hide(-1) },
    { label: 'For an hour', run: () => hide(Date.now() + 3600e3) },
    { label: 'For today', run: () => hide(new Date().setHours(24, 0, 0, 0)) },
  ]
  return (
    <button className="sb-load" data-level={load.level} data-tip={`${what}: ${load.why === 'memory' ? 'agents wait on the disk instead of working' : 'agents, builds and tests share too few cores'}. Click: the agents holding the most memory, to put to sleep`} onClick={e => openMenu(e, items)}>
      <Icon name="alertCircle" size={11} />
      {what}
    </button>
  )
}

// V107: what the bar may put under its ⋯ when a window is too narrow, the first to go first; what isn't here never goes: the
// branch, the PR and its checks, conflicts, a stopped merge, a cost warning, not connected, Restart to update, what waits or failed
const FOLDS: [id: string, css: string][] = [
  ['trophy', '.sb-trophy'], ['attach', '.pr-attach'], ['made', '.created-by'], ['artifacts', '.port-main'], ['extensions', '.widget-strip'], ['ai', '.sb-ai'], ['turns', '.sb-turns'], ['limits', '.usage-btn'],
  ['port', '.port-item'], ['pulse', '.sb-pulse'], ['bg', '.sb-bg'], ['flow', '.sb-flow:not([data-status=waiting], [data-status=failed], .sb-turns)'], ['behind', '.sb-behind:not(.sb-conflicts)'], ['update', '.sb-update:not(.sb-ready)'],
  ['remote', '.remote-badge:not(.open, .unreachable)'], ['quiet', '.sb-rec:not(.sb-private)'], ['private', '.sb-private'], ['load', '.sb-load'], ['ctx', '.sb-ctx'],
]
const wordsOf = (el: HTMLElement) => (el.getAttribute('aria-label') ?? (el.innerText || el.querySelector('[aria-label]')?.getAttribute('aria-label') || el.textContent || el.querySelector('[data-tip]')?.getAttribute('data-tip') || '')).split(' · ')[0].trim().slice(0, 60)
// measured as it's drawn, before a paint, as its words or its width change; items: an id's own lines for the ⋯ (a phone's
// too), else a line that puts the item back in the bar and clicks it
function FitBar({ className, items, openMenu, children }: { className: string; items: Record<string, MenuItem[]>; openMenu: AppCtx['openMenu']; children: ReactNode }) {
  const bar = useRef<HTMLDivElement>(null)
  const [gone, setGone] = useState<{ key: string; id: string; el: HTMLElement; says: string }[]>([])
  const [news, setNews] = useState(false) // one of them changed since the ⋯ was opened
  const now = useRef(gone)
  const pin = useRef<HTMLElement | null>(null)
  const fit = useRef(() => {})
  fit.current = () => {
    const el = bar.current
    if (!el) return
    const groups = [...el.querySelectorAll<HTMLElement>(':scope > .sb-group')]
    const all = groups.flatMap(g => [...g.children] as HTMLElement[])
    for (const x of all) x.removeAttribute('data-folded')
    const more = el.querySelector<HTMLElement>(':scope > .sb-more')
    more?.setAttribute('data-folded', '')
    const over = (x: HTMLElement) => Math.max(0, x.scrollWidth - x.clientWidth)
    const lack = over(el) + groups.reduce((n, g) => n + over(g), 0) || -(el.querySelector<HTMLElement>(':scope > .spacer')?.offsetWidth ?? 0)
    const may = FOLDS.flatMap(([id, css]) => all.filter(x => x !== pin.current && x.offsetWidth > 0 && x.matches(css)).map((x, i) => ({ key: `${id}${i}`, id, el: x, w: x.offsetWidth + 8 })))
    const out = new Set(statusFit(may.map(x => ({ id: x.key, w: x.w })), lack, now.current.map(x => x.key)))
    const next = may.filter(x => out.has(x.key)).map(({ key, id, el }) => ({ key, id, el, says: wordsOf(el) }))
    for (const x of next) x.el.setAttribute('data-folded', '')
    more?.removeAttribute('data-folded')
    const was = now.current
    const same = next.length === was.length && next.every((x, i) => x.el === was[i].el)
    if (same && next.every((x, i) => x.says === was[i].says)) return
    setNews(n => next.some(x => was.some(y => y.key === x.key && y.says !== x.says)) || (n && next.length > 0))
    setGone((now.current = next))
  }
  useLayoutEffect(() => {
    const el = bar.current!
    const f = () => fit.current()
    f()
    const ro = new ResizeObserver(() => ((pin.current = null), f()))
    const mo = new MutationObserver(f) // attributes aren't watched: data-folded is this one's own
    ro.observe(el)
    mo.observe(el, { childList: true, subtree: true, characterData: true })
    return () => (ro.disconnect(), mo.disconnect())
  }, [])
  const put = (x: HTMLElement) => ((pin.current = x), fit.current(), requestAnimationFrame(() => (x.matches('button') ? x : (x.querySelector('button') ?? x)).click()))
  return (
    <div className={className} ref={bar}>
      {children}
      {gone.length > 0 && (
        <button type="button" className="sb-more" aria-haspopup="menu" aria-label={`More: ${gone.length} hidden`} data-tip="What has no room here" onClick={e => (setNews(false), openMenu(e, gone.flatMap(x => items[x.id]?.length && x.key === `${x.id}0` ? items[x.id] : [{ label: x.says || x.id, icon: 'more' as const, run: () => put(x.el) }])))}>
          <Icon name="more" size={14} /> {gone.length}
          {news && <span className="sp-dot" />}
        </button>
      )}
    </div>
  )
}

const FOLLOWS = "It hears this workspace's turns, its Done check and its PR, and asks you before it merges"
export function statusBarOf(app: AppCtx) {
  const { botItems, reviewGo, achAll, achKept, achMore, achN, AI_TIP, aiDock, aiFab, aiFloat, attachable, behindMenu, branchFull, call, cfgSheet, connected, costsOn, ctxOn, dialog, dock, fail, flowsOn, fly, footButtons, gallery, git, infoOf, kt, labels, limits, noBar, openMenu, openPort, ownWidgets, pageBar, ports, portStop, portUp, prMenu, stuckItems, problem, project, rail, readerApi, setAiFloat, setAuto, setBranchFull, setDialog, setReveal, goWs, goTab, settings, shortBranch, tab, toast, toAi, toggleArtifacts, toSettings, tracked, tunnelApi, turnApi, upd, view, wideBar, widgetApi, ws, narrow } = app
  // #C1: the files merging its base in conflicts in, each opening in its Review tab; a lock file: regenerate it
  const conflictItems = (w: WorkspaceView): MenuItem[] => [
    { head: `Conflicts with ${w.base}` },
    ...(w.stat?.conflicts ?? []).map(c => ({ label: c.path, icon: 'conflict' as const, sub: `${c.places} place${c.places === 1 ? '' : 's'} · ${c.kind}${LOCKFILE.test(c.path) ? ' · a lock file: regenerate it' : ''}`, run: () => (reviewGo(w), reviewFileGo(w.id, c.path)) })),
    ...(w.stat?.conflictsMore ? [{ head: `and ${w.stat.conflictsMore} more` }] : []),
  ]
  // who made the open tab, else its workspace (types.ts madeBy): the bar's Created by, a phone's ⋯
  const made = ws && ws.browser === undefined && !pageBar ? madeBy(ws, tab?.workspace === ws.id ? tab : undefined, view) : undefined
  const madeTip = made && (made.kind === 'client' ? `A trusted client started this workspace (laki client): ${made.name}` : made.kind === 'bot' ? `A bot started this ${made.of} (Bots): ${made.name} · a click opens its chat` : `An agent started this ${made.of}: ${made.name}${(w => (made.tab && w && w.id !== ws!.id ? ` in ${wsName(w)}` : ''))(view.workspaces.find(w => w.id === made.ws))} · a click goes there`)
  const madeGo = made && (made.bot ? () => setDialog({ bots: made.bot! }) : made.ws ? () => (setReveal(r => [...r, made.ws!]), made.tab ? goTab({ id: made.tab, workspace: made.ws! }) : goWs(made.ws!)) : undefined)
  const madeIn = made && <><Icon name={made.kind === 'bot' ? 'robot' : 'agent'} size={11} /><span>Created by <b>{made.name}</b></span></>
  // V103: the bot you gave it to is said in its place: who acts now, before who made it; its chat, Take back, the maker
  const kept = ws && ws.browser === undefined && !pageBar ? followedBy(ws, settings.bots ? view?.bots : undefined) : undefined
  const keptItems = (): MenuItem[] => [
    { label: `Open ${kept!.name}'s chat`, icon: 'robot', run: () => setDialog({ bots: kept!.id, ...(kept!.thread && { thread: kept!.thread }) }) },
    ...botItems(ws!),
    ...(made && made.bot !== kept!.id ? [madeGo ? ({ label: `Created by ${made.name}`, icon: made.kind === 'bot' ? 'robot' : 'agent', run: madeGo } as MenuItem) : { head: `Created by ${made.name}` }] : []),
  ]
  const show = view && !(noBar && connected) && (ws?.browser === undefined || !connected || wideBar) // a browser page: none, unless something's wrong (the wide bar: always)
  if (!show) return show
  // M5: a phone: the branch (cut to fit), its PR's number and checks, and ⋯ with the rest, so nothing's cut mid-icon
  // a phone's ⋯, and the desktop's fold (FitBar), by its item
  const w = ws?.browser === undefined && !pageBar ? ws : undefined
  const its: Record<string, MenuItem[]> = {
    ctx: w && ctxOn && tab?.context ? [{ label: `Context ${ctxPct(tab.context)}%`, icon: 'bookOpen' as const, sub: ctxText(tab.context), run: () => {} }] : [],
    cost: w && costsOn && w.cost?.warn ? [{ label: `Spent $${w.cost.usd.toFixed(2)}`, icon: 'coins' as const, sub: costWords(w.cost), run: () => {} }] : [],
    behind: w && git && w.stat?.behind ? behindMenu(w) : [],
    conflicts: w && git && w.stat?.conflicts?.length ? conflictItems(w) : [],
    op: w?.gitOp && bridge && hasCap(view, 'conflicts') ? [{ label: `${opWords(w.gitOp)}: ${opLeft(w.gitOp)}`, icon: 'conflict' as const, sub: 'Resolve them here', run: () => setDialog({ conflicts: w.id }) }] : [],
    stuck: w?.pr?.stuck ? stuckItems(w) : [],
    kept: kept ? [{ head: `Followed by ${kept.name}${kept.stopped ? ' (stopped)' : ''}` }, ...keptItems()] : [],
    made: made && !kept ? [{ label: `Created by ${made.name}`, icon: made.kind === 'bot' ? ('robot' as const) : ('agent' as const), sub: `this ${made.of}`, run: () => madeGo?.() }] : [],
    artifacts: w?.artifacts && w.storage ? [{ label: `Artifacts: ${w.artifacts}`, icon: 'folder' as const, run: toggleArtifacts }] : [],
    port: w && !project?.kind && portUp ? [{ label: `Open $PORT ${w.port}`, icon: 'globe' as const, run: () => openPort(w.port) }] : [],
    limits: tracked.length > 0 ? [{ label: 'Plan limits', icon: 'activity' as const, run: () => setDialog('usage') }] : [],
    quiet: view.dnd ? [{ label: `Quiet ${view.dnd.open ? 'until you end it' : `until ${hhmm(view.dnd.until)}`}: end now`, icon: 'moon' as const, run: () => void call('dndSet', { off: true }).catch(fail) }] : [],
    private: settings.recording ? [{ label: 'Recording: show private ones', icon: 'lock' as const, run: () => void call('settingsSet', { recording: false }).catch(fail) }] : [],
    remote: view.remote ? [{ label: view.remote.url ? 'Remote access on' : 'Remote starting…', icon: 'globe' as const, run: () => setDialog({ section: 'remote' }) }] : [],
    update: upd?.latest ? [{ label: upd.status === 'ready' ? 'Restart to update' : `Update to ${upd.latest.version}`, icon: 'download' as const, run: () => setDialog({ section: 'general', spot: 'Updates' }) }] : [],
  }
  if (narrow) {
    const more = Object.values(its).flat()
    return (
      <div className="status sb-phone">
        <SbSay />
        <span className="sb-group capsule">
          {w && git && (
            <button className="sb-branch" data-tip={w.kind === 'worktree' ? `${w.branch} ← ${w.base}` : `${w.branch}, the repo itself`} onClick={() => setBranchFull(f => !f)}>
              <Icon name="fork" size={11} />
              <MidText text={branchFull ? w.branch : shortBranch(w.branch, w.project)} />
            </button>
          )}
          {w?.pr && <PRStatus w={infoOf(w)} face={false} onOpen={openExternal} onToggle={(k, v) => setAuto(w, k, v)} />}
        </span>
        <span className="spacer" />
        {!connected && <span className="warn" data-tip={problem}>{problem ? 'not connected' : 'reconnecting…'}</span>}
        {!!more.length && (
          <button type="button" className="sb-more" aria-haspopup="menu" aria-label={`More: ${more.length}`} onClick={e => openMenu(e, more)}>
            <Icon name="more" size={14} />
          </button>
        )}
      </div>
    )
  }
  return (
        <FitBar className={`status ${wideBar ? 'wide' : ''}`} openMenu={openMenu} items={{ ...its, made: kept ? its.kept : its.made, ctx: [] /* its own click: what fills it, its skills */, ai: [{ label: 'Laki AI', icon: 'ai', run: () => setAiFloat(o => !o) }] }}>
          {wideBar && <span className="sb-foot">{footButtons(labels, true)}</span>}
          <SbSay />
          {/* a page's own (usePageSlot): empty, not drawn */}
          <span className="sb-group capsule sb-page" ref={slotRef}></span>
          {/* V11: two groups, each a capsule over the bar (empty: none drawn) */}
          <span className="sb-group capsule">
          {ws && project?.kind === 'shells' && !pageBar && <FreeNow low={settings.diskLow ?? DISK_LOW} />}
          {ws && ws.browser === undefined && !pageBar && ( // a Browsers page: no port, branch or folder of its own
            <>
              {ctxOn && tab?.context && (
                // the focused tab's context: how full, so you compact or start a new chat in time
                // B7: a click lists the skills its chat loaded, in that order; one opens its SKILL.md
                <button
                  type="button"
                  className="sb-ctx"
                  aria-label={`${tab.name}'s context: ${ctxPct(tab.context)}%, ${levelWord(ctxPct(tab.context))}${tab.skills?.length ? `, ${tab.skills.length} skill${tab.skills.length === 1 ? '' : 's'} loaded` : ''}`}
                  data-tip={`${tab.name}'s context (${levelWord(ctxPct(tab.context))}): ${ctxText(tab.context)}${cachedText(tab.context.last)}${costsOn && tab.usage ? ` · its chat used ${usageText(tab.usage)} at API prices${tab.usage.subs ? ` (its subagents: ${usageText(tab.usage.subs)})` : ''}` : ''}${tab.skills?.length ? ` · skills loaded: ${tab.skills.map(s => s.name).join(', ')}` : ''} · /compact or a new chat before it fills · click: the skills it loaded`}
                  onClick={e =>
                    openMenu(e, [
                      { head: `Context · ${ctxText(tab.context!)}` },
                      ...(tab.preset === 'claude' ? [{ label: 'What fills it', icon: 'pieChart' as const, tip: "Its parts and their tokens: Claude's /context figures if it ran, else an estimate from its chat", run: (r => () => void call<CtxParts>('contextParts', { tab: tab.id }).then(p => openMenu(r, ctxItems(p)), fail))(e.currentTarget.getBoundingClientRect()) }] : []),
                      { head: tab.skills?.length ? `Skills loaded (${tab.skills.length})` : 'No skills loaded yet' },
                      ...(tab.skills ?? []).map(s => ({ label: s.name, icon: 'bookOpen' as const, hint: s.path ? shortPath(s.path) : undefined, tip: bridge && 'Opens its SKILL.md in your editor', off: !bridge, run: () => void call('skillOpen', { tab: tab.id, name: s.name }).catch(fail) })),
                    ])
                  }
                >
                  <span className={`usage-bar ${level(ctxPct(tab.context))}`}>
                    <i style={{ width: `${ctxPct(tab.context)}%` }} />
                  </span>
                  <Num value={`${ctxPct(tab.context)}%`} />
                  {!!tab.skills?.length && <span className="sb-skills" aria-hidden><Icon name="bookOpen" size={12} />{tab.skills.length}</span>}
                </button>
              )}
              {costsOn && ws.cost?.warn && (
                // #3: its agents' cost while a cost warning holds for it: yellow, then red past its amounts
                <span className="sb-cost" data-level={ws.cost.level} data-tip={costWords(ws.cost)}>
                  <Num value={`$${ws.cost.usd.toFixed(2)}`} />
                </span>
              )}
              {tab?.kind === 'agent' && tab.workspace === ws.id && settings.turnChanges !== false && <TurnButton key={tab.id} tab={tab} api={turnApi(ws.id)} onMenu={openMenu} /> /* F1: the focused agent's kept turns */}
              <BgButton tabs={view.tabs.filter(t => t.workspace === ws.id && t.preset === 'claude')} api={{ bgOutput: readerApi.bgOutput!, send: readerApi.send }} />
              <WorkspacePulse tabs={view.tabs} ws={ws.id} active={tab?.id} call={call} openMenu={openMenu} onFail={fail} onOpen={goTab} />
              {git && (
                // short (no branch prefix, cut), all of it on hover; a click shows it whole, its base too
                <button
                  className={`sb-branch ${branchFull ? 'full' : ''}`}
                  data-tip={`${ws.kind === 'worktree' ? `${ws.branch} ← ${ws.base}` : `${ws.branch}, the repo itself`} · click: ${branchFull ? 'shorter' : 'all of it'}`}
                  onClick={() => setBranchFull(f => !f)}
                >
                  <Icon name="fork" size={11} />
                  {branchFull ? ws.branch : <MidText text={shortBranch(ws.branch, ws.project)} />}
                  {branchFull && ws.kind === 'worktree' && <span className="muted"> ← {ws.base}</span>}
                </button>
              )}
              {git && !!ws.stat?.behind && (
                // F8: its base has commits it hasn't (as this clone has the base: no fetch): Update merges it in, or rebases
                <button className="sb-behind" data-tip={`${ws.stat.behind} commit${ws.stat.behind > 1 ? 's' : ''} behind ${ws.base}${ws.stat.clean ? ': merging it in is clean' : ws.stat.clean === false ? ': merging it in conflicts' : ''} · click: update`} onClick={e => openMenu(e, behindMenu(ws))}>
                  ↓{ws.stat.behind}
                </button>
              )}
              {git && ws.gitOp && bridge && hasCap(view, 'conflicts') && (
                // F17: git stopped in the middle of a merge, a rebase…: its conflicts by hand
                <button className="sb-behind sb-conflicts" data-tip={`${opWords(ws.gitOp)}: ${opLeft(ws.gitOp)} · click: resolve them here`} onClick={() => setDialog({ conflicts: ws.id })}>
                  <Icon name="conflict" size={11} /> {opWords(ws.gitOp)} · {ws.gitOp.conflicts.length || 'ready'}
                </button>
              )}
              {git && !!ws.stat?.conflicts?.length && !(ws.pr?.state === 'OPEN' && ws.pr.conflict) && (
                // #C1: no PR saying so: where merging its base in would conflict, beside ↓n
                <button className="sb-behind sb-conflicts" data-tip={`Where merging ${ws.base} in conflicts: click for the files`} onClick={e => openMenu(e, conflictItems(ws))}>
                  <Icon name="conflict" size={11} /> {conflictWords(ws.stat.conflicts, ws.stat.conflictsMore)}
                </button>
              )}
              {ws.codespace !== undefined && (
                // a cloud workspace: its codespace and its state (why it failed, cut: all of it on hover)
                <button className="sb-flow" data-status={ws.csState === 'Failed' ? 'failed' : ws.csState === 'Available' ? undefined : 'waiting'} data-tip={`Codespace ${ws.codespace || '(being made)'}: ${csWord(ws.csState)}${ws.csError ? ` · ${ws.csError}` : ''} · click: your codespaces on GitHub`} onClick={() => openExternal('https://github.com/codespaces')}>
                  <span className="sb-flow-icon">
                    <Icon name="cloud" size={12} />
                  </span>
                  <span className="sb-flow-name">
                    codespace<span className="muted"> · {csWord(ws.csState)}{ws.csState === 'Failed' && ws.csError ? `: ${ws.csError}` : ''}</span>
                  </span>
                </button>
              )}
              {(pj =>
                pj?.cfgWait && (
                  // its repo's .laki.json, not trusted as it is: its setup, scripts and env wait for you
                  <button className="sb-flow" data-status="waiting" data-tip="This repo's .laki.json isn't trusted yet: its setup, scripts and env wait · click: look at it" onClick={() => cfgSheet(pj)}>
                    <span className="sb-flow-icon">
                      <Icon name="shieldAlert" size={11} />
                    </span>
                    <span className="sb-flow-name">.laki.json waits for you</span>
                  </button>
                ))(view.projects.find(x => x.id === ws.project))}
              {(f =>
                f && (
                  // the workflow run that made this workspace, or sent the focused tab its last block: a click opens it
                  <button className="sb-flow" data-status={f.status} data-tip={`Workflow run: ${f.name} · ${f.status}${f.block ? ` at ${f.block}` : ''} · click: open it`} onClick={() => setDialog({ workflows: '', run: f.id })}>
                    <span className="sb-flow-icon">
                      <Icon name={f.status === 'running' ? 'gear' : 'flow'} size={12} />
                    </span>
                    <span className="sb-flow-name">
                      {f.name}
                      {f.block && ['running', 'waiting', 'paused'].includes(f.status) && <span className="muted"> · {f.block}</span>}
                    </span>
                  </button>
                ))(flowsOn ? ([tab?.flow, ws.flow].map(id => id && view.flows?.find(r => r.id === id)).find(Boolean) || view.flows?.find(r => r.ws === ws.id && !FLOW_ENDED.includes(r.status))) : undefined)}{/* the tab's run gone (past the 100 kept): the workspace's; else one going in it (a workspace you picked) */}
              <PRStatus w={infoOf(ws)} face={!ws.pr?.mine || settings.ownAvatar !== false} onOpen={openExternal} onToggle={(k, v) => setAuto(ws, k, v)} onMenu={e => openMenu(e, prMenu(ws))} conflicts={ws.stat?.conflicts} conflictsMore={ws.stat?.conflictsMore} onConflicts={e => openMenu(e, conflictItems(ws))} onStuck={e => (it => (it.length ? openMenu(e, it) : openExternal(ws.pr!.url)))(stuckItems(ws))} />
              {attachable(ws) && ws.kind !== 'local' && (
                <button className="pr pr-attach" data-tip={`No PR found for ${ws.branch}: attach one by its URL or number`} onClick={() => setDialog({ attachPr: ws.id })}>
                  + PR
                </button>
              )}
              {ws.setup && <span className="warn-soft">setup running…</span>}
              {kept && (
                <button type="button" className={`created-by${kept.stopped ? ' muted' : ''}`} aria-haspopup="menu" data-tip={kept.stopped ? `${kept.name} stopped following it: a click opens its chat or takes it back` : FOLLOWS} onClick={e => openMenu(e, keptItems())}>
                  <Icon name="robot" size={11} />
                  <span>Followed by <b>{kept.name}</b></span>
                </button>
              )}
              {made && !kept && (madeGo ? <button type="button" className="created-by" data-tip={madeTip} onClick={madeGo}>{madeIn}</button> : <span className="created-by" data-tip={madeTip}>{madeIn}</span>)}
            </>
          )}
          {!!ws?.artifacts && ws.storage && !pageBar && ( // the files its agents keep for you ($LAKI_STORAGE_FOLDER): shown here; Finder and Files from the strip's ⋯
            <button
              className={`listen port-main ${gallery === ws.id ? 'on' : ''}`}
              aria-expanded={gallery === ws.id}
              data-tip={`${shortPath(ws.storage)}: what its agents keep for you ($LAKI_STORAGE_FOLDER) · ⌘⇧A`}
              onClick={toggleArtifacts}
            >
              Artifacts: {ws.artifacts >= 20_000 ? '20,000+' : ws.artifacts /* R195: artifacts.ts NAMES_MAX */}
            </button>
          )}
          </span>
          <span className="spacer" />
          <span className="sb-group sb-end capsule">
          {/* U3: the right end: the ports, then the plan's limits; left of the spacer what the open work is (branch, PR, checks) */}
          {ws && ws.browser === undefined && !pageBar && (
            <>
              {!project?.kind && ( // a terminal in your home folder: no $PORT of its own to show
              <span className="port-item">
                {/* only its globe: the popup says $PORT, whether it listens, and opens it */}
                <TunnelButton key={ws.id} port={ws.port} tunnel={ws.tunnels?.find(t => t.port === ws.port)} api={tunnelApi(ws)} main={{ up: portUp, name: ws.portNames?.[ws.port], url: ws.url, open: u => openPort(ws.port, u) }} />
                {portStop(ws, ws.port)}
              </span>
              )}
              {ports.map(port => (
                <span key={`${ws.id}:${port}`} className="port-item">
                  <button className="listen" data-tip={ws.ports.includes(port) ? `listening · open http://localhost:${port}` : 'not listening now'} onClick={() => openPort(port)}>
                    ↗{port}
                    {ws.portNames?.[port] && <span className="port-name">{ws.portNames[port]}</span>}
                  </button>
                  <TunnelButton port={port} tunnel={ws.tunnels?.find(t => t.port === port) /* an older daemon has none */} api={tunnelApi(ws)} />
                  {portStop(ws, port)}
                </span>
              ))}
            </>
          )}
          {tracked.length > 0 && ws?.browser === undefined && <UsageButton key={tracked.join()} tabs={view.tabs.map(t => ({ ...t, preset: tabAgent(t, view.presets) }))} accounts={settings.accounts} asks={settings.usage} onAsk={agent => call('settingsSet', { usage: { ...settings.usage, [agent]: true } })}
            onReset={bridge && ((agent, account) => call<{ said: string }>('usageReset', { agent, account }).then(r => toast(r.said, undefined, undefined, true), () => {})) /* call says a failure */}
            load={() => api.call<AgentUsage[]>('usage').then(limits)} credits={hasCap(view, 'ai.credits') ? () => api.call<AiCredits | null>('aiCredits') : undefined} onDays={() => setDialog('usage')} onUse={(agent, id) => call('settingsSet', { accountUse: { ...settings.accountUse, [agent]: id } }).catch(() => {})} today={costsOn && view.today ? { ...view.today, ws: view.today.ws.map(w => ({ ...w, ...(x => (x ? { name: wsName(x) } : { name: w.name || 'a removed workspace', gone: true }))(view.workspaces.find(x => x.id === w.ws)) })) } : undefined} /> /* remounts as agents are turned on or off */}
          {settings.loadPill === true && <LoadPill load={view.load} openMenu={openMenu} onSleep={tab => void call('tabSleep', { tab }).catch(fail)} onSleepAll={hasCap(view, 'sleep.idle') ? () => void call('sleepIdle').then(x => toast(`${x.slept.length} asleep${x.kept ? `, ${x.kept} idle left as they are` : ''}`), fail) : undefined} />}
          {view.dnd && ( // U8: Quiet: until when; a click ends it now (its digest shows)
            <button className="sb-rec" data-tip="Quiet: no notifications, sounds, cards or phone pushes, but an important workspace's ask and laki alert's · click: end now, and see what happened meanwhile" onClick={() => void call('dndSet', { off: true }).catch(() => {})}>
              <Icon name="moon" size={11} />
              {view.dnd.open ? 'until you turn it off' : `until ${hhmm(view.dnd.until)}`}
            </button>
          )}
          {settings.recording && ( // Recording mode: private workspaces hidden until this is clicked
            <button className="sb-rec sb-private" data-tip="Recording mode: private workspaces and projects are hidden (they keep running). Click to show them" onClick={() => void call('settingsSet', { recording: false }).catch(() => {})}>
              <Icon name="lock" size={11} />
              Recording
            </button>
          )}
          {view.remote && ws?.browser === undefined && (
            <button
              className={`remote-badge ${view.remote.url ? '' : 'starting'} ${view.remote.open ? 'open' : ''} ${view.remote.check?.ok === false ? 'unreachable' : ''}`}
              data-tip={`${view.remote.check?.ok === false ? `Not reachable from outside (${view.remote.check.what}): ${view.remote.check.why} · ` : ''}${view.remote.open ? 'Remote access for anyone with the link (no email): Settings › Remote access' : `Remote access for ${view.remote.mail}: Settings › Remote access`}`}
              onClick={() => setDialog({ section: 'remote' })}
            >
              {!view.remote.url ? 'Remote starting…' : view.remote.open ? 'Remote: open to anyone with the link' : view.remote.until ? `Remote until ${clock(view.remote.until)}` : 'Remote on'}
            </button>
          )}
          {!connected && <span className="warn" data-tip={problem}>{problem ? 'not connected: hover for why' : 'reconnecting…'}</span>}
          {upd?.latest && ( // a newer release: here until you update (Settings › General › Updates: its notes, Update)
            <button className={`sb-update ${upd.status === 'ready' ? 'sb-ready' : ''}`} data-tip={`Laki ${upd.version} → ${upd.latest.version}: what's new and Update in Settings › General › Updates`} onClick={() => setDialog({ section: 'general', spot: 'Updates' })}>
              <Icon name="download" size={11} />
              {view?.updateIdle ? 'Updates when idle' : upd.status === 'ready' ? 'Restart to update' : upd.status === 'downloading' ? `Downloading ${upd.latest.version}…` : `Update to ${upd.latest.version}`}
            </button>
          )}
          <WidgetStrip widgets={ownWidgets} api={widgetApi} place="status" />
          {!achKept.off && achN > 0 /* none yet: no 0/54 from the first second (⌘K and Settings › Achievements open it) */ && (
            <button className={`sb-trophy ${dialog === 'achievements' ? 'on' : ''}`} aria-current={dialog === 'achievements' ? 'page' : undefined} aria-label={`Achievements: ${achN} of ${achAll.length}`} data-tip={`Achievements: ${achN} of ${achAll.length} · click: what to try next`} onClick={() => setDialog(d => (d === 'achievements' ? null : 'achievements'))}>
              <Icon name="trophy" size={11} />
              {achN}/{achAll.length}
              {achMore > 0 && <b className="sb-new" data-tip={`${achMore} more unlocked`}>+{achMore}</b>}
            </button>
          )}
          {aiFab && aiDock && (
            // the AI button minimized: here until its right click puts it back
            <button
              className={`sb-ai ${aiFloat ? 'on' : ''} ${fly}`}
              aria-expanded={!!aiFloat}
              data-tip={`${aiFloat ? 'Close Laki AI (Esc)' : 'Ask Laki AI about what is on screen'} · right click: float the button again`}
              onClick={() => setAiFloat(o => !o)}
              onContextMenu={e => openMenu(e, [{ label: 'Float the button again', icon: 'popOut', run: () => dock(false) }])}
            >
              <Icon name="ai" size={11} />
              AI
            </button>
          )}
          </span>
          {wideBar && !rail && ( // no rail: its AI and Settings at the end
            <span className="sb-foot">
              {aiOn(settings) && <IconButton icon="ai" title={AI_TIP} label={labels ? 'AI' : undefined} page={dialog === 'ai'} onClick={toAi} />}
              <IconButton icon="gear" title={kt('Settings', 'settings')} keyId="settings" label={labels ? 'Settings' : undefined} page={settingsOf(dialog)} onClick={toSettings} />
            </span>
          )}
        </FitBar>
  )
}
