// Events' samples (flowEvent's, workflow.ts): a workflow tried on an event nothing sent yet
// each event's fields as core sends them, on a made-up PR and workspace (flowEvent's sample; the workspace picked on
// Run's sheet replaces its ws)
const SAMPLE_PR = { number: 412, url: 'https://github.com/acme/web/pull/412', title: 'Fix the login redirect', draft: false }
const SAMPLE_EVENTS: Record<string, Record<string, unknown>> = {
  'turn.start': { prompt: 'Fix the login redirect: it drops the page you were on.' },
  'turn.done': { last: 'Done: the redirect goes back to the page you were on; tests pass.', seconds: 95 },
  'turn.failed': { error: 'API Error: 500', limit: false },
  'turn.long': { minutes: 130 },
  'script.done': { script: 'test', code: 1, secs: 128 },
  'turn.waiting': { question: 'Claude needs your permission to use Bash', options: ['Yes', 'Yes, and don’t ask again', 'No'] },
  'pr.opened': { pr: SAMPLE_PR },
  'pr.checks.failed': { pr: SAMPLE_PR, failing: [{ name: 'test', url: 'https://github.com/acme/web/actions/runs/1/job/2' }] },
  'pr.checks.passed': { pr: SAMPLE_PR },
  'pr.review': { pr: SAMPLE_PR, approved: ['octocat'], changes: [] },
  'pr.merged': { pr: SAMPLE_PR },
  'pr.closed': { pr: SAMPLE_PR },
  'workspace.new': { prompt: 'Fix the login redirect', agent: 'claude' },
  'schedule.ran': { task: { id: 'sample', name: 'Nightly dependency bumps' }, ok: true },
  'schedule.done': { task: { id: 'sample', name: 'Nightly dependency bumps' }, state: 'done', said: 'Bumped 4 packages; tests pass.', pr: { number: 63, url: 'https://github.com/acme/shop/pull/63' } },
  'ship.done': { ok: true, exit: 0, pr: { url: SAMPLE_PR.url, number: SAMPLE_PR.number } },
  'flow.ended': { run: 'sample', workflow: { id: 'fix-ci', name: 'Fix CI' }, status: 'done', why: '' },
  'limit.hit': { agent: 'claude', until: 0 },
  'tab.new': { kind: 'agent' },
  'port.open': { port: 5173, command: 'node vite' },
  'artifact.new': { path: 'reports/totals.pdf', kind: 'pdf' },
  'suggest.new': { id: 'a1b2c3', title: 'Fix the flaky checkout test', why: 'It failed twice today', prompt: 'Make test/checkout reliable' },
  'bot.done': { bot: { id: 'sample', name: 'Coordinator' }, text: 'Done: both PRs are reviewed, #64 is ready to merge.', workspaces: ['fix-login'] },
  'bot.asks': { bot: { id: 'sample', name: 'Coordinator' }, text: 'Merge #64 today or wait for the release?', options: ['Today', 'Wait'] },
  'bot.task.done': { bot: { id: 'sample', name: 'Coordinator' }, task: { id: 'a1b2', text: 'Review the open PRs' }, by: 'bot' },
  'gate.held': { gate: 'ship', widget: 'sample', why: 'the changelog has no line for it' },
  'issue.labeled': { project: { id: 'web', name: 'web' }, number: 128, title: 'The cart total rounds wrong', url: 'https://github.com/acme/web/issues/128', label: 'laki', by: 'octocat', body: 'Adding two items at $0.10 shows $0.30.' },
  'pr.labeled': { project: { id: 'web', name: 'web' }, number: 64, title: 'Faster cart', url: 'https://github.com/acme/web/pull/64', label: 'laki-review', by: 'octocat' },
  'pr.unlabeled': { project: { id: 'web', name: 'web' }, number: 64, title: 'Faster cart', url: 'https://github.com/acme/web/pull/64', label: 'laki-review', by: 'octocat' },
  'pr.review_requested': { project: { id: 'web', name: 'web' }, number: 64, title: 'Faster cart', url: 'https://github.com/acme/web/pull/64', reviewer: 'you', me: true, by: 'octocat' },
  'base.failed': { project: { id: 'web', name: 'web' }, base: { branch: 'main', sha: '9b1e0c4', check: 'CI', title: 'Faster cart (#64)', url: 'https://github.com/acme/web/actions/runs/7', pr: 64, log: 'test/cart.test.ts: expected 10.00, got 9.99' } },
  'base.fixed': { project: { id: 'web', name: 'web' }, base: { branch: 'main', sha: '4d2a7f1', check: 'CI', title: 'Round the cart total (#65)', url: 'https://github.com/acme/web/actions/runs/8', pr: 65 } },
  'pr.new_commits': { project: { id: 'web', name: 'web' }, number: 64, title: 'Faster cart', url: 'https://github.com/acme/web/pull/64', branch: 'faster-cart', sha: '3f2c1a9', by: 'octocat' },
  webhook: { name: 'deploys', event: 'deployment_status', body: { deployment_status: { state: 'failure' } } },
}
const SAMPLE_TAB = ['turn.start', 'turn.done', 'turn.failed', 'turn.long', 'turn.waiting', 'script.done', 'limit.hit', 'tab.new'] // a tab's events: event.tab too
export function sampleOf(name: string): Record<string, unknown> {
  const ws = { id: 'sample', name: 'fix-login', project: 'web', branch: 'fix-login', pr: SAMPLE_PR.url }
  return { event: name, at: Date.now(), ws, ...(SAMPLE_TAB.includes(name) && { tab: { id: 'sample', name: 'claude', agent: 'claude' } }), ...(name.startsWith('custom.') && { data: { text: 'hello' } }), ...SAMPLE_EVENTS[name] }
}
