// what Settings › Extensions and the Extension page call (WidgetsApi): each extension's settings, page, folder, logs,
// its repo's sheet; computed inline in App's render (r: App's values this render), as it was in App
import { profileOn } from '../../shared/types'
import type { UiProblem } from '../../shared/widgetUi'
import type { Settings, StudioChat, View, WidgetLogLine, WidgetRuns, WidgetView } from '../../shared/types'
import type { WidgetsApi } from './Settings'
import { api, bridge } from './api'
import { ask, askText, type MenuItem } from './ui'
import { type Dialog, extKey, extOf, type Where } from './appCtx'
import { hasCap } from '../../shared/caps'
import type { Call } from '../../shared/api'
import type { Dispatch, SetStateAction } from 'react'

export type ExtCfgIn = {
  call: Call
  copy: (text: string) => Promise<void>
  dialog: Dialog
  done: (text: string, undo?: () => void) => void
  editLayout: (on: boolean) => void
  openInItems: (where?: Where) => MenuItem[]
  openMenu: (e: React.MouseEvent | DOMRect, items: MenuItem[], align?: 'left' | 'right') => void
  repoSheet: (w: WidgetView) => Promise<string | undefined>
  setDialog: Dispatch<SetStateAction<Dialog>>
  setStudioChats: Dispatch<SetStateAction<StudioChat[]>>
  settings: Settings
  studioChats: StudioChat[]
  studioOn: boolean
  toast: (text: string, undo?: () => void, label?: string, ok?: boolean, err?: boolean, ms?: number) => void
  view: View | null
}

export function extCfgOf(r: ExtCfgIn) {
  const { call, copy, dialog, done, editLayout, openInItems, openMenu, repoSheet, setDialog, setStudioChats, settings, studioChats, studioOn, toast, view } = r
  const oops = (e: unknown) => toast(String((e as Error)?.message ?? e), undefined, undefined, false, true)
  // Settings › Extensions' and the Extension page's: each one's settings, page, folder, logs
  const extCfg: WidgetsApi = {
    editLayout: hasCap(view, 'widget.order') ? () => editLayout(true) : undefined,
    ...(hasCap(view, 'widget.store') && { history: (id: string, ws?: string, clear?: true) => call<{ points?: { at: number; [field: string]: number | string }[]; keep?: number }>('widgetStore', { id, op: clear ? 'historyClear' : 'history', ws }), storeAll: (id: string, ws?: string) => call<{ values: Record<string, unknown>; bytes: number; max: number }>('widgetStore', { id, op: 'all', ws }), storeDel: (id: string, key: string, ws?: string) => call('widgetStore', { id, op: 'delete', key, ws }) }),
    list: view?.widgets ?? [],
    projects: view?.projects.filter(p => !p.kind).map(p => ({ id: p.id, name: p.name })),
    ungated: view?.tabs.filter(t => t.ungated).length,
    gateRestart: () => call<{ restarted: number; left: number }>('gateRestart', {}).then(r => (r.left && toast(`${r.left} still at work or asking: restart once idle`), r)),
    home: view?.widgetHome,
    // turned on with a setting it needs still empty: its page, at that field; a repo's (.laki/extensions) shows what
    // it runs first (repoSheet), on only for the files shown
    set: async (id, o) => {
      const rw = view?.widgets?.find(x => x.id === id)
      if (o.on && !o.seen && (rw?.project || rw?.agentDev || rw?.origin)) {
        const seen = await repoSheet(rw)
        if (!seen) return
        o = { ...o, seen }
      }
      const r = await call<WidgetView>('widgetSet', { id, ...o })
      if (o.on && r?.missing?.length) setDialog((e => (e?.extension === id ? { extension: id, back: e.back, key: extKey(e), edit: r.missing![0] } : { extension: id, back: dialog, edit: r.missing![0] }))(extOf(dialog))) // its page already: kept (key), not drawn again
      return r
    },
    desk: settings.desk !== false,
    nowhere: hasCap(view, 'widget.none'),
    mayMute: hasCap(view, 'widget.say'),
    agents: (view?.presets ?? []).filter(p => profileOn(view?.settings, p) && (p.agent === 'claude' || p.agent === 'codex')).map(p => ({ name: p.name, agent: p.agent })),
    agent: settings.widgetAgent,
    run: (id, ws, over) => call('widgetRun', { id, ws, ...(over && { over }) }),
    stop: id => call('resourceStop', { key: `agent:${id}` }),
    // asked first, then the trash: Undo puts it back
    rm: bridge && (async id => {
      const name = view?.widgets?.find(w => w.id === id)?.name ?? id
      if (!(await ask(`Delete ${name}?`, { text: 'Its folder, settings and data go to the trash, and it stops running. Undo brings it back.', ok: 'Delete', danger: true }))) return
      const r = await call<{ trash: string }>('widgetRm', { id })
      if (r) done(`Deleted ${name}`, () => call('widgetRestore', { trash: r.trash }))
    }),
    // Laki AI's extension chats where you left off: the ones with nothing made yet, and the one at work
    chats: studioOn ? studioChats.filter(c => c.busy || !view?.widgets?.some(w => w.id === c.id)) : [],
    chatRm: async id => {
      if (!(await ask('Delete this session?', { text: 'Its chat with Laki AI goes; nothing was saved of the extension yet.', ok: 'Delete', danger: true }))) return
      await call('studioChatRm', { id })
      setStudioChats(cs => cs.filter(c => c.id !== id))
    },
    reload: () => call('widgetReload'),
    page: id => setDialog({ extension: id, back: dialog }),
    remix: bridge && ((id: string) => api.call<{ id: string }>('widgetRemix', { id }).then(r => setDialog({ extension: r.id, back: dialog }), e => toast(String(e?.message ?? e), undefined, undefined, false, true))), // a copy to change, on its page
    // F300: somebody's: its page, then what it runs, as its Turn on shows it
    install: bridge && (async () => {
      const source = (await askText('Install an extension', { text: 'owner/repo on GitHub, an https Git URL (either with #tag and :folder), or the path of a bundle (x.laki-ext.tgz). It stays off until you have seen what it runs.', placeholder: 'owner/repo#v1.2:folder', ok: 'Install' }))?.trim()
      if (!source) return
      const r = await api.call<{ id: string; widget: WidgetView }>('widgetInstall', { source }).catch(oops)
      if (!r) return
      setDialog({ extension: r.id, back: dialog })
      const seen = await repoSheet(r.widget)
      if (seen) await extCfg.set(r.id, { on: true, seen }).catch(oops)
    }),
    update: bridge && (async id => {
      const r = await api.call<{ updated: boolean; off?: boolean }>('widgetUpdate', { id }).catch(oops)
      if (r) done(!r.updated ? 'Up to date' : r.off ? 'Updated: off until you look at what changed' : 'Updated')
    }),
    share: bridge && (async id => {
      const r = await api.call<{ path: string }>('widgetExport', { id }).catch(oops)
      if (r) done(`Exported to ${r.path}`)
    }),
    undo: bridge && ((id, after) => api.call('widgetUndo', { id, after })),
    tryOnce: (id, ws) => api.call<{ ok: boolean; error?: string }>('widgetRun', { id, once: true, ws }),
    folder: (id, e) => {
      const w = view?.widgets?.find(x => x.id === id)
      openMenu(e, [{ head: 'Open in' }, ...openInItems({ widget: id }), null, { label: 'Copy path', icon: 'copy', key: 'c', run: () => w && copy(w.dir) }])
    },
    allLogs: settings.widgetLogs === true,
    hours: settings.widgetHours,
    logs: id => setDialog({ extension: id, back: extOf(dialog)?.extension === id ? extOf(dialog)!.back : dialog, tab: 'logs' }),
    log: {
      read: (id, o) => api.call<{ on: boolean; lines: WidgetLogLine[]; next: number }>('widgetLogs', { id, ...o }),
      clear: id => api.call('widgetLogClear', { id }),
      reveal: id => void call('openIn', { widget: id, log: true, app: 'finder' }),
    },
    kit: icons => setDialog({ uikit: true, icons, back: dialog }),
    runs: (id, ws) => api.call<WidgetRuns>('widgetRuns', { id, data: true, ws }),
    mock: bridge && ((id, o) => call('widgetMock', { id, ...o })),
    files: id => api.call<{ files: Record<string, string> }>('widgetFiles', { id }).then(r => r.files),
    save: bridge && ((id, path, text, was, force) => api.call('widgetFileSave', { id, path, text, was, force })),
    make: bridge && (kind => api.call<{ id: string }>('widgetNew', { kind, name: kind === 'pullmain' ? 'Pull main' : `My ${kind === 'onefile' ? 'script' : kind}` }).then(r => setDialog({ extension: r.id, back: dialog === 'starters' ? null : dialog }), e => toast(String(e?.message ?? e), undefined, undefined, false, true))), // ⌘K's picker: its page, then nothing behind it
    check: bridge && ((id, run, ws) => api.call<{ problems: UiProblem[] }>('widgetCheck', { id, run, ws })),
    revoke: (id, action, ws) => api.call('widgetGrantRm', { id, action, ws }),
    wsName: ws => (ws.startsWith('project:') ? `project ${view?.projects.find(p => `project:${p.id}` === ws)?.name ?? ws.slice(8)}` : ws ? (view?.workspaces.find(w => w.id === ws)?.name ?? ws) : 'no workspace'),
  }
  return { extCfg } as const
}
