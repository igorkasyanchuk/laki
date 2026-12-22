// Names from prompts, out of core.ts (test/docs.test.ts CORE_MAX): an untitled workspace's and an agent tab's from its
// first prompt (titleFrom), and #7's: a workspace started from a screenshot and a few words ("fix this") has a stand-in
// name and branch (picName) till its agent, told so at its start (PIC_NOTE, agentCmd.ts), names it from what the
// picture shows (laki rename .); then its branch takes that name too (picBranch, from core's wsSet). A picture's path
// is never part of a name (noPics: makeWs, titleFrom). In core's cycle: nothing here reads another module's binding as
// it loads
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import type { Tab, Workspace } from '../shared/types.ts'
import { taskTitle } from '../shared/types.ts'
import { typedOf } from '../shared/promptHistory.ts'
import { branchPrefix, changed, firstLine, freeName, git, hasRef, save, slug, state, wsLog } from './core.ts'
import { moveBranch } from './pr.ts'

// a picture's path in a prompt (the prompt box puts each pasted one on a line of its own, quoted when it has a space)
const PIC = /(^|\s)(?:"(?:~|\/)[^\n"]*\.(?:png|jpe?g|gif|webp)"|(?:~|\/)\S*\.(?:png|jpe?g|gif|webp))(?=\s|$)/gi
export const noPics = (s: string) => s.replace(PIC, '$1').trim()
// pictures and 3 words at most of its own: named by its agent from what they show. A picture: one on this Mac (what the
// prompt box attached), not a path typed in the words (update /public/logo.png)
const picsIn = (s: string) => [...s.matchAll(PIC)].map(m => m[0].trim().replace(/^"|"$/g, '').replace(/^~(?=\/)/, homedir()))
export const picShort = (s = '') => picsIn(s).some(f => existsSync(f)) && noPics(s).split(/\s+/).filter(Boolean).length <= 3

export const PIC_NOTE = `This workspace was started from pictures and a few words, so its name and branch are stand-ins. Once you have looked at the pictures, name it after what they show, in 2 to 5 words a person would say, first thing: \`laki rename . "<the name>"\` (its branch takes the name too).`

// named by its agent: its branch, Laki's made one still called after the few words typed, takes the name too (git
// branch -m), while nothing of it is pushed and it has no PR. A branch of that name already there: it stays as it was
export async function picBranch(w: Workspace, name: string) {
  const proj = state.projects.find(p => p.id === w.project)
  const was = w.branch
  const b = `${branchPrefix(proj)}${slug(name)}`
  if (!proj || w.kind !== 'worktree' || !w.madeBranch || w.prUrl || w.host || !slug(name) || b === was || was !== `${branchPrefix(proj)}${w.id}`) return
  if ((await git(w, 'rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}').then(Boolean, () => false)) || (await git(w, 'for-each-ref', '--count=1', '--format=%(refname)', `refs/remotes/*/${was}`).catch(() => 'x')) || (await hasRef(proj, `refs/heads/${b}`))) return // pushed (with an upstream or without), or the name taken
  const ok = await git(w, 'branch', '-m', was, b).then(() => true, e => (wsLog(w, `branch not renamed to ${b}: ${firstLine(e)}`), false))
  if (!ok || w.branch !== was) return
  moveBranch(w, b) // as a branch's move is followed (pr.ts): its next PR scan asks for this one
  if (w.turnBranch === was) w.turnBranch = b
  wsLog(w, `branch ${was} renamed ${b}, after what its pictures show`)
  save()
  changed()
}

// a workspace still called what Laki made up, never named or renamed (a rename sets untitled false): one made with no
// name or prompt (untitled), or a folder's own from before (its project's id; not Terminals' or Browsers'). Its agent's
// first prompt names it (titleFrom)
function untitled(w: Workspace) {
  if (w.name || w.untitled === false) return false
  return !!w.untitled || (w.kind === 'local' && state.projects.some(p => p.id === w.id && p.id === w.project && !p.kind))
}

// an agent tab still named as it started ("claude 2") takes its first prompt's words: "claude: fix the login"; in an
// untitled workspace the prompt names the workspace instead (a host's tabs never: its running hook sends no payload)
export function titleFrom(tab: Tab, prompt: unknown) {
  if (tab.titled || tab.kind !== 'agent' || typeof prompt !== 'string') return
  const task = taskTitle(noPics(typedOf(prompt))) // #7: a picture's path names nothing, nor a reply's quote
  if (!task || /^\/\S*$/.test(task)) return // a bare /command (/clear, /model) says nothing of the task
  const ws = state.workspaces.find(w => w.id === tab.workspace)
  if (ws && untitled(ws)) return void ((ws.name = task), (ws.untitled = undefined), (tab.titled = true), save()) // the tab keeps its agent's name, as a workspace's first agent does
  const agent = tab.profile ?? tab.preset ?? ''
  if (!new RegExp(`^${agent.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( \\d+)?$`).test(tab.name)) return // renamed before titles were kept
  tab.name = freeName(tab.workspace, `${agent}: ${task}`, tab.id)
  tab.titled = true
  save()
}
