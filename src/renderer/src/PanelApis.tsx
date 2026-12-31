// what the side panel (Files, Changes, Review, Preview, the Simulator) and the full review call for a workspace
// (panelApi, reviewApi), Changes' Revert asked first, and an artifact's ways out: the app's viewer, the browser, its
// menu, Finder. Computed inline in App's render (r: App's values this render)

import type { CanvasPin } from './Canvas'
import { counted } from '../../shared/storage'
import { sameSubject, subjectOf } from '../../shared/flowSubject'
import type { ParamsOf } from '../../shared/api'
import { aiOn, prAllows, type Annotations, type Blame, type TurnKept, type View, type WorkspaceView } from '../../shared/types'
import type { Coverage } from '../../shared/lcov'
import type { LockDiff } from '../../shared/lockDiff'
import type { ReviewNote } from '../../shared/reviewNotes'
import type { Walk } from '../../shared/walk'
import { hasCap } from '../../shared/caps'
import { opinionAgent } from '../../shared/opinion'
import { api, bridge, openExternal } from './api'
import type { AppBase, AppCtx } from './appCtx'
import type { ReviewApi, Talk } from './FullReview'
import { VIEWED } from './panels'
import { type Changes, type Commits, type FileContent, type FileList, ghIssueOf, type IssueView, type PanelApi, type PRFiles, type TextFound, type Thread } from './SidePanel'
import { applySuggestions, botsFor, forgeName, prNo } from './text'
import { chatDraftAdd } from './PromptInput'
import { ask, type MenuItem } from './ui'
import { draftAppend } from './drafts'

const PICTURE = /\.(png|jpe?g|gif|webp|heic|tiff?|bmp)$/i // what Copy puts on the clipboard as a picture (main's PICS)
const PLAIN = /\.(md|markdown|txt|log|json|jsonl|ya?ml|toml|csv|tsv|xml|html?|css|svg|[cm]?[jt]sx?|py|rb|go|rs|sh|sql|diff|patch)$/i // Copy text: files that are text

// U61: a file can go to your phone: from this Mac's window, Telegram or Slack set up and on, or Web Push
export const phoneOn = (v: View | null) => !!bridge && ((t => !!t?.token && !!t.user && !t.off)(v?.telegram) || (s => !!s?.token && !!s.users?.length && !s.off)(v?.slack) || v?.settings?.webhook?.format === 'webpush')

// W120: the workflow runs about the issue it was started from, or its pull request, the newest first
const runsFor = (view: View | null, w: WorkspaceView) => (about => (view?.flows ?? []).filter(r => about.some(a => sameSubject(a, r.subject))).sort((a, b) => b.started - a.started))([subjectOf(ghIssueOf(w)), subjectOf(w.pr?.url)])
export type PanelApisIn = Pick<AppBase, 'call' | 'copy' | 'done' | 'earn' | 'extItems' | 'fail' | 'openFile' | 'openMenu' | 'selectTab' | 'setArtView' | 'setDialog' | 'settings' | 'tabByWs' | 'toast'> & {
  base: string | null // the daemon's address, for the viewer's frame ('': the page's own, remote access)
  fileMenu: AppCtx['fileMenu']
  intoAgent: (wsId: string, text: string) => Promise<unknown>
  movedFile: (ws: string, from: string, to: string) => void
  simFloated: string[] // simulators in windows of their own
  view: View | null
}

export function panelApisOf(r: PanelApisIn) {
  const { base, call, copy, done, earn, extItems, fail, fileMenu, intoAgent, movedFile, openFile, openMenu, selectTab, setArtView, setDialog, settings, simFloated, tabByWs, toast, view } = r
  // Changes' Revert, a git action: always asked (a whole file, or what of it: a hunk, some lines), an agent at work there
  // in the same question
  const revertOk = async (w: WorkspaceView, file: string, part?: string, uncommitted?: boolean) => {
    const busy = view?.tabs.find(t => t.workspace === w.id && t.kind === 'agent' && t.status === 'running')
    const warn = busy && `${busy.preset ?? busy.name} is working here: it may write it again.`
    const name = file.split('/').pop()
    return ask(part ? `Revert ${part} in ${name}?` : `Revert ${name}?`, { text: [`Back to how ${part ? 'it is' : 'the file is'} ${uncommitted ? 'in the last commit' : `on ${w.base ?? 'the base'}`}${part ? '' : ': every change in it goes'}. Nothing is committed; Undo is in the toast.`, warn].filter(Boolean).join(' '), ok: 'Revert', danger: true })
  }
  const redo = (w: WorkspaceView, id: string, then?: () => void) => call('hunkRedo', { ws: w.id, id }).then(() => (then?.(), done('Back as it was')))
  // F44: the workspace's agent tab that's open, else its newest: a PR artifact's draft goes in its box, after a blank line
  // when it holds some already; the tab shown, nothing sent
  const artDraft = (w: WorkspaceView): PanelApi['artDraft'] => {
    const ag = view?.tabs.filter(t => t.workspace === w.id && t.kind === 'agent' && t.status !== 'exited') ?? []
    const t = ag.find(x => x.id === tabByWs[w.id]) ?? ag.at(-1)
    return {
      ...(t && { to: t.name }),
      put: async text => {
        if (!t) throw new Error('No agent here: start one first')
        await draftAppend(t.id, text, (id, x) => api.call('tabDraft', { tab: id, ...(x !== undefined && { text: x }) }))
        selectTab(t.id)
        toast(`Draft in ${t.name}: read it, then send`)
      },
    }
  }
  const panelApi = (w: WorkspaceView): PanelApi => ({
    artDraft: artDraft(w),
    files: o => api.call<FileList>('files', { ws: w.id, ...o }),
    ...(w.annotAt && { annots: () => api.call<Annotations>('widgetAnnotations', { ws: w.id }), annotAt: w.annotAt }),
    ...(hasCap(view, 'review.notes') && { agentNotes: () => api.call('reviewAgentNotes', { ws: w.id }), noteHide: (id: string) => api.call('reviewNoteHide', { ws: w.id, id }), noteReply: (tab: string, text: string) => api.call('send', { target: tab, text }) }), // F47
    newFile: (path, dir) => api.call<{ path: string }>('fileNew', { ws: w.id, path, dir }).then(r => r.path),
    openFile: file => void call('openIn', { ws: w.id, app: 'editor', file }).catch(() => {}),
    preview: (path, line) => openFile({ ws: w.id, path, line }),
    ...(hasCap(view, 'diff.space') && { noSpaceOk: true }),
    paths: view?.projects.find(p => p.id === w.project)?.paths,
    changes: (uncommitted, noSpace, path, have) => api.call<Changes>('diff', { ws: w.id, uncommitted, ...(noSpace && { noSpace }), ...(path && { path }), ...(have !== undefined && { have }) }),
    prChanges: () => api.call<Changes>('prDiff', { ws: w.id }),
    sinceChanges: noSpace => api.call<Changes>('diff', { ws: w.id, since: true, ...(noSpace && { noSpace }) }),
    ...(hasCap(view, 'diff.since') && { commitChanges: (sha: string, noSpace?: boolean) => api.call<Changes>('diff', { ws: w.id, since: sha, ...(noSpace && { noSpace }) }) }),
    prHeadOf: sha => (x => x && prNo(x))(view?.workspaces.find(x => x.id !== w.id && !x.archived && x.pr?.head === sha)?.pr),
    turnChanges: (n, noSpace) => api.call<Changes>('turnDiff', { ws: w.id, ...(n !== undefined && { n }), ...(noSpace && { noSpace }) }),
    turns: () => api.call<TurnKept[]>('turnList', { ws: w.id }),
    ...(w.kind === 'worktree' && { bases: () => api.call('baseBranches', { ws: w.id }), setBase: (base: string) => api.call('wsBase', { ws: w.id, base }) }),
    commits: () => api.call<Commits>('commits', { ws: w.id }),
    ...(!!w.canvas && { canvas: { read: () => api.call('canvasRead', { ws: w.id }), url: (name: string) => artPage(w, `.canvas/${name}.html`), move: (name: string, x: number, y: number, size?: string) => api.call('canvasMove', { ws: w.id, name, x, y, ...(size && { size }) }), keep: (name: string) => api.call('canvasKeep', { ws: w.id, name }), open: (name: string) => openArt(w, `.canvas/${name}.html`), ...(hasCap(view, 'canvas.live') && { live: (path: string) => `http://localhost:${w.port}${path}`, comments: () => api.call('canvasComments', { ws: w.id }), pins: (pins: CanvasPin[]) => api.call('canvasPins', { ws: w.id, pins }), toAgent: (text: string) => api.call('send', { target: w.id, text, whenIdle: true, steer: true }).then(() => toast('Sent to the agent')) }) } }), // #8: its canvas; F48: live routes, pins, picks
    ...(hasCap(view, 'issue.view') && !!ghIssueOf(w) && { issue: { bots: botsFor(view, w.project), toBot: (id: string, text: string) => (chatDraftAdd(`bot:${id}`, text), setDialog({ bots: id })), runs: runsFor(view, w), openRun: (id: string) => setDialog({ workflows: '', run: id }), view: () => api.call<IssueView>('issueView', { ws: w.id }), comment: (body: string) => api.call('issueComment', { ws: w.id, body }) } }), // #1: the issue (or PR) it was started from
    commitDiff: sha => api.call<Changes>('commitDiff', { ws: w.id, sha }),
    prFiles: () => api.call<PRFiles>('prFiles', { ws: w.id }),
    setViewed: (path, viewed, id) => api.call('prViewed', { ws: w.id, path, viewed, id }),
    read: (path, base, uncommitted) => api.call<FileContent>('fileRead', { ws: w.id, path, base, uncommitted }),
    lock: (path, manifest, uncommitted) => api.call<{ lock?: LockDiff }>('fileRead', { ws: w.id, path, uncommitted, lock: { manifest } }).then(r => r.lock),
    coverage: paths => api.call<Coverage | null>('coverage', { ws: w.id, paths }),
    prFile: (path, head) => api.call<FileContent>('prFile', { ws: w.id, path, ...(head && { head }) }),
    // the workspace's live agent tabs, the focused one first: where a comment or the full review's go
    agents: (ts => [...ts.filter(t => t.id === tabByWs[w.id]), ...ts.filter(t => t.id !== tabByWs[w.id])])((view?.tabs ?? []).filter(t => t.workspace === w.id && t.kind === 'agent' && t.status !== 'exited')).map(t => ({ id: t.id, name: t.name })),
    undoToast: (text, undo) => toast(text, undo),
    drafts: { ws: w.id, at: w.annotAt, on: forgeName(w.pr), toast: x => toast(x) },
    threads: () => api.call<Thread[]>('prThreads', { ws: w.id }),
    threadReply: (thread, body) => api.call('prThreadReply', { ws: w.id, thread, body }).then(() => toast(`Replied on ${forgeName(w.pr)}`)),
    threadResolve: (thread, resolved, body) => api.call('prThreadResolve', { ws: w.id, thread, resolved, body }).then(() => toast(`${resolved ? 'Resolved' : 'Unresolved'} on ${forgeName(w.pr)}`)),
    // the file read again: its lines must still be what the review saw (applySuggestions), and fileWrite's was keeps an
    // agent's write meanwhile; Undo writes the text back the same way
    apply: async (path, edits, then, said) => {
      const was = (await call<FileContent>('fileRead', { ws: w.id, path })).text
      if (was === undefined) return toast(`${path} isn't text`)
      let text: string
      try {
        text = applySuggestions(was, edits)
      } catch (e) {
        return toast(`${path.split('/').pop()}: ${(e as Error).message}: nothing applied`)
      }
      await call('fileWrite', { ws: w.id, path, text, was })
      then?.()
      done(said ?? `Applied ${edits.length === 1 ? 'the suggestion' : `${edits.length} suggestions`} to ${path.split('/').pop()}`, () => call('fileWrite', { ws: w.id, path, text: was, was: text }).then(() => (then?.(), done('Back as it was'))))
    },
    comment: c => api.call('prComment', { ws: w.id, ...c }).then(() => (earn('comment'), toast(`Commented on PR #${w.pr?.number}`))),
    ...(view && aiOn(view.settings) && { promptBlame: (path: string, hunk: string, tab: string) => api.call<{ quote?: string }>('promptBlame', { ws: w.id, tab, hunk: { path, text: hunk } }) }),
    toAgent: (text, line, tab) => api.call('send', { target: tab ?? w.id, text, whenIdle: true, steer: true }).then(() => (line && earn('comment'), toast(`Sent to ${(tab && view?.tabs.find(t => t.id === tab)?.name) || 'the agent'}`))),
    ws: w.id,
    saveImage: data => api.call<string>('imageSave', { data, ext: 'png', ws: w.id }),
    proofShot: (turn, png) => api.call('proofShot', { ws: w.id, turn, png }),
    toPrompt: text => intoAgent(w.id, text),
    sourceGuess: words => api.call<string[]>('sourceGuess', { ws: w.id, words }).catch(() => []),
    sim: <T,>(p: ParamsOf<'sim'>) => api.call<T>('sim', p),
    setup: () => setDialog({ section: 'simulator' }),
    float: bridge?.floatSim && (device => bridge!.floatSim!(device, w.id)),
    floated: simFloated,
    unfloat: bridge?.floatSim && (device => bridge!.floatSim!(device, w.id, false)),
    menu: (e, path, dir, more) => openMenu(e, [...fileMenu(w, path, dir), ...(more ?? [])]),
    ...(hasCap(view, 'file.ops') && {
      fileOps: () => import('./fileActs').then(m => m.fileActs({ call: (method, p) => api.call(method, { ws: w.id, ...p }), fail, tabs: view!.tabs.filter(t => t.workspace === w.id), done, redo: (id, then) => void redo(w, id, then).then(() => {}, () => {}), moved: (a, b) => movedFile(w.id, a, b) })), // redo: call's toast says why
    }),
    fileItems: path => fileMenu(w, path, false, false), // its menu has View as page already (webItems)
    look: bridge?.quickLook && !w.host ? (path, storage) => (storage ? w.storage : w.path) && bridge!.quickLook!(`${storage ? w.storage : w.path}/${path}`) : undefined, // host: SSH or a codespace, no file here
    drag: bridge?.dragOut && !w.host ? (path, storage) => (root => root && bridge!.dragOut!(`${root}/${path}`, root))(storage ? w.storage : w.path) : undefined,
    web: (path, at, line) => void call<{ url: string }>('fileWeb', { ws: w.id, path, at, line }).then(r => openExternal(r.url), fail),
    page: artPage(w, 'x.html', true) ? path => setArtView({ ws: w.id, path, wt: true }) : undefined, // View as page: a changed HTML file
    undoHunk: async (path, hunk, lines, then, uncommitted) => {
      if (!(await revertOk(w, path, lines ? `${lines.length} line${lines.length === 1 ? '' : 's'}` : 'this hunk', uncommitted))) return false
      const { id } = await call<{ id: string }>('hunkUndo', { ws: w.id, path, hunk, lines, uncommitted })
      then?.()
      done(`Reverted ${lines ? `${lines.length} line${lines.length === 1 ? '' : 's'}` : '1 hunk'} in ${path.split('/').pop()}`, () => redo(w, id, then))
      return true
    },
    undoFile: async (path, then, uncommitted) => {
      if (!(await revertOk(w, path, undefined, uncommitted))) return false
      const { id } = await call<{ id: string }>('fileUndo', { ws: w.id, path, uncommitted })
      then?.()
      done(`Reverted ${path.split('/').pop()}`, () => redo(w, id, then))
      return true
    },
    redo: id => redo(w, id).then(() => {}, () => {}), // call's toast says why
    artifacts: w.storage
      ? {
          files: () => api.call<{ path: string }[]>('artifactList', { ws: w.id }).then(l => ({ files: l.map(f => f.path), changed: {} })),
          preview: path => (/\.html?$/i.test(path) && inViewer(path) ? openArt(w, path) : openFile({ ws: w.id, path, storage: true })), // an HTML page shown as a page (its Source: the preview)
          open: path => openArt(w, path),
          menu: (e, path) => openMenu(e, artMenu(w, path)),
        }
      : undefined,
  })
  // the full review's: the panel's, the workspace's agents (the focused one first), a send when its turn ends, and the
  // PR's review
  const reviewApi = (w: WorkspaceView): ReviewApi => ({
    ...panelApi(w),
    send: (tab, text) => api.call('send', { target: tab, text, whenIdle: true, steer: true }).then(() => done(`Sent the review to ${view?.tabs.find(t => t.id === tab)?.name ?? 'the agent'}`)),
    threadsAll: () => api.call<Thread[]>('prThreads', { ws: w.id, all: true }),
    talk: () => api.call<Talk[]>('prTalk', { ws: w.id }),
    say: body => api.call<{ url?: string }>('prSay', { ws: w.id, body }).then(r => toast(`Commented on PR #${w.pr?.number}`, r.url ? () => openExternal(r.url!) : undefined, 'Open', true)),
    find: q => api.call<TextFound>('fileSearch', { ws: w.id, q, word: true, case: true }),
    blame: (path, side, uncommitted) => api.call<Blame>('blame', { ws: w.id, path, side, uncommitted }),
    notesGet: () => api.call<{ notes: ReviewNote[]; at?: number }>('reviewNotesGet', { ws: w.id }),
    notesSet: notes => api.call('reviewNotesSet', { ws: w.id, notes }),
    mark: () => api.call('reviewMark', { ws: w.id }),
    ...(hasCap(view, 'second.opinion') && { opinionAreas: hasCap(view, 'opinion.areas'), opinion: (uncommitted: boolean, rest?: boolean, areas?: string[]) => api.call('secondOpinion', { ws: w.id, uncommitted, rest, areas, agent: opinionAgent(view?.presets ?? [], view?.tabs ?? [], w.id) }) }), // another agent's read-only review (Opinion.tsx)
    ...(hasCap(view, 'opinion.kept') && { opinionLast: (sent?: number[]) => api.call('opinionLast', { ws: w.id, ...(sent && { sent }) }) }), // its last one, kept (API 280)
    ...(hasCap(view, 'review.steps') && { walk: (uncommitted: boolean, o?: { again?: boolean; kept?: boolean }) => api.call<Walk | null>('reviewSteps', { ws: w.id, uncommitted, ...o }), walkOff: aiOn(settings) ? undefined : 'Laki AI is off: Settings › AI' }), // R13: Walk through
    ...(hasCap(view, 'review.finish') && { finish: { approve: prAllows(view?.projects.find(p => p.id === w.project)?.config, 'approve'), send: (o, comments) => api.call<{ url?: string; n: number; moved?: { head: string; n?: number } }>('prReview', { ws: w.id, comments, ...o }).then(r => (r.moved || toast(`Review sent on PR #${w.pr?.number}`, r.url ? () => openExternal(r.url!) : undefined, 'Open', true), r)) } }), // F264
    post: comments => api.call<{ url?: string; n: number }>('prReview', { ws: w.id, comments }).then(r => (r.url ? toast(`Posted ${r.n} comment${r.n === 1 ? '' : 's'} on PR #${w.pr?.number}`, () => openExternal(r.url!), 'Open', true) : done(`Posted ${r.n} comment${r.n === 1 ? '' : 's'} on PR #${w.pr?.number}`))),
  })
  // an artifact opened: HTML and Markdown in the app's viewer (Settings › General › Storage, unless In the browser), the
  // rest a document in its app, else shown in Finder
  const inViewer = (path: string) => settings.artifactsIn !== 'browser' && VIEWED.test(path)
  const artPage = (w: WorkspaceView, path: string, wt?: boolean) => ((wt ? w.wtKey && !w.host && base /* View as page: a local worktree, never over remote access ('') */ : w.artKey) && base !== null ? `${base}/${wt ? 'worktree' : 'artifact'}/${wt ? w.wtKey : w.artKey}/${encodeURIComponent(w.id)}/${path.split('/').map(encodeURIComponent).join('/')}` : undefined) // its own key: one workspace's
  // in the browser: an HTML one on this Mac as its file (file://, main's open-file: asked once per file, as its scripts
  // run there), else (no app bridge) the daemon's sandboxed page; anything else by main's open-path
  const inBrowser = (w: WorkspaceView, path: string) => (f => (f ? f() : /\.html?$/i.test(path) && artPage(w, path) ? void bridge?.openExternal?.(artPage(w, path)!) : void bridge?.openPath?.(`${w.storage}/${path}`)))(asFile(w, path))
  const openArt = (w: WorkspaceView, path: string) => (inViewer(path) ? setArtView({ ws: w.id, path }) : inBrowser(w, path))
  // the file itself (file://): its scripts run as a local page (main asks once per file; "Laki's viewer" there opens it in ours)
  const asFile = (w: WorkspaceView, path: string) => (bridge?.openFile && w.storage && /\.html?$/i.test(path) ? () => void bridge!.openFile!(`${w.storage}/${path}`, w.storage!).then(r => (r === 'viewer' ? setArtView({ ws: w.id, path }) : r === 'missing' && toast(`Not there: ${path}`)), fail) : undefined)
  // U190: artifacts deleted, Undo in the toast and in Recent actions; past 10 asked first. true: gone
  const rmOk = (w: WorkspaceView) => hasCap(view, 'art.rm') && !w.host && !api.answerOnly
  const rmArts = async (w: WorkspaceView, paths: string[]) => {
    if (paths.length > 10 && !(await ask(`Delete ${paths.length} artifacts?`, { text: 'Undo brings them back; else they are gone in a week.', ok: 'Delete', danger: true }))) return false
    const r = await call<{ id: string; n: number }>('artifactRm', { ws: w.id, paths }).catch(() => undefined) // its toast says why not
    if (!r) return false
    setArtView(v => (v?.ws === w.id && !v.wt && paths.includes(v.path) ? null : v))
    done(r.n === 1 ? `Deleted ${paths[0].split('/').pop()}` : `Deleted ${r.n} artifacts`, () => call('artifactBack', { ws: w.id, id: r.id }))
    return true
  }
  // an artifact's right click (Files' Artifacts, the status bar's strip and its big view): open it, Finder, the clipboard
  const artMenu = (w: WorkspaceView, path: string): MenuItem[] => {
    const full = `${w.storage}/${path}`
    return [
      ...(inViewer(path) ? [{ label: 'Open', icon: 'file', run: () => openArt(w, path) } as MenuItem] : []),
      ...(bridge?.openPath ? [{ label: inViewer(path) ? 'Open in the browser' : 'Open', icon: inViewer(path) ? 'globe' : 'file', run: () => inBrowser(w, path) } as MenuItem] : []),
      ...(bridge?.openPath ? [{ label: 'Show in Finder', icon: 'folder', run: () => revealArt(w, path) } as MenuItem, null] : []),
      ...(bridge?.copyFile ? [{ label: 'Copy', icon: 'copy', key: 'c', sub: PICTURE.test(path) ? 'The picture' : 'The file: paste it in Finder, Slack or mail', run: () => void bridge!.copyFile!(full).then(k => (k === 'missing' ? toast(`${path} is gone`) : done(k === 'image' ? 'Picture copied' : 'File copied')), fail) } as MenuItem] : []),
      ...(PLAIN.test(path) ? [{ label: 'Copy text', icon: 'copy', key: 't', run: () => void api.call<FileContent>('fileRead', { ws: w.id, path, storage: true }).then(c => (c.text === undefined ? toast(`${path} isn't text`) : c.cut ? toast(`${path} is too big to copy as text: Copy puts the file itself there`) : copy(c.text)), fail) } as MenuItem] : []),
      { label: 'Copy path', icon: 'copy', key: 'p', run: () => copy(full) },
      ...(phoneOn(view) && !w.host ? [{ label: 'Send to phone', icon: 'phone', sub: 'Wherever your pushes go, while quiet too', run: () => void sendPhone(w, full) } as MenuItem] : []),
      ...(!w.host ? [{ label: 'Add to prompt', icon: 'plus', sub: "Its path in the agent's prompt: it reads the file", run: () => void panelApi(w).toPrompt(`${full} `).catch(fail) } as MenuItem] : []),
      ...extItems('file', w, { ws: w.id, file: path, storage: true }, path), // its file actions, on the artifact
      ...(rmOk(w) && counted(path) ? [null, { label: 'Delete', icon: 'trash', key: 'd', danger: true, run: () => void rmArts(w, [path]) } as MenuItem] : []),
    ]
  }
  // U61: one of a workspace's files to your phone, as you (phoneFile.ts byUser); where it went, or why not, as a toast
  const sendPhone = (w: WorkspaceView, path: string) =>
    api.call<{ sent: string[]; name: string; note?: string; failed?: string[] }>('phoneSend', { ws: w.id, path, byUser: true }).then(
      r => done([`${r.name} sent to ${r.sent.join(' and ')}`, r.note, ...(r.failed ?? [])].filter(Boolean).join('. ')),
      fail,
    )
  // an artifact's folder in Finder ('': the storage folder): open-path would open a document in its app
  const revealArt = (w: WorkspaceView, path: string) => void bridge?.openPath?.(`${w.storage}/${path.replace(/\/?[^/]*$/, '')}`)
  return { artMenu, rmArts, rmOk, artPage, asFile, inBrowser, inViewer, openArt, panelApi, revealArt, reviewApi, sendPhone }
}
