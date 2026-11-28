// The release key for Linux updates: an Ed25519 pair (node:crypto) whose private half lives in this Mac's Keychain
// (service "Laki release key", account SHA256SUMS: never the repo, a file or a log; written through `security -i` on
// stdin, which ps doesn't show) and whose public half is src/shared/update.ts' SUMS_KEY: every Linux build checks a
// release's SHA256SUMS.txt.sig against it before it updates itself (src/main/appimage.ts).
//   node --experimental-strip-types scripts/sums-key.ts                       once: makes the pair, prints the public half
//   node --experimental-strip-types scripts/sums-key.ts sign <SHA256SUMS.txt> release.sh's: writes <file>.sig (base64)
// sign exits 3 with no key in the Keychain (release.sh says so loudly and uploads no .sig: an ad-hoc build), 1 when the
// Keychain's key isn't SUMS_KEY's (every update would be refused). Back the key up as the Developer ID's (manual-release.md)
import { spawnSync } from 'node:child_process'
import { createPrivateKey, createPublicKey, generateKeyPairSync, sign } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { SUMS_KEY } from '../src/shared/update.ts'

const SERVICE = 'Laki release key'
const ACCOUNT = 'SHA256SUMS'
const sec = (args: string[], input?: string) => spawnSync('/usr/bin/security', args, { encoding: 'utf8', timeout: 60_000, ...(input !== undefined && { input }) })
const kept = () => (r => (r.status === 0 ? r.stdout.trim() : ''))(sec(['find-generic-password', '-s', SERVICE, '-a', ACCOUNT, '-w']))
const privOf = (b64: string) => createPrivateKey({ key: Buffer.from(b64, 'base64'), format: 'der', type: 'pkcs8' })
const pubOf = (b64: string) => createPublicKey(privOf(b64)).export({ format: 'der', type: 'spki' }).toString('base64')
const die = (why: string, code = 1): never => (console.error(`sums-key: ${why}`), process.exit(code))

const [cmd, file] = process.argv.slice(2)
if (cmd === 'sign') {
  if (!file) die('usage: sums-key.ts sign <SHA256SUMS.txt>')
  const priv = kept() || die(`no "${SERVICE}" in the Keychain (scripts/sums-key.ts makes one)`, 3)
  const pub = pubOf(priv)
  if (pub !== SUMS_KEY) die(SUMS_KEY ? "the Keychain's release key isn't src/shared/update.ts' SUMS_KEY: every Linux update would be refused" : `src/shared/update.ts has no SUMS_KEY: commit this one first: ${pub}`)
  writeFileSync(`${file}.sig`, `${sign(null, readFileSync(file), privOf(priv)).toString('base64')}\n`)
  console.log(`signed ${file}: ${file}.sig`)
} else if (!cmd) {
  const had = kept()
  if (had) {
    console.log(`A release key is in the Keychain already. Its public half, src/shared/update.ts' SUMS_KEY:\n${pubOf(had)}`)
    process.exit(0)
  }
  const priv = generateKeyPairSync('ed25519').privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64') // base64: no quote or line break for security -i
  if (sec(['-i'], `add-generic-password -s "${SERVICE}" -a "${ACCOUNT}" -w "${priv}"\n`).status !== 0 || kept() !== priv) die("the Keychain didn't keep it: nothing made")
  console.log(`Made, in the Keychain as "${SERVICE}". Commit its public half as src/shared/update.ts' SUMS_KEY:\n${pubOf(priv)}`)
} else die('usage: sums-key.ts [sign <SHA256SUMS.txt>]')
