// The window's routes in (E3, out of App.tsx): laki:// links, folders dropped on the window or the Dock, and Settings ›
// Appearance › Background image as a blob URL
import { type Dispatch, type MutableRefObject, type SetStateAction, useEffect, useState } from 'react'
import { botsOn, flowsOn, type Project, specsOn, type TabView, type View } from '../../shared/types'
import { api, bridge } from './api'
import { type Dialog, wsName } from './appCtx'
import { parseLink } from './links'
import type { NewWsParams } from './panels'
import { isSection } from './settingsBase'
import { addProject } from './addProject'
import { load } from './ui'
import { usageAsk } from './Usage'

export type Onboard = { done: string[]; seen?: boolean; off?: boolean }
export type LinkTo = {
  toast: (text: string) => void
  setDialog: Dispatch<SetStateAction<Dialog>>
  selectTab: (t: TabView) => void
  setWsId: (id: string) => void
  setNewFor: (id?: string) => void
  setNewInit: (o: Partial<NewWsParams> & { linked?: boolean }) => void
  setOnboard: Dispatch<SetStateAction<Onboard>>
  desk: boolean // Settings › General › Pages' My Desk
}
// a link's workspace: by id, else by name (a model may write the name): a live one first
export const linkedWs = (view: View | null | undefined, ref: string) =>
  view?.workspaces.find(w => w.id === ref) ?? [...(view?.workspaces ?? [])].sort((a, b) => +!!a.archived - +!!b.archived).find(w => (w.name || w.id) === ref || wsName(w) === ref) // its own name (MCP's) or the one shown

// laki:// links select and fill in; nothing starts from one
export function routeLink(link: string, view: View, o: LinkTo) {
  const { toast, setDialog, selectTab, setWsId, setNewFor, setNewInit, setOnboard } = o
  const l = parseLink(link)
  const proj = (id?: string) => view.projects.find(p => p.id === id || p.name === id)?.id
  if (l?.to === 'ws') {
    const w = linkedWs(view, l.ws)
    const t = view.tabs.find(t => t.id === l.tab && t.workspace === w?.id)
    if (!w) toast(`No workspace ${l.ws}`)
    else if (w.archived) toast(`${wsName(w)} is archived`)
    else {
      setDialog(null)
      t ? selectTab(t) : setWsId(w.id)
      // its file: the daemon checks it sits in this workspace (realpath), then the window opens it (App's 'ui' file)
      if (l.file) api.call('fileShow', { ws: w.id, path: l.file, line: l.line }).catch((e: Error) => toast(e.message))
    }
  } else if (l?.to === 'new') {
    if (!view.projects.length) return toast('Add a project first (⌘O)')
    if (l.project && !proj(l.project)) toast(`No project ${l.project}: pick one`)
    setNewFor(proj(l.project))
    setNewInit({ prompt: l.prompt, name: l.name, ...(l.fromLink && { linked: true }) })
    setDialog('new')
  } else if (l?.to === 'schedules') setDialog({ schedules: proj(l.project) ?? '', ...(l.edit && { edit: l.edit }) })
  else if (l?.to === 'settings') setDialog(l.section && isSection(l.section) ? { section: l.section, ...(l.spot && { spot: l.spot }) } : 'settings')
  else if (l?.to === 'studio') setDialog({ extension: l.id, back: { section: 'widgets' } })
  else if (l?.to === 'extension') view.widgets?.some(w => w.id === l.id) ? setDialog({ extension: l.id, back: { section: 'widgets' }, ...(l.inspect && { tab: 'data' as const }) }) : toast(`No extension ${l.id}`)
  else if (l?.to === 'help') setDialog('help')
  else if (l?.to === 'board') setDialog('board')
  else if (l?.to === 'watch') setDialog('watch')
  else if (l?.to === 'achievements') setDialog('achievements')
  else if (l?.to === 'ai') setDialog('ai')
  else if (l?.to === 'bots') botsOn(view.settings) ? setDialog({ bots: l.id ?? '', ...(l.thread && { thread: l.thread }), ...(l.tab && { tab: l.tab }) }) : toast('Bots are off: Settings › General › Pages')
  else if (l?.to === 'about') setDialog('about')
  else if (l?.to === 'onboard') (setOnboard(o => ({ ...o, off: false })), setDialog('onboard'))
  else if (l?.to === 'desk') o.desk ? setDialog('desk') : toast('My Desk is off: Settings › General › Pages')
  else if (l?.to === 'glance') view.glance ? setDialog('glance') : toast('Glance is off: Settings › General › Pages')
  else if (l?.to === 'uikit') setDialog({ uikit: true, ...(l.icons && { icons: true }), ...(l.can && { can: true }) })
  else if (l?.to === 'starters') setDialog('starters')
  else if (l?.to === 'toolbar') setDialog('toolbar')
  else if (l?.to === 'usage') ((usageAsk.range = l.range), setDialog('usage')) // U90: ?range=today
  else if (l?.to === 'specs') specsOn(view.settings) ? setDialog({ specs: proj(l.project) ?? l.project, kind: l.kind, slug: l.slug }) : toast('Specs are off: Settings › General › Pages')
  else if (l?.to === 'flows') flowsOn(view.settings) ? setDialog({ workflows: '' }) : toast('Workflows are off: Settings › General › Pages')
  else if (l?.to === 'notes') view.settings?.notes !== false ? setDialog({ note: '' }) : toast('Notes are off: Settings › General › Pages')
  else if (l?.to === 'workflows') (w => setDialog(l.open ? { workflows: '', run: l.open } : l.run ? { workflows: '', start: { ...w, at: Date.now() } } : { workflows: '', wf: w }))({ id: l.id, source: l.source, ...(l.project && { project: l.project }) })
  else toast(`Laki can't open ${link.slice(0, 80)}`)
}

// a folder dropped on the window becomes a project (git or not), then a new workspace in it
export function useFolderDrop(o: { call: <T>(m: 'projectAdd', p: { path: string; ask?: true }) => Promise<T>; fail: (e: Error) => void; setDropping: (on: boolean) => void; setNewFor: (id: string) => void; setDialog: Dispatch<SetStateAction<Dialog>>; setLink: (l: string) => void; viewRef: MutableRefObject<View | null> }) {
  const { call, fail, setDropping, setNewFor, setDialog, setLink, viewRef } = o
  useEffect(() => {
    const files = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
    // a drop target inside (the prompt's images) prevents the default: not a folder for us then
    const over = (e: DragEvent) => {
      if (!files(e)) return
      setDropping(!e.defaultPrevented)
      e.preventDefault()
    }
    const leave = (e: DragEvent) => !e.relatedTarget && setDropping(false)
    const drop = async (e: DragEvent) => {
      setDropping(false)
      if (!files(e) || e.defaultPrevented) return
      e.preventDefault()
      if (!bridge?.pathOf) return fail(new Error('Drop folders on the app window'))
      void addFolders([...e.dataTransfer!.files].map(f => bridge!.pathOf!(f)))
    }
    // each a project (one already: that one), then the new-workspace page for the last; a drop on the window or the Dock icon
    const addFolders = async (paths: string[]) => {
      let last: Project | null = null
      for (const path of paths) last = (await addProject(call, path).catch(() => null)) ?? last // call says why
      if (last) {
        setNewFor(last.id)
        setDialog('new')
      }
    }
    // the Dock's (a recent project, a folder opened with Laki): a project you have goes to its workspace open last (else its first;
    // none: New workspace for it), as its laki:// link; another is added, as a drop on the window is
    const openFolders = (paths: string[]) => {
      const v = viewRef.current
      const known = (path: string) => v?.projects.find(p => !p.host && p.path.replace(/\/+$/, '') === path.replace(/\/+$/, ''))
      const last = paths.map(known).findLast(Boolean)
      const rest = paths.filter(p => !known(p))
      if (rest.length) return void addFolders(rest)
      if (!last) return
      const live = v?.workspaces.filter(x => x.project === last.id && !x.archived) ?? []
      const w = live.find(x => x.id === load<string | null>('laki.ws', null)) ?? live[0] // the one open last, else its first
      setLink(w ? `laki://ws/${encodeURIComponent(w.id)}` : `laki://new?project=${encodeURIComponent(last.id)}`)
    }
    const unFolders = bridge?.onFolders?.(openFolders)
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
      unFolders?.()
    }
  }, [call])
}

// Settings › Appearance › Background image: the daemon's file as a blob URL here (a short one in the theme's CSS)
export function useBgUrl(bgFile: string | undefined) {
  const [bgUrl, setBgUrl] = useState('')
  useEffect(() => {
    let url = ''
    let live = true // a late answer, after the file changed or went: dropped
    if (bgFile)
      void api.call<string | null>('bgGet').then(
        d => {
          if (!d || !live) return
          const [head, b64] = d.split(',')
          const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0))
          setBgUrl((url = URL.createObjectURL(new Blob([bytes], { type: head.slice(5, head.indexOf(';')) }))))
        },
        () => {},
      )
    else setBgUrl('')
    return () => void ((live = false), url && URL.revokeObjectURL(url))
  }, [bgFile])
  return bgUrl
}
