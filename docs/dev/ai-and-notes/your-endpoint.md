## Your endpoint

Settings › AI › Runs with: Your endpoint (`ai.backend: 'endpoint'`, `settings.aiEndpoint`: `{ url, model }`). ai.ts
`target()` picks where a chat-completions call goes: OpenRouter (`api()`, the `ai-key` file, its model) or the endpoint
(`types.ts` `endpointOk`: https anywhere, http only for localhost, 127.0.0.1 and [::1], no user or password, no ? or #;
core's settingsSet checks it and drops the trailing /; its key the Keychain's `endpoint` or `<data>/ai-endpoint-key`, 0600, `aiEndpointKey`, none for a
local server: no Authorization header). The same loop (`openrouter()`) and `aiComplete` (workflows' AI call blocks,
memory's compaction, aiOnce) go there; OpenRouter's own parts stay out: no cache_control marks, no `usage.include` (the
standard `stream_options.include_usage` instead), no x-title, no cost (the call log's `cost` unset: not priced). Voice
and the decision blocks stay OpenRouter's. `aiEndpointTest`: one short ask, its answer (Settings' Test). Both methods are
the user's only (gates.ts AGENT_NO, REMOTE_NO, FROM, ANSWER_NO), as `aiEndpoint` is (AGENT_SETTINGS_NO, REMOTE_KEYS); a
managed policy locks it like any setting. `aiState`'s `endpointKey`: whether a key is kept, never the key.

Ask me first (`promptQuestions`, ai.ts): New workspace's ? (⌥⏎, keys.ts `askFirst`; panels.tsx NewWorkspace). One
`aiOnce` (`ask: 'Ask me first'`, json, logged and costed like any) with the task (8,000 characters) and the project's
memory (both lists, 4,000), each between `<<<` `>>>` as data, the system prompt saying so. `questionsOf` keeps the
first JSON object's `questions`: at most 3 (`ASK_FIRST`), each `q` 140 characters and 2 to 4 distinct choices of 60
(longer ones cut with …), anything else dropped; junk is `[]`. Never automatic. The user's and remote access's (FROM,
ANSWER_NO, REMOTE_OK); agents and trusted clients refused (AGENT_NO; CLIENT_SCOPE has no class for it). The page's picks
go after the prompt as `Answers:` lines as it's made (`submit`); *You decide* adds none.

Improve my prompt (`promptImprove { prompt, tab?, project? }`, ai.ts; Improve.tsx `useImprove`, the ✨ in PromptInput
(the New workspace page passes `improve`) and the Reader's box (ReaderApi's `improve`)): one `aiOnce` (`ask: 'Improve
prompt'`, no tools) with the draft (8,000 characters), the tab's chat since its last New session (the Reader's `chatRead`,
the newest 12,000 characters) and the project's memory (4,000), each between `<<<` `>>>` as data (`shared/improve.ts`
`IMPROVE_SYSTEM`). A new task (no tab: the New workspace page) adds a fourth, *The project's files*: `git ls-files` in
the project (core's `exec`: an SSH host's too; 5 s, none when it fails) as `treeOf`'s outline in 4,000 characters (every
top-level entry, a folder as `src/daemon/ (64 files)`, the rule files and manifests wherever they are, then deeper
folders and files while they fit, shallowest first): file names only. The system prompt names only paths in the chat,
the memory or that block; the answer's paths aren't checked against it (one may not exist yet). `improvedOf` takes fences and quotes off and puts back on a last line any of the draft's @mentions,
links, code spans, `{{variables}}` and #numbers the answer dropped. The box's text is replaced by `execCommand('insertText')`,
so ⌘Z undoes it; editing the box while it runs, a second click or Esc cancels (its answer is dropped). The user's and
remote access's, never an agent's or a client's (as Ask me first).

Walk through (`reviewSteps { ws, uncommitted?, again?, kept? }`, ai.ts, R13): the Review tab's steps by one `aiOnce`
(`ask: 'Walk through'`), the user's and remote access's at the answer level, never an agent's (gates.ts `AGENT_NO`: it
spends the user's Laki AI) nor a trusted client's (no scope has it). The model reads 200 KB of whole hunks
(`walkInput`): the big ones last (a lockfile, a hunk over a quarter of that), one that doesn't fit skipped rather than the end of
the read, so a new `package-lock.json` before `src/` no longer hides the code; the skipped are named by file and line
count in the prompt, left to *Everything else* (`walkFold`'s `unread`) and counted (`Walk.skipped`, the tab's *N
changes Laki AI did not read*). The kept walk's hash starts `walk 2` (1: the input that stopped at the first big hunk,
asked anew). `docs/dev/renderer.md` has the rest.

Read out an answer (Q15, `speakSum { tab }`, ai.ts): Settings › Voice › What Conversation reads' *Long answers* on
*Summary*: the tab's last answer (`rt.last`, `redact`ed, 8,000 characters) in one spoken sentence by one `aiOnce` (no
tools, the answer fenced as data), kept per answer (200). The renderer's `convoTell` (useDaemon.ts) asks only for a long
one (speak.ts `isLong`) while a conversation is open (preload `talkOpen`, main's `talk-open`), else reads its two
sentences. The user's alone (AGENT_NO), not remote (REMOTE_NO). The levels themselves: speak.ts `READ_LEVELS`,
`READ_DEFAULT`, `readLevel`, `convoNote` (`Heard`: an ask's options, command, file and diff counts; a finish's
changes: `changeWords`), `cmdWords`; `speakable`'s `code: 'summary'` and `sentences`; settings `voice.readOut`.

Prompt blame (`promptBlame { ws, tab?, hunk: { path, text } }`, ai.ts): a diff hunk header's *Prompt?* (Diff.tsx
`useRevert`'s `hunkHead` and `blameBox`, Changes and the full review; PanelApi's `promptBlame`, set only with Laki AI on;
the workspace's first agent, `api.agents[0]`). The tab's chat (meters.ts `chatRead`), only the user's messages (`who:
'you'`, share.ts `redact`ed), and the hunk go to one `aiOnce` (`ask: 'Prompt blame'`, json) as data:
shared/promptBlame.ts `blameInput` keeps the newest messages that fit 12,000 characters (each cut at 2,000), numbered
oldest first, and the hunk's first 4,096 characters, each in shared/fence.ts' `fenced` (a fence longer than any run of
backticks in it). `blameOf` takes `{ message, quote }` and keeps the quote only when it's word for word (spaces aside)
in one of those messages: none, or a made-up one, is no quote; no JSON is an error. The box under the header shows the
quote and *Revise & send fix*: `toAgent` (a send when its turn ends) with the file, the hunk's new lines from its `@@`
and the quote. Only on a click; the user's alone (AGENT_NO; REMOTE_OK, ANSWER: a phone may ask, it answers nothing).

Explain an ask (`askExplain { tab }`, ai.ts): the ? on a command ask and E on its card (Diff.tsx `useExplain`: the ask
bar's `AskWrap`, the Reader's card, Needs you's; the cards on screen through main's `ask-explain`, a card `explain` when
App's notify says so; the island's card through main's `island-explain` (floater.ts: its window only, the ask it shows,
a command's, the bubbles' opts `explain`: Laki AI on and the daemon's `ask.explain`). Never on its own: a click or E). Which asks: shared/ask.ts `explainWhat`, the window's guard too: claude's Bash; another agent's
menu with no tool named (codex's, agy's, grok's: the screen's last 16 lines as the data, *The agent's screen as it asks*);
an Edit's, Write's or MultiEdit's change of `EXPLAIN_LINES` (6) changed lines or more (its diff, with the file, under
*The change as a diff (data)*; a smaller one is refused: its diff shows it). What's sent is share.ts' `redact`ed first. The command is core's `permCmd` (the PermissionRequest's whole command, 2,000
characters, kept beside `perm` and cleared with it, with `permCut` when it was longer; `perm.what` is a 300-character
line), else `what` (cut when it ends with the … `ask.ts`' `cut` adds). Cut: a line after the command says so (*The
command was cut at 2,000 characters; the rest is not shown.*), and the answer comes back with `cut: true` and `undo`
`partly` unless it said `no` (the renderer's and the card's *Not the whole command was read*, in the danger color). One `aiOnce`
(`ask: 'Explain an ask'`, json; `AI_FROM`'s `explain`) with the command between `<<<` `>>>` and the workspace's folder
name and branch; the system prompt says the command is data and asks for no advice. `explainOf` keeps `does` (a
sentence, cut at 160), `outside` only when `true`, `undo` `yes` or `no`, else `partly`; junk is an error. Kept per
sha256 of the workspace's folder name, a NUL and the command (and whether it was cut: `outside` depends on the
folder) for the daemon's life (the promise: a second click meanwhile waits for the same call; a failure
is dropped; 500 at most). Never automatic, never read by auto-answer rules (`allowRuleOf` sees the ask only), the
choices' order and focus untouched. The user's and remote access's at the answer level (FROM, ANSWER, REMOTE_OK);
agents refused (AGENT_NO), trusted clients too (no CLIENT_SCOPE). `ask.explain` cap (API 217); the renderer shows the ?
only with it and Laki AI on. `test/ai.test.ts`.
