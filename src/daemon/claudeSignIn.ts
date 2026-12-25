// A bot's claude at Ask me or Full on macOS runs in Laki's sandbox (bots.ts botBox: sandbox-exec), which hides your
// login Keychain (`security list-keychains` in it: only the System one), where claude keeps its sign-in. There it read
// a stale copy instead (~/.claude/.credentials.json, its fallback: "OAuth token revoked"), and saving one opened macOS's
// "Keychain Not Found". So in the sandbox it signs in with a token of its own (`claude setup-token`: a year, on your
// plan) as CLAUDE_CODE_OAUTH_TOKEN, which outranks /login's (code.claude.com/docs/en/authentication), kept per claude
// account as Laki AI's key is (keychain.ts keyWriteSafe: claude-token:<account>); or with what its env already has (a key, a
// gateway, a cloud: CLAUDE_AUTH_ENV), which outranks both. Checked before it starts, so it never reaches the dialog. The
// token (R60: laki consult's sandboxed claude's too) goes in its env only: never on argv, in a log or in the view (it says needed or set)
import { join } from 'node:path'
import { HOME_ACCOUNT } from '../shared/types.ts'
import { accountIds, accountNamed, accountUsed } from './accounts.ts'
import { save, state } from './core.ts'
import { dir } from './dir.ts'
import { keyFiles, keyRead, keyUnread, keyWrite, keyWriteSafe } from './keychain.ts'

export const CLAUDE_AUTH_ENV = ['CLAUDE_CODE_USE_BEDROCK', 'CLAUDE_CODE_USE_VERTEX', 'CLAUDE_CODE_USE_FOUNDRY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_API_KEY', 'CLAUDE_CODE_OAUTH_TOKEN']
export const BOX_SIGN_IN =
  "claude can't sign in from this bot's sandbox: at Ask me and Full, macOS's sandbox hides your Keychain, where claude keeps its sign-in. Give it a token of its own in the bot's Settings › Runs with (claude setup-token), or set its Permissions to Laki only"
export const BOX_LOCKED = "claude's token is in your Keychain, wrapped: Laki's window unwraps it, so open Laki and ask again"
export const CONSULT_SIGN_IN = 'Sandboxed consult cannot read macOS Keychain. Add a setup-token in Settings > Agents & profiles (claude setup-token) or use laki ask.'
const slot = (account: string): [string, string] => [`claude-token:${account}`, join(dir, `claude-token-${account.replace(/[^\w.-]/g, '_')}`)]
keyFiles(() => accountIds('claude').map(slot)) // keychain.ts keySweep's
const tokenOf = (account: string) => keyRead(...slot(account)).trim()
const own = (env: Record<string, string | undefined>) => CLAUDE_AUTH_ENV.some(k => !!env[k])

// what a sandboxed claude's env adds to sign in (add: {} when it needs nothing: not a Mac, or its env has a way; else its
// token), or why it can't (no: none saved, BOX_SIGN_IN; one saved but still wrapped, no window yet, BOX_LOCKED)
export function boxSignIn(env: Record<string, string | undefined>, account = accountUsed('claude')): { add: Record<string, string> } | { no: string } {
  if (process.platform !== 'darwin' || own(env)) return { add: {} }
  const t = tokenOf(account)
  return t ? { add: { CLAUDE_CODE_OAUTH_TOKEN: t } } : { no: keyUnread(slot(account)[0]) ? BOX_LOCKED : BOX_SIGN_IN }
}
// the view's word on it (a bot's claudeToken): needed, set (its token signs it in, or one saved is still wrapped), none
// (it needs none)
export const boxSignInState = (env: Record<string, string | undefined>, account?: string) => (s => ('no' in s ? (s.no === BOX_LOCKED ? 'set' : 'needed') : s.add.CLAUDE_CODE_OAUTH_TOKEN ? 'set' : undefined))(boxSignIn(env, account))
// one saved for an account (Settings › Agents & profiles, a Mac's only): never the token itself
export const boxTokenSaved = (account: string) => !!tokenOf(account) || keyUnread(slot(account)[0])
// S50: an account's word on it in Settings (AccountView.boxSign), as a consult or a bot on it would start: needed, set, or
// env (a key or a gateway in Laki's or Settings' env signs it in). ponytail: a profile's own env isn't looked at here
export const boxAccountState = (account: string) => boxSignInState({ ...process.env, ...state.settings?.env }, account) ?? 'env'
// how a claude signed in, for signInHelp: its token (a bot's sandbox, a consult's), its env's own way (a key, a gateway), or /login's
export type SignInWay = 'token' | 'consult' | 'env' | 'login'
export const signInWay = (env: Record<string, string | undefined>, tokened?: boolean): SignInWay => (tokened ? 'token' : own(env) ? 'env' : 'login')

// Settings › Runs with's (a bot's) or Agents & profiles' token for a claude account ('' or null: removed); the user's alone (gates.ts)
export async function claudeToken(o: { token?: string | null; account?: string }) {
  const account = o.account ?? accountUsed('claude')
  if (account !== HOME_ACCOUNT && accountNamed(account)?.agent !== 'claude') throw new Error(`no claude account ${String(account)}`)
  const token = o.token?.trim()
  const saved = (at?: number) => {
    const { [account]: _, ...rest } = state.claudeTokenAt ?? {}
    state.claudeTokenAt = at ? { ...rest, [account]: at } : rest
    save()
  }
  if (!token) return keyWrite(...slot(account), ''), saved(), { token: false }
  if (!/^sk-ant-[\x21-\x7e]{16,400}$/.test(token)) throw new Error("that doesn't look like claude's token: claude setup-token prints one that starts sk-ant-")
  await keyWriteSafe(...slot(account), token)
  saved(Date.now())
  return { token: true }
}
// F88: when a saved one ends; undefined: none, or saved before Laki noted it (nothing is guessed then).
// ponytail: a year from its saving, as Claude's docs say of setup-token's; the token itself doesn't say
const TOKEN_DAYS = 365
export const tokenSavedAt = (account: string) => (boxTokenSaved(account) ? state.claudeTokenAt?.[account] : undefined)
export const tokenEnds = (account: string) => (at => at && at + TOKEN_DAYS * 86400_000)(tokenSavedAt(account))
// the ones that end within so many days, for the health row and the window's daily line
export const tokensEnding = (days: number, now = Date.now()) =>
  accountIds('claude').flatMap(id => (end => (end && end - now < days * 86400_000 ? [{ id, whose: `Claude's setup-token${(a => (a ? ` for ${a.name}` : ''))(accountNamed(id))}`, left: Math.max(0, Math.ceil((end - now) / 86400_000)) }] : []))(tokenEnds(id)))

// claude's own words when it couldn't sign in, said with what to do: in the sandbox, its token (or none); else, as you
const AUTH_FAIL = /OAuth token (has been )?(revoked|expired|has expired)|invalid (api key|bearer token|x-api-key)|please run \/login|not logged in|failed to authenticate|authentication_error/i
export function signInHelp(e: Error, how: SignInWay): Error {
  if (!AUTH_FAIL.test(e.message) || e.message === BOX_SIGN_IN || e.message === BOX_LOCKED) return e
  const said = e.message.trim().replace(/\s+/g, ' ').slice(0, 200)
  if (how === 'token') return new Error(`claude refused this bot's token (it said: ${said}). Make a new one: in a terminal, claude setup-token, then paste it in the bot's Settings › Runs with`)
  if (how === 'consult') return new Error(`claude refused this account's setup-token (it said: ${said}). Make a new one: in a terminal, claude setup-token, then paste it in Settings › Agents & profiles`)
  if (how === 'env') return new Error(`claude refused the sign-in its env gives it (it said: ${said}). Check the key or token in its profile's env (Settings › Agents & profiles) or Settings › General's`)
  return new Error(`claude isn't signed in (it said: ${said}). In a terminal, run claude and type /login, then ask again`)
}
