### Keys in the Keychain (`keychain.ts`)

`keyRead(name, path)` and `keyWrite(name, path, key)` keep Laki AI's two keys (`openrouter`, `endpoint`): in the macOS
Keychain (service *Laki AI*, account the name) when `keychainOn()` (darwin, not a test's, the data folder `~/.laki` or `~/.laki-electron` whatever `LAKI_HOME`
says (Laki's own launcher and tabs set it to that), and `codesign -dv` on
`process.execPath` says *Developer ID Application*, once; a test's daemon: `LAKI_KEYCHAIN=1` and the `security` on its
PATH), else their 0600 files. `/usr/bin/security`, 5 s per call: `find-generic-password -w` (44: none),
`delete-generic-password`, and a write as `security -i` with `add-generic-password -U … -w "<key>"` on its stdin (quotes
and backslashes escaped; a name or key with `\r`, `\n` or a NUL never: `-i` takes a command a line, the rest would run
as another command, so `kcSet` is false and the file keeps it), then read back. A file's write is `writeAtomic`. Also
`widget-secrets` (widgets.ts `readSecrets`/`setSecrets`: every extension's secret settings as one JSON, its file
`<data>/widget-secrets.json`). `kcWarm(names)` (main.ts, before `core.load`: the state's secret env names, `envKeys.ts` `envNames`, and
`openrouter`, `endpoint`, `widget-secrets`, `telegram`): each asked with `execFile`, 4 at a time, 5 s each, so the start
waits on none in turn; `keyRead` takes a warmed answer once, `keyWrite` drops it (`test/env-keys.test.ts`, the fake's
`security-slow`). A file there is the key to keep (not moved yet, or written when the Keychain
failed): moved in when it reads back equal, then removed; else the file is used. Read once, then kept in memory; a
read the Keychain didn't answer is asked again after a minute.
`keysWhere()` is the diagnostics' *Keys and secret values* line: the Keychain, a key *in file* with why, or files, by
name (never a value). aiKey's API and the view are as before (the view only says whether there's a key).
`test/fakes/keychain-security` fakes `security` (`test/ai.test.ts`, `test/env-keys.test.ts` link it as `$HOME/bin/security`).

**Wrapped** (`WRAP`, `v10:`): as it connects, an app window asks the daemon whether it keeps values in the Keychain
(`kcWrapper {}`: `keychain`, keychainOn's: never a test world's or another data folder's, where macOS would put up a
dialog for a home with no login keychain), and only then main whether it can (`kc-wrap-ok`: HOME the user's own,
update.ts' `signed`, `safeStorage.isAsyncEncryptionAvailable()`; main's calls are the async ones, so it never waits on the
Keychain); it says so (`kcWrapper { on: true }`, the app's token only); main.ts'
`wrapVia` then sends that window `kcWrap { req, op: wrap | unwrap, value }`, which the window hands to main's `kc-wrap`
(safeStorage, base64) and answers with `kcWrapped { req, value }` (or `error`), `LAKI_WRAP_WAIT_MS` (3 s) at most.
keychain.ts' `setWrapper` gets it while any such window is connected. A write: `kcSet` plain as before, then wrapped and
`kcSet` again as `v10:<wrapped>` unless a newer value came meanwhile; a plain one read (or moved in from its file) is
wrapped the same way, at once or as a wrapper comes (`plain`). A wrapped one read: `''` and unread (`keyUnread`, retried)
until the wrapper unwraps it (now, or as a window connects: `wrappedRaw`), then kept and `onKeys` (core: `envAgain`,
unthrottled) fills what the tabs missed. No window: plain, and `keysWhere` says *not wrapped: no app window*.
**Locked** (`keysLocked`: `wrappedRaw`'s names; the view's `secretsLocked`, and `secretsHeld`, `keysHeld`: every name
`where` has in the Keychain; names only): schedule.ts' `runSchedule` with no wrapper and its env's names locked
(not Run now, nor a task with `noSecrets`, *Run without locked secrets*: `again` `{ at: 0, why: 'secret', since, missed,
names }`, the tick never starts it, each next time that passes adds one to `missed`; `onKeys`' `secretsBack` does, before
its next time; Needs you shows each waiting one from the view's `schedules`: `Needs.tsx` `WaitingRow`, *Run without them*
is Run now; an agent's view in Recording mode has no private project's wait: types.ts `viewWithout`), W119: a bot's routine the same for the names of its bot's vault its turns asked to send
(`Schedule.vaultUsed`, botVault.ts `routineUses`; `vaultLocked` reads each first: a name nobody read isn't in `keysLocked`),
and telegram.ts' loop with its token locked, call alerts.ts `lockedNotice` (daemon.log, and a notice from Laki that
`noticesTo` gives the next window; once each until a window connects). **Headless** (`setHeadless`, settings.allowHeadless,
Settings › Security › *With Laki closed*: core's load before `envRestore`, main.ts' settingsSet before `envPreWrap`):
those names are never wrapped (`wrapNow`, `keyWriteSafe` skip them), one added is written back plain now (or as the app
unwraps it), one taken out wrapped again. AGENT_SETTINGS_NO and REMOTE_KEYS: the user's alone. `test/keychain.test.ts`.

**Secret values out of state.json** (`envKeys.ts`, STATE_V 2): a secret-looking variable (env.ts `secretLooking`), or a
value that is one whatever its name (env.ts `secretValue`: `URL_CREDS`, a URL with a password like `DATABASE_URL`, or
secrets.ts' `secretsIn` shapes; a null already kept, or one the store has or couldn't give, stays its) in
Settings' env, a profile's, a project's or one of its MCP servers', and the phone push's URL and reply topic, kept the
same way (account `env:<NAME>`, `env:profile:<name>:<NAME>`, `env:project:<id>:<NAME>`,
`env:project:<id>:mcp:<server>:<NAME>` (a URL server's headers by the same names, each one a secret), `push:url`, `push:replyTopic`; without the Keychain a 0600 file each in
`<data>/env-keys`, named by the account's hash). state.json keeps the name with `null`. In memory the state is whole,
so childEnv, scripts, ai.ts and the rest read it as before: `load()` fills each null from the store (`envRestore`; one
the store didn't give: `''` in memory, still null on disk, never removed, until set again or read: `envRetry`, core's
`envAgain` as an app window connects or comes to the front, `LAKI_ENV_AGAIN_MS` apart (a minute), keychain.ts asking
again past `LAKI_KEYCHAIN_RETRY_MS`; the view's `envUnread` counts the ones still missing; the ones read then: each live
tab whose env has one, global, its project's, its profile's or an MCP server's its agent has (`keyIn`), marked
`staleSecrets` (the tab bar's *Secrets unlocked · Restart*: `secretsRestart`, an idle one started again, an agent's chat
resumed; a start clears it), and a shared MCP server running without its own started again with it
(`mcpShareEnvAgain`, by `envHooks.back`: its id is its env's, so an agent with the old URL is marked too)), `save()` stores what's new
or changed and removes what's gone (`envStash`: a `security` call only on a change; one you save through settingsSet or
projectSet was written before it by `envPreWrap`, keychain.ts `keyWriteSafe`: wrapped first while an app window can, the
two saves in their order, main.ts `inTurn`), then writes the copy with them
null (`envJson`). A value still in state.json (v1, a restored older backup) moves in as it loads, then state.json and
its dated copies are saved without it at once (`scrubCopies`). `laki backup` writes the same copy; its manifest's
`secrets` names them and says the values stay in this Mac's Keychain (on another Mac: set each again). A diagnostics
bundle and the logs never have a value (`keysWhere`'s names), the view only in your own window (main.ts' `masked`).

**Its file** (no Keychain, or a value it can't take: several lines) has the value and one newline; `fileOf` takes that newline
off and nothing else (R132), so a kept secret reads back as typed. The app's own keys (Laki AI's, Slack's, Telegram's, a quota's,
Claude's sign-in) may have been pasted in by hand: they're trimmed where they're read.

**The sweep** (keychain.ts `keySweep`, `keyFiles`): each module that keeps a key in a file registers its names and files
(ai.ts' `ai-key` and `ai-endpoint-key`, telegram.ts, widgets.ts, accounts.ts' quota keys, inbound.ts' webhooks,
botVault.ts' vaults, envKeys.ts' env values, secrets.ts' kept secrets). As the daemon starts (main.ts, after the state
loads) and with Keychain on, each file still there goes into the Keychain as `keyRead` moves one: the file removed only
once the Keychain reads the value back. One that stays (the Keychain refused or didn't answer, a value of more than one
line) is the view's `secretsLeft` and `laki doctor`'s row (`KeyLeft`: name, file in the data folder, why; never a
value), Settings › Security's *Keys in plain text* with Try again (`keySweep {}`: the user's, never an agent's or a
phone's; it answers `{ left }`) (`test/keychain.test.ts`).

**The queue** (ai.ts `Queued`): what you send while an ask works waits on its chat and goes as the answer ends (`drain`, its sender's rpc). The Mac's (`aiHooks.local`, main.ts' `localAi`) are kept in the chat's file as `queued` (text, images, context; never the rpc) and go as it loads again (`thread`'s load; `aiResume` for the AI page's chat as the daemon starts; another chat as it's opened); shutdown's `aiStop({ quit })` leaves them waiting (`drain` sends nothing then; an RPC's `aiStop` never sets `quit`). A phone's or Telegram's aren't kept: their gates end with their socket. `test/ai.test.ts`.
