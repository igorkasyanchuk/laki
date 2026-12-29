import assert from 'node:assert/strict'
import { test } from 'node:test'
import { settingRows } from '../src/renderer/src/paletteSettings.ts'
import { changedRows, DEFAULTS, defaultSays, TOGGLES } from '../src/renderer/src/settingDefaults.ts'
import { checkState, costSays } from '../src/renderer/src/text.ts'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BASIC, FIND, findKey, freshOf, HELP, isBasic, OLD_TITLES, PARENTS, PROJECT_FIND, projectHits, SECTIONS, settingHits, settingsLink, spotSection, spotTitle, viewFor, viewSaved } from '../src/shared/settingsMap.ts'
import { parseLink } from '../src/renderer/src/links.ts'
import { skillTools } from '../src/shared/tools.ts'
import * as types from '../src/shared/types.ts'

test("laki_settings_find: where a setting is, a link that opens it lit, the values its words name; never a private one's", async () => {
  const rpc = async (m: string) => (m === 'state' ? { settings: { copyOnSelect: false, envCopy: 'secret', webhookCopy: { url: 'x' } } } : {})
  const tool = skillTools(rpc as never).find(t => t.name === 'laki_settings_find')!
  const r = (await tool.run({ q: 'copy selected text' })) as { settings: { where: string; link: string }[]; values: Record<string, unknown> }
  assert.deepEqual(r.settings[0], { where: 'Settings › Terminal › Copy selected text', link: 'laki://settings/terminal?spot=Copy%20selected%20text' })
  assert.deepEqual(r.values, { copyOnSelect: false })
  await assert.rejects(Promise.resolve().then(() => tool.run({ q: ' ' })), /what to look for/)
  for (const [sec] of FIND) assert.ok(SECTIONS.some(s => s.id === sec), `${sec}: a section`)
})

test("U10: Basic's four heads name real sections and cards; its settings are FIND's, marked basic by laki_settings_find", async () => {
  const src = ['Settings', 'SettingsAgents', 'SettingsConnect', 'SettingsNotify', 'SettingsProject', 'SettingsSystem'].map(f => readFileSync(join(import.meta.dirname, `../src/renderer/src/${f}.tsx`), 'utf8')).join('\n')
  assert.deepEqual(BASIC.map(b => b.label), ['Agents', 'Notifications', 'Look', 'Git & PRs'])
  for (const b of BASIC)
    for (const [sec, card] of b.cards) {
      assert.ok(SECTIONS.some(s => s.id === sec), `${b.label}: ${sec} is a section`)
      assert.ok(card === '*' || src.includes(`<Group title="${card}"`), `${b.label}: ${sec} has a card ${card}`)
    }
  const basic = FIND.filter(isBasic)
  assert.ok(basic.length >= 20 && basic.length <= 30, `about 25 basic settings, not ${basic.length}`)
  const rpc = async (m: string) => (m === 'state' ? { settings: {} } : {})
  const tool = skillTools(rpc as never).find(t => t.name === 'laki_settings_find')!
  const r = (await tool.run({ q: 'sync the base branch' })) as { settings: { where: string; basic?: boolean }[] }
  assert.deepEqual([r.settings[0].where, r.settings[0].basic], ['Settings › Git & worktrees › Sync the base branch', true])
  // Appearance in three: Theme & type keeps its id (old links), Layout and Extras are new
  assert.deepEqual(SECTIONS.filter(s => ['appearance', 'layout', 'extras'].includes(s.id)).map(s => s.label), ['Theme & type', 'Layout', 'Extras'])
  assert.deepEqual(['Rail', 'Glass', 'Background image', 'Custom CSS', 'Theme'].map(t => FIND.find(f => f[1] === t)?.[0]), ['layout', 'layout', 'layout', 'extras', undefined]) // the window's glass: under Layout's Design
  // hints: one line; the 20 longest moved their words into a ? card
  const hint = (t: string) => src.match(new RegExp(`<Says title="${t.replace(/[()+]/g, '\\$&')}" hint="([^"]+)"`))?.[1] ?? ''
  for (const t of ['Cloud workspaces (GitHub Codespaces)', 'Review tab', 'Reader view', 'Turns kept', 'Development mode', '+ button']) {
    assert.ok(hint(t) && hint(t).length <= 90, `${t}: a one-line hint`)
    assert.ok(HELP[t]?.what && HELP[t].when && HELP[t].cost, `${t}: a ? card`)
  }
})

// U75: Settings' Find: ↓↑ pick a match (wrapping), a new query starts from its first, ⏎ opens the one picked; ⌘F focuses it
test('U75: the active match moves and wraps, is kept inside a shorter list, none when nothing is found', async () => {
  const { findClamp, findMove } = await import('../src/renderer/src/listFilter.ts')
  assert.equal(findMove(0, 3, 'ArrowDown'), 1)
  assert.equal(findMove(2, 3, 'ArrowDown'), 0, 'past the last: the first')
  assert.equal(findMove(0, 3, 'ArrowUp'), 2, 'before the first: the last')
  assert.equal(findMove(1, 3, 'Enter'), 1, 'another key: where it is')
  assert.equal(findClamp(5, 2), 1, 'a shorter list: its last')
  assert.equal(findClamp(-1, 2), 0)
  assert.equal(findClamp(0, 0), -1, 'nothing found: none')
  assert.equal(findMove(0, 0, 'ArrowDown'), -1)
  const src = readFileSync(join(import.meta.dirname, '../src/renderer/src/Settings.tsx'), 'utf8')
  assert.match(src, /e\.metaKey && !e\.shiftKey && e\.key\.toLowerCase\(\) === 'f'/)
  assert.match(src, /!\(e\.target instanceof Element && e\.target\.closest\('\.xterm'\)\)/, "never a terminal's ⌘F")
  assert.match(src, /findPick = findClamp\(findAt, found\.length\)/)
  assert.match(src, /found\[findPick\]/)
})

// U114: Find a setting names what the page writes: each title in a Settings page's source, as a title or a label
test("U114: every setting Find names is on a page; an old title still finds it, and isn't new", () => {
  const dir = join(import.meta.dirname, '../src/renderer/src')
  const src = readdirSync(dir).filter(f => /^(Settings.*|ProfileRow)\.tsx$/.test(f)).map(f => readFileSync(join(dir, f), 'utf8')).join('\n')
  // made of parts as drawn (`Ask ${name} for its plan limits`); keys: src/shared/keys.ts' labels
  const composed = new Set(FIND.filter(f => / plan limits$/.test(f[1])).map(f => f[1]))
  assert.equal(composed.size, 4)
  assert.deepEqual(FIND.filter(f => f[0] !== 'keys' && !composed.has(f[1]) && !src.includes(f[1])).map(findKey), [])
  for (const [was, now] of Object.entries(OLD_TITLES)) {
    const f = FIND.find(x => x[1] === now)
    assert.ok(f, `${was}: ${now} is there`)
    assert.ok(!FIND.some(x => x[1] === was), `${was} is gone`)
    assert.equal(spotTitle(was.toUpperCase()), now)
    assert.equal(spotSection('general', was), f![0])
  }
  assert.equal(spotTitle('Quiet'), 'Quiet')
  const before = FIND.map(f => `${f[0]}|${Object.entries(OLD_TITLES).find(([, now]) => now === f[1])?.[0] ?? f[1]}`)
  assert.deepEqual(freshOf(before), [], 'renamed, not new')
  assert.equal(freshOf(before.slice(1)).length, 1)
  for (const [child, up] of Object.entries(PARENTS)) {
    assert.ok(FIND.some(f => f[1] === child), `${child}: a setting`)
    assert.ok(src.includes(`title="${up}"`), `${up}: on a page`)
  }
  for (const t of Object.keys(HELP)) assert.ok(src.includes(t), `${t}: its ? card has a setting`)
})

test('U119: a row that moved to another section: its old link opens it there, and it is not new', () => {
  const moved: [string, string, string][] = [
    ...['Keep the Mac awake while agents work', 'Keep the screen on', 'When everything is done', 'Terminals outlive the daemon', 'Terminals outlive the daemon (experimental)'].map((t): [string, string, string] => ['git', t, 'general']),
    ...['Claude Code plan limits', 'Codex plan limits', 'Grok plan limits', 'Antigravity plan limits', "Read Claude's status line", 'Tokens and cost'].map((t): [string, string, string] => ['layout', t, 'usage']),
    ['layout', 'Keep Claude Code chats', 'general'],
  ]
  for (const [was, t, now] of moved) assert.equal(spotSection(was, t), now, `${was}?spot=${t}`)
  const here = new Set(moved.map(([, t]) => spotTitle(t)))
  assert.deepEqual(freshOf([...FIND.filter(f => !here.has(f[1])).map(findKey), ...moved.map(([was, t]) => `${was}|${t}`)]), [])
})

test('U115: a link or a search shows All for that visit; what you picked stays', () => {
  assert.equal(viewSaved(null, 0), 'basic')
  assert.equal(viewSaved(null, 2), 'all')
  assert.equal(viewSaved('basic', 2), 'basic')
  assert.equal(viewFor('basic', true), 'all')
  assert.equal(viewFor('basic', false), 'basic')
  const src = readFileSync(join(import.meta.dirname, '../src/renderer/src/Settings.tsx'), 'utf8')
  assert.equal(src.match(/keep\('laki\.settingsView'/g)?.length, 1, 'saved in one place')
  assert.match(src, /const pickView = .*keep\('laki\.settingsView', v\)/, "the radio's click")
})

test('U117: the setting a message names, for its toast: its section and card; none for one that is not there', () => {
  assert.deepEqual(settingsLink('Bots are off: Settings › General › Pages, on your Mac.'), { section: 'general', spot: 'Pages' })
  assert.deepEqual(settingsLink('add a webhook first: Settings › Tunnels › Webhooks (laki hook add)'), { section: 'tunnels', spot: 'Webhooks' })
  assert.deepEqual(settingsLink('Off in Settings › Git & worktrees.'), { section: 'git' })
  assert.deepEqual(settingsLink('Off: Settings › Git & worktrees › Sync the base branch turns it on'), { section: 'git', spot: 'Sync the base branch' })
  assert.deepEqual(settingsLink('Archived: Settings › Terminal'), { section: 'terminal' })
  for (const t of ['Settings › Labs', 'open System Settings › General', 'no setting here', 'Settings › Terminals now', 'its Settings › Vault']) assert.equal(settingsLink(t), undefined, t)
})

test('U118: a project says when Settings turned its Done check off, and what a cost warning as in Settings is', () => {
  assert.equal(checkState(false, ['npm test']), 'off')
  assert.equal(checkState(undefined, [undefined, ' ']), 'none')
  assert.equal(checkState(undefined, [undefined, 'npm test']), 'on')
  assert.equal(checkState(true, ['npm test']), 'on')
  assert.equal(costSays(), 'off')
  assert.equal(costSays({ on: false, yellow: 2 } as Parameters<typeof costSays>[0]), 'off')
  assert.equal(costSays({ on: true, yellow: 2, red: 9 }), '$2, then $9')
  const src = (f: string) => readFileSync(join(import.meta.dirname, '../src/renderer/src', f), 'utf8')
  assert.match(src('SettingsProject.tsx'), /checkState\(p\.global\?\.doneCheck/)
  for (const f of ['Settings.tsx', 'Dialogs.tsx']) assert.match(src(f), /doneCheck: (s|settings)\.doneCheck, costWarn/, `${f}: a project's page knows it`)
})

// E31: a start value as a page writes it: 'word', 13 or a constant's name
const WORD = `'[^']*'|-?[\\d.]+|[A-Z][A-Z_]+`
const CONST: Record<string, unknown> = { ...types }
test('U120: what is not as Laki has it: only what differs, never a locked one; the table says what the pages do', () => {
  assert.deepEqual(changedRows({}), [])
  assert.deepEqual(changedRows({ reader: true, fontSize: 13, whenDone: null, wsUrls: undefined, themeLight: 'x', prScan: '1' }), [])
  const s = { fontSize: 15, reader: false, doneCheck: false }
  assert.deepEqual(changedRows(s).map(r => [r.sec, r.title, r.key, r.def]), [['git', 'Done check', 'doneCheck', true], ['layout', 'Reader view', 'reader', true], ['terminal', 'Font size', 'fontSize', 13]])
  assert.deepEqual(changedRows(s, ['doneCheck', 'reader']).map(r => r.key), ['fontSize'])
  assert.deepEqual([true, false, 'tab', 0].map(defaultSays), ['on', 'off', 'tab', '0'])
  const rows = Object.values(DEFAULTS).flat()
  assert.equal(new Set(rows.map(r => r[1])).size, rows.length, 'a key once')
  assert.ok(Object.keys(DEFAULTS).every(sec => SECTIONS.some(x => x.id === sec)))
  const dir = join(import.meta.dirname, '../src/renderer/src')
  const src = readdirSync(dir).filter(f => /^Settings.*\.tsx$/.test(f)).map(f => readFileSync(join(dir, f), 'utf8')).join('\n')
  for (const [title, key, def] of rows) {
    const at = [...src.matchAll(new RegExp(`title="${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"|\\b(row|seg|pick)\\('${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}'`, 'g'))]
    // the control just before its words (a switch, a select), or in the helper's own arguments
    const ok = at.some(m => {
      if (m[1]) return src.slice(m.index, m.index + 700).includes(`'${key}'`)
      const near = src.slice(Math.max(0, m.index - 900), m.index + 700)
      return typeof def === 'boolean' ? near.includes(def ? `s.${key} !== false` : `s.${key}`) && !(!def && near.includes(`s.${key} !== false`)) : near.includes(`s.${key} ??`)
    })
    assert.ok(ok, `${title}: ${key}, ${def} from the start`)
    if (typeof def === 'boolean') continue
    // E31: a number's or a word's start as the page writes it, everywhere it does: after s.<key> ?? (or ||), and as the
    // helper's argument after its key; a literal, or a constant in CONST. One the page writes otherwise fails here
    const calls = at.flatMap(m => (m[1] ? [new RegExp(`'${key}', (${WORD})`).exec(src.slice(m.index, m.index + 700))?.[1]] : []))
    const reads = [...src.matchAll(new RegExp(`\\bs\\.${key} (?:\\?\\?|\\|\\|) (${WORD})`, 'g'))].map(m => m[1])
    const said = [...calls, ...reads].filter(x => x !== undefined)
    assert.ok(said.length, `${title}: ${key}'s start isn't read off the page: write it as s.${key} ?? <it>`)
    for (const x of said) {
      const v = /^['"]/.test(x) ? x.slice(1, -1) : /^-?[\d.]+$/.test(x) ? Number(x) : CONST[x]
      assert.equal(v, def, `${title}: ${key} starts at ${x}${v === undefined ? ' (not in CONST)' : ` (${v})`} on the page, ${def} in DEFAULTS`)
    }
  }
})

test("F61: ⌘K finds every setting: a plain switch turns there, never remote access's or a managed one; nothing typed, none", () => {
  for (const t of TOGGLES) assert.ok(FIND.some(f => f[0] === t.sec && f[1] === t.title), `${t.sec}: ${t.title} is in Find`)
  assert.ok(!TOGGLES.some(t => t.sec === 'remote' || PARENTS[t.title]))
  assert.deepEqual(settingRows(' ', {}), [])
  assert.deepEqual(settingRows('reader view', {})[0], { sec: 'layout', title: 'Reader view', where: 'Layout', toggle: { key: 'reader', on: true } })
  assert.equal(settingRows('reader view', { reader: false })[0].toggle?.on, false)
  assert.equal(settingRows('reader view', {}, ['reader'])[0].toggle, undefined, "a managed policy's: opens in Settings")
  assert.equal(settingRows('nearby devices', {})[0].toggle, undefined)
  assert.equal(settingRows('branch prefix', {})[0].toggle, undefined, 'text: opens there')
  assert.deepEqual(settingRows('terminal settings', {})[0], { sec: 'terminal', title: '', where: 'Terminal' })
  assert.ok(settingRows('s', {}).length <= 8)
  // one kept apart by a card with the same title twice
  const all = settingHits('sidebar')
  assert.equal(new Set(all.map(r => `${r.sec}|${r.title}`)).size, all.length)
})

test("F62: a project's cards are found, the project you're in first; each is a card on its page; the tool links them", async () => {
  const page = readFileSync(join(import.meta.dirname, '../src/renderer/src/SettingsProject.tsx'), 'utf8')
  for (const [t] of PROJECT_FIND) assert.ok(page.includes(`title="${t}"`) || page.includes(`title = '${t}'`), `${t}: a card on a project's page`)
  const ps = [{ id: 'web', name: 'Web' }, { id: 'shop', name: 'Shop' }]
  assert.deepEqual(projectHits('branch prefix', ps, 'shop').map(h => [h.sec, h.title, h.where]), [['project:shop', 'Branch prefix', 'Shop'], ['project:web', 'Branch prefix', 'Web']])
  assert.deepEqual(projectHits('web done check', ps).map(h => h.sec), ['project:web'])
  for (const q of ['', 'web', 'project settings', 'zzz']) assert.deepEqual(projectHits(q, ps), [], q)
  assert.equal(spotSection('project:web', 'Branch prefix'), 'project:web', "its own card, not Settings › Git & worktrees'")
  const rpc = async (m: string) => (m === 'state' ? { settings: {}, projects: [...ps, { id: '~', name: 'Terminals', kind: 'term' }], workspaces: [] } : {})
  const tool = skillTools(rpc as never).find(t => t.name === 'laki_settings_find')!
  const r = (await tool.run({ q: 'the done check of shop' })) as { projects: { where: string; link: string }[] }
  assert.deepEqual(r.projects[0], { where: 'Settings › Shop › Done check', link: 'laki://settings/project%3Ashop?spot=Done%20check' })
  assert.deepEqual(parseLink(r.projects[0].link), { to: 'settings', section: 'project:shop', spot: 'Done check' })
  assert.equal(((await tool.run({ q: 'copy selected text' })) as { projects?: unknown }).projects, undefined)
})

test('U241: the spend caps are found by the words people use, each at a label of its own on the page; one never set says its default', async () => {
  const page = readFileSync(join(import.meta.dirname, '../src/renderer/src/SettingsNotify.tsx'), 'utf8')
  const tool = skillTools((async (m: string) => (m === 'state' ? { settings: { dayCap: 40 }, projects: [], workspaces: [] } : {})) as never).find(t => t.name === 'laki_settings_find')!
  for (const [q, title] of [['global cap', 'Spend cap for 10 minutes'], ['all agents stopped burn limit', 'Spend cap for 10 minutes'], ['daily spend cap', 'Daily spend cap'], ['default cap for a workspace', 'Spend cap for a workspace with none']]) {
    assert.ok(new RegExp(`<label className="nt-when">\\s+${title}`).test(page), `${title}: its label`)
    const r = (await tool.run({ q })) as { settings: { where: string }[]; values?: Record<string, unknown> }
    assert.ok(r.settings.some(s => s.where.endsWith(`› ${title}`)), `${q}: ${JSON.stringify(r.settings)}`)
    if (title === 'Spend cap for 10 minutes') assert.match(String(JSON.stringify(r)), /none, the default/)
    if (title === 'Daily spend cap') assert.match(JSON.stringify(r), /"dayCap":40/)
  }
})

test('U358: Reviews for you is found by the words people use, by you and by laki_settings_find, with its help', async () => {
  const tool = skillTools((async (m: string) => (m === 'state' ? { settings: {}, projects: [], workspaces: [] } : {})) as never).find(t => t.name === 'laki_settings_find')!
  for (const q of ['reviews', 'reviews for you', 'hide review requests'])
    assert.match(JSON.stringify(await tool.run({ q })), /Settings › Notifications › Reviews for you/, q)
})
