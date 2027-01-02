# Laki AI, Specs & Brainstorms, Notes: how they work

Split by topic, word for word: read the file for the part you change, and keep it up to date with the change.

- [Laki AI](ai-and-notes/laki-ai.md): `daemon/ai.ts` (`settings.ai`, `AiSettings`;
- [Specs & Brainstorms](ai-and-notes/specs-brainstorms.md): On unless `settings.specs` is false (`shared/types.ts` `specsOn`, Settings › General › *Pages*;
- [Brief (Labs)](ai-and-notes/brief.md): `settings.briefs`, `daemon/briefs.ts`, `briefs.tsx`, `Brief.tsx`: a page sent to an agent, kept in the workspace's storage folder;
- [Bots (Labs)](ai-and-notes/bots.md): `settings.bots` with Laki AI on, `daemon/bots.ts`, `Bots.tsx`: named assistants, each a Laki AI chat of its own (`bot:<id>`) kept to its projects;
- [Bots: the vault, its own tools, the CLI, follows](ai-and-notes/bots-vault-and-tools.md): `botVault.ts`, `botTools.ts`, where `botHttp` goes, `laki bot`, `botFollow.ts`
- [A bot's Settings](ai-and-notes/bot-settings.md): its parts, cards and fields (U130)
- [Bots, later additions](ai-and-notes/bots-more.md): R11 on: fresh chats, done held, Workspaces at once, Pause all, side threads, memory's trail, teams, suggestions, pages (X18) and what came after
- [Bots: waits and results](ai-and-notes/bots-waits.md): several ends in one wake (A42, A116), a worker's result by a schema (A118), a check-in's deadline (A346), a question that answers itself (A184, A347)
- [Bots, what they run on](ai-and-notes/bots-running.md): fallbacks at a plan's limit, what a CLI session hears of its chat (A133), levels and the sandbox, background commands (A136)
- [Bots, what waits](ai-and-notes/bots-held.md): a Never ask bot's card kept for the Inbox (A130), a task past its bot's spend a day or plan (A131).
- [Rooms (X11)](ai-and-notes/rooms.md): `botRooms.ts`, `shared/roomRoute.ts`: a bot group's shared chat, routed
  without AI (@Name, @everyone, topics, a fallback); hand-ons held to BOT_SENDS and BOT_HOPS
- [Notes](ai-and-notes/notes.md): On unless `settings.notes` is false (Settings › General › *Pages*;
- [Your endpoint](ai-and-notes/your-endpoint.md): Settings › AI › Runs with:
- Evals (`scripts/ai-evals.ts`, `npm run eval:ai`): each ask of `scripts/ai-evals.json` sent to a demo world's daemon
  (`--many`: 40 workspaces, `LAKI_DEMO_MANY`) through a key-adding proxy; `judge` wants its first tool (after lookups)
  and `args`, and E18's optional `answer` (words in the model's own reply, any case), `turns` (tool calls in all, at
  most) and `never` (tools it mustn't call); `tool: []` is judged by those alone. Two asks name a task and a branch the script adds
  to the demo world (*Nightly tests*, off; `release/2.0`). test/ai-evals-judge.test.ts
- [Keys in the Keychain (`keychain.ts`)](ai-and-notes/keys-in-the-keychain.md): `keyRead(name, path)` and `keyWrite(name, path, key)` keep Laki AI's two keys (`openrouter`, `endpoint`):

A76: a running or ended batch's `steps` in the view (`status`, `why`, `workspaceId`) open under its row (BotTabs.tsx `BatchSteps`): `botBatchRead { id, batch, step }` reads one's result from `<botDir>/batches/<id>` alone (`O_NOFOLLOW`, 256 KB), `botBatchRetry`'s `step` tries that failed one again, the others left as they are.
M34: over remote access a batch is cancelled at Answer only, started, changed and tried again at Full access; `allow` (files past its plan) is the Mac's alone (rpcGates.ts `remoteNo`). A phone reads its result in place (`botBatchRead` of its reduce).
A81: a batch step with a model and no profile goes to a profile whose agent lists it (botBatch.ts `runners`: `agentModels`, an exact id first, claude's full names its own), none: `botPlan` refuses, naming the model; an effort its agent doesn't take is refused too (`modelCheck`).
A100: a Fresh chat's summary is a memory line with `chat` (`MEMORY_CHATS` 3, the oldest goes; out of `MEMORY_MAX` and of
Tidy memory; *Earlier chats* in the Memory tab); `memoryChats` marks those saved before it, the extra ones to the trash.
A105: a suggestion's source (`BotSuggestion.from`, fenced on Start when `fromOutside`) is the turn of the chat that made it (`botChat`); unknown
with several at work: as from outside.
A97: a check-in (`BotWakeAt`), a batch (`BotBatch`) and a workflow run (`FlowRun.fromBot`) keep the bot's `thread` they were ordered in (`botThreadOf(turnChat(…))`; `flowStart`'s is main.ts' own word, `fromChat`): their lines, cards and ends go there (`chatFor`, `botReport`'s thread), to the main chat once it's closed; a waiting task's three-day line to its first workspace's thread. A batch's card in a thread: a line in the main chat too (`cardNow`); `cardDone` closes it.
A91: a batch step whose turn ended on an API error Laki sends continue after (`turnEnds`' `again`) keeps running (`goesOnBy`, `goesOnWhy`), cleared as its tab's next turn starts; none a minute past that continue: failed with that error (`goesOnLate`, the sweep). A second error in a row comes with no `again`: failed at once.
R98: a bot batch step tried again (botBatch.ts `retryReset`) starts clean: its last try's time-limit pauses (`paused`, `limitAt`) and its typed-again mark (`began`) go with its workspace and times, so its limit counts from its new start and a restart types its prompt again; its plan, schema, preset, model and effort stay.

R102: a bot's wake-up that fails goes by each event's own tries (bots.ts `retrySplit`): one at its last is lost (evLost's line), the rest are tried again, each at its own next wait; a fresh event batched with an old one no longer inherits its spent tries. The wake-up's chat says its failure only when none of its events is tried again.

U94: another bot's answer that comes after the wait goes back to the thread that asked (botWork.ts botMessage keeps the sender's thread, also on `sender.thread` for the kept asks and in a bot-made card's act; bots.ts `botReport(…, thread)` puts it on the event, wokenChat picks that chat). A thread closed or removed by then: the main chat, the line naming it.

W54: a workspace of yours given to a bot (`botKeepWs`, `botKeepOff`; `Workspace.keptBy`): shared/botLive.ts `followOf` (`keptBy`, else `fromBot`) is what a workspace is followed by, read by bots.ts' events, wakes and limits, `botHeard`, `botQuiet`, `botsCatchUp`, phone.ts' mute and files.ts' diff scan; every right (merge, ship, archive, answer its agents, wsUpdate) reads `fromBot` alone, so there each is a card or refused. The line it gets (`Ev.gave`, no workspace's wake) says where it stands and the user's note; a second give replaces one not read yet. Refused: another live bot follows it, outside its Projects, off, archived, hidden by Recording mode. The bot removed: its `keptBy` goes too. Tested in test/bot-follow.test.ts and test/bot-powers.test.ts.

R390: whose its agents' spend is: `spenderOf` (botLive.ts), the bot it was given to (by you or by another bot), else the one that started it, followed or not (an unfollowed or a batch's agent goes on, so its bot's cap still holds it). `botTick` stops by it and lets go (`wsLift`) what another bot's cap held once it's another's or yours. In the ledger a chat has one bot: as its next answer comes to a new one, `botMove` puts what it spent till then in an entry of its own (`<chat>~<bot>`, no keys), so earlier days stay whose they were; `usage:check` adds those to their chat. The 10 minutes' cap leaves an unfollowed one out, as before. Tested in test/cap-hold.test.ts.
