// Who may call what, as data (no imports: tests read these tables; main.ts checks them against api as the daemon loads):
// GATES, a row per method of api, and the sets each gate reads made from it; the settings an agent or a phone may change.

// what moves Laki's clock (tests do): a far-off now would run every tidy and timer at once
const TICKS = 'testReset prScans gitTidyTick hookTick memoryTick reminderTick storageTidy secretsTidy stateCopyTick phoneTick aiTick sleepTick spareTick archiveIdleTick longTurnTick watchLimits scheduleTick eventTick pendingTick remoteTick archivedTidy shareTick tunnelTick widgetTick factsTick widgetTrashTidy flowTrashTidy wsTrashTidy saveBurst flowTick'.split(' ')
const TICK = "move Laki's clock (its timers and tidies run on their own)"

// GATES: every method of api, one row each, and who may call it. main.ts throws as it loads on a method with no row, a
// row that is no method, or a who, agent or remote outside its field's (it then lands in none of that gate's sets), so a
// new method is placed on purpose, never allowed because nobody listed it; a read, telegram or client outside its
// field's is left out (a refusal), and the typecheck holds a client's ws. The sets each gate reads are made from it
// - who (S5, M5): whose call it is. from: the daemon fills in its from ({ ws, tab }: main.ts whoCalls, by the caller's
//   process), never one the caller typed; caller: the same, as caller; open: anyone's, as it is (reads of the view and
//   of a workspace's own facts, a connection's own view and size, the hook: hookWho's)
// - agent (M5, S5): an agent's call. ok: as it is (reads, its own work; a handler's own checks still hold: an ask in the
//   app, a cross-workspace ask, by: 'agent'); own: agentNo's and boxNo's own branches decide (its own tab, its own
//   workspace, some params only); { no }: the user's alone, with why (main.ts agentNo: "an agent can't …: it's the
//   user's (ask them)"). own and no need who from or caller: an agent that left its from out would pass as the user
// - remote (M4, D7): remote access's page (a phone). answer: at the answer level too (reading, answering, a message to an
//   agent tab, Laki AI, a new agent, a workspace's name and color, timers and reminders), main.ts' ANSWER checking what
//   some say; full: at Full only, where main.ts remoteNo still refuses some by what they say (widgetSet's on, a
//   settingsSet of REMOTE_KEYS, a share with no end, a project's scripts and auto-answer rules); no: never, what
//   outlives its session or opens Laki wider (its own set-up and devices, secrets and keys, accounts, webhooks,
//   extensions' files, what runs outside a workspace: a clone, the CLI's install, apps' windows; the clock)
// - read (D9): changes nothing, so left out of remote access's activity log and an agent's (agentLog.ts); answer only
// - telegram (P3, telegram.ts tgHooks: main.ts' gate): what a message from the paired chat may make Laki do, at the
//   level it needs; none: refused. At control: a new workspace, one tab's Stop (stopAll with its tab: never every turn)
//   and a green PR's merge (prAct's merge only, asked twice in the chat). Never: Ship, archive or delete, settings,
//   secrets, terminals and commands, remote access, anything behind Touch ID (test/telegram.test.ts)
// - client (T1, clients.ts): a trusted client's (an app outside Laki with a token of its own). scope read: always; one
//   of CLIENT_SCOPES: with that scope; none: never, whatever its scopes (settings, profiles, secrets, schedules,
//   extensions, answers to asks, remote access, other clients; never an agent's no: test/client-gates.test.ts). ws: the
//   parameter its handler reads for its workspace, so --projects and Recording mode check the one acted on (a ws beside
//   an id is no decoy); null: it names none. main.ts clientNo also checks what a call says (an agent, not a command)
export const CLIENT_SCOPES = ['create', 'send', 'cmd', 'yolo', 'remove', 'ship', 'bot', 'botAnswer'] as const // yolo: a mode that never asks, no method of its own
export type Gate = {
  who: 'from' | 'caller' | 'open'
  agent: 'ok' | 'own' | { no: string }
  remote: 'answer' | 'full' | 'no'
  read?: true
  telegram?: 'answer' | 'control'
  client?: { scope: 'read' | (typeof CLIENT_SCOPES)[number]; ws: 'id' | 'ws' | 'target' | 'project' | 'tab' | null }
}
const TICK_GATE: Gate = { who: 'from', agent: { no: TICK }, remote: 'no' }
export const GATES: Record<string, Gate> = {
  ...Object.fromEntries(TICKS.map(k => [k, TICK_GATE])), // first: a row of its own below wins
  accountAdd: { who: 'from', agent: { no: "add or sign in to one of the user's accounts" }, remote: 'no' },
  accountLogin: { who: 'from', agent: { no: "add or sign in to one of the user's accounts" }, remote: 'no' },
  accountToken: { who: 'from', agent: { no: "set a claude account's sign-in token (the user's)" }, remote: 'no' },
  accountTokenTest: { who: 'from', agent: { no: "test a claude account's sign-in (it asks claude on the user's plan)" }, remote: 'no' },
  accountRm: { who: 'from', agent: { no: "remove one of the user's accounts (its sign-in goes with it)" }, remote: 'no' },
  accountSet: { who: 'from', agent: { no: "rename one of the user's accounts" }, remote: 'no' },
  accounts: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  agentCalls: { who: 'from', agent: { no: "read what agents call through Laki (the user's)" }, remote: 'answer', read: true },
  agentCommands: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  agentContext: { who: 'from', agent: { no: "read what an agent sees (the user's rule files and MCP servers)" }, remote: 'no' },
  agentContextOpen: { who: 'from', agent: { no: 'open a rule file in the editor' }, remote: 'no' },
  skillCompare: { who: 'from', agent: { no: "read what an agent sees (the user's skills)" }, remote: 'no' }, // F296
  agentLog: { who: 'from', agent: { no: "read what agents did through Laki (the user's to look back at)" }, remote: 'answer', read: true },
  agentModels: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  agentUpdate: { who: 'from', agent: { no: "update an agent's CLI (the user does, in Settings › Agents & profiles)" }, remote: 'no' },
  agentVersions: { who: 'open', agent: 'ok', remote: 'answer' },
  aiAnswer: { who: 'from', agent: { no: "answer Laki AI's questions" }, remote: 'answer' },
  aiAsk: { who: 'from', agent: 'own', remote: 'answer' },
  aiChatRm: { who: 'from', agent: { no: "open, delete or change the user's Laki AI chats" }, remote: 'full' },
  aiEarlier: { who: 'from', agent: { no: "read the user's Laki AI chats" }, remote: 'answer', read: true },
  aiChats: { who: 'from', agent: { no: "open, delete or change the user's Laki AI chats" }, remote: 'answer', read: true },
  aiContinue: { who: 'from', agent: { no: "open, delete or change the user's Laki AI chats" }, remote: 'answer' },
  aiCredits: { who: 'from', agent: { no: "read Laki AI's OpenRouter credits and spend (the user's)" }, remote: 'answer', read: true },
  aiEndpointKey: { who: 'from', agent: { no: "set Laki AI's endpoint key" }, remote: 'no' },
  aiEndpointTest: { who: 'from', agent: { no: "call Laki AI's endpoint with the user's key" }, remote: 'no' },
  aiBackends: { who: 'from', agent: { no: "list Laki AI's backends (the user's Settings)" }, remote: 'no' },
  aiBackendTest: { who: 'from', agent: { no: "ask a backend with the user's plan or key" }, remote: 'no' },
  aiHelp: { who: 'open', agent: 'ok', remote: 'full' },
  aiImage: { who: 'from', agent: { no: "read a picture from the user's Laki AI chats" }, remote: 'answer', read: true },
  aiMedia: { who: 'from', agent: { no: "read a picture or video from the user's Laki AI and bot chats" }, remote: 'answer', read: true },
  aiKey: { who: 'from', agent: { no: "read or set Laki AI's key" }, remote: 'no' },
  botToken: { who: 'from', agent: { no: "set a bot's claude sign-in token (the user's)" }, remote: 'no' },
  aiNew: { who: 'from', agent: 'ok', remote: 'answer' },
  aiOpen: { who: 'from', agent: { no: "open, delete or change the user's Laki AI chats" }, remote: 'answer' },
  // Laki AI's and a bot's merge, ship and relay (ai.ts): only while its chat's turn works (asking), never an agent's; what
  // they do goes through the turn's own rpc (prAct, ship, send: their gates, the phone's, Telegram's level)
  aiMerge: { who: 'from', agent: { no: 'merge through Laki AI (merge it yourself as the user allows: laki ship, gh)' }, remote: 'answer', telegram: 'control' },
  aiOpenApp: { who: 'from', agent: 'ok', remote: 'no' }, // remote no: an app opened
  aiPermission: { who: 'open', agent: 'ok', remote: 'full' },
  aiQuestion: { who: 'open', agent: 'ok', remote: 'full', telegram: 'answer' },
  aiRelay: { who: 'from', agent: { no: "the user's words as theirs (Laki AI's): send your own" }, remote: 'answer', telegram: 'control' },
  aiShip: { who: 'from', agent: { no: 'ship through Laki AI (laki ship is yours)' }, remote: 'answer' }, // telegram: Laki AI's laki_ask, a plain question only (never one Laki acts on, on Yes)
  aiShot: { who: 'from', agent: 'ok', remote: 'no' }, // remote no: an app's window
  aiState: { who: 'from', agent: 'ok', remote: 'answer', read: true },
  aiStop: { who: 'from', agent: 'ok', remote: 'answer' },
  aiUnqueue: { who: 'from', agent: { no: "open, delete or change the user's Laki AI chats" }, remote: 'answer' },
  aiRewind: { who: 'from', agent: { no: "open, delete or change the user's Laki AI chats" }, remote: 'full' }, // U19: a phone at answer only can't cut a chat
  alertAnswer: { who: 'from', agent: { no: "answer the user's alert (they pick on its card)" }, remote: 'answer' },
  alertShow: { who: 'from', agent: 'ok', remote: 'full' },
  popupShow: { who: 'from', agent: 'ok', remote: 'full' }, // A20: laki_popup (alerts.ts' rates, a bot's Alerts & popups)
  popupAnswer: { who: 'from', agent: { no: "answer the user's popup (they pick on it)" }, remote: 'answer' },
  phoneSend: { who: 'from', agent: 'ok', remote: 'no' }, // its own workspace's files, the user's own phone (phoneFile.ts; byUser, U61: never an agent's)
  toolPic: { who: 'from', agent: { no: "read a picture for the user's Reader" }, remote: 'answer', read: true }, // C11: a tool line's thumbnail
  popupFile: { who: 'from', agent: { no: "read what a popup shows (the user's window does)" }, remote: 'answer', read: true }, // F34
  showsRecent: { who: 'from', agent: { no: "list what was shown to the user" }, remote: 'answer', read: true }, // U60
  showAgain: { who: 'from', agent: { no: "open again what was shown to the user (laki_show shows it anew)" }, remote: 'answer', read: true },
  answer: { who: 'from', agent: { no: "answer an agent's question" }, remote: 'answer', telegram: 'answer' },
  apps: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  laterAdd: { who: 'from', agent: { no: "send a message later (the user does, with ⌘L)" }, remote: 'answer' }, // later.ts; a phone's as a send's (main.ts ANSWER_SAYS)
  laterSet: { who: 'from', agent: { no: "change a message for later (the user's)" }, remote: 'answer' },
  laterRm: { who: 'from', agent: { no: "remove a message for later (the user's)" }, remote: 'answer' },
  archivedKeep: { who: 'from', agent: { no: "keep an archived workspace from being deleted (the user does, on Laki's notice)" }, remote: 'full' },
  csKeep: { who: 'from', agent: { no: "keep an archived codespace from being deleted (the user does, from Needs you)" }, remote: 'full' },
  artifactAllow: { who: 'from', agent: { no: "let a report's page load from another host (the user does, in the viewer)" }, remote: 'answer' }, // S18, answer: Allow for this report, from the phone's viewer (Always is settingsSet's, gated as it is)
  artifactHosts: { who: 'from', agent: { no: "read what a report's page loads (the user's viewer asks)" }, remote: 'answer' }, // S18, answer: the viewer's bar on the phone too
  artifactList: { who: 'from', agent: 'own', remote: 'answer', read: true },
  artMark: { who: 'from', agent: 'own', remote: 'answer' }, // F171: a file or link of its workspace important, or not
  botArtMark: { who: 'from', agent: { no: "mark a bot's artifacts (its own tool)" }, remote: 'answer' },
  artifactsFor: { who: 'from', agent: 'own', remote: 'answer', read: true }, // A24
  artifactRm: { who: 'from', agent: { no: "delete artifacts (the user does; a file of yours in your storage folder: rm it)" }, remote: 'full' }, // U190
  artifactBack: { who: 'from', agent: { no: 'put deleted artifacts back (the user does)' }, remote: 'full' },
  artifactRead: { who: 'from', agent: 'own', remote: 'answer', read: true }, // A24
  botKeep: { who: 'from', agent: { no: "keep a copy among a bot's artifacts (a bot's own)" }, remote: 'no' }, // A24
  askExplain: { who: 'from', agent: { no: "explain the user's ask (an agent spends no Laki AI on its own asks)" }, remote: 'answer' }, // answer: the ? on an ask's card, it reads, it answers nothing
  baseBranches: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  baseSync: { who: 'from', agent: { no: "move the user's base branch (the user does: New workspace's Sync)" }, remote: 'full' },
  bgGet: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  bgOutput: { who: 'from', agent: { no: "read a background task's output (laki screen reads what a tab shows)" }, remote: 'answer', read: true },
  bgSet: { who: 'from', agent: { no: "set the app's background picture (it could look like a dialog)" }, remote: 'full' },
  blame: { who: 'from', agent: 'own', remote: 'answer', read: true },
  branchCard: { who: 'from', agent: { no: "keep a workspace's branch change or switch back (the user's, on its card)" }, remote: 'no' },
  wsFollowup: { who: 'from', agent: { no: "move a workspace onto a fresh branch after its PR merged (the user's, on its card)" }, remote: 'no' },
  branches: { who: 'open', agent: 'ok', remote: 'answer', read: true, telegram: 'control' }, // telegram: a project's On branch (M36)
  // Bots (Labs; bots.ts): the user's alone, never an agent's, a trusted client's or Telegram's; a phone at the AI page's level
  botAdd: { who: 'from', agent: { no: "make a bot (Bots: the user's assistants)" }, remote: 'full' },
  botAllow: { who: 'from', agent: { no: "what a bot may do without asking (its own tool, laki_bot_allow)" }, remote: 'answer' },
  botArtifact: { who: 'from', agent: { no: "a bot's artifacts (its own tool)" }, remote: 'answer' },
  botInboxKeep: { who: 'from', agent: { no: "keep a file of a bot's inbox" }, remote: 'full' }, // A25
  botArtifactRm: { who: 'from', agent: { no: "delete a bot's artifact" }, remote: 'full' },
  botArtifacts: { who: 'from', agent: { no: "a bot's artifacts" }, remote: 'answer', read: true },
  botActs: { who: 'from', agent: { no: "a bot's activity" }, remote: 'answer', read: true },
  botTurns: { who: 'from', agent: { no: "a bot's turns" }, remote: 'answer', read: true }, // F45
  botTurn: { who: 'from', agent: { no: "a bot's turn" }, remote: 'answer', read: true },
  botCost: { who: 'from', agent: { no: "a bot's costs" }, remote: 'answer', read: true },
  botSpendBy: { who: 'from', agent: { no: "a bot's costs" }, remote: 'answer', read: true }, // A194
  botOwner: { who: 'from', agent: { no: 'what every bot knows of the user (Bots › About you)' }, remote: 'answer', read: true }, // A11: a bot has it in its prompt already
  botOwnerSet: { who: 'from', agent: { no: "write what every bot knows of the user (they do: Bots › About you; a bot asks them)" }, remote: 'full' },
  botOwnerKeep: { who: 'from', agent: { no: "move a bot's memory line to what every bot knows of the user (they do: its Memory's Keep it for every bot)" }, remote: 'full' },
  botsDigest: { who: 'from', agent: { no: "every bot's digest" }, remote: 'answer', read: true }, // U12: While you were away
  botChats: { who: 'from', agent: { no: "a bot's previous chats" }, remote: 'answer', read: true },
  botChatRm: { who: 'from', agent: { no: "delete a bot's previous chat" }, remote: 'full' },
  botExport: { who: 'from', agent: { no: "export one of the user's bots" }, remote: 'full' }, // K1: botKit.ts
  botImport: { who: 'from', agent: { no: "make a bot (Bots: the user's assistants)" }, remote: 'full' },
  botCopy: { who: 'from', agent: { no: "make a bot (Bots: the user's assistants)" }, remote: 'full' }, // K2
  botSearch: { who: 'from', agent: { no: "read a bot's chats" }, remote: 'answer', read: true }, // K8
  botFileAdd: { who: 'from', agent: { no: "add files to a bot's artifacts" }, remote: 'full' }, // L9: botKit.ts
  botDisk: { who: 'from', agent: { no: "a bot's folder on disk" }, remote: 'answer', read: true }, // L10
  botPage: { who: 'from', agent: { no: "a bot's page (the window's viewer)" }, remote: 'no' }, // X18: its key, the window's alone
  botArtifactRead: { who: 'from', agent: { no: "a bot's artifacts" }, remote: 'answer', read: true },
  botFileAct: { who: 'from', agent: { no: "delete or move a file in a bot's folder (the user's Yes)" }, remote: 'full' },
  botFiles: { who: 'from', agent: { no: "a bot's folders (its own tool)" }, remote: 'answer' },
  botMessage: { who: 'from', agent: { no: "message one of the user's bots" }, remote: 'answer' },
  botRead: { who: 'from', agent: { no: "a bot's folders (its own tool)" }, remote: 'answer', read: true },
  botRoutine: { who: 'from', agent: { no: "a bot's routines (its own tool)" }, remote: 'answer' },
  botNew: { who: 'from', agent: { no: "make a bot (a bot's own tool: a card the user answers)" }, remote: 'answer' },
  botShell: { who: 'from', agent: { no: "a bot's shell (its own tool, laki_bot_run)" }, remote: 'answer' },
  botProcStop: { who: 'from', agent: { no: "stop a bot's command (the user's Stop in its Activity)" }, remote: 'answer' },
  preShip: { who: 'from', agent: { no: "run Ship's Quick check (the user's, in the Ship sheet)" }, remote: 'no' }, // X31
  botToolTest: { who: 'from', agent: { no: "start a bot's tool (the user's Test in its Settings)" }, remote: 'no' },
  botProcOut: { who: 'from', agent: { no: "read a bot's command's output (the user's Log in its Activity)" }, remote: 'no' },
  botVault: { who: 'from', agent: { no: "a bot's vault (its names; its own tool, laki_bot_vault)" }, remote: 'answer', read: true },
  botVaultLog: { who: 'from', agent: { no: "read what a bot's secrets were sent to (Laki's window alone)" }, remote: 'no' }, // S112
  botVaultSet: { who: 'from', agent: { no: "write a bot's vault (the user does, in Laki's window)" }, remote: 'no' },
  leftoverRm: { who: 'from', agent: { no: 'remove a leftover row: the user does' }, remote: 'no' }, // U168
  leftoverBack: { who: 'from', agent: { no: 'bring a leftover row back: the user does' }, remote: 'no' },
  botVaultRm: { who: 'from', agent: { no: "change a bot's vault (the user does, in Laki's window)" }, remote: 'no' },
  botVaultAsk: { who: 'from', agent: { no: "a bot's vault card (its own tool, laki_bot_vault_ask)" }, remote: 'answer' },
  botHttp: { who: 'from', agent: { no: "a bot's request with its vault (its own tool, laki_bot_http)" }, remote: 'answer' },
  botFocus: { who: 'from', agent: { no: "what a bot's chat works on (its own tool, laki_bot_focus)" }, remote: 'answer' }, // A107
  botTasks: { who: 'from', agent: { no: "a bot's tasks (its own tool)" }, remote: 'answer' },
  botAgentAnswer: { who: 'from', agent: { no: "a bot's answer to its agent (its own tool)" }, remote: 'no' }, // A67
  botAskWait: { who: 'from', agent: { no: "hold a bot's question open (the user does: Wait for me)" }, remote: 'answer', telegram: 'answer' }, // A184
  botHeldDrop: { who: 'from', agent: { no: "cancel what waits for a bot (its Tasks: the user's)" }, remote: 'full' }, // A131
  botSuggest: { who: 'from', agent: { no: "a bot's suggestion (its own tool)" }, remote: 'answer' }, // A9
  botSuggestion: { who: 'from', agent: { no: "start or dismiss a bot's suggestion (the user's)" }, remote: 'full' },
  botTidyAnswer: { who: 'from', agent: { no: "answer a bot's Tidy memory plan (its memory: the user's to approve)" }, remote: 'full' }, // W5
  botTell: { who: 'from', agent: 'ok', remote: 'no' }, // laki_tell_bot: an agent tells its workspace's bot (its own tab's, by from)
  botWake: { who: 'from', agent: { no: "a bot's check-ins (its own tool)" }, remote: 'answer' },
  botWorkspaces: { who: 'from', agent: { no: "a bot's workspaces (its own tool)" }, remote: 'answer', read: true },
  botTextHistory: { who: 'from', agent: { no: "read a bot's rules as they were (the user does, in its Settings)" }, remote: 'full' }, // A337
  botFileUndo: { who: 'from', agent: { no: "undo a bot's write (the user does, from its Activity)" }, remote: 'full' }, // A93
  botWrite: { who: 'from', agent: { no: "a bot's folders (its own tool)" }, remote: 'answer' },
  botPlan: { who: 'from', agent: { no: "plan a bot's batch (a bot's own)" }, remote: 'no' },
  botBatchStart: { who: 'from', agent: { no: "run a bot's batch" }, remote: 'full' }, // M34
  botBatchCancel: { who: 'from', agent: { no: "cancel a bot's batch" }, remote: 'answer' }, // M34: stopping it, from any paired phone
  botBatchStep: { who: 'from', agent: { no: "change a bot's batch" }, remote: 'full' }, // A19: a step's profile, model and effort, the user's
  botBatchRead: { who: 'from', agent: { no: "read a bot's batch" }, remote: 'answer', read: true }, // A76
  botBatchRetry: { who: 'from', agent: { no: "retry a bot's batch" }, remote: 'full' }, // M34: allow the Mac's alone (rpcGates.ts remoteNo). M42, on purpose: a held batch's push has Retry and Reduce at Answer too (a plan you ran, its own steps again), by botBatch.ts phoneDo, not by this call
  botAnswer: { who: 'from', agent: 'own', remote: 'no', client: { scope: 'botAnswer', ws: null } }, // X12: a trusted client's answer to a bot's plain question (the user's are aiAnswer); never an agent's (agentNo)
  botAsk: { who: 'from', agent: 'ok', remote: 'answer', client: { scope: 'bot', ws: null } }, // an agent's: its workspace's request, never the user's word (main.ts)
  botFollow: { who: 'from', agent: { no: "change what one of the user's bots follows" }, remote: 'full' },
  botKeepWs: { who: 'from', agent: { no: 'give a workspace to a bot' }, remote: 'full' }, // W54
  botKeepOff: { who: 'from', agent: { no: 'take a workspace back from a bot' }, remote: 'full' },
  botKeepWaiting: { who: 'from', agent: { no: "answer for the user on a bot's silent turn" }, remote: 'answer' }, // A134
  botShowNow: { who: 'from', agent: { no: "wake one of the user's bots" }, remote: 'full' },
  botRemember: { who: 'from', agent: { no: "a bot's memory (its own tool, laki_bot_remember)" }, remote: 'answer' }, // a bot's ask's own tool: its chat's rpc, yours or the phone's
  botRm: { who: 'from', agent: { no: "delete one of the user's bots" }, remote: 'full' },
  botRestore: { who: 'from', agent: { no: "bring back one of the user's bots" }, remote: 'full' }, // A191
  botTrashList: { who: 'from', agent: { no: "list the user's deleted bots" }, remote: 'full' },
  botSet: { who: 'from', agent: { no: "change one of the user's bots" }, remote: 'full' },
  botsPause: { who: 'from', agent: { no: 'pause or resume every bot' }, remote: 'answer' }, // R15: a phone may stop them too
  botStop: { who: 'from', agent: { no: "stop one of the user's bots" }, remote: 'answer' },
  botTeam: { who: 'from', agent: { no: 'make a bot' }, remote: 'full' }, // F12: Start from a team
  botSlash: { who: 'from', agent: { no: "run a command in the chat of one of the user's bots" }, remote: 'full' }, // F75
  botTask: { who: 'from', agent: { no: "change the tasks of one of the user's bots" }, remote: 'full' }, // F74
  botCheckIn: { who: 'from', agent: { no: "set or run a bot's check-in (the user does; a bot its own: laki_bot_wake)" }, remote: 'full' }, // A344
  botTaskStuck: { who: 'from', agent: { no: "answer for a bot's task that waits too long (the user does)" }, remote: 'full' }, // A196
  botTaskGive: { who: 'from', agent: { no: "give away one of the user's bots' tasks" }, remote: 'full' }, // F11
  botMemoryRestore: { who: 'from', agent: { no: "restore a line of one of the user's bots' memory" }, remote: 'full' }, // F10
  botRouteMove: { who: 'from', agent: { no: "move the user's message to another of a bot's threads" }, remote: 'full' }, // A26
  botThread: { who: 'from', agent: { no: "open or change a thread of one of the user's bots" }, remote: 'full' }, // F9
  browse: { who: 'open', agent: 'ok', remote: 'full' },
  browseDone: { who: 'open', agent: 'ok', remote: 'full' },
  browserLend: { who: 'caller', agent: { no: "lend the user's signed-in Browsers tab (they do, on its page)" }, remote: 'no' }, // main's, as you lend or take back
  browserFlowSave: { who: 'from', agent: { no: "save a browser flow (the user's Record in Take over)" }, remote: 'full' }, // A7
  browserImport: { who: 'from', agent: 'ok', remote: 'no' }, // #2: the app's window asks you first, naming an agent's workspace
  browserGateLog: { who: 'from', agent: { no: "read the agent browser's decisions (the user's, in Settings)" }, remote: 'no' },
  canvasComments: { who: 'from', agent: 'own', remote: 'answer', read: true }, // F48
  canvasPins: { who: 'from', agent: { no: "the user's comments on the canvas" }, remote: 'full' },
  canvasExport: { who: 'from', agent: 'own', remote: 'full' },
  canvasKeep: { who: 'from', agent: 'own', remote: 'full' },
  canvasMove: { who: 'from', agent: 'own', remote: 'full' },
  canvasPut: { who: 'from', agent: 'own', remote: 'full' },
  canvasRead: { who: 'from', agent: 'own', remote: 'answer', read: true },
  canvasRm: { who: 'from', agent: 'own', remote: 'full' },
  canvasShot: { who: 'from', agent: 'own', remote: 'no' },
  chatImport: { who: 'from', agent: { no: "open the user's chats as tabs (the user does, from the project's menu)" }, remote: 'full' },
  chatList: { who: 'from', agent: { no: "list the user's chats outside Laki" }, remote: 'answer', read: true },
  chatRead: { who: 'from', agent: { no: "read a tab's chat (laki screen reads what it shows)" }, remote: 'answer', read: true, telegram: 'answer' }, // telegram: a workspace card's last reply (and /find's Show more)
  chatStep: { who: 'from', agent: { no: "read a tab's chat (laki screen reads what it shows)" }, remote: 'answer', read: true },
  chatSearch: { who: 'from', agent: { no: "search the user's chats (laki screen reads what one tab shows)" }, remote: 'answer', read: true, telegram: 'answer' }, // telegram: /find
  omniSearch: { who: 'from', agent: { no: "search the user's chats, notes, specs and every workspace's diff" }, remote: 'answer', read: true },
  checkAgain: { who: 'from', agent: { no: 'run the Done check (its scripts run as the user)' }, remote: 'full' },
  secondOpinion: { who: 'from', agent: { no: "ask another agent to review a workspace's diff (the user does: the Review tab, the Reader)" }, remote: 'full' },
  opinionLast: { who: 'from', agent: { no: "read a workspace's last Second opinion (the user's: the Review tab, the Reader)" }, remote: 'full' },
  tryStronger: { who: 'from', agent: { no: 'give its own failed check to a stronger model (the user does)' }, remote: 'full' }, // A231
  checkOne: { who: 'from', agent: { no: "run a check's test (it runs as the user)" }, remote: 'full' }, // F122
  testProve: { who: 'from', agent: { no: "run a branch's tests on the code before it (they run as the user)" }, remote: 'full' }, // F112
  checkStop: { who: 'from', agent: { no: 'stop the Done check' }, remote: 'full' },
  cliInstall: { who: 'from', agent: { no: 'install the laki command on PATH (the user does, in Settings › General)' }, remote: 'no' },
  cliRemove: { who: 'from', agent: { no: 'remove the laki command from PATH' }, remote: 'no' },
  doctorFix: { who: 'from', agent: { no: "repair Laki's install: its skills, its command, worktree links (the user does: laki doctor --fix)" }, remote: 'no' },
  cliState: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  clientAdd: { who: 'from', agent: { no: 'add a trusted client (an app outside Laki with a token of its own)' }, remote: 'no' },
  clientAnswer: { who: 'from', agent: { no: 'allow a trusted client' }, remote: 'no' },
  clientList: { who: 'from', agent: { no: 'list trusted clients' }, remote: 'no' },
  clientLog: { who: 'from', agent: { no: 'read what a trusted client did' }, remote: 'no' },
  clientRm: { who: 'from', agent: { no: 'revoke a trusted client' }, remote: 'no' },
  clientRotate: { who: 'from', agent: { no: "rotate a trusted client's token or change its scopes" }, remote: 'no' },
  clientWho: { who: 'open', agent: 'ok', remote: 'no', client: { scope: 'read', ws: null } },
  cloudflared: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  commitDiff: { who: 'from', agent: 'own', remote: 'answer', read: true },
  commits: { who: 'from', agent: 'own', remote: 'answer', read: true },
  contextExcise: { who: 'from', agent: { no: "fork a chat with its tool outputs cut (the user does, in Info's Where it went)" }, remote: 'full' },
  csMachines: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  dataBackup: { who: 'from', agent: { no: "back up the user's data (the user does: laki backup, Settings › General)" }, remote: 'no' },
  stateRescue: { who: 'from', agent: { no: "put back or discard what Laki couldn't save (the user does, in its window)" }, remote: 'no' }, // R6
  restoreDrop: { who: 'from', agent: { no: "give up the user's restore" }, remote: 'no' },
  workRestore: { who: 'from', agent: { no: "bring the user's backed up work back" }, remote: 'no' }, // R189
  workStart: { who: 'from', agent: { no: "bring the user's backed up work back" }, remote: 'no' },
  beforeCopies: { who: 'from', agent: { no: "read the user's data copies (theirs)" }, remote: 'no' }, // R188
  beforeMissed: { who: 'from', agent: { no: "read the user's data copies (theirs)" }, remote: 'no' }, // R364
  dataRestore: { who: 'from', agent: { no: "restore the user's data from a backup (the user does: laki restore, Settings › General)" }, remote: 'no' },
  syncStatus: { who: 'from', agent: { no: "sync the user's settings with a git repo (the user does: laki sync, Settings › General › Sync)" }, remote: 'no' },
  syncSetup: { who: 'from', agent: { no: "sync the user's settings with a git repo (the user does: laki sync, Settings › General › Sync)" }, remote: 'no' },
  syncRun: { who: 'from', agent: { no: "sync the user's settings with a git repo (the user does: laki sync, Settings › General › Sync)" }, remote: 'no' },
  syncResolve: { who: 'from', agent: { no: "sync the user's settings with a git repo (the user does: laki sync, Settings › General › Sync)" }, remote: 'no' },
  syncStop: { who: 'from', agent: { no: "sync the user's settings with a git repo (the user does: laki sync, Settings › General › Sync)" }, remote: 'no' },
  syncBack: { who: 'from', agent: { no: "sync the user's settings with a git repo (the user does: laki sync, Settings › General › Sync)" }, remote: 'no' }, // F97
  conflictApply: { who: 'from', agent: { no: 'resolve a conflict through Laki (the user does, in the window; an agent edits the file)' }, remote: 'no' },
  conflictAsk: { who: 'from', agent: { no: 'resolve a conflict through Laki (the user does, in the window; an agent edits the file)' }, remote: 'no' },
  conflictRead: { who: 'from', agent: { no: 'resolve a conflict through Laki (the user does, in the window; an agent edits the file)' }, remote: 'no' },
  conflictReopen: { who: 'from', agent: { no: 'resolve a conflict through Laki (the user does, in the window; an agent edits the file)' }, remote: 'no' },
  dbRead: { who: 'from', agent: 'own', remote: 'answer', read: true },
  detach: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  device: { who: 'from', agent: 'own', remote: 'no' }, // remote no: an app's window. An agent's look at other apps' windows: asked, none sandboxed or in Recording mode (main.ts windowAsk, boxNo)
  ghAccounts: { who: 'from', agent: { no: 'read which GitHub accounts gh has' }, remote: 'no' }, // C52
  health: { who: 'from', agent: { no: 'read what needs attention in Settings' }, remote: 'no' },
  diagnostics: { who: 'from', agent: { no: 'read the diagnostics (they hold the logs)' }, remote: 'no' },
  diff: { who: 'from', agent: 'own', remote: 'answer', read: true, telegram: 'answer', client: { scope: 'read', ws: 'ws' } },
  branchTidy: { who: 'from', agent: { no: "delete Laki's merged branches (the user does, in Settings › Resources)" }, remote: 'no' },
  diskTidy: { who: 'from', agent: { no: 'delete kept turns, storage folders or archives (the user does, in Settings › Resources)' }, remote: 'no' },
  ownWork: { who: 'from', agent: { no: 'read what Laki itself runs (Settings › Resources)' }, remote: 'answer', read: true }, // no client: a client never gets what an agent can't (client-gates.test.ts)
  diskUsage: { who: 'from', agent: { no: "read what takes room on the user's disk (Settings › Resources)" }, remote: 'answer', read: true },
  dndSet: { who: 'from', agent: { no: "silence the user's notifications (Do not disturb is theirs)" }, remote: 'answer', telegram: 'answer' },
  guardAdd: { who: 'from', agent: { no: "set the user's own rules for the night" }, remote: 'full' }, // X32
  guardRm: { who: 'from', agent: { no: "clear the user's own rules" }, remote: 'full' },
  draftList: { who: 'from', agent: { no: 'read what the user is typing (their drafts)' }, remote: 'answer', read: true },
  draftRm: { who: 'from', agent: { no: "delete the user's drafts" }, remote: 'answer' },
  draftSend: { who: 'from', agent: { no: "send the user's drafts" }, remote: 'answer' },
  doctor: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  elicitAnswer: { who: 'from', agent: { no: "answer an MCP server's question (the user does, on its card)" }, remote: 'answer' },
  events: { who: 'from', agent: 'ok', remote: 'no' },
  failDismiss: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  wsRecap: { who: 'from', agent: { no: 'read where you left off (the user’s)' }, remote: 'full' }, // F123
  fileNew: { who: 'from', agent: 'own', remote: 'full' },
  fileMove: { who: 'from', agent: 'own', remote: 'full' }, // U184
  fileCopy: { who: 'from', agent: 'own', remote: 'full' },
  fileRm: { who: 'from', agent: 'own', remote: 'full' },
  coverage: { who: 'from', agent: 'own', remote: 'answer', read: true, client: { scope: 'read', ws: 'ws' } }, // F24: an LCOV report that's there; a client's: laki_diff's untested
  fileRead: { who: 'from', agent: 'own', remote: 'answer', read: true },
  fileSave: { who: 'from', agent: 'own', remote: 'full' }, // an agent's: its own workspace's folder, or none (_global)
  fileSearch: { who: 'from', agent: 'own', remote: 'answer', read: true },
  fileSearchAll: { who: 'from', agent: { no: "search every workspace's files (its own: fileSearch)" }, remote: 'answer', read: true },
  fileUndo: { who: 'from', agent: 'own', remote: 'full' },
  fileWeb: { who: 'from', agent: 'own', remote: 'answer', read: true },
  fileWrite: { who: 'from', agent: 'own', remote: 'full' },
  files: { who: 'from', agent: 'own', remote: 'answer', read: true },
  flowBreak: { who: 'from', agent: { no: "set a workflow run's breakpoints (the user does, on its canvas)" }, remote: 'full' },
  flowAnswer: { who: 'from', agent: { no: "answer a workflow's question" }, remote: 'answer' },
  flowPreAnswer: { who: 'from', agent: { no: "answer a workflow's question" }, remote: 'answer' }, // X41
  flowDraft: { who: 'from', agent: 'own', remote: 'full' },
  flowEvent: { who: 'caller', agent: 'ok', remote: 'full' },
  flowExport: { who: 'from', agent: { no: "export the user's workflow (the user shares it: its ⋯ › Share…)" }, remote: 'full' },
  flowFixtures: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  flowFixtureExpect: { who: 'from', agent: { no: "save a workflow fixture's expected way into the user's repo (the user does, from Simulate)" }, remote: 'full' },
  flowFixtureSave: { who: 'from', agent: { no: "save an event into the user's repo as a workflow fixture (the user does, from Run's sheet)" }, remote: 'full' },
  flowFirst: { who: 'from', agent: { no: 'move a workflow run ahead of the queue' }, remote: 'full' },
  flowForget: { who: 'from', agent: 'ok', remote: 'full' },
  flowGet: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  flowHistory: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  flowHold: { who: 'from', agent: 'ok', remote: 'full' },
  flowImport: { who: 'from', agent: { no: 'import a workflow (the user does: Workflows › New › Import…)' }, remote: 'full' },
  flowImportSave: { who: 'from', agent: { no: 'import a workflow (the user does: Workflows › New › Import…)' }, remote: 'no' },
  flowList: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  flowPause: { who: 'caller', agent: 'ok', remote: 'full' },
  flowRestore: { who: 'caller', agent: 'ok', remote: 'full' },
  flowRevert: { who: 'caller', agent: 'ok', remote: 'full' },
  flowRm: { who: 'caller', agent: 'ok', remote: 'full' },
  flowSave: { who: 'caller', agent: 'ok', remote: 'full' },
  flowStart: { who: 'caller', agent: 'ok', remote: 'full' },
  flowStep: { who: 'from', agent: { no: 'step a paused workflow run on (the user does: its Step)' }, remote: 'full' },
  flowStepOverride: { who: 'from', agent: { no: 'pass over a step a workflow run is stuck on (the user does)' }, remote: 'full' }, // W37
  flowStop: { who: 'from', agent: 'ok', remote: 'full' },
  flowTest: { who: 'from', agent: { no: "test a workflow's block (a model call or a webhook, as the user)" }, remote: 'full' },
  flowTrash: { who: 'open', agent: 'ok', remote: 'full' },
  flowTrace: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  flowTrust: { who: 'caller', agent: 'ok', remote: 'full' },
  flowTrustDiff: { who: 'from', agent: { no: 'read the text the user allowed a workflow at (it would shape its change to it)' }, remote: 'answer', read: true }, // answer: the trust sheet's diff, it reads
  flowVarSet: { who: 'from', agent: { no: "change a workflow run's variables (the user does, while it's paused)" }, remote: 'full' },
  flowWaitEnd: { who: 'from', agent: { no: "continue or cancel a workflow run's wait (the user does, from the run)" }, remote: 'full' },
  folderMove: { who: 'from', agent: { no: "change a project's or a worktree's folder (the user does, from its card)" }, remote: 'no' },
  secretsRestart: { who: 'from', agent: { no: 'restart a tab (the user does, from its tab bar)' }, remote: 'full' },
  gateRestart: { who: 'from', agent: { no: 'restart tabs to put them under a tool gate (the user does, from the extension or the tab)' }, remote: 'full' },
  ghCard: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  gitTidy: { who: 'from', agent: { no: "tidy a project's git (the user does: Settings › Resources › Disk, Tidy now)" }, remote: 'no' },
  goalClear: { who: 'from', agent: { no: "clear an agent's goal (the user does, from its band)" }, remote: 'full' },
  goalSet: { who: 'from', agent: { no: "set or raise an agent's goal (the user does, from its tab's menu)" }, remote: 'no' },
  hook: { who: 'open', agent: 'ok', remote: 'no' }, // remote no: agents' own (hookWho)
  hookAdd: { who: 'from', agent: { no: 'add a webhook (what outsiders can start)' }, remote: 'no' }, // remote no: a new webhook and its secret
  hookExpose: { who: 'from', agent: { no: 'put the webhook server on the internet' }, remote: 'no' },
  hookList: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  hookRm: { who: 'from', agent: { no: 'remove a webhook' }, remote: 'no' },
  hookSecret: { who: 'from', agent: { no: "read a webhook's secret" }, remote: 'no' },
  hooksSeen: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  localModels: { who: 'from', agent: { no: "read this Mac's local model servers (the user's Settings)" }, remote: 'answer', read: true }, // C6
  localPull: { who: 'from', agent: { no: "download a local model (the user's Settings)" }, remote: 'no' }, // C17
  localUnload: { who: 'from', agent: { no: "unload a local model (the user's Settings)" }, remote: 'no' }, // C17
  hunkRedo: { who: 'from', agent: 'own', remote: 'full' },
  hunkUndo: { who: 'from', agent: 'own', remote: 'full' },
  imageRead: { who: 'from', agent: { no: "read a picture anywhere on this Mac (the hover card's; its own files: fileRead)" }, remote: 'no' },
  imageSave: { who: 'from', agent: 'own', remote: 'answer' }, // an agent's: its own workspace's folder, or none (_global)
  input: { who: 'from', agent: 'own', remote: 'full' },
  issueComment: { who: 'from', agent: { no: 'comment on an issue as you' }, remote: 'full' },
  issueList: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  issueView: { who: 'from', agent: { no: "read an issue's whole thread (anyone's words: it reaches an agent fenced, by Send to the agent)" }, remote: 'answer', read: true },
  keySweep: { who: 'from', agent: { no: "move Laki's key files into the Keychain (Settings › Security does)" }, remote: 'no' },
  kcWrapped: { who: 'from', agent: { no: "answer a Keychain value's wrap (Laki's window does)" }, remote: 'no' },
  kcWrapper: { who: 'from', agent: { no: "wrap the Keychain's values (Laki's window does)" }, remote: 'no' },
  permCeiling: { who: 'from', agent: { no: "set the permission ceiling (the user's, in Laki's window)" }, remote: 'no' }, // A85
  keptList: { who: 'open', agent: 'ok', remote: 'answer' },
  artifactPick: { who: 'from', agent: { no: "list every workspace's artifacts (the user picks them for a prompt: ＋ › Artifacts…)" }, remote: 'answer', read: true },
  keptOpen: { who: 'from', agent: { no: "open a file on the user's Mac (the user does, from Settings › Resources)" }, remote: 'no' },
  keptRm: { who: 'from', agent: { no: 'delete the kept artifacts of deleted workspaces (the user does, in Settings › Resources)' }, remote: 'no' },
  layoutMove: { who: 'open', agent: 'ok', remote: 'full' },
  layoutSet: { who: 'open', agent: 'ok', remote: 'full' },
  limits: { who: 'from', agent: 'ok', remote: 'answer', read: true },
  modelStats: { who: 'open', agent: 'ok', remote: 'answer', read: true }, // A19: laki_model_stats
  linkPin: { who: 'from', agent: { no: "pin a link to a workspace (the user's, in its Links)" }, remote: 'full' },
  linkRm: { who: 'from', agent: { no: "take a kept link off (the user's, in the gallery)" }, remote: 'full' },
  load: { who: 'open', agent: 'ok', remote: 'no' },
  machineFree: { who: 'open', agent: 'ok', remote: 'no' }, // free memory and disk: numbers only
  logs: { who: 'from', agent: 'own', remote: 'answer', read: true },
  longStop: { who: 'from', agent: { no: "stop a turn from the user's notification" }, remote: 'full' },
  mcpAppCall: { who: 'from', agent: { no: "run an MCP App's tool (the user allows each, in the Reader)" }, remote: 'full' },
  mcpImport: { who: 'from', agent: { no: "read the agents' own MCP servers or copy them into Laki's (the user's, in Settings)" }, remote: 'no' },
  mcpShareLogs: { who: 'from', agent: { no: "read a shared MCP server's log (the user's, in Settings)" }, remote: 'no' },
  mcpShareStats: { who: 'from', agent: { no: "read the shared MCP servers' status (the user's, in Settings)" }, remote: 'no' },
  mcpShareRestart: { who: 'from', agent: { no: "restart a shared MCP server (every agent's: the user's, in Settings)" }, remote: 'no' },
  mcpSignIn: { who: 'from', agent: { no: "signing an agent's MCP server in is yours" }, remote: 'full' },
  mcpRelay: { who: 'from', agent: { no: "catch a sign-in's callback on this Mac (the user's click on its link)" }, remote: 'no' }, // #8
  meme: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  memoryAdd: { who: 'from', agent: 'own', remote: 'full' },
  memoryCompact: { who: 'from', agent: { no: 'compact memories (they go to a model)' }, remote: 'full' },
  memoryCompactLog: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  memoryRm: { who: 'open', agent: 'ok', remote: 'full' },
  mergeQueueStart: { who: 'from', agent: { no: 'start a merge queue (the user does, from the Board)' }, remote: 'full' },
  mergeQueueStop: { who: 'from', agent: { no: 'stop a merge queue (the user does, from the Board)' }, remote: 'full' },
  noteFile: { who: 'from', agent: { no: "read the user's notes" }, remote: 'answer', read: true },
  noteGet: { who: 'from', agent: { no: "read the user's notes" }, remote: 'answer', read: true },
  noteList: { who: 'from', agent: { no: "read the user's notes" }, remote: 'answer', read: true },
  noteNew: { who: 'from', agent: { no: "change the user's notes" }, remote: 'full' },
  noteRestore: { who: 'from', agent: { no: "change the user's notes" }, remote: 'full' },
  noteRm: { who: 'from', agent: 'ok', remote: 'full' },
  noteSave: { who: 'from', agent: { no: "change the user's notes" }, remote: 'full' },
  noteUpload: { who: 'from', agent: { no: "change the user's notes" }, remote: 'full' },
  noticeShow: { who: 'from', agent: 'ok', remote: 'full' },
  openIn: { who: 'from', agent: 'own', remote: 'full' },
  raceFrom: { who: 'from', agent: { no: "read where a race's workspaces started" }, remote: 'answer', read: true }, // R306: Compare's
  overlapCheck: { who: 'from', agent: 'own', remote: 'answer', read: true, client: { scope: 'read', ws: 'ws' } }, // a client's: laki_diff's overlaps, nothing its state and diff don't say
  passkeyChallenge: { who: 'from', agent: { no: "use remote access's passkeys (a paired device's)" }, remote: 'answer', read: true },
  passkeyOptions: { who: 'from', agent: { no: "use remote access's passkeys (a paired device's)" }, remote: 'answer', read: true },
  passkeyPin: { who: 'from', agent: { no: "use remote access's passkeys (a paired device's)" }, remote: 'answer', read: true },
  passkeyRegister: { who: 'from', agent: { no: "use remote access's passkeys (a paired device's)" }, remote: 'answer', read: true },
  passkeyUnlock: { who: 'from', agent: { no: "use remote access's passkeys (a paired device's)" }, remote: 'answer', read: true },
  ping: { who: 'open', agent: 'ok', remote: 'answer', read: true, client: { scope: 'read', ws: null } },
  planEdit: { who: 'from', agent: 'own', remote: 'full' },
  planFile: { who: 'from', agent: 'own', remote: 'answer', read: true },
  planFilePath: { who: 'from', agent: 'own', remote: 'answer', read: true }, // U308
  planFileRm: { who: 'from', agent: 'own', remote: 'full' },
  planGet: { who: 'from', agent: 'own', remote: 'answer', read: true },
  planList: { who: 'from', agent: 'own', remote: 'answer', read: true },
  planNew: { who: 'from', agent: 'own', remote: 'full' },
  planCopy: { who: 'from', agent: { no: "copy a page into a project (the user's, or a bot's own)" }, remote: 'no' }, // A23
  planPromote: { who: 'from', agent: { no: "promote a brainstorm to a spec (the user's)" }, remote: 'full' }, // F69
  planRm: { who: 'from', agent: 'own', remote: 'full' },
  planSave: { who: 'from', agent: 'own', remote: 'full' },
  planUndo: { who: 'from', agent: 'own', remote: 'full' },
  planUpload: { who: 'from', agent: 'own', remote: 'full' },
  planWrite: { who: 'from', agent: 'own', remote: 'full' },
  runPort: { who: 'from', agent: { no: "move a workspace's port or stop what holds it" }, remote: 'full' }, // F87
  portKill: { who: 'from', agent: 'own', remote: 'full' },
  mergeText: { who: 'from', agent: { no: "read the merge box's commit text (the user's)" }, remote: 'full' }, // F115
  prAct: { who: 'from', agent: 'own', remote: 'full', telegram: 'control', client: { scope: 'ship', ws: 'ws' } },
  prAttach: { who: 'from', agent: 'own', remote: 'full' },
  prComment: { who: 'from', agent: { no: 'comment on a PR as you' }, remote: 'full' },
  prCosts: { who: 'from', agent: { no: "read every workspace's cost and name (the Usage page's: yours)" }, remote: 'answer', read: true },
  prDetach: { who: 'from', agent: 'own', remote: 'full' },
  prNever: { who: 'from', agent: { no: 'say whether a workspace may have a PR' }, remote: 'full' }, // U359
  prDiff: { who: 'from', agent: 'own', remote: 'answer', read: true },
  prDraft: { who: 'from', agent: 'own', remote: 'full' },
  copiedUpdate: { who: 'from', agent: { no: "copy the checkout's files over a worktree's (Update is the user's)" }, remote: 'full' },
  envMissing: { who: 'from', agent: { no: "write the user's .env files" }, remote: 'full' }, // F119
  copiedKeys: { who: 'from', agent: { no: "compare the user's .env files" }, remote: 'full' },
  prRerun: { who: 'from', agent: { no: "re-run a PR's checks (Re-run is the user's: CI minutes)" }, remote: 'full' },
  prFile: { who: 'from', agent: 'own', remote: 'answer', read: true },
  prFiles: { who: 'from', agent: 'own', remote: 'answer', read: true },
  prFix: { who: 'from', agent: 'own', remote: 'full' },
  prLabel: { who: 'from', agent: 'own', remote: 'full' },
  prLabels: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  prRead: { who: 'from', agent: 'ok', remote: 'answer', read: true }, // A353: one PR of a project, read only
  prList: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  prLog: { who: 'from', agent: 'own', remote: 'answer', read: true },
  prArtifacts: { who: 'from', agent: 'own', remote: 'answer', read: true }, // its PR's reports on GitHub, read
  prRefresh: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  reviewHide: { who: 'from', agent: { no: 'hide a review asked of the user' }, remote: 'full' }, // F103
  landAct: { who: 'from', agent: { no: "revert or answer for a base gone red (the user's)" }, remote: 'full' }, // F174
  forkSetup: { who: 'from', agent: { no: "let a fork's pull request run the setup script and have the user's ignored files (they do: Run setup… over its terminal)" }, remote: 'full' }, // S111
  reviewStart: { who: 'from', agent: { no: "start the user's review of a PR" }, remote: 'full' },
  prReview: { who: 'from', agent: { no: 'post a PR review as you' }, remote: 'full' },
  prSay: { who: 'from', agent: { no: 'comment on a PR as you' }, remote: 'full' },
  prTalk: { who: 'from', agent: { no: "read everyone's PR conversation (only trusted reviewers' go to agents)" }, remote: 'answer', read: true },
  prThreadReply: { who: 'from', agent: { no: 'reply on a PR review thread as you' }, remote: 'full' },
  prThreadResolve: { who: 'from', agent: { no: 'resolve a PR review thread as you' }, remote: 'full' },
  prThreads: { who: 'from', agent: 'own', remote: 'answer', read: true },
  prViewed: { who: 'from', agent: { no: "mark a PR's files viewed as you" }, remote: 'full' },
  presence: { who: 'from', agent: { no: 'say whether the user is at the Mac (phone pushes follow it)' }, remote: 'no' },
  presetSave: { who: 'from', agent: 'ok', remote: 'no' }, // remote no: a profile's args and env, as REMOTE_KEYS' presets
  progress: { who: 'from', agent: 'own', remote: 'no' }, // S64: its own tab's plan only (agentNo); it writes the plan the to-do nudge sends and the workspace's log
  glancePut: { who: 'from', agent: 'ok', remote: 'no' }, // F283: its own card
  glanceList: { who: 'from', agent: 'ok', remote: 'full' }, // its own alone, the window's all
  glanceRemove: { who: 'from', agent: 'ok', remote: 'full' }, // its own alone
  glanceMark: { who: 'from', agent: { no: 'tick, pin or open a Glance card' }, remote: 'full' },
  historyFind: { who: 'from', agent: 'ok', remote: 'answer', read: true }, // F110: its own project's, by the project's switch
  inbox: { who: 'from', agent: 'ok', remote: 'no' }, // A66: the caller tab's own mail
  shared: { who: 'from', agent: 'own', remote: 'full' }, // A66: its own workspace's board, or a worker's
  mailList: { who: 'from', agent: { no: "read the agents' mail (the user's Info › Team mail)" }, remote: 'answer', read: true }, // A78: a workspace's mail, for the window
  askWait: { who: 'from', agent: 'ok', remote: 'no' }, // A65: laki ask's open asks (askWaits.ts): the caller's own tab's
  askNow: { who: 'from', agent: 'ok', remote: 'answer', read: true, client: { scope: 'send', ws: 'tab' } }, // its hiddenNo for an agent; a client's: of a question it sent (askWaits.ts clientAskNo)
  threadDraft: { who: 'from', agent: 'ok', remote: 'no' }, // F102: an agent's, on its own workspace's PR (agentCaller)
  threadDrafts: { who: 'from', agent: { no: "read the drafts of replies (the user's to send)" }, remote: 'answer' },
  threadDraftSet: { who: 'from', agent: { no: "change a draft the user is to send" }, remote: 'full' },
  threadDraftsSend: { who: 'from', agent: { no: 'post a reply on the PR as you' }, remote: 'full' },
  reviewNote: { who: 'from', agent: 'ok', remote: 'no' }, // F47: an agent's, on its own workspace (agentCaller)
  reviewAgentNotes: { who: 'from', agent: 'own', remote: 'answer', read: true }, // S68: an agent's own workspace's or a worker's (OWN_READS); Recording mode's hidden one is none
  reviewNoteHide: { who: 'from', agent: { no: 'a review note of the user\'s to dismiss' }, remote: 'answer' },
  projectAdd: { who: 'from', agent: 'own', remote: 'full' },
  projectArchive: { who: 'from', agent: { no: 'archive or bring back a project (the user does, from its menu or Settings)' }, remote: 'full' },
  projectClone: { who: 'from', agent: { no: 'clone a repository onto this Mac (the user does: Clone a repository)' }, remote: 'no' },
  projectFile: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  projectNetAllow: { who: 'from', agent: { no: 'change the hosts a sandboxed agent may reach (the user does, from its card)' }, remote: 'no' },
  projectNewIn: { who: 'from', agent: { no: "read this Mac's folders for New project" }, remote: 'no' }, // U371
  projectNew: { who: 'from', agent: { no: 'make a new project folder on this Mac (the user does: New project)' }, remote: 'no' },
  projectRm: { who: 'from', agent: 'own', remote: 'full' },
  projectSet: { who: 'from', agent: 'own', remote: 'full' },
  briefList: { who: 'from', agent: { no: "read the user's briefs (Brief: theirs to send)" }, remote: 'answer', read: true },
  briefRead: { who: 'from', agent: { no: "read a brief in the editor (its README.md is yours to read)" }, remote: 'answer', read: true },
  briefFile: { who: 'from', agent: { no: "read a brief's file through Laki (read it in its folder)" }, remote: 'answer', read: true },
  briefSave: { who: 'from', agent: { no: 'write a brief (the user writes it)' }, remote: 'full' },
  briefCheckSet: { who: 'from', agent: { no: "set or change what proves a spec's item (the user does)" }, remote: 'full' }, // A37
  briefSent: { who: 'from', agent: { no: 'mark a brief sent' }, remote: 'full' },
  briefUpload: { who: 'from', agent: { no: "add a file to a brief" }, remote: 'full' },
  briefRm: { who: 'from', agent: { no: 'delete a brief' }, remote: 'full' },
  briefCheck: { who: 'from', agent: 'own', remote: 'full' }, // laki spec done: an item of a spec's checklist, its own workspace's (agentNo)
  devCapture: { who: 'from', agent: { no: "capture a screen fixture (laki dev capture: a developer's)" }, remote: 'no' },
  desktopAdd: { who: 'from', agent: { no: 'add a desktop (Desktops: the sidebar is the user\'s)' }, remote: 'full' },
  desktopSet: { who: 'from', agent: { no: 'rename a desktop' }, remote: 'full' },
  desktopRm: { who: 'from', agent: { no: 'delete a desktop' }, remote: 'full' },
  projectDesktop: { who: 'from', agent: { no: 'move a project to another desktop' }, remote: 'full' },
  projectTrust: { who: 'from', agent: 'own', remote: 'full' },
  promptBlame: { who: 'from', agent: { no: "have Laki AI find which of the user's messages asked for a change (a diff hunk's Prompt?: it spends the user's AI money)" }, remote: 'answer' }, // answer: a diff hunk's Prompt?, it reads (its Revise & send fix is a send)
  promptImprove: { who: 'from', agent: { no: "have Laki AI rewrite the user's draft (a prompt box's ✨: it spends the user's AI money)" }, remote: 'full' },
  promptQuestions: { who: 'from', agent: { no: "ask Laki AI what a task leaves open (the New workspace page's Ask me first: it spends the user's AI money)" }, remote: 'full' },
  prompts: { who: 'from', agent: { no: "read the user's prompt history" }, remote: 'answer', read: true },
  proofShot: { who: 'from', agent: { no: "add to a turn's proof (Laki's Preview takes its picture)" }, remote: 'no' },
  pushSub: { who: 'from', agent: { no: "turn a phone's notifications on or off (its page does)" }, remote: 'answer' }, // M4: a paired device's own sealed socket only (main.ts sockDevice)
  queueClear: { who: 'from', agent: 'ok', remote: 'full' },
  queueNow: { who: 'from', agent: 'own', remote: 'full' },
  queueSendAll: { who: 'from', agent: { no: "send a tab's queue into its running turn (the user's, in its strip)" }, remote: 'full' },
  queueResume: { who: 'from', agent: { no: 'resume a queue Stop all held (the user does, in its strip)' }, remote: 'full' }, // what Stop all held is theirs to let go
  queueSet: { who: 'from', agent: { no: "edit a tab's queue (the user's, in its strip; laki send queues a message, checked as it's sent)" }, remote: 'full' }, // a list typed in later: no bangNo, boxNo or Shift-Tab check
  quickNew: { who: 'from', agent: 'own', remote: 'full' },
  quotaSourceRm: { who: 'from', agent: { no: 'remove a quota source' }, remote: 'no' },
  quotaSourceSet: { who: 'from', agent: { no: 'add or change a quota source (a URL Laki asks with a token of yours)' }, remote: 'no' },
  reminderAdd: { who: 'open', agent: 'ok', remote: 'answer' },
  reminderRm: { who: 'open', agent: 'ok', remote: 'answer' },
  reminderSet: { who: 'open', agent: 'ok', remote: 'answer' },
  remoteCheck: { who: 'open', agent: 'ok', remote: 'full' },
  remoteDeviceRm: { who: 'from', agent: { no: "revoke remote access's devices" }, remote: 'no' },
  remoteDeviceSet: { who: 'from', agent: { no: "change a remote device's access" }, remote: 'no' },
  remoteKeep: { who: 'from', agent: { no: 'keep remote access on' }, remote: 'full' },
  remoteLog: { who: 'from', agent: { no: 'read what was done over remote access' }, remote: 'no' },
  remotePair: { who: 'from', agent: { no: 'pair a device with remote access' }, remote: 'no' },
  remoteQuickAnswer: { who: 'from', agent: { no: 'allow a remote access page' }, remote: 'no' },
  remoteStart: { who: 'from', agent: { no: 'start remote access' }, remote: 'no' },
  remoteStop: { who: 'from', agent: { no: 'stop remote access' }, remote: 'full' },
  reorder: { who: 'open', agent: 'ok', remote: 'full' },
  resize: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  resourceStop: { who: 'from', agent: { no: 'stop what Settings › Resources lists (Laki AI, remote access, shares, tunnels, extensions’ runs)' }, remote: 'full' },
  resources: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  reviewMark: { who: 'from', agent: { no: "mark the user's review (Since I reviewed is theirs)" }, remote: 'answer' }, // R11, answer: a review sent from the phone marks it too
  reviewNotesGet: { who: 'from', agent: { no: "read or change the user's unsent review comments" }, remote: 'answer' }, // R10, answer: the Review tab's comments, read and kept
  reviewNotesSet: { who: 'from', agent: { no: "read or change the user's unsent review comments" }, remote: 'answer' },
  reviewSteps: { who: 'from', agent: { no: "walk the user through a diff (it spends the user's Laki AI)" }, remote: 'answer' }, // R13, answer: Walk through, it reads the diff, it changes nothing
  run: { who: 'caller', agent: 'own', remote: 'full', client: { scope: 'cmd', ws: 'ws' } },
  safeOff: { who: 'from', agent: { no: 'leave safe mode (the user does, from its banner)' }, remote: 'no' },
  scheduleCopy: { who: 'from', agent: { no: 'duplicate a scheduled task (the user does, in Scheduled tasks)' }, remote: 'no' },
  scheduleFail: { who: 'from', agent: 'ok', remote: 'no' }, // W123: its own run only, by from
  replyOwed: { who: 'from', agent: { no: "post a task's answer that waits (the user does: Post it)" }, remote: 'full' }, // R361
  scheduleRelease: { who: 'from', agent: { no: "start a fork's held run (the user does: Run it)" }, remote: 'full' },
  scheduleRm: { who: 'from', agent: 'own', remote: 'full' },
  scheduleHooks: { who: 'from', agent: { no: "read a project's hook commands (the Schedules form shows them to the user)" }, remote: 'no' }, // X50: reads its workspace's own settings files, runs nothing (as scheduleTestCheck)
  scheduleRun: { who: 'from', agent: { no: 'run a scheduled task now' }, remote: 'full' },
  scheduleSet: { who: 'from', agent: 'own', remote: 'no' }, // remote no: S11
  scheduleTestCheck: { who: 'from', agent: { no: "try a scheduled task's check (it runs as the user)" }, remote: 'no' }, // W18
  scheduleTestOnlyIf: { who: 'from', agent: { no: "test a scheduled task's run condition (a command runs as the user)" }, remote: 'no' }, // W3
  scheduleTrust: { who: 'from', agent: { no: "trust a scheduled task's check script" }, remote: 'no' }, // as scheduleSet
  scheduleSkip: { who: 'from', agent: 'ok', remote: 'answer' }, // its next run only, undone as easily: the phone's too; an agent may, as it may change tasks (scheduleSet), nothing of it to refuse
  saveRetry: { who: 'from', agent: 'ok', remote: 'full' }, // state.json written now (stateSave.ts): changes nothing it says
  screen: { who: 'from', agent: 'ok', remote: 'answer', read: true, telegram: 'answer', client: { scope: 'read', ws: 'target' } },
  screenLock: { who: 'from', agent: { no: 'say the Mac locked (remote access follows it)' }, remote: 'no' },
  scriptLogs: { who: 'from', agent: { no: "read every workspace's setup and teardown runs (development mode's)" }, remote: 'answer', read: true },
  secretAsk: { who: 'from', agent: 'ok', remote: 'full' },
  secretForget: { who: 'from', agent: { no: 'forget a kept secret (the user does, in Settings)' }, remote: 'no' },
  secretGive: { who: 'from', agent: { no: 'give a secret (the user types it)' }, remote: 'answer' },
  secretKeep: { who: 'from', agent: { no: 'keep a secret from a prompt box (the user does, as they paste one)' }, remote: 'answer' }, // answer: the phone's prompt box keeps a pasted secret in a file too
  seen: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  send: { who: 'from', agent: 'own', remote: 'answer', telegram: 'answer', client: { scope: 'send', ws: 'target' } },
  settingsSet: { who: 'from', agent: 'own', remote: 'full' },
  shareStart: { who: 'from', agent: { no: "share a tab's page with anyone who has its link (the user does, from the tab)" }, remote: 'full' },
  shareStop: { who: 'from', agent: 'own', remote: 'full' },
  ship: { who: 'from', agent: 'ok', remote: 'full', client: { scope: 'ship', ws: 'ws' } },
  shipBody: { who: 'from', agent: 'own', remote: 'full', client: { scope: 'ship', ws: 'ws' } }, // Update description; an edited one replaced only by the user (replace)
  shipDraftAi: { who: 'from', agent: { no: "draft the Ship sheet's words with Laki AI" }, remote: 'full' }, // the sheet's ✨ Draft from diff: Laki AI's spend
  shipDraft: { who: 'from', agent: { no: "read the Ship sheet's draft" }, remote: 'full' }, // no client's (an agent's no)
  show: { who: 'from', agent: 'ok', remote: 'full' },
  showDone: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  shutdown: { who: 'from', agent: { no: "stop Laki's daemon (every agent's session with it)" }, remote: 'no' },
  sideAsk: { who: 'from', agent: { no: "ask in the user's side chat (laki ask asks another agent)" }, remote: 'full' },
  sideNew: { who: 'from', agent: { no: "start the user's side chat over" }, remote: 'full' },
  sideState: { who: 'from', agent: { no: "read the user's side chat" }, remote: 'answer', read: true },
  signIn: { who: 'from', agent: { no: 'signing an agent in is yours' }, remote: 'full' },
  sim: { who: 'from', agent: 'own', remote: 'full' }, // an agent's: simulators and emulators only, never a phone on USB (main.ts agentNo)
  makingDo: { who: 'from', agent: { no: "the user's: a workspace cut off as it was made" }, remote: 'full' }, // R191
  cutOffGo: { who: 'from', agent: { no: "the user's offer to continue a turn a restart cut off" }, remote: 'answer' }, // R303
  wakeDismiss: { who: 'from', agent: { no: "the user's offer to continue a turn after sleep" }, remote: 'answer' }, // its Continue or Dismiss
  contextParts: { who: 'from', agent: { no: "read a tab's chat (the context meter's breakdown is the user's)" }, remote: 'answer', read: true }, // what fills a claude tab's context
  skillOpen: { who: 'from', agent: { no: "open a file in the user's editor (the user does, from the context meter)" }, remote: 'no' },
  skillSet: { who: 'from', agent: { no: "turn Laki's agent skills on or off (the user does, in Settings › Agents & profiles)" }, remote: 'no' },
  skills: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  skillsDid: { who: 'open', agent: 'ok', remote: 'answer', read: true }, // which installed skills this version's start updated
  skillAudit: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  sourceGuess: { who: 'from', agent: 'own', remote: 'answer', read: true },
  speakSum: { who: 'from', agent: { no: "have Laki AI sum up an answer to read out (the talk pill's conversation: it spends the user's AI money)" }, remote: 'no' },
  splitPlan: { who: 'from', agent: 'own', remote: 'answer', read: true },
  wsHide: { who: 'from', agent: { no: "hide a workspace from the user's sidebar" }, remote: 'full' }, // C8
  wsShow: { who: 'from', agent: { no: "bring back a workspace the user hid" }, remote: 'full' },
  stackFold: { who: 'from', agent: { no: 'fold a stack of workspaces into one, closing their PRs (the user does, from its menu)' }, remote: 'full' }, // C7
  stackMove: { who: 'from', agent: { no: 'move a stack of workspaces onto their new bases and push them again (the user does: its next step)' }, remote: 'full' },
  state: { who: 'open', agent: 'ok', remote: 'answer', read: true, telegram: 'answer', client: { scope: 'read', ws: null } },
  stateOwn: { who: 'from', agent: { no: "read the view's secrets (remote access's link and PIN, the phone webhook, env values)" }, remote: 'no' },
  stopAll: { who: 'from', agent: { no: "stop every agent's turn (the user does: Stop all agents)" }, remote: 'full', telegram: 'control' },
  storageInfo: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  studioChatRm: { who: 'from', agent: { no: "open, delete or change the user's Laki AI chats" }, remote: 'full' },
  studioChats: { who: 'from', agent: { no: "open, delete or change the user's Laki AI chats" }, remote: 'answer', read: true },
  suggest: { who: 'from', agent: 'ok', remote: 'no' },
  mcpCheck: { who: 'from', agent: { no: "read which MCP servers the user hasn't confirmed (New workspace asks them)" }, remote: 'full' },
  mcpConfirm: { who: 'from', agent: { no: "confirm an MCP server's command (the user does, on New workspace's card)" }, remote: 'no' },
  limitGoOn: { who: 'from', agent: { no: "start another agent on a tab's work at its plan limit (the user does, on its card)" }, remote: 'answer' },
  council: { who: 'from', agent: { no: "ask the user's other profiles about a plan (the user does, on New workspace: it's their plan's money)" }, remote: 'full' },
  flakyClear: { who: 'from', agent: { no: "clear a project's flaky tests (the user does, in Settings › the project)" }, remote: 'full' },
  flakyFix: { who: 'from', agent: { no: "suggest a flaky test's fix from Settings (the user does; an agent says laki suggest)" }, remote: 'full' },
  suggestAnswer: { who: 'from', agent: { no: 'start or dismiss a suggested task (the user picks, on its card)' }, remote: 'full' },
  tabAccount: { who: 'from', agent: { no: "move a tab to another of the user's accounts (the user does, from the tab)" }, remote: 'no' },
  accountMove: { who: 'from', agent: { no: "move tabs to another of the user's accounts (the user does, as they switch)" }, remote: 'no' },
  tabBell: { who: 'from', agent: { no: "set a bell (you do: laki bell, a tab's menu)" }, remote: 'full' },
  tabClose: { who: 'from', agent: 'own', remote: 'full' },
  tabDraft: { who: 'from', agent: 'own', remote: 'answer' },
  botsDailyNow: { who: 'from', agent: { no: "send the user's daily summary of bots" }, remote: 'full' }, // M52
  stashPut: { who: 'from', agent: { no: "put the user's drafts aside" }, remote: 'answer' }, // C59
  stashTake: { who: 'from', agent: { no: "take the user's drafts back" }, remote: 'answer' },
  stashRm: { who: 'from', agent: { no: "drop the user's drafts" }, remote: 'answer' },
  tabFocus: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  tabHandover: { who: 'from', agent: { no: 'hand its chat to another agent (the user does, from the tab)' }, remote: 'full' },
  tabMode: { who: 'from', agent: 'own', remote: 'full' },
  tabNew: { who: 'caller', agent: 'own', remote: 'answer', client: { scope: 'create', ws: 'ws' } },
  tabConsult: { who: 'caller', agent: 'ok', remote: 'answer' }, // A17: laki consult (another workspace's: crossAsk)
  consultList: { who: 'from', agent: 'ok', remote: 'answer', read: true }, // S27: an agent's own workspace's only (rpcGates' OWN_READS)
  consultProgress: { who: 'from', agent: 'ok', remote: 'answer', read: true }, // X38: by a key its caller made (laki consult's line): steps and a count, no words of an answer
  consultStop: { who: 'from', agent: { no: "stop a consult (the user's, in Info)" }, remote: 'answer' },
  tabPath: { who: 'from', agent: { no: "find a file by a terminal's folder (the user's ⌘-click)" }, remote: 'no' },
  tabReopen: { who: 'from', agent: 'own', remote: 'full' },
  tabSet: { who: 'from', agent: 'own', remote: 'full' },
  sleepIdle: { who: 'from', agent: { no: "put the user's idle agents to sleep (laki tab sleep ends a helper of yours)" }, remote: 'full' }, // F277
  tabSleep: { who: 'from', agent: 'own', remote: 'full' }, // A18: an agent its own helpers (parentTab), none you touched
  tabSnooze: { who: 'from', agent: { no: "snooze or dismiss what's in the user's Needs you" }, remote: 'answer' },
  tabBoxOnce: { who: 'from', agent: { no: 'run a command outside its sandbox (the user does, from its card)' }, remote: 'no' }, // C2: Allow this command once
  tabUnbox: { who: 'from', agent: { no: 'restart a tab outside its sandbox (the user does, from its card)' }, remote: 'no' },
  tabWake: { who: 'open', agent: 'ok', remote: 'full' },
  telegramLog: { who: 'from', agent: { no: 'read what was done from Telegram' }, remote: 'no' },
  telegramPair: { who: 'from', agent: { no: 'pair a Telegram chat with Laki (its code would let anyone in)' }, remote: 'no' },
  telegramSet: { who: 'from', agent: { no: "set up the user's Telegram bot, its level or pairing (the user does, in Settings › Telegram)" }, remote: 'no' },
  slackSet: { who: 'from', agent: { no: "set up the user's Slack app or who's paired (the user does, in Settings › Telegram › Slack)" }, remote: 'no' }, // X9
  botRoomSet: { who: 'from', agent: { no: "set a bot room's topics (the user's)" }, remote: 'full' }, // X11
  botRoomStop: { who: 'from', agent: { no: "stop a bot room's answers" }, remote: 'answer' }, // A77: as botStop
  botRoomAgain: { who: 'from', agent: { no: "ask a bot room again (the user's own words)" }, remote: 'full' }, // A144
  botRoomSay: { who: 'from', agent: { no: "write in a bot room (the user's own words)" }, remote: 'full' },
  serverAdd: { who: 'from', agent: { no: "add another Laki to read (its remote access link: the user's)" }, remote: 'no' }, // X10
  serverRm: { who: 'from', agent: { no: 'remove another Laki' }, remote: 'no' },
  slackPair: { who: 'from', agent: { no: 'pair a Slack user with Laki (its code would let anyone in)' }, remote: 'no' },
  slackTest: { who: 'from', agent: { no: 'send a push to Slack (Settings › Telegram › Slack)' }, remote: 'no' },
  telegramTest: { who: 'from', agent: { no: 'send a push to Telegram (Settings › Telegram)' }, remote: 'no' },
  termAnswer: { who: 'from', agent: { no: "allow a terminal to act as the user (they do, in Laki's window)" }, remote: 'no' },
  termList: { who: 'from', agent: { no: 'list the terminals the user allowed' }, remote: 'no' },
  termRevoke: { who: 'from', agent: { no: 'revoke a terminal the user allowed (they do, in Settings › Security)' }, remote: 'no' },
  termShells: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  ticketMint: { who: 'from', agent: { no: "make a Touch ID ticket (Laki's window does, as you touch it)" }, remote: 'no' },
  timer: { who: 'open', agent: 'ok', remote: 'answer' },
  todoAdd: { who: 'open', agent: 'ok', remote: 'full' },
  todoSet: { who: 'open', agent: 'ok', remote: 'full' }, // U186
  todoListGet: { who: 'from', agent: { no: "read or change the user's To-dos" }, remote: 'answer', read: true },
  todoListSave: { who: 'from', agent: { no: "read or change the user's To-dos" }, remote: 'full' },
  todoRm: { who: 'open', agent: 'ok', remote: 'full' },
  tunnelCheck: { who: 'open', agent: 'ok', remote: 'full' },
  tunnelStart: { who: 'from', agent: 'own', remote: 'no' }, // remote no: S11
  tunnelStop: { who: 'from', agent: 'own', remote: 'full' },
  turnDiff: { who: 'from', agent: 'own', remote: 'answer', read: true },
  turnFork: { who: 'from', agent: { no: 'start a workspace from a kept turn (the user does)' }, remote: 'full' },
  turnList: { who: 'from', agent: 'own', remote: 'answer', read: true },
  turnRewind: { who: 'from', agent: { no: "rewind a workspace's files (the user does, from a turn's menu)" }, remote: 'full' },
  turnTold: { who: 'from', agent: { no: "read a turn's riskiest line (the app does, to read it out)" }, remote: 'answer', read: true }, // B9
  riskKeep: { who: 'from', agent: { no: "keep a turn Risk Hold holds (the user looks at it first)" }, remote: 'answer' }, // U50
  turnUndo: { who: 'from', agent: { no: "undo an agent's turn (the user does, from its card)" }, remote: 'full' },
  fileShow: { who: 'from', agent: 'ok', remote: 'full' },
  uiDo: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  uiReset: { who: 'from', agent: { no: "reset the user's settings and turn every extension off" }, remote: 'no' },
  unanswered: { who: 'from', agent: { no: "answer or dismiss a question an agent moved past, or set how long they're kept (the user does, in Needs you)" }, remote: 'answer' },
  uninstall: { who: 'from', agent: { no: 'uninstall Laki (the user does, in Settings › General › Developer or laki uninstall)' }, remote: 'no' },
  unread: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  updateIdle: { who: 'caller', agent: 'own', remote: 'full' },
  usage: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  usageReset: { who: 'from', agent: 'ok', remote: 'no' }, // #1: it asks on Laki's own card, which only you answer, on this Mac
  usageDays: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  view: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  viewTick: { who: 'open', agent: 'ok', remote: 'answer', read: true, client: { scope: 'read', ws: null } },
  voiceModels: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  voiceLocalFind: { who: 'from', agent: { no: "read this Mac's programs for the user's voice settings" }, remote: 'full' },
  voiceLiveChunk: { who: 'from', agent: { no: "use the user's voice transcription" }, remote: 'answer' }, // B5: as voiceText's, a piece at a time
  voiceSpend: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  voiceSuggest: { who: 'from', agent: { no: "read words from the user's prompts" }, remote: 'no' },
  voiceText: { who: 'from', agent: { no: "use the user's voice transcription" }, remote: 'answer', telegram: 'answer' }, // answer: the mic on the phone's prompt boxes (Reader's too), your words written down, nothing sent; telegram: a voice note heard
  voiceWords: { who: 'from', agent: { no: "read the user's voice vocabulary" }, remote: 'no' },
  webhookTest: { who: 'from', agent: { no: 'send a push to a webhook (Settings › Phone pushes)' }, remote: 'no' },
  widgetAction: { who: 'from', agent: 'ok', remote: 'full' },
  widgetAnnotations: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  widgetCheck: { who: 'from', agent: 'ok', remote: 'no' },
  widgetDev: { who: 'from', agent: 'ok', remote: 'no' },
  widgetEmit: { who: 'from', agent: 'ok', remote: 'full' },
  widgetEvents: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  widgetFileSave: { who: 'from', agent: { no: "edit an extension's files" }, remote: 'no' },
  widgetFiles: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  widgetFromTerm: { who: 'from', agent: { no: "make an extension from a terminal's command and what it printed (the user does, from the tab)" }, remote: 'no' },
  widgetFull: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  gateStop: { who: 'from', agent: { no: "cancel an extension's check before a step (the user does)" }, remote: 'full' }, // F127
  widgetInstall: { who: 'from', agent: { no: "install an extension: it's someone else's code (the user does, in Settings › Extensions)" }, remote: 'no' }, // F300
  widgetUpdate: { who: 'from', agent: { no: 'update an installed extension (the user does, on its page)' }, remote: 'no' },
  widgetExport: { who: 'from', agent: { no: 'export an extension (the user does, on its page)' }, remote: 'no' },
  widgetGrantRm: { who: 'from', agent: 'own', remote: 'full' },
  widgetLog: { who: 'open', agent: 'ok', remote: 'full' },
  widgetLogClear: { who: 'from', agent: 'ok', remote: 'full' },
  widgetLogs: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  widgetMock: { who: 'open', agent: 'ok', remote: 'no' },
  widgetNew: { who: 'from', agent: 'ok', remote: 'no' },
  widgetPush: { who: 'open', agent: 'ok', remote: 'full' },
  widgetReload: { who: 'open', agent: 'ok', remote: 'full' },
  widgetRemix: { who: 'open', agent: 'ok', remote: 'no' },
  widgetContext: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  widgetFace: { who: 'from', agent: 'ok', remote: 'answer', read: true }, // U361
  widgetRender: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  widgetRestore: { who: 'from', agent: 'ok', remote: 'no' },
  widgetRm: { who: 'from', agent: 'ok', remote: 'no' },
  widgetRun: { who: 'from', agent: 'ok', remote: 'full' },
  widgetRuns: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  widgetSet: { who: 'from', agent: 'ok', remote: 'full' },
  widgetSlug: { who: 'open', agent: 'ok', remote: 'full' },
  widgetStore: { who: 'from', agent: 'ok', remote: 'full' },
  widgetTerm: { who: 'from', agent: { no: "start an extension's terminal (the user's window shows it)" }, remote: 'no' },
  widgetToolAnswer: { who: 'from', agent: { no: 'answer what Laki asks' }, remote: 'answer' },
  widgetToolCall: { who: 'from', agent: 'ok', remote: 'full' },
  widgetTools: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  widgetTrash: { who: 'open', agent: 'ok', remote: 'full' },
  widgetUndo: { who: 'from', agent: 'ok', remote: 'no' },
  widgetWhat: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  widgetWrite: { who: 'from', agent: 'ok', remote: 'no' },
  worktreeImport: { who: 'from', agent: { no: "import worktrees as workspaces (a delete removes their folder; the user does, from the project's menu)" }, remote: 'full' },
  worktreeList: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  wsArchive: { who: 'from', agent: 'ok', remote: 'full', client: { scope: 'remove', ws: 'id' } },
  stopGo: { who: 'from', agent: { no: 'answer for a turn Laki stopped (the user does: Continue, Remove limit)' }, remote: 'full' }, // LIMITS
  dayMore: { who: 'from', agent: { no: "raise today's spend cap (the user does)" }, remote: 'full' },
  wsCapRaise: { who: 'from', agent: { no: 'raise a spend cap (the user does: Needs you › Raise and Continue)' }, remote: 'full' },
  wsBase: { who: 'from', agent: { no: "change a workspace's base branch (what its diff and reviews compare with; the user does, from Changes)" }, remote: 'full' },
  wsFan: { who: 'caller', agent: 'own', remote: 'full', client: { scope: 'create', ws: 'project' } },
  wsFork: { who: 'from', agent: 'own', remote: 'full' },
  wsLead: { who: 'from', agent: { no: 'hand a workspace to a lead, or take it away (its ⋯ or laki worker, the user)' }, remote: 'full' },
  wsNew: { who: 'caller', agent: 'own', remote: 'answer', telegram: 'control', client: { scope: 'create', ws: 'project' } },
  wsPeek: { who: 'from', agent: 'own', remote: 'answer', read: true, client: { scope: 'read', ws: 'id' } },
  wsRepair: { who: 'from', agent: { no: 'repair a broken worktree (you do, from its card)' }, remote: 'no' },
  wsRestack: { who: 'from', agent: { no: 'move a stacked workspace onto its new base and push it again (the user does: its next step)' }, remote: 'full' },
  wsRestore: { who: 'from', agent: 'own', remote: 'full' }, // an agent's: a worker's it started as it is, another asks you (main.ts restoreAsk); none sandboxed (boxNo)
  wsRm: { who: 'from', agent: 'own', remote: 'full', client: { scope: 'remove', ws: 'id' } },
  wakeOn: { who: 'from', agent: 'ok', remote: 'full' }, // A36: an agent's own tab only, yours to call off (wakeOn.ts)
  wsSet: { who: 'from', agent: 'own', remote: 'answer' },
  wsToProject: { who: 'from', agent: 'own', remote: 'full' }, // No project's workspace made a project (projectAdd's)
  wsSpend: { who: 'from', agent: 'own', remote: 'answer', read: true },
  wsSplitApply: { who: 'from', agent: { no: 'split a workspace into a stack of new ones (the user does: laki split --apply, Ship)' }, remote: 'full' },
  wsOverview: { who: 'from', agent: 'own', remote: 'answer', read: true }, // F279: an agent's: its own and its workers' rows (branchRows.ts)
  wsStat: { who: 'from', agent: 'own', remote: 'answer', read: true, client: { scope: 'read', ws: 'ws' } },
  wsTools: { who: 'from', agent: { no: "change a workspace's MCP servers and skills (the user does: its Tools…)" }, remote: 'answer' },
  projectSkills: { who: 'from', agent: { no: "change a project's skills (the user does: its Settings › Skills)" }, remote: 'no' },
  wsTrashList: { who: 'from', agent: { no: 'read the deleted workspaces the user can bring back' }, remote: 'full' },
  wsFilesBack: { who: 'from', agent: { no: "put back a workspace's files a Restore couldn't (the user does, from its card)" }, remote: 'full' },
  wsTrashRestore: { who: 'from', agent: { no: 'bring back a deleted workspace (the user does, from Settings › Resources)' }, remote: 'full' },
  wsTrashRm: { who: 'from', agent: { no: "empty the deleted workspaces' trash (the user does, in Settings › Resources)" }, remote: 'no' },
  gitLock: { who: 'from', agent: { no: "look at a git lock in a workspace (Remove lock is the user's)" }, remote: 'full' }, // F280
  gitUnlock: { who: 'from', agent: { no: 'remove a git lock: another git may hold it' }, remote: 'full' },
  wsUpdate: { who: 'from', agent: 'own', remote: 'full' },
}
// the sets each gate reads, made from GATES. A value outside its field's lands in none of its gate's sets (main.ts throws
// as it loads); a missing telegram or client is a refusal
const rows = Object.entries(GATES)
const names = (f: (g: Gate) => boolean) => new Set(rows.filter(([, g]) => f(g)).map(([k]) => k))
const pick = <T>(f: (g: Gate) => T | undefined) => Object.fromEntries(rows.flatMap(([k, g]) => (v => (v === undefined ? [] : [[k, v] as const]))(f(g)))) as Record<string, T>
export const FROM = new Set([...names(g => g.who === 'from'), 'attach']) // attach: a WebSocket's message, no api method (main.ts: its from for crossAsk)
export const CALLER = names(g => g.who === 'caller')
export const OPEN = names(g => g.who === 'open')
export const AGENT_OK = names(g => g.agent === 'ok')
export const AGENT_OWN = names(g => g.agent === 'own')
export const AGENT_NO = pick(g => (typeof g.agent === 'object' && typeof g.agent.no === 'string' && g.agent.no ? g.agent.no : undefined)) // each with why
export const REMOTE_OK = names(g => g.remote === 'answer' || g.remote === 'full')
export const REMOTE_NO = names(g => g.remote === 'no')
export const ANSWER_OK = names(g => g.remote === 'answer') // main.ts' ANSWER: these, with its checks of what some say
export const ANSWER_NO = names(g => g.remote === 'full' || g.remote === 'no')
export const READS = names(g => g.read === true)
export const TELEGRAM_OK = pick(g => (g.telegram === 'answer' || g.telegram === 'control' ? g.telegram : undefined))
// Slack's (main.ts slackHooks.call): Telegram's Answer, whatever Telegram's own level, and one act more: every turn
// stopped, its count typed back. SECURITY.md's Slack section says each in words (test/docs.test.ts)
export const SLACK_OK = new Set([...Object.keys(TELEGRAM_OK).filter(m => TELEGRAM_OK[m] === 'answer'), 'stopAll'])
export const CLIENT_READ = names(g => g.client?.scope === 'read')
export const CLIENT_SCOPE: Record<string, string[]> = Object.fromEntries(CLIENT_SCOPES.map(s => [s, rows.filter(([, g]) => g.client?.scope === s).map(([k]) => k)]))
export const CLIENT_WS = pick(g => g.client?.ws)

// READ_METHODS: methods that change nothing of the user's (a screenshot's picture and a read's seen marks are Laki's own
// bookkeeping). An MCP tool marked does: 'read' (shared/tools.ts: MCP's readOnlyHint, which lets a client run it without
// asking) calls only these: test/read-tools.test.ts holds every read tool's run to them
export const READ_METHODS = new Set('state wsOverview historyFind aiMedia botVault botCost botSpendBy limits screen diff prList prRead planList planGet planFile planFilePath flowList widgetFiles widgetCheck widgetLogs widgetTools aiHelp aiShot botWorkspaces botRead modelStats usageDays prCosts wsSpend commits commitDiff turnList turnDiff coverage overlapCheck omniSearch fileSearchAll'.split(' ')) // L1: laki_usage's, laki_git's and laki_search's; coverage (A35): laki_diff's untested

// is a method a client's, given its scopes: undefined (it is), else what it would take (scope: that one; none: no
// client's, whatever its scopes). Pure: test/client-gates.test.ts runs it over every method
export function clientMethod(method: string, scopes: readonly string[]): undefined | { scope?: string } {
  if (CLIENT_READ.has(method)) return
  const scope = Object.keys(CLIENT_SCOPE).find(s => CLIENT_SCOPE[s].includes(method))
  return scope && scopes.includes(scope) ? undefined : { scope }
}

// an agent's settingsSet (main.ts agentNo): the settings it may change, how Laki looks and is laid out. Any other is the
// user's, refused as a change (sent back unchanged is fine: Settings saves them all), and so is a key nobody listed:
// AGENT_SETTINGS_NO names the rest of the Settings type on purpose (test/settings-gates.test.ts fails on one in neither)
export const AGENT_SETTINGS_OK = new Set('recap theme themeAuto clock updateDot projectBadges rowSwipe haptics termPictures termSticky termCursorGlide \
screenReader sayTools themeLight themeDark fontSize scrollback fontFamily uiFont uiSize accent radius density pageZoom pointerHand highContrast motion backdrop vertText diffLook diffPalette iconPack iconWidth iconSize glass glassWindow glassSide glassTerm glassGlow glassGrain hoverLight glassLevel hdrGlow refraction sideClear translucent design sideStyle sideLook projectLook dimPanes wsTint projTint termPad paneInset menus layouts tabsAt panelAt predictTyping splitNew statusBar loadPill toolbar toolbarSeen keyOverlay guestKeys prIcon prMarks groupCount hideEmpty hideWorkers sideView simpleRow rowMarks finishedRows timers contextMeter costs progressAt progressLook reader readerScroll readerTimes railLabels sideRight railAutoHide railShells railBrowsers railOrder railHide railColors railPlans deskTiles deskTabs aiGlow floaterStyle dockIcon fun videoButton timerButton'.split(' '))
// the user's (each a reason: what runs, as whom and where; what's kept or deleted; what reaches a model, the network or
// the user's attention; keys and answers; secrets): Global memory, workflows' variables, the storage and worktree
// folders, notifications among them
export const AGENT_SETTINGS_NO = new Set('glance subagents codexCompact thinking webPics codexAgentPerm waitCardAfter agentPermMax \
agentsOff bots botsPaused buildClean wsTrashDays promptTyped chatKeepDays browserGate agentLive browserAllow shareSkills systemBar pushAtMac pushAfter pushIdle backupEvery backupWork backupWorkOffered backupDir backupOffered artifactHosts diskLow foldAfter gitTidy touchId shellMarks termShell editor editors customCss editorCmd agent branchPrefix copyOnSelect editKeys fileClick termLocal botsDaily notify needsList staleAfter ownAvatar avatars notifyOn waitRows edgeGlow dockBounce usageAt scheduleMaxMinutes scheduleAtOnce scheduleStagger scheduleSpread notifySound needsSound quietMinutes timerAlert timerSound presets hideSecrets hideSecretsAsked voiceNote secretHint sandboxNew \
accounts accountUse mcpApps limitFallback limitFallbackPaused neverSwitch templates actions env tunnelMails tunnel usage usageAll prices quotaSources usageNote seenVersion labs newWindow desktops briefs specs workflows birdView calendar desk notes todoList cloud simulator emuWindow history planTemplates remoteMail remoteIdleOff remoteWhen remoteAwake remoteAuth remoteHost remoteTries remoteTsPin remoteFunnel remotePasskey remotePinFallback remoteIdle remoteHandoff remotePush \
remoteLevel remoteWrong remoteDeviceDays diffStat doneCheck readerTools sendKey nextStep livePlan radar reviewsFor reviewsCount fullReview aiEndpoint menuBarClick hoverFocus closeNoAsk wsUrls storageDir keepStorage storageDays tmExclude spotlightExclude worktrees syncBase prPrompts prScan prQuiet prStuckReview prStuckChecks bgRefresh keepAwake keepScreenOn turnsKept turnChanges nextPrompt whenDone copyIgnored copyUntracked cloneDeps ptyHost ptyHostAsked spareWorktree \
archivedDays prTries prBots browserBudget sleepAfter helperSleepAfter lowMemory checksAtOnce webhook inHooks continueOnError todoNudge selReplies riskHold capStop bgHold steer coldHint warmCompact outProxy allowHeadless longTurn costWarn cap dayCap burnCap mcp archiveMerged archiveIdle archiveIdleKeepPR menuBar trayState floater floaterRecent floaterRecentHours floaterVoiceTo floaterMax floaterCards hideFloats floaterDone floaterAt floaterFollow islandOn notchWidth floaterNew floaterMenu widgetDirs widgetDev widgetDevAgent imageDays artifactsIn memory memoryCompact workHours flowVars progress \
keys cmdKeys pickerKey hotkeyOn hotkey shotAsk shotKey quickOn quickKey allowOn allowKey denyOn denyKey inboxOn inboxKey tellOn tellKey talkOn talkTo talkKey talkCards talkConvo talkHold tgAi updateCheck recording broadcast autoRecording background modelEfforts favModels favFolded simSleep simBudget updateDelay devMode widgetAgent widgetLogs widgetHours ai voice achievements statusBridge loginAsked frostedAsked termClip'.split(' '))
// E27: an agent's projectSet and wsSet, as its settingsSet: a field in neither is refused, and test/settings-gates.test.ts
// fails on it. How a project or a workspace is named, looks and is sorted; cap: a lower one only (rpcGates.ts); asked:
// your yes is asked for (renameAsk). The user's: what runs (config, a later start), what agents may do (allow, alwaysAsk,
// mcpRules, teamMessages, the PR switches, paths), spend, what reaches the user (muted, important) or a camera (private),
// what every agent is told (memory), a Browsers page
export const AGENT_PROJECT_OK = new Set(['name', 'rows', 'notes', 'sort', 'color', 'icon', 'letters', 'picture'])
export const AGENT_PROJECT_NO = new Set(['config', 'memory', 'inRepo', 'private', 'muted', 'cap', 'burnCap', 'costWarn', 'allow', 'alwaysAsk', 'mcpRules', 'teamMessages', 'chatHistory', 'seps', 'paths', 'keepRunning', 'ghAccount', 'envAllow'])
export const AGENT_WS_OK = new Set(['name', 'asked', 'auto', 'color', 'icon', 'pinned', 'railPin', 'waitingOn', 'unrelate', 'cap'])
export const AGENT_WS_NO = new Set(['autoFix', 'autoReview', 'autoMerge', 'autoLand', 'muted', 'important', 'private', 'pending', 'start', 'browser', 'setupFail'])

// remote access's page (a phone): what it needs from there, not what outlives its session or opens Laki wider (M4):
// outProxy: where Laki's own requests go (a proxy there reads them); allowHeadless: secrets kept plain in the Keychain
// settings it may send back unchanged (Settings saves them all), not change; customCss: every window's look (it could
// hide or fake a button); editorCmd, editors: what Open in editor (⌘E) runs; allowOn, allowKey, denyOn, denyKey,
// talkOn, talkKey: the global keys that answer the newest ask from any app (one bound to a key you press for
// something else approves for you); talkCards: the talk key answering the cards on screen; talkHold: holding Right
// Option opens the mic from any app; tgAi: Laki AI's backend from Telegram (mac: full access); sandboxNew: the
// default profiles' sandbox; webPics: pictures from other sites loading by themselves; hideSecrets: what agents get
// of Laki's environment
export const REMOTE_KEYS = /^(agentPermMax|codexAgentPerm|backup.*|touchId|mcp|remote.*|webhook|inHooks|widgetDirs|widgetDev|presets|env|tunnel|customCss|editorCmd|editors|aiEndpoint|allowOn|allowKey|denyOn|denyKey|talkOn|talkKey|talkCards|talkConvo|talkHold|tgAi|sandboxNew|hideSecrets|hideSecretsAsked|ptyHostAsked|termShell|outProxy|allowHeadless|webPics)$/
