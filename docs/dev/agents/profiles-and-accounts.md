### Profiles and accounts

Settings › *Agents & profiles* (the code's word stays *preset*): each preset can carry `model` and `effort` (`agentCmd`:
the tab's own, from the new-workspace page, wins), for claude and codex `perm` and `fast` (likewise; below; a worker an
agent starts with no `perm` takes its lead's mode now, core.ts `leadMode` (#6): the footer's, else its own, where the
worker's agent has it, never one that never asks or that leaves a sandbox its profile keeps; `permFrom` names the lead,
kept in `pending` for a later start; TabBar's tip says it started in that mode, a ⇧⇥ since being the footer's), and
`account`. `daemon/accounts.ts`: an
`Account` (`letters` and `color`: its badge on tabs and in Settings, shared/types.ts `accountMark`: yours through
`accountSet`, else its name's initials and a color none of that agent's others has, kept as `accountAdd` makes it; the agent's own sign-in has none)
(`settings.accounts`, only through `accountAdd`/`accountSet`/`accountRm`: `settingsSet` drops `accounts`, so an
import never brings folders) is a folder `<data>/accounts/<agent>-<id>` given as `CLAUDE_CONFIG_DIR` / `CODEX_HOME`
(`accountEnv`, in `lakiEnv`, not on a host); `HOME_ACCOUNT` (`home`) is the agent's own sign-in, no env at all (that
variable set to `~/.claude` would read another Keychain item). `linkShared` links `SHARED` (claude: projects, file-history,
todos, plans, skills, plugins, commands, agents, hooks, output-styles, settings.json, CLAUDE.md, keybindings.json; codex: sessions, archived_sessions,
skills, prompts, config.toml, AGENTS.md) from the agent's own folder, at its making and each start, so a chat resumes on
any account (claude's missing folders made in `~/.claude` first; `~/.codex` is never written: only what's there). `spawnTab` keeps `tab.account` (`accountFor`: its own, else its profile's, else `settings.accountUse`, else
home; a removed one: home); `tabAccount` (a tab's right click › *Restart on another account*) sets it, marks it `accountOwn` (the window's call; Auto fallback's move doesn't) and resumes.
C29: after the default changed, accountMove.ts' `accountSwitched` (⌘K, Settings) counts the open chats still on the one
before (shared `accountStays`: not a host's, an `accountOwn` one, or one whose profile has an account) in one toast; its
*Restart them* is the daemon's `accountMove` (`{ agent, was }` → `{ now, later, left, busy? }`): idle ones resume there now, one
at work half a second after its turn ends (`moving`, in memory), one asking is left and named; so is one with work in the
background (U131, resources.ts `behind`: a background command, a port its tree listens on; sleep's own checks), `busy`.
An agent can't call `tabAccount` or `accountRm`, nor set `accountUse`, `limitFallback` or `mcpApps` (gates.ts
`AGENT_NO`, `AGENT_SETTINGS_NO`): they'd move work onto an account you never picked.
R379: `settings.neverSwitch` (account ids, a default sign-in as `claude:home` or `codex:home`: `neverKey`; the row's *Never switch*, yours only): `fallback` and signin.ts' `fallBack` leave its chats on it, saying why
in `last`, and never pick it as a target; an agent of the same kind that such a chat starts (tabNew, wsNew, one that starts later) gets its account
(accounts.ts `leadAccount`). *Restart on another account* is yours, as ever.
Auto fallback (`settings.limitFallback`, each agent's account ids in order, SettingsAgents' `.account-fb`): core's
`checkLimit` calls `fallback` a second after a new limit (new by tab and account, `limitSent`; the turn's end told
first: a workflow pauses on it), which
notes the account's reset (`accountAt`), picks the next in the order after this one that isn't at its own, and does
`tabAccount`, clears `limit` and types `continue` once the prompt is up (`whenPrompt`); none left: it waits, and a
timer tries again as the first of the others resets. `settings.limitFallbackPaused` (account ids; SettingsAgents'
*Pause*/*Resume*, kept by Reset the interface, an account removed leaves it): skipped by `fallback` and signin.ts'
`fallBack`, its number kept. A tab that can't switch says why in its `last` (core's `stays`, and the workspace log):
a codespace or SSH host, no other account in the order, the others paused, the others at their limit (the first's
reset), or the switch failed; with no order at all it says nothing (fallback is off). The order or the pauses changed
(settingsSet: a Resume, an account added): every tab still at a future limit runs `fallback` again then.
A model the installed claude is too old for: a failed claude turn's error with `claude_code_version_too_old`
(limits.ts `tooOld`: the highest version it names is needed, the next the one it has; the tab's model, else the one
it names) is kept in `state.modelNeeds` (`modelRefused`, the turn's `last` in words); `claudeHas` (`claude --version`,
every 10 minutes) drops what an update can run; `agentModels` leaves those out, the view's `modelNeeds` and `claudeHas`
warn on the new-workspace page (panels.tsx `.nw-warn`, its *Update Claude Code*: agentCli.ts' `agentUpdate`, below;
agent-refused, not remote). Tested in `test/fallback.test.ts`.

**The models menus** (`agentModels`, accounts.ts; A16): claude's initialize handshake, codex's app-server `model/list`
(`codexPages`: every page by `nextCursor`, 5 at most; an error its initialize or a page says fails at once, not after
20 s: `asked`'s take may throw), and agy's, grok's, opencode's and pi's own CLI (`agy models`, `grok models`, `opencode
models`: core's `opencodeModels`, modelKnown's too, `pi --list-models`; shared/modelParse.ts reads each), run only once
its `--help` names it (an older CLI could take the word for a prompt and start a turn); none: agy's, grok's and
opencode's ACP `session/new` (`acpRaw`; an error its initialize says fails at once). `kept`: by account or profile env, a
day (none or a failure: `MODELS_RETRY`), each last good list in `<data>/models-cache.json` (0600, writeAtomic; a profile's env keyed by its hash, never its values): a cold
start's menu answers from it, one older than a day answers at once and is asked again behind it; none read and none
kept: `usedModels` (its profiles', Laki AI's, its chats' in the usage ledger: meters.ts `modelsUsed`, `sub: recently
used`). `refresh: true` asks now. Tested in `test/presets.test.ts` and `test/model-parse.test.ts`.

**The agents' CLIs** (A9, `src/daemon/agentCli.ts`, Settings › Agents & profiles › *Versions*: SettingsAgents.tsx
`AgentVersions`, behind the `agent.versions` cap). `CLIS`: claude, codex, gemini, grok, opencode, pi and cursor
(`cursor-agent`), each with its npm package and its own updater. `agentVersions` finds each on the daemon's PATH, runs
`--version` (8 s), and reads how it was installed off its real path (`howOf`): a global `node_modules` (npm, bun or pnpm:
the package and `npm install -g <pkg>@<the newest shown>`, `@latest` while none is known…), Homebrew's `Cellar` or `Caskroom` (`brew upgrade [--cask] <name>`),
else its installer (`claude update`, `opencode upgrade`, `cursor-agent update`; none known: no Update). The newest:
npm's registry (the package's document `<pkg>`: `dist-tags.latest` and its `time`, one request, its package or the CLI's
known one), kept 6 hours (`fresh` looks now; offline keeps the last); `LAKI_NPM_REGISTRY` is tests' fake, and the rig
without it asks nothing. Settings' `updateDelay` (days) applies to an npm, bun or pnpm install: a newest younger than
that is listed with `newestAt` and `offerAt` (when it's offered; `-1`: the registry gave no date, held back) and not
counted; one with its own updater or Homebrew's gets `noDelay` (it installs what that gives). `outdated` (a CLI with a
newer version out and offered, not updating) is the view's `agentUpdates`: the rail's Settings says which in its tooltip, and has a dot with `settings.updateDot` (off unless set: Agents & profiles › Versions). `agentVersionsTick`
(6 h, and a minute after start). `agentUpdate` runs the command as a `script` tab (it stays when it ends, with its exit
code: a shell's would close) named `update <name>` in the Terminals workspace `update agents` (made once); one at a time
per CLI. The row says running, done (and, with tabs of it running, that they keep their version until restarted) or
failed with the exit code and Retry; *Show* opens the tab (Settings' `openTab`). `test/agent-cli.test.ts`.
`accountLogin` opens a Terminals workspace `sign in: <name>` and types the agent's login there once its prompt is up
(`whenPrompt`, `loginCmd`). `accountView`: claude's email from the folder's `.claude.json` (home: `~/.claude.json`),
signed in when `usage.ts` `claudeCred(dir)` finds a token: the Keychain item `Claude Code-credentials-<sha256(dir)[:8]>`
(`keychainService`, the folder as given) or the folder's `.credentials.json`; codex's from `auth.json`'s id_token.
`usage` takes `usageWho()` (each agent's accounts, `default` marked), cached per folder; the ring shows the defaults,
the popup each (Usage.tsx `mostRoom`: 20 points ahead). `accountRm` (refused while a live tab is on it) removes the folder (one under `<data>/accounts`; the
links, not their targets) and claude's Keychain item. Laki AI's claude/codex backends take the preset's account, else
the default. Tested in `test/accounts.test.ts` (the fake `security` keeps an account's item in `$HOME/keychain-<name>`).

U28, Quick add: renderer/QuickAdd.tsx over shared/starters.ts. `STARTERS` per agent (test/starters.test.ts holds each
to MODELS, EFFORTS, PERMS and FAST: one they don't allow fails), `fromModels` (4 chips at most from `agentModels`, the
palette's one call: the default model first, its top and a middle effort; a model modelCheck's pattern refuses gets
none), `starterPreset` (a free name, the mode and account picked for all where the agent has them, a new install's
sandbox, wrapNew's wrapper; bypass: never the agent's own sandbox, the wrapper on a Mac, none on Linux, the warning
says so). A starter never sets args, env, cmd (but Cursor's and Copilot's own), envAllow or net. Saved as any
Settings edit (settingsSet, the window's only), each after its agent's last profile (`placed`); App's toast's Undo
takes out only the ones it added (an edit since stays; through onSave once the page is closed). U27's rows: renderer/profile-rows.md. Not installed: only known while the daemon's own list is in
use (no saved profiles). The old *Add a profile for…* select went: every agent it offered is a tab.

An agent turned off (Settings › Agents & profiles › *On*, `settings.agentsOff`, kept by SETTINGS_KEPT, an agent may
not set it: gates.ts AGENT_SETTINGS_NO): types.ts `agentOn`, `profileOn` (a profile's own switch and its agent's) keep it
out of every picker (menus.ts, panels.tsx, Dialogs.tsx, Schedules.tsx, ExtCfg.tsx, Settings.tsx); agentCmd.ts refuses to
start it (`agentOffSaid`: a tab, a host's, a resume), ai.ts `aiOnce` a backend on it (consult, Done check, Laki AI),
accounts.ts `agentModels` asks it nothing and agentCli.ts `agentVersions` gives `{ off: true }` without running it;
doctor leaves it out. Turning the default agent off picks another (Settings.tsx `agentSet`). Tested in
`test/agents.test.ts` (codex).

**Local models** (C6, C17): Settings › Agents & profiles › Local models lists what an Ollama or LM Studio server on this Mac serves (`localModels`, 127.0.0.1 only); Make a profile adds a Codex profile on its `--oss` provider. It pulls an Ollama model by name (`localPull`: Ollama's `/api/pull`, streamed; its progress lines as `localPull` events, `done` or `error` at the end; one pull a model at a time) and unloads one (`localUnload`: `/api/generate` with `keep_alive: 0`); neither is an agent's (gates). A codex profile's `ctx` (2,048 to 2,000,000) goes on its argv as `-c model_context_window=N`, unless its own flags name that key. `LAKI_OLLAMA_PORT`: the tests' fake Ollama.
