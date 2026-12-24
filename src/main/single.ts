// index.ts' first import: a second start of Laki (its Dock icon while another copy of Laki.app runs, open, a launcher)
// hands over to the one running (its second-instance brings the window forward) and ends here, before the rest of
// main loads (the shared chunks only). app.quit() waited for ready: each such start loaded all of main and stayed
// ~350 ms; app.exit() before the message loop runs ends it at once (~110 ms). macOS may still front it for a moment:
// floater.ts' did-resign-active waits that out. A start as node or --headless takes no lock (index.ts' own); --version
// and --help, none either
import { app } from 'electron'
import { writeSync } from 'node:fs'
import { join } from 'node:path'
import { dataDir, logLine } from '../shared/conn.ts'
import { appOf } from '../shared/helper.ts'
import { API } from '../shared/types.ts'

// Laki --version (-v) or --help (-h): said, and gone before the single-instance lock below (a running Laki would come
// forward), the data folder, a window or the daemon: a write that ends before the next line (a callback's exit would let
// the lock run meanwhile). Whole arguments only, as given: a laki:// link or a file macOS passes on is none of these
const flag = (...f: string[]) => process.argv.slice(1).some(a => f.includes(a))
if (!process.env.ELECTRON_RUN_AS_NODE && flag('--version', '-v', '--help', '-h')) {
  try {
    writeSync(1, flag('--version', '-v') ? `Laki ${app.getVersion()}\n` : "Laki: its window, and its daemon if none runs (your agents keep running when the window quits)\nLaki --headless [laki serve options]: the daemon and remote access, no window (docs/headless.md)\nThe command line is laki: laki help\n")
  } catch {}
  process.exit(0)
}

// R171: which copy this is, for the one running to say (guards.ts otherCopy): the version alone tells two builds of a day
// apart from nothing. An AppImage's execPath is a new mount each start: its file instead
export const OWN = { path: appOf(process.execPath) ?? process.env.APPIMAGE ?? process.execPath, api: API }
if (!process.env.ELECTRON_RUN_AS_NODE && process.argv.indexOf('--headless') <= 0 && !app.requestSingleInstanceLock(OWN)) {
  logLine(join(dataDir(), 'app.log'), `Laki (${OWN.path}, API ${OWN.api}) ends: another copy already runs on this profile`)
  app.exit(0)
}
