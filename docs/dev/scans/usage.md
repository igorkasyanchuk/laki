### Usage

Laki AI's OpenRouter credits (ai.ts `aiCredits`, `Usage.tsx` `creditsPart`; low: the ring's tip and the popup's tag): `GET /key`
(`usage_daily`, `usage_weekly`, `usage_monthly`, `limit`, `limit_remaining`) and `GET /credits` (`total_credits`,
`total_usage`: a key that may read them) with the key, at most every 5 minutes as the ring asks (each minute); each part
shown when the other is refused; `creditsLow`: under $1 or 10% left of the credits or of the key's own limit.

Plan limits (`usage.ts`, the renderer's `Usage.tsx`). R4: the endpoints below are undocumented and asked only when
`settings.usage[agent] === true` (Settings › Layout › *Ask … for plan limits*, off by default); Claude Code's own
`get_usage`, Codex's own app server and agy's own /usage unless it's false (`OWN_CMD`: no token of theirs read).

Claude Code's own (`claudeOwn`, as T3 Code and emdash ask it): `claude -p --input-format stream-json --output-format
stream-json --verbose --no-session-persistence --settings '{"disableAllHooks":true}'` with the account's folder as
`CLAUDE_CONFIG_DIR` (`asked`, as accounts.ts' model list), two control requests: `initialize`, then `{ subtype:
'get_usage', skip_behaviors: true }` (without it claude first reads 7 days of transcripts); no prompt, nothing billed,
no session kept; killed at its answer or 20 s (`CLAUDE_MS`, `LAKI_CLAUDE_USAGE_MS`: tests'). Its `rate_limits` has the
endpoint's shape (`claudeWindows`: `five_hour`, `seven_day`, `utilization` 0 to 100, `resets_at` ISO; `extra_usage` in
cents), each `model_scoped` entry *Weekly · <display_name>*, `spend` as *Extra usage* only when its `used` and `limit`
are in one currency at one exponent (a ratio of minor units, T3 Code's rule); `subscription_type` the plan.
`rate_limits_available` false, or `initialize`'s `account.apiProvider` other than `firstParty`: *No plan limits for this
sign-in*. An error or no answer: said, the last good reading kept (`ask`: a failure on the way, `again`). An older claude
that doesn't know the subtype: *This Claude Code doesn't say its limits* (the popup's *Ask api.anthropic.com* sets
`usage.claude` true). Asked at most every 5 minutes per account (`ttl`). The endpoint (below) only when `usage.claude`
is true and get_usage gave no windows; the status line still wins while fresh. ponytail: get_usage is marked
experimental by Claude Code ("the response shape may change"): read defensively, its shape as claude 2.1.332 said it
(2026-11-28). The fake: `test/fakes/claude`'s stream-json (`FAKE_CLAUDE_USAGE` or `$HOME/claude-usage`: unset an older
claude, `ok`, `mismatch`, `none`, `bedrock`, `fail`, `slow`; each ask in FAKE_LOG as `claude-usage`).

Quota sources (`quotaUsage`; Settings › Usage › Quota sources, `quotaSourceSet` / `quotaSourceRm` in accounts.ts, the
user's only: gates.ts, never `settingsSet`, which leaves `quotaSources` as they are): a name, a URL (https; http only on
this Mac, a local hub) and an optional token, kept by keychain.ts as `quota-<id>` (the Keychain, else a 0600 file:
never state.json, a log or the view; `settings.quotaSources`' `token: true` says one's kept). GET every 5 minutes (a
change of URL or token: at once) through netAddr.ts `getFollow` (https, a public address, each redirect checked again;
this Mac's directly, `redirect: 'error'`), `Authorization: Bearer` with the token, 1 MB read at most. A redirect to
another origin (scheme, host or port) is refused before it's asked (`sameOrigin`): the row says *the source moved to
<host>: update its address*, and the token never goes there (`quotaGet`; `test/net-addr.test.ts`). Every other
`getFollow` drops `Authorization`, `Cookie`, `Proxy-Authorization` and the headers its caller marks `secret` from a
redirect to another origin on, for that hop and every one after it. T3 Code's HTTP quota format (its
`docs/user/usage.md`): `{ version: 1, accounts: [{ id, label, windows: [{ id, kind: session|weekly|monthly|other, label,
usedPercent, resetsAt? }] }] }` (`quotaRead`): each account a row (agent and source `quota`, its name `<source> ·
<label>`) in the Plan limits popover; another version or shape: the source's row with the error. At most 8 sources, 8
accounts a source and 8 windows an account (`QUOTA_MAX`). No reader of Laki's own takes another app's token (Copilot,
Cursor, z.ai…): a quota source covers them.

Forecast (`shared/forecast.ts`, `usage.ts` `withForecast` on `usage`'s answer; R380): `left` on a window, the minutes until 100%, only
when that comes before its reset. The pace is `used` over the part of the window that passed (`mins`, `resets`); none without both, in
the first 3% of a window (1% of a week), with nothing used or all of it. A window of 5 hours or less takes its recent pace when
it's faster: 3 readings over 15 minutes at least since its last reset (`used` fell or `resets` moved). A week never does: two
points in a busy quarter of an hour said *~22 min left* of one at 41%. Each account's window, per source (the status line's week and
the endpoint's can differ by a point: a switch is no pace), keeps its last 6 readings in memory (`keep`: a new one only when its
time or percent moved; the newest takes the last one's place till that one is `FORECAST_GAP`, 4 minutes, past the one before).
`paceText` is what's used beside what passed: *5% in reserve*, *12% in deficit*, *On pace* within 2 points. The popover's row says
*Runs out in ~45 min*, or the pace and *lasts until reset*; the status bar's ring *Runs out in 20 min*, in the waiting color, only for
a window used `FORECAST_USED` (60%) or more with under `FORECAST_WARN` (45 minutes) to go; under a window that runs out soon, *Using
the most:* the account's two tabs with the highest cost (ponytail: their chats' use since they began, not only in that window).
`test/forecast.test.ts`.

 Otherwise each
account's numbers are what the agent reports itself (meters.ts' `statusLimits(w, now, true)`: Claude's status line
`rate_limits`, Codex's transcripts' `token_count` `rate_limits` (share.ts' `meterOf` keeps the newest as `Meter.limits`,
`codexRateWindows`), chosen window by window across the account's tabs (an idle claude rewrites its status line with the
numbers it had, so the newest file can be behind): of a label's readings the later `resets` wins, then the higher
percent (usage never falls inside a window), then the newer; `at` the oldest reading chosen; one past its reset shows 0
(Usage.tsx `live`); `test/statusline.test.ts`. Of any age: `at` says when; past 20 minutes Usage.tsx dims them (`old`) with *As of HH:MM (11h ago)*, what they miss (use since, outside Laki too) and *Ask <host>* (`onAsk`: App's `settingsSet` of `usage[agent]` true, then read again; its tip Layout's words); the ring's tip says *as of*), `source: 'own'`;
none yet: a row with `SAYS`' error. Asked, `source: 'endpoint'`. An install from
before (state.json there, an agent's `usage` unset) gets `settings.usageNote` true once: Settings › Resources' note,
OK sets it false. A delayed start's *after the plan limit* (schedule.ts `pendingTick`) reads the same: an own window
whose reset has passed starts it. With the endpoint on, `usage` reads Claude's `GET api.anthropic.com/api/oauth/usage`
(`Authorization: Bearer` + `anthropic-beta: oauth-2025-04-20`; no redirect followed, both; the token is the freshest of `security
find-generic-password [-a $USER] -s "Claude Code-credentials" -w` and `~/.claude/.credentials.json`) and Codex's `GET
chatgpt.com/backend-api/wham/usage` (`$CODEX_HOME/auth.json` `tokens`, `chatgpt-account-id`: `codexWham`, only for a codex
that can't say its own, below). Tokens are read-only: never refreshed (that can sign the agent out), an expired one isn't
sent; `test/usage.test.ts`' guard: turned away (401) with both on, no URL with `oauth/token` or `/token` is asked, and the
fake Keychain item, `~/.claude/.credentials.json` and `$CODEX_HOME/auth.json` are byte for byte as they were.
Codex's (`codex`, unless `usage.codex` is false: Settings › Usage › *Ask Codex for its plan limits*): its own app
server, `codex app-server` (no shell; the account's folder as `CODEX_HOME`, else the agent's own), JSON-RPC on its stdio
(`asked`, shared with accounts.ts' model lists): `initialize`, the `initialized` notification, `account/rateLimits/read`;
killed at its answer or 15 s (`APP_MS`, `LAKI_CODEX_APP_MS`: tests'). Codex reads its own sign-in: Laki reads none.
`codexAppWindows`: `rateLimits`' `primary` and `secondary` (`usedPercent`, `windowDurationMins`, `resetsAt` in seconds,
as `codexRateWindows` reads a transcript's), then each other limit of `rateLimitsByLimitId` by its `limitName`; `plan`
its `planType`. An error naming the method (`-32601`, *unknown variant*: an older codex), a codex that ends without an
answer (one with no `app-server`) or none installed:
`wham/usage` only when `usage.codex` is true, else *This Codex doesn't say its limits* (the popup's *Ask chatgpt.com*
sets it); one saying 429: the back-off. Measured on an M-series MacBook Air (codex 0.171.0): 0.65 s to its answer and
0.15 s of CPU, 3.6 s and 0.3 s the first time in a while (its network). The fake: `test/fakes/codex`'s app-server
(`FAKE_CODEX_LIMITS`: `unknown`, `slow`, `fail`).

#1 limit resets: the same answer's `rateLimitResetCredits` (`codexResets`: `availableCount`, and of the `available`
credits the one whose `expiresAt` comes first: `AgentUsage.resets { n, id, expires, title, about }`; the own branch
carries the endpoint's). `usageReset` (accounts.ts; gates: from, an agent's ok, remote no) is Codex's only (Claude Code
2.1.337 has no control request for it; its own reset goes through claude.ai with its OAuth token, which Laki never
reads): the account by id or name (else the default), `usageFresh` (the cache expired, its back-off kept) to see one is
still there (a failed read: refused, the last one's would be stale), then always an `alertShow` card, Laki's own or, an
agent's `laki limits --use-reset`, from its tab (`Use reset` a Mac-only pick: main.ts ANSWER_SAYS refuses it at the
answer level; `RESET_WAIT` 90 s, `LAKI_RESET_WAIT_MS`, inside the CLI's 150 s), then `account/rateLimitResetCredit/consume` (`codexUseReset`) with
the credit's id and an `idempotencyKey` kept per account in `resetKeys` until an answer (a timeout's retry reuses it:
never two spent). `reset`: `limitLift` sets that account's limited tabs' `limit` to 1 and runs `watchLimits`
(continue, then their queues); the others (`nothingToReset`, `noCredit`, `alreadyRedeemed`) said. A limited Codex tab's
view has `resets` (`resetsSeen`: the last read's count of its account, `accountFor`'s; none on a host or codespace,
which signs in there): Needs.tsx' *Use reset*. The fake: `FAKE_CODEX_RESETS=n`, its
consume logged as `reset` (`FAKE_CODEX_CONSUME`: the outcome).

Each agent's answer is kept 5 minutes
(`USAGE_TTL`; Claude's 7.5, `TTL`: Anthropic turns away faster pollers; a turned-away token too), one that asked no server or failed on the way 1
(`AGAIN`); a 429 (`busy`) its `Retry-After` (`waitOf`), else `BACK_OFF` (10, 20, 40, then 60 minutes, `slows` in a row), the last
answer with numbers (`last`) given meanwhile with the error and `next` (Usage.tsx' `waitText`: from when, checked again when); the RPC's `now` (tests'). The renderer asks every minute (and notifies near a limit: Notifications). Tests set `LAKI_USAGE_API`
(a fake server for both; only `http://127.0.0.1` or `localhost` count: a session's env can reach a daemon the CLI starts) and get a fake `security`
(`test/fakes`) reading `$HOME/keychain`: never the real Keychain. Claude's account whose tab wrote `rate_limits` in its
status line within `STATUS_FRESH` (meters.ts' `statusLimits`, below; main.ts passes it as `usage`'s `own`) shows
its 5-hour and weekly windows (`claudeWindows`' labels), the endpoint's others and plan as `last` had them; the endpoint
is still asked on its TTL (`ask`): only it has the per-model weeks (`limits[]`' `weekly_scoped`: Fable's). The endpoint
off, the popup says so (Usage.tsx' `asks`, Settings' `usage`).
Gemini CLI's quota went with it. Grok and Antigravity (`othersWho`: no accounts in Laki, their own sign-in, listed
once it's on this Mac: `~/.grok/auth.json`; `agy` on PATH with `~/.gemini/antigravity-cli`). Grok, asked only when
`usage.grok` is true (as Claude's and Codex's), as Orca does: `GET cli-chat-proxy.grok.com/v1/billing?format=credits`
with auth.json's token (`grokCred`: xAI's own issuer first, a live one before an expired one; an expired one isn't
sent), `X-XAI-Token-Auth: xai-grok-cli` and `x-userid`; `creditUsagePercent` the week's, `monthlyLimit`/`used` a unified
account's month, else the same without `?format=credits` (`grokWindows`); ponytail: Orca's guesses at a percent the
server leaves out skipped. Antigravity unless `usage.gemini` is false: agy's own `agy -p /usage --output-format json
--print-timeout 20s` (Laki reads no token: agy signs in itself), in the temp folder, stdin closed,
`AGY_CLI_DISABLE_AUTO_UPDATE=true`, 30 s; `agy --version` first (kept 6 hours), under 1.1.11 not run (its /usage took a
model turn then); never `--disable-slash-commands` (that sends /usage as a billed prompt). `agyRead`: the JSON line
among log noise; a reply with turns or a conversation id (`billed`) stops asking until the daemon restarts;
`agyWindows`: a window per group's bucket (`5-hour · Gemini`, `Weekly · Claude and GPT`), disabled ones out. U129: every account's windows leave usage.ts by length, `byLength` (a window's `mins`; the account's before a model's, an unknown length, then an amount last), so the ring's (a row's first) is the shortest. Measured: 3.4 s, 0.6 s of CPU, every 5 minutes while the window asks.
Tests: `test/usage.test.ts`, the fake agy's `--version` and `-p /usage` (`FAKE_AGY_VERSION`, `FAKE_AGY_USAGE`).
