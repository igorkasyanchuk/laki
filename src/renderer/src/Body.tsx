// the main area's body (App's .body): the workspace's panes, the file preview, the side panel and Review tab, the
// empty page, a Browsers page; App's, read from AppCtx
import { mcpOut } from './mcpOut'
import { ElicitStrip } from './Elicit'
import { localUrl } from './termLinks'
import type { AppCtx } from './appCtx'
import type { ConsultRecord } from '../../shared/types'
import type { SharedBoard, TeamMsg } from './Info'
import { consultDraft } from '../../shared/fence'
import { type AgentDid, type Doctor, placesOf, prAllows, type TabView, type WorkspaceView } from '../../shared/types'
import { clipHash, pasteAsks } from '../../shared/osc52'
import type { Clipped } from '../../shared/osc52'
import { Backdrop } from './Backdrop'
import { AgentLive } from './AgentLive'
import { WakeStrip } from './WakeStrip'
import { BranchStrip, CheckStrip, FollowupStrip, GitOpStrip, PullStrip, GoalStrip, HookStrip, InstallStrip, LaterStrip, McpStrip, SchedStrip, wsTasks, PlanStrip, QueueStrip, Ready, SecretStrip, SetupStrip, ShowStrip, SignInStrip, SuggestStrip, StarLaki, Welcome, WorkersDock } from './panels'
import { Glyph as ExtGlyph, inWs, status as extStatus, WidgetBody, WidgetPanel } from './Widgets'
import { type DbRows, edited, type FileContent, FilePreview, fileNoteText, type FilesRoot, SidePanel } from './SidePanel'
import type { ReviewNote } from '../../shared/reviewNotes'
import { Glyph, rollup } from './Glyph'
import { ask, choose, Icon, IconButton, load } from './ui'
import { sbSay } from './StatusBar'
import { bulkAnswer } from './Needs'
import { InfoTab } from './Info'
import type { KeyDiff } from './Info'
import { PANEL_H, PanelHandle, Panes } from './Panes'
import { Reader } from './Reader'
import { ReaderPulse } from './WorkspacePulse'
import { workspacePulse } from '../../shared/botLive'
import type { Heavy, SpendView } from './Spend'
import { type CSSProperties, Suspense } from 'react'
import { TabStrip } from './TabBar'
import { xterms, Term } from './Term'
import { TurnStrip } from './TurnStrip'
import { allowTap, api, bridge, openExternal, openKeptLink } from './api'
import { colorOf, wsName } from './appCtx'
import { hasCap } from '../../shared/caps'
import { isCopilot, isCursor, notInstalled, tabAgent } from '../../shared/install'
import { completeOf, keepFile } from './PromptInput'
import { giveDraftPic } from './drafts'
import { attachTo, devServers, pathText, pendingWords, prNo, readyReopens, replyText, shipPrimary } from './text'
import { selReplies } from '../../shared/nextStep'
import { resize, tabsOf } from '../../shared/layout'
import { reviewQueue } from '../../shared/nextStep'
import { sentWords } from '../../shared/queueText'
import { termLook } from './settingsBase'
import { transparent } from './themes'
import { fileKey } from './AppParts'
import { lazy } from 'react'

// E8: loaded as it first shows (the Review tab): not in the window's first load
const BrowserPane = lazy(() => import('./Browser').then(m => ({ default: m.BrowserPane })))
const SideChat = lazy(() => import('./SideChat').then(m => ({ default: m.SideChat })))
const EnvStrip = lazy(() => import('./EnvStrip').then(m => ({ default: m.EnvStrip }))) // F119: seldom there
const StopStrip = lazy(() => import('./StopStrip').then(m => ({ default: m.StopStrip }))) // LIMITS
const RecapStrip = lazy(() => import('./RecapStrip').then(m => ({ default: m.RecapStrip }))) // F123
const ForkStrip = lazy(() => import('./ForkStrip').then(m => ({ default: m.ForkStrip }))) // S111
const FullReview = lazy(() => import('./FullReview').then(m => ({ default: m.FullReview })))

// OSC 52 (Term's onClip): a program's copy to the Mac's clipboard, as Settings › Terminal › Programs may copy to the
// clipboard says (termClip): a shell tab asks once (Allow, Not now: kept on the tab, tabSet's clip), an agent's only
// with Shells and agents, none with Never; the status bar says it for two seconds
const clipAsks = new Map<string, Promise<boolean>>()
const clipSaid = new Map<string, boolean>() // answered here, before the view brings the tab's clip
async function clipCopy(t: TabView | undefined, text: string, how: 'ask' | 'all' | 'never' = 'ask') {
  if (!t || how === 'never' || (t.kind === 'agent' && how !== 'all')) return
  const said = t.clip ?? clipSaid.get(t.id)
  if (how === 'ask' && said === false) return
  if (how === 'ask' && said === undefined) {
    const asked = clipAsks.get(t.id) ?? choose('Let this tab copy to your clipboard?', `A program in ${t.name} (vim, tmux, ssh) asks to put text on your clipboard. Asked once for this tab`, [{ label: 'Allow', primary: true }, { label: 'Not now' }]).then(i => i === 0)
    if (!clipAsks.has(t.id)) {
      clipAsks.set(t.id, asked)
      void asked.then(yes => (clipAsks.delete(t.id), clipSaid.set(t.id, yes), api.call('tabSet', { id: t.id, clip: yes }))).catch(() => {})
    }
    if (!(await asked)) return
  }
  if (await bridge?.copyText?.(text).catch(() => false)) (clipped = { hash: clipHash(text), tab: t.id, at: Date.now() }), (n => sbSay(`Copied ${n} line${n === 1 ? '' : 's'}`))(text.replace(/\r?\n$/, '').split('\n').length)
}
// the paste guard (shared/osc52.ts pasteAsks): the last copy a program made, and the ask before it's pasted into another
// terminal tab with a line break in it: the text (20 lines), where it came from, Paste, don't run (pasteSafe), as is, or not
let clipped: Clipped | undefined
function pasteGuard(tab: string, text: string, from: (id: string) => TabView | undefined) {
  if (!pasteAsks(clipped, text, tab)) return
  const lines = text.replace(/[\r\n]+$/, '').split(/\r?\n|\r/)
  const shown = lines.slice(0, 20).join('\n') + (lines.length > 20 ? `\n… ${lines.length - 20} more lines` : '')
  const name = from(clipped!.tab)?.name ?? 'another tab'
  return choose(
    'Paste what a program copied?',
    `A program in ${name} put this on the clipboard. Pasted as it is, its lines may run here.\n\n${shown}`,
    [{ label: "Paste, don't run", primary: true }, { label: 'Paste as is' }, { label: 'Cancel' }],
  ).then(i => (i === 0 ? 'safe' : i === 1 ? 'as-is' : undefined))
}

// the files merging its base in would conflict in (Stat's): FullReview's readiness chip
const conflictsOf = (w: { stat?: { conflicts?: unknown[]; conflictsMore?: number } }) => (w.stat?.conflicts?.length ?? 0) + (w.stat?.conflictsMore ?? 0)
// #4: a window taller than wide (html.portrait), for Settings' Side panel: Auto (CSS: the panel under the terminals, moved
// by its class alone, nothing remounted); its height there kept apart from its width (Panes' PanelHandle)
const portrait = matchMedia('(orientation: portrait)')
const portraitMark = () => document.documentElement.classList.toggle('portrait', portrait.matches)
portraitMark()
portrait.addEventListener('change', portraitMark)
export function bodyOf(app: AppCtx) {
  const { phoneAt, setLink, capAsk } = app
  const { artsIn, attachable, browsed, byId, call, checkHid, ciLog, closeFile, closePreview, closeTabs, copy, detachPr, dialog, done, dropAgent, fail, finds, floated, floatTab, full, git, group, groups, guests, hookHid, infoOf, inReader, kh, kt, label, labelApi, laterCancel, laterChange, laterNow, live, narrow, newTabActions, newWs, noBar, openIn, openProject, ownWidgets, pageSeen, paneDeps, panelApi,
    panelHost, setNewFor, setNewInit, showNew, panelShown, panelKept, panelTab, panelW, paneNow, prAct, previewed, previewW, prFix, gitOpAct, pullWs, project, queueRemove, queueJoin, queueSave, quickNew, railKind, readerLive, readSwitch, replyTo, reviewApi, reviewGo, reviewOn, reviewTight, ring, selectTab, setArtsIn, setAuto, setCheckHid, setArtView, artPage, setDialog, setGroups, setHookHid, setOpenFiles, setPanelOpen, setPanelTab, setPanelW, setPreviewW, setReply, setReveal, setReviewTight, setShownFile, setTimer, settings, setWsId, sizeOf, start, statKey, tab, cmdMenu, openMenu, tabMenu, tabsAt, theme, timers, toast, turnLive, view, welcomeRun, widgetApi, workerAsks, ws, wsFiles, wsTabMenu, drag } = app
  // FullReview's head button (and its bar once every file is viewed): this workspace's Ship primary by name (shipPrimary), opening the Ship
  // sheet, whose own primary (⌘↵) knows what's unpushed (its draft's ahead: the view's stat doesn't), so a Merge never
  // leaves a commit behind
  // U55: what a tab's laki wait-on --until waits on: the other workspace, or its PR's page
  const wakeAt = (t: TabView) => {
    const w = t.wakeOn
    if (w?.until.startsWith('ws:')) return w.until.slice(3).split(',').flatMap(id => (o => (o ? [{ name: wsName(o), go: () => (setReveal(r => [...r, o.id]), setWsId(o.id)) }] : []))(view?.workspaces.find(x => x.id === id)))
    const pr = w?.pr !== undefined ? view?.workspaces.find(x => x.id === t.workspace)?.pr : undefined
    return pr?.url && pr.number === w!.pr ? [{ name: `PR #${pr.number}`, go: () => openExternal(pr.url) }] : []
  }
  const reviewPrimary = (w: WorkspaceView) => {
    if (w.kind !== 'worktree') return undefined
    const cfg = view.projects.find(x => x.id === w.project)?.config
    return { label: shipPrimary(w.pr, (w.stat?.dirty ?? 0) > 0, { merge: prAllows(cfg, 'merge'), land: prAllows(cfg, 'land') }, !!w.autoLand).label, run: () => setDialog('ship') }
  }
  // the workers dock's Stop all: each turn under way gets Esc (stopAll's one tab, as its Stop), after you say so
  const stopWorkers = async (ts: TabView[]) => {
    if (!(await ask(`Stop ${ts.length} ${ts.length === 1 ? "worker's turn" : "workers' turns"}?`, { text: 'Each agent gets Esc, as its own Stop: what it was doing ends there; its tab and its work stay.', ok: `Stop ${ts.length}`, danger: true }))) return
    let n = 0
    for (const t of ts) await call('stopAll', { tab: t.id }).then(() => n++, () => {})
    done(`Stopped ${n}`)
  }
  // its Archive done: each done worker archived only while nothing of it is uncommitted (wsArchive's ifClean: one with
  // changes, or an extension's gate holding it, stays, named); Undo brings them back
  const archiveWorkers = async (ids: string[]) => {
    const name = (id: string) => (w => (w ? wsName(w) : id))(view.workspaces.find(w => w.id === id))
    if (!(await ask(`Archive ${ids.length} finished ${ids.length === 1 ? 'worker' : 'workers'}?`, { text: 'Their tabs stop and their worktrees go (their branches stay); one with uncommitted changes stays as it is.', facts: [{ label: 'Workers', value: ids.map(name).join(', ') }], ok: 'Archive' }))) return
    const gone: string[] = []
    const kept: string[] = []
    for (const id of ids) {
      const r: { dirty?: number; held?: unknown[] } | null = await call<{ dirty?: number; held?: unknown[] } | null>('wsArchive', { id, ifClean: true }).catch(() => ({ dirty: -1 }))
      ;(r && (r.dirty || r.held?.length) ? kept : gone).push(id)
    }
    const undo = gone.length ? () => Promise.all(gone.map(id => app.restore(id))) : undefined
    if (kept.length) toast(`Archived ${gone.length}; kept (uncommitted changes, or held): ${kept.map(name).join(', ')}`, undo)
    else done(`Archived ${gone.length}`, undo)
  }
  // a Browsers page's screenshot, saved: Attach to <workspace> (the one you were last in with an agent running) puts it in
  // its prompt (sent by you), kept as a pasted picture is; more with one: Attach to… lists them. None: Open alone
  const shotSaved = (path: string) => {
    const to = attachTo(load<string[]>('laki.visits', []), live.filter(x => x.browser === undefined && !x.term && dropAgent(x)), wsName)
    const attach = async (to: WorkspaceView) => {
      const t = dropAgent(to)
      if (!t) throw new Error(`No agent runs in ${wsName(to)} any more`)
      const { image } = await api.call('imageRead', { path })
      if (!image && to.host) throw new Error('over 10 MB: too big to send to its host')
      const kept = image ? await api.call<string>('imageSave', { data: image.slice(image.indexOf(',') + 1), ext: 'png', ws: to.id }) : path
      if (!inReader(t.id)) return void (await panelApi(to).toPrompt(`${pathText(kept)} `))
      giveDraftPic(t.id, { path: kept, url: image })
      selectTab(t.id)
    }
    const open = { label: 'Open', run: () => void bridge?.openPath?.(path) }
    const more = bridge?.reveal ? [{ label: 'Reveal in Finder', run: () => void bridge?.reveal?.(path) }] : []
    const says = `Saved to Downloads: ${path.split('/').pop()}`
    const pick = { label: 'Attach to…', run: (at: DOMRect) => openMenu(at, to.map(({ w }) => ({ label: `${dropAgent(w)?.name ?? 'agent'} · ${wsName(w)}`, run: () => void attach(w).catch(fail) }))) }
    if (to.length) toast(says, () => void attach(to[0].w).catch(fail), to[0].label, true, false, 12_000, [...(to.length > 1 ? [pick] : []), open, ...more])
    else toast(says, open.run, open.label, true, false, undefined, more)
  }
  // C64: a terminal's localhost link in Laki's browser; never in an SSH host's tab
  const inLaki = (uri: string) => paneNow.current.inLaki(uri)
  const hostOf = (tab: string) => view.workspaces.find(w => w.id === view.tabs.find(t => t.id === tab)?.workspace)?.host
  // Lend to agent (Browser.tsx): the workspaces with an agent tab, each by its agent and name; the one this page is lent to
  const lendOf = (browser: string) => {
    const agents = live.filter(w => w.browser === undefined && !w.term).flatMap(w => (t => (t ? [{ ws: w.id, label: `${t.name} · ${wsName(w)}` }] : []))(view.tabs.find(t => t.workspace === w.id && t.kind === 'agent')))
    const l = view.lends?.find(x => x.browser === browser)
    return { browser, agents, ...(l && { to: { ...(agents.find(a => a.ws === l.ws) ?? { ws: l.ws, label: l.ws }), until: l.until } }) }
  }
  return (
        <div className={`body${!narrow && (settings.panelAt === 'bottom' || settings.panelAt === 'auto') ? ` panel-${settings.panelAt}` : ''}`} style={{ '--panel-h': `${load('laki.panelH', PANEL_H)}px` } as CSSProperties}>
          {tabsAt === 'left' && <TabStrip app={app} />}
          <div className="term-wrap" data-review={reviewOn && ws ? '' : undefined}>
            {ws && settings.agentLive !== false && <AgentLive key={ws.id} ws={ws.id} /> /* #1 Live view: its own per workspace */}
            {group ? (
              <Panes
                head={readSwitch}
                layout={group}
                active={tab?.id ?? null}
                drag={drag}
                label={label}
                color={id => colorOf(byId(id))}
                onMenu={(e, id) => wsTabMenu(e, tabMenu([id]))}
                ghost={drag && (() => { // a pill: the tab's glyph and names, as in the tab bar
                  const ts = (drag.whole ? tabsOf(groups.find(g => tabsOf(g).includes(drag.tab)) ?? null) : [drag.tab]).map(byId).filter((t): t is TabView => !!t)
                  return ts.length > 1 ? <><Glyph s={rollup(ts)} /><span>{ts.map(t => t.name).join(' · ')}</span></> : label(drag.tab)
                })()}
                deps={paneDeps}
                render={id => floated.includes(id) ? (
                  <div className="floated">
                    <span>In a window of its own, over every app</span>
                    <div className="row">
                      <button onClick={() => floatTab(id)}>Show it</button>
                      <button onClick={() => floatTab(id, false)}>Bring it back</button>
                    </div>
                  </div>
                ) : (
                  <>
                  <Term
                    key={transparent() ? 'clear' : 'solid' /* xterm takes allowTransparency only as it opens */}
                    tab={id}
                    active={id === tab?.id && !dialog && !reviewOn && !inReader(id)}
                    findSeq={finds[id] ?? 0}
                    fontSize={narrow ? Math.min(sizeOf(id), 11) : sizeOf(id) /* ponytail: a phone's own size, not a setting */}
                    fontFamily={settings.fontFamily}
                    copyOnSelect={settings.copyOnSelect !== false}
                    editKeys={settings.editKeys !== false}
                    theme={theme}
                    look={termLook(settings)}
                    reader={settings.screenReader}
                    glide={settings.termCursorGlide === true}
                    shell={byId(id)?.kind === 'shell'}
                    onCmdMenu={(e, run) => openMenu(e, cmdMenu(id, run))}
                    predict={(w => (w?.host && w.codespace === undefined ? settings.predictTyping : undefined))(view?.workspaces.find(x => x.id === byId(id)?.workspace)) /* #9: an SSH host's tab */}
                    onFile={path => paneNow.current.openPath(id, path)}
                    onReply={replyTo(id).length ? (text, at) => setReply({ tab: id, text, ...at }) : undefined}
                    quick={selReplies(settings.selReplies)}
                    onQuick={(text, words, now) => (to => to && void call<{ queued?: number }>('send', { target: to.id, text: replyText(text, words), ...(!now ? { enter: false } : to.kind === 'agent' && { whenIdle: true, steer: true }) }).then(r => (now ? done(sentWords(r, to.name)) : xterms.get(to.id)?.focus()), () => {}))(replyTo(id)[0])}
                    onSelection={(text, how) => paneNow.current.selectionTo(id)(text, how)}
                    onCode={(path, line, other) => paneNow.current.openCode(id)(path, line, other)}
                    links={bridge && !hostOf(id) ? { to: settings.termLocal, open: inLaki, menu: (e, uri, out) => openMenu(e, [...(localUrl(uri) ? [{ label: 'Open in Laki', icon: 'globe' as const, run: () => inLaki(uri) }] : []), { label: 'Open in your browser', icon: 'arrowUpRight', run: out }, { label: 'Copy link', icon: 'copy', run: () => void navigator.clipboard.writeText(uri) }]) } : undefined}
                    codeTo={settings.fileClick === 'editor' ? 'editor' : 'preview'}
                    image={path => paneNow.current.peekImage(id)(path)}
                    text={path => paneNow.current.peekDoc(id)(path)}
                    cwd={view?.workspaces.find(x => x.id === byId(id)?.workspace)?.path}
                    where={bridge && (path => api.call<{ path?: string }>('tabPath', { tab: id, path }).then(r => r.path))}
                    onClip={text => void clipCopy(byId(id), text, settings.termClip)}
                    pasteGuard={text => pasteGuard(id, text, byId)}
                    pictures={settings.termPictures !== false}
                    sticky={settings.termSticky !== false}
                    savePicture={f => keepFile(f, (data, ext) => api.call<string>('imageSave', { data, ext, ws: byId(id)?.workspace })).then(r => r.path)}
                  />
                  {inReader(id) && <Reader tab={byId(id)!} project={ws?.project} api={readerLive} active={id === tab?.id && !dialog && !reviewOn} look={{ profile: view?.presets.find(p => p.name === byId(id)?.profile), thoughts: settings.thinking !== false, tools: settings.readerTools === 'all' ? undefined : (settings.readerTools ?? 'fold'), scroll: settings.readerScroll, times: settings.readerTimes, cold: settings.coldHint, quick: settings.selReplies }} pulse={<ReaderPulse others={workspacePulse(view?.tabs ?? [], byId(id)!.workspace, id)} call={call} onFail={fail} onOpen={t => selectTab(t)} />} onReply={replyTo(id).length ? (text, at) => setReply({ tab: id, text, quote: true, ...at }) : undefined} onSelection={(text, how) => paneNow.current.selectionTo(id)(text, how)} />}
                  </>
                )}
                foot={id =>
                  (t =>
                    t && (
                      <>
                        <ElicitStrip tab={t} />
                        <SecretStrip tab={t} kept={hasCap(view, 'secret.kept')} onGive={(id, o) => call('secretGive', o ? { id, ...o } : { id, refuse: true })} />
                        <WorkersDock tab={t.id} workers={workerAsks(t.id)} onAnswer={(tab, n, label, say) => (allowTap(label), call('answer', { tab, n, label, ...(say && { say }) }))} onOpen={(w, id) => (setReveal(r => [...r, w]), selectTab({ id, workspace: w }))} onAllow={ts => bulkAnswer(ts, true, { view, toast, done })} onStop={stopWorkers} onArchive={hasCap(view, 'archive.dirty') ? archiveWorkers : undefined /* an older daemon archives whatever is there: no bulk */} />
                        {t.kind === 'agent' && (w => w && <BranchStrip ws={w} onAct={bridge && (act => call('branchCard', { ws: w.id, act }).catch(fail))} />)(view?.workspaces.find(x => x.id === t.workspace))}
                        {t.kind === 'agent' && bridge && hasCap(view, 'ws.followup') && (w => w && w.kind === 'worktree' && !w.archived && !w.host && <FollowupStrip key={w.id} ws={w} busy={(at => (at.includes('running') ? 'running' : at.includes('waiting') ? 'waiting' : undefined))(view.tabs.filter(x => x.workspace === w.id && x.kind === 'agent').map(x => x.status))} onGo={() => call<{ branch: string; carried: number }>('wsFollowup', { ws: w.id }).then(r => done(`On ${r.branch} now${r.carried ? `, ${r.carried} later commit${r.carried === 1 ? '' : 's'} with it` : ''}`), fail)} />)(view?.workspaces.find(x => x.id === t.workspace))}
                        {t.kind === 'agent' && (w => w?.remoteAhead && <PullStrip ahead={w.remoteAhead} onPull={() => pullWs(w)} />)(view?.workspaces.find(x => x.id === t.workspace))}
                        {(t.stopped || t.capHold || t.offline) && <Suspense fallback={null}><StopStrip key={t.stopped?.at ?? 'hold'} tab={t} may={!api.answerOnly} onChange={() => (link => link ? setLink(link) : (w => w && void capAsk(w))(view?.workspaces.find(x => x.id === t.workspace)))((t.stopped?.cap ?? t.capHold?.cap)?.link)} /></Suspense>}
                        {t.kind === 'agent' && !api.answerOnly && view?.settings?.recap !== false && hasCap(view, 'ws.recap') && (w => w?.seen && Date.now() - w.seen.at > 864e5 && <Suspense fallback={null}><RecapStrip key={w.id} tab={t} call={seen => api.call('wsRecap', { ws: w.id, seen })} step={app.stepOf(w)} onStep={s => app.doStep(w, s)} onTurn={n => paneNow.current.turnApi(w.id).show({ n })} /></Suspense>)(view?.workspaces.find(x => x.id === t.workspace))}
                        {!api.answerOnly && (w => w?.forkHeld && <Suspense fallback={null}><ForkStrip key={w.id} ws={w} call={o => api.call('forkSetup', { ws: w.id, ...o })} onDiff={() => reviewGo(w)} /></Suspense>)(view?.workspaces.find(x => x.id === t.workspace))}
                        {t.kind === 'agent' && !api.answerOnly && (w => w?.envMissing && <Suspense fallback={null}><EnvStrip list={w.envMissing} act={o => api.call('envMissing', { ws: w.id, ...o })} /></Suspense>)(view?.workspaces.find(x => x.id === t.workspace))}
                        {t.kind === 'agent' && (w => w && <GitOpStrip ws={w} onAct={how => gitOpAct(w, how)} onHand={bridge && hasCap(view, 'conflicts') ? () => setDialog({ conflicts: w.id }) : undefined} />)(view?.workspaces.find(x => x.id === t.workspace))}
                        <ShowStrip tab={t} onClose={() => void call('showDone', { tab: t.id }).catch(() => {})} onCopy={copy} view={v => (w => !!w && !!artPage(w, v.path, v.wt))(view?.workspaces.find(x => x.id === v.ws)) ? () => setArtView(v) : undefined} />
                        {(w =>
                          w?.suggests && (
                            // #5: what its agents suggested: under the tab that did (one gone, or none: the workspace's first agent's)
                            <SuggestStrip
                              list={w.suggests.filter(s => !s.answered && (s.tab === t.id || ((!s.tab || !view?.tabs.some(x => x.id === s.tab)) && view?.tabs.find(x => x.workspace === w.id && x.kind === 'agent')?.id === t.id)))}
                              onStart={s => call<{ made?: string }>('suggestAnswer', { ws: w.id, id: s.id, act: 'start' }).then(r => r.made && showNew(r.made), () => {})}
                              onEdit={s => (setNewFor(w.project), setNewInit({ prompt: s.prompt, name: s.title, suggested: { ws: w.id, id: s.id } }), setDialog('new'))}
                              onDismiss={s => void call('suggestAnswer', { ws: w.id, id: s.id, act: 'dismiss' }).catch(() => {})}
                            />
                          ))(view?.workspaces.find(x => x.id === t.workspace))}
                        {(noBar || full) && t.kind === 'agent' && settings.turnChanges !== false && <TurnStrip tab={t} api={turnLive(t.workspace)} /> /* the status bar's Turns, when there's none (off, or full screen hides it) */}
                        <PlanStrip tab={t} onAnswer={(n, label, say) => call('answer', { tab: t.id, n, ...(label && { label }), ...(say && { say }) })} onSend={text => void call('send', { target: t.id, text, whenIdle: true, steer: true }).catch(() => {})} />
                        {t.queue?.length ? <QueueStrip tab={t} onSave={(q, was, from) => queueSave(t, q, was, from)} onRemove={i => queueRemove(t, i)} onMerge={at => queueJoin(t, at)} onNow={() => void call('queueNow', { tab: t.id }).catch(() => {})} onAll={hasCap(view, 'queue.all') ? () => void call('queueSendAll', { tab: t.id }).catch((e: Error) => toast(e.message)) : undefined} onResume={() => void call('queueResume', { tab: t.id }).catch(() => {})} onClear={() => queueRemove(t)} /> : null}
                        {(c => c && c.tab === t.id && !checkHid.includes(`${t.workspace}:${c.at}`) && <CheckStrip tab={t} check={c} 
                              {...(!api.answerOnly && Object.fromEntries((['now', 'rest'] as const).map(k => [k === 'now' ? 'onNow' : 'onRest', () => void call('checkAgain', { ws: t.workspace, [k]: true }).catch(fail)])))} onOne={hasCap(view, 'check.one') && !api.answerOnly ? tests => void call('checkOne', { ws: t.workspace, tests }).then(() => {}, () => {}) : undefined}
                              onStronger={c.stronger && !api.answerOnly ? () => void call<{ tab: string; label: string; fresh?: true }>('tryStronger', { ws: t.workspace }).then(r => (setCheckHid(h => [...h, `${t.workspace}:${c.at}`]), toast(r.fresh ? `${r.label}: a new tab, the text a draft` : `One turn on ${r.label}`))).catch(fail) : undefined}
                              onAgain={() => void call('checkAgain', { ws: t.workspace }).catch(() => {})} onStop={() => void call('checkStop', { ws: t.workspace }).catch(() => {})} onSend={text => void call('send', { target: t.id, text, whenIdle: true, soon: true }).then(() => (setCheckHid(h => [...h, `${t.workspace}:${c.at}`]), toast(`Sent to ${t.name}`)), () => {})} onHide={() => setCheckHid(h => [...h, `${t.workspace}:${c.at}`])} onOpen={(path, line) => (w => w && panelApi(w).preview(path, line))(view.workspaces.find(x => x.id === t.workspace))} />)(view.workspaces.find(x => x.id === t.workspace)?.check)}
                        {(a => a && notInstalled(t) && (
                          <InstallStrip
                            agent={a}
                            onCopy={copy}
                            onInstall={cmd => void call<{ id: string }>('tabNew', { ws: t.workspace, kind: 'shell' }).then(sh => call('send', { target: sh.id, text: cmd, enter: false })).catch(fail)}
                            onAgain={() => void call('input', { tab: t.id, data: '\r' }).catch(fail)}
                          />
                        ))(tabAgent(t, view?.presets) ?? (t.preset === 'acp' ? (pr => (isCursor(pr) ? ('cursor' as const) : isCopilot(pr) ? ('copilot' as const) : undefined))(view?.presets.find(x => x.name === t.profile)) : undefined))}
                        {t.kind === 'agent' && <SetupStrip
                          ws={view?.workspaces.find(x => x.id === t.workspace)}
                          tabs={view?.tabs ?? []}
                          onOpen={id => selectTab({ id, workspace: t.workspace })}
                          onAgain={() => void call('run', { ws: t.workspace, script: 'setup' }).catch(fail)}
                          onTell={text => void call('send', { target: t.id, text, whenIdle: true, soon: true }).catch(fail)}
                          onDismiss={() => void call('wsSet', { id: t.workspace, setupFail: null }).catch(fail)}
                        />}
                        <SignInStrip tab={t} onAct={act => void call('signIn', { tab: t.id, act }).catch(fail)} />
                        <McpStrip tab={t} onAct={(name, act) => void (act === 'out' ? mcpOut(name, t.preset ?? 'claude', t.id) : call<{ ws?: string; tab?: string; none?: string }>('mcpSignIn', { tab: t.id, name, act })).then(r => (r?.none && toast(r.none), r?.ws && r.tab && (setReveal(x => [...x, r.ws!]), selectTab({ id: r.tab, workspace: r.ws }))), fail)} />
                        <WakeStrip tab={t} at={wakeAt(t)} onOff={() => void call('wakeOn', { tab: t.id, off: true }).catch(fail)} onStart={() => void call('wakeOn', { tab: t.id, start: true }).catch(fail)} />
                        <GoalStrip tab={t} onCmd={cmd => void call('send', { target: t.id, text: cmd }).catch(fail)} onOwn={() => void call('goalClear', { tab: t.id }).catch(fail)} onResume={bridge && (() => void call('goalSet', { tab: t.id, resume: true }).catch(fail))} />
                        {!hookHid.includes(t.id) && <HookStrip tab={t} onCopy={copy} onHide={() => setHookHid(h => [...h, t.id])} />}
                        {/* Send later's for this tab: its timers, also over the sidebar's foot */}
                        {t.kind === 'agent' && (
                          <SchedStrip
                            tasks={wsTasks(view?.schedules, view?.workspaces.find(x => x.id === t.workspace))}
                            menu={app.openMenu}
                            onRun={s => void call<{ ok?: boolean; what?: string }>('scheduleRun', { id: s.id }).then(r => toast(r?.ok === false ? `${s.name || 'The task'} didn't start: ${r.what}` : `Started ${s.name || 'the task'}`), fail)}
                            onOn={bridge && ((s, on) => void call('scheduleSet', { id: s.id, on }).catch(fail))}
                            onEdit={bridge && (s => setDialog({ schedules: s.project, edit: s.id }))}
                          />
                        )}
                        <LaterStrip tab={t} later={timers.filter(x => x.then === 'send' && x.tab === t.id)} onNow={ring} onEdit={x => setDialog({ sendLater: t.workspace, edit: x })} onCancel={x => setTimer(x, () => null)} wsNamed={id => (x => (x ? wsName(x) : id))(view.workspaces.find(x => x.id === id))} />
                      </>
                    ))(byId(id))
                }
                onFocus={id => id !== tab?.id && selectTab(id)}
                hoverFocus={settings.hoverFocus !== false}
                onClose={id => byId(id) && closeTabs([byId(id)!])}
                onResize={(path, at) => setGroups(groups.map(g => (g === group ? resize(g, path, at) : g)))}
                startDrag={(e, id) => start(e, id, false)}
              />
            ) : (
              <div className="empty-wrap">
              {!(ws && ws.browser !== undefined) && <Backdrop kind={settings.backdrop} motion={settings.motion} />}
              <div className="empty">
                {ws ? (
                  ws.browser === undefined && <Ready name={wsName(ws)} branch={ws.kind === 'worktree' ? ws.branch : undefined} project={view.projects.find(p => p.id === ws.project)?.name} actions={(n => newTabActions.filter(x => x.label !== 'Command…' && (x.icon !== 'undo' || n-- > 0)))(readyReopens(ws.closed))} later={ws.pending && { title: `${ws.pending.agent} ${pendingWords(ws.pending, true).replace(/^S/, 's')}`, prompt: ws.pending.prompt, failed: ws.pending.failed, onStart: () => laterNow(ws), onChange: () => void laterChange(ws), onCancel: () => void laterCancel(ws) }} />
                ) : (
                  view.projects.some(p => !p.kind) || railKind !== 'projects' ? ( /* U4: Welcome until a project of yours, a Terminals tab of its own aside */
                    <>
                      {/* none picked: a fresh start, or the last of this rail kind went (the rail stays on it) */}
                      <p>{railKind === 'shells' ? 'No terminals open.' : railKind === 'browsers' ? 'No pages open.' : live.length ? 'No workspace selected.' : 'No workspaces yet.'}</p>
                      {railKind === 'shells' || railKind === 'browsers' ? <button className="primary" onClick={() => void quickNew(railKind)}>{railKind === 'shells' ? 'New terminal' : 'New browser'}</button> : <button className="primary" onClick={() => newWs()}>New workspace  ⌘N</button>}
                      <StarLaki />
                    </>
                  ) : (
                    <Welcome onOpen={openProject} onSsh={() => setDialog('project')} onClone={bridge && (() => setDialog('clone'))} onNew={bridge && hasCap(view, 'projectNew') ? () => setDialog('newProject') : undefined} check={() => api.call<Doctor>('doctor')} onRun={welcomeRun} />
                  )
                )}
              </div>
              </div>
            )}
            {browsed.flatMap(id => {
              const w = live.find(x => x.id === id)
              return w?.browser !== undefined ? [<Suspense key={id} fallback={null}><BrowserPane key={id} lend={lendOf(id)} onErr={m => toast(m)} servers={/^(about:blank)?$/.test(w.browser) ? devServers(live, pid => view.projects.find(p => p.id === pid)?.name ?? '', wsName) : undefined} onGuest={g => (g ? guests.current.set(id, g) : guests.current.delete(id))} url={w.browser} hidden={id !== ws?.id || !!dialog} onPage={(url, title) => pageSeen(id, url, title)} onOpen={openExternal} onShot={r => (r.error ? toast(`No screenshot: ${r.error}`) : r.path ? shotSaved(r.path) : done('Screenshot copied'))} /></Suspense>] : []
            })}
            {reviewOn && ws && <Suspense fallback={null}><FullReview key={ws.id} ws={ws.id} unpushed={{ commits: ws.stat?.toPr ?? 0, dirty: ws.stat?.dirty ?? 0 }} conflicts={conflictsOf(ws)} project={ws.project} base={ws.base} branch={ws.branch} pr={ws.pr} linked={ws.prLinked} empty={!ws.stat?.files} worktree={ws.kind === 'worktree'} api={reviewApi(ws)} stat={statKey} notesAt={ws.notesAt} caps={!settings.design || settings.design === 'classic' || settings.design === 'frosted'} onOpen={openExternal} onTight={() => setReviewTight(true)} next={() => (q => q[0] && { name: wsName(q[0]), files: q[0].stat?.files, pr: q[0].pr?.state === 'OPEN' ? `${prNo(q[0].pr)} ${q[0].pr.checks === 'pass' ? 'checks pass' : q[0].pr.checks === 'fail' ? 'checks fail' : 'in review'}` : 'no PR', more: q.length - 1, key: kh('reviewNext'), go: () => reviewGo(q[0]) })(reviewQueue(view, ws.id))} primary={() => reviewPrimary(ws)}
              agents={view?.tabs.filter(t => t.workspace === ws.id && t.kind === 'agent')} onAnswer={(tab, n) => call('answer', { tab, n })} phone={(at => at ? () => setDialog({ phoneAt: at, name: wsName(ws) }) : undefined)(phoneAt(ws.id, 'changes'))} /></Suspense>}
          </div>
          {tabsAt === 'right' && <TabStrip app={app} />}
          {previewed && ws && (
            <div className={`pv-wrap ${previewW ? 'sized' : ''}`} style={previewW ? { width: previewW } : undefined}>
              <PanelHandle onWidth={w => setPreviewW(w || null)} init={0} />
              {wsFiles.length > 1 && (
                <div className="pv-tabs" role="tablist" aria-label="Open files">
                  {wsFiles.map(f => (
                    <div key={fileKey(f)} role="tab" aria-selected={f === previewed} className={`pv-tab ${f === previewed ? 'on' : ''}`} data-tip={`${f.ext ? `${view.widgets?.find(x => x.id === f.ext)?.name ?? f.ext} · ` : ''}${f.storage ? `Artifacts › ${f.path}` : f.path}`} onClick={() => setShownFile(m => ({ ...m, [ws.id]: fileKey(f) }))} onAuxClick={e => e.button === 1 && void closeFile(f)}>
                      {(x => (x ? <ExtGlyph w={x} size={12} /> : <Icon name="file" size={12} />))(f.ext && view.widgets?.find(x => x.id === f.ext))}
                      <span className="pv-tab-name">{f.path.split('/').pop()}</span>
                      {edited(f.edit) && <span className="pv-dirty" aria-label="unsaved" />}
                      <IconButton icon="x" title="Close" className="pv-tab-x" onClick={e => (e.stopPropagation(), void closeFile(f))} />
                    </div>
                  ))}
                </div>
              )}
            {previewed.ext ? (
              // a file opener's full view, its data what its action on this file kept
              // ponytail: one data per extension (per workspace): two files' tabs of one opener show the last one run
              (w => (
                <div className="preview">
                  <div className="pv-head">
                    {w ? <ExtGlyph w={w} /> : <Icon name="panel" />}
                    <span className="pv-path" data-tip={previewed.path}>
                      {w?.name ?? previewed.ext} <span className="muted">{previewed.path}</span>
                    </span>
                    {w && <span className="muted small pv-wide">{extStatus(w)}</span>}
                    <IconButton icon="x" title={kt('Close', 'closeTab')} onClick={closePreview} />
                  </div>
                  <div className="pv-body pv-ext">{w ? <WidgetBody w={w} full api={widgetApi} /> : <div className="muted small pad">That extension is gone (or off).</div>}</div>
                </div>
              ))((x => (x?.on ? inWs(x, ws.id) : undefined))(view.widgets?.find(x => x.id === previewed.ext)))
            ) : (
            <FilePreview
              key={previewed.n}
              ws={ws.id}
              storage={!!previewed.storage}
              path={previewed.path}
              line={previewed.line}
              load={o => api.call<FileContent>('fileRead', { ws: ws.id, path: previewed.path, storage: previewed.storage, media: true, ...o })}
              db={hasCap(view, 'file.db') ? q => api.call<DbRows>('dbRead', { ws: ws.id, path: previewed.path, storage: previewed.storage, ...q }) : undefined}
              onOpen={() => (previewed.storage ? panelApi(ws).artifacts?.open(previewed.path) : panelApi(ws).openFile(previewed.path))}
              onDefault={() => openIn('default', { ws: ws.id, file: previewed.path, storage: previewed.storage })}
              onEditor={previewed.storage ? () => openIn('editor', { ws: ws.id, file: previewed.path, storage: true }) : undefined}
              onReveal={() => openIn('finder', { ws: ws.id, file: previewed.path, storage: previewed.storage })}
              openLabel={previewed.storage ? 'Open' : undefined}
              readOnly={previewed.storage}
              onClose={closePreview}
              edit={previewed.edit}
              onEdit={edit => setOpenFiles(l => l.map(x => (x.ws === previewed.ws && fileKey(x) === fileKey(previewed) ? { ...x, edit } : x)))}
              save={(text, was, force) => api.call('fileWrite', { ws: ws.id, path: previewed.path, text, was, force })}
              comment={
                previewed.storage
                  ? undefined
                  : {
                      agent: panelApi(ws).agents[0]?.name,
                      // into the Review tab's Yours (its whole list, as the Review sets it): side RIGHT, quote as a diff line's
                      add: c => {
                        const note: ReviewNote = { id: crypto.randomUUID(), path: c.path, line: c.line, ...(c.startLine && { startLine: c.startLine }), side: 'RIGHT', body: c.body, quote: ` ${c.quote}` }
                        // an open Review tab takes it too (FullReview's laki-note), so its next save keeps it
                        return api.call<{ notes?: ReviewNote[] }>('reviewNotesGet', { ws: ws.id }).then(r => api.call('reviewNotesSet', { ws: ws.id, notes: [...(r?.notes ?? []), note] })).then(() => void window.dispatchEvent(new CustomEvent('laki-note', { detail: { ws: ws.id, note } })))
                      },
                      send: c => panelApi(ws).toAgent(fileNoteText(c), true),
                      text: t => panelApi(ws).toAgent(t, true),
                      shot: png => panelApi(ws).saveImage(png),
                    }
              }
            />
            )}
            </div>
          )}
          {panelKept && ws && ( // the right panel: Info, Files, Changes, Review, Preview (U6: not beside a Review tab too narrow for its diff)
            <SidePanel
              leaving={!(panelShown && !(reviewOn && reviewTight))}
              w={infoOf(ws)}
              git={git}
              tab={panelTab}
              onTab={setPanelTab}
              api={panelApi(ws)}
              sim={project?.config?.simulator ?? settings.simulator === true} /* the project's own over Settings' */
              turn={view.tabs.some(t => t.workspace === ws.id && t.changes)}
              float={bridge?.floatPanel ? { out: false, go: () => panelHost.float() } : undefined}
              width={panelW}
              look={`${settings.uiSize}|${settings.uiFont}|${settings.density}`}
              onWidth={setPanelW}
              onClose={() => setPanelOpen(false)}
              onOpen={openExternal}
              onToggle={(k, v) => setAuto(ws, k, v)}
              onFix={what => prFix(ws, what)}
              onLog={c => ciLog(ws, c)}
              onAct={(act, method, check) => prAct(ws, act, method, check)}
              onLabel={labelApi(ws)}
              root={artsIn === ws.id ? 'artifacts' : 'ws'}
              onRoot={(r: FilesRoot) => setArtsIn(r === 'artifacts' ? ws.id : null)}
              ext={ownWidgets.filter(w => w.on && placesOf(w).includes('panel')).map(w => ({ id: `ext:${w.id}` as const, label: w.name, icon: <ExtGlyph w={w} size={14} />, body: <WidgetPanel w={w} api={widgetApi} /> }))}
              side={(t => t && <Suspense fallback={null}><SideChat key={t.id} tab={t} project={ws.project} onSent={done} complete={completeOf(view, { ws: t.workspace, files: true })} /></Suspense>)(tab?.kind === 'agent' && tab.workspace === ws.id ? tab : view.tabs.find(t => t.workspace === ws.id && t.kind === 'agent'))}
              info={
                <InfoTab
                w={infoOf(ws)}
                onOpen={url => void openKeptLink(url).catch(fail) /* its .url links too: a file:/// one */}
                onToggle={(k, v) => setAuto(ws, k, v)}
                onFix={what => prFix(ws, what)}
                onLog={c => ciLog(ws, c)}
                onAct={(act, method, check) => prAct(ws, act, method, check)}
                onLabel={labelApi(ws)}
                onRename={() => setDialog({ renameWs: ws.id })}
                onAttach={attachable(ws) ? () => setDialog({ attachPr: ws.id }) : undefined}
                onCopy={copy}
                onWs={id => (setReveal(r => [...r, id]), setWsId(id))}
                onTab={(w, t) => (setReveal(r => [...r, w]), selectTab({ id: t, workspace: w }))}
                onPrimary={url => call('prAttach', { ws: ws.id, pr: url }).then(r => done(`PR #${(r as { number: number }).number} is this workspace's PR`), () => {})}
                onUnrelate={url => call('wsSet', { id: ws.id, unrelate: url }).catch(() => {})}
                onDetach={() => detachPr(ws)}
                sees={(['claude', 'codex', 'pi'] as const).filter(a => !ws.host && view.tabs.some(t => t.workspace === ws.id && tabAgent(t, view.presets) === a))}
                onSees={a => setDialog({ sees: a, in: ws.project })}
                agentLog={hasCap(view, 'agent.log') ? () => call<AgentDid[]>('agentLog', { ws: ws.id }) : undefined}
                spend={hasCap(view, 'ws.spend') && !ws.host ? () => call<SpendView>('wsSpend', { ws: ws.id }) : undefined}
                trim={hasCap(view, 'context.excise') && !ws.host ? { tabs: view.tabs.filter(t => t.workspace === ws.id && t.preset === 'claude' && t.resumeId), list: tab => call<{ heavy: Heavy[] }>('contextExcise', { tab }), fork: (tab, ids) => call<{ tab: string }>('contextExcise', { tab, ids }).then(r => selectTab({ id: r.tab, workspace: ws.id })) } : undefined}
                tabName={id => view.tabs.find(t => t.id === id)?.name ?? id}
                consults={hasCap(view, 'consults') && !ws.host ? () => call<ConsultRecord[]>('consultList', { ws: ws.id }) : undefined}
                shared={hasCap(view, 'shared') && !ws.host ? () => call<SharedBoard>('shared', { ws: ws.id, op: 'list' }) : undefined}
                mail={hasCap(view, 'mail.list') && !ws.host ? () => call<{ messages: TeamMsg[] }>('mailList', { ws: ws.id }) : undefined}
                consultStop={id => void call('consultStop', { id }).catch(fail)}
                consultGo={c => void call<{ id: string }>('tabNew', { ws: ws.id, preset: c.preset }).then(t => call('tabDraft', { tab: t.id, text: consultDraft(c) }).then(() => selectTab({ id: t.id, workspace: ws.id })), fail)}
                helpers={{ tabs: view.tabs.filter(t => t.workspace === ws.id && t.kind === 'agent'), open: id => selectTab({ id, workspace: ws.id }), sleep: ids => void Promise.all(ids.map(tab => call('tabSleep', { tab }))).catch(fail), close: ids => void Promise.all(ids.map(id => call('tabClose', { id }))).catch(fail) }}
                copied={hasCap(view, 'copied') ? { update: files => call('copiedUpdate', { ws: ws.id, ...(files && { files }) }), keys: file => call<KeyDiff>('copiedKeys', { ws: ws.id, file }) } : undefined}
                onPin={hasCap(view, 'link.pin') && !ws.host ? (url, pin) => void call('linkPin', { ws: ws.id, url, pin }).catch((e: Error) => toast(e.message)) : undefined}
                onStorage={bridge?.openPath && ws.storage ? () => void bridge!.openPath!(ws.storage!).then(r => r === 'missing' && toast('Nothing kept yet: its folder is made with its first tab')) : undefined}
                />
              }
            />
          )}
        </div>
  )
}
