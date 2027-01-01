### Signed out (A2, C6: `daemon/signin.ts`)

A claude or codex turn that ends signed out (`signedOutIn`: *Not logged in · Please run /login*, an expired or revoked
token, `authentication_error`, codex's *re-run codex login*, a rejected refresh token; on a failed turn's error and
answer, a short claude answer, a codex end with no answer with its screen's last 6 lines: an answer may talk of tokens and logins) isn't an API error (`r.failed` stays
unset, no auto continue, no Done check, its queue waits; an SSH host's tab: an API error as before): `turnSignedOut` first tries Auto fallback (the next account in `limitFallback` not left signed out in the last 10 minutes takes the tab,
`tabAccount`, and its message), else sets `r.signedOut` with the message (`r.asked`) and the account's credentials'
fingerprint (`credOf`: claude's Keychain item or file, codex's `auth.json`). The turn event's kind is `signedout` (the
notification: *Signed out: sign in to …*; a fallback's end is `done`, told as *Signed out on …: it goes on on …*). A tab signed out already that fails again keeps its newest message. `signIn` (the band's buttons, the user's only): `open` runs the agent's own
login for that account (`loginCmd`: `claude auth login` with its `CLAUDE_CONFIG_DIR`, `codex login` with `CODEX_HOME`;
Cursor's `cursor-agent login`) as a script tab in the *sign in* Terminals workspace; `send` restarts as if in; `dismiss`.
`signTick` (every 5 s while a tab waits; `LAKI_SIGNIN_MS`, tests'): the login tab ended with 0, or the account's
credentials changed from the fingerprint (a login elsewhere), and every tab waiting on that agent and account restarts
(`resume`) and gets its message (`whenPrompt`; an ACP tab's waits in its pty for the session). The view's `signedOut`
(`SignedOutView`: out, opened, in; `in` for 8 s then gone) draws panels.tsx `SignInStrip` in the tab's foot.
Till then it waits for you, not finished (U121, nextStep.ts `signedOutNow`): Needs you's *Sign in* card, the workspace's
next step (*Sign in*, *Finish signing in* once its login is open), the menu bar's blocked count.

C50: whoever waits on it hears it as that: `stuck(tab, 'signedout')` for its lead (once a stretch), `turnEnds`' `signedOut` for its bots
(bots.ts: `working`, so they wait on; never "stopped on an error", no blocker failed), both with `SIGN_IN` (only the user can);
`signedIn` tells them it goes on. A bot's strip (`botLiveWork`) has it as waiting on you, with Sign in (the band's call), and each
helper's context in percent (`ctxPct`, where `TabView.context` is), as `laki_bot_workspaces` and `laki ls --json` do.

**One MCP server's Sign out** (C37, `mcpAuth.ts` `mcpSignOut`: `mcpSignIn` with `act: 'out'`, a tab's or, with none, `agent`'s): the installed CLI's own
`<cli> mcp --help` must list `logout` (`{ none }` with why otherwise: no tab, nothing changed), then `<cli> mcp logout <name>` in a script tab as
Sign in's (`inTab`: the *sign in* Terminals workspace, a host's own workspace; the tab's account's folder). Laki never touches the agents' files.
The renderer's `mcpOut.ts` asks first: the band's (`McpStrip`) and *What it sees*' rows with a URL.
