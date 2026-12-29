// A195 (daemon/issueTaken.ts): a bot starts no second workspace for an issue somebody is on: refused with where, who and
// the PR; with why it does, and its Activity has it; two at once make one; never in your way, nor an archived one's
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { BOT_KEY, fresh, openrouter } from './helpers.ts'

test('A195: a bot’s second start on an issue: refused, said where; why lets it; two at once: one; another repo’s, an archived one, yours: free', async t => {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  const gh = join(rig.home, 'gh')
  mkdirSync(gh, { recursive: true })
  const repo = async (path: string, slug: string) => {
    execFileSync('git', ['clone', '-q', rig.repo, path], { env: rig.env })
    execFileSync('git', ['remote', 'set-url', 'origin', `https://github.com/${slug}.git`], { cwd: path, env: rig.env })
    return (await rig.rpc('projectAdd', { path })).id as string
  }
  const [shop, blog] = [await repo(join(rig.home, 'shop'), 'acme/shop'), await repo(join(rig.home, 'blog'), 'me/blog')]
  await rig.rpc('settingsSet', { bots: true })
  const triage = await rig.rpc('botAdd', { name: 'Triage' })
  const kept = await rig.rpc('botAdd', { name: 'Maintainer' })
  const issue = (slug: string, n: number) => {
    writeFileSync(join(gh, 'issue.json'), JSON.stringify({ number: n, title: 'Login loops', body: 'Steps', url: `https://github.com/${slug}/issues/${n}` }))
    return `https://github.com/${slug}/issues/${n}`
  }
  const start = (bot: { id: string }, o: object) => rig.rpc('wsNew', { project: shop, preset: 'none', noSetup: true, bot: bot.id, botKey: BOT_KEY, ...o })
  const url = issue('acme/shop', 214)

  // two at once: one workspace
  const both = await Promise.allSettled([start(triage, { issue: url, name: 'fix-login' }), start(kept, { issue: url, name: 'login-form' })])
  const ok = both.filter(r => r.status === 'fulfilled')
  assert.equal(ok.length, 1)
  assert.match(String((both.find(r => r.status === 'rejected') as PromiseRejectedResult).reason.message), /#214 is being started now, |#214 is worked on already/)
  const one = (ok[0] as PromiseFulfilledResult<{ id: string }>).value
  // by its number, by its link, by a prompt that starts from its link
  const refused = new RegExp(`#214 is worked on already in “${one.id}” \\(${one.id}, (yours|Triage's|Maintainer's)(, PR #\\d+ open)?\\): write to its agent \\(laki_send\\), or start another with why \\(20 characters or more\\)`)
  for (const o of [{ issue: '214' }, { issue: url }, { prompt: `Fix ${url} please` }]) await assert.rejects(start(kept, o), refused, JSON.stringify(o))
  await assert.rejects(start(kept, { issue: url, why: 'too short' }), refused)
  const again = await start(kept, { issue: url, why: 'The first one fixes the form only, this one the redirect' })
  assert.ok(again.id && again.id !== one.id)
  assert.match(JSON.stringify(await rig.rpc('botActs', { id: kept.id })), /#214 again, though it is worked on already in “[^”]+”: The first one fixes the form only/)
  // yours: never in the way
  assert.ok((await rig.rpc('wsNew', { project: shop, preset: 'none', noSetup: true, issue: url })).id)
  // the same number of another repo
  issue('me/blog', 214)
  assert.ok((await start(kept, { project: blog, issue: '214' })).id)
  // a bot kept to other projects: said, not named
  await rig.rpc('botSet', { id: kept.id, projects: [blog] })
  const other = await rig.rpc('projectAdd', { path: (execFileSync('git', ['clone', '-q', join(rig.home, 'shop'), join(rig.home, 'shop2')], { env: rig.env }), execFileSync('git', ['remote', 'set-url', 'origin', 'https://github.com/acme/shop.git'], { cwd: join(rig.home, 'shop2'), env: rig.env }), join(rig.home, 'shop2')) })
  await rig.rpc('botSet', { id: kept.id, projects: [blog, other.id] })
  await assert.rejects(start(kept, { project: other.id, issue: url }), (e: Error) => /^#214 is worked on already\. Start another only with why/.test(e.message) && !e.message.includes(one.id))
  // archived: free again; an open pull request that closes it, in no workspace here: said with its number
  for (const w of (await rig.rpc('state')).workspaces) if (w.issue?.url === url) await rig.rpc('wsArchive', { id: w.id })
  issue('acme/shop', 214)
  assert.ok((await start(triage, { issue: url })).id)
  const next = issue('acme/shop', 215)
  writeFileSync(join(gh, 'issueone-215.json'), JSON.stringify({ data: { repository: { issue: { number: 215, title: 'Login loops', url: next, state: 'OPEN', assignees: { nodes: [] }, closedByPullRequestsReferences: { nodes: [{ number: 220, url: 'https://github.com/acme/shop/pull/220', state: 'OPEN' }] } } } } }))
  await assert.rejects(start(triage, { issue: next }), /#215 has an open pull request already, #220\. Start another only with why/)
})
