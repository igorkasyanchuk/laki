// Run ▾ (the toolbar's, a sidebar row's Run ›): the run script (Run, Restart, Stop), the project's scripts (test, lint,
// format, deploy: a tab each), its actions (saved prompts and commands, Settings' and the project's). Computed inline in
// App's render (r: App's values this render)
import type { RunScript, TabView, View, WorkspaceView } from '../../shared/types'
import { stamp } from '../../shared/stamp'
import { sentWords } from '../../shared/queueText'
import { api } from './api'
import { type AppBase, SCRIPT_ICONS } from './appCtx'
import { actionMenu } from './SidePanel'
import { actionsFor, type RunAction } from './text'
import type { MenuItem } from './ui'

const SCRIPT_LABELS: Record<RunScript, string> = { test: 'Test', lint: 'Lint', format: 'Format', deploy: 'Deploy…' }

export type RunMenuIn = Pick<AppBase, 'call' | 'openPort' | 'goTab' | 'setDialog' | 'settings' | 'toast'> & {
  ask: typeof import('./ui').ask
  runDev: (ws: string) => Promise<unknown> // App's: its port held by something else asks first (F87)
  tab: TabView | undefined // the focused tab
  view: View | null
  ws: WorkspaceView | null | undefined // the shown workspace
}

export function runMenuOf(r: RunMenuIn) {
  const { ask, call, openPort, goTab, runDev, setDialog, settings, tab, toast, view, ws } = r
  // a RUN_SCRIPTS one (Run ▾, ⌘K): its tab, the last one's replaced; deploy once you say so
  const runScript = async (w: WorkspaceView, k: RunScript) => {
    if (k === 'deploy' && !(await ask(`Deploy ${w.name ?? w.id}?`, { text: "Runs the project's deploy script in a deploy tab.", ok: 'Deploy' }))) return
    call<TabView>('run', { ws: w.id, script: k }).then(goTab, () => {})
  }
  // an action from Run ▾: a prompt to its agent's tab (queued while it works), a command to a shell (a new one if none)
  const runAction = async (w: WorkspaceView, a: RunAction, tab?: string) => {
    // a new tab goes in whole: the view doesn't have it yet. Any workspace's (a sidebar row's Run ›): not byId, the shown one's
    const t = tab ? view?.tabs.find(x => x.id === tab) : await call<TabView>('tabNew', { ws: w.id, preset: 'shell' }).catch(() => null)
    if (!t) return
    goTab(t)
    const r = await call<{ queued?: number }>('send', { target: t.id, text: stamp(a.text, Date.now()), whenIdle: a.target !== 'shell', ...(a.target !== 'shell' && { steer: true }), vars: true }).catch(() => null) // its {{HH:mm}}-style dates: now's; its {{branch}}…: the daemon's
    if (r?.queued) toast(`${a.name}: ${sentWords(r, t.name)}`)
  }
  // Run ▾'s actions for a workspace (the sidebar's right click: any workspace's, its own tabs and project)
  const actionItems = (w: WorkspaceView): MenuItem[] => {
    const live = (view?.tabs ?? []).filter(t => t.workspace === w.id && t.status !== 'exited').map(t => ({ id: t.id, agent: t.kind === 'agent' ? t.preset : undefined, shell: t.kind === 'shell', busy: t.status !== 'idle' || !!t.runs }))
    const cfg = view?.projects.find(p => p.id === w.project)?.config
    return actionMenu(actionsFor(settings.actions, cfg?.actions, live, w.id === ws?.id ? tab?.id : undefined), id => view?.tabs.find(t => t.id === id)?.name, (a, t) => runAction(w, a, t))
  }
  // Run ▾: the toolbar's, and a sidebar row's right click (Run ›) for any workspace
  const runMenu = (w: WorkspaceView | null | undefined = ws): MenuItem[] => {
    if (!w) return []
    const dev = view?.tabs.find(t => t.workspace === w.id && t.kind === 'dev')
    const p = view?.projects.find(x => x.id === w.project)
    const edit = () => p && setDialog({ settings: p.id, script: 'run', spot: 'Scripts' }) // opened at its Scripts, lit
    return [
      { label: dev ? 'Restart' : 'Run', icon: 'run', key: 'r', tip: w.run ? `Runs the project's run script in its own tab, $PORT set to ${w.port}${dev ? ': stopped first' : ''}` : 'No run script yet: set one in the project\'s settings', run: () => (w.run ? runDev(w.id).then(undefined, () => {}) /* call's toast says why */ : edit()) },
      ...(dev && dev.status !== 'exited' ? [{ label: 'Stop', icon: 'stop', key: 's', tip: 'Sends ⌃C to the run tab', run: () => api.send('input', { tab: dev.id, data: '\x03' }) } as MenuItem] : []),
      ...(dev ? [{ label: 'Show the run tab', icon: 'terminal', key: 't', tip: 'Brings the run script\'s tab to the front', run: () => goTab(dev.id) } as MenuItem] : []),
      ...(w.scripts ?? []).map((k): MenuItem => ({ label: SCRIPT_LABELS[k], icon: SCRIPT_ICONS[k], tip: `Runs the project's ${k} script in a tab of its own`, run: () => runScript(w, k) })),
      ...(w.noSetup && p?.hasSetup ? [{ label: 'Run the setup script', icon: 'terminal', sub: 'Made without it', tip: 'Runs the project\'s setup script here, as a new workspace would have',  run: () => call<TabView>('run', { ws: w.id, script: 'setup' }).then(goTab, () => {}) } as MenuItem] : []), // its tab; the item goes
      { label: `Open localhost:${w.port}`, icon: 'link', key: 'o', tip: `Opens this workspace's port (its $PORT) in your browser`, run: () => openPort(w.port) },
      ...actionItems(w),
      null,
      { label: w.run || w.scripts?.length ? 'Edit scripts…' : 'Set a run script…', icon: 'pencil', key: 'e', tip: 'Opens the project\'s settings at Scripts: setup, run, teardown, test, lint, format, deploy', run: edit },
      ...(p && !p.kind ? [{ label: 'Edit actions…', icon: 'pencil', tip: 'Opens the project\'s settings at Actions: saved prompts for an agent and commands for a shell, listed in this menu', run: () => setDialog({ settings: p.id, spot: 'Actions' }) } as MenuItem] : []),
    ]
  }
  return { runMenu, runScript }
}
