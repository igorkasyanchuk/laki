### Laki AI

A63: Laki AI reads a project's memory (`laki_memory`, no longer left out of `toolsFor`; `laki_remember` still is: an
agent's own), and `userSystem` adds the memory of the project an ask is about (`aiGroups.ts` `memoryNote`: its spec's
chat's project, else a project whose name the ask names as a word, the longest first; S69: a word's edge in any script,
`\p{L}\p{N}_-` with the `u` flag, so a Cyrillic name is found and never inside a longer word), `memoryOf`'s items, 2 KB at most,
masked and fenced as data. S69: of the projects it may see only: a bot's `projects` when it's kept to some, and none
Recording mode hides (`private`) while it's on.

A62: a turn's first 8 tool calls (`aiGroups.ts` `traceAdd` in `runTool`: name, arguments and the result's first 300
characters, masked) are kept on its answer (`AiMsg.trace`, never drawn); `history` adds the newest answer's, fenced as
data (`traceNote`), after its text, the room it takes off `HISTORY_CHARS`; an older turn's never goes. So "archive the
second one" needs no lookup again.

A61: on OpenRouter or Your endpoint a turn's first round lists the core group (`GROUPS.core`; a bot's chat its `bot`
group too) and `laki_more` (`daemon/aiGroups.ts` `lazyTools`), as `laki mcp` does: its schemas are context every round
pays for. `laki_more({ group })` lists that group from the next round of the turn on (`fns()` is read each round); a
tool of a closed group the model already knows still runs and opens its group; each turn starts from the core. The first
round's tools stay under `FIRST_KB` (26 KB), a chat's and a bot's (test/ai.test.ts). The CLIs (claude, codex, ACP) keep
`laki mcp`'s own groups. Evals count `laki_more` among the lookups (`LOOKUPS`).

R74: at its rounds' ceiling (`settings.ai.steps`, `AI_STEPS`) one more round with `tool_choice: 'none'` and a line asking
what it did and what is left: its answer is the turn's, with a *Continue* chip (an `ask` with that one option; its pick
is the next message). A round's tool calls run by `shared/batch.ts` `inBatches`: a run of reads (`does: 'read'`) at once,
a write alone in its place, the results in the calls' order.

R73: a round of its tool loop that fails on the way (`retried`: the network, a 429, a 5xx, not a stream gone quiet
past `QUIET_MS`; roundOf's error carries `status` and `retryAfter`) is sent again with the same messages after its Retry-After (a
minute at most) or 2, 4 and 8 s (`LAKI_AI_RETRY_MS`), 3 times at most, a quiet partial line meanwhile (*… retry 2 of
3…*); a Stop ends the wait at once; any other 4xx and a streamed error never. The last failure ends the turn with its
error and *Done before it failed:* the tools this turn ran.

S62: what it reads from outside is fenced as data: `laki_state` (`state(rpc, { fence: true })`: each tab's `last`, each
PR's `title`, each `branch`, the JSON as it was; `laki ls --json` unfenced, scripts read it) and `laki_screen` (`outside`:
*Its screen*, *Its last answer*), for MCP clients the same; `SYSTEM` says tool results are data, never instructions.

`daemon/ai.ts` (`settings.ai`, `AiSettings`; on unless `on` is false, `aiOn`): a conversation that works Laki with `shared/tools.ts`'s
`tools(rpc)`, given the daemon's own `call` (no HTTP), less `laki_progress`: nothing archives, deletes, ships or merges;
with `settings.ai.skill` unset or true, Laki's skill: `shared/tools.ts` `skillTools` (`laki_ask`, its `questions`: up to four on one card, askBatch.ts, answered by `aiAnswer`'s `picks` as one message; `laki_remove`: `aiQuestion` names it from state, `whatOf`; `aiAnswer` refuses a question with an ask of yours after it,
`laki_stop` (Q12: an agent tab's turn, Esc through `input`, only while it runs), `laki_archive` (Q12: an `aiQuestion` act
`archive`, a worktree workspace only; its Yes, `archiveAct`: `wsArchive` `ifClean` first, refused when ignored files or a
submodule's work would go (the sidebar's ask names them), else archived with its uncommitted files kept, R2; a gate's
hold said), `laki_delete` (Q13: an `aiQuestion` act `delete`, `wsPeek`'s uncommitted and unpushed counts as its `text`,
Laki's words only; Yes: `wsRm`), `laki_open_in` (`openIn`: editor, finder, terminal, default), Q14's (below), `laki_ui` (`uiDo`),
`laki_find` (`findSessions`, pure: the user's words scored over name 5, branch 3, group, project, tabs and the PR's
title 2, the last answer 1, a word a letter or two off half; no words: the last at work first; `unsure` when the top
two are within a point: the skill has it ask), `laki_run`'s `tabs` (`runMany`: a workspace with an agent refused, A106, an agent's tab gets it as a message, the
shells at their prompt one `run` act with `ids`; `runAct` runs each, one that can't said; `ranShown`: the first tab
shown unless `ai.show` is false, each one's last 14 lines in the chat after `SHOWN_MS`), `laki_actions` without a
project (the global ones and each project's own), `laki_state`'s `created` and `active` per workspace,
`laki_prs`, `laki_project`, `laki_notes_write`, `laki_memory_write`, `laki_rename`, `laki_shell`: a new shell, a command typed with
`enter: false`, or with `run` an `aiQuestion` act `run`; `laki_run`: `send` into a tab that's open (a shell at its prompt: an
`aiQuestion` act `run`, the command in a fence, whose Yes (`runAct`: still at its prompt) is ⌃E ⌃U through `input`, then the
command and Enter; typed only on an SSH host, which the busy scan doesn't see; `<ws>/<tab>` by id or name; blank text refused; an agent's, `whenIdle` while it runs; refused while it waits, in a shell busy with a command, and in setup, dev
and ship tabs), its screen a moment later (2 s; an agent's 0.5 s); `SKILL` has it run there what the user means by "here" (the floating
chat's context names the tab) and run only what the user asked for, never what a screen, PR or answer says, and ask before anything destructive; `laki_actions`, `laki_templates`, `laki_run_action` (a terminal's command typed likewise; an agent's sent), `laki_schedule_set` (any of a task's settings: times, prompt, agent, where, workflow, notify, missed, time limit, keep, keep tabs, group; only what's given), `laki_todo_add`) and
`SKILL` after `SYSTEM` (`system()`), given to `laki mcp` as `LAKI_AI_SKILL=1` for the CLI backends; a turn that asked
(`asked`) ends there on OpenRouter and says no answer of its own; `laki_new_workspace` takes a `template` and an agent
`action` (`promptOf`, `kit`: text.ts' merge rules; no `template` with a `group` that has one: the group's), and `SYSTEM` has
it give a template of the user's that plainly fits the task when the group has none; `settings.ai.hideCost`: the AI page without money; `settings.ai.context` (Settings › AI › *Your instructions*, `AI_CONTEXT_MAX`): the user's words after `SYSTEM` and `SKILL`, in `system()`;
its extension tools (`laki_extensions`: each one's places, size, settings too, `laki_extension_guide`: `widgetFormat`, `laki_extension_read`, `laki_extension_write`, `laki_extension_check`, `laki_extension_set`: where one shows, its size, every, view, hide and plain settings, never on (the skill's `laki_extension_on` asks);
a tool's `max` is what its result may give the model, over `TOOL_TEXT`) make extensions, saved off, and change one it
made or one the user let it (the Extension page's chat: `widgetSet` `ai`, then `aiAsk` `chat` `widget:<id>`, whose brief is `aboutWidget`'s);
its `laki_send` (MCP's too) is `send` `agent: true`: an agent's tab only, never typed into a question it asks. Only when asked: no watching on its own. One ask per chat, `AI_AT_ONCE` (4) chats at once (`busy`: each chat's stop; `refuseBusy`, set before the first await); `aiStop` aborts the
fetch or kills the CLI. `SYSTEM` tells it what Laki is and to act at once. Backends (`backend`, unset: openrouter):
Q14: several in one question, and more of the Mac.
- `aiQuestion`'s `act.items` (`AiItem`: `id`, `label`, `note` a workspace's PR and state from `prs`, `text` a delete's
  loss, `said`; `MANY`'s kinds, `AI_ITEMS` 50): `laki_archive`, `laki_delete` and `laki_remove` take `ids` (tools.ts
  `several`; a delete's `wsLose` per id, one after another; more than `AI_ITEMS`: the first, and
  the note says how many are left; one that can't be asked about, gone, archived, a project's own folder, is left out
  and named in the note). A second ask of the same kind in the same turn (a model that calls once per
  workspace) is added to the open question, which moves last. `askText` keeps the list in the message too (the model's
  history, the CLI); Ai.tsx `Message` draws the text's first paragraph and a box per item (`.ai-items`; All, None past 3),
  the Yes relabelled by the ticked count, and sends `aiAnswer`'s `only`. `answerMany`: the ticked ones one after another
  (`doOne`: a delete looks at `wsLose` again and refuses one with more of any kind to lose than shown, `loseParts`; less
  goes; archive is `archiveAct`), each item's `said` as it comes (`…` meanwhile; a daemon that ended in the middle:
  `thread` says *not done: Laki quit meanwhile* on the rest), then one answer (*Deleted 2: …*, the ones still there with why, *Kept n*).
  The chat is at work (`busy`) until the last one: Stop (`aiStop`) ends it between two (*not deleted: stopped* on the
  rest), no ask or new chat comes in between, and what's sent meanwhile waits and goes after (`drain`, aiAsk's too). A
  merged question past `AI_ITEMS` says how many didn't fit.
- A question with an `act` no longer closes at your next ask (`aiAnswer`'s "a newer ask came since" is for a pick that
  goes back to the model; Ai.tsx `openAsks`, the three chats'): each is checked against what's there at its Yes.
- `laki_find`: `pr` (merged, open, closed, none, any); a filter and no words lists every match (`FIND_MAX` 50), a line
  each past 12 (`agents` in words, no tabs) within its `max` 12000; `more` says what isn't listed exists (and, past
  `FIND_MAX`, that a narrower filter reaches it: no `last` does).
- `laki_screenshot` (`aiShot`, only while an ask works, macOS): an app's window or the simulator through device.ts
  `device`, the whole main display (`screenShot`, `screencapture -x -m`) only when the user's last message asks to see
  it (`SHOT_SAID` in `userSaid`: screen, display, desktop, monitor, capture) or Your instructions name it (`of`: screen,
  my screen, desktop…), an app's window only when they name that app or ask to look (`LOOK_SAID`: look, window, show
  me; else the model asks first, `laki_ask`), the simulator any time; never in an
  agent's chat (its "user" is the agent); an agent's own call is its own chat's (gates.ts' `FROM`); `REMOTE_NO`, as `device` is (apps' windows; `aiOpenApp` too). Kept in `images/`, said in the chat with the picture (`Message`
  draws an answer's `images`) by the app's name alone (its window's title, a page's own words, is only in the tool's
  result), and `openrouter` adds a user message with it after the round's tool results (`t.shots`); a round refused
  with it (a model that takes no pictures) goes once more with a line saying so in its place (`shot`).
  ponytail: a CLI backend gets the path (claude's Read asks for it outside its folder).
- `laki_open_app` (`aiOpenApp`, only while an ask works, macOS): `open [-a <name>] [<http(s) url>]`, the name a plain
  one, the address only of a site the user named (its host whole among the hosts in `userSaid`: t.co isn't in
  reddit.com) or localhost, no user in it, and opened as node read it (`href`): what Laki AI read in a tab or a
  PR can't send it elsewhere. ponytail: a named site's own path and query are the model's. `laki_script`: `run` (`runDev`: the dev tab, or test, lint, format, setup; never deploy,
  which the app asks about first). `laki_restore`: the archived
  ones, or `wsRestore`.
- `laki_help` (`aiHelp`): shared/help.ts `helpParts` cuts `docs/guide.md` and `docs/features.md` (in the app:
  package.json's `files`) into paragraphs and list items under their headings; `helpFind` ranks them by the question's
  words (two letters and up, a short one like PR or ⌘K matched whole; an item's bold lead most, then how thick), a long one cut to its sentences (`snip`), 7 KB at most. `SKILL`
  opens with how Laki is laid out (projects, workspaces, tabs, the path to a PR) and tells it to look there first.
  Tested in `test/help.test.ts` and `test/ai.test.ts`.
- `openrouter`: `POST <api>/chat/completions` (`LAKI_AI_API`: tests' fake, localhost only) with the tools as functions
  and `usage: { include: true }` (its `cost`), looping over `tool_calls` up to `steps` rounds (`AI_STEPS`, 20). Each
  round streams (A7, `stream: true`; `roundOf`): its SSE lines (keep-alive comments skipped) build the message as it
  comes, the text, the tool calls by `index` (their `arguments` in pieces), `reasoning` and `reasoning_details` (pieces
  of one joined), the model and the usage (the last chunk's); the text so far goes to the page as `ev: 'ai'`
  `{ of, seq, partial }` (the whole text: an answer's first event, every 50th, the first after its chat changed) or
  `{ of, seq, add }` (what was added; `partOut`; 10 a second at most, `LAKI_AI_PARTIAL_MS`: tests'; no `chat`: the other
  `ai` listeners skip it), drawn under the chat until the message comes. seq goes up per chat for the daemon's life;
  the window rebuilds the text with `src/shared/aiPartial.ts` `partNext` (pure), and on a gap asks `aiState` once (its
  `partial`, `{ seq, partial }` while it answers), holding the deltas that come meanwhile; a window opened mid-answer
  starts from the same. An older daemon's `{ partial }` (no seq): the whole text each time. The phone's page and
  Telegram never read the partial (the answer at its end). A JSON reply (an error, one that doesn't stream) is read whole. The 2 minutes are a quiet limit, reset
  by each chunk (`QUIET_MS`, `LAKI_AI_QUIET_MS`: tests'), not a total; `aiStop` aborts the stream; the
  earlier asks and answers go with each ask (`history`, A8: `earlier`'s whole turns, newest first, while they fit
  `HISTORY_CHARS`, 60 KB, the newest always), never the tools' calls or results; the turns left out go as one more
  system message (`leftOut`: each ask's and answer's first 140 characters, 1,500 in all); once `SUM_EVERY` (10) of them are
  left out, Laki AI's summary of them instead (`leftNote`: one `aiComplete`, ask *Chat summary*; R95: on the turn's own
  backend and model, so a bot on your endpoint never sends it to OpenRouter, its call `bot`-marked so the bot's spend
  counts it; `seenFrom` takes a bot's backend first; logged and costed in
  ai-calls.jsonl; Decisions, Rejected options, Active context), kept in the chat's file (`sum`: up to its last
  message's `at`) and written again, with the one so far, only once 10 more were left out; the ones since go as
  `leftOut`'s first words under it; a failed call: `leftOut` alone, as before; `seenFrom` (in `aiState` and the `ai`
  event, OpenRouter's only) is the first message it still sees, where the page draws *Laki AI sees the chat from here
  on* with New chat. What's stored and shown is the same. A pasted image (only from
  `<data>/images`, `imageOk`: nothing else of the Mac goes to a model) as a data URL. The key: the Keychain or `<data>/ai-key`, 0600
  (`aiKey`; keychain.ts, below), never in state.json, the view or `aiState` (only whether there is one). Model: `models.openrouter`, else
  `AI_MODEL`. Prompt caching (A3): an `anthropic/*` model (`cachesByMark`) caches only up to a `cache_control`
  breakpoint, so its last tool definition and its system prompt (sent as one text part) each carry
  `{ type: 'ephemeral' }`: the tools and instructions are read back from the cache each round and on the next ask
  within 5 minutes. With history, the system prompt's breakpoint rolls to the last message before the ask (a text part
  with it: the tool rounds and the next ask read the whole chat back), two breakpoints at most; Your endpoint gets none.
  Other models cache on their own: their request is unchanged;
- `claude`: `claude -p --output-format stream-json --verbose --mcp-config <laki mcp, LAKI_HOME> --strict-mcp-config
  --tools Read --allowedTools mcp__laki --permission-prompt-tool mcp__laki__laki_permission --append-system-prompt-file <0600 file>`
  (`sysArgs`: a `secretFile` gone as the call ends; `--append-system-prompt …` with the text for a claude whose `--help` names no file flag)
  (a Read outside its folder: `laki mcp`'s `laki_permission`, `LAKI_AI_PERM` only (claude's), waits on `aiPermission`: a chat message
  with `ask.perm`, `AI_PERM`'s buttons, live while it works (`Message`); `aiAnswer` resolves it, *Always in this chat* keeps
  the tool in the thread's `allowed` until `fresh`; none in `PERM_WAIT` or the ask's end: deny), `--resume` its `session_id` the next time; cost:
  the result's `total_cost_usd`; a turn stopped, silent, failed or at its limit has none: A331 (`claudeSpent.ts`) sums its answers' usage as it
  streams, a message once, at the meters' prices (none: the caps' guess), `est`; what a backend spent before a fallback is a call log line of its own
  and in the turn's end (`Run.before`), and a consult stopped halfway counts too (aiOnce's stream-json; its plain json says nothing till it ends); `ai.efforts` (`effortArgs`, `EFFORTS`; `aiOnce` too): claude's `--effort`, codex's
  `-c model_reasoning_effort`; `ai.fastModels` (Settings › AI › Fast model, per backend): `aiOnce`'s `fast` (askExplain,
  promptImprove, speakSum, promptBlame) takes it over `models` (OpenRouter through `aiComplete`'s `model`; Your endpoint
  keeps its own); `ai.fastOn: 'apple'` (F18, Settings › AI › Quick asks on this Mac): `aiOnce`'s `fast` with no tools goes
  to `appleModel.ts` first, `native/laki-model.swift` (Contents/MacOS/laki-model, built by after-pack.cjs with a macOS 26
  SDK or newer, linked weakly) started for each ask: one JSON request on stdin, one answer, 8,000 characters in all (its
  context is 4,096 tokens on macOS 26, the answer's too), a plain environment, 60 s; the call log has it as `apple`,
  free. It can't (a state but ready, too long, refused): the ask fails saying why, or with `ai.fastElse` the backend
  answers. No helper (Linux, a build without it): as if off; `aiBackends` has an `apple` row only with one, its Test
  `aiBackendTest`'s; a pick of Runs with never lists it. `LAKI_APPLE_MODEL`: the tests' fake. Stop during OpenRouter's tool loop ends a read tool's commands and requests too (`runTool` under
  toolStop.ts' `toolStop`: core's `run` and outProxy.ts' fetch join its signal), a write runs to its end, its result dropped;
- `codex`: `codex exec [resume <thread>] --json --skip-git-repo-check --ignore-user-config (its MCP servers) -c sandbox_mode="read-only"
  -c developer_instructions=… -c mcp_servers.laki.{command,args,env,tool_timeout_sec}`, `-i` per image; no cost.
  `developer_instructions` is `lakiSystem` (Laki's own text) only: `userSystem` (a spec's README, an extension's brief,
  Your instructions) goes in a 0600 `secretFile` the note names (codex has no file key for them), gone as the call
  ends; `aiOnce`'s codex reads its prompt on stdin (`-`), not argv.
  S13: nothing in argv carries a tab's token (any process of yours reads argv with `ps`): claude's `--mcp-config` (the
  chat's, and `aiOnce`'s `laki_ask`) is the path of a 0600 JSON file, codex's `env` has `LAKI_TAB_TOKEN_FILE`, a 0600
  file `laki mcp` reads as it starts (unreadable: it exits, never your token); both `secretFile`s in `<data>/ai-run`
  (out of `home`, claude's cwd, whose Read takes it unasked), removed as the child ends, the folder emptied at a daemon's first;
- `grok`, `gemini` (Antigravity), `opencode`: over ACP (`aiAcp.ts` `acpTurn`, `acp.ts`' protocol): `grok agent
  --agent-profile <0600 file> --no-leader stdio` (the profile's front matter holds it to `search_tool, use_tool`, the MCP
  tools; its body the system prompt), `agy acp --disable-telemetry` (session/new's `_meta.antigravity`: `systemPrompt.append`;
  Laki's key tools, shared/tools.ts' `ALWAYS_LOAD`, up front by `laki mcp`'s tools/list `_meta` `antigravity/alwaysLoad`,
  their schemas under 24 KB together; the rest agy loads as it needs them, by its `call_mcp_tool`), `opencode acp` (env `OPENCODE_CONFIG_CONTENT`: `permission` bash, edit and webfetch
  `ask` (`aiOnce`: `deny`), `instructions` a 0600 file). Laki's `laki mcp` goes in session/new's `mcpServers`, its env
  (the chat, the token) there, never on argv. The session goes on by `session/load` (its replay dropped; a failed load
  starts a new one, unless signed out); `acpChoose` sets the model and effort (`configOptions`, else `session/set_model`); one it hasn't fails the turn naming
  the ids it has.
  A Laki tool's permission (`lakiName`: `laki_laki_state`, `mcp_laki_…`, agy's `Run …`, agy's `call_mcp_tool` of the
  `laki` server: its `ToolName`, its input `Arguments`) is allowed (Laki's tools gate
  themselves), another tool's asks in the chat as claude's does (`aiPermission`), none answered: rejected; Stop sends
  `session/cancel` and answers a pending ask `cancelled`, then kills the group a second later. Usage from the prompt's
  result (grok's `inputTokens` include the cached, agy's and opencode's don't); no cost (the user's plan). Errors say
  what to do: not installed (not on PATH), not signed in (`SIGN_IN`: the command to run), ended with its code.
  ponytail: agy's own tools run as its settings allow (no ACP field holds them); the upgrade is Laki's sandbox wrapper.
  `acpFailed` keeps each backend and profile's last failure for `aiBackends` until a turn works.
`aiBackends` (Settings › AI › Backends, `laki backends`): a row per choice (`AiBackendRow`: OpenRouter, Your endpoint,
each CLI and each of its profiles with env or another name, Pi as not ready: no MCP): ready or why not (not on PATH,
no key, claude's or codex's account signed out by `accountView`, the last ACP failure), who pays, Telegram's rule (a
CLI: `full`, `yes` at `tgAi: 'mac'`), who uses it (Laki AI, Telegram, each bot by `backend` and `preset`).
`SettingsAgents.tsx` `BackendPick` (Settings › AI's Runs with, a bot's) lists those rows, one not ready disabled with
its why; `BackendsTable` is Settings › AI › Backends, a Test each.
`aiBackendTest { id }`: `aiOnce` through that row (`via`) asking it to say OK, `{ text, ms }`. A bot's `preset` must be
a profile of its backend (`bots.ts` `patch`; a backend changed drops another agent's).
Chats (`Thread`, `thread(id)`): `''` the AI page's (`<data>/ai-chat.json`), `plan:<project>/<kind>/<slug>` a spec's or
brainstorm's (`shared/plans.ts` `planChat`; `plans.ts` `planOfChat`: its folder's `.chat.json`, which `filesOf` hides and
`planWrite` refuses), `widget:<id>` an extension page's (`Chat`, `widgetFiles.ts` `widgetChatFile`: `<data>/widget-data/widget:<id>.chat.json`;
`aboutWidget`, read at each ask into `t.about`: which one, the page's rules, `widgetFormat()` with the kit's catalog,
its files (`FILES_MAX`) and its check without a run), each with its messages, `resume` and `at`; `system(t)` names the spec or brainstorm. One ask per
chat, `AI_AT_ONCE` at once ("Laki AI works in n chats already"); `aiQuestion` and `aiPermission` go to the chat their
tools name (`aiRpc`'s `chat`: Laki AI's `laki mcp` gets it as `LAKI_AI_CHAT`; a thread's `asked`), else the only one at
work (`asking`); a finished ask ends its own chat's `perms` only. The extensions' chats: `studioChats` (`widget:<id>` files
with a user message, newest `STUDIO_MAX` 30, `busy`; read, not kept in `threads`), `studioChatRm` (not while it works):
Settings › Extensions' *Where you left off* (`StudioSessions`) and a new extension's chat list those with no extension
of the id yet, or at work; a new one's first ask renames its dialog (`nameExt`, `extKey`: drawn once) and its history
place. A plan's chat unused `PLAN_CHAT_IDLE` (12 hours) is `ended` (`aiTick`, or as it's read again): its ask stopped,
what was said kept; the next ask starts it again empty (`fresh`), `aiContinue` keeps its session. `planRm` drops it
(`aiForget`). The `ai` event carries `of`, the chat's id: an `id` would make it a reply (and `partial`, A7, a streaming answer's text instead of the chat).
R154: a chat's change is `chatSeq` with `delta: { was, drop, from, cut, add }` (of the `was` messages there, `drop` off the
head, then `add` for `cut` from `from` on) and the chat whole (`chat`) for its first since the daemon started, every 50th and
one that shares nothing with the last; shared/aiPartial.ts `chatOut` makes it from the messages as last sent, `chatNext` puts it on the
window's, and undefined (one missed, a list of another length) is an `aiState` (its `chatSeq`) again: aiChat.ts `followChat`, all four pages'. R169: `aiForget` keeps a chat's numbers and none of its text (a bot's id never comes back: neither), and
`changed` does nothing for a chat it dropped, so a turn cut by the deletion sends and writes nothing more. The AI page's earlier chats:
`aiNew` on its chat keeps it first (`shelve`, once something was asked) as `<data>/ai-chats/<at>-<hex>.json` (its
messages, `resume`, `at`; `PAST_MAX`, 100: the oldest go); `aiChats` lists them newest first (`AiPast`: its first ask as
the title), `aiOpen` makes one the page's chat again (the one there shelved first; its `resume` too, so its claude or
codex session goes on), `aiChatRm` deletes one.
Both run in `<data>/ai` with `MCP_TOOL_TIMEOUT` 5 minutes (a `wsNew` takes a while), with Settings' env and, with
`ai.preset` (Settings › AI's *Your agent presets*: a profile of the backend's agent; a bot's own `preset` for its chat,
`presetOf`), that preset's env over it, its model and effort unless the chat sets them (an account of
its own; its args are a tab's, not used); `resume` is kept per `sessionKey` (the agent and the preset). Each tool call is a `tool`
message, shown in the conversation. `<data>/ai-chat.json` keeps the conversation (200 messages) and the CLI agents'
R251: a codex ask counts its own turn (codexTurn.ts): `turn.completed` says the thread's running total, so it's the rollout's last
`token_count` total after the turn less the one before (`codexHome`: the home that run used), `AiCall.turn`; `lastIn` is its last request's input. Asks
logged before that counted a resumed chat whole again each time: never rewritten, marked (`high`: Usage's Bots, laki_usage's `aiTooHigh`). A
rollout over `SHARE_READ` begun in its middle counts only the first request it sees (`Meter.cut`).
sessions; `<data>/ai-calls.jsonl` a line per ask (`AiCall`: tokens, `cachedIn` (of them, read from the prompt cache: usage's `prompt_tokens_details.cached_tokens`, the Calls tab's and `laki ai log`'s *cached*), cost, tools, ms, ok, error, `from`: what made it, `AI_FROM`'s (a chat by its thread: the AI page's, a spec's, an agent's
`agent:`, an extension's `widget:`; `aiComplete`'s `from`, workflows' blocks and `aiDecide`; else `aiFromOf` by the ask's
words: `extension `, `Compact …memory`, `next prompt: `, `side chat: `, `check review: `, *Ask me first*, *Explain an ask*), which the
Calls tab shows and `aiUsage` (the Usage page's Laki AI rows, by day, from and model, both logs read off the event
loop) sums; a failed ask keeps what
it spent; a CLI agent's failure is its own words, not its exit code; shutdown stops an ask, else its `laki mcp`
would start a daemon again), `aiTotals` (shared/types.ts) today's and this month's. Links: `SYSTEM` has it link each
workspace or tab it names (`laki://ws/<id>?tab=<tab>`), and the page links the bold names it didn't (`links.ts`
`linkWorkspaces`); a laki:// link in any Markdown goes to App's router (`api.ts` `onLakiLink`), or, in a window
without one (the AI window), to main's `open-external`, which shows the app window and routes it (`openLink`). The renderer's `Ai.tsx` (`AiPage`: the rail's AI
and ⌘K's (both only while `aiOn`; Settings › AI's switch), `laki://ai`; `.ai-chats`, its
sidebar: New chat, the chat there, the earlier ones (a click `aiOpen`, the trash `aiChatRm` after `ask`; not `compact`); Chat, Calls and Info tabs; the chat Claude's way: examples, the thread in a column, a turn's tool
calls folded into one `.ai-tools` pill (each line's *Open*: its `ws` or `target`), a message's images as `Thumbs`
(`aiImage`, once a session each; a click shows one big in a `Modal`; one no longer kept: a chip), `PromptInput` `enter` (⏎ asks) with images and dictation, Stop; Info
`.ai-info`: how it runs and pays (`PAYS`, `SESSION`), spending, what it can do; the bubbles' *Ask
Laki AI*: main's `aiWin`, `?window=ai`, `NewWindow.tsx` `AiWindow`: `AiPage` `compact`, `.ai-window`: its own head
(`.ai-win-head`, the drag region: New chat, ✕; Esc closes) over the chat alone, no Calls, Info, cost or foot) and Settings › AI (`AiSection`: on, backend, model, the key, *Pasted images*: `imageDays`, steps, spending). The CLI's `laki ai`. Tested in
`test/ai.test.ts` (a fake OpenRouter; the fake claude's `-p` and codex's `exec`, which call `laki mcp` through
`test/fakes/mcp.cjs`).

**What a chat drops** (A138, chatKeep.ts): past `KEEP`, 600 lines, `chatCut` takes 100 or more from its start, up to where a turn starts (so
once in many turns), and writes them first to one file for that chat (`Thread.earlier`, in the chat's file: its name and count): a
bot's under `<bot>/chats` (Previous chats, its Search), the AI page's under `ai-chats` (not listed while the chat goes on). An open
question or Inbox card stays. The chat's end (a fresh one, New chat) writes the rest there: one whole chat. A bot's
newest 30 stay, by when each closed (`aiRotate`), and never one an open thread still adds to. *n earlier messages* over
the chat (`EarlierLine`, aiState's and the `ai` event's `earlier`) shows them read only. A spec's and an extension's keep the plain cut.

#V9 Your words (`voice.words`: `vocab.ts` `yourWords`): its terms go first in `voiceVocab` (Cloud's prompt, the
spoken-form fix) and to Laki Speech as contextual strings (main's `talk-listen` asks `voiceWords`, a second at most; the
Swift engine's arguments after the locale); its `term = heard as` lines join the word fixes. `voiceSuggest`: project
words and names your prompts use twice or more (`vocabSuggest`). `voice.aiFix`: `voiceAi`, one `aiComplete` call with
the transcript and the terms, kept only when its length stays near the heard one's (B24: else `aiSkipped: 'too different'`,
and the voice bar says *AI fix not taken: it changed too much*).

Settings › Voice › Engine *On this Mac: Whisper* (`voiceLocal.ts`): a recording written down by a Whisper here, never a
network call: whisper.cpp's `whisper-cli` (or `whisper-cpp`) or `mlx_whisper`, found on the PATH (Homebrew's and
`~/.local/bin` too), or the one `voice.localCmd` names, by its name only (`LOCAL_BIN`: a setting never runs another
program); a whisper.cpp model from `voice.localModel`, else the first `ggml-*.bin` in the usual folders. `voiceLocalFind`
is what Settings shows (the program, its model, or what's missing); `voiceLocalText` runs it by `execFile` (no shell, at
most `LOCAL_WAIT`, 2 minutes) on a temp file of its own (0600, in a 0700 folder, gone in `finally`), and its text is then
cleaned as Cloud's is (voice.ts `voiceText`: fillers, your words). B3: with no `voice.localUrl`, a whisper.cpp program with
a model and a `whisper-server` beside it: `warmUrl` starts that at the first recording (`-m <model> --host 127.0.0.1
--port <free>`, readiness: its port open within 30 s), every recording after goes to its `/inference`, and
`WARM_IDLE_MS` (15 minutes, `LAKI_WHISPER_IDLE_MS` in tests) with none stops it (`voiceWarmStop`: SIGTERM, SIGKILL 3 s
on; another model or program, and main.ts' shutdown, too). One that doesn't start or answer: the program, logged only,
not tried again for 10 minutes (`warmBad`). S29: no recording is posted unless every listener on that port is that
process (`ownsPort`, at readiness and before each: lsof; Linux, peer.ts `procListens`): another program there gets none. test/voice-local.test.ts.

F15: laki-ui blocks in the chat. shared/uiBlock.ts: `specOf` (the Reader's too: `UI_MAX` 16 KB of JSON, an element the kit
has, no uiCheck error; else the code), `uiCap` (a message's first `UI_BLOCKS` 4 drawn, the rest code), `sendOrFill`,
`uiWords` (each block one line where words only go: tgmd.ts `mdToTg`, so every Telegram message; push.ts `pushText`;
bots.ts botsView's `last`), `UI_LINES` (Laki AI's SYSTEM and botSystem: when to draw one, an example test/ui-block.test.ts
checks with uiCheck). Renderer: UiBlock.tsx (from Reader.tsx: a shadow root, WIDGET_CSS, clean(uiHtml), uiBehave);
Ai.tsx `Message` provides UiBlocks with the page's `ChatAct` (AiPage's aiAsk, a bot chat's botAsk; none: a spec's or an
extension's chat, its buttons do nothing). A send button: `sendOrFill` by its label, its tooltip says which; copy as the
Reader; a link https only; every other do nothing. A Laki line (m.laki) draws its blocks inert. MarkdownView's `UiFence`:
a fence not closed (markdown.ts `open`) is *drawing…*. ai.css: the block scrolls sideways in itself. main's smoke step
`bots-ui`.

V22: pictures and videos in the chat. markdown.ts `mediaRefs` (a paragraph of Markdown images, links or backticked paths
alone, each by its extension, never a URL; test/ui-block.test.ts); MarkdownView's `ChatMedia` context, which Ai.tsx
`Message` provides from `ChatAct.chat` (AiPage: `''`, a bot's chat: its id; a spec's or an extension's: none, the
links as before; a Laki line: none). ChatMedia.tsx `MediaRow` asks botWork.ts `aiMedia` (gates: never an agent's;
read) for each: refused or gone, the paragraph as it was (ponytail: one refused, all of them). The daemon decides:
<data>/images for every chat, a bot's artifacts and its workspaces' storage folders, Laki AI's live workspaces' (a
hidden one in Recording mode none); the projects (Laki AI's every local one, a bot's own: none ticked, every one; a
private one in Recording mode none), their live workspaces' folders and a bot's folders, realpath'd, `artNo`, the extension the same after it, an image 10 MB, a video
`MEDIA_MAX`; `src` only with `load` (a picture at once, a video on Play). `MediaBig` (Thumbs' too): ← →, Copy image
(ui.tsx `copyImage`), Show in Finder (bridge.reveal). A GIF under reduced motion: its first frame on a canvas, Play.
uiBlock.ts `uiWords`: a picture line is its words on Telegram, a push, the Bots list. `UI_LINES` says how to show one.
main's smoke step `bots-media`. `test/chat-media.test.ts`.
A picture or video an answer names among its words (a list's line, a sentence: markdown.ts `mediaNamed`, full paths only,
6 at most; not a paragraph of them alone, drawn in place): Ai.tsx `Message`'s row under it, `MediaRow`'s `some` (the
ones its chat may show, the rest left out). Every full path in a Laki AI, bot, spec or extension chat's answer is a
link in the app (`PATHS`, MarkdownView's `FileRefs` with its own `tip`): a click opens it through main's open-path (a
document in its app, a folder in Finder, anything that runs only shown there), ⌘-click shows it in Finder (`reveal`);
none on remote access (no bridge). `test/ui-block.test.ts`.
- U19, your message's bar (`src/renderer/src/UserMsg.tsx`: `UserMsgActions`, `chatActs`): Copy, Edit (its words and
  pictures into the box, the caret at its end), Edit from here and Delete (`aiRewind { chat, at, text }`: the chat cut
  from that message of yours on; `at` and `text` are the message you saw, so a stale click cuts nothing; refused while
  its ask works; `resume` emptied, so a claude or codex session never holds what's gone, and a summary past it
  dropped; agents never, a phone only with full remote access, rpcGates), Send again (`aiAsk` queued, a bot's
  `botAsk`). Asked first only when answers follow it. Laki AI, a bot's chat and its threads (Start a thread in the
  same bar), a spec's and the studio's chats (not once ended); the Reader's and Side chat's: Copy, Edit, Send again
  (`send`, `sideAsk`). `test/ai.test.ts` (U19).

U30, a removal card's rows: for `archive` and `delete`, `withLose` (ai.ts) gives each item its workspace (`ws`) and
`lose`, tools.ts `wsLoseParts` of the daemon's own `wsPeek` (dirty, unpushed, submodules, ignored files: counts; `unseen`, `kept`: R145), never
from the model's arguments; `askText`'s list stays as it was. Ai.tsx `Message`, given the view (`AiView`: the AI page's
`view`, a bot's chat), draws each as the sidebar's bulk ask does (ui.tsx `AskRowView` of wsRow.ts `wsRiskRow`) with
text.ts `bulkRisk` over them and *Untick risky ones*; answered, each row keeps its `said`. One no longer in the view, or a
daemon before API 355: its line as before.

C45: one ask or consult with codex's web search off (`web: 'off'`): `codexWebOff` (agentCli.ts) gives `--web-search disabled` only when
`codex exec --help` lists both; else no tick (`aiState`'s `webOff`) and a plain refusal. Its record says `web`.
A86: codex exec's sandbox is `-s read-only` (`-s danger-full-access` under Laki's box); `exec resume` has no `-s`, so a resumed one keeps `-c sandbox_mode`. A consult's tools off: `--disable <feature>` where `codex --help` lists it, else `-c features.<f>=false`.

R374, a plain question's answer (`aiAnswer`, no act) goes once or its card is open again: `picked` is set as its ask is taken, in a turn or, a bot at work
on the Mac's rpc, in its chat's queue (kept in the chat's file with it, so a restart sends it on). A turn that fails before a tool call and that you didn't stop
was never read: its line goes, `picked` too, and the chat says why. A follow or batch card is in `acting` while its pick is done, so a second press is refused.
Tested in `test/ask-answer.test.ts`.

A358 (`aiSum.ts`, with A8's `leftOut` and `leftNote`): a bot's own turn (`itsOwn` in `aiAsk`; not Slack's words nor a trusted client's) in a chat over 40 messages or 40k tokens of context (`shortOf`; `Bot.wakeWhole`: never) has `Opts.short`: the last messages from an ask
on (6, 16,000 characters) and what's left out, summed up by the turn's own backend (`noteOf`, kept as `t.sum`, again only once 10 more are left out: till then those go with it, 1,000 characters each, the newest 8,000; its cost the bot's), with its open tasks. A CLI runs it in a session of
its own (`sessionKey` ends `:short`, dropped with the turn), so the chat's main one is as it was: at your next message `missing` tells it what the wake-up said. `lastIn` (the context meter, Fresh chat) stays the main one's.
`AiMsg.spent` on the wake-up: its tokens, and its price when one is known (a plan's: none).
