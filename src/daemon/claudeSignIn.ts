// A bot's claude at Ask me or Full on macOS runs in Laki's sandbox (bots.ts botBox: sandbox-exec), which hides your
// login Keychain (`security list-keychains` in it: only the System one), where claude keeps its sign-in. There it read
// a stale copy instead (~/.claude/.credentials.json, its fallback: "OAuth token revoked"), and saving one opened macOS's
// "Keychain Not Found". So in the sandbox it signs in with a token of its own (`claude setup-token`: a year, on your
// plan) as CLAUDE_CODE_OAUTH_TOKEN, which outranks /login's (code.claude.com/docs/en/authentication), kept per claude
// account as Laki AI's key is (keychain.ts keyWriteSafe: claude-token:<account>); or with what its env already has (a key, a
// gateway, a cloud: CLAUDE_AUTH_ENV), which outranks both. Checked before it starts, so it never reaches the dialog. The
// token goes in its env only: never on argv, in a log or in the view (it says needed or set)
import { join } from 'node:path'
import { HOME_ACCOUNT } from '../shared/types.ts'
import { accountIds, accountNamed, accountUsed } from './accounts.ts'
import { dir } from './dir.ts'
import { keyFiles, keyRead, keyWrite, keyWriteSafe } from './keychain.ts'

export const CLAUDE_AUTH_ENV = ['CLAUDE_CODE_USE_BEDROCK', 'CLAUDE_CODE_USE_VERTEX', 'CLAUDE_CODE_USE_FOUNDRY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_API_KEY', 'CLAUDE_CODE_OAUTH_TOKEN']
export const BOX_SIGN_IN =
  "claude can't sign in from this bot's sandbox: at Ask me and Full, macOS's sandbox hides your Keychain, where claude keeps its sign-in. Give it a token of its own in the bot's Settings › Runs with (claude setup-token), or set its Permissions to Laki only"
const slot = (account: string): [string, string] => [`claude-token:${account}`, join(dir, `claude-token-${account.replace(/[^\w.-]/g, '_')}`)]
keyFiles(() => accountIds('claude').map(slot)) // keychain.ts keySweep's
const tokenOf = (account: string) => keyRead(...slot(account))
const own = (env: Record<string, string | undefined>) => CLAUDE_AUTH_ENV.some(k => !!env[k])

// what a sandboxed claude's env adds to sign in: {} when it needs nothing (not a Mac, or its env has a way), its token,
// or undefined: it can't (BOX_SIGN_IN)
export function boxSignIn(env: Record<string, string | undefined>, account = accountUsed('claude')): Record<string, string> | undefined {
  if (process.platform !== 'darwin' || own(env)) return {}
  const t = tokenOf(account)
  return t ? { CLAUDE_CODE_OAUTH_TOKEN: t } : undefined
}
// the view's word on it (a bot's claudeToken): needed, set (its token signs it in), none (it needs none)
export const boxSignInState = (env: Record<string, string | undefined>, account?: string) => (s => (!s ? 'needed' : s.CLAUDE_CODE_OAUTH_TOKEN ? 'set' : undefined))(boxSignIn(env, account))

// Settings › Runs with's token for a claude account ('' or null: removed); the user's alone (gates.ts)
export async function claudeToken(o: { token?: string | null; account?: string }) {
  const account = o.account ?? accountUsed('claude')
  if (account !== HOME_ACCOUNT && accountNamed(account)?.agent !== 'claude') throw new Error(`no claude account ${String(account)}`)
  const token = o.token?.trim()
  if (!token) return keyWrite(...slot(account), ''), { token: false }
  if (!/^sk-ant-[\x21-\x7e]{16,400}$/.test(token)) throw new Error("that doesn't look like claude's token: claude setup-token prints one that starts sk-ant-")
  await keyWriteSafe(...slot(account), token)
  return { token: true }
}

// claude's own words when it couldn't sign in, said with what to do: in the sandbox, its token (or none); else, as you
const AUTH_FAIL = /OAuth token (has been )?(revoked|expired|has expired)|invalid (api key|bearer token|x-api-key)|please run \/login|not logged in|failed to authenticate|authentication_error/i
export function signInHelp(e: Error, boxed: boolean, tokened: boolean): Error {
  if (!AUTH_FAIL.test(e.message) || e.message === BOX_SIGN_IN) return e
  const said = e.message.trim().replace(/\s+/g, ' ').slice(0, 200)
  if (boxed && tokened) return new Error(`claude refused this bot's token (it said: ${said}). Make a new one: in a terminal, claude setup-token, then paste it in the bot's Settings › Runs with`)
  if (boxed) return new Error(`claude couldn't sign in from this bot's sandbox (it said: ${said}). Check the key in its profile's env (Settings › Agents)`)
  return new Error(`claude isn't signed in (it said: ${said}). In a terminal, run claude and type /login, then ask again`)
}
