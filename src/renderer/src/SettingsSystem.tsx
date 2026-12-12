// Settings › General's system parts: the storage folder's use, Updates (and Go back), the laki command, Uninstall
// and Backup, out of Settings.tsx (test/docs.test.ts SETTINGS_MAX)
import { docUrl } from '../../shared/types'
import { WRAPPED } from '../../shared/starters'
import type { UninstallRow } from '../../shared/types'
import { RELEASES_URL, SANDBOX_DOCS, STATE_V, UPDATE_DELAYS, outLine } from '../../shared/update'
import type { UpdateState } from '../../shared/update'
import { ago } from '../../shared/widget'
import { Markdown } from './MarkdownView'
import { Says } from './SettingsKit'
import { bridge, openExternal } from './api'
import { Icon, Switch, ask } from './ui'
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
  const data = back.newerData ? ` Your data is in a newer format than Laki ${back.version} knows: it keeps a copy as state.json.v${STATE_V} in Laki's data folder and may not keep what ${now} added.` : ''
  const go = async () => {
    if (!(await ask(`Go back to Laki ${back.version}?`, { text: `Laki restarts as ${back.version}, and ${now} is skipped until you offer it again. Then its bar restarts Laki's daemon to match: your agents stop and resume.${data}`, ok: 'Go back' }))) return
    setErr('')
    setErr(await bridge!.updateBack!().catch((e: Error) => e.message))
  }
  return (
    <div className="row cli-row">
      <Says title={`Laki ${back.version} is kept`} hint={`${/Linux/.test(navigator.userAgent) ? 'The AppImage before this update, kept beside this one.' : 'The version before this update, checked: same developer, signature intact.'}${data}`} />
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
        <span className="grow" />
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
export type UninstallApi = (o: { data?: boolean; worktrees?: boolean; run?: boolean; stop?: boolean }) => Promise<{ rows: UninstallRow[] }>
const ROW_MARK: Record<UninstallRow['state'], string> = { todo: '○', done: '✓', failed: '✕', none: '–', kept: '–', later: '…' }
export function UninstallField({ api }: { api: UninstallApi }) {
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState<UninstallRow[] | null>(null)
  const [data, setData] = useState(false)
  const [trees, setTrees] = useState(false)
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const look = (d: boolean, w: boolean) => api({ data: d, worktrees: w }).then(r => (setRows(r.rows), setErr('')), e => setErr((e as Error).message))
  const done = rows?.some(r => r.state === 'done')
  const go = () => (setBusy(true), api({ data, worktrees: trees, run: true, stop: true }).then(r => setRows(r.rows), e => setErr((e as Error).message)).finally(() => setBusy(false)))
  if (!open)
    return (
      <div className="row cli-row">
        <Says title="Uninstall Laki" hint="Removes what Laki put outside its app: the laki command, the agent skills, the background daemon; your repos and worktrees stay" />
        <span className="grow" />
        <button type="button" onClick={() => (setOpen(true), void look(false, false))}>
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
          {r.id === 'data' && !done ? (
            <label className="grow check">
              <input type="checkbox" checked={data} disabled={busy} onChange={e => (setData(e.target.checked), setSure(false), void look(e.target.checked, trees))} /> Also delete my data <span className="muted small">{r.detail}</span>
            </label>
          ) : r.id === 'worktrees' && r.state !== 'none' && !done ? (
            <label className="grow check">
              <input type="checkbox" checked={trees} disabled={busy} onChange={e => (setTrees(e.target.checked), setSure(false), void look(data, e.target.checked))} /> Also delete the worktrees <span className="muted small">{r.detail}</span>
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
            {busy ? 'Uninstalling…' : sure ? `Really uninstall${[data && 'my data', trees && 'the worktrees'].filter(Boolean).length ? ` and delete ${[data && 'my data', trees && 'the worktrees'].filter(Boolean).join(' and ')}` : ''}?` : 'Uninstall'}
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
export type BackupApi = { make: (file: string) => Promise<{ file: string; bytes: number }>; restore: (o: { file: string; dryRun?: boolean }) => Promise<Restore> }
const KINDS: Record<string, string> = { projects: 'Projects', workspaces: 'Workspaces', notes: 'Notes', specs: 'Specs & brainstorms', workflows: 'Workflows', extensions: 'Extensions', aiChats: 'Laki AI chats', prompts: 'Prompts', reviewComments: 'Review comments', bots: 'Bots' }
const stampOf = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}${String(d.getSeconds()).padStart(2, '0')}`
export function BackupField({ api }: { api: BackupApi }) {
  const [said, setSaid] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [plan, setPlan] = useState<{ file: string; r: Restore } | null>(null)
  const pick = useRef<HTMLInputElement>(null)
  const run = (f: () => Promise<unknown>) => (setBusy(true), setErr(''), setSaid(''), void f().catch(e => setErr((e as Error).message)).finally(() => setBusy(false)))
  const make = () =>
    run(async () => {
      const at = await bridge?.pickFolder()
      if (!at) return
      const r = await api.make(`${at}/laki-backup-${stampOf()}.tgz`)
      setSaid(`Saved ${r.file} (${(r.bytes / 1e6).toFixed(1)} MB)`)
    })
  const chosen = (f?: File) => {
    const file = f && bridge?.pathOf?.(f)
    if (file) run(async () => setPlan({ file, r: await api.restore({ file, dryRun: true }) }))
  }
  const restore = (file: string) => run(async () => (await api.restore({ file }), setPlan(null), setSaid('Restored: Laki restarts now')))
  return (
    <>
      <div className="row cli-row">
        <Says title="Back up or restore" hint="Your projects, settings, notes, specs, workflows, extensions, Laki AI chats and review comments in one .tgz; no keys, sign-ins or logs. Kept turns (Undo and rewind history) stay on this Mac. It holds your settings' env values: keep it safe" />
        <span className="grow" />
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
