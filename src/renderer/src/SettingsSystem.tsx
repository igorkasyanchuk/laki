// Settings › General's system parts: the storage folder's use, Updates (and Go back), the laki command, Uninstall
// and Backup, out of Settings.tsx (test/docs.test.ts SETTINGS_MAX)
import { docUrl } from '../../shared/types'
import { WRAPPED } from '../../shared/starters'
import type { UninstallRow, WhenDone } from '../../shared/types'
import type { Call } from '../../shared/api'
import { RELEASES_URL, SANDBOX_DOCS, STATE_V, UPDATE_DELAYS, outLine } from '../../shared/update'
import type { UpdateState } from '../../shared/update'
import { type BeforeMissed, missedSays } from '../../shared/copyMissed'
import { ago } from '../../shared/widget'
import { Markdown } from './MarkdownView'
import type { AppSettings } from './Settings'
import { Group, Says } from './SettingsKit'
import { api, bridge, openExternal } from './api'
import { Icon, Switch, ask, choose } from './ui'
import { useEffect, useRef, useState } from 'react'
// the storage folder's size and folders, as it shows (read once per page; Refresh again), and Show in Finder
export function StorageUse({ api, dir }: { api: () => Promise<{ dir: string; bytes: number; folders: number }>; dir?: string }) {
  const [u, setU] = useState<{ dir: string; bytes: number; folders: number } | null>(null)
  const read = () => void api().then(setU, () => setU(null))
  useEffect(() => ((t: number) => () => clearTimeout(t))(window.setTimeout(read, 800)), [dir]) // once typing stops: the folder saved, one du
  const size = (b: number) => (b < 1 << 20 ? `${Math.round(b / 1024)} KB` : b < 1 << 30 ? `${(b / (1 << 20)).toFixed(1)} MB` : `${(b / (1 << 30)).toFixed(2)} GB`)
  return (
    <div className="storage-use">
      <span className="muted small">{u ? `${size(u.bytes)} in ${u.folders} workspace folder${u.folders === 1 ? '' : 's'}` : 'Reading its size…'}</span>
      <span className="spacer" />
      <button type="button" onClick={read}>
        <Icon name="refresh" /> Refresh
      </button>
      {bridge && u && (
        <button type="button" onClick={() => void bridge!.openPath?.(u.dir)}>
          <Icon name="folder" /> Show in Finder
        </button>
      )}
    </div>
  )
}
// a new profile of an agent Laki turns no sandbox on for (gemini: agy, grok, opencode, pi), on a Mac: the wrapper sandbox
// suggested on (shared/wrap.ts); off for every profile you had
export const wrapNew = (agent: string) => (/Mac/.test(navigator.userAgent) && WRAPPED.includes(agent) ? { wrap: 'macos' as const } : {})
// #G1: Go back to the version before the last update (main's back.ts kept it and checked it): asked first, with what
// its older data format means; the app relaunches as it, and the daemon's bar then offers to restart that too
function GoBack({ back, now }: { back: NonNullable<UpdateState['back']>; now: string }) {
  const [err, setErr] = useState('')
  const [missed, setMissed] = useState<BeforeMissed | null>() // R364
  useEffect(() => void api.call<BeforeMissed | null>('beforeMissed', {}).then(m => setMissed(m?.from === back.version || m?.from === 'earlier' ? m : null), () => {/* an older daemon: nothing to say */}), [back.version])
  const data = back.newerData ? ` Your data is in a newer format than Laki ${back.version} knows: it keeps a copy as state.json.v${STATE_V} in Laki's data folder and may not keep what ${now} added.` : ''
  const go = async () => {
    const text = `Laki restarts as ${back.version}, and ${now} is skipped until you offer it again. Then its bar restarts Laki's daemon to match: your agents stop and resume.${data}`
    // R188: the data as that version left it, if its copy is there (daemon/beforeUpdate.ts): today's, or that
    const copy = await api.call<{ name: string; from: string; made: number; late?: true }[]>('beforeCopies', {}).then(a => a.filter(c => !(c.late && back.newerData))).then(l => l.find(c => c.from === back.version) ?? l.find(c => c.from === 'earlier'), () => undefined)
    const was = copy && (await api.call<{ rows: { what: string; now: number; backup: number }[] }>('dataRestore', { file: copy.name, dryRun: true }).catch(() => undefined))
    if (!copy || !was) {
      if (!(await ask(`Go back to Laki ${back.version}?`, { text: `${text}\n\nOnly the app goes back: your data stays as it is today.${missed ? ` ${missedSays(missed)}.` : ''}`, ok: 'Go back' }))) return
    } else {
      const since = was.rows.filter(r => r.now !== r.backup).map(r => `${r.what.replace(/[A-Z]/g, c => ` ${c.toLowerCase()}`)}: ${r.now} now, ${r.backup} then`).join('; ')
      const n = await choose(`Go back to Laki ${back.version}?`, `${text}\n\nYour data ${copy.late ? `as ${now} had it soon after the update (it was too much to copy before)` : `as it was before ${now}`}, of ${new Date(copy.made).toLocaleString()}, is kept too. ${since ? `Since then: ${since}.` : 'As many of everything as now.'} With it, today's data is set aside in Laki's data folder, not deleted.`, [{ label: 'Cancel' }, { label: 'Go back with the data of then' }, { label: "Go back, keep today's data", primary: true }])
      if (n !== 1 && n !== 2) return
      const no = n === 1 ? await api.call('dataRestore', { file: copy.name, force: true, hold: true }).then(() => '', (e: Error) => e.message) : ''
      if (no) return setErr(no)
    }
    setErr('')
    const why = await bridge!.updateBack!().catch((e: Error) => e.message)
    if (why && copy) void api.call('restoreDrop', {}).catch(() => {/* its daemon stopped: today's data is back as the next one starts */})
    setErr(why && copy ? `${why}. Your data is today's.` : why)
  }
  return (
    <div className="row cli-row">
      <Says title={`Laki ${back.version} is kept`} hint={`${/Linux/.test(navigator.userAgent) ? 'The AppImage before this update, kept beside this one.' : 'The version before this update, checked: same developer, signature intact.'}${missed ? ` The app only, no data copy: ${missedSays(missed)}.` : ''}${data}`} />
      <span className="grow" />
      <button type="button" onClick={() => void go()}>
        Go back to {back.version}
      </button>
      {err && <p className="field-err">{err}</p>}
    </div>
  )
}

// main's update.ts: this version, the newest release (its notes), and the one next step: Download (a signed Mac:
// here, then Restart to update; elsewhere the release's page), or Check now
export function UpdatesField({ on, onOn, delay, onDelay, idle, onIdle }: { on: boolean; onOn: (on: boolean) => void; delay: number; onDelay: (days: number) => void; idle?: boolean; onIdle?: (on: boolean) => void }) {
  const [u, setU] = useState<UpdateState | null>(null)
  const [, tick] = useState(0) // "checked … ago" moves on while the page stays open
  useEffect(() => {
    void bridge!.update!('state').then(setU)
    const t = setInterval(() => tick(n => n + 1), 60_000)
    const off = bridge!.onUpdate!(setU)
    return () => (clearInterval(t), off())
  }, [])
  if (!u) return null
  const run = (op: 'check' | 'download' | 'install' | 'skip' | 'pass' | 'unpass') =>
    void bridge!.update!(op).then(setU, (e: Error) => setU(x => x && { ...x, status: 'error', error: e.message }))
  const l = u.latest
  const mb = (n: number) => (n / 1048576).toFixed(n < 10 * 1048576 ? 1 : 0)
  const page = () => openExternal(l?.url ?? RELEASES_URL)
  const here = !!l && u.install && l.feed // Laki replaces itself; else the release's page
  const says =
    u.status === 'checking' ? 'Checking…'
    : u.status === 'downloading' ? `Downloading ${l?.version}…${u.bytes?.all ? ` ${Math.floor((100 * u.bytes.got) / u.bytes.all)}% · ${mb(u.bytes.got)} of ${mb(u.bytes.all)} MB` : u.bytes ? ` ${mb(u.bytes.got)} MB` : ''}`
    : u.status === 'ready' ? `${l?.version} is downloaded: restart to finish. Your agents keep running.`
    : u.status === 'error' ? u.error
    : l ? outLine(l.version, /Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent) ? 'linux' : '', !!(u.install && l.feed))
    : u.passed ? `Laki ${u.passed} is out: you skipped it, so the next one is offered`
    : u.held ? `Laki ${u.held.version} is out: offered on ${new Date(u.held.until).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, by your update delay`
    : u.checked ? `Up to date · checked ${ago(u.checked)}`
    : 'Not checked yet'
  return (
    <div className="setting-box">
      <div className="row cli-row update-top">
        <Says title={`Laki ${u.version}`} hint={says} />
        <span className="update-acts">
        {idle && onIdle ? (
          <button type="button" onClick={() => onIdle(false)} data-tip="Laki updates once no agent works or asks you: the app, then its daemon (tabs resume)">
            Updates when idle · Cancel
          </button>
        ) : (here || u.status === 'ready') && onIdle && u.status !== 'downloading' && u.status !== 'checking' ? (
          <button type="button" onClick={() => onIdle(true)} data-tip="Waits until no agent works or asks you, then restarts Laki on the new version, and its daemon once all are idle (tabs resume)">
            Update when idle
          </button>
        ) : null}
        {u.status === 'ready' ? (
          <button type="button" className="primary" onClick={() => run('install')}>
            Restart to update
          </button>
        ) : l && u.status !== 'downloading' && u.status !== 'checking' ? (
          <button type="button" className="primary" onClick={() => (here ? run('download') : page())}>
            {here ? `Update to ${l.version}` : 'Download'}
          </button>
        ) : u.held && u.status === 'none' ? (
          <button type="button" onClick={() => run('skip')} data-tip={`Offer ${u.held.version} now; later releases wait as before`}>
            Skip the delay once
          </button>
        ) : u.passed && u.status === 'none' ? (
          <button type="button" onClick={() => run('unpass')} data-tip={`Offer ${u.passed} after all`}>
            Offer it again
          </button>
        ) : null}
        {l && u.status === 'available' && (
          <button type="button" onClick={() => run('pass')} data-tip={`Don't offer ${l.version}: the next release is offered as usual`}>
            Skip this version
          </button>
        )}
        <button type="button" disabled={u.status === 'checking' || u.status === 'downloading' || u.status === 'ready'} onClick={() => run('check')}>
          Check now
        </button>
        </span>
      </div>
      {u.status === 'downloading' && u.bytes && <progress className="update-bar" {...(u.bytes.all > 0 && { value: u.bytes.got, max: u.bytes.all })} aria-label="Download" />}
      {l && u.status !== 'ready' && (
        <div className="update-notes">
          {l.notes && <Markdown src={l.notes} />}
          <a href={l.url} onClick={e => (e.preventDefault(), page())}>
            Release page ↗
          </a>
        </div>
      )}
      {u.back && bridge?.updateBack && <GoBack back={u.back} now={u.version} />}
      {u.sandboxOff && (
        <p className="muted small">
          Chromium's sandbox is off: this Linux doesn't let Laki use it (Ubuntu 23.10 and later restrict it).{' '}
          <a href={SANDBOX_DOCS} onClick={e => (e.preventDefault(), openExternal(SANDBOX_DOCS))}>
            Turn it on ↗
          </a>{' '}
          with one AppArmor profile, once.
        </p>
      )}
      <p className="muted small update-back">
        A release went wrong for you?{' '}
        <a href={RELEASES_URL} onClick={e => (e.preventDefault(), openExternal(RELEASES_URL))}>
          Earlier versions ↗
        </a>{' '}
        have their own downloads: install one over this copy, your data stays.
      </p>
      <Switch className="switch-row" on={on} onChange={onOn}>
        <Says title="Check for updates" hint="At launch and every 4 hours Laki asks GitHub for its newest release: the status bar says so until you update, a toast once per version. Nothing downloads until you click Update." />
      </Switch>
      <div className="switch-row update-delay">
        <div className="seg" role="radiogroup" aria-label="Update delay">
          {UPDATE_DELAYS.map(d => (
            <button key={d} type="button" role="radio" aria-checked={delay === d} className={delay === d ? 'on' : ''} onClick={() => onDelay(d)} data-tip={d ? `Offered once it's ${d} day${d > 1 ? 's' : ''} old` : "Offered as soon as it's out"}>
              {d ? `${d}d` : 'None'}
            </button>
          ))}
        </div>
        <Says title="Update delay" hint="Offer a release only once it's this old: others find its problems first. Skip the delay once lets one in now." />
      </div>
      <p className="muted small update-foot">
        <span>After an update, the yellow bar offers to restart Laki's daemon when you're ready.</span>
        <a href={RELEASES_URL} onClick={e => (e.preventDefault(), openExternal(RELEASES_URL))}>
          All releases ↗
        </a>
      </p>
    </div>
  )
}

const CLI_DOCS = docUrl('docs/guide.md#cli')
// the laki command for any shell (core.ts cliInstall): a launcher in Homebrew's bin, /usr/local/bin or ~/.local/bin
export type CliState = { path?: string; current: boolean; onPath: boolean; other?: string; to: string }
export type CliApi = { state(): Promise<CliState>; install(): Promise<CliState>; remove(): Promise<CliState> }
export function CliField({ api, onSkill }: { api: CliApi; onSkill?: () => void }) {
  const [st, setSt] = useState<CliState | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => void api.state().then(setSt, e => setErr((e as Error).message)), [])
  const run = (f: () => Promise<CliState>) => f().then(x => (setSt(x), setErr('')), e => setErr((e as Error).message))
  if (!st) return <p className="muted small">{err || 'Looking…'}</p>
  const dir = st.to.replace(/\/laki$/, '')
  return (
    <div className="setting-box">
      <div className="row cli-row">
        <Says
          title={st.path ? (st.current ? 'Command line tool: installed' : 'Command line tool: installed, from another copy of Laki') : 'Command line tool'}
          hint={
            <>
              {st.path ? `${st.path}${st.current ? '' : ': install again to point it at this one'}` : `Puts a small launcher at ${st.to}`}
              <span className="cli-links">
                <a href={CLI_DOCS} onClick={e => (e.preventDefault(), openExternal(CLI_DOCS))}>
                  CLI reference ↗
                </a>
                {onSkill && (
                  <a href="#skill" onClick={e => (e.preventDefault(), onSkill())}>
                    Agent skill ›
                  </a>
                )}
              </span>
            </>
          }
        />
        <span className="grow" />
        {(!st.path || !st.current) && (
          <button type="button" className="primary" onClick={() => run(api.install)}>
            {st.path ? 'Install again' : 'Install the laki command'}
          </button>
        )}
        {st.path && (
          <button type="button" onClick={() => run(api.remove)}>
            Remove
          </button>
        )}
      </div>
      {st.path && !st.onPath && (
        <p className="muted small">
          {dir} isn't on your PATH: add <code>export PATH="{dir}:$PATH"</code> to your shell's profile (~/.zshrc), then open a new terminal.
        </p>
      )}
      {st.other && <p className="muted small">Another laki comes first on your PATH: {st.other} (npm link?). Your shell runs that one.</p>}
      {err && <p className="field-err">{err}</p>}
    </div>
  )
}

// B3: Uninstall Laki (daemon uninstall.ts): each piece Laki put outside its app as a row, looked at as it opens; the data
// only when ticked. Uninstall (a second click confirms) removes them and stops the daemon; the app then asks to go to
// the Trash (main's uninstalled). A failed row says why, with its command to copy
export type UninstallApi = (o: { data?: boolean; worktrees?: boolean; scratch?: boolean; run?: boolean; stop?: boolean; app?: string }) => Promise<{ rows: UninstallRow[] }>
const ROW_MARK: Record<UninstallRow['state'], string> = { todo: '○', done: '✓', failed: '✕', none: '–', kept: '–', later: '…' }
const PICKS = { worktrees: 'the worktrees', data: 'my data', scratch: 'No project files' }
export function UninstallField({ api: ask }: { api: UninstallApi }) {
  const api: UninstallApi = async o => ask({ ...o, ...(a => a && { app: a })(await bridge?.appDir?.()) }) // S91: the row of the app's own folder
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState<UninstallRow[] | null>(null)
  const [pick, setPick] = useState({ data: false, worktrees: false, scratch: false }) // what goes only when ticked
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const look = (o: typeof pick) => api(o).then(r => (setRows(r.rows), setErr('')), e => setErr((e as Error).message))
  const done = rows?.some(r => r.state === 'done')
  const go = () => (setBusy(true), api({ ...pick, run: true, stop: true }).then(r => setRows(r.rows), e => setErr((e as Error).message)).finally(() => setBusy(false)))
  const picked = (Object.keys(PICKS) as (keyof typeof PICKS)[]).filter(k => pick[k]).map(k => PICKS[k])
  if (!open)
    return (
      <div className="row cli-row">
        <Says title="Uninstall Laki" hint="Removes what Laki put outside its app: the laki command, the agent skills, the background daemon; your repos, worktrees and No project files stay" />
        <span className="grow" />
        <button type="button" onClick={() => (setOpen(true), void look(pick))}>
          Uninstall Laki…
        </button>
      </div>
    )
  return (
    <div className="setting-box uninstall">
      <b>Uninstall Laki</b>
      {!rows && <p className="muted small">{err || 'Looking…'}</p>}
      {rows?.map(r => (
        <div key={r.id} className={`row uninstall-row ${r.state}`}>
          <span className="uninstall-mark" aria-label={r.state}>
            {busy && r.state === 'todo' ? <span className="glyph spin" /> : ROW_MARK[r.state]}
          </span>
          {r.id in PICKS && r.state !== 'none' && !done ? (
            <label className="grow check">
              <input type="checkbox" checked={pick[r.id as keyof typeof PICKS]} disabled={busy} onChange={e => (p => (setPick(p), setSure(false), void look(p)))({ ...pick, [r.id]: e.target.checked })} /> Also delete {PICKS[r.id as keyof typeof PICKS]} <span className="muted small">{r.detail}</span>
            </label>
          ) : (
            <span className="grow">
              {r.label} <span className="muted small">{r.detail}</span>
              {r.why && <span className={r.state === 'failed' ? 'warn small' : 'muted small'}> · {r.why}</span>}
            </span>
          )}
          {r.cmd && (r.state === 'failed' || r.id === 'next') && (
            <button type="button" className="link small" onClick={() => void navigator.clipboard.writeText(r.cmd!)}>
              Copy command
            </button>
          )}
        </div>
      ))}
      {rows && !done && (
        <div className="row-buttons">
          <button type="button" className="danger" disabled={busy} onClick={() => (sure ? void go() : setSure(true))}>
            {busy ? 'Uninstalling…' : sure ? `Really uninstall${picked.length ? ` and delete ${picked.join(' and ')}` : ''}?` : 'Uninstall'}
          </button>
          <button type="button" disabled={busy} onClick={() => (setOpen(false), setSure(false), setRows(null))}>
            Cancel
          </button>
        </div>
      )}
      {err && <p className="field-err">{err}</p>}
    </div>
  )
}

// laki backup / laki restore (daemon dataBackup.ts): Back up… writes laki-backup-<time>.tgz into a folder you pick;
// Restore… takes a .tgz, says what changes (a dry run), and its Restore restores it (what's here goes aside; Laki restarts)
type Restore = { dryRun?: boolean; manifest: { laki: string; made: number }; rows: { what: string; now: number; backup: number }[]; dropped: number; aside: string }
export type BackupApi = { make: (file: string, artifacts?: boolean) => Promise<{ file: string; bytes: number; left?: { files: number; bytes: number } }>; size: () => Promise<{ artifacts: { files: number; bytes: number } }>; restore: (o: { file: string; dryRun?: boolean }) => Promise<Restore> }
const KINDS: Record<string, string> = { work: 'Unpushed work', projects: 'Projects', workspaces: 'Workspaces', notes: 'Notes', specs: 'Specs & brainstorms', workflows: 'Workflows', extensions: 'Extensions', aiChats: 'Laki AI chats', prompts: 'Prompts', reviewComments: 'Review comments', bots: 'Bots', recordings: 'Browser recordings', scratch: 'No project files', artifacts: 'Artifact files' }
const stampOf = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}${String(d.getSeconds()).padStart(2, '0')}`
// R189: the weekly backup's unpushed work (daemon/workBackup.ts): what it would add said as it's turned on
export function WorkBackup({ on, set }: { on: boolean; set: (on: boolean) => void }) {
  const [said, setSaid] = useState('')
  const look = () => (setSaid('Counting…'), void api.call<{ work?: { projects: number; entries: number; bytes: number; secrets: string[] } }>('dataBackup', { dryRun: true, work: true }).then(({ work: w }) => setSaid(!w?.entries ? 'Nothing of yours is only on this Mac now.' : `Now: ${w.entries} in ${w.projects} project${w.projects === 1 ? '' : 's'}, ${(w.bytes / 1e6).toFixed(1)} MB.${w.secrets.length ? ` Something that looks like a secret in ${w.secrets.slice(0, 5).join('; ')}${w.secrets.length > 5 ? ` and ${w.secrets.length - 5} more` : ''}.` : ''}`), (e: Error) => setSaid(e.message)))
  return (
    <Switch className="switch-row" on={on} onChange={v => (set(v), v ? look() : setSaid(''))}>
      <Says title="With unpushed work" hint={said || 'Commits no server has and uncommitted files of each workspace, archived and deleted ones too; never ignored files (.env). laki restore --work brings them back beside what is there'} />
    </Switch>
  )
}
export function BackupField({ api }: { api: BackupApi }) {
  const [said, setSaid] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [plan, setPlan] = useState<{ file: string; r: Restore } | null>(null)
  const [art, setArt] = useState(false)
  const [size, setSize] = useState('')
  useEffect(() => void (art && (setSize(''), api.size().then(r => setSize(`${r.artifacts.files} files, ${(r.artifacts.bytes / 1e6).toFixed(1)} MB`), (e: Error) => setErr(e.message)))), [art]) // counted as it's ticked
  const pick = useRef<HTMLInputElement>(null)
  const run = (f: () => Promise<unknown>) => (setBusy(true), setErr(''), setSaid(''), void f().catch(e => setErr((e as Error).message)).finally(() => setBusy(false)))
  const make = () =>
    run(async () => {
      const at = await bridge?.pickFolder()
      if (!at) return
      const r = await api.make(`${at}/laki-backup-${stampOf()}.tgz`, art)
      setSaid(`Saved ${r.file} (${(r.bytes / 1e6).toFixed(1)} MB)${r.left ? `. Left out: ${r.left.files} files of No project workspaces, ${(r.left.bytes / 1e6).toFixed(1)} MB (200 MB at most, none it can't read; With artifacts takes the rest)` : ''}`)
    })
  const chosen = (f?: File) => {
    const file = f && bridge?.pathOf?.(f)
    if (file) run(async () => setPlan({ file, r: await api.restore({ file, dryRun: true }) }))
  }
  const restore = (file: string) => run(async () => (await api.restore({ file }), setPlan(null), setSaid('Restored: Laki restarts now')))
  return (
    <>
      <div className="row cli-row">
        <Says title="Back up or restore" hint="Your projects, settings, notes, specs, workflows and their history, extensions and their data, bots, browser recordings, No project files, Laki AI chats and review comments in one .tgz. Not in it: keys, sign-ins, extensions' and bots' secrets, logs, worktrees, and the workspaces' artifacts unless you tick them. Kept turns (Undo and rewind history) stay on this Mac. It holds your settings' env values: keep it safe" />
        <span className="grow" />
        <label className="small" data-tip="What agents kept in the workspaces' storage folders: reports, screenshots, files">
          <input type="checkbox" checked={art} disabled={busy} onChange={e => setArt(e.target.checked)} /> With artifacts{art && <span className="muted"> ({size || 'counting…'})</span>}
        </label>
        <button type="button" disabled={busy} onClick={make}>
          Back up…
        </button>
        <button type="button" disabled={busy} onClick={() => pick.current?.click()}>
          Restore…
        </button>
        <input ref={pick} type="file" accept=".tgz,.gz" hidden onChange={e => (chosen(e.target.files?.[0]), (e.target.value = ''))} />
      </div>
      {plan && (
        <div className="setting-box">
          <b>Restore {plan.file.split('/').pop()}</b>
          <p className="muted small">
            Made by Laki {plan.r.manifest.laki} on {new Date(plan.r.manifest.made).toLocaleString()}. Here now → in the backup:
          </p>
          {plan.r.rows.map(x => (
            <div key={x.what} className="row">
              <span className="grow">{KINDS[x.what] ?? x.what}</span>
              <span className={x.now === x.backup ? 'muted small' : 'small'}>
                {x.now} → {x.backup}
              </span>
            </div>
          ))}
          <p className="muted small">What's here goes to {plan.r.aside} first, then Laki restarts and its terminals close. Kept turns (Undo and rewind history) stay on this Mac.</p>
          <div className="row-buttons">
            <button type="button" className="danger" disabled={busy} onClick={() => restore(plan.file)}>
              {busy ? 'Restoring…' : 'Restore'}
            </button>
            <button type="button" disabled={busy} onClick={() => setPlan(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {said && <p className="muted small">{said}</p>}
      {err && <p className="field-err">{err}</p>}
    </>
  )
}

// #H1: the output in use now and whether Out loud would speak there (Only on headphones); its name unknown (no media
// permission given): said so, and silent

// Settings › General › Sync (daemon settingsSync.ts, laki sync): settings, workflows and extensions through a private
// git repo of yours; a sync only when asked. A conflict waits for Finish (its files fixed, by you or an agent) or Undo;
// a secret-looking value stops it, with Don't send and Send anyway
type SyncState = { repo?: string; branch?: string; at?: number; dir?: string; theirs?: boolean; mine?: boolean; ask?: boolean; lacks?: { workflows: string[]; widgets: string[] } /* R147: here, not in the repo */; aside?: string /* where what was here is kept */; conflicts?: string[]; secrets?: { file: string; kind: string }[] }
type Mode = 'both' | 'pull' | 'push'
export function SyncField({ call, back, toast }: { call: Call; back?: boolean /* F97: the daemon can */; toast?: (text: string, undo?: () => void) => void }) {
  const [s, setS] = useState<SyncState | null>(null)
  const [repo, setRepo] = useState('')
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const [mode, setMode] = useState<Mode>('both')
  const run = (what: string, f: () => Promise<SyncState>) => (setBusy(what), setErr(''), void f().then(setS, e => setErr((e as Error).message)).finally(() => setBusy('')))
  useEffect(() => run('Checking…', () => call<SyncState>('syncStatus', { fetch: true })), []) // once, as the page opens
  const sync = (m: Mode, send?: boolean) => (setMode(m), run(m === 'pull' ? 'Bringing in…' : m === 'push' ? 'Sending…' : 'Syncing…', () => call<SyncState>('syncRun', { mode: m, ...(send && { send }) })))
  // F97: what was here before, back again; its Undo puts this back the same way
  const putBack = (at: string) => run('Putting back…', () => call<SyncState>('syncBack', { at }).then(r => (toast?.('Put back what this Mac had before the sync', r.aside ? () => putBack(r.aside!.split('/').pop()!) : undefined), { ...r, aside: undefined, mine: !!r.repo })))
  const connect = (o: object) => run('Connecting…', () => call<SyncState>('syncSetup', o))
  const prompt = (x: SyncState) =>
    `Resolve the git merge conflicts in ${x.dir} (Laki's settings sync): ${x.conflicts!.join(', ')}. Keep both sides' changes where they don't clash; where they do, ask me. settings.json must stay valid JSON. Leave no conflict markers, and don't commit: I finish the sync in Laki.`
  if (!s) return <p className="muted small">{busy || err || 'Checking…'}</p>
  return (
    <>
      {!s.repo && !s.ask && (
        <>
          <div className="row cli-row">
            <Says title="Sync between your Macs" hint="Profiles, prompt templates, workflows, extensions and settings, through a private git repo of yours. Not this Mac's own: folders, keys, sign-ins, remote access. Only when you ask" />
          </div>
          <div className="row">
            <input className="grow" value={repo} placeholder="owner/laki-settings, or a git URL" onChange={e => setRepo(e.target.value)} />
            <button type="button" disabled={!!busy || !repo.trim()} onClick={() => connect({ repo: repo.trim() })} data-tip="A private repo you have">
              Use this repo
            </button>
            <button type="button" disabled={!!busy || !/^[\w.-]+(\/[\w.-]+)?$/.test(repo.trim())} onClick={() => connect({ create: repo.trim() })} data-tip="A new private repo on GitHub (gh)">
              Create on GitHub
            </button>
          </div>
        </>
      )}
      {s.ask && (
        <div className="setting-box">
          <b>Both sides have settings</b>
          <p className="muted small">The repo and this Mac each have their own. Merge both keeps the two (a setting changed on both waits for you), or take the repo's over this Mac's.</p>
          {([['workflow', s.lacks?.workflows], ['extension', s.lacks?.widgets]] as const).map(([what, names]) => !!names?.length && (
            <p key={what} className="warn small">The repo has none of {names.length === 1 ? `this ${what}` : `these ${names.length} ${what}s`}: {names.join(', ')}. Use the repository's removes {names.length === 1 ? 'it' : 'them'} here, a copy kept.</p>
          ))}
          <div className="row-buttons">
            <button type="button" className="primary" disabled={!!busy} onClick={() => connect({ repo: s.repo, first: 'merge' })}>
              Merge both
            </button>
            <button type="button" disabled={!!busy} onClick={() => connect({ repo: s.repo, first: 'theirs' })}>
              Use the repository's
            </button>
            <button type="button" disabled={!!busy} onClick={() => setS({})}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {s.aside && (
        <p className="muted small">
          What this Mac had before is kept in <span className="mono">{s.aside}</span>{' '}
          {back && <button type="button" className="link small" disabled={!!busy} onClick={() => putBack(s.aside!.split('/').pop()!)}>Put it back</button>}
        </p>
      )}
      {s.repo && !s.ask && (
        <>
          <div className="row cli-row">
            <Says title={s.repo} hint={`${s.branch ?? 'main'} · ${s.at ? `last synced ${ago(s.at)}` : 'not synced yet'}`} />
            <span className="grow" />
            <span className={s.theirs || s.mine ? 'small' : 'muted small'}>{s.conflicts?.length ? 'A conflict waits' : s.theirs && s.mine ? 'Changes on both sides' : s.theirs ? 'Your other Mac has new changes' : s.mine ? 'Changes here not sent' : 'Up to date'}</span>
          </div>
          {!s.conflicts?.length && !s.secrets?.length && (
            <div className="row-buttons">
              <button type="button" className="primary" disabled={!!busy} onClick={() => sync('both')}>
                {busy || 'Sync now'}
              </button>
              <button type="button" disabled={!!busy} onClick={() => sync('pull')} data-tip="Their changes here; nothing sent">
                Only bring in
              </button>
              <button type="button" disabled={!!busy} onClick={() => sync('push')} data-tip="This Mac's changes up; nothing brought in">
                Only send
              </button>
              <span className="grow" />
              <button type="button" disabled={!!busy} onClick={() => void ask('Stop syncing?', { text: `This Mac stops syncing with ${s.repo}. The repo keeps what it has; your settings here stay as they are.`, ok: 'Stop syncing', danger: true }).then(ok => ok && run('Stopping…', () => call<SyncState>('syncStop')))}>
                Stop syncing…
              </button>
            </div>
          )}
          {!!s.conflicts?.length && (
            <div className="setting-box">
              <b>A conflict in {s.conflicts.join(', ')}</b>
              <p className="muted small">Both Macs changed the same lines. Fix them in {s.dir} (or have an agent do it), then Finish sync; or Undo the pull to keep this Mac's as they were.</p>
              <div className="row-buttons">
                <button type="button" className="primary" disabled={!!busy} onClick={() => run('Finishing…', () => call<SyncState>('syncResolve'))}>
                  Finish sync
                </button>
                <button type="button" disabled={!!busy} onClick={() => void navigator.clipboard.writeText(prompt(s)).then(() => setErr(''), e => setErr((e as Error).message))}>
                  Copy prompt for an agent
                </button>
                <button type="button" disabled={!!busy} onClick={() => run('Undoing…', () => call<SyncState>('syncResolve', { undo: true }))}>
                  Undo the pull
                </button>
              </div>
            </div>
          )}
          {!!s.secrets?.length && (
            <div className="setting-box">
              <b>This looks like a secret</b>
              {s.secrets.map((x, i) => (
                <p key={i} className="small">
                  {x.kind} in {x.file}
                </p>
              ))}
              <p className="muted small">Nothing was sent. Change it and sync again, or send it as it is.</p>
              <div className="row-buttons">
                <button type="button" className="primary" disabled={!!busy} onClick={() => setS({ ...s, secrets: undefined })}>
                  Don't send
                </button>
                <button type="button" className="danger" disabled={!!busy} onClick={() => sync(mode, true)}>
                  Send anyway
                </button>
              </div>
            </div>
          )}
        </>
      )}
      {err && <p className="field-err">{err}</p>}
    </>
  )
}

const WHEN_DONE_SAYS: readonly (readonly [WhenDone, string])[] = [
  ['off', 'Do nothing'],
  ['sleep', 'Sleep'],
  ['lock', 'Lock the screen'],
  ['shutdown', 'Shut down'],
]
// General's Power (U119, from Git & worktrees): what keeps the Mac awake, what it does once all is done, and terminals
// that outlive the daemon (hostOff: why new ones run in it now, R9; inDaemon: how many a restart of it stops)
export function PowerCard(p: { s: AppSettings; set: (k: Partial<AppSettings>) => void; hostOff?: string; inDaemon?: number }) {
  return (
    <Group title="Power">
    <div className="setting-box">
      <Switch className="switch-row" on={p.s.keepAwake === true} onChange={v => p.set({ keepAwake: v })}>
        <Says title="Keep the Mac awake while agents work" hint="While an agent, a bot or a workflow works, or an agent waits for your answer, the Mac doesn't go to sleep, on battery too. Closing the lid still sleeps it" />
      </Switch>
      {p.s.keepAwake === true && (
        <Switch className="switch-row sub" on={p.s.keepScreenOn === true} onChange={v => p.set({ keepScreenOn: v })}>
          <Says title="Keep the screen on" hint="Off: the screen turns off and locks as usual while the Mac stays awake" />
        </Switch>
      )}
      <label className="switch-row">
        <select value={p.s.whenDone ?? 'off'} onChange={e => p.set({ whenDone: e.target.value as WhenDone })}>
          {WHEN_DONE_SAYS.map(([k, t]) => (
            <option key={k} value={k}>
              {t}
            </option>
          ))}
        </select>
        <Says title="When everything is done" hint="Once all work is done, the Mac sleeps, locks or shuts down after a minute" />
      </label>
      <Switch className="switch-row" on={!!p.s.ptyHost} onChange={v => p.set({ ptyHost: v })}>
        <Says title="Terminals outlive the daemon" hint="New tabs' terminals keep running when the daemon crashes or restarts" />
      </Switch>
      {p.s.ptyHost && p.hostOff && <p className="hint">Off for now: {p.hostOff}. New tabs run inside Laki{p.inDaemon ? `: ${p.inDaemon} terminal${p.inDaemon === 1 ? '' : 's'} there would stop if Laki's daemon restarts (back on as the older host's last one ends)` : ''}.</p>}
    </div>
    </Group>
  )
}
