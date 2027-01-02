// laki backup / laki restore (Settings › General › Backup): the user's data in one .tgz, by the system's tar (macOS's
// bsdtar, Linux's GNU tar). In it: manifest.json first (the Laki that made it, the state's schema, counts), then
// state.json (the view's state as it is in memory, without this Mac's remote access: MACHINE), notes and To-dos, specs
// and brainstorms, workflows, extensions' folders, Laki AI's chats, the prompt history, the Review tab's unsent comments and
// bots' folders (never a .vault: a bot's secrets stay on this Mac, its vault kept as this Mac restores): KEEP, an allowlist, so the
// extensions' data (R44: not their logs, kept copies nor secrets), workflows' history, and of the workspaces' storage folders
// the browser recordings (storage/<folder>/flows); with artifacts (--artifacts) all they hold. The
// rest of the data folder (daemon.json's token, pty.json, tap-key, Laki AI's keys, accounts, logs, temp files, the
// trash: core.ts' DATA_SECRETS and the like) never goes in. Restore takes only KEEP's names back (anything else in the
// archive, a link or a path out of it, is refused or dropped), refuses one from a newer state schema and, unless
// forced, while agents work; it sets the data it replaces aside in <data>/backup-before-restore-<time>, then the daemon
// restarts (main.ts shutdown calls apply as it stops: nothing else writes the folder by then). The user's alone:
// gates.ts' AGENT_NO, REMOTE_NO and ANSWER_NO
import { spawn } from 'node:child_process'
import { accessSync, closeSync, constants, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statfsSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, resolve, sep } from 'node:path'
import { homedir } from 'node:os'
import { VERSION } from '../shared/version.ts'
import { move, writeAtomic } from '../shared/conn.ts'
import { SCRATCH } from '../shared/storage.ts'
import { BACKUP_DIR } from '../shared/types.ts'
import { agentsBusy, broadcast, changed, log, save, scratchDir, scratchOf, settingsSet, state, STATE_V, view } from './core.ts'
import { alertShow } from './alerts.ts'
import { missedSays } from '../shared/copyMissed.ts'
import { backMark, beforeCopy, beforeMissed, cloneData, missedSet, SKIP } from './beforeUpdate.ts'
import { vaultMissing } from './botVault.ts'
import { BACKUP_KEEP as KEEP, dir, inRig } from './dir.ts'
import { envJson, envKept } from './envKeys.ts'
import { SECRETS_DIR } from './secrets.ts'
import { markRestore, restoreResume, resumeSaid } from './restoreResume.ts'
import { backups, rescueRead, stateBad } from './stateSave.ts'
import { storageRoot } from './storage.ts'
import { type WorkDone, workBackup } from './workBackup.ts'

const MACHINE = ['remote', 'remoteDevices', 'tunnels', 'backupLast', 'sync', 'claudeTokenAt', 'hookPub'] as const // this Mac's remote access and tunnels (R185: its webhooks' address), and its setup-tokens' dates (F88): their keys stay here
// SKIP (beforeUpdate.ts): writeAtomic's temp files, a store set aside, macOS's AppleDouble copies, a bot's vault (its secrets' files: never in an archive), its work folder (what its tools made: clones, packages, a .env); extensions' logs, kept copies and this daemon's launcher
const THEIRS = new Set(['bots', 'widget-data', 'workflow-history', 'shared']) // in KEEP since: a backup without one leaves this Mac's as it is
const STAYS = { bots: 'bots', storage: 'recordings' } as const // R47: such a folder's count in a dry run (the workspaces' storage too; widget-data and workflow-history have none)
export type Counts = Record<'projects' | 'workspaces' | 'notes' | 'specs' | 'workflows' | 'extensions' | 'aiChats' | 'prompts' | 'reviewComments' | 'bots' | 'recordings', number> & { work?: number /* R189 */; scratch?: number /* R190: No project workspaces' files */; artifacts?: number /* files, when they went in */ }
// secrets: the names whose values stay in this Mac's Keychain (envKeys.ts; a bot's vault: bot:<id>:<NAME>), never in the archive
export type Manifest = { laki: string; stateV: number; made: number; counts: Counts; missing?: string[] /* R258: what a failure left out, a line each */; secrets?: { names: string[]; note: string } }

const entries = (d: string) => {
  try {
    return readdirSync(d).filter(n => !n.startsWith('.'))
  } catch {
    return []
  }
}
const json = (f: string) => {
  try {
    return JSON.parse(readFileSync(f, 'utf8'))
  } catch {
    return undefined
  }
}
// what a data folder holds (root: the data folder or a restore's staging), with its state
export function countsOf(root: string, s: { projects?: unknown[]; workspaces?: unknown[] }, folders = entries(join(root, 'storage')).map(n => join(root, 'storage', n))): Counts {
  return {
    projects: s.projects?.length ?? 0,
    workspaces: s.workspaces?.length ?? 0,
    notes: entries(join(root, 'notes')).filter(n => n.endsWith('.json')).length,
    specs: entries(join(root, 'plans')).reduce((n, p) => n + entries(join(root, 'plans', p)).length, 0),
    workflows: entries(join(root, 'workflows')).filter(n => n.endsWith('.md')).length,
    extensions: entries(join(root, 'widgets')).length,
    aiChats: entries(join(root, 'ai-chats')).length + (existsSync(join(root, 'ai-chat.json')) ? 1 : 0),
    prompts: (a => (Array.isArray(a) ? a.length : 0))(json(join(root, 'prompts.json'))),
    bots: entries(join(root, 'bots')).filter(n => n !== 'owner.md').length, // About you's file (bots.ts ownerFile): not a bot
    reviewComments: entries(join(root, 'review-notes')).filter(n => n.endsWith('.json')).reduce((n, f) => n + (a => (Array.isArray(a) ? a.length : 0))(json(join(root, 'review-notes', f))?.notes), 0),
    recordings: folders.reduce((n, d) => n + recordings(d).length, 0),
  }
}
// R44: a workspace's storage folder: its browser recordings (browse.ts browserFlowSave), or every plain file in it, as
// paths in it; not its secrets, its scratch, nor what isn't a plain file (a link: a restore refuses it)
// its agents write there: a folder of it that is a link leads out of it, so nothing is read or put back through one
const linked = (d: string, file: string) => {
  for (let p = dirname(file); p !== '.'; p = dirname(p)) if (lstatSync(join(d, p), { throwIfNoEntry: false })?.isSymbolicLink()) return true
  return false
}
const recordings = (d: string) => (linked(d, join('flows', '_')) ? [] : entries(join(d, 'flows'))).filter(n => n.endsWith('.json') && lstatSync(join(d, 'flows', n), { throwIfNoEntry: false })?.isFile()).map(n => join('flows', n))
function filesOf(d: string, at = '', ws = false /* R190: a workspace's own folder: not what's fetched or built from the rest, nor its git */): string[] {
  let l: import('node:fs').Dirent[] = []
  try {
    l = readdirSync(join(d, at), { withFileTypes: true })
  } catch {}
  return l.flatMap(e => (e.isDirectory() ? (e.name === SECRETS_DIR || e.name === '.vault' || (ws ? e.name === 'node_modules' || e.name === '.git' : !at && e.name === SCRATCH) ? [] : filesOf(d, join(at, e.name), ws)) : e.isFile() && !e.name.startsWith('._') && !e.name.endsWith('.tmp') ? [join(at, e.name)] : []))
}
const folders = (s: { workspaces?: { storage?: string }[] } = state) => (s.workspaces ?? []).flatMap(w => (w.storage && existsSync(w.storage) ? [w.storage] : []))
// what --artifacts would add: files and their bytes. One file under two names (a hard link) goes in once: a restore
// takes none
type Found = { folder: string; file: string; bytes: number; at: number }
function artifactsOf(from = folders(), ws = false, seen = new Set<string>()) {
  const files: Found[] = []
  for (const folder of from)
    for (const file of filesOf(folder, '', ws)) {
      const st = lstatSync(join(folder, file), { throwIfNoEntry: false })
      if (!st?.isFile() || (st.nlink > 1 && seen.size === seen.add(`${st.dev}:${st.ino}`).size)) continue
      files.push({ folder, file, bytes: st.size, at: st.mtimeMs })
    }
  return { files, bytes: sum(files) }
}
const sum = (l: Found[]) => l.reduce((n, f) => n + f.bytes, 0)
// R190: No project's workspaces, archived ones too: their folders under scratch/ hold the only copy of their files. The
// newest go first, SCRATCH_MAX in all unless --artifacts; left: what didn't fit or can't be read (a container's: tar would
// fail the whole backup over it), said with its size. A folder that is a
// link (an agent's) leads out of it: not read. ponytail: a .git there stays out (without its objects it's no repo)
const SCRATCH_MAX = Number(process.env.LAKI_BACKUP_SCRATCH) || 200 << 20
const scratches = () => state.workspaces.filter(w => scratchOf(w) && dirname(w.path) === scratchDir() && lstatSync(w.path, { throwIfNoEntry: false })?.isDirectory()).map(w => w.path)
const readable = (f: Found) => {
  try {
    return accessSync(join(f.folder, f.file), constants.R_OK), true
  } catch {
    return false
  }
}
function scratchFiles(all: boolean, seen?: Set<string>) {
  const { files } = artifactsOf(scratches(), true, seen)
  let room = all ? Infinity : SCRATCH_MAX
  const [into, left]: Found[][] = [[], []]
  for (const f of files.sort((a, b) => b.at - a.at)) f.bytes <= room && readable(f) ? ((room -= f.bytes), into.push(f)) : left.push(f)
  const unread = left.filter(f => !readable(f)).length
  return { files: into, left: left.length ? { files: left.length, bytes: sum(left) } : undefined, unread }
}

// the system's tar; COPYFILE_DISABLE: macOS's tar adds no ._ copies of extended attributes
export function tar(args: string[], ms = 10 * 60_000, env: NodeJS.ProcessEnv = {}): Promise<string> {
  return new Promise((res, rej) => {
    const p = spawn('tar', args, { env: { ...process.env, COPYFILE_DISABLE: '1', ...env }, stdio: ['ignore', 'pipe', 'pipe'], timeout: ms })
    let out = ''
    let err = ''
    p.stdout.setEncoding('utf8').on('data', d => (out += d)) // its file names: a character split between two reads kept whole
    p.stderr.setEncoding('utf8').on('data', d => (err += d))
    p.on('error', e => rej(new Error(`tar: ${e.message}`)))
    p.on('close', code => (code === 0 ? res(out) : rej(Object.assign(new Error(`tar: ${err.trim().split('\n')[0] || `exit ${code}`}`), { code, stderr: err }))))
  })
}
// R119: GNU tar exits 1 when a file was written to (a bot's log) or went while it read it, the archive whole: how many,
// when that's all it said (LC_ALL=C: in English); undefined: another reason. R190: a file of a workspace's folder that went
// since it was listed (its agent is at work there) is no failure either: both tars' words, GNU's exit 2
const WENT = /: (?:scratch|storage)\/.*: Cannot stat: No such file or directory$/
export function changedOnly(e: { code?: unknown; stderr?: unknown }): number | undefined {
  const said = String(e.stderr ?? '').split('\n').filter(l => l.trim())
  const files = said.filter(l => WENT.test(l) || /: (?:file changed as we read it|File removed before we read it)$/.test(l))
  if ((e.code === 1 || (e.code === 2 && files.some(l => WENT.test(l)))) && files.length && said.every(l => files.includes(l) || /: (?:Exiting with failure status due to previous errors|Error exit delayed from previous errors\.)$/.test(l))) return files.length
}
const fileIn = (file: unknown) => {
  if (typeof file !== 'string' || !isAbsolute(file)) throw new Error('give the archive as a full path (laki backup resolves it)')
  return file
}
const stamp = () => new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
// where a restore puts what's here: a folder of its own, never one a restore of the same second made (a failed one's
// rollback removes it)
const asideNew = () => {
  const at = join(dir, `backup-before-restore-${stamp()}`)
  let to = at
  for (let n = 2; existsSync(to); n++) to = `${at}-${n}`
  return to
}

// dryRun: only what the artifacts would add (Settings' tick, laki backup --artifacts --dry-run)
export async function dataBackup(p: { file?: unknown; artifacts?: unknown; dryRun?: unknown; work?: unknown /* R189 */ }): Promise<{ missing?: string[] /* R258 */; work?: WorkDone; file: string; bytes: number; manifest?: Manifest; artifacts?: { files: number; bytes: number }; left?: { files: number; bytes: number } /* R190: No project workspaces' files past the size it takes */ }> {
  const seen = new Set<string>()
  const art = p.artifacts === true || p.dryRun === true ? artifactsOf(folders(), false, seen) : undefined
  if (p.dryRun === true) return { ...(p.work === true && { work: await workBackup() }), file: '', bytes: 0, artifacts: { files: art!.files.length, bytes: art!.bytes } }
  const file = fileIn(p.file)
  if (existsSync(file)) throw new Error(`${file} is already there: pick another name`)
  const stage = mkdtempSync(join(dir, '.backup-'))
  const part = `${file}.${process.pid}.part`
  try {
    const s: Record<string, unknown> = JSON.parse(envJson({ ...state, v: STATE_V })) // secret values null: the Keychain has them (manifest's secrets)
    for (const k of MACHINE) delete s[k]
    const plain = scratchFiles(!!art, seen)
    const work = p.work === true ? await workBackup(join(stage, 'work')) : undefined
    const missing = [...(work?.failed ?? []), ...(plain.unread ? [`No project's workspaces: ${plain.unread} file${plain.unread === 1 ? '' : 's'} not readable`] : [])]
    const counts: Counts = { ...countsOf(dir, state, folders()), ...(work && { work: work.entries }), ...(plain.files.length && { scratch: plain.files.length }), ...(art && { artifacts: art.files.length }) }
    const names = [...envKept(), ...(state.bots ?? []).flatMap(b => (b.vault ?? []).map(v => `bot:${b.id}:${v.name}`))]
    const manifest: Manifest = { laki: VERSION, stateV: STATE_V, made: Date.now(), counts, ...(missing.length && { missing }), ...(names.length && { secrets: { names, note: "Their values aren't in this archive: they stay in this Mac's Keychain (or its data folder's env-keys and each bot's vault folder). Restored on this Mac, they're read back from there; on another Mac, set each one again in Settings (its env, a profile's or a project's, the phone push, a bot's Vault)." } }) }
    writeFileSync(join(stage, 'manifest.json'), JSON.stringify(manifest, null, 2), { mode: 0o600 })
    writeFileSync(join(stage, 'state.json'), JSON.stringify(s, null, 2), { mode: 0o600 })
    const rest = KEEP.filter(n => n !== 'state.json' && existsSync(join(dir, n)))
    // the workspaces' folders as storage/<name>, wherever each is: a link to it in the stage, its files by name
    const theirs = art?.files ?? folders().flatMap(folder => recordings(folder).map(file => ({ folder, file })))
    if (theirs.length) mkdirSync(join(stage, 'storage'))
    for (const folder of new Set(theirs.map(x => x.folder))) symlinkSync(folder, join(stage, 'storage', basename(folder)))
    if (plain.files.length) mkdirSync(join(stage, 'scratch'))
    for (const folder of new Set(plain.files.map(x => x.folder))) symlinkSync(folder, join(stage, 'scratch', basename(folder)))
    writeFileSync(join(stage, 'list'), ['manifest.json', ...theirs.map(x => join('storage', basename(x.folder), x.file)), ...plain.files.map(x => join('scratch', basename(x.folder), x.file))].map(n => `${n}\0`).join('')) // read first (bsdtar), so before any name: the manifest leads
    closeSync(openSync(part, 'wx', 0o600)) // its mode before tar writes: state.json has your settings' env, the webhook
    await tar(['-czf', part, ...SKIP.flatMap(x => ['--exclude', x]), '-C', stage, '--null', '-T', join(stage, 'list'), 'state.json', ...(work ? ['work'] : []), ...(rest.length ? ['-C', dir, ...rest] : [])], art && 3600_000, { LC_ALL: 'C' }).catch(async e => {
      const n = changedOnly(e)
      if (!n) throw e
      const names = (await tar(['-tzf', part])).split('\n') // whole: read to its end
      if (!['manifest.json', 'state.json'].every(f => names.includes(f))) throw e
      log(`backup: ${n} file${n === 1 ? '' : 's'} changed while it was made: each is in as it was read, one that went isn't`)
    })
    renameSync(part, file)
    log(`backup: ${file}${plain.left ? `; ${plain.left.files} files of No project workspaces left out (${gb(plain.left.bytes)}: over ${gb(SCRATCH_MAX)} in all, or not readable)` : ''}`)
    return { ...(work && { work }), file, bytes: statSync(file).size, ...(missing.length && { missing }), manifest, ...(plain.left && { left: plain.left }) }
  } catch (e) {
    rmSync(part, { force: true })
    throw e
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
}

// #B2: the weekly backup (Settings › General › Backup: backupEvery weekly, into backupDir): from an hourly tick, when
// the newest .tgz in that folder (yours or Laki's) is a week old or more (LAKI_BACKUP_MS: tests'), a backup there named
// laki-weekly-<date>.tgz, then all but the newest COPIES of that name removed: never another file. A failure (no
// folder, a full disk): one notice and a line in daemon.log, at most once a day. Off unless you turn it on; after your
// first backup Laki offers it once, into that backup's folder. R258: one that left something out (a project git failed on)
// is named …-partial.tgz, tried again a day later, said once for the same names, and never pushes out the newest whole one
export const WEEKLY = /^laki-weekly-\d{4}-\d{2}-\d{2}-\d{6}(-partial)?\.tgz$/
const OWN = /^laki-(weekly|backup)-\d{4}-\d{2}-\d{2}-\d{6}(-partial)?\.tgz$/ // Back up…'s too (SettingsSystem.tsx stampOf)
const COPIES = 4
const isPart = (n: string) => n.endsWith('-partial.tgz')
const whose = (l: readonly string[] = []) => [...new Set(l.map(x => x.split(/[:,]/)[0]))].sort().join(', ')
// the weekly ones to go: all but the newest COPIES, and the newest whole one when none of those is
export function weeklyOver(names: readonly string[]) {
  const l = names.filter(n => WEEKLY.test(n)).sort() // dated names: oldest first
  const keep = l.slice(-COPIES)
  const whole = keep.some(n => !isPart(n)) ? undefined : l.findLast(n => !isPart(n))
  return l.filter(n => !keep.includes(n) && n !== whole)
}
const DAY = 86400e3
const every = () => Number(process.env.LAKI_BACKUP_MS) || 7 * DAY
const folderOf = (d: string) => resolve(homedir(), d.replace(/^~(?=\/|$)/, '.'))
const named = (t: number) => (d => `laki-weekly-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}-${[d.getHours(), d.getMinutes(), d.getSeconds()].map(x => String(x).padStart(2, '0')).join('')}.tgz`)(new Date(t))
// R146: Laki's own backups in a folder, and the last one made when it's there under a name of yours: the newest
function newestIn(folder: string) {
  const last = state.backupLast?.file
  const names = readdirSync(folder).filter(n => OWN.test(n) || join(folder, n) === last)
  return names.map(n => (s => ({ file: join(folder, n), at: s?.isFile() ? s.mtimeMs : -Infinity }))(statSync(join(folder, n), { throwIfNoEntry: false }))).reduce((a, b) => (b.at > a.at ? b : a), { file: '', at: -Infinity })
}
// for Settings' Needs attention (health.ts): none ever, with workspaces or bots in a data folder two weeks old (or its oldest
// workspace); or the weekly one is on and hasn't run for two weeks
export function backupMissing(now = Date.now()): { id: string; what: string } | undefined {
  const folder = folderOf(state.settings?.backupDir || BACKUP_DIR)
  const here = (() => { try { return newestIn(folder).at } catch { return -Infinity } })() // no such folder
  const last = Math.max(here, state.backupLast?.at ?? -Infinity)
  const work = state.workspaces.length || state.bots?.length
  const since = Math.min(statSync(dir).birthtimeMs || Infinity, ...state.workspaces.map(w => w.created))
  if (last === -Infinity) return work && now - since > 14 * DAY ? { id: 'backup:none', what: 'No backup of your Laki yet: back it up now, or every week' } : undefined
  if (state.settings?.backupEvery !== 'weekly') return
  const out = state.backupLast?.missing
  if (now - last <= 14 * DAY) return out && { id: `backup:partial:${whose(out)}`, what: `The last weekly backup left out ${out.join('; ')}. It's tried again in a day` }
  return { id: `backup:${new Date(last).toISOString().slice(0, 10)}`, what: `The weekly backup hasn't run since ${new Date(last).toLocaleDateString()}: check its folder` }
}
let failedAt = -Infinity
let skippedAt = -Infinity
let backing = false
export async function backupTick(now = Date.now()) {
  const st = state.settings
  if (st?.backupEvery !== 'weekly' || backing || pending) return
  backing = true
  const at = st.backupDir || BACKUP_DIR // the field emptied: its placeholder's, the default
  const folder = folderOf(at)
  try {
    if (!existsSync(folder) && at === BACKUP_DIR && existsSync(dirname(folder))) mkdirSync(folder) // the default one, made the first time
    if (!existsSync(folder) || !statSync(folder).isDirectory()) throw new Error(`${folder} isn't there`)
    const newest = newestIn(folder)
    if (now - newest.at < (isPart(newest.file) ? every() / 7 : every())) {
      if (now - skippedAt >= DAY) (skippedAt = now), log(`weekly backup: not due, ${newest.file} is fresh`)
      return
    }
    const file = join(folder, named(now))
    if (existsSync(file)) return // one this second already
    const r = await dataBackup({ file, work: st.backupWork === true })
    if (r.missing) renameSync(file, (r.file = file.replace(/\.tgz$/, '-partial.tgz')))
    const said = whose(state.backupLast?.missing)
    backupKept(r)
    if (r.missing && whose(r.missing) !== said) void Promise.resolve(alertShow({ title: 'The weekly backup is not whole', text: `It left out ${r.missing.join('; ')}. The last whole one stays, and Laki tries again in a day.` }, 'notice', 'Laki')).catch(e => log(`weekly backup: its notice: ${(e as Error).message}`))
    for (const n of weeklyOver(readdirSync(folder))) rmSync(join(folder, n), { force: true })
  } catch (e) {
    if (now - failedAt < DAY) return
    failedAt = now
    const why = (e as Error).message
    log(`weekly backup: failed: ${why}`)
    void Promise.resolve(alertShow({ title: "The weekly backup didn't run", text: `${why}. Settings › General › Backup picks another folder or turns it off.` }, 'notice', 'Laki')).catch(() => {})
  } finally {
    backing = false
  }
}
const backupKept = (r: { file: string; bytes: number; missing?: string[] }) => ((state.backupLast = { at: Date.now(), file: r.file, bytes: r.bytes, ...(r.missing && isPart(r.file) && { missing: r.missing }) }), save(), changed())
// after a backup of yours (laki backup, Back up…): kept as the last one; then, once, if the weekly one was never set, offered into that folder
export function weeklyOffer(r: { file: string; bytes: number; work?: WorkDone }) {
  backupKept(r)
  const file = r.file
  const st = state.settings
  if (st?.backupOffered || st?.backupEvery !== undefined) {
    // R189: its work too, offered once, after a backup without it
    if (r.work || st.backupEvery !== 'weekly' /* nothing would carry it */ || st.backupWork !== undefined || st.backupWorkOffered || !state.projects.some(x => !x.host && !x.kind && x.git !== false)) return
    settingsSet({ backupWorkOffered: true })
    return void Promise.resolve(alertShow({ title: 'Back up unpushed work too?', text: "Commits on no server and uncommitted files of your workspaces aren't in the backup. Laki can add them to the weekly one: as big as they are, ignored files (.env) never.", choices: ['Add it', 'No'] }, 'notice', 'Laki', undefined, ['Add it']))
      .then(a => (a as { choice?: string }).choice === 'Add it' && settingsSet({ backupWork: true }))
      .catch(() => {})
  }
  settingsSet({ backupOffered: true })
  const folder = dirname(file)
  void Promise.resolve(alertShow({ title: 'Back up every week?', text: `Laki can make a backup like this one into ${folder} each week and keep the newest ${COPIES}.`, choices: ['Every week', 'No'] }, 'notice', 'Laki', undefined, ['Every week']))
    .then(a => (a as { choice?: string }).choice === 'Every week' && state.settings?.backupEvery === undefined && settingsSet({ backupEvery: 'weekly', backupDir: folder }))
    .catch(() => {})
}

const HELD_MS = 10 * 60_000 // R257: how long a Go back's copy waits for the app to say go
let pending: { held?: true; stage: string; aside: string; names?: readonly string[]; done?: () => void } | undefined // names: those alone (stateRescue's state.json); done: once they're in
export const restoring = () => !!pending

// R47: the bytes a listing's files take (tar -tv's size, the number before its date; bsdtar's and GNU tar's), and, when
// this disk hasn't that and ROOM more, why not
const ROOM = 50 << 20
const gb = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.ceil(n / 1e6)} MB`)
export const listedBytes = (list: string) => list.split('\n').reduce((n, l) => n + (l[0] === '-' ? Number(/\s(\d+)\s+(?:\d{4}-\d\d-\d\d|[A-Z][a-z]{2}\s+\d{1,2})\s/.exec(l)?.[1] ?? 0) : 0), 0)
export const noRoom = (bytes: number, free: number) => (free < bytes + ROOM ? `not enough disk space: the backup takes ${gb(bytes + ROOM)} to unpack and ${gb(free)} is free. Nothing was changed` : undefined)
const freeHere = () => {
  if (inRig() && existsSync(join(dir, 'test-disk-full'))) return 0
  const s = statfsSync(dir)
  return s.bavail * s.bsize
}

// a backup's archive, checked and unpacked into a folder of its own
async function unpack(file: string) {
  // its names: only KEEP's and the manifest, none absolute or with ..
  for (const raw of (await tar(['-tzf', file])).split('\n').filter(Boolean)) {
    const n = raw.replace(/^\.\//, '')
    const parts = n.split('/')
    if (!n || parts.at(-1)?.startsWith('._')) continue
    if (isAbsolute(raw) || parts.includes('..') || !['manifest.json', 'storage', 'scratch', 'work', ...KEEP].includes(parts[0])) throw new Error(`not a Laki backup: it has ${raw}`)
    if (parts.includes('.vault')) throw new Error(`not a Laki backup: it has ${raw} (a bot's vault is never in one)`)
  }
  // only plain files and folders, before anything is extracted (tar -tv's first letter): a link, soft or hard (one to a
  // file of yours would be written through), a FIFO or a device is refused; drop() after the extract stays as a second line
  const listed = await tar(['-tvzf', file], undefined, { LC_TIME: 'C', LC_ALL: undefined, LC_CTYPE: process.env.LC_ALL || process.env.LC_CTYPE }) // its months in English, for listedBytes (LC_ALL is over LC_TIME); its names as they're written
  for (const l of listed.split('\n').filter(Boolean))
    if (!/^[-d]/.test(l)) throw new Error(`not a Laki backup: it has ${l[0] === 'l' ? 'a link' : l[0] === 'h' ? 'a hard link' : 'something not a file or folder'} (${l.trim()})`)
  const full = noRoom(listedBytes(listed), freeHere())
  if (full) throw new Error(full)
  const stage = mkdtempSync(join(dir, '.restore-'))
  try {
    await tar(['-xzf', file, '-C', stage, ...SKIP.flatMap(x => ['--exclude', x])])
    return stage
  } catch (e) {
    rmSync(stage, { recursive: true, force: true })
    throw e
  }
}
export function restoreDrop() {
  if (pending?.held) rmSync(pending.stage, { recursive: true, force: true }), (pending = undefined)
}
// a restore: dryRun says what changes (counts here and in the archive); else it's staged and the daemon restarts
// (stop), apply moving it in as it stops
// file: also the name of a copy made before an update (beforeUpdate.ts: before-0.112.0). hold: staged for Go back, moved in
// only as the app stops the daemon to swap itself (shutdown's back: main's back.ts); any other stop, HELD_MS or restoreDrop:
// dropped, today's data stays (R257)
// gone (R256): its caller's connection closed (⌃C in laki restore) before it was in: nothing is put in, nothing restarts
export async function dataRestore(p: { file?: unknown; dryRun?: boolean; force?: boolean; hold?: boolean; gone?: Promise<void> }, stop: () => void) {
  let left = false
  void Promise.resolve(p.gone).then(() => (left = !!p.gone))
  const copy = beforeCopy(p.file)
  const file = copy ? (copy.tgz ? join(dir, copy.name, 'data.tgz') : join(dir, copy.name, 'state.json')) : fileIn(p.file)
  if (!existsSync(file) || !statSync(file).isFile()) throw new Error(`no such file: ${file}`)
  if (pending) throw new Error('a restore is already under way: Laki is restarting')
  const idle = () => {
    if (!p.dryRun && !p.force && agentsBusy(view())) throw new Error('agents are working: stop them first, or restore with --force (their turns end)')
  }
  idle()
  const stage = copy && !copy.tgz ? mkdtempSync(join(dir, '.restore-')) : await unpack(file)
  try {
    if (copy && !copy.tgz) cloneData(join(dir, copy.name), stage), copyFileSync(join(dir, copy.name, 'manifest.json'), join(stage, 'manifest.json'))
    const manifest = json(join(stage, 'manifest.json')) as Manifest | undefined
    if (!manifest || typeof manifest.stateV !== 'number') throw new Error('not a Laki backup: no manifest.json')
    if (manifest.stateV > STATE_V) throw new Error(`this backup is from a newer Laki (${manifest.laki}, state v${manifest.stateV}; this one reads v${STATE_V}): update Laki first`)
    const s = json(join(stage, 'state.json'))
    if (!s || typeof s !== 'object' || Array.isArray(s)) throw new Error('not a Laki backup: its state.json is unreadable')
    const bad = stateBad(s)
    if (bad) throw new Error(`this backup's state.json can't be used: ${bad}. Nothing was changed`) // R255
    const dropped = drop(stage)
    const [here, there]: Counts[] = [countsOf(dir, state, folders()), countsOf(stage, s)]
    for (const [folder, what] of Object.entries(STAYS) as ['bots' | 'storage', 'bots' | 'recordings'][]) if (!existsSync(join(stage, folder))) there[what] = here[what] // none in it: this Mac's stay (moveIn, storageIn)
    if (manifest.counts?.artifacts !== undefined) (here.artifacts = artifactsOf().files.length), (there.artifacts = manifest.counts.artifacts)
    if (manifest.counts?.work !== undefined) (here.work = 0), (there.work = manifest.counts.work) // R189: put beside, never over anything
    if (manifest.counts?.scratch !== undefined) (here.scratch = artifactsOf(scratches(), true).files.length), (there.scratch = manifest.counts.scratch)
    const rows = (Object.keys(manifest.counts ?? there) as (keyof Counts)[]).map(what => ({ what, now: here[what] ?? 0, backup: there[what] ?? 0 }))
    const aside = asideNew()
    if (p.dryRun) return { dryRun: true, manifest, rows, dropped, aside }
    if (p.gone) await new Promise(r => setTimeout(r, 50)) // what's above holds the event loop: a close that came meanwhile is heard now
    if (pending) throw new Error('a restore is already under way: Laki is restarting') // one started while this was read
    if (left) throw log(`restore: ${file}: whoever asked left before it was read: nothing changed`), new Error('left before it was read: nothing changed')
    idle() // an agent that began meanwhile
    pending = { stage, aside, ...(p.hold && { held: true as const }) }
    log(`restore: ${file} (made by Laki ${manifest.laki}); the data now goes to ${aside} as the daemon restarts`)
    if (!p.hold) setTimeout(stop, 200) // after this answer
    else setTimeout(() => pending?.stage === stage && (log('restore: Go back never came: today\'s data stays'), restoreDrop()), HELD_MS).unref()
    return { manifest, rows, dropped, aside }
  } catch (e) {
    rmSync(stage, { recursive: true, force: true })
    throw e
  } finally {
    if (p.dryRun) rmSync(stage, { recursive: true, force: true })
  }
}

// R6: the state a failed last write left beside state.json (stateSave.ts rescue, rescueLook), the user's call: put back,
// as a restore of state.json alone (what's there now goes aside, the daemon restarts), or discarded
export function stateRescue(p: { do?: unknown; force?: unknown }, stop: () => void) {
  const kept = state.unsaved
  if (!kept) throw new Error('no unsaved state waits to be put back')
  const file = join(dir, kept.file)
  if (p.do === 'discard') {
    rmSync(file, { force: true })
    delete state.unsaved
    save()
    changed()
    log(`unsaved state discarded: ${kept.file}`)
    return { discarded: kept.file }
  }
  if (p.do !== 'restore') throw new Error('do: restore or discard')
  if (pending) throw new Error('a restore is already under way: Laki is restarting')
  if (!p.force && agentsBusy(view())) throw new Error('agents are working: stop them first, or restore with force (their turns end)')
  if (!rescueRead(file)) throw new Error(`${kept.file} can't be read: nothing was changed`)
  const stage = mkdtempSync(join(dir, '.restore-'))
  const aside = asideNew()
  try {
    copyFileSync(file, join(stage, 'state.json'))
  } catch (e) {
    rmSync(stage, { recursive: true, force: true })
    throw e
  }
  pending = { stage, aside, names: ['state.json'], done: () => rmSync(file, { force: true }) } // a copy: a move that fails leaves it, offered again
  log(`unsaved state: ${kept.file} put back; the state now goes to ${aside} as the daemon restarts`)
  setTimeout(stop, 200) // after this answer
  return { aside }
}

// what isn't a plain file or folder (a link could point out of the data folder): dropped, counted
function drop(at: string): number {
  let n = 0
  for (const e of readdirSync(at)) {
    const f = join(at, e)
    const st = lstatSync(f)
    if (st.isDirectory()) n += drop(f)
    else if (!st.isFile()) rmSync(f, { force: true }), n++
  }
  return n
}

// main.ts' shutdown, last: the data now aside, the backup's in its place, this Mac's remote access kept. back (R257): the
// app swaps itself for the kept version next; should that fail, this version's next start puts it all back (beforeUpdate.ts backUndo)
export function apply(back = false) {
  if (!pending) return
  if (pending.held && !back) return log("restore: Go back didn't go on: today's data stays"), restoreDrop()
  const { stage, aside, names, done, held } = pending
  pending = undefined
  const kept: Parameters<typeof moveIn>[4] = { stage: false }
  try {
    const mark = markRestore(stage, aside, names ?? KEEP) // R254: cut off from here on, the next start ends it
    kept.phase = mark.phase
    if (moveIn(stage, aside, dir, names, kept)) held && kept.moves && backMark(stage, aside, kept.moves), mark.phase('done'), done?.() // done last: cut off before it, a take-back still has its file
    if (!kept.stage) rmSync(stage, { recursive: true, force: true }), mark.end()
  } catch (e) {
    log(`restore: ${(e as Error).message}`)
    if (!kept.phase) rmSync(stage, { recursive: true, force: true }) // no mark, so nothing moved
  }
}
// R254: main.ts, under the lock and before the state is read
export const resume = () => restoreResume((stage, aside) => restIn(stage, aside, dir, [], json(join(aside, 'state.json')) ?? {}))
// R252, R253: every move of a restore, in order: one that fails later undoes them, newest first. Each on its own: one that
// can't be undone is named, the rest still go back
type Went = { from: string; to: string; back: () => void }
function go(did: Went[], from: string, to: string, by = renameSync as (a: string, b: string) => void, check = () => {}) {
  if (inRig() && process.env.LAKI_TEST_RESTORE_KILL && new RegExp(process.env.LAKI_TEST_RESTORE_KILL).test(from)) process.kill(process.pid, 'SIGKILL') // a test's power cut, before this move
  by(from, to)
  did.push({ from, to, back: () => (check(), by(to, from)) })
}
const undo = (did: Went[]) =>
  did.reverse().flatMap(w => {
    try {
      w.back()
      return []
    } catch (e) {
      return [`${w.to} (${(e as Error).message})`]
    }
  })
const holdsFile = (d: string) => existsSync(d) && readdirSync(d, { recursive: true, withFileTypes: true }).some(e => !e.isDirectory())
// R44: the workspaces' files of a backup, each put in this Mac's folder of that workspace (the one it has now, else
// <storage>/<name>; never a path the archive's state names): what's there stays, a file of the same name goes aside. One that can't: said, the rest go on (it's
// still in the archive)
function storageIn(stage: string, aside: string, into: string, did: Went[], mac: StateOf): string[] {
  const skipped: string[] = []
  const s = json(join(into, 'state.json'))
  const root = into === dir ? storageRoot(mac.settings) : join(into, 'storage')
  let moved = false
  const put = (top: 'storage' | 'scratch', name: string, to: string) => {
    for (const file of filesOf(join(stage, top, name), '', top === 'scratch')) {
      const mine: Went[] = []
      const links = () => {
        if (linked(to, file) || (top === 'scratch' && lstatSync(to, { throwIfNoEntry: false })?.isSymbolicLink())) throw new Error(`${dirname(file)} is a link there: left in the archive`)
      }
      try {
        links()
        const was = lstatSync(join(to, file), { throwIfNoEntry: false })
        if (was && top === 'scratch') { // R190: the one copy of your work: never over a newer one
          const theirs = Math.floor(statSync(join(stage, top, name, file)).mtimeMs / 1000)
          if (Math.floor(was.mtimeMs / 1000) === theirs) continue
          if (was.mtimeMs / 1000 > theirs) throw new Error('newer there: left in the archive')
        }
        const old = join(aside, top, name, file)
        if (was) mkdirSync(dirname(old), { recursive: true, mode: 0o700 }), go(mine, join(to, file), existsSync(old) ? `${old}.cut` : old, move, links) // there already: a copy to another disk cut off (R254), neither known whole
        mkdirSync(dirname(join(to, file)), { recursive: true, mode: 0o700 })
        go(mine, join(stage, top, name, file), join(to, file), move, links)
        did.push(...mine)
      } catch (e) {
        const stuck = undo(mine) // yours went aside and the backup's couldn't come: yours back
        skipped.push(`${name}${sep}${file}: ${(e as Error).message}`)
        log(`restore: ${top}${sep}${name}${sep}${file}: ${(e as Error).message}${stuck.length ? `; the one that was there is in ${aside}` : ''}`)
      }
    }
  }
  const spaces = (Array.isArray(s?.workspaces) ? s.workspaces : []) as { id?: unknown; project?: unknown; path?: unknown; storage?: unknown }[]
  for (const name of entries(join(stage, 'storage'))) {
    const to = (into === dir && folders(mac).find(f => basename(f) === name)) || join(root, name)
    put('storage', name, to)
    for (const w of spaces) if (typeof w?.storage === 'string' && basename(w.storage) === name && w.storage !== to) (w.storage = to), (moved = true) // another Mac's path
  }
  // R190: No project's: each in this data folder's scratch/, its project and workspace too when the backup is another Mac's
  const plain = join(into, 'scratch')
  const none = ((Array.isArray(s?.projects) ? s.projects : []) as { id?: unknown; kind?: unknown; path?: unknown }[]).filter(p => p?.kind === 'scratch')
  for (const p of none) if (p.path !== plain) (p.path = plain), (moved = true)
  for (const w of spaces) if (typeof w?.path === 'string' && none.some(p => p.id === w.project) && w.path !== join(plain, basename(w.path))) (w.path = join(plain, basename(w.path))), (moved = true)
  for (const name of entries(join(stage, 'scratch'))) put('scratch', name, join(plain, name))
  if (s && skipped.length) (s.restoreSkipped = { n: skipped.length, first: skipped.slice(0, 5) }), (moved = true) // said as the next daemon starts (restoreSaid)
  if (moved) writeAtomic(join(into, 'state.json'), JSON.stringify(s, null, 2), 0o600)
  return skipped
}
// R47: the files the last restore couldn't put back, once, as Laki starts
export function restoreSaid() {
  const cut = resumeSaid() // R254
  if (cut) void Promise.resolve(alertShow(cut, 'notice', 'Laki')).catch(e => log(`restore: no notice (${(e as Error).message})`))
  if (state.vaultLook) {
    delete state.vaultLook
    save()
    const l = vaultMissing()
    const n = l.reduce((t, x) => t + x.names.length, 0)
    if (n)
      void Promise.resolve(alertShow({ title: `${n} bot secret${n === 1 ? " isn't" : "s aren't"} on this Mac`, text: `Secrets never go in a backup. ${l.map(x => `${x.bot.name}: ${x.names.join(', ')}`).join('; ')}`.slice(0, 590), choices: ['Enter them', 'Later'] }, 'notice', 'Laki', undefined, ['Enter them']))
        .then(a => (a as { choice?: string }).choice === 'Enter them' && broadcast({ ev: 'ui', do: 'link', link: `laki://bots/${encodeURIComponent(l[0].bot.id)}?tab=vault` }))
        .catch(e => log(`restore: no notice (${(e as Error).message})`))
  }
  const r = state.restoreSkipped
  if (!r) return
  delete state.restoreSkipped
  save()
  const more = r.n - r.first.length
  void Promise.resolve(alertShow({ title: `${r.n} file${r.n === 1 ? " wasn't" : "s weren't"} restored`, text: `Still in the backup; the rest is back. ${r.first.join('; ')}${more > 0 ? `; ${more} more in daemon.log` : ''}`.slice(0, 900) }, 'notice', 'Laki')).catch(e => log(`restore: no notice (${(e as Error).message})`))
}
// R364: no copy of the data before this update: once a version, with a backup to make now instead
export function missedSaid() {
  const m = beforeMissed()
  if (!m || m.said) return
  missedSet({ ...m, said: true })
  const title = `No copy of your data from ${m.from === 'earlier' ? 'the version before' : m.from}`
  void Promise.resolve(alertShow({ title, text: `${missedSays(m)}. Go back would bring back the app only.`, choices: ['Back up now', 'Later'] }, 'notice', 'Laki', undefined, ['Back up now']))
    .then(async a => {
      if ((a as { choice?: string }).choice !== 'Back up now') return
      const file = join(folderOf(state.settings?.backupDir || BACKUP_DIR), named(Date.now()).replace('weekly', 'backup'))
      mkdirSync(dirname(file), { recursive: true })
      weeklyOffer(await dataBackup({ file }))
      return `Backed up: ${file}`
    })
    .catch((e: Error) => `Not backed up: ${e.message}`)
    .then(text => text && void alertShow({ title, text: text.slice(0, 600) }, 'notice', 'Laki'))
}
// what a restore does once every name is in: run again from wherever it was cut off (R254), it ends the same. mac: this
// Mac's state before it (where its workspaces' folders are)
type StateOf = { workspaces?: { storage?: string }[]; settings?: { storageDir?: unknown } }
function restIn(stage: string, aside: string, into: string, did: Went[], mac: StateOf = state) {
  storageIn(stage, aside, into, did, mac)
  if (existsSync(join(stage, 'work'))) { // R189: laki restore --work's; an older restore's goes aside
    if (existsSync(join(into, 'restored-work'))) go(did, join(into, 'restored-work'), join(aside, 'restored-work'))
    go(did, join(stage, 'work'), join(into, 'restored-work'))
  }
  // the dated copies are of the data before it: aside too, or a state.json lost later would load one. Today's is made as the next start loads this one
  if (into === dir) for (const f of [...backups(), join(into, 'state.json.bak')]) if (existsSync(f)) go(did, f, join(aside, basename(f)))
}
// each of names: what's here moved aside, the backup's moved in; a step that fails puts back each one moved, last
// first (the backup's to the stage, what was here from aside), so the data is as it was, not half a restore. One that
// can't go back: aside and the stage (kept.stage) both stay, a bot's only work folder or your own file may be in either
export function moveIn(stage: string, aside: string, into = dir, names: readonly string[] = KEEP, kept: { stage: boolean; moves?: [string, string][]; phase?: ReturnType<typeof markRestore>['phase'] } = { stage: false }) {
  const did: Went[] = []
  try {
    mkdirSync(aside, { recursive: true, mode: 0o700 })
    for (const name of names) {
      if (THEIRS.has(name) && !existsSync(join(stage, name))) continue // a backup from before they went in (or none then): this Mac's stay, not set aside
      if (existsSync(join(into, name))) go(did, join(into, name), join(aside, name))
      if (existsSync(join(stage, name))) go(did, join(stage, name), join(into, name))
    }
    const was = json(join(aside, 'state.json'))
    const now = json(join(into, 'state.json'))
    if (now && (was || names === KEEP)) {
      for (const k of MACHINE) if (was?.[k] !== undefined) now[k] = was[k]
      if (names === KEEP) {
        now.vaultLook = true // R365: the next start looks which bots' secrets aren't here (restoreSaid)
        now.makingWs = was?.makingWs?.filter((m: { project?: unknown }) => now.projects?.some((p: { id?: unknown }) => p.id === m.project)) // R191: the ones cut off here now, never the backup's: one finished since has your work in its folder, and Finish takes that away
      }
      writeAtomic(join(into, 'state.json'), JSON.stringify(now, null, 2), 0o600) // a crash mid-write leaves the old or the new, never half (writeAtomic syncs the folder)
    }
    // a bot's vault and work folder on this Mac (never in a backup): kept for the same bot restored
    for (const id of entries(join(aside, 'bots')))
      for (const f of ['.vault', 'work'])
        try {
          if (existsSync(join(aside, 'bots', id, f)) && existsSync(join(into, 'bots', id)) && !existsSync(join(into, 'bots', id, f))) go(did, join(aside, 'bots', id, f), join(into, 'bots', id, f))
        } catch {} // left in aside: the restore stands
    if (names === KEEP) kept.phase?.('storage'), restIn(stage, aside, into, did)
    kept.moves = did.map(w => [w.from, w.to])
    log(`restore: done; what was here is in ${aside} (a bot's vault and work folder there too, when that bot isn't in the backup)`)
    return true
  } catch (e) {
    try {
      kept.phase?.('moving') // R254: cut off as it goes back: back from there
    } catch (x) {
      log(`restore.json: ${(x as Error).message}`)
    }
    const stuck = undo(did)
    kept.stage = stuck.length > 0
    if (!stuck.length && !holdsFile(aside)) rmSync(aside, { recursive: true, force: true }) // empty: all of it back
    log(`restore failed: ${(e as Error).message}; ${stuck.length ? `put back all but ${stuck.join(', ')}: what's missing is in ${aside} or ${stage}, both kept` : existsSync(aside) ? `put back, but for what is in ${aside}` : `rolled back (${did.length} move${did.length === 1 ? '' : 's'}), the data is as it was`}`)
    return false
  }
}
