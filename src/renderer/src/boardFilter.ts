// U72: the Board's filter (its columns, Backlog's to-dos, Map and Village alike), pure: a project picked ('' all), and
// words each found in a workspace's shown name, its branch or its project's name, any case
import { risky } from '../../shared/ask.ts'
import { type Ask, wsShown } from '../../shared/types.ts'

export type BoardFilter = { project: string; q: string }
export const boardKeep = (f: BoardFilter, w: { id: string; name?: string; project: string; branch?: string; pr?: { number: number; title?: string } }, projectName = '') =>
  (!f.project || w.project === f.project) && f.q.toLowerCase().split(/\s+/).filter(Boolean).every(x => `${wsShown(w)} ${w.branch ?? ''} ${projectName}`.toLowerCase().includes(x))
// U78: the Backlog form's project: the one its select picked, else the chip that's on, else the first
export const boardAddProject = (pick: string, fp: string, projects: readonly { id: string }[]) =>
  projects.some(p => p.id === pick) ? pick : fp && projects.some(p => p.id === fp) ? fp : (projects[0]?.id ?? '')
// an ask's choices one click may give from a card (the Board's Answer card, the map's Needs you): a plain choice menu's
// first 4; none for a multi-step one, one with a secret in it, a rule for the night's, or a risky command (open it)
export const choicesOf = (a?: Ask) => (!a?.options.length || a.steps || a.secrets?.length || a.guard || (a.what && risky(a.what)) ? [] : a.options.slice(0, 4))
