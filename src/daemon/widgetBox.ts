// F302: a sandbox round what an extension runs (its fetch, actions, gates, tools, stream and terminals): on for one that is
// guarded (a repo's, an agent-linked one's, an installed one), off for yours, and yours to change on its card (Store.sandbox;
// never an agent's: widgetSet). It reads none of your keys, sign-ins, browsers' data or agents' settings, nor Laki's data but its
// own (wrap.ts extProfile, extBwrapArgv), and writes only in its folder, the temp folders, its store and its instances. Not its
// settings file ($LAKI_WIDGET_FILE, read only): that one says whether it's on, trusted and sandboxed. So no laki command of its
// own works there, which needs the daemon's token. gh: its sign-in is in the Keychain, shut too: one whose needs.bins has gh gets
// the token as GH_TOKEN, and says so (boxSaid). Neither sandbox-exec nor bwrap here: refused, never run without.
// ponytail: the network is open, as for a shared MCP server; on Linux a write to its global store fails (a rename over a bind mount)
import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { ptySock } from '../ptyhost/proto.ts'
import { needsOf } from '../shared/widgetSchema.ts'
import { extBwrapArgv, extProfile } from '../shared/wrap.ts'
import { state } from './core.ts'
import { dir } from './dir.ts'
import { ghBox } from './ghAccount.ts'
import { pointsPath } from './widgetPoints.ts'
import { type Entry, guarded, kvPath, storePath } from './widgets.ts'
import { argsFile, bwrapRun, realOf, sbFile, wrapBin } from './wrapBox.ts'

export const boxedOf = (w: Entry) => w.s.sandbox ?? guarded(w)
const wantsGh = (w: Entry) => needsOf(w.m).bins.includes('gh')

// its command as it's started: itself, or in the sandbox; done: once it has ended
export function boxRun(w: Entry, cmd: string, args: string[], env: Record<string, string>): { cmd: string; args: string[]; done: () => void; mask: (t: string) => string } {
  if (!boxedOf(w)) return { cmd, args, done: () => {}, mask: t => t }
  const bin = wrapBin()
  const linux = process.platform === 'linux'
  if (!bin) throw new Error(`its sandbox needs ${linux ? 'bubblewrap (bwrap), not on this computer: install it (sudo apt install bubblewrap)' : "macOS's sandbox-exec, not on this machine"}, or turn Sandbox off on its card`)
  const inst = join(dir, 'widget-data', w.id)
  mkdirSync(inst, { recursive: true }) // its instances' folder: a bind needs it there
  const data = realOf(dir)
  const o = {
    home: realOf(homedir()), data, ptySock: realOf(ptySock()), tmp: [...new Set([realOf(tmpdir()), realOf('/tmp')])], dir: realOf(w.dir),
    store: realOf(kvPath(w.id)), write: [realOf(inst)], read: [storePath(w.id), pointsPath(w.id), join(dir, 'gh-shim'), join(dir, 'widget-data', 'laki')].map(realOf),
  }
  let token = ''
  if (wantsGh(w) && !env.GH_TOKEN && !env.GITHUB_TOKEN)
    try {
      token = ghBox(state.projects.find(p => p.id === w.project)?.ghAccount)
      Object.assign(env, { GH_TOKEN: token, GH_CONFIG_DIR: join(tmpdir(), 'laki-gh-box') }) // its own ~/.config/gh is shut
    } catch {} // gh says it isn't signed in
  const file = linux ? argsFile(extBwrapArgv(o, existsSync), 'ext') : sbFile(extProfile(o), 'ext')
  return { ...(linux ? bwrapRun(bin, file, cmd, args) : { cmd: bin, args: ['-f', file, cmd, ...args] }), done: () => rmSync(file, { force: true }), mask: t => (token ? t.split(token).join('••••') : t) }
}
// for what turning it on says
export const boxSaid = (w: Entry) =>
  boxedOf(w)
    ? `\n\nIt runs in a sandbox: it can't read your keys, sign-ins, browsers or Laki's data, and writes only in its own folder and temp files.${wantsGh(w) ? ' It gets your GitHub sign-in (it needs gh).' : ''}`
    : guarded(w) ? '\n\nIts sandbox is off: it can read and change anything you can, your keys too.' : ''
