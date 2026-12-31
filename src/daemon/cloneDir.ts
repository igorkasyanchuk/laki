// E111: a folder cloned whole into a new worktree (worktreeOps.ts cloneDirs): on macOS one clonefile(2) call, through
// osascript (node has none: copyFile takes files alone), 0.4 s for 28,000 files where cp -cR, a call a file, takes 4. One it
// refuses (another disk, not APFS): cp, as before, and on Linux. Made as <folder>.laki-part, then renamed: a daemon that
// stops half way leaves no half folder under the real name
// ponytail: Apple advises copyfile for folders (one changed meanwhile, hard links); the setup script still runs after it
import { rename, rm } from 'node:fs/promises'
import { run } from './toolStop.ts'

const CLONE = `ObjC.bindFunction('clonefile', ['int', ['char *', 'char *', 'unsigned int']])
function run(a) { if ($.clonefile(a[0], a[1], 1 /* CLONE_NOFOLLOW */) !== 0) throw new Error('refused') }`
export const partOf = (dst: string) => `${dst}.laki-part`
const gone = (path: string) => rm(path, { recursive: true, force: true })
export async function cloneDir(src: string, dst: string): Promise<'at once' | 'file by file'> {
  const [part, timeout, mac] = [partOf(dst), 10 * 60_000, process.platform === 'darwin']
  await gone(part)
  const whole = mac && (await run('osascript', ['-l', 'JavaScript', '-e', CLONE, src, part], { timeout }).then(() => true, () => false))
  if (!whole) {
    await gone(part)
    await run('cp', mac ? ['-cR', src, part] : ['--reflink=auto', '-R', src, part], { timeout })
  }
  await rename(part, dst)
  return whole ? 'at once' : 'file by file'
}
