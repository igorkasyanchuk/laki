// A dry run's gh (npm run release:laki -- --dry-run puts it first on release.sh's PATH as <run>/bin/gh): GitHub as a
// folder, <run>/github: releases/v<x>/ (release.json, notes.md, the files), tap/Casks/laki.rb, calls.log (every call).
// Only what scripts/release.sh asks; anything else fails, so a new call there is seen. It opens no network
//   gh api repos/…/releases?per_page=100 (the published ones with a file whose name ends as -q says),
//   gh release view|list|create|upload|edit|download …, gh api [-X PUT] repos/…/contents/Casks/laki.rb, gh auth status,
//   gh repo view
import { createHash } from 'node:crypto'
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'

const hub = process.env.LAKI_RELEASE_RUN ? join(process.env.LAKI_RELEASE_RUN, 'github') : ''
if (!hub) throw new Error("release-gh.ts is a dry run's (npm run release:laki -- --dry-run)")
const args = process.argv.slice(2)
mkdirSync(join(hub, 'releases'), { recursive: true })
appendFileSync(join(hub, 'calls.log'), `${args.map(a => (a.length > 60 ? `${a.slice(0, 57)}…` : a)).join(' ')}\n`)
const die = (why: string): never => (console.error(why), process.exit(1))
const did = (what: string) => console.error(`[dry run] ${what} (a folder here, not GitHub: ${hub})`)
const rest: string[] = [] // what isn't an option
const opt: Record<string, string> = {}
const FLAGS = ['--clobber', '--draft', '--draft=false', '--prerelease', '--latest']
for (let i = 0; i < args.length; i++) {
  if (FLAGS.includes(args[i])) opt[args[i]] = '1'
  else if (args[i] === '-f') (([k, ...v]) => (opt[`f:${k}`] = v.join('=')))(args[++i].split('='))
  else if (args[i].startsWith('-')) opt[args[i]] = args[++i] ?? ''
  else rest.push(args[i])
}
type Release = { tagName: string; isDraft: boolean; latest?: boolean; title?: string }
const dirOf = (tag: string) => join(hub, 'releases', tag)
const read = (tag: string): Release => (existsSync(join(dirOf(tag), 'release.json')) ? JSON.parse(readFileSync(join(dirOf(tag), 'release.json'), 'utf8')) : die('release not found'))
const write = (r: Release) => (mkdirSync(dirOf(r.tagName), { recursive: true }), writeFileSync(join(dirOf(r.tagName), 'release.json'), `${JSON.stringify(r)}\n`))
const put = (tag: string, files: string[]) => files.forEach(f => copyFileSync(f, join(dirOf(tag), basename(f))))
const [group, verb, tag, ...files] = rest
const what = `${group} ${verb ?? ''}`.trim()

if (what === 'auth status') process.exit(0)
else if (what === 'repo view') console.log('PUBLIC')
else if (what === 'release list') for (const t of readdirSync(join(hub, 'releases'))) (r => (opt['-q']?.includes('isDraft | not') && r.isDraft) || (opt['-q']?.includes('isLatest') && !r.latest) ? undefined : console.log(t))(read(t))
else if (what === 'release view') console.log(opt['--json'] === 'url' ? `file://${dirOf(read(tag).tagName)}` : String(read(tag).isDraft))
else if (what === 'release create') {
  if (existsSync(join(dirOf(tag), 'release.json'))) die(`a release with the same tag name already exists: ${tag}`)
  write({ tagName: tag, isDraft: !!opt['--draft'], title: opt['--title'] })
  copyFileSync(opt['--notes-file'], join(dirOf(tag), 'notes.md'))
  put(tag, files)
  did(`draft ${tag} made, ${files.length} files`)
} else if (what === 'release upload') {
  read(tag)
  put(tag, files)
  did(`${files.length} files uploaded to ${tag}`)
} else if (what === 'release edit') {
  const r = read(tag)
  if (opt['--notes-file']) copyFileSync(opt['--notes-file'], join(dirOf(tag), 'notes.md'))
  if (opt['--draft=false']) write({ ...r, isDraft: false, latest: !!opt['--latest'] }), did(`${tag} published`)
} else if (what === 'release download') read(tag), copyFileSync(join(dirOf(tag), opt['-p']), opt['-O'])
else if (group === 'api' && /^repos\/[\w.-]+\/[\w.-]+\/releases\?per_page=100$/.test(verb)) {
  const end = /endswith\("([^"]+)"\)/.exec(opt['-q'])![1]
  for (const t of readdirSync(join(hub, 'releases'))) if (!read(t).isDraft && !t.includes('-') && readdirSync(dirOf(t)).some(f => f.endsWith(end))) console.log(t)
} else if (group === 'api' && /^repos\/[\w.-]+\/homebrew-laki\/contents\/Casks\/laki\.rb$/.test(verb)) {
  const f = join(hub, 'tap/Casks/laki.rb')
  if (opt['-X'] === 'PUT') {
    mkdirSync(dirname(f), { recursive: true })
    writeFileSync(f, Buffer.from(opt['f:content'], 'base64'))
    did(`Homebrew tap: ${opt['f:message']}`)
  } else if (!existsSync(f)) die('gh: Not Found (HTTP 404)')
  else console.log(opt['-q'] === '.sha' ? createHash('sha1').update(readFileSync(f)).digest('hex') : readFileSync(f).toString('base64'))
} else die(`release-gh.ts has no gh ${args.slice(0, 3).join(' ')}: a dry run calls GitHub for nothing else`)
