// U182: the menu bar's Workspace menu: what the workspace you're in allows, told to main as it changes (menu.ts draws it,
// guards.ts wsMenu), and its items' clicks, sent back as browser-key's ws:<id>: each the window's own way of doing it
import { bridge, openExternal } from './api'
import { flowsOn } from '../../shared/types'
import type { AppCtx } from './appCtx'

let was = ''
export function menuTell(app: AppCtx) {
  const { ws, git, stepsOn, stepOf, settings } = app
  const label = ws && stepsOn ? stepOf(ws)?.label : undefined
  const step = label && label.length > 80 ? `${label.slice(0, 79)}…` : label // an agent's plan step may be 200: main takes 80 (menuStateOk)
  const s = { ws: !!ws, review: !!ws && !!git, ship: ws?.kind === 'worktree', archive: ws?.kind === 'worktree', bots: settings.bots === true, flows: flowsOn(settings), notes: settings.notes !== false, ...(ws?.pr && { pr: ws.pr.number }), ...(step && { step }) }
  const now = JSON.stringify(s)
  if (now !== was) (was = now), bridge?.menuState?.(s)
}
export function menuGo(app: AppCtx, id: string) {
  const { ws, stepOf, doStep, reviewGo, setDialog, archive } = app
  if (!ws) return
  const step = id === 'step' ? stepOf(ws) : undefined
  if (step) doStep(ws, step)
  else if (id === 'review') reviewGo(ws)
  else if (id === 'ship') setDialog('ship')
  else if (id === 'pr' && ws.pr) openExternal(ws.pr.url)
  else if (id === 'rename') setDialog({ renameWs: ws.id })
  else if (id === 'archive') void archive(ws)
}
