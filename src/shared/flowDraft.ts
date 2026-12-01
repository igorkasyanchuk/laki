// Save as a workflow (a finished workspace's menu): its facts as a workflow file, shaped as the Feature to PR template
// (workflows/feature-to-pr.md): an input for the task, its agent with its profile and mode, a run of the project's Done
// check scripts retried twice (its tests until they pass), Open a PR and Wait for CI when it shipped and waited, and a
// Stopped end. No new block shapes; pure (the daemon's flowDraft gathers the facts, the Workflows editor opens the text
// unsaved: it's saved by your Save only)
export type WsFacts = {
  name: string // the workspace's: the workflow's name
  prompt?: string // its first prompt: the task input's example, in the agent's words
  agent?: string // its first agent tab's profile (or agent)
  perm?: string // and permission mode
  checks?: { name: string; cmd: string }[] // the project's Done check scripts, in order (format, lint, test)
  shipped?: boolean // it opened a PR
  ci?: boolean // and its checks ran (waited for)
}

const line = (s: string) => s.replace(/\s+/g, ' ').trim()

export function flowDraft(f: WsFacts): string {
  const steps: { id: string; body: string[] }[] = []
  const checks = (f.checks ?? []).filter(c => c.cmd.trim())
  const alone = !checks.length && !f.shipped // an agent block needs a way out: a Done end then
  const after: string[] = ['build', ...(checks.length ? ['test'] : []), ...(f.shipped ? ['ship'] : []), ...(f.shipped && f.ci ? ['ci'] : []), ...(alone ? ['done'] : [])]
  const next = (id: string) => after[after.indexOf(id) + 1]
  const stops = checks.length > 0 || !!f.shipped
  steps.push({ id: 'start', body: ['input: task', 'next: build'] })
  const agent = [`agent: ${line(f.agent || 'claude')}`, ...(f.perm ? [`perm: ${line(f.perm)}`] : []), 'session: new'].join(' · ')
  steps.push({ id: 'build', body: ['name: Build', agent, '> {{task}}', ...(checks.length ? ['> Add or change tests for it, and run them.'] : []), ...(next('build') ? [`next: ${next('build')}`] : [])] })
  if (checks.length)
    steps.push({ id: 'test', body: [`name: ${checks.length === 1 ? line(checks[0].name[0].toUpperCase() + checks[0].name.slice(1)) : 'Checks'}`, `run: ${checks.map(c => line(c.cmd)).join(' && ')}`, 'retry: 2', ...(next('test') ? [`ok: ${next('test')}`] : []), 'fail: stopped'] })
  if (f.shipped) steps.push({ id: 'ship', body: ['name: Open a PR', 'action: ship', '> {{task}}', ...(next('ship') ? [`ok: ${next('ship')}`] : []), 'error: stopped'] })
  if (f.shipped && f.ci) steps.push({ id: 'ci', body: ['name: Wait for CI', 'wait: checks', 'fail: stopped'] })
  if (alone) steps.push({ id: 'done', body: ['name: Done', 'end: success'] })
  if (stops) steps.push({ id: 'stopped', body: ['name: Stopped', 'end: stopped · notify: yes', "> {{task}}: stopped. The run's log says where."] })
  const parts = [checks.length && `its checks (${checks.map(c => c.name).join(', ')}) until they pass`, f.shipped && 'a PR', f.shipped && f.ci && 'its CI'].filter(Boolean)
  const head = [
    `# ${line(f.name) || 'From a workspace'}`,
    `${line(f.agent || 'claude')} builds the task${parts.length ? `, then ${parts.join(', then ')}` : ''}. Made from a workspace's run${f.prompt ? `: "${line(f.prompt).slice(0, 120)}"` : ''}.`,
    '',
    `runs in: worktree · when done: ${f.shipped ? 'archive' : 'keep'}`,
  ]
  // laid out down a column, the Stopped end beside the last ones (as the template)
  const body = steps.flatMap((s, i) => ['', `## ${s.id}`, ...s.body, s.id === 'stopped' ? `at: 300,${70 + 90 * Math.max(1, i - 1)}` : `at: 70,${20 + 90 * i}`])
  return `${[...head, ...body].join('\n')}\n`
}
