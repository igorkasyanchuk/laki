// W8: a bot's Map-Reduce batch (laki_bot_plan). The bot plans it, the user runs it from a card (Run plan, Run
// sequentially, Cancel). Its map steps run at once, Bot.wip at most (one at a time when sequential), each in a worktree
// of its own, read only unless it names a writeScope, and writes its result to a file of its own in its storage folder
// (R30: $LAKI_STORAGE_FOLDER/batch-<id>-<step>.md: the bot's folder is in Laki's data, which a wrapped tab can't write;
// its last answer when it wrote none), copied as it ends to <botDir>/batches/<id>/map-<n>.md (0600 in a 0700 folder).
// Two map steps whose writeScopes overlap never run together: the later waits for the earlier (validateBatch) and starts
// from its files (W57: baseOf), never from the project's branch again; one that failed or was left out holds it back. Once every
// map step is done, its one reduce step gets them all (copies in its own storage folder, and a manifest of them) and
// writes the one result; the bot is told (botReport).
// A map step that fails holds the batch before its reduce: a card offers Retry failed, Reduce with the rest, or Cancel.
// R30: so does one that changed a file its plan doesn't allow (any, read only; one outside its writeScope: strays), its
// reduce too: the files said, Allow the changes takes its result as it is (its JSON still checked: A34). Never past you.
// Kept in <botDir>/batches.json (0600), the reduce marked before it starts: a restart neither loses a worker nor runs
// the reduce twice. R76: one whose turn never started (no prompt heard: began) is typed its prompt again, once.
// ponytail: a turn cut by a restart mid-way isn't (its tab, back, ends it or you do)
// R76: a worker that can't go on fails its step, held for Retry: its process ended mid-turn or nothing from it for
// stuck.ts' SILENT_MS (stuckHooks.step), or past the batch's maxMinutes (1 to 1440, unset 60: a wait on you counts too)
// A worker's workspace deleted or archived, or its tab closed (yours, on purpose): that map step is left out, the rest go
// on; none left with a result, the batch ends itself (a line in its chat); its reduce's: the batch failed (sweep)
// A30: a step with a schema (shared/jsonSchema.ts, as a workflow block's: X22) gives JSON that matches it: its file, else
// its last answer, checked as its turn ends; not matching, it's told what was wrong once more, then it failed. The
// reduce gets every map's that matched as one list too (results.json beside their files)
// R31: Cancel stops its running workers as their Stop does (Esc in the tab: stopTab), each step stopped, its workspace
// kept; a late turn end of one is never heard (ended1), so no reduce starts; a line says how many stopped, what stays
import { agentPerm, permClamp } from './agentWaits.ts'
import { PERM_ASKS, redBefore, withinCeiling } from '../shared/types.ts'
import { randomUUID } from 'node:crypto'
import { closeSync, constants, existsSync, fstatSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { batchNeeds } from '../shared/batchCard.ts'
import { readJson, writeAtomic } from '../shared/conn.ts'
import type { Rpc } from '../shared/tools.ts'
import { type Agent, BATCH_STEPS, BOT_WIP, type BotBatch, type BotBatchView, type BotPlanStep, EFFORTS, modelOf, MODELS, prIn, type Tab, type Workspace } from '../shared/types.ts'
import { schemaAgain, schemaAsk, schemaCheck, schemaOf, schemaProblems, type Schema } from '../shared/jsonSchema.ts'
import { recommendModel, type RouteCtx, taskOf } from '../shared/modelRoute.ts'
import { fenced, untrusted } from '../shared/fence.ts'
import { globTest } from '../shared/widgetSchema.ts'
import { scoreDays, scoresOf } from '../shared/scores.ts'
import { agentModels, modelsKnown, usageWho } from './accounts.ts'
import { outcomesOf, statusLimits } from './meters.ts'
import { usage } from './usage.ts'
import { aiCard, aiCardDone, aiCardEdit, aiCardNow, aiWake } from './ai.ts'
import { workEnds } from './botSteps.ts'
import { cutMiddle } from './bothEnds.ts'
import { botChat, botDir, botMade, botReport, botThreadOf, chatFor, botStarts, botStepAsk, findBot, joinLook, setBatchesOf, turnChat } from './bots.ts'
import { netView, netWaits } from './offline.ts'
import { adopted, spawnTab, changed, checkEnds, checkHooks, checks, exec, findProject, firstLine, log, modelCheck, presetNamed, presets, rtOf, send, sessions, settingUp, startsAskless, state, turnEnds, turnStarts, turnWaits, wsNew } from './core.ts'
import { stopTurn } from './stopWhy.ts'
import { sleptIn } from './flowSleep.ts'
import { SILENT_MS, stuckHooks } from './stuck.ts'
import { batchHooks, phoneBatchHeld, unheld } from './phone.ts'
import { capOver } from './cap.ts'
import { asleep } from './resources.ts'
import { lastKept } from './reply.ts'
import { checkClean, checkOld, checkTurn } from './checkTurn.ts'
import { treeCommit, treeMerge, treeUnder } from './stepTree.ts'
import { register } from './ticks.ts'
import { dir } from './dir.ts'
import { writeNoFollow } from './storageIO.ts'

const PROMPT_MAX = 4000
const KEPT = 10 // ended batches kept a bot
const all = new Map<string, BotBatch[]>() // bot id → its batches, oldest first
const fileOf = (bot: string) => join(botDir(bot), 'batches.json')
const save = (bot: string) => (mkdirSync(botDir(bot), { recursive: true, mode: 0o700 }), writeAtomic(fileOf(bot), JSON.stringify(all.get(bot) ?? []), 0o600), over(bot), changed())
const told = new Set<string>()
// U169: its end, on the step of its chat that planned it
const over = (bot: string) => (all.get(bot) ?? []).forEach(b => b.end && !told.has(b.id) && (told.add(b.id), workEnds('batch', b.id, [chatOf(b)], { how: b.status === 'done' ? 'done' : b.status === 'failed' ? 'failed' : 'stopped', at: b.end })))
const ended = (b: BotBatch) => ['done', 'failed', 'cancelled'].includes(b.status)
export const batchIs = (bot: string, id: string) => !!all.get(bot)?.some(b => b.id === id)

// a writeScope: a folder, a file or a glob of the repo, several with commas. '' is all of it (. or ./)
const norm = (s: string) => s.trim().replace(/\\/g, '/').replace(/^(\.\/)+|^\.$/, '').replace(/\/+$/, '').toLowerCase()
const scopesOf = (s: string) => s.split(',').filter(x => x.trim()).map(norm)
const GLOB = /[*?]/
// two writeScopes that would race: the same, or one inside the other (src/ and src/a.ts; a glob's: the folder before its first *)
const under = (x: string) => (GLOB.test(x) ? x.replace(/[*?].*$/, '').replace(/\/?[^/]*$/, '') : x)
export const overlaps = (a: string, b: string) => scopesOf(a).map(under).some(x => scopesOf(b).map(under).some(y => !x || !y || x === y || x.startsWith(`${y}/`) || y.startsWith(`${x}/`)))
// ponytail: letters' case is ignored, as a Mac's disk does
export const inScope = (scope: string, file: string) => (f => scopesOf(scope).some(x => !x || f === x || f.startsWith(`${x}/`) || (GLOB.test(x) && globTest(x)(f))))(norm(file))
type StepIn = { title?: unknown; prompt?: unknown; phase?: unknown; writeScope?: unknown; readOnly?: unknown; preset?: unknown; model?: unknown; effort?: unknown; perm?: unknown; size?: unknown; schema?: unknown }
// its schema: JSON Schema as an object or its text; what's wrong with it into problems
function schemaIn(v: unknown, id: string, problems: string[]): Schema | undefined {
  if (v === undefined || v === null || v === '') return
  try {
    const x = typeof v === 'string' ? schemaOf(v) : v
    const bad = schemaProblems(x)
    if (bad.length) throw new Error(bad.slice(0, 5).join('; '))
    return x as Schema
  } catch (e) {
    problems.push(`${id}: its schema: ${(e as Error).message}`)
  }
}
const s = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined)
// a plan as the bot gave it, checked: its map steps (m1…), its one reduce step (r; none given: one that brings them
// together), each map step after the earlier ones its writeScope overlaps (serialized: which and why)
export function validateBatch(steps: StepIn[]): { steps: Omit<BotPlanStep, 'outputPath' | 'status'>[]; problems: string[]; serialized: string[] } {
  const problems: string[] = []
  if (!Array.isArray(steps) || !steps.length) return { steps: [], problems: ['steps: a map step or more, then a reduce step'], serialized: [] }
  const maps = steps.filter(x => x?.phase !== 'reduce')
  const reduces = steps.filter(x => x?.phase === 'reduce')
  if (!maps.length) problems.push('no map step: a batch runs map steps, then its reduce')
  if (maps.length > BATCH_STEPS) problems.push(`${maps.length} map steps: ${BATCH_STEPS} at most`)
  if (reduces.length > 1) problems.push(`${reduces.length} reduce steps: one, which gets every map step's result`)
  const one = (x: StepIn, id: string, phase: 'map' | 'reduce'): Omit<BotPlanStep, 'outputPath' | 'status'> => {
    const prompt = s(x?.prompt, PROMPT_MAX)
    if (!prompt) problems.push(`${id}: its prompt`)
    const scope = s(x?.writeScope, 200)
    // R30: readOnly as it's said; unsaid, a map step with no writeScope is
    if (x?.readOnly === true && scope) problems.push(`${id}: readOnly and a writeScope (${scope}): one or the other`)
    if (x?.readOnly === false && !scope && phase === 'map') problems.push(`${id}: not readOnly: its writeScope, the folder or files it changes`)
    if (scope && scopesOf(scope).some(g => g.startsWith('/') || g.split('/').includes('..') || (g.match(/\*+|\?/g) ?? []).length > 3)) problems.push(`${id}: writeScope ${scope}: a folder, a file or a glob (3 wildcards at most) inside the repo`)
    const readOnly = !scope && (x?.readOnly === true || phase === 'map')
    const schema = schemaIn(x?.schema, id, problems)
    return { id, phase, title: s(x?.title, 80) ?? prompt?.split('\n')[0].slice(0, 80) ?? id, prompt: prompt ?? '', ...(scope && { writeScope: scope }), ...(readOnly && { readOnly: true }), ...(schema && { schema }), ...(s(x?.preset, 60) && { preset: s(x?.preset, 60) }), ...(['S', 'M', 'L'].includes(x?.size as string) && { size: x.size as 'S' | 'M' | 'L' }), ...(s(x?.model, 100) && { model: s(x?.model, 100) }), ...(s(x?.effort, 20) && { effort: s(x?.effort, 20) }), ...(x?.perm !== undefined && { perm: (v => ((PERM_ASKS as readonly string[]).includes(v) && withinCeiling(v, state.settings?.agentPermMax) ? v : (() => { throw new Error(`step ${id}: perm auto, acceptEdits or plan, within the permission ceiling (${state.settings?.agentPermMax ?? 'none that never asks'})`) })()))(String(x.perm)) }) }
  }
  const out = maps.slice(0, BATCH_STEPS).map((x, i) => one(x, `m${i + 1}`, 'map'))
  const serialized: string[] = []
  for (const [i, a] of out.entries())
    for (const b of out.slice(0, i))
      if (a.writeScope && b.writeScope && overlaps(a.writeScope, b.writeScope)) (a.after ??= []).push(b.id), serialized.push(`${a.id} after ${b.id}: both write ${b.writeScope === a.writeScope ? a.writeScope : `${b.writeScope} and ${a.writeScope}`}`)
  out.push(reduces[0] ? one(reduces[0], 'r', 'reduce') : { id: 'r', phase: 'reduce', title: 'Bring them together', prompt: 'Bring these results together into one answer: what each found, where they agree and where they differ.' })
  return { steps: out, problems, serialized }
}

const where = (b: BotBatch) => join(botDir(b.bot), 'batches', b.id)
// A97: the chat it was planned in (its thread closed since: the main one): its cards, notes and end
const chatOf = (b: BotBatch) => chatFor(b.bot, b.thread)
// a card of its there; one in a thread: a line in the main chat too, which alone says a bot asks you
function cardNow(b: BotBatch, text: string, options: string[], what: string) {
  const chat = chatOf(b)
  aiCardNow(chat, text, options, { kind: 'batch', id: b.bot, label: b.title, text: `${b.id}:${what}` })
  if (chat !== botChat(b.bot)) aiWake.note(botChat(b.bot), `[Laki] ${b.title} asks you: in its thread`, b.thread)
}
// M42: the phone's: held and why, the choices a tap may make (Allow the changes: the Mac's alone)
const heldKey = (b: BotBatch) => (b.status === 'held' ? JSON.stringify(b.steps.map(x => [x.status, x.tried?.n ?? 0])) : undefined)
type PhoneDo = [label: string, run: () => unknown]
const phoneDo = (b: BotBatch): PhoneDo[] => {
  const p = { id: b.bot, batch: b.id }
  const ok = mapsOf(b).filter(x => x.status === 'done').length
  const again: PhoneDo[] = reduceOf(b).status === 'failed' ? [['Run reduce again', () => botBatchRetry(p)]] : [['Retry failed', () => botBatchRetry(p)]]
  const rest: PhoneDo[] = reduceOf(b).status !== 'failed' && ok ? [[`Reduce with ${ok}`, () => botBatchRetry({ ...p, reduce: true })]] : []
  return [...again, ...rest, ['Cancel', () => botBatchCancel(p)]]
}
function heldPhone(b: BotBatch) {
  joinLook(b.bot, `batch:${b.id}`) // A116
  const bad = b.steps.filter(x => x.status === 'failed')
  const ok = mapsOf(b).filter(x => x.status === 'done').length
  const why = bad[0]?.phase === 'reduce' ? `Its reduce ${bad[0].why ?? 'failed'}.` : `${bad.length} of ${mapsOf(b).length} steps failed: ${bad.map(x => `${x.title} (${x.why ?? 'failed'})`).join('; ')}.${ok ? ` ${ok} result${ok === 1 ? '' : 's'} ready.` : ''}`
  phoneBatchHeld({ batch: b.id, bot: state.bots?.find(x => x.id === b.bot)?.name ?? 'A bot', title: b.title, project: b.project, why: `${why}${bad.some(x => x.outside?.length) ? ' Review and allow the changes on the Mac.' : ''}`, options: phoneDo(b).map(([label]) => label), ws: bad.find(x => x.workspaceId)?.workspaceId })
}
// its open card closed: in its own thread, else the main chat, else (one made before A97) an open thread's
const cardDone = (b: BotBatch) => void [b.thread, undefined, ...(state.bots?.find(x => x.id === b.bot)?.threads ?? []).filter(t => !t.archived).map(t => t.id)].some(t => aiCardDone(botChat(b.bot, t), b.id))
// W73: its open card as the plan is now
function cardEdit(b: BotBatch) {
  const [n, of] = [keptOf(b).length, mapsOf(b).length]
  const run = n < of ? `Run ${n} of ${of} steps` : 'Run plan'
  for (const t of [b.thread, undefined, ...(state.bots?.find(x => x.id === b.bot)?.threads ?? []).filter(t => !t.archived).map(t => t.id)]) if (aiCardEdit(botChat(b.bot, t), b.id, planText(b), run)) return
}
const stepOf = (b: BotBatch, id: string) => b.steps.find(x => x.id === id)
const mapsOf = (b: BotBatch) => b.steps.filter(x => x.phase === 'map')
const reduceOf = (b: BotBatch) => b.steps.find(x => x.phase === 'reduce')!
// its card's words: the plan as it is now, your edits in it (W73)
const keptOf = (b: BotBatch) => mapsOf(b).filter(x => !x.out)
function planText(b: BotBatch) {
  const maps = keptOf(b)
  const at = Math.min(maps.length, state.bots?.find(x => x.id === b.bot)?.wip ?? BOT_WIP)
  const waits = maps.reduce((n, x) => n + (x.after?.filter(a => !stepOf(b, a)?.out).length ?? 0), 0)
  const line = (x: BotPlanStep) => `- ${x.title}: ${x.writeScope ? `writes ${x.writeScope}` : 'read only'}${x.after ? ` (after ${x.after.map(a => stepOf(b, a)!.title).join(', ')})` : ''}${x.schema ? ' · its result checked as JSON' : ''}${x.edited ? ' · your words' : ''}${x.rec ? ` · ${x.rec}` : ''}`
  return [
    `**${b.title}** in ${findProject(b.project).name}`,
    `Phase 1, map: ${maps.length} step${maps.length === 1 ? '' : 's'}, ${at} at once, each in a worktree of its own and into a file of its own:`,
    ...mapsOf(b).map(x => (x.out ? `- ${x.title}: left out` : line(x))),
    maps.some(x => x.rec) ? 'Each step\'s agent, model and effort: Laki\'s pick, yours to change in its Batches before it runs.' : '',
    `Phase 2, reduce: ${reduceOf(b).title}, with every map result${(r => (r.writeScope ? `; writes ${r.writeScope}` : r.readOnly ? '; read only' : ''))(reduceOf(b))}.`,
    waits ? `Write scopes: ${waits} step${waits === 1 ? '' : 's'} wait${waits === 1 ? 's' : ''} for another that writes the same.` : 'Write scopes: no two at once on one.',
  ].filter(Boolean).join('\n')
}
// laki_bot_plan (its own: BOT_OWN): the plan kept as proposed, a card in its chat to run it
// cancel: one of its own stopped (an id or a title; the newest of that title), as the card's Cancel does
const MAX_MIN = 60
export async function botPlan(p: { bot?: string; botChat?: string; project?: unknown; title?: unknown; steps?: StepIn[]; cancel?: unknown; maxMinutes?: unknown }) {
  const bot = findBot(p.bot)
  const cancel = typeof p.cancel === 'string' ? p.cancel.trim() : ''
  if (cancel) {
    const b = (all.get(bot.id) ?? []).findLast(x => x.id === cancel || x.title === cancel)
    if (!b) throw new Error(`no batch ${cancel}: yours are ${(all.get(bot.id) ?? []).map(x => `${x.title} (${x.id}, ${x.status})`).join(', ') || 'none'}`)
    return botBatchCancel({ id: bot.id, batch: b.id })
  }
  const project = findProject(String(p.project ?? '')).id
  const v = validateBatch(p.steps as StepIn[])
  const max = p.maxMinutes ?? undefined
  if (max !== undefined && !(typeof max === 'number' && Number.isInteger(max) && max >= 1 && max <= 1440)) v.problems.push('maxMinutes: a whole number, 1 to 1440')
  if (v.problems.length) throw new Error(v.problems.join('; '))
  const ctx = await routeCtx(findProject(String(p.project ?? '')).id)
  for (const x of v.steps) route(x, x.model && !x.preset ? { ...ctx, agents: await runners(x.id, x.model, ctx.agents) } : ctx)
  const id = randomUUID().slice(0, 8)
  const thread = botThreadOf(turnChat(bot.id, p.botChat))
  const b: BotBatch = { id, bot: bot.id, ...(thread && { thread }), project, title: s(p.title, 80) ?? 'A batch', status: 'proposed', ...(max !== undefined && max !== MAX_MIN && { maxMinutes: max as number }), at: Date.now(), steps: v.steps.map(x => ({ ...x, status: 'waiting' as const, outputPath: join(botDir(bot.id), 'batches', id, x.phase === 'map' ? `map-${x.id.slice(1)}.md` : 'reduce.md') })) }
  const was = all.get(bot.id) ?? []
  const gone = was.some(x => x.status === 'proposed' && x.edited)
  for (const x of was) if (x.status === 'proposed') Object.assign(x, { status: 'cancelled', end: Date.now() }) // a newer plan: the one it wasn't run stands no more
  all.set(bot.id, [...was.filter(ended).slice(-KEPT), ...was.filter(x => !ended(x)), b])
  save(bot.id)
  const text = `${planText(b)}${gone ? '\nNew plan: your edits to the last one are gone.' : ''}`
  return { batch: id, ...aiCard(turnChat(bot.id, p.botChat), text, ['Run plan', 'Run sequentially', 'Cancel'], { kind: 'batch', id: bot.id, label: b.title, text: id }) }
}
function batchOf(bot: unknown, id: unknown) {
  const b = (all.get(String(bot)) ?? []).find(x => x.id === id)
  if (!b) throw new Error(`no batch ${String(id)}`)
  return b
}
// its card's pick (ai.ts aiAnswer: the user's, or never ask's Yes): the plan's Run plan, Run sequentially, Cancel; a held
// one's (text <id>:held) Retry failed, Reduce with the rest, Cancel, Allow the changes; its reduce's (<id>:reduce) Run it
// again, Allow the changes, Cancel. What it says in the chat
// S85: each through rpc, its caller's (a phone's at its level, Telegram's), as the Batches row's buttons are: a refusal throws
export async function batchPick(bot: string, text: string, n: number, rpc: Rpc) {
  const [id, held] = text.split(':')
  const b = batchOf(bot, id)
  const at = { id: bot, batch: id }
  if (n === 2) return (await rpc<ReturnType<typeof botBatchCancel>>('botBatchCancel', { ...at, quiet: true })).said
  if (batchNeeds(text, n) === 'mac') return await rpc('botBatchRetry', { ...at, allow: true }), `Allowed the changes in ${b.title}.`
  if (held === 'reduce') return await rpc('botBatchRetry', at), `Running the reduce of ${b.title} again.`
  if (held) return await rpc('botBatchRetry', { ...at, reduce: n === 1 }), n === 1 ? `Reducing ${b.title} with the results it has.` : `Trying the failed steps of ${b.title} again.`
  await rpc('botBatchStart', { ...at, sequential: n === 1 })
  return `Running ${b.title}${n === 1 ? ', one step at a time' : ''}.`
}
export function botBatchStart(p: { id?: string; batch?: string; sequential?: boolean }) {
  const b = batchOf(p.id, p.batch)
  if (b.status !== 'proposed') throw new Error(`${b.title} is ${b.status}`)
  for (const x of keptOf(b)) for (const y of lacks(b, x)) if (!x.alone) throw new Error(`“${x.title}” goes on from “${y.title}”, which you left out: put it back, or let “${x.title}” run without it (its Batches)`) // W73
  for (const x of b.steps) if (x.alone) (x.after = x.after?.filter(a => !stepOf(b, a)?.out)), x.after?.length || delete x.after
  for (const x of mapsOf(b)) if (x.out) Object.assign(x, { status: 'skipped', end: Date.now(), why: 'you left it out' })
  mkdirSync(where(b), { recursive: true, mode: 0o700 })
  Object.assign(b, { status: 'running', ...(p.sequential && { sequential: true }) })
  save(b.bot)
  pump(b)
  return view(b)
}
const lacks = (b: BotBatch, x: BotPlanStep) => (x.after ?? []).flatMap(a => (y => (y?.out ? [y] : []))(stepOf(b, a)))
// A19: a proposed batch's step, as the user changes it (its Batches row): its profile, model (none: its default) and
// effort (none: its default); Laki's reason goes, the pick is theirs now. W73: its words, left out, or run without the ones left
// out before it
export function botBatchStep(p: { id?: string; batch?: string; step?: string; preset?: unknown; model?: unknown; effort?: unknown; prompt?: unknown; out?: unknown; alone?: unknown }) {
  const b = batchOf(p.id, p.batch)
  if (b.status !== 'proposed') throw new Error(`${b.title} is ${b.status}: its steps are set`)
  const x = stepOf(b, String(p.step ?? ''))
  if (!x) throw new Error(`no step ${String(p.step)}`)
  if (p.preset !== undefined) {
    const pre = presets().find(q => q.name === p.preset)
    if (!pre) throw new Error(`no profile ${String(p.preset)}`)
    if (pre.name !== x.preset) Object.assign(x, { preset: pre.name, model: undefined, effort: undefined })
  }
  if (p.model !== undefined) x.model = s(p.model, 100)
  if (p.effort !== undefined) {
    const agent = presets().find(q => q.name === (x.preset ?? 'claude'))?.agent
    const e = s(p.effort, 20)
    if (e && !(EFFORTS[agent as Agent] ?? []).includes(e)) throw new Error(`effort: ${(EFFORTS[agent as Agent] ?? []).join(', ') || 'none for this agent'}`)
    x.effort = e
  }
  if (p.prompt !== undefined) {
    const text = typeof p.prompt === 'string' ? p.prompt.trim() : ''
    if (!text || text.length > PROMPT_MAX) throw new Error(`its prompt: ${text ? `${text.length} characters, ${PROMPT_MAX} at most` : 'empty (leave the step out instead)'}`)
    if (text !== x.prompt) Object.assign(x, { prompt: text, edited: true })
  }
  if (p.out !== undefined) {
    if (x.phase === 'reduce') throw new Error("its reduce can't be left out: it brings the results together")
    if (p.out === true && keptOf(b).every(y => y === x)) throw new Error('its last map step stays: cancel the batch instead')
    if (p.out === true) x.out = true
    else delete x.out
  }
  if (p.alone !== undefined) p.alone === true ? (x.alone = true) : delete x.alone
  if (p.preset !== undefined || p.model !== undefined || p.effort !== undefined) delete x.rec
  b.edited = true
  save(b.bot)
  cardEdit(b)
  return view(b)
}

// A19: what modelRoute weighs: the profiles of agents it knows (the order Settings has them), what each said it runs,
// each agent's busiest plan window (laki_limits' numbers: no request the status bar's wouldn't make), the project's
// last 30 days of checks and merges
async function routeCtx(project: string): Promise<RouteCtx> {
  const agents = presets().filter(q => ROUTED.includes(q.agent)).map(q => ({ preset: q.name, agent: q.agent, models: modelsKnown(q.agent, q.name).map(m => m.id), efforts: EFFORTS[q.agent as Agent] }))
  const used: Record<string, number> = {}
  const rows = await usage(state.settings?.usage, usageWho().filter(w => w.default), undefined, statusLimits).catch(() => [])
  for (const r of rows) used[r.agent] = Math.max(used[r.agent] ?? 0, ...r.windows.map(w => w.used))
  return { agents, used, scores: scoresOf(scoreDays(outcomesOf(project, 30))) }
}
const ROUTED = ['claude', 'codex', 'grok', 'gemini', 'cursor']
// A81: a step that names a model and no profile: the profiles whose agent lists it (asked now when it never said, 20 s at
// most, then kept a day), each with that id alone; an exact id before a model's name or words; none: refused
async function runners(id: string, model: string, agents: RouteCtx['agents']): Promise<RouteCtx['agents']> {
  const said = await Promise.all(agents.map(async a => ({ a, list: await agentModels({ agent: a.agent, preset: a.preset }).catch(() => []) })))
  const m = model.toLowerCase()
  const own = (a: (typeof agents)[number]) => presetNamed(a.preset)?.model?.toLowerCase() === m || (a.agent === 'claude' && (m.startsWith('claude-') || MODELS.claude!.includes(m))) // claude takes any full name, its list has the short ones
  const exact = said.flatMap(({ a, list }) => (at => (at || own(a) ? [{ ...a, models: [at?.id ?? model] }] : []))(list.find(x => x.id.toLowerCase() === m)))
  const near = exact.length ? exact : said.flatMap(({ a, list }) => (x => (x ? [{ ...a, models: [x.id] }] : []))(modelOf(list, model)))
  if (!near.length) throw new Error(`${id}: no profile here runs the model ${model}: name the step's preset too, or leave its model out`)
  return near
}
// a step with no profile, model or effort of its own: Laki's pick for it (a profile named: the model and effort within
// it). A81: its effort one its agent takes
function route(x: Omit<BotPlanStep, 'outputPath' | 'status'>, ctx: RouteCtx) {
  const pre = presetNamed(x.preset)
  if (pre) modelCheck(pre.agent, x.model, x.effort)
  if (x.preset && x.model && x.effort) return
  const agents = x.preset ? ctx.agents.filter(a => a.preset === x.preset) : ctx.agents
  const r = recommendModel(taskOf(x.prompt, { ...(x.size && { size: x.size }), ...(x.phase === 'reduce' && { kind: 'research' as const }) }), { ...ctx, agents })
  if (!r) return
  if (!pre) modelCheck(r.agent, x.model && r.model, x.effort)
  Object.assign(x, { preset: x.preset ?? r.preset, model: x.preset ? (x.model ?? r.model) : r.model, effort: x.effort ?? r.effort, rec: x.effort && r.effort ? r.reason.replace(`/${r.effort}`, `/${x.effort}`) : r.reason })
}

// a worker's turn stopped as its Stop does (Reader.tsx stopTurn: Esc in its terminal)
const stopTab = (b: BotBatch, tab: string, why: string) => stopTurn(tab, `${state.bots?.find(x => x.id === b.bot)?.name ?? 'your bot'}'s batch “${b.title}”: ${why}`)
// say: a line in its chat (the card's Cancel says it itself: batchPick)
export function botBatchCancel(p: { id?: string; batch?: string; quiet?: boolean /* its card's: aiAnswer says it */ }) {
  const b = batchOf(p.id, p.batch)
  if (ended(b)) return { ...view(b), stopped: 0, kept: [] as string[], said: `${b.title} is ${b.status} already.` }
  cardDone(b)
  Object.assign(b, { status: 'cancelled', end: Date.now() })
  const stopped = b.steps.filter(x => x.status === 'running')
  for (const x of stopped) {
    if (x.tabId) stopTab(b, x.tabId, 'it was cancelled') // still starting (start() has no tab yet): start() stops it
    Object.assign(x, { status: 'stopped', end: Date.now(), why: 'the batch was cancelled' })
  }
  for (const x of b.steps) if (x.status === 'waiting') x.status = 'skipped'
  save(b.bot) // its workers' workspaces stay, as a stopped run's agents do
  const kept = stopped.flatMap(x => (w => (w ? [w.name ?? w.id] : []))(state.workspaces.find(w => w.id === x.workspaceId)))
  const n = stopped.length
  const said = `Cancelled the batch ${b.title}${n ? `: ${n} running step${n === 1 ? '' : 's'} stopped` : ''}${kept.length ? `; ${kept.length === 1 ? 'its workspace stays' : 'their workspaces stay'}: ${kept.join(', ')}` : ''}.`
  if (!p.quiet) aiWake.note(chatOf(b), said)
  return { ...view(b), stopped: n, kept, said }
}
// held (a step failed), or its reduce failed: its failed steps again, (reduce) on to its reduce with the rest, or (allow: R30) the changes its
// plan didn't allow taken as they are, with the result
// a step tried again: as before its first try, its plan, schema, preset, model and effort kept. R98: its time limit's
// pauses (paused, limitAt) and its typed-again mark (began) too, so its limit counts from its new start and a restart
// types its prompt again as on a first try
export const retryReset = (): Partial<BotPlanStep> => ({ status: 'waiting', snap: undefined, snapBase: undefined, why: undefined, fixed: undefined, said: undefined, outside: undefined, allowed: undefined, was: undefined, workspaceId: undefined, tabId: undefined, at: undefined, end: undefined, late: undefined, paused: undefined, limitAt: undefined, began: undefined, goesOnBy: undefined, goesOnWhy: undefined, checkingAt: undefined, last: undefined })
// step (A76): that failed one alone, the other failed ones as they are (the batch held for them again as it ends)
export function botBatchRetry(p: { id?: string; batch?: string; reduce?: boolean; allow?: boolean; step?: string }) {
  const b = batchOf(p.id, p.batch)
  const r = reduceOf(b)
  if (p.step !== undefined && (p.reduce || p.allow)) throw new Error('step: that one tried again, never with reduce or allow')
  if (p.step !== undefined && stepOf(b, p.step)?.status !== 'failed') throw new Error(`${b.title} has no failed step ${String(p.step)}`)
  // F55: one whose reduce failed on its own (its agent gone, past its minutes): the reduce alone again, its maps' results
  // as they are; one of those gone: refused, never a reduce of the rest unsaid
  if (b.status === 'failed' && r.status === 'failed' && !p.allow) {
    const gone = mapsOf(b).filter(x => x.status === 'done' && !existsSync(x.outputPath))
    if (gone.length) throw new Error(`${b.title} can't be reduced again: ${gone.map(x => `${x.title}'s result is gone (${x.outputPath})`).join('; ')}`)
    delete b.end
  } else if (b.status !== 'held') throw new Error(`${b.title} isn't held: it's ${b.status}`)
  if (p.reduce && r.status !== 'failed' && !mapsOf(b).some(x => x.status === 'done')) throw new Error('no map step is done: nothing to reduce')
  if (p.allow && !b.steps.some(x => x.status === 'failed' && x.outside?.length)) throw new Error(`no step of ${b.title} changed more than its plan allows`)
  cardDone(b) // decided: its row's buttons, not the card's
  if (p.allow) {
    // A34: one with a schema isn't done yet: its result is read against it first (asked once more when it doesn't match)
    const over = b.steps.filter(x => x.status === 'failed' && x.outside?.length)
    for (const x of over) Object.assign(x, { status: x.schema ? 'running' : 'done', allowed: [...(x.allowed ?? []), ...x.outside!], outside: undefined, why: undefined, ...(x.schema && { end: undefined }) })
    b.status = r.status === 'running' ? 'reducing' : 'running'
    for (const x of over) if (x.schema) typed(b, x, x.schema, said(x))
    if (r.status === 'done') return b.status === 'running' && finish(b, r, true), view(b)
    save(b.bot)
    pump(b)
    return view(b)
  }
  const failed = r.status === 'failed' ? [r] : mapsOf(b).filter(x => x.status === 'failed' && (p.step === undefined || x.id === p.step))
  if (r.status === 'failed') p = { ...p, reduce: false } // its maps are in: the reduce itself again
  if (!p.reduce) for (const x of failed) rmSync(x.outputPath, { force: true })
  if (!p.reduce) for (const x of failed) for (const y of before1(b, x)) if (y.snap === '') delete y.snap // its files kept again: git failed then
  for (const x of failed) Object.assign(x, p.reduce ? { status: 'skipped' } : { ...retryReset(), tried: { n: (x.tried?.n ?? 0) + 1, why: x.why, ...(x.outside?.length && { outside: x.outside.slice(0, 10) }), workspaceId: x.workspaceId } }) // reduce: the ones after them left out too, by pump (W57)
  b.status = 'running'
  save(b.bot)
  pump(b)
  return view(b)
}

// A76: a step's result, read from its batch's own folder alone (a plain file there, never a link): its first 256 KB
const READ_AT = 256 << 10
export function botBatchRead(p: { id?: string; batch?: string; step?: string }): { text: string; cut?: true } {
  const b = batchOf(p.id, p.batch)
  const x = stepOf(b, String(p.step ?? ''))
  if (!x) throw new Error(`no step ${String(p.step)}`)
  if (dirname(x.outputPath) !== where(b)) throw new Error(`${x.title}'s result isn't in its batch's folder: not read`)
  const text = plainFile(x.outputPath, READ_AT + 1)
  if (!text) throw new Error(`${x.title} has no result${x.status === 'running' ? ' yet' : ''}`)
  return text.length > READ_AT ? { text: text.toString('utf8', 0, READ_AT), cut: true } : { text: text.toString('utf8') }
}

// the next map steps while it has room (its after done), then its reduce once none is left: once (reducing is saved
// before it starts)
let wiring = false // R99: batchesWire's recovery under way: no step started until its own pump(b) at the end
// W58: as many as its bot may start (bots.ts botStarts): none under Pause all, off or past its spend a day, no more than
// its Workspaces at once with its other batches and workspaces; none at work then: it waits, saying why. again: looked at
// once more (the sweep, what frees it): nothing changed, nothing saved
function pump(b: BotBatch, again = false) {
  if (b.status !== 'running' || wiring) return
  const bot = state.bots?.find(x => x.id === b.bot)
  if (!bot) return void (Object.assign(b, { status: 'cancelled', end: Date.now() }), save(b.bot))
  const maps = mapsOf(b)
  const may = botStarts(bot)
  const busy = maps.filter(x => x.status === 'running').length
  let left = may.why ? 0 : b.sequential ? Math.min(may.room, 1 - busy) : may.room
  const was = b.waits
  const held = () => (b.waits = may.why ?? 'its other workspaces are at work')
  let began = false
  for (const x of maps) if (x.status === 'waiting') for (const y of before1(b, x)) if (y.status === 'done') snapNow(b, y)
  for (const x of maps) {
    if (left <= 0) break
    if (x.status !== 'waiting' || !before1(b, x).every(y => y.status === 'done' && !snapping.has(y))) continue
    Object.assign(x, { status: 'running', at: Date.now() })
    left--
    began = true
    void start(b, x)
  }
  // W57: one after a step left out (you took it away) is left out too: what it builds on isn't there
  for (let more = true; more; ) {
    more = false
    for (const x of maps) (y => y && ((more = true), Object.assign(x, { status: 'skipped', end: Date.now(), why: `it goes on from “${y.title}”, left out` })))(x.status === 'waiting' && before1(b, x).find(z => z.status === 'skipped' || z.status === 'stopped'))
  }
  const stuck = (x: BotPlanStep): boolean => x.status === 'waiting' && before1(b, x).some(y => y.status === 'failed' || stuck(y))
  if (maps.some(x => x.status === 'running' || (x.status === 'waiting' && !stuck(x)))) {
    if (maps.some(x => x.status === 'running' || snapping.has(x))) delete b.waits
    else held()
    if (!again || began || b.waits !== was) save(b.bot)
    return
  }
  const failed = maps.filter(x => x.status === 'failed')
  if (failed.length) {
    b.status = 'held'
    save(b.bot)
    const ok = maps.filter(x => x.status === 'done').length
    const over = failed.some(x => x.outside?.length) ? ['Allow the changes'] : []
    heldPhone(b)
    cardNow(b, `${b.title}: ${failed.length} map step${failed.length === 1 ? '' : 's'} failed (${failed.map(x => `${x.title}: ${x.why ?? 'failed'}`).join('; ')}). ${maps.some(stuck) ? `${maps.filter(stuck).map(x => `“${x.title}”`).join(', ')} go${maps.filter(stuck).length === 1 ? 'es' : ''} on from there: not started. ` : ''}Its reduce waits.`, ['Retry failed', `Reduce with ${ok} result${ok === 1 ? '' : 's'}`, 'Cancel batch', ...over], 'held')
    return
  }
  if (!maps.some(x => x.status === 'done')) {
    Object.assign(b, { status: 'cancelled', end: Date.now() })
    save(b.bot)
    return aiWake.note(chatOf(b), `${b.title} ended: no map step is left with a result (${maps.map(x => `${x.title}: ${x.why ?? x.status}`).join('; ')}).`)
  }
  if (left <= 0) {
    held()
    if (!again || b.waits !== was) save(b.bot)
    return
  }
  delete b.waits
  const r = reduceOf(b)
  Object.assign(b, { status: 'reducing' })
  Object.assign(r, { status: 'running', at: Date.now() })
  save(b.bot) // before it starts: a restart never starts it again
  void start(b, r)
}
// W57: the steps one goes after (they write the same files): it starts from their files, not from the project's branch. Each
// done one's worktree is kept as a commit (snap) as it ends, before another starts from it or you take it away
const before1 = (b: BotBatch, x: BotPlanStep) => (x.after ?? []).flatMap(a => stepOf(b, a) ?? [])
const snapping = new Set<BotPlanStep>()
function snapNow(b: BotBatch, x: BotPlanStep) {
  const ws = wsOfStep(x)
  if (x.snap !== undefined || snapping.has(x) || !ws || ws.host) return
  snapping.add(x)
  void treeCommit(ws, `Laki: ${b.title}: ${x.title}`)
    .then(c => Object.assign(x, { snap: c, snapBase: ws.base }), e => ((x.snap = ''), log(`batch ${b.id} ${x.id}: its files not kept: ${firstLine(e)}`)))
    .finally(() => (snapping.delete(x), save(b.bot), pump(b)))
}
// what it starts from: its last one's (it has the others' already), or those that don't build on one another merged; none
// of them kept: refused. A host's (ponytail: its git isn't this Mac's) and a plain folder's: undefined, as before
async function baseOf(b: BotBatch, x: BotPlanStep): Promise<{ at: string; base?: string } | undefined> {
  const all = before1(b, x)
  const under = (y: BotPlanStep): BotPlanStep[] => before1(b, y).flatMap(z => [z, ...under(z)])
  const tips = all.filter(y => !all.some(z => z !== y && under(z).includes(y)))
  if (!tips.length) return
  const project = state.projects.find(p => p.id === b.project)
  if (project?.host) return void (x.why = `on an SSH host: it starts from the project's branch, not from ${tips.map(y => `“${y.title}”`).join(', ')}`)
  if (tips.some(y => !y.snap)) {
    if (tips.every(y => (w => (w ? w.kind !== 'worktree' : project?.git === false))(state.workspaces.find(w => w.id === y.workspaceId)))) return // one deleted meanwhile (held, then Allow): refused below
    throw new Error(`${tips.filter(y => !y.snap).map(y => `“${y.title}”`).join(', ')}, which it goes on from, left no files to start from`)
  }
  const ws = state.workspaces.find(w => w.kind === 'worktree' && !w.archived && !w.host && w.project === b.project) // any: the commits are the repo's
  if (!ws) throw new Error('the worktrees of the steps before it are gone')
  let at = tips[0].snap!
  for (const y of tips.slice(1)) at = await treeMerge(ws, at, y.snap!)
  return { at, base: tips[0].snapBase }
}
// R30: what a step changed in its worktree: committed since its base, uncommitted, untracked. Throws when git can't say
async function changes(ws: Workspace) {
  const z = (...args: string[]) => exec(ws, 'git', ['--no-optional-locks', ...args]).then(r => r.stdout.split('\0').filter(Boolean))
  const [st, made] = await Promise.all([z('status', '--porcelain', '-z', '--no-renames', '--untracked-files=all'), z('diff', '--name-only', '-z', '--no-renames', `${ws.base}...HEAD`)])
  return [...new Set([...st.map(l => l.slice(3)), ...made])].sort()
}
// ponytail: a worktree's alone: a plain folder's is everyone's, so what's changed there can't be put to one step
const wsOfStep = (x: BotPlanStep) => state.workspaces.find(w => w.id === x.workspaceId && w.kind === 'worktree')
// what was changed there before its agent began (its copied files, its setup's: a lockfile): never its own doing.
// ponytail: by name: one of those it changes again isn't seen
// when a file there last changed; one deleted: when the folder it was in did (the nearest still there)
function changedAt(root: string, f: string): number {
  for (let at = f; at !== '.'; at = dirname(at)) {
    const st = lstatSync(join(root, at), { throwIfNoEntry: false })
    if (st) return st.mtimeMs
  }
  return lstatSync(root, { throwIfNoEntry: false })?.mtimeMs ?? 0
}
async function before(b: BotBatch, x: BotPlanStep, ws: Workspace) {
  while (settingUp(ws) && x.status === 'running') await new Promise(r => setTimeout(r, 300))
  const at = Date.now() // its agent's from here: one it's quicker with than git says is never taken for the setup's
  const was = (await changes(ws).catch(() => [])).filter(f => changedAt(ws.path, f) <= at)
  if (x.status === 'running' && x.workspaceId === ws.id && was.length) (x.was = was), save(b.bot)
}
async function strays(x: BotPlanStep) {
  const ws = wsOfStep(x)
  if (!ws || !(x.readOnly || x.writeScope)) return []
  const now = await changes(ws)
  const was = new Set(x.was)
  return now.filter(f => !was.has(f) && !x.allowed?.includes(f) && !(x.writeScope && inScope(x.writeScope, f)))
}
// a step's result as it wrote it in its storage folder: a plain file there alone (never a link out of it: the daemon reads
// more than a wrapped tab may), its first MB
const OUT_MAX = 1 << 20
const said = (x: BotPlanStep) => {
  try {
    return readFileSync(x.outputPath, 'utf8')
  } catch {
    return ''
  }
}
const ownFile = (b: BotBatch, x: BotPlanStep) => `batch-${b.id}-${x.id}.md`
// a plain file's first bytes, never through a link; none: undefined
function plainFile(path: string, max: number): Buffer | undefined {
  let fd: number | undefined
  try {
    fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    if (!fstatSync(fd).isFile()) return
    const buf = Buffer.alloc(max)
    return buf.subarray(0, readSync(fd, buf, 0, max, 0))
  } catch {
    return
  } finally {
    if (fd !== undefined) closeSync(fd)
  }
}
function wrote(b: BotBatch, x: BotPlanStep) {
  const at = state.workspaces.find(w => w.id === x.workspaceId)?.storage
  try {
    if (!at || realpathSync(at) !== join(realpathSync(dirname(at)), basename(at))) return ''
  } catch {
    return '' // none written
  }
  const buf = plainFile(join(at, ownFile(b, x)), OUT_MAX)
  return buf ? buf.toString('utf8') + (buf.length === OUT_MAX ? '\n\n[cut at 1 MB]' : '') : ''
}
// its prompt, with where its result goes (and a reduce's inputs: the done maps' files, their JSON as one list)
function promptOf(b: BotBatch, x: BotPlanStep) {
  const bot = findBot(b.bot)
  const done = mapsOf(b).filter(m => m.status === 'done')
  const may = x.writeScope ? `Change only ${x.writeScope}. ` : x.readOnly ? 'Read only: change no file of the repo or anything shared. ' : ''
  const to = `$LAKI_STORAGE_FOLDER/${ownFile(b, x)}` // its storage folder: what a wrapped tab writes
  // ponytail: an SSH host's project has no storage folder: its steps' last answers stand, its reduce is told of files it can't read
  const inputs = `batch-${b.id}/inputs`
  // the JSON of the steps that have a schema, and those whose file doesn't match it (one allowed before A34): said, never left out unsaid
  const json = x.phase === 'reduce' ? done.flatMap(m => (m.schema ? [{ m, c: schemaCheck(m.schema, said(m)) }] : [])) : []
  const odd = json.filter(j => j.c.errors.length)
  const how = x.schema ? `${schemaAsk(x.schema)}\nWrite that JSON` : 'Write your result as Markdown'
  const prompt =
    x.phase === 'map'
      ? `${x.prompt}\n\n[A map step of ${bot.name}'s batch "${b.title}". ${may}${before1(b, x).some(y => y.snap) ? `${before1(b, x).map(y => `"${y.title}"`).join(' and ')} went before you on the same files: their changes are in your worktree already, not committed. Go on from them. ` : ''}${how} to ${to}, then end your turn with a short summary.]`
      : `${x.prompt}\n\n[The reduce step of ${bot.name}'s batch "${b.title}". ${may}Its map steps' results, a file each (read every one):\n${done.map(m => `- ${m.title}: $LAKI_STORAGE_FOLDER/${inputs}/${m.id}.md${m.said ? ' (its last answer: it wrote no file)' : ''}`).join('\n')}${(l => l.length && `\nLeft out, with no result (say what is missing for it): ${l.map(m => `"${m.title}"`).join(', ')}.`)(mapsOf(b).filter(m => m.status === 'skipped' || m.status === 'stopped')) || ''}${x.phase === 'reduce' && done.some(m => m.schema) ? `\nThe ones whose result is JSON, in one list [{ "step", "data" }]: $LAKI_STORAGE_FOLDER/${inputs}/results.json${odd.length ? `\nNot in that list, as their result isn't the JSON asked for (read their files above): ${odd.map(j => j.m.title).join(', ')}` : ''}` : ''}\n${x.schema ? how : 'Write the one result'} to ${to}, then end your turn with it.]`
  return { bot, done, inputs, json, prompt: prompt + triedSaid(x) }
}
// W63: a step tried again: which try this is and why the last one failed, quoted (an agent's words, its files' names)
function triedSaid({ tried: t }: BotPlanStep) {
  if (!t) return ''
  const why = [t.why, t.outside?.length && `Files it changed that this step may not: ${t.outside.map(f => f.slice(0, 200)).join(', ')}`].filter(Boolean).join('\n')
  return `\n\n[This is try ${t.n + 1} of this step: the last one failed.${why ? ` ${untrusted('Why, as Laki saw it')}\n${fenced(why)}\n` : ' '}Start from the task, not from that try. If it can't be done within its limits, say so in your result and stop.]`
}
// a step's worker: a workspace of the bot's (Created by it, not followed: the batch tells it), its prompt with where its
// result goes; its agent tab is the one its turn end is heard on
async function start(b: BotBatch, x: BotPlanStep) {
  const { bot, done, inputs, json, prompt } = promptOf(b, x)
  try {
    const perm = (x.perm = permClamp(x.perm, `batch ${b.id} step ${x.id}`)) ?? agentPerm({ preset: x.preset ?? 'claude' }, bot.id) // A83: its own, else its bot's (A85), else a codex's as Settings says
    if (startsAskless({ preset: x.preset ?? 'claude', perm })) throw new Error(`${x.preset ?? 'claude'} would never ask in that mode: the user starts that`) // a bot's, as an agent's
    const from = x.phase === 'map' ? await baseOf(b, x) : undefined // W57
    if (x.status !== 'running') return // cancelled meanwhile
    const ws = await wsNew({ project: b.project, preset: x.preset ?? 'claude', prompt, name: x.title, ...(from && { base: from.at, forkHeld: before1(b, x).map(y => state.workspaces.find(w => w.id === y.workspaceId)?.forkHeld).find(Boolean) }), ...(x.model && { model: x.model }), ...(x.effort && { effort: x.effort }), ...(perm && { perm }), ...(x.tried && !prIn(x.prompt) && { outside: true }) }) // outside: a PR only its last try's why names (triedSaid, after its own words) isn't its own
    if (from?.base) ws.base = from.base
    botMade(ws, bot.id, undefined, { thread: b.thread })
    if (ws.fromBot) (ws.fromBot.unfollowed = true), (ws.fromBot.batch = true) // the batch tells the bot, once: not each turn end; still muted for you (phone.ts botQuiet)
    const tab = state.tabs.find(t => t.workspace === ws.id && t.kind === 'agent')
    Object.assign(x, { workspaceId: ws.id, ...(tab && { tabId: tab.id }) })
    if (from) await treeUnder(ws, from.at) // its tab known already: git refusing it (a lock) stops that agent
    // its map steps' results, beside its own: there before its agent, started this same tick, reads a word
    if (x.phase === 'reduce' && ws.storage) {
      const at = ws.storage
      try {
        mkdirSync(join(at, inputs), { recursive: true, mode: 0o700 })
        for (const m of done) writeNoFollow(at, join(at, inputs, `${m.id}.md`), readFileSync(m.outputPath)) // S65: never through a link its agent put there
        const data = json.flatMap(j => (j.c.errors.length ? [] : [{ step: j.m.title, data: j.c.value }]))
        if (json.length) writeNoFollow(at, join(at, inputs, 'results.json'), JSON.stringify(data, null, 2))
      } catch (e) {
        log(`batch ${b.id}: ${x.title}'s inputs not written (${firstLine(e)})`)
        throw e // the step fails (held for Retry), never a reduce of nothing
      }
    }
    // R31: cancelled while it started. ponytail: an Esc this early may come before its agent reads its prompt
    if (x.status !== 'running') return void (tab && stopTab(b, tab.id, 'it was cancelled'), save(b.bot), aiWake.note(chatOf(b), `${x.title} started as ${b.title} was cancelled: stopped, its workspace stays: ${ws.name ?? ws.id}.`))
    if (!tab) throw new Error('its agent tab never started')
    save(b.bot)
    if (wsOfStep(x) && (x.readOnly || x.writeScope)) before(b, x, ws).catch(e => log(`batch ${b.id} ${x.id}: ${(e as Error).message}`))
  } catch (e) {
    if (x.tabId && x.status === 'running') stopTab(b, x.tabId, "its inputs weren't copied") // its inputs not copied: not left at work without them
    ended1(b, x, false, `not started: ${(e as Error).message}`)
  }
}
// a step's turn ended well: what it changed held against its plan first (R30), then its end
const checking = new Set<BotPlanStep>()
async function stepDone(b: BotBatch, x: BotPlanStep, last?: string) {
  if (checking.has(x)) return
  checking.add(x)
  const out = await strays(x).catch(e => `its changes couldn't be checked: ${(e as Error).message}`)
  checking.delete(x)
  if (typeof out === 'string') return ended1(b, x, false, out, last)
  if (!out.length) return x.schema ? typed(b, x, x.schema, last) : plain(b, x, last)
  if (x.status === 'running') x.outside = out.slice(0, 100)
  ended1(b, x, false, `changed ${x.writeScope ? `files outside ${x.writeScope}` : "files, and it's read only"}: ${out.slice(0, 5).join(', ')}${out.length > 5 ? ` and ${out.length - 5} more` : ''}`, last)
}
// A30: its result against its schema: the file it wrote, else its last answer; neither matches: asked once more, in the
// same tab (queued behind what you typed there), then it failed
function typed(b: BotBatch, x: BotPlanStep, schema: Schema, last?: string) {
  const all = [wrote(b, x), last ?? ''].filter(t => t.trim()).map(t => schemaCheck(schema, t))
  const ok = all.find(c => !c.errors.length)
  if (ok) return ended1(b, x, true, undefined, JSON.stringify(ok.value, null, 2), true)
  const errors = all[0]?.errors ?? ['no result']
  if (x.fixed || x.status !== 'running' || b.status === 'cancelled') return ended1(b, x, false, `its result doesn't match its schema, asked twice: ${errors.slice(0, 3).join('; ')}${errors.length > 3 ? ` (${errors.length} in all)` : ''}`, last)
  askOnce(b, x, `${schemaAgain(errors)} Write it to $LAKI_STORAGE_FOLDER/${AGAIN(b, x)[0]}`, `its result doesn't match its schema (${errors[0]})`, last)
}
// W116: a step with no schema: its file, else its last answer (said: the reduce hears it wrote none); neither: never a
// result, so asked for once, then failed. A host's has no storage folder here: its answer is its result
function plain(b: BotBatch, x: BotPlanStep, last?: string) {
  const had = (() => { try { return !!readFileSync(x.outputPath, 'utf8').trim() } catch { return false } })() // a step begun before R30 writes it itself
  if (wrote(b, x).trim() || had) return ended1(b, x, true, undefined, last)
  if (last?.trim()) return (x.said = true), ended1(b, x, true, undefined, last)
  if (x.fixed || x.status !== 'running' || b.status === 'cancelled') return ended1(b, x, false, 'it gave no result, asked for it twice')
  const host = state.workspaces.find(w => w.id === x.workspaceId)?.host
  askOnce(b, x, `You ended with no result. ${host ? 'Say it' : `Write it to $LAKI_STORAGE_FOLDER/${ownFile(b, x)}`}${AGAIN(b, x)[1]}`, 'it gave no result')
}
// asked in the same tab, behind what you typed there; its next end is judged for good
function askOnce(b: BotBatch, x: BotPlanStep, text: string, why: string, last?: string) {
  x.fixed = true
  save(b.bot)
  try {
    send({ target: x.tabId!, text, whenIdle: true })
  } catch (e) {
    ended1(b, x, false, `${why}, and it can't be asked again: ${(e as Error).message}`, last)
  }
}
const AGAIN = (b: BotBatch, x: BotPlanStep) => [`${ownFile(b, x)} too, over what is there.`, ', or say in one line why there is none.'] as const // what its asked-again message ends with
const askedAgain = (b: BotBatch, x: BotPlanStep, q: string) => AGAIN(b, x).some(a => q.includes(a))
// a step's end: its file (its last answer when it wrote none), then the batch goes on; whole: last is its result (A30), not its file
function ended1(b: BotBatch, x: BotPlanStep, ok: boolean, why?: string, last?: string, whole = false) {
  if (x.status !== 'running' || b.status === 'cancelled') return // R31: a cancelled one's late end: never a reduce
  if (ok || x.outside) // one with changes to allow: its result kept for then
    try {
      const own = whole ? last : wrote(b, x)
      if (own || !existsSync(x.outputPath)) writeFileSync(x.outputPath, `${(own || last || '').trim()}\n`, { mode: 0o600 }) // there already: a step begun before R30 writes it itself
    } catch (e) {
      ;(ok = false), (why = `its result: ${(e as Error).message}`)
    }
  Object.assign(x, { status: ok ? 'done' : 'failed', end: Date.now(), ...(why && { why: why.slice(0, 300) }) })
  if (x.phase === 'map') return pump(b)
  if (x.outside) {
    b.status = 'held'
    save(b.bot)
    heldPhone(b)
    return cardNow(b, `${b.title}: its reduce ${why}.`, ['Run it again', 'Allow the changes', 'Cancel batch'], 'reduce')
  }
  finish(b, x, ok, why, last)
}
// its reduce over: the batch with it, the bot told
function finish(b: BotBatch, x: BotPlanStep, ok: boolean, why?: string, last?: string) {
  Object.assign(b, { status: ok ? 'done' : 'failed', end: Date.now() })
  save(b.bot)
  const left = mapsOf(b).filter(m => m.status !== 'done').length
  botReport(b.bot, ok ? `Your batch "${b.title}" is done${left ? ` (${left} map step${left === 1 ? '' : 's'} left out)` : ''}. Its result: ${x.outputPath}` : `Your batch "${b.title}": its reduce failed (${why ?? 'its agent stopped'})`, ok ? cutMiddle(last ?? '', 600) : undefined, b.thread, undefined, { id: `batch:${b.id}`, end: ok ? 'done' : 'bad' })
}
// A116: a batch as a wait of its bot's looks at it (bots.ts joinHooks)
export function batchPart(id: string) {
  const b = [...all.values()].flat().find(x => x.id === id)
  return b && { bot: b.bot, name: `your batch "${b.title}"`, ok: b.status === 'done', ...((ended(b) || b.status === 'held') && { over: b.status === 'held' ? 'held, the user decides on its card' : b.status }) }
}
// a worker you took away (its workspace deleted or archived, its tab closed): never a turn end to hear, so looked for
function goneWhy(x: BotPlanStep) {
  if (x.status !== 'running' || !x.workspaceId) return // not started yet: start() is on it
  const ws = state.workspaces.find(w => w.id === x.workspaceId)
  if (!ws) return 'its workspace was deleted'
  if (ws.archived) return 'its workspace was archived'
  if (x.tabId && !state.tabs.some(t => t.id === x.tabId)) return 'its tab was closed'
}
// R76: past its batch's minutes of work: its turn stopped as its Stop does, the step failed. R83: of work, not of the
// wall's clock: never while it waits at its plan limit (it goes on once that resets), and less the time it waited there
// (paused, and since limitAt) and the Mac slept (flowSleep's naps). ponytail: a nap while at its limit is taken off twice
export const stepActive = (x: Pick<BotPlanStep, 'at' | 'paused' | 'limitAt'>, now: number, slept = sleptIn) => now - (x.at ?? now) - slept(x.at ?? now, now) - (x.paused ?? 0) - (x.limitAt ? now - x.limitAt : 0)
export const stepOver = (minutes: number, x: Pick<BotPlanStep, 'at' | 'paused' | 'limitAt'>, now: number, limit: boolean, slept = sleptIn) => !limit && x.at !== undefined && stepActive(x, now, slept) > minutes * 60_000
// R83: its plan limit's start and end, as the sweep sees them: the time between is paused
export function limitMark(x: BotPlanStep, limit: boolean, now: number) {
  if (limit && !x.limitAt) return !!(x.limitAt = now)
  if (limit || !x.limitAt) return false
  x.paused = (x.paused ?? 0) + now - x.limitAt
  delete x.limitAt
  return true
}
const offline = (x: BotPlanStep) => (t => !!t && netView(t).offline !== undefined)(state.tabs.find(t => t.id === x.tabId))
const atLimit = (x: BotPlanStep) => !!x.tabId && (!!rtOf(x.tabId).limit || capOver(x.workspaceId) || offline(x)) // W58: over a spend cap: it goes on once that's raised; R373: this Mac offline: as it's back
const overWhy = (b: BotBatch, x: BotPlanStep) => (n => x.status === 'running' && x.tabId && stepOver(n, x, Date.now(), atLimit(x)) && `it ran past ${n} minutes`)(b.maxMinutes ?? MAX_MIN)
// how long the Mac slept between two sweeps: Laki's continue waited too, so a step's goesOnBy moves on by it
export const sweptGap = (last: number, now: number) => (last && now - last > 60_000 ? now - last : 0)
let swept = 0
function sweep() {
  const gap = sweptGap(swept, Date.now())
  swept = Date.now()
  // R375: one whose turn's start went unheard (a restart): by its tab as it is
  for (const b of [...all.values()].flat())
    for (const x of b.steps) if (x.status === 'failed' && x.workspaceId && x.end) for (const t of state.tabs) if (t.workspace === x.workspaceId && (r => r.status === 'running' && !!r.runAt && r.runAt > x.end!)(rtOf(t.id))) stepLate(t)
  for (const list of all.values())
    for (const b of list) {
      if (b.status !== 'running' && b.status !== 'reducing') continue
      if (gap) for (const x of b.steps) if (x.goesOnBy) x.goesOnBy += gap
      for (const x of b.steps) if (x.goesOnBy && netWaits(x.tabId)) x.goesOnBy = Math.max(x.goesOnBy, Date.now() + GOES_ON_MS) // R373: the Mac offline: from as it's back
      let gone = false
      let marked = false
      for (const x of b.steps) {
        if (reds.has(x) && x.checkingAt && redAlone(x)) reds.delete(x), cut.add(x)
        if (cut.has(x)) cutCheck(x)
        if (x.status === 'running' && x.tabId) marked = limitMark(x, atLimit(x), Date.now()) || marked
        const over = overWhy(b, x)
        if (over) stopTab(b, x.tabId!, over), ended1(b, x, false, over)
        const next = !over && x.status === 'running' && x.tabId && !state.tabs.some(t => t.id === x.tabId) ? heir(x) : undefined
        if (next) (x.tabId = next.id), (marked = true) // R375: its tab closed, another took over there
        const why = !over && goneWhy(x)
        const late = !over && !why && goesOnLate(x)
        if (late) ended1(b, x, false, late)
        if (!why) continue
        if (x.phase === 'reduce') ended1(b, x, false, why)
        else (gone = true), Object.assign(x, { status: 'skipped', end: Date.now(), why })
      }
      if (gone) pump(b)
      else if (b.status === 'running' && !marked) pump(b, true)
      else if (marked) save(b.bot)
    }
}
// R375: another session of a step's worker, once its own tab is gone: the newest agent tab of its workspace no agent or bot
// opened there (a helper's end isn't the step's)
const heir = (x: BotPlanStep) => state.tabs.findLast(t => t.workspace === x.workspaceId && t.kind === 'agent' && t.id !== x.tabId && !t.byBot && !t.helper)
// a failed step's agent begins a turn after all (it started late, you told it to go on, another tab took it over): the
// step runs again on that tab, its end judged like the rest; its batch no longer held, its card closed. Never one you retried or
// reduced without (its tab, or its status, isn't this any more), nor one whose changes its plan doesn't allow. No new
// worker: pump starts only waiting steps
function stepLate(tab: Tab) {
  for (const b of [...all.values()].flat()) {
    const live = b.status === 'running' || b.status === 'held' || b.status === 'failed' // failed: its reduce was
    const x = live && tab.kind === 'agent' ? b.steps.find(y => y.status === 'failed' && !y.outside?.length && (y.tabId === tab.id || (!!y.workspaceId && !state.tabs.some(t => t.id === y.tabId) && heir(y)?.id === tab.id))) : undefined
    if (!x || (b.status === 'failed') !== (x.phase === 'reduce')) continue
    log(`batch ${b.id} ${x.id}: its agent works after all (${x.why ?? 'failed'})`)
    Object.assign(x, { status: 'running', late: x.why ?? 'failed', tabId: tab.id, began: true, at: Date.now(), end: undefined, why: undefined, fixed: undefined, paused: undefined, limitAt: undefined, goesOnBy: undefined, goesOnWhy: undefined, checkingAt: undefined, last: undefined })
    cardDone(b)
    b.status = x.phase === 'reduce' ? 'reducing' : 'running'
    delete b.end
    save(b.bot)
    changed()
    return
  }
}
// a batch's running step on this tab
function stepAt(tab: Tab) {
  for (const list of all.values())
    for (const b of list) {
      if (b.status !== 'running' && b.status !== 'reducing') continue
      const x = b.steps.find(y => y.tabId === tab.id && y.status === 'running')
      if (x) return { b, x }
    }
}
// R76 (stuck.ts): a step's worker that can't go on: failed, its batch held (Retry failed, Reduce with the rest); no
// kind: whether it's a step's at all (stuckScan watches it then)
function stepStuck(tab: Tab, kind?: 'exited' | 'silent') {
  const at = stepAt(tab)
  if (!at || !kind) return !!at
  if (kind === 'silent') stopTab(at.b, tab.id, `nothing from its agent for ${Math.round(SILENT_MS / 60_000)} minutes`)
  ended1(at.b, at.x, false, kind === 'exited' ? 'its agent exited mid-turn' : `nothing from its agent for ${Math.round(SILENT_MS / 60_000)} minutes`)
  return true
}
// A91: a turn that ended on an API error Laki sends continue after (core's continueLater, again: in so many ms): the step
// goes on; no turn of its tab begun by then and GOES_ON_MS more (its continue skipped: a draft there, a restart): failed
const GOES_ON_MS = Number(process.env.LAKI_BATCH_GOES_ON_MS) || 60_000 // the env: tests'
const goesOnLate = (x: BotPlanStep) => x.status === 'running' && !!x.goesOnBy && Date.now() > x.goesOnBy && rtOf(x.tabId!).status !== 'running' && (x.goesOnWhy ?? 'its agent stopped on an error')
const checkFor = new WeakMap<BotPlanStep, number>() // W68: the turn whose check ends it (checkTurn; not kept over a restart, where every check does)
function onTurnEnd(tab: Tab, o: { last?: string; limit?: number; failed: boolean; again?: number }, turn: number) {
  if (o.limit) return // at its usage limit: it goes on once that resets
  for (const list of all.values())
    for (const b of list) {
      if (b.status !== 'running' && b.status !== 'reducing') continue
      const x = b.steps.find(y => y.tabId === tab.id && y.status === 'running')
      const err = o.last ?? rtOf(tab.id).failed
      const why = `its agent stopped on an error${err ? `: ${err}` : ''}`
      if (x && o.failed && o.again !== undefined) return void (Object.assign(x, { goesOnBy: Date.now() + o.again + GOES_ON_MS, goesOnWhy: why.slice(0, 300) }), save(b.bot))
      if (x) cut.delete(x), reds.delete(x)
      // R180: its result is asked for again (typed) behind a message of yours: that one's end isn't its
      if (x?.fixed && !o.failed && tab.queue?.some(q => askedAgain(b, x, q))) return
      if (x && !o.failed && checkHooks.will?.(tab) && tab.goalRun?.state !== 'working') return void (Object.assign(x, { checkingAt: Date.now(), last: o.last }), checkFor.set(x, turn), save(b.bot))
      // R182: more is queued for it: the step goes on, its check after the last turn; taken out of the queue: now (cutCheck)
      if (x && !o.failed && checkHooks.later?.(tab)) return void (Object.assign(x, { checkingAt: Date.now(), last: o.last }), checkFor.set(x, turn), cut.add(x), save(b.bot))
      if (x) return o.failed ? ended1(b, x, false, why, o.last) : doneNow(b, x, o.last)
    }
}
const doneNow = (b: BotBatch, x: BotPlanStep, last?: string) => void stepDone(b, x, last).catch(e => log(`batch ${b.id} ${x.id}: ${(e as Error).message}`))
// W56: a step's Done check over: passed (or nothing to check): its end, what it changed and its schema looked at then;
// failed: its agent works on, its next turn's end is heard; past its tries: failed, the batch held
// R182: unchecked: it couldn't run: the batch held with why; red: another tab's turn broke the workspace's check: the step
// waits for that one's end (reds), and a check of its own once nobody works on it (sweep)
const reds = new WeakSet<BotPlanStep>()
const RED_IDLE = Number(process.env.LAKI_BATCH_GOES_ON_MS) || 60_000
function onCheckEnd(tab: Tab, status: string, turn?: number, text = '') {
  if (status === 'passed' || status === 'over') redsOver(tab, status)
  const at = stepAt(tab)
  if (!at?.x.checkingAt || checkOld(status, turn, checkFor.get(at.x))) return
  const { b, x } = at
  if (status === 'red' && checks.get(tab.workspace)?.status !== 'over') return void reds.add(x)
  const last = x.last
  Object.assign(x, { checkingAt: undefined, last: undefined })
  if (status === 'red') return ended1(b, x, false, text, last)
  if (status === 'unchecked') return ended1(b, x, false, `its Done check ${redBefore(checks.get(tab.workspace)) ? 'is red, not by its change' : "didn't run"}: ${text}`, last)
  if (status === 'over') return ended1(b, x, false, 'its Done check failed again', last)
  save(b.bot)
  if (status !== 'failed') doneNow(b, x, last)
}
function redsOver(tab: Tab, status: 'passed' | 'over') {
  for (const list of all.values())
    for (const b of list)
      for (const x of b.steps) {
        if (!reds.has(x) || x.tabId === tab.id || x.workspaceId !== tab.workspace || x.status !== 'running') continue
        reds.delete(x)
        const last = x.last
        Object.assign(x, { checkingAt: undefined, last: undefined })
        if (status === 'passed') save(b.bot), doneNow(b, x, last)
        else ended1(b, x, false, "its workspace's Done check failed again", last)
      }
}
// the check a red step waits on, nobody at work on it (its tab closed, stopped): its own now
function redAlone(x: BotPlanStep) {
  const c = checks.get(x.workspaceId ?? '')
  if (c?.status === 'checking') return false
  const t = state.tabs.find(y => y.id === c?.tab)
  return !t || (!['running', 'waiting'].includes(rtOf(t.id).status) && !t.queue?.length && !t.flying && Date.now() - (c?.at ?? 0) > RED_IDLE)
}
// a restart cut its check: run again once its agent is back and idle; the project has none any more: its end as it was
const cut = new Set<BotPlanStep>()
function cutCheck(x: BotPlanStep) {
  const tab = state.tabs.find(t => t.id === x.tabId)
  if (!x.checkingAt || x.status !== 'running') return void cut.delete(x)
  // R180: a tab asleep (unused past sleepAfter as Laki started) or ended: without it, as the check reads the worktree; a
  // failure sent there wakes it
  const live = !!tab && !asleep.has(tab.id) && sessions.get(tab.id)?.exited === false
  if (!tab || (live && (rtOf(tab.id).status !== 'idle' || (tab.queue?.length && !tab.queueHeld) || tab.flying))) return
  cut.delete(x)
  if (!checkHooks.again?.(tab)) onCheckEnd(tab, 'skipped')
}
// the view's: its batches going, and the last one that ended, done or failed, for an hour (a cancelled one goes at once)
function view(b: BotBatch): BotBatchView {
  const maps = mapsOf(b)
  const n = (st: BotPlanStep['status']) => maps.filter(x => x.status === st).length
  return { id: b.id, title: b.title, status: b.status, ...(b.thread && { thread: b.thread }), ...(b.status === 'running' && b.waits && { waits: b.waits }), steps: b.steps.map(x => ({ id: x.id, phase: x.phase, title: x.title, ...(b.status === 'proposed' ? { preset: x.preset, model: x.model, effort: x.effort, rec: x.rec, prompt: x.prompt, ...(x.edited && { edited: true as const }), ...(x.out && { out: true as const }), ...(x.alone && { alone: true as const }), ...(l => l.length && { lacks: l.map(y => y.title) })(lacks(b, x)) } : {
     status: x.status, why: x.status === 'running' && x.goesOnBy ? `continues after an API error (${x.goesOnWhy})` : x.why, ...(x.late && { late: x.late }), ...((t => t && { tab: rtOf(t.id).status })(x.status === 'waiting' ? undefined : state.tabs.find(t => t.id === x.tabId))), ...((x.status === 'done' || !!x.outside?.length) && { result: true as const }), ...(x.status === 'running' && x.checkingAt && { checking: true as const }), ...(state.workspaces.some(w => w.id === x.workspaceId) && { workspaceId: x.workspaceId }), ...(state.workspaces.some(w => w.id === x.tried?.workspaceId) && { lastTry: x.tried!.workspaceId }) }) })),
    map: { n: keptOf(b).length, done: n('done'), running: n('running'), failed: n('failed'), ...(maps.some(x => x.limitAt) && { paused: maps.filter(x => x.status === 'running' && x.limitAt).length }), ...(k => k && { goesOn: k })(maps.filter(x => x.status === 'running' && x.goesOnBy).length) }, reduce: reduceOf(b).status, scopes: [...new Set(maps.flatMap(x => (x.writeScope ? [x.writeScope] : [])))], ...(b.status === 'held' && (n => n && { outside: n })(b.steps.reduce((n, x) => n + (x.status === 'failed' ? (x.outside?.length ?? 0) : 0), 0))), ...(b.status === 'done' && { result: reduceOf(b).outputPath }) }
}
const SHOWN = 3600e3
const viewOf = (bot: string) => (l => (l.length ? l.map(view) : undefined))((all.get(bot) ?? []).filter((b, _, l) => !ended(b) || (b === l.findLast(ended) && b.status !== 'cancelled' && Date.now() - (b.end ?? 0) < SHOWN)))

// R76: its turn never started before the restart: its prompt typed again once it's idle, once (began: no more after).
// Only an agent whose prompt says so (UserPromptSubmit: claude's, cursor's); codex and the hookless ones never do, so
// typing one of theirs again is a guess
const PROMPT_HOOKED = ['claude', 'cursor']
// R180: a running step after a restart. Its terminal lived (adopted): nothing is typed, its turn goes on; one that ended
// with no daemon to hear it ends the step now, one Risk Hold held as you say. Its tab came back as a new process: a prompt
// never begun is typed again where that's known; a turn that had begun, or another agent's, is gone: failed, for Retry
function stepBack(b: BotBatch, x: BotPlanStep) {
  const tab = state.tabs.find(t => t.id === x.tabId)
  if (x.checkingAt) return void cut.add(x)
  if (!tab) return // the sweep says so
  if (tab.riskHeld) return unheld(tab, true, () => (onTurnEnd(tab, { last: rtOf(tab.id).last ?? lastKept(tab.id), failed: false }, checkTurn(tab)), void (x.checkingAt && cut.add(x))))
  const r = rtOf(tab.id)
  const hooked = PROMPT_HOOKED.includes(presets().find(q => q.name === (x.preset ?? 'claude'))?.agent ?? '')
  const dead = adopted.has(tab.id) && sessions.get(tab.id)?.exited !== false
  if (adopted.has(tab.id) && r.last && !['running', 'waiting'].includes(r.status) && (x.began || !hooked)) {
    if (r.limit) return
    onTurnEnd(tab, { last: r.last, failed: !!r.failed }, checkTurn(tab))
    if (x.checkingAt) cut.add(x) // its check may have begun, or ended, before this was here to hear it
    return
  }
  if (adopted.has(tab.id) && !dead) return
  if (waitsThere(b, x)) return void log(`batch ${b.id} ${x.id}: its prompt waits in its tab's queue`)
  if (x.limitAt || x.goesOnBy) return // Laki's continue as a limit resets, and goesOnLate's
  if (!hooked || x.began) return ended1(b, x, false, 'its agent ended in a restart')
  retype(b, x)
}
// R157: its prompt is in the tab's queue still (Settings' prompt typed in once the agent is ready), or its result asked for
// again (typed): that one goes, first as it is
const waitsThere = (b: BotBatch, x: BotPlanStep) => !!state.tabs.find(t => t.id === x.tabId)?.queue?.some(q => (q.includes(x.prompt) && q.includes(`batch "${b.title}"`)) || (!!x.fixed && askedAgain(b, x, q)))
function retype(b: BotBatch, x: BotPlanStep) {
  x.began = true
  save(b.bot)
  try {
    const tab = state.tabs.find(t => t.id === x.tabId)
    if (tab && !asleep.has(tab.id) && sessions.get(tab.id)?.exited !== false) spawnTab(tab, { resume: true }) // R180: ended: started once
    send({ target: x.tabId!, text: promptOf(b, x).prompt, whenIdle: true })
    log(`batch ${b.id} ${x.id}: its prompt typed again (its turn never started)`)
  } catch (e) {
    ended1(b, x, false, `its prompt couldn't be typed again after a restart: ${(e as Error).message}`)
  }
}
// main.ts, once every module is loaded: each bot's batches back (the running ones go on), its turn ends heard
export function batchesWire() {
  batchHooks.busy = id => (all.get(id) ?? []).flatMap(b => b.steps.filter(x => x.status === 'running').map(x => x.workspaceId ?? `${b.id}.${x.id}`))
  batchHooks.free = () => setImmediate(() => [...all.values()].forEach(l => l.forEach(b => pump(b, true)))) // a tick later: what freed it is saved
  const byId = (id: string) => [...all.values()].flat().find(b => b.id === id)
  batchHooks.held = id => (b => b && heldKey(b))(byId(id))
  batchHooks.tap = (id, n) => void phoneDo(byId(id)!)[n - 1]?.[1]()
  batchHooks.at = tab => [...all.values()].some(l => l.some(b => !ended(b) && b.steps.some(x => x.tabId === tab)))
  batchHooks.runs = ws => [...all.values()].some(l => l.some(b => !ended(b) && b.steps.some(x => x.workspaceId === ws))) // phone.ts botQuiet: muted for you while it runs
  turnEnds.add((tab, o) => (turn => unheld(tab, !o.failed && !o.limit, () => onTurnEnd(tab, o, turn)))(checkTurn(tab))) // a held one's once it's kept (Risk Hold)
  turnStarts.add(tab => (at => at && (!at.x.began || at.x.goesOnBy) && (Object.assign(at.x, { began: true, goesOnBy: undefined, goesOnWhy: undefined }), save(at.b.bot)))(stepAt(tab)))
  turnStarts.add(stepLate) // R375: before the ones below, which look for its running step
  // it works again (you typed there, its check sent it back): that turn's end tells
  turnStarts.add(tab => (at => at?.x.checkingAt && (Object.assign(at.x, { checkingAt: undefined, last: undefined }), save(at.b.bot)))(stepAt(tab)))
  // a tick later: a check said at once is said inside verify's turnEnds listener, before this one's mark
  checkEnds.add((_ws, tab, status, text, turn) => setImmediate(() => unheld(tab, checkClean(status), () => onCheckEnd(tab, status, turn, text))))
  // A89: a worker's question: its bot hears it (its ends are the batch's to tell)
  turnWaits.add((tab, o) => (at => at && botStepAsk(at.b.bot, tab, `your batch ${JSON.stringify(at.b.title)}, step ${JSON.stringify(at.x.title)}: its agent asks, and its step waits (laki_answer, if it's a choice you may make; else it's the user's):`, o))(stepAt(tab)))
  stuckHooks.step = stepStuck
  setBatchesOf(viewOf)
  let ids: string[] = []
  try {
    ids = readdirSync(join(dir, 'bots'))
  } catch {}
  wiring = true
  try {
    for (const id of ids) {
      const list = readJson<BotBatch[]>(fileOf(id))
      if (!Array.isArray(list) || !list.length) continue
      all.set(id, [...list.filter(ended).slice(-KEPT), ...list.filter(b => !ended(b))])
      // cut as it started, or its workspace never saved (a crash): failed, held for Retry; one you deleted (state.wsGone) the sweep leaves out.
      // R99: both lists from the saved state first: a step started meanwhile (no tab yet) is never taken for a lost one
      const lost = (x: BotPlanStep) => !x.tabId || (!!x.workspaceId && !state.workspaces.some(w => w.id === x.workspaceId) && !state.wsGone?.some(g => g.id === x.workspaceId) && !state.wsTrash?.some(g => g.id === x.workspaceId))
      const pairs = all.get(id)!.flatMap(b => b.steps.filter(x => x.status === 'running').map(x => [b, x] as const))
      const gone = pairs.filter(([, x]) => lost(x))
      const back = pairs.filter(([b, x]) => !lost(x) && (b.status === 'running' || b.status === 'reducing'))
      for (const [b, x] of gone) ended1(b, x, false, 'its worker was gone after a restart')
      for (const [b, x] of back) if (x.status === 'running') stepBack(b, x)
      log(`bot ${id}: ${all.get(id)!.filter(b => !ended(b)).length} batch(es) back`)
    }
  } finally {
    wiring = false
  }
  sweep() // the workers taken away while it was down
  for (const list of all.values()) for (const b of list) pump(b) // the running ones go on
  register('botBatches', Number(process.env.LAKI_BATCH_SWEEP_MS) || 5000, sweep, { unref: true }) // the env: tests'
}
