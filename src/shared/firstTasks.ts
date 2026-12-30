// U343: a project's first New workspace page: three safe tasks to start with. A click fills the box, never sends
import type { View } from './types.ts'

export const FIRST_TASKS = [
  { label: 'Explain this project', text: 'Explain this codebase to me: its parts, how to run it and its tests. Change nothing.' },
  { label: 'Fix one small thing', text: 'Find one small bug, typo or outdated line in this project, fix it and tell me what you changed.' },
  { label: 'Add one test', text: 'Find a file with no tests, add one small test for it and run the tests.' },
]
// a git project nobody has made a workspace in yet (an archived one counts: you know how then), and an empty box
export const showFirstTasks = (view: { projects: Pick<View['projects'][number], 'id' | 'git' | 'kind'>[]; workspaces: Pick<View['workspaces'][number], 'project'>[] }, project: string | undefined, prompt = '') =>
  !prompt.trim() && !!view.projects.find(p => p.id === project && p.git !== false && !p.kind) && !view.workspaces.some(w => w.project === project)
