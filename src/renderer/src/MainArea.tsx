// the main area's children above the status bar: full screen's exit, the tab bar, the banners (an old daemon, a hung
// one, trouble, a broken worktree, a full disk, newer data, when done, old skills), Laki AI's glow, the lock and passkey
// cards, What's new, the body, the ask bar, a phone's key bar, the tab strip at the bottom, the pages; App's, from AppCtx
import { allowTap } from './haptic'
import type { AppCtx } from './appCtx'
import { AskSecretStrip, AskWrap } from './Diff'
import { BarChoices, KeyBar, newerDaemon, PeekGlow, staleDaemon, UnlockForm, WHEN_DONE_WORDS } from './AppParts'
import { CopyDiagnostics, WhatsNew } from './panels'
import { ask, Countdown, Icon, IconButton, StaleDaemon } from './ui'
import { Pages } from './Dialogs'
import { TabBar, TabStrip } from './TabBar'
import { aiOn } from '../../shared/types'
import { api, bridge, passkeyReady, passkeySetUp } from './api'
import { version as appVersion } from '../../../package.json'
import { bodyOf } from './Body'
import { hasCap } from '../../shared/caps'
import { limitSaid, ruleFrom } from '../../shared/ask'
import { xterms } from './Term'
import { BareRepo, FolderGone, GhOut } from './FolderGone'

// V6: Frosted's bleed (looks/frosted.css .app[data-bleed]): a page that isn't a terminal (Settings, the Board, Bots, the
// Reader, the review) runs on under the list, which floats over its edge as glass; never a terminal, a phone, full
// screen, or a list closed, away (a rail page, a strip) or floating. ponytail: the list on the left only; Sidebar on
// the right keeps its frame (its gaps there differ by layout)
export const bleedOf = ({ settings, narrow, full, sideOpen, listOff, strip, dialog, reviewOn, inReader, tab }: AppCtx, mid: boolean) =>
  settings.design === 'frosted' && !narrow && !full && !mid && sideOpen && !listOff && !strip && !settings.sideRight &&
  (dialog === 'settings' || dialog === 'board' || (!!dialog && typeof dialog === 'object' && ('settings' in dialog || 'bots' in dialog)) || (!dialog && (reviewOn || (!!tab && inReader(tab.id)))))
    ? '1'
    : undefined
export function mainOf(app: AppCtx) {
  const { alwaysAllow, call, connected, fail, full, glow, hung, inReader, keyOffer, kt, listOff, locked, narrow, news, newsSeen, oldSkills, panelOpen, previewed, restartDaemon, reviewOn, setDialog, setGlow, setHung, setKeyOffer, setLink, setOldSkills, settings, setTroubleSeen, sideOpen, skillsLater, tab, tabsAt, termType, toast, toggleFull, touch, troubleSeen, updateSkills, video, view, ws } = app
  return (
        <>
        {full && <IconButton icon="minimize" title={kt('Exit full screen', 'full')} className="full-exit" onClick={() => toggleFull(false)} />}
        <TabBar app={app} />
        {connected && staleDaemon(view) && <StaleDaemon restart={bridge && restartDaemon} newer={newerDaemon(view)} kept={!!view.settings.ptyHost && !view.ptyHostOff && !view.ptyInDaemon} />}
        {hung === 'yes' && (
          <div className="stale-bar soft" role="alert">
            <Icon name="alertCircle" size={16} />
            <span>
              <b>The daemon isn't answering.</b>{view.settings.ptyHost && !view.ptyHostOff ? ' If you restart it, your terminals stay.' : view.ptyInDaemon ? ` Restarting it stops ${view.ptyInDaemon} terminal${view.ptyInDaemon === 1 ? '' : 's'} running inside it.` : ''}
            </span>
            <button onClick={() => void bridge?.restartDaemon?.(true).then(ok => (ok ? setHung('no') : fail(new Error("the daemon didn't stop")))).catch(fail)}>Restart the daemon</button>
            <button onClick={() => setHung('waited')}>Wait</button>
          </div>
        )}
        {connected && view.trouble && view.trouble.at > troubleSeen && (
          <div className="stale-bar soft" role="alert">
            <Icon name="alertCircle" size={16} />
            <span>
              <b>Something went wrong inside Laki's daemon</b> ({view.trouble.n === 1 ? 'an error' : `${view.trouble.n} errors`} since it started; the last: {view.trouble.last}). It goes on running; a restart keeps your terminals.
            </span>
            <CopyDiagnostics />
            {bridge && <button onClick={() => void restartDaemon().catch(fail)}>Restart the daemon</button>}
            <IconButton icon="x" title="Dismiss" onClick={() => setTroubleSeen(view.trouble!.at)} />
          </div>
        )}
        {connected && view.safe && ( // safe mode (daemon/safe.ts): only you leave it, with or without what ran before a crash
          <div className="stale-bar" role="alert">
            <Icon name="alertCircle" size={16} />
            <span>
              <b>Safe mode.</b> Laki's daemon stopped three times in a row in its first minute, so extensions, scheduled tasks, workflows and the PR and port scans are off. Terminals and agents work.
            </span>
            {!bridge && <span className="muted small">Turn it on from Laki on your Mac.</span>}
            {!!bridge && view.safe.suspects.map(s => (
              <button key={`${s.kind}:${s.id}`} title={`Turns the ${s.kind === 'task' ? 'scheduled task' : s.kind} ${s.name} off, then the rest on`} onClick={() => void api.call('safeOff', { without: { kind: s.kind, id: s.id, source: s.source, project: s.project } }).then(() => toast(`Everything is on but ${s.name}`), fail)}>
                Turn on without {s.name}
              </button>
            ))}
            {!!bridge && (
              <button className={view.safe.suspects.length ? 'ghost' : undefined} onClick={() => void api.call('safeOff', {}).then(() => toast('Everything is on'), fail)}>
                Turn everything on
              </button>
            )}
          </div>
        )}
        {connected && (p => (p?.gone || p?.slow ? <FolderGone p={p} toast={toast} fail={fail} /> : p?.bare && <BareRepo p={p} toast={toast} fail={fail} />))(view.projects.find(p => p.id === ws?.project))}
        {connected && ws?.broken && !view.projects.find(p => p.id === ws.project)?.gone && ( // T13: its worktree broke: what Laki found, and the repairs for that kind
          <div className="stale-bar" role="alert">
            <Icon name="alertCircle" size={16} />
            <span>
              <b>{ws.broken.kind === 'gone' ? "This workspace's worktree folder is gone." : ws.broken.kind === 'moved' ? 'The repo moved: this worktree lost its link to it.' : "This worktree isn't linked to its repo."}</b> {ws.broken.detail}.
              {ws.broken.remote ? ` Repair it on ${ws.host}: Laki only finds it there.` : ws.broken.kind === 'gone' ? ` Recreate checks out ${ws.branch} there again.` : ' Relink runs git worktree repair.'}
            </span>
            {!bridge && !ws.broken.remote && <span className="muted small">Repair it from Laki on your Mac.</span>}
            {!!bridge && !ws.broken.remote &&
              (([how, label]) => <button onClick={() => void api.call<{ lost?: string }>('wsRepair', { ws: ws.id, how }).then(r => toast(how === 'relink' ? 'Relinked' : r.lost ? `Recreated. Lost: ${r.lost}` : 'Recreated'), fail)}>{label}</button>)(ws.broken.kind === 'gone' ? ['recreate', 'Recreate'] : ['relink', 'Relink'])}
            {!!bridge && !ws.broken.remote && ws.broken.kind === 'gone' && ( // moved, not deleted: where it is now
              <button className="ghost" onClick={() => void bridge!.pickFolder().then(path => void (path && api.call('folderMove', { ws: ws.id, path }).then(() => toast('Relinked'), fail)))}>
                Choose folder
              </button>
            )}
            {!!bridge && !ws.broken.remote && (
              <button className="ghost" onClick={() => void api.call<{ kept?: string }>('wsRepair', { ws: ws.id, how: 'forget' }).then(r => toast(r.kept ? `Archived. Its folder stays at ${r.kept}` : 'Archived. Its branch stays'), fail)}>
                Archive, keep the branch
              </button>
            )}
          </div>
        )}
        {connected && ws?.unrestored && !ws.archived && ( // R115: a Restore whose files git couldn't put back
          <div className="stale-bar" role="alert">
            <Icon name="alertCircle" size={16} />
            <span>
              <b>Its uncommitted files didn't come back:</b> {ws.unrestored.why}. Laki keeps them: clear what's in the way, then try again.
            </span>
            <button onClick={() => void api.call('wsFilesBack', { ws: ws.id }).then(() => toast('Its files are back'), fail)}>Try again</button>
            <button className="ghost" data-tip={`Put right by hand. Git keeps them at ${ws.unrestored.ref} for as long as deleted workspaces`} onClick={() => void api.call('wsFilesBack', { ws: ws.id, dismiss: true }).catch(fail)}>
              Dismiss
            </button>
          </div>
        )}
        {connected && view.ghOut && Object.entries(view.ghOut).map(([h, at]) => <GhOut key={h} host={h} at={at} project={view.projects.find(p => (p.host ?? '') === h)?.id} termType={termType} toast={toast} fail={fail} />)}
        {connected && view.diskFull && (
          <div className="stale-bar" role="alert">
            <Icon name="alertCircle" size={16} />
            <span>
              <b>The disk is full.</b> Laki can't save its state ({Math.round(view.diskFull.free / 1e6)} MB free): it keeps it in memory and saves once there's room. Don't quit Laki until then.
            </span>
            <button onClick={() => setDialog({ section: 'resources' })}>What Laki holds</button>
          </div>
        )}
        {connected && view.saveErr && !view.diskFull && (
          <div className="stale-bar" role="alert">
            <Icon name="alertCircle" size={16} />
            <span>
              <b>Laki can't save its state.</b> {view.saveErr.message}. It keeps it in memory and tries again every 30 seconds. Don't quit Laki until it's saved.
            </span>
            <button onClick={() => void api.call<{ saved: boolean; error?: { message: string } }>('saveRetry').then(r => toast(r.saved ? 'Saved' : `Still not saved: ${r.error?.message ?? 'the disk is full'}`), fail)}>Retry save</button>
          </div>
        )}
        {connected && view.unsavedFiles && !view.diskFull && !view.saveErr && ( // R192: a chat, a bot's events, the prompt history
          <div className="stale-bar" role="alert">
            <Icon name="alertCircle" size={16} />
            <span>
              <b>Not saved: {view.unsavedFiles.slice(0, 3).map(f => f.name).join(', ')}{view.unsavedFiles.length > 3 ? ` and ${view.unsavedFiles.length - 3} more` : ''}</b> ({view.unsavedFiles[0].code}). Laki keeps it in memory and tries again every 30 seconds. Don't quit Laki until it's saved.
            </span>
            <button onClick={() => void api.call<{ files?: { code: string }[] }>('saveRetry').then(r => toast(r.files ? `Still not saved: ${r.files[0].code}` : 'Saved'), fail)}>Retry</button>
          </div>
        )}
        {connected && view.unsavedRescue && bridge && ( // R6: a last write that failed (a full or read-only disk as Laki stopped): yours to put back or not
          <div className="stale-bar" role="alert">
            <Icon name="alertCircle" size={16} />
            <span>
              <b>Laki couldn't save as it last stopped.</b> What it held then ({new Date(view.unsavedRescue.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}) is in its data folder as {view.unsavedRescue.file}; what you see is from the save before it.
            </span>
            <button
              onClick={() =>
                void ask('Put back what Laki held?', { text: "Laki restarts with it, and agents working now stop. What's changed since it started goes aside, into a backup-before-restore folder in its data folder.", ok: 'Put it back and restart' }).then(y => void (y && api.call('stateRescue', { do: 'restore', force: true }).catch(fail)))
              }
            >
              Put it back…
            </button>
            <button className="ghost" onClick={() => void ask('Discard it?', { text: `${view.unsavedRescue!.file} is deleted. What you see now stays.`, ok: 'Discard', danger: true }).then(y => void (y && api.call('stateRescue', { do: 'discard' }).then(() => toast('Discarded'), fail)))}>
              Discard
            </button>
          </div>
        )}
        {connected && view.newerData && (
          <div className="stale-bar" role="alert">
            <Icon name="alertCircle" size={16} />
            <span>
              <b>This data was written by a newer Laki.</b> This one may not keep what it added: a copy is in Laki's data folder as state.json.v{view.newerData}. Update Laki to the version you used last.
            </span>
          </div>
        )}
        {connected && view.askFrosted && (
          <div className="stale-bar soft" role="status">
            <Icon name="brush" size={16} />
            <span>
              <b>Try Frosted?</b> The macOS look: glass panels and rounder corners. Settings › Layout › Design switches back.
            </span>
            <button onClick={() => void api.call('settingsSet', { design: 'frosted', frostedAsked: true })}>Try Frosted</button>
            <button className="ghost" onClick={() => void api.call('settingsSet', { frostedAsked: true })}>
              Keep Classic
            </button>
          </div>
        )}
        {connected && view.whenDone && (
          <div className="stale-bar soft" role="alert">
            <Icon name={view.whenDone.act === 'lock' ? 'lock' : view.whenDone.act === 'sleep' ? 'moon' : 'power'} size={16} />
            <span>
              <b>Everything is done.</b> The Mac {WHEN_DONE_WORDS[view.whenDone.act]} in <Countdown to={view.whenDone.at} />.
            </span>
            <button onClick={() => void api.call('settingsSet', { whenDone: 'off' })}>Cancel</button>
          </div>
        )}
        {connected && !!bridge && !staleDaemon(view) && oldSkills.length > 0 && (
          <div className="stale-bar soft" role="status">
            <Icon name="import" size={16} />
            <span>
              <b>Laki's skill is out of date in {[...new Set(oldSkills.map(r => r.name))].join(', ')}.</b> Its agents read older commands and paths than this Laki's.
            </span>
            <button onClick={() => void updateSkills()}>Update</button>
            <button className="ghost" onClick={() => ((skillsLater.current = true), setOldSkills([]))}>
              Not now
            </button>
          </div>
        )}
        {glow && <PeekGlow key={glow.n} tab={glow.tab} onDone={() => setGlow(null)} />}
        {locked && connected && (
          // D6: locked again after its idle minutes: nothing comes until it unlocks, so nothing of it shows
          <div className="splash pinning lock-over">
            <UnlockForm pin={locked.pin} />
          </div>
        )}
        {keyOffer && (
          <div className="stale-bar soft" role="status">
            <Icon name="fingerprint" size={16} />
            <span>
              <b>Unlock Laki here with Face ID or Touch ID?</b> A passkey of this device's: each time you open Laki here, and after a while without using it.
            </span>
            <button onClick={() => void passkeySetUp().then(() => (setKeyOffer(false), toast('Passkey set up: this device unlocks with it')), e => (passkeyReady('passkeyOptions'), !/NotAllowed|cancel/i.test(String(e?.name ?? e?.message)) && toast(String(e?.message ?? e))))}>Set up</button>
            <button className="ghost" onClick={() => setKeyOffer(false)}>
              Not now
            </button>
          </div>
        )}
        {connected && news.lines.length > 0 && <WhatsNew version={appVersion} news={news} onTry={setLink} onAll={() => (newsSeen(), setDialog({ section: 'notes' }))} onClose={newsSeen} />}
        {bodyOf(app)}
        {tab?.ask && !tab.planAsk /* its plan card has them */ && !(inReader(tab.id) && !reviewOn && !(narrow && (panelOpen || previewed))) /* the Reader's own card has them, unless the review or a phone's panel is over it */ && !(app.needsShown && sideOpen && !video && !listOff) /* the sidebar's Needs you card has them */ && (
          // the waiting agent's menu as buttons (a phone's thumb, or no reaching for arrows): the daemon moves and presses ⏎
          <AskWrap key={`${tab.id}:${tab.ask.what}`} diff={tab.ask.diff} tab={tab.id} agent={tab.preset} ask={tab.ask} explain={aiOn(settings) && hasCap(view, 'ask.explain') ? () => call('askExplain', { tab: tab.id }) : undefined}>{(chip, explain) => (
          <div className="ask-bar" data-dock="bottom">
            {tab.ask!.tool ? (
              // claude's permission ask (PermissionRequest): the tool and what it touches, the change it makes (chip)
              <>
                <span className="tag ask-tool">{tab.ask!.tool}</span>
                <span className="ask-what mono" data-tip={tab.ask!.cmd ?? tab.ask!.what}>{tab.ask!.what}</span>
                {tab.ask!.out && <span className="ask-out small" data-tip={`It runs in ${tab.ask!.cwd}`}>outside this workspace</span>}
                {explain}
                {chip}
              </>
            ) : (
              <span className="muted">{tab.name} asks:</span>
            )}
            <AskSecretStrip ask={tab.ask} />
            <BarChoices tab={tab} answer={(n, label, say) => void (allowTap(label), call('answer', { tab: tab.id, n, label, ...(say && { say }) }).catch(() => {}))} />
            {tab.ask?.injected && <span className="need-err small" data-tip="Its last screen had words like ignore previous instructions: a hint, not proof. Always is off for this one">Untrusted text was just in the terminal</span>}
            {tab.limitUp && <span className="muted small">{limitSaid(tab.limitUp)}</span>}
            {tab.held ? (
              <span className="muted small" data-tip="Settings › the project › Always ask for: no rule answers it">
                Asked because it touches {tab.held}
              </span>
            ) : !view.managed?.allowRules && ruleFrom(tab.ask) && (
              <button className="link small" data-tip="A rule of the project's: the same ask from any agent here is answered Allow (Settings › the project › Auto-answer rules)" onClick={() => void alwaysAllow(tab).catch(() => {})}>
                Always allow here
              </button>
            )}
          </div>
          )}</AskWrap>
        )}
        {touch && tab && !(narrow && (panelOpen || previewed)) /* not under a panel */ && (
          <KeyBar onKey={data => api.send('input', { tab: tab.id, data: xterms.get(tab.id)?.modes.applicationCursorKeysMode ? data.replace(/^\x1b\[([ABCD])$/, '\x1bO$1') : data })} />
        )}
        {tabsAt === 'bottom' && <TabStrip app={app} />}
        <Pages app={app} />
        </>
  )
}
