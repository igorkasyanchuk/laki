// U72: the Board's filter and Bird view's (U159) (its columns, Backlog's to-dos, Map and Village alike), pure: a project picked ('' all), and
// words each found in a workspace's shown name, its branch or its project's name, any case
import { risky } from '../../shared/ask.ts'
import { type Ask, wsShown } from '../../shared/types.ts'

export type BoardFilter = { project: string; q: string }
export const boardKeep = (f: BoardFilter, w: { id: string; name?: string; project: string; branch?: string; pr?: { number: number; title?: string } }, projectName = '', tab = '' /* U159: a session's, Bird view's */) =>
  (!f.project || w.project === f.project) && f.q.toLowerCase().split(/\s+/).filter(Boolean).every(x => `${wsShown(w)} ${w.branch ?? ''} ${projectName} ${tab}`.toLowerCase().includes(x))
// U78: the Backlog form's project: the one its select picked, else the chip that's on, else the first
export const boardAddProject = (pick: string, fp: string, projects: readonly { id: string }[]) =>
  projects.some(p => p.id === pick) ? pick : fp && projects.some(p => p.id === fp) ? fp : (projects[0]?.id ?? '')
// an ask's choices one click may give from a card (the Board's Answer card, the map's Needs you): a plain choice menu's
// first 4; none for a multi-step one, one with a secret in it, a rule for the night's, or a risky command (open it)
export const choicesOf = (a?: Ask) => (!a?.options.length || a.steps || a.secrets?.length || a.guard || (a.what && risky(a.what)) ? [] : a.options.slice(0, 4))
// U93: a choice's text on a card: its number, then its first 40 characters; whole (wrapped: whole true) where another
// shown one starts with the same 40, so no two read the same
export const CHOICE_CUT = 40
export const choiceTexts = (os: readonly { n: number; label: string }[]) =>
  os.map(o => {
    const cut = (l: string) => l.slice(0, CHOICE_CUT)
    const whole = o.label.length > CHOICE_CUT && os.some(x => x !== o && cut(x.label) === cut(o.label))
    return { text: `${o.n}. ${whole || o.label.length <= CHOICE_CUT ? o.label : `${cut(o.label)}…`}`, whole }
  })
