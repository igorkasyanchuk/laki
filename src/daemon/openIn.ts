// Open in: a workspace's folder, or a file in it, in an app (open -a), out of core.ts as it was (test/docs.test.ts
// CORE_MAX); core re-exports what other modules import from it. In core's cycle: nothing here reads another module's
// binding as it loads (test/load-order.test.ts).
import { existsSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import type { Workspace } from '../shared/types.ts'
import { findProject, findWs, run, shell, state } from './core.ts'
import { inside } from './files.ts'
import { widgetDir, widgetLogFile } from './widgets.ts'

// what a folder can open in, by macOS app name (open -a <app> <folder>)
export const APPS: Record<string, string> = {
  cursor: 'Cursor',
  zed: 'Zed',
  vscode: 'Visual Studio Code',
  windsurf: 'Windsurf',
  antigravity: 'Antigravity',
  sublime: 'Sublime Text',
  webstorm: 'WebStorm',
  intellij: 'IntelliJ IDEA',
  xcode: 'Xcode',
  finder: 'Finder',
  terminal: 'Terminal',
  iterm: 'iTerm',
  warp: 'Warp',
  ghostty: 'Ghostty',
}

// what a file can also open in (the Files panel's right click)
export const BROWSERS: Record<string, string> = {
  safari: 'Safari',
  chrome: 'Google Chrome',
  firefox: 'Firefox',
  arc: 'Arc',
  brave: 'Brave Browser',
  edge: 'Microsoft Edge',
}
const TERMINALS = ['terminal', 'iterm', 'warp', 'ghostty'] // a file opens its folder in them

// an app by another name too: Cursor's shell command is grok-build now (its product.json's cliCommandName and
// displayBrand), and its bundle may follow; either opens, the one installed. ponytail: a guess at the new bundle's name
const OTHER_NAMES: Record<string, string[]> = { Cursor: ['Grok Build', 'grok-build'] }
const APP_DIRS = () => ['/Applications', '/System/Applications/Utilities', join(homedir(), 'Applications')]
export const installedAs = (name: string) => [name, ...(OTHER_NAMES[name] ?? [])].find(n => APP_DIRS().some(d => existsSync(join(d, `${n}.app`))))
// the apps installed (Finder and Terminal always are); browsers are only for files
export function apps() {
  return Object.entries({ ...APPS, ...BROWSERS })
    .filter(([id, name]) => id === 'finder' || installedAs(name))
    .map(([id, name]) => ({ id, name, ...(BROWSERS[id] && { browser: true }) }))
}

// open a workspace's (or a project's) folder, or a file in it, in an app; 'editor' is the one in Settings, 'default'
// macOS's for the file
// log: an extension's log file (its Logs tab's Show in Finder); storage: the file is the workspace's storage folder's
// (an artifact the viewer can't show: its card's Open in editor), never on a host
const openFail = (e: unknown): never => {
  throw new Error(String((e as { stderr?: unknown; message?: string }).stderr || (e as Error).message).trim().split('\n')[0])
}
const LAUNCH = /\.(app|command|tool|terminal|workflow|pkg|mpkg|scpt|scptd|applescript|jar|fileloc|inetloc|webloc|afploc|ftploc|mailloc|newsloc|vncloc|atloc|prefpane|saver|mobileconfig)\/?$/i // fileloc and its kin open their target (a script there would run); a pane, saver or profile installs
export async function openIn(o: { ws?: string; project?: string; widget?: string; log?: boolean; app: string; file?: string; storage?: boolean }) {
  const file = !!(o.file && o.ws) || !!(o.widget && o.log)
  const inWs = (w: Workspace) => (o.storage ? (w.storage && !w.host ? { ...w, path: w.storage } : openFail({ message: 'no storage folder' })) : w)
  const path = o.widget && o.log ? widgetLogFile(o.widget) : file ? inside(inWs(findWs(o.ws!)), o.file!) : o.ws ? inWs(findWs(o.ws)).path : o.widget ? widgetDir(o.widget) : findProject(o.project ?? '').path
  const pid = o.ws ? findWs(o.ws).project : o.widget ? undefined : findProject(o.project ?? '').id // editors are by id
  const host = o.ws ? (o.storage ? undefined : findWs(o.ws).host) : o.widget ? undefined : findProject(o.project ?? '').host
  return openPath(path, o.app, pid, host, file)
}
// a path (the daemon's own: openIn's, a rule file agentContext lists) in an app; editor: the project's, else Settings'
export async function openPath(path: string, as: string, pid?: string, host?: string, file = true) {
  const s = state.settings ?? {}
  const app = as === 'editor' ? (pid && s.editors?.[pid]) || s.editor || 'cursor' : as
  if (host) {
    // a folder or file on an SSH host: the editors with Remote - SSH open it there
    const scheme = ({ vscode: 'vscode', cursor: 'cursor', windsurf: 'windsurf' } as Record<string, string>)[app]
    if (!scheme) throw new Error(`${APPS[app] ?? BROWSERS[app] ?? 'That app'} can't open a folder on ${host}: Cursor, VS Code or Windsurf can (Remote - SSH)`)
    return void (await run('open', [`${scheme}://vscode-remote/ssh-remote+${host}${path.split('/').map(encodeURIComponent).join('/')}`]).catch(openFail))
  }
  if (app === 'custom') {
    if (!s.editorCmd?.trim()) throw new Error('set the editor command in Settings (⌘,)')
    return void (await run(shell, ['-lc', `${s.editorCmd} "$1"`, 'editor', path], { timeout: 20000 }).catch(openFail))
  }
  const name = APPS[app] ? (installedAs(APPS[app]) ?? APPS[app]) : BROWSERS[app] // Cursor's bundle by either name
  if (!name && app !== 'default') throw new Error(`no app ${app}`)
  // L11: a file that would run (an app, a .command, an executable) is shown in Finder, never opened, by default
  const runs = file && app === 'default' && (LAUNCH.test(path) || (st => !!st?.isFile() && (st.mode & 0o111) !== 0)(statSync(path, { throwIfNoEntry: false })))
  const args = app === 'default' || app === 'finder' ? [...((file && app === 'finder') || runs ? ['-R'] : []), path] : ['-a', name, file && TERMINALS.includes(app) && !statSync(path, { throwIfNoEntry: false })?.isDirectory() ? dirname(path) : path]
  await run('open', args).catch(openFail)
}
