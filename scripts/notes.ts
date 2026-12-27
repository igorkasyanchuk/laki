// npm run dmg, after the version bump: the release notes' "## Next" becomes that version and today's date; its lines
// stay as they are, a trailing [Try it](laki://…) link too (U13's What's new card reads it: shared/update.ts notesOf)
// Files named (release.sh, a version with an Intel build: E82): their links to the newest release for an Intel Mac move to it
import { readFileSync, writeFileSync } from 'node:fs'

const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
const file = 'docs/release-notes.md'
const date = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
const text = readFileSync(file, 'utf8')
if (/^## Next$/m.test(text)) writeFileSync(file, text.replace(/^## Next$/m, `## ${version} · ${date}`))
else console.log(`${file}: no "## Next" to stamp`)
for (const f of process.argv.slice(2)) writeFileSync(f, readFileSync(f, 'utf8').replace(/(\[Laki )[\d.]+( for Intel Macs\]\(https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/releases\/tag\/v)[\d.]+\)/g, `$1${version}$2${version})`))
