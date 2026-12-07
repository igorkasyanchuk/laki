// The laki command in any shell (Settings › General › Command line), out of core.ts (core re-exports cliState, cliInstall,
// cliRefresh, cliRemove): a launcher like the skills' in a folder on PATH: Homebrew's or /usr/local/bin when it can write
// there, else ~/.local/bin (made; PATH then says whether it's on it). core.ts keeps what it starts (LAKI_CLI, cliArgv)
import { accessSync, chmodSync, constants as fsConstants, existsSync, lstatSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { appOf, launcherOurs } from '../shared/helper.ts'
import { cliArgv, LAKI_CLI, q } from './core.ts'
import { dir } from './dir.ts'

const CLI_MARK = '# the laki CLI (written by Laki: Settings › General › Command line)'
const cliText = () => `#!/bin/sh\n${CLI_MARK}\nexec ${LAKI_CLI} "$@"\n`
const cliSpots = () => process.env.LAKI_CLI_DIRS?.split(':') ?? ['/opt/homebrew/bin', '/usr/local/bin', join(homedir(), '.local/bin')] // LAKI_CLI_DIRS: tests' own folders
const there = (f: string) => {
  try {
    return !!lstatSync(f) // a link that goes nowhere too: writing would make its target
  } catch {
    return false
  }
}
const writable = (d: string) => {
  try {
    return statSync(d).isDirectory() && (accessSync(d, fsConstants.W_OK), true)
  } catch {
    return false
  }
}
export function cliState() {
  const onPath = (d: string) => (process.env.PATH ?? '').split(':').includes(d)
  const ours = (f: string) => {
    try {
      return lstatSync(f).isFile() && readFileSync(f, 'utf8').includes(CLI_MARK) // a symlink (npm link) or a folder: not ours
    } catch {
      return false
    }
  }
  const mine = cliSpots().map(d => join(d, 'laki')).find(ours)
  const found = (process.env.PATH ?? '').split(':').filter(Boolean).map(d => join(d, 'laki')).find(f => existsSync(f)) // the one a shell runs
  return {
    path: mine, // Laki's launcher, wherever it went
    current: !!mine && readFileSync(mine, 'utf8') === cliText(), // its paths are this install's (an app moved or updated: not)
    onPath: !!mine && onPath(dirname(mine)),
    other: found && found !== mine ? found : undefined, // another laki first on PATH (npm link)
    // where Install writes: a spot with no laki of another's there (never through an npm link's symlink); none: the last, made
    to: mine ?? join(cliSpots().find(d => writable(d) && !there(join(d, 'laki'))) ?? cliSpots().at(-1)!, 'laki'),
  }
}
export function cliInstall() {
  const { to: at, path } = cliState()
  if (at !== path && there(at)) throw new Error(`${at} is another laki: remove it first, or put that folder later on your PATH`)
  mkdirSync(dirname(at), { recursive: true })
  writeFileSync(at, cliText(), { mode: 0o755 })
  chmodSync(at, 0o755)
  return cliState()
}
// as the daemon starts: Laki's launcher on PATH written again when an update changed its paths (the app's binary to the
// helper: docs/dev/helper.md), only one that drives this data dir's daemon from this same app bundle (never another
// copy's: a dev checkout, the app run from its dmg or Downloads); true: written (laki doctor --fix says so)
export function cliRefresh() {
  const { path, current } = cliState()
  if (!path || current || !launcherOurs(readFileSync(path, 'utf8'), appOf(cliArgv[0]), q(`LAKI_HOME=${dir}`))) return false
  writeFileSync(path, cliText(), { mode: 0o755 })
  return true
}
export function cliRemove() {
  const at = cliState().path
  if (at) rmSync(at) // only Laki's own (CLI_MARK): never an npm link's
  return cliState()
}
