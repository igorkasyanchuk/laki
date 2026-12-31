// E111: a folder cloned whole into a new worktree (worktreeOps.ts cloneDirs): on macOS one clonefile(2) call, through
// osascript (node has none: copyFile takes files alone), 0.4 s for 28,000 files where cp -cR, a call a file, takes 4. One it
// refuses (another disk, not APFS): cp, as before, and on Linux. Made in <folder>.laki-part, then moved out: a daemon that
// stops half way leaves no half folder under the real name, and git sees nothing of the part (its own .gitignore: the
// repo's names the folder alone, and an agent's git add -A or Ship may run meanwhile, or after)
// ponytail: Apple advises copyfile for folders (one changed meanwhile, hard links); the setup script still runs after it
import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { run } from './toolStop.ts'

const CLONE = `ObjC.bindFunction('clonefile', ['int', ['char *', 'char *', 'unsigned int']])
function run(a) { if ($.clonefile(a[0], a[1], 1 /* CLONE_NOFOLLOW */) !== 0) throw new Error('refused') }`
export const partOf = (dst: string) => `${dst}.laki-part`
const gone = (path: string) => rm(path, { recursive: true, force: true })
export async function cloneDir(src: string, dst: string): Promise<'at once' | 'file by file'> {
  const [part, timeout, mac] = [partOf(dst), 10 * 60_000, process.platform === 'darwin']
  const it = join(part, 'it')
  await gone(part)
  await mkdir(part)
  await writeFile(join(part, '.gitignore'), '*\n')
  const whole = mac && (await run('osascript', ['-l', 'JavaScript', '-e', CLONE, src, it], { timeout }).then(() => true, () => false))
  if (!whole) {
    await gone(it)
    await run('cp', mac ? ['-cR', src, it] : ['--reflink=auto', '-R', src, it], { timeout })
  }
  await rename(it, dst)
  await gone(part).catch(() => {}) // empty but for its .gitignore: git sees none of it
  return whole ? 'at once' : 'file by file'
}
