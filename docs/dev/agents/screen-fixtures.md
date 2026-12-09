### Screen fixtures

Some agent states are read off the terminal by their words, not a hook (`src/shared/screens.ts`, core.ts': `BUSY`
while a turn works, grok's `ASKS`, `ESC_ENDED` and `escEnded` for an Esc's end, `CHAT_GONE` for a resume of a chat the
CLI hasn't). A reworded message breaks them, so each is checked on screens captured from the real CLIs:
`test/fixtures/screens/<agent>-<state>-<version>.txt`, two lines of header (`# <agent> <version>`, `# captured
<date>`), then the window title and the last 15 lines, as the matchers read them. `test/screens.test.ts` (test:fast)
runs `SCREEN_STATES[<state>]` on each (`interrupted`, `declined`, `chat-gone`, `busy`) and none on a `neutral` one.
`laki dev capture <ws>/<tab> <state>` (`daemon/devCapture.ts`, the user's alone) writes one: only a daemon from source
(into the repo) or the rig's (its data folder, or `LAKI_SCREENS_DIR`). Capture in a dev run with its own `LAKI_HOME`,
never the real data folder; a resume of an unknown id (a tab's `resumeId` changed in state.json while the daemon is
stopped) makes no model request. Kept now: claude 2.1.340 and codex 0.171.0, each `neutral`, `busy`, `interrupted`,
`chat-gone`; no real sample yet of claude's `declined` or of the other agents' `BUSY`.

`src/shared/agentTested.ts`' `TESTED` is each CLI's version Laki was last checked with (`npm run agent:tested` writes
the installed ones, before a release once the flows were tried); an installed one newer (`newerThanTested`) is
`AgentCli.untested` (Versions' chip *newer than Laki was checked with*) and a ● line in laki doctor (`Doctor.agents`'
`untested`: never a failure); `npm run dmg` warns (`agent-tested.ts --check`).
