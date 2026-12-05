// Who may call what, as data (no imports: tests read these tables; main.ts checks them against api as the daemon loads).
// An agent's gate (M5, S5) and remote access's Full level (M4): each method of api is in exactly one set of its gate, so
// a new one is placed on purpose, never allowed because nobody listed it.

// what moves Laki's clock (tests do): a far-off now would run every tidy and timer at once
const TICKS = 'gitTidyTick hookTick memoryTick reminderTick storageTidy secretsTidy phoneTick aiTick sleepTick spareTick archiveIdleTick longTurnTick watchLimits scheduleTick eventTick pendingTick remoteTick archivedTidy shareTick tunnelTick widgetTick factsTick widgetTrashTidy flowTrashTidy wsTrashTidy saveBurst flowTick'.split(' ')
const TICK = "move Laki's clock (its timers and tidies run on their own)"

// GATES: every method of api, one row each, and who may call it. main.ts throws as it loads on a method with no row, a
// row that is no method, or a value outside its field's (it then lands in none of a gate's sets), so a new method is
// placed on purpose, never allowed because nobody listed it. The sets each gate reads (FROM… CLIENT_WS) are made from it
// - who (S5, M5): whose call it is. from: the daemon fills in its from ({ ws, tab }: main.ts whoCalls, by the caller's
//   process), never one the caller typed; caller: the same, as caller; open: anyone's, as it is (reads of the view and
//   of a workspace's own facts, the ticks tests move, a connection's own view and size, the hook: hookWho's)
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
export const CLIENT_SCOPES = ['create', 'send', 'cmd', 'yolo', 'remove', 'ship'] as const // yolo: a mode that never asks, no method of its own
export type Gate = {
  who: 'from' | 'caller' | 'open'
  agent: 'ok' | 'own' | { no: string }
  remote: 'answer' | 'full' | 'no'
  read?: true
  telegram?: 'answer' | 'control'
  client?: { scope: 'read' | (typeof CLIENT_SCOPES)[number]; ws: 'id' | 'ws' | 'target' | 'project' | null }
}
const TICK_GATE: Gate = { who: 'from', agent: { no: TICK }, remote: 'no' }
export const GATES: Record<string, Gate> = {
  accountAdd: { who: 'from', agent: { no: "add or sign in to one of the user's accounts" }, remote: 'no' },
  accountLogin: { who: 'from', agent: { no: "add or sign in to one of the user's accounts" }, remote: 'no' },
  accountRm: { who: 'from', agent: { no: "remove one of the user's accounts (its sign-in goes with it)" }, remote: 'no' },
  accountSet: { who: 'from', agent: { no: "rename one of the user's accounts" }, remote: 'no' },
  accounts: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  agentCalls: { who: 'from', agent: { no: "read what agents call through Laki (the user's)" }, remote: 'answer', read: true },
  agentCommands: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  agentContext: { who: 'from', agent: { no: "read what an agent sees (the user's rule files and MCP servers)" }, remote: 'no' },
  agentContextOpen: { who: 'from', agent: { no: 'open a rule file in the editor' }, remote: 'no' },
  agentLog: { who: 'from', agent: { no: "read what agents did through Laki (the user's to look back at)" }, remote: 'answer', read: true },
  agentModels: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  agentUpdate: { who: 'from', agent: { no: "update an agent's CLI (the user does, in Settings › Agents & profiles)" }, remote: 'no' },
  agentVersions: { who: 'open', agent: 'ok', remote: 'answer' },
  aiAnswer: { who: 'from', agent: { no: "answer Laki AI's questions" }, remote: 'answer' },
  aiAsk: { who: 'from', agent: 'own', remote: 'answer' },
  aiChatRm: { who: 'from', agent: { no: "open, delete or change the user's Laki AI chats" }, remote: 'full' },
  aiChats: { who: 'from', agent: { no: "open, delete or change the user's Laki AI chats" }, remote: 'answer', read: true },
  aiContinue: { who: 'from', agent: { no: "open, delete or change the user's Laki AI chats" }, remote: 'answer' },
  aiCredits: { who: 'from', agent: { no: "read Laki AI's OpenRouter credits and spend (the user's)" }, remote: 'answer', read: true },
  aiEndpointKey: { who: 'from', agent: { no: "set Laki AI's endpoint key" }, remote: 'no' },
  aiEndpointTest: { who: 'from', agent: { no: "call Laki AI's endpoint with the user's key" }, remote: 'no' },
  aiHelp: { who: 'open', agent: 'ok', remote: 'full' },
  aiImage: { who: 'from', agent: { no: "read a picture from the user's Laki AI chats" }, remote: 'answer', read: true },
  aiKey: { who: 'from', agent: { no: "read or set Laki AI's key" }, remote: 'no' },
  aiNew: { who: 'from', agent: 'ok', remote: 'answer' },
  aiOpen: { who: 'from', agent: { no: "open, delete or change the user's Laki AI chats" }, remote: 'answer' },
  aiOpenApp: { who: 'from', agent: 'ok', remote: 'no' }, // remote no: an app opened
  aiPermission: { who: 'open', agent: 'ok', remote: 'full' },
  aiQuestion: { who: 'open', agent: 'ok', remote: 'full', telegram: 'answer' }, // telegram: Laki AI's laki_ask, a plain question only (never one Laki acts on, on Yes)
  aiShot: { who: 'from', agent: 'ok', remote: 'no' }, // remote no: an app's window
  aiState: { who: 'from', agent: 'ok', remote: 'answer', read: true },
  aiStop: { who: 'from', agent: 'ok', remote: 'answer' },
  aiUnqueue: { who: 'from', agent: { no: "open, delete or change the user's Laki AI chats" }, remote: 'answer' },
  alertAnswer: { who: 'from', agent: { no: "answer the user's alert (they pick on its card)" }, remote: 'answer' },
  alertShow: { who: 'from', agent: 'ok', remote: 'full' },
  answer: { who: 'from', agent: { no: "answer an agent's question" }, remote: 'answer', telegram: 'answer' },
  apps: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  archivedKeep: { who: 'from', agent: { no: "keep an archived workspace from being deleted (the user does, on Laki's notice)" }, remote: 'full' },
  artifactAllow: { who: 'from', agent: { no: "let a report's page load from another host (the user does, in the viewer)" }, remote: 'answer' }, // S18, answer: Allow for this report, from the phone's viewer (Always is settingsSet's, gated as it is)
  artifactHosts: { who: 'from', agent: { no: "read what a report's page loads (the user's viewer asks)" }, remote: 'answer' }, // S18, answer: the viewer's bar on the phone too
  artifactList: { who: 'from', agent: 'own', remote: 'answer', read: true },
  askExplain: { who: 'from', agent: { no: "explain the user's ask (an agent spends no Laki AI on its own asks)" }, remote: 'answer' }, // answer: the ? on an ask's card, it reads, it answers nothing
  baseBranches: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  baseSync: { who: 'from', agent: { no: "move the user's base branch (the user does: New workspace's Sync)" }, remote: 'full' },
  bgGet: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  bgOutput: { who: 'from', agent: { no: "read a background task's output (laki screen reads what a tab shows)" }, remote: 'answer', read: true },
  bgSet: { who: 'from', agent: { no: "set the app's background picture (it could look like a dialog)" }, remote: 'full' },
  blame: { who: 'from', agent: 'own', remote: 'answer', read: true },
  branchCard: { who: 'from', agent: { no: "keep a workspace's branch change or switch back (the user's, on its card)" }, remote: 'no' },
  branches: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  browse: { who: 'open', agent: 'ok', remote: 'full' },
  browseDone: { who: 'open', agent: 'ok', remote: 'full' },
  browserGateLog: { who: 'from', agent: { no: "read the agent browser's decisions (the user's, in Settings)" }, remote: 'no' },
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
  chatSearch: { who: 'from', agent: { no: "search the user's chats (laki screen reads what one tab shows)" }, remote: 'answer', read: true, telegram: 'answer' }, // telegram: /find
  checkAgain: { who: 'from', agent: { no: 'run the Done check (its scripts run as the user)' }, remote: 'full' },
  checkStop: { who: 'from', agent: { no: 'stop the Done check' }, remote: 'full' },
  cliInstall: { who: 'from', agent: { no: 'install the laki command on PATH (the user does, in Settings › General)' }, remote: 'no' },
  cliRemove: { who: 'from', agent: { no: 'remove the laki command from PATH' }, remote: 'no' },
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
  dataRestore: { who: 'from', agent: { no: "restore the user's data from a backup (the user does: laki restore, Settings › General)" }, remote: 'no' },
  dbRead: { who: 'from', agent: 'own', remote: 'answer', read: true },
  detach: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  device: { who: 'open', agent: 'ok', remote: 'no' }, // remote no: an app's window
  diagnostics: { who: 'from', agent: { no: 'read the diagnostics (they hold the logs)' }, remote: 'no' },
  diff: { who: 'from', agent: 'own', remote: 'answer', read: true, telegram: 'answer', client: { scope: 'read', ws: 'ws' } },
  diskTidy: { who: 'from', agent: { no: 'delete kept turns, storage folders or archives (the user does, in Settings › Resources)' }, remote: 'no' },
  diskUsage: { who: 'from', agent: { no: "read what takes room on the user's disk (Settings › Resources)" }, remote: 'answer', read: true },
  dndSet: { who: 'from', agent: { no: "silence the user's notifications (Do not disturb is theirs)" }, remote: 'full', telegram: 'answer' },
  doctor: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  elicitAnswer: { who: 'from', agent: { no: "answer an MCP server's question (the user does, on its card)" }, remote: 'answer' },
  events: { who: 'from', agent: 'ok', remote: 'no' },
  failDismiss: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  fileNew: { who: 'from', agent: 'own', remote: 'full' },
  fileRead: { who: 'from', agent: 'own', remote: 'answer', read: true },
  fileSave: { who: 'open', agent: 'ok', remote: 'full' },
  fileSearch: { who: 'from', agent: 'own', remote: 'answer', read: true },
  fileSearchAll: { who: 'from', agent: { no: "search every workspace's files (its own: fileSearch)" }, remote: 'answer', read: true },
  fileUndo: { who: 'from', agent: 'own', remote: 'full' },
  fileWeb: { who: 'from', agent: 'own', remote: 'answer', read: true },
  fileWrite: { who: 'from', agent: 'own', remote: 'full' },
  files: { who: 'from', agent: 'own', remote: 'answer', read: true },
  flowAnswer: { who: 'from', agent: { no: "answer a workflow's question" }, remote: 'answer' },
  flowDraft: { who: 'from', agent: 'own', remote: 'full' },
  flowEvent: { who: 'caller', agent: 'ok', remote: 'full' },
  flowExport: { who: 'from', agent: { no: "export the user's workflow (the user shares it: its ⋯ › Share…)" }, remote: 'full' },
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
  flowStop: { who: 'from', agent: 'ok', remote: 'full' },
  flowTest: { who: 'from', agent: { no: "test a workflow's block (a model call or a webhook, as the user)" }, remote: 'full' },
  flowTrash: { who: 'open', agent: 'ok', remote: 'full' },
  flowTrust: { who: 'caller', agent: 'ok', remote: 'full' },
  flowTrustDiff: { who: 'from', agent: { no: 'read the text the user allowed a workflow at (it would shape its change to it)' }, remote: 'answer', read: true }, // answer: the trust sheet's diff, it reads
  flowWaitEnd: { who: 'from', agent: { no: "continue or cancel a workflow run's wait (the user does, from the run)" }, remote: 'full' },
  folderMove: { who: 'from', agent: { no: "change a project's or a worktree's folder (the user does, from its card)" }, remote: 'no' },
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
  hunkRedo: { who: 'from', agent: 'own', remote: 'full' },
  hunkUndo: { who: 'from', agent: 'own', remote: 'full' },
  imageRead: { who: 'from', agent: { no: "read a picture anywhere on this Mac (the hover card's; its own files: fileRead)" }, remote: 'no' },
  imageSave: { who: 'open', agent: 'ok', remote: 'answer' },
  input: { who: 'from', agent: 'own', remote: 'full' },
  issueComment: { who: 'from', agent: { no: 'comment on an issue as you' }, remote: 'full' },
  issueList: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  issueView: { who: 'from', agent: { no: "read an issue's whole thread (anyone's words: it reaches an agent fenced, by Send to the agent)" }, remote: 'answer', read: true },
  kcWrapped: { who: 'from', agent: { no: "answer a Keychain value's wrap (Laki's window does)" }, remote: 'no' },
  kcWrapper: { who: 'from', agent: { no: "wrap the Keychain's values (Laki's window does)" }, remote: 'no' },
  keptList: { who: 'open', agent: 'ok', remote: 'answer' },
  keptOpen: { who: 'from', agent: { no: "open a file on the user's Mac (the user does, from Settings › Resources)" }, remote: 'no' },
  keptRm: { who: 'from', agent: { no: 'delete the kept artifacts of deleted workspaces (the user does, in Settings › Resources)' }, remote: 'no' },
  layoutMove: { who: 'open', agent: 'ok', remote: 'full' },
  layoutSet: { who: 'open', agent: 'ok', remote: 'full' },
  limits: { who: 'from', agent: 'ok', remote: 'answer', read: true },
  linkRm: { who: 'from', agent: { no: "take a kept link off (the user's, in the gallery)" }, remote: 'full' },
  load: { who: 'open', agent: 'ok', remote: 'no' },
  logs: { who: 'from', agent: 'own', remote: 'answer', read: true },
  longStop: { who: 'from', agent: { no: "stop a turn from the user's notification" }, remote: 'full' },
  mcpAppCall: { who: 'from', agent: { no: "run an MCP App's tool (the user allows each, in the Reader)" }, remote: 'full' },
  mcpImport: { who: 'from', agent: { no: "read the agents' own MCP servers or copy them into Laki's (the user's, in Settings)" }, remote: 'no' },
  mcpShareLogs: { who: 'from', agent: { no: "read a shared MCP server's log (the user's, in Settings)" }, remote: 'no' },
  mcpSignIn: { who: 'from', agent: { no: "signing an agent's MCP server in is yours" }, remote: 'full' },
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
  overlapCheck: { who: 'from', agent: 'own', remote: 'answer', read: true },
  passkeyChallenge: { who: 'from', agent: { no: "use remote access's passkeys (a paired device's)" }, remote: 'answer', read: true },
  passkeyOptions: { who: 'from', agent: { no: "use remote access's passkeys (a paired device's)" }, remote: 'answer', read: true },
  passkeyPin: { who: 'from', agent: { no: "use remote access's passkeys (a paired device's)" }, remote: 'answer', read: true },
  passkeyRegister: { who: 'from', agent: { no: "use remote access's passkeys (a paired device's)" }, remote: 'answer', read: true },
  passkeyUnlock: { who: 'from', agent: { no: "use remote access's passkeys (a paired device's)" }, remote: 'answer', read: true },
  ping: { who: 'open', agent: 'ok', remote: 'answer', read: true, client: { scope: 'read', ws: null } },
  planEdit: { who: 'open', agent: 'ok', remote: 'full' },
  planFile: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  planFileRm: { who: 'from', agent: 'ok', remote: 'full' },
  planGet: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  planList: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  planNew: { who: 'open', agent: 'ok', remote: 'full' },
  planRm: { who: 'from', agent: 'ok', remote: 'full' },
  planSave: { who: 'from', agent: 'ok', remote: 'full' },
  planUndo: { who: 'open', agent: 'ok', remote: 'full' },
  planUpload: { who: 'open', agent: 'ok', remote: 'full' },
  planWrite: { who: 'open', agent: 'ok', remote: 'full' },
  portKill: { who: 'from', agent: 'own', remote: 'full' },
  prAct: { who: 'from', agent: 'own', remote: 'full', telegram: 'control', client: { scope: 'ship', ws: 'ws' } },
  prAttach: { who: 'from', agent: 'own', remote: 'full' },
  prComment: { who: 'from', agent: { no: 'comment on a PR as you' }, remote: 'full' },
  prCosts: { who: 'from', agent: { no: "read every workspace's cost and name (the Usage page's: yours)" }, remote: 'answer', read: true },
  prDetach: { who: 'from', agent: 'own', remote: 'full' },
  prDiff: { who: 'from', agent: 'own', remote: 'answer', read: true },
  prDraft: { who: 'from', agent: 'own', remote: 'full' },
  prFile: { who: 'from', agent: 'own', remote: 'answer', read: true },
  prFiles: { who: 'from', agent: 'own', remote: 'answer', read: true },
  prFix: { who: 'from', agent: 'own', remote: 'full' },
  prLabel: { who: 'from', agent: 'own', remote: 'full' },
  prLabels: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  prList: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  prLog: { who: 'from', agent: 'own', remote: 'answer', read: true },
  prRefresh: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  prReview: { who: 'from', agent: { no: 'post a PR review as you' }, remote: 'full' },
  prSay: { who: 'from', agent: { no: 'comment on a PR as you' }, remote: 'full' },
  prTalk: { who: 'from', agent: { no: "read everyone's PR conversation (only trusted reviewers' go to agents)" }, remote: 'answer', read: true },
  prThreadReply: { who: 'from', agent: { no: 'reply on a PR review thread as you' }, remote: 'full' },
  prThreadResolve: { who: 'from', agent: { no: 'resolve a PR review thread as you' }, remote: 'full' },
  prThreads: { who: 'from', agent: 'own', remote: 'answer', read: true },
  prViewed: { who: 'from', agent: { no: "mark a PR's files viewed as you" }, remote: 'full' },
  presence: { who: 'from', agent: { no: 'say whether the user is at the Mac (phone pushes follow it)' }, remote: 'no' },
  presetSave: { who: 'from', agent: 'ok', remote: 'no' }, // remote no: a profile's args and env, as REMOTE_KEYS' presets
  progress: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  projectAdd: { who: 'from', agent: 'own', remote: 'full' },
  projectArchive: { who: 'from', agent: { no: 'archive or bring back a project (the user does, from its menu or Settings)' }, remote: 'full' },
  projectClone: { who: 'from', agent: { no: 'clone a repository onto this Mac (the user does: Clone a repository)' }, remote: 'no' },
  projectFile: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  projectNetAllow: { who: 'from', agent: { no: 'change the hosts a sandboxed agent may reach (the user does, from its card)' }, remote: 'no' },
  projectNew: { who: 'from', agent: { no: 'make a new project folder on this Mac (the user does: New project)' }, remote: 'no' },
  projectRm: { who: 'from', agent: 'own', remote: 'full' },
  projectSet: { who: 'from', agent: 'own', remote: 'full' },
  projectTrust: { who: 'from', agent: 'own', remote: 'full' },
  promptBlame: { who: 'from', agent: { no: "have Laki AI find which of the user's messages asked for a change (a diff hunk's Prompt?: it spends the user's AI money)" }, remote: 'answer' }, // answer: a diff hunk's Prompt?, it reads (its Revise & send fix is a send)
  promptImprove: { who: 'from', agent: { no: "have Laki AI rewrite the user's draft (a prompt box's ✨: it spends the user's AI money)" }, remote: 'full' },
  promptQuestions: { who: 'from', agent: { no: "ask Laki AI what a task leaves open (the New workspace page's Ask me first: it spends the user's AI money)" }, remote: 'full' },
  prompts: { who: 'from', agent: { no: "read the user's prompt history" }, remote: 'answer', read: true },
  proofShot: { who: 'from', agent: { no: "add to a turn's proof (Laki's Preview takes its picture)" }, remote: 'no' },
  queueClear: { who: 'from', agent: 'ok', remote: 'full' },
  queueNow: { who: 'from', agent: 'own', remote: 'full' },
  queueResume: { who: 'from', agent: 'ok', remote: 'full' },
  queueSet: { who: 'from', agent: 'ok', remote: 'full' },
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
  scheduleRelease: { who: 'from', agent: { no: "start a fork's held run (the user does: Run it)" }, remote: 'full' },
  scheduleRm: { who: 'from', agent: 'own', remote: 'full' },
  scheduleRun: { who: 'from', agent: { no: 'run a scheduled task now' }, remote: 'full' },
  scheduleSet: { who: 'from', agent: 'own', remote: 'no' }, // remote no: S11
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
  shipDraft: { who: 'from', agent: { no: "read the Ship sheet's draft (it quotes the tab's chat)" }, remote: 'full' }, // no client's (an agent's no): it quotes the tab's chat
  show: { who: 'from', agent: 'ok', remote: 'full' },
  showDone: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  shutdown: { who: 'from', agent: { no: "stop Laki's daemon (every agent's session with it)" }, remote: 'no' },
  sideAsk: { who: 'from', agent: { no: "ask in the user's side chat (laki ask asks another agent)" }, remote: 'full' },
  sideNew: { who: 'from', agent: { no: "start the user's side chat over" }, remote: 'full' },
  sideState: { who: 'from', agent: { no: "read the user's side chat" }, remote: 'answer', read: true },
  signIn: { who: 'from', agent: { no: 'signing an agent in is yours' }, remote: 'full' },
  sim: { who: 'open', agent: 'ok', remote: 'full' },
  skillOpen: { who: 'from', agent: { no: "open a file in the user's editor (the user does, from the context meter)" }, remote: 'no' },
  skillSet: { who: 'from', agent: { no: "turn Laki's agent skills on or off (the user does, in Settings › Agents & profiles)" }, remote: 'no' },
  skills: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  sourceGuess: { who: 'from', agent: 'own', remote: 'answer', read: true },
  speakSum: { who: 'from', agent: { no: "have Laki AI sum up an answer to read out (the talk pill's conversation: it spends the user's AI money)" }, remote: 'no' },
  stackMove: { who: 'from', agent: { no: 'move a stack of workspaces onto their new bases and push them again (the user does: its next step)' }, remote: 'full' },
  state: { who: 'open', agent: 'ok', remote: 'answer', read: true, telegram: 'answer', client: { scope: 'read', ws: null } },
  stateOwn: { who: 'from', agent: { no: "read the view's secrets (remote access's link and PIN, the phone webhook, env values)" }, remote: 'no' },
  stopAll: { who: 'from', agent: { no: "stop every agent's turn (the user does: Stop all agents)" }, remote: 'full', telegram: 'control' },
  storageInfo: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  studioChatRm: { who: 'from', agent: { no: "open, delete or change the user's Laki AI chats" }, remote: 'full' },
  studioChats: { who: 'from', agent: { no: "open, delete or change the user's Laki AI chats" }, remote: 'answer', read: true },
  suggest: { who: 'from', agent: 'ok', remote: 'no' },
  suggestAnswer: { who: 'from', agent: { no: 'start or dismiss a suggested task (the user picks, on its card)' }, remote: 'full' },
  tabAccount: { who: 'from', agent: { no: "move a tab to another of the user's accounts (the user does, from the tab)" }, remote: 'no' },
  tabBell: { who: 'from', agent: { no: "set a bell (you do: laki bell, a tab's menu)" }, remote: 'full' },
  tabClose: { who: 'from', agent: 'own', remote: 'full' },
  tabDraft: { who: 'from', agent: 'own', remote: 'answer' },
  tabFocus: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  tabHandover: { who: 'from', agent: { no: 'hand its chat to another agent (the user does, from the tab)' }, remote: 'full' },
  tabMode: { who: 'from', agent: 'own', remote: 'full' },
  tabNew: { who: 'caller', agent: 'own', remote: 'answer', client: { scope: 'create', ws: 'ws' } },
  tabPath: { who: 'from', agent: { no: "find a file by a terminal's folder (the user's ⌘-click)" }, remote: 'no' },
  tabReopen: { who: 'from', agent: 'own', remote: 'full' },
  tabSet: { who: 'from', agent: 'own', remote: 'full' },
  tabSleep: { who: 'from', agent: { no: 'put a tab to sleep (the user does, from the tab)' }, remote: 'full' },
  tabSnooze: { who: 'from', agent: { no: "snooze or dismiss what's in the user's Needs you" }, remote: 'answer' },
  tabUnbox: { who: 'from', agent: { no: 'restart a tab outside its sandbox (the user does, from its card)' }, remote: 'no' },
  tabWake: { who: 'open', agent: 'ok', remote: 'full' },
  telegramLog: { who: 'from', agent: { no: 'read what was done from Telegram' }, remote: 'no' },
  telegramPair: { who: 'from', agent: { no: 'pair a Telegram chat with Laki (its code would let anyone in)' }, remote: 'no' },
  telegramSet: { who: 'from', agent: { no: "set up the user's Telegram bot, its level or pairing (the user does, in Settings › Telegram)" }, remote: 'no' },
  telegramTest: { who: 'from', agent: { no: 'send a push to Telegram (Settings › Telegram)' }, remote: 'no' },
  termAnswer: { who: 'from', agent: { no: "allow a terminal to act as the user (they do, in Laki's window)" }, remote: 'no' },
  termList: { who: 'from', agent: { no: 'list the terminals the user allowed' }, remote: 'no' },
  termRevoke: { who: 'from', agent: { no: 'revoke a terminal the user allowed (they do, in Settings › Security)' }, remote: 'no' },
  termShells: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  ticketMint: { who: 'from', agent: { no: "make a Touch ID ticket (Laki's window does, as you touch it)" }, remote: 'no' },
  timer: { who: 'open', agent: 'ok', remote: 'answer' },
  todoAdd: { who: 'open', agent: 'ok', remote: 'full' },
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
  turnUndo: { who: 'from', agent: { no: "undo an agent's turn (the user does, from its card)" }, remote: 'full' },
  uiDo: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  uiReset: { who: 'from', agent: { no: "reset the user's settings and turn every extension off" }, remote: 'no' },
  unanswered: { who: 'from', agent: { no: "answer or dismiss a question an agent moved past, or set how long they're kept (the user does, in Needs you)" }, remote: 'answer' },
  uninstall: { who: 'from', agent: { no: 'uninstall Laki (the user does, in Settings › General › Developer or laki uninstall)' }, remote: 'no' },
  unread: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  updateIdle: { who: 'caller', agent: 'own', remote: 'full' },
  usage: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  usageDays: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  view: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  voiceModels: { who: 'open', agent: 'ok', remote: 'answer', read: true },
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
  widgetGrantRm: { who: 'from', agent: 'own', remote: 'full' },
  widgetLog: { who: 'open', agent: 'ok', remote: 'full' },
  widgetLogClear: { who: 'from', agent: 'ok', remote: 'full' },
  widgetLogs: { who: 'open', agent: 'ok', remote: 'answer', read: true },
  widgetMock: { who: 'open', agent: 'ok', remote: 'no' },
  widgetNew: { who: 'from', agent: 'ok', remote: 'no' },
  widgetPush: { who: 'open', agent: 'ok', remote: 'full' },
  widgetReload: { who: 'open', agent: 'ok', remote: 'full' },
  widgetRemix: { who: 'open', agent: 'ok', remote: 'no' },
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
  wsBase: { who: 'from', agent: { no: "change a workspace's base branch (what its diff and reviews compare with; the user does, from Changes)" }, remote: 'full' },
  wsFan: { who: 'caller', agent: 'own', remote: 'full', client: { scope: 'create', ws: 'project' } },
  wsFork: { who: 'from', agent: 'own', remote: 'full' },
  wsNew: { who: 'caller', agent: 'own', remote: 'answer', telegram: 'control', client: { scope: 'create', ws: 'project' } },
  wsPeek: { who: 'from', agent: 'own', remote: 'answer', read: true, client: { scope: 'read', ws: 'id' } },
  wsRepair: { who: 'from', agent: { no: 'repair a broken worktree (you do, from its card)' }, remote: 'no' },
  wsRestack: { who: 'from', agent: { no: 'move a stacked workspace onto its new base and push it again (the user does: its next step)' }, remote: 'full' },
  wsRestore: { who: 'open', agent: 'ok', remote: 'full' },
  wsRm: { who: 'from', agent: 'own', remote: 'full', client: { scope: 'remove', ws: 'id' } },
  wsSet: { who: 'from', agent: 'own', remote: 'answer' },
  wsSpend: { who: 'from', agent: 'own', remote: 'answer', read: true },
  wsStat: { who: 'from', agent: 'own', remote: 'answer', read: true, client: { scope: 'read', ws: 'ws' } },
  wsTools: { who: 'from', agent: { no: "change a workspace's MCP servers and skills (the user does: its Tools…)" }, remote: 'answer' },
  wsTrashList: { who: 'from', agent: { no: 'read the deleted workspaces the user can bring back' }, remote: 'full' },
  wsTrashRestore: { who: 'from', agent: { no: 'bring back a deleted workspace (the user does, from Settings › Resources)' }, remote: 'full' },
  wsTrashRm: { who: 'from', agent: { no: "empty the deleted workspaces' trash (the user does, in Settings › Resources)" }, remote: 'no' },
  wsUpdate: { who: 'from', agent: 'own', remote: 'full' },
  ...Object.fromEntries(TICKS.map(k => [k, TICK_GATE])),
}
// the sets each gate reads, from GATES. A value outside its field's lands in none (main.ts throws as it loads); a missing
// telegram or client is a refusal
export function derive() {
  const rows = Object.entries(GATES)
  const names = (f: (g: Gate) => boolean) => new Set(rows.filter(([, g]) => f(g)).map(([k]) => k))
  const pick = <T>(f: (g: Gate) => T | undefined) => Object.fromEntries(rows.flatMap(([k, g]) => (v => (v === undefined ? [] : [[k, v] as const]))(f(g)))) as Record<string, T>
  return {
    FROM: new Set([...names(g => g.who === 'from'), 'attach']), // attach: a WebSocket's message, no api method (main.ts: its from for crossAsk)
    CALLER: names(g => g.who === 'caller'),
    OPEN: names(g => g.who === 'open'),
    AGENT_OK: names(g => g.agent === 'ok'),
    AGENT_OWN: names(g => g.agent === 'own'),
    AGENT_NO: pick(g => (typeof g.agent === 'object' && typeof g.agent.no === 'string' && g.agent.no ? g.agent.no : undefined)),
    REMOTE_OK: names(g => g.remote === 'answer' || g.remote === 'full'),
    REMOTE_NO: names(g => g.remote === 'no'),
    ANSWER_OK: names(g => g.remote === 'answer'),
    ANSWER_NO: names(g => g.remote === 'full' || g.remote === 'no'),
    READS: names(g => g.read === true),
    TELEGRAM_OK: pick(g => (g.telegram === 'answer' || g.telegram === 'control' ? g.telegram : undefined)),
    CLIENT_READ: names(g => g.client?.scope === 'read'),
    CLIENT_SCOPE: Object.fromEntries(CLIENT_SCOPES.map(s => [s, Object.keys(GATES).filter(k => GATES[k].client?.scope === s)])) as Record<(typeof CLIENT_SCOPES)[number], string[]>,
    CLIENT_WS: pick(g => g.client?.ws),
  }
}

// AGENT_NO: the user's alone, each with why (main.ts' agentNo: "an agent can't …: it's the user's (ask them)")
export const AGENT_NO: Record<string, string> = { prCosts: "read every workspace's cost and name (the Usage page's: yours)", wsRestack: 'move a stacked workspace onto its new base and push it again (the user does: its next step)', stackMove: 'move a stack of workspaces onto their new bases and push them again (the user does: its next step)', wsTrashList: "read the deleted workspaces the user can bring back", wsTrashRestore: 'bring back a deleted workspace (the user does, from Settings › Resources)',
  wsTrashRm: "empty the deleted workspaces' trash (the user does, in Settings › Resources)", artifactHosts: "read what a report's page loads (the user's viewer asks)", fileSearchAll: "search every workspace's files (its own: fileSearch)",
  artifactAllow: "let a report's page load from another host (the user does, in the viewer)",
  flowTrustDiff: "read the text the user allowed a workflow at (it would shape its change to it)",
  suggestAnswer: 'start or dismiss a suggested task (the user picks, on its card)',
  unanswered: "answer or dismiss a question an agent moved past, or set how long they're kept (the user does, in Needs you)",
  branchCard: "keep a workspace's branch change or switch back (the user's, on its card)",
  mcpImport: "read the agents' own MCP servers or copy them into Laki's (the user's, in Settings)",
  mcpShareLogs: "read a shared MCP server's log (the user's, in Settings)",
  askExplain: "explain the user's ask (an agent spends no Laki AI on its own asks)", tabSnooze: "snooze or dismiss what's in the user's Needs you", reviewSteps: "walk the user through a diff (it spends the user's Laki AI)",
  aiCredits: "read Laki AI's OpenRouter credits and spend (the user's)", scheduleCopy: 'duplicate a scheduled task (the user does, in Scheduled tasks)',
  promptQuestions: "ask Laki AI what a task leaves open (the New workspace page's Ask me first: it spends the user's AI money)",
  speakSum: "have Laki AI sum up an answer to read out (the talk pill's conversation: it spends the user's AI money)",
  promptImprove: "have Laki AI rewrite the user's draft (a prompt box's ✨: it spends the user's AI money)",
  promptBlame: "have Laki AI find which of the user's messages asked for a change (a diff hunk's Prompt?: it spends the user's AI money)",
  baseSync: "move the user's base branch (the user does: New workspace's Sync)",
  tabPath: "find a file by a terminal's folder (the user's ⌘-click)",
  issueView: "read an issue's whole thread (anyone's words: it reaches an agent fenced, by Send to the agent)",
  issueComment: "comment on an issue as you",
  gitTidy: "tidy a project's git (the user does: Settings › Resources › Disk, Tidy now)",
  goalSet: "set or raise an agent's goal (the user does, from its tab's menu)", goalClear: "clear an agent's goal (the user does, from its band)",
  flowExport: "export the user's workflow (the user shares it: its ⋯ › Share…)", flowImport: 'import a workflow (the user does: Workflows › New › Import…)',
  flowImportSave: 'import a workflow (the user does: Workflows › New › Import…)',
  flowWaitEnd: "continue or cancel a workflow run's wait (the user does, from the run)",
  dataBackup: "back up the user's data (the user does: laki backup, Settings › General)",
  dataRestore: "restore the user's data from a backup (the user does: laki restore, Settings › General)", signIn: 'signing an agent in is yours', mcpSignIn: "signing an agent's MCP server in is yours",
  keptOpen: 'open a file on the user\'s Mac (the user does, from Settings › Resources)',
  keptRm: 'delete the kept artifacts of deleted workspaces (the user does, in Settings › Resources)',
  uninstall: 'uninstall Laki (the user does, in Settings › General › Developer or laki uninstall)',
  skillOpen: 'open a file in the user\'s editor (the user does, from the context meter)',
  secretKeep: "keep a secret from a prompt box (the user does, as they paste one)", folderMove: "change a project's or a worktree's folder (the user does, from its card)", wsRepair: 'repair a broken worktree (you do, from its card)',
  tabBell: 'set a bell (you do: laki bell, a tab\'s menu)', remoteKeep: 'keep remote access on', clientLog: "read what a trusted client did",
  clientAdd: 'add a trusted client (an app outside Laki with a token of its own)', clientRotate: "rotate a trusted client's token or change its scopes",
  clientRm: 'revoke a trusted client', clientList: 'list trusted clients', clientAnswer: 'allow a trusted client',
  chatSearch: "search the user's chats (laki screen reads what one tab shows)", mergeQueueStart: 'start a merge queue (the user does, from the Board)',
  mergeQueueStop: 'stop a merge queue (the user does, from the Board)', reviewMark: "mark the user's review (Since I reviewed is theirs)",
  reviewNotesGet: "read or change the user's unsent review comments", reviewNotesSet: "read or change the user's unsent review comments",
  archivedKeep: "keep an archived workspace from being deleted (the user does, on Laki's notice)",
  kcWrapper: "wrap the Keychain's values (Laki's window does)", kcWrapped: "answer a Keychain value's wrap (Laki's window does)",
  termAnswer: 'allow a terminal to act as the user (they do, in Laki\'s window)', termList: "list the terminals the user allowed",
  termRevoke: "revoke a terminal the user allowed (they do, in Settings › Security)", screenLock: 'say the Mac locked (remote access follows it)', presence: "say whether the user is at the Mac (phone pushes follow it)",
  safeOff: "leave safe mode (the user does, from its banner)", remoteLog: "read what was done over remote access", agentLog: "read what agents did through Laki (the user's to look back at)", agentCalls: "read what agents call through Laki (the user's)",
  ticketMint: "make a Touch ID ticket (Laki's window does, as you touch it)", diskUsage: "read what takes room on the user's disk (Settings › Resources)",
  diskTidy: "delete kept turns, storage folders or archives (the user does, in Settings › Resources)",
  shipDraft: "read the Ship sheet's draft (it quotes the tab's chat)",
  aiChats: "open, delete or change the user's Laki AI chats", aiOpen: "open, delete or change the user's Laki AI chats",
  aiChatRm: "open, delete or change the user's Laki AI chats", aiUnqueue: "open, delete or change the user's Laki AI chats",
  aiContinue: "open, delete or change the user's Laki AI chats", studioChatRm: "open, delete or change the user's Laki AI chats",
  voiceText: "use the user's voice transcription", voiceWords: "read the user's voice vocabulary", browserGateLog: "read the agent browser's decisions (the user's, in Settings)", voiceSuggest: "read words from the user's prompts", stateOwn: "read the view's secrets (remote access's link and PIN, the phone webhook, env values)",
  stopAll: "stop every agent's turn (the user does: Stop all agents)", dndSet: "silence the user's notifications (Do not disturb is theirs)",
  projectClone: 'clone a repository onto this Mac (the user does: Clone a repository)', projectNew: 'make a new project folder on this Mac (the user does: New project)', longStop: "stop a turn from the user's notification",
  imageRead: "read a picture anywhere on this Mac (the hover card's; its own files: fileRead)", prompts: "read the user's prompt history",
  chatList: "list the user's chats outside Laki", chatImport: "open the user's chats as tabs (the user does, from the project's menu)",
  sideAsk: "ask in the user's side chat (laki ask asks another agent)", turnUndo: "undo an agent's turn (the user does, from its card)",
  turnRewind: "rewind a workspace's files (the user does, from a turn's menu)", turnFork: 'start a workspace from a kept turn (the user does)', contextExcise: "fork a chat with its tool outputs cut (the user does, in Info's Where it went)",
  tabHandover: 'hand its chat to another agent (the user does, from the tab)', secretGive: 'give a secret (the user types it)', elicitAnswer: "answer an MCP server's question (the user does, on its card)", wsTools: "change a workspace's MCP servers and skills (the user does: its Tools…)", secretForget: 'forget a kept secret (the user does, in Settings)',
  alertAnswer: "answer the user's alert (they pick on its card)", widgetToolAnswer: 'answer what Laki asks', aiAnswer: "answer Laki AI's questions",
  answer: "answer an agent's question", widgetFileSave: "edit an extension's files", widgetTerm: "start an extension's terminal (the user's window shows it)",
  widgetFromTerm: "make an extension from a terminal's command and what it printed (the user does, from the tab)", remoteStart: 'start remote access',
  memoryCompact: 'compact memories (they go to a model)', prReview: 'post a PR review as you', prComment: 'comment on a PR as you',
  prSay: 'comment on a PR as you', prThreadReply: 'reply on a PR review thread as you', prThreadResolve: 'resolve a PR review thread as you', prTalk: "read everyone's PR conversation (only trusted reviewers' go to agents)",
  chatRead: "read a tab's chat (laki screen reads what it shows)", shutdown: "stop Laki's daemon (every agent's session with it)",
  checkAgain: "run the Done check (its scripts run as the user)", checkStop: 'stop the Done check',
  proofShot: "add to a turn's proof (Laki's Preview takes its picture)",
  worktreeImport: "import worktrees as workspaces (a delete removes their folder; the user does, from the project's menu)",
  bgSet: "set the app's background picture (it could look like a dialog)", sideNew: "start the user's side chat over",
  uiReset: "reset the user's settings and turn every extension off", projectArchive: 'archive or bring back a project (the user does, from its menu or Settings)',
  mcpAppCall: "run an MCP App's tool (the user allows each, in the Reader)",
  agentUpdate: "update an agent's CLI (the user does, in Settings › Agents & profiles)",
  bgOutput: "read a background task's output (laki screen reads what a tab shows)",
  wsBase: "change a workspace's base branch (what its diff and reviews compare with; the user does, from Changes)",
  tabAccount: "move a tab to another of the user's accounts (the user does, from the tab)",
  accountRm: "remove one of the user's accounts (its sign-in goes with it)", quotaSourceSet: 'add or change a quota source (a URL Laki asks with a token of yours)', quotaSourceRm: 'remove a quota source', hookAdd: 'add a webhook (what outsiders can start)', hookRm: 'remove a webhook',
  hookSecret: "read a webhook's secret", hookExpose: 'put the webhook server on the internet',
  gateRestart: 'restart tabs to put them under a tool gate (the user does, from the extension or the tab)',
  tabUnbox: 'restart a tab outside its sandbox (the user does, from its card)',
  projectNetAllow: "change the hosts a sandboxed agent may reach (the user does, from its card)",
  shareStart: "share a tab's page with anyone who has its link (the user does, from the tab)", aiKey: "read or set Laki AI's key",
  aiEndpointKey: "set Laki AI's endpoint key", aiEndpointTest: "call Laki AI's endpoint with the user's key",
  cliInstall: 'install the laki command on PATH (the user does, in Settings › General)', cliRemove: 'remove the laki command from PATH',
  remoteStop: 'stop remote access', remotePair: "pair a device with remote access", remoteDeviceRm: "revoke remote access's devices",
  remoteDeviceSet: "change a remote device's access", webhookTest: 'send a push to a webhook (Settings › Phone pushes)',
  telegramSet: "set up the user's Telegram bot, its level or pairing (the user does, in Settings › Telegram)",
  telegramPair: "pair a Telegram chat with Laki (its code would let anyone in)", telegramTest: 'send a push to Telegram (Settings › Telegram)',
  telegramLog: 'read what was done from Telegram',
  resourceStop: 'stop what Settings › Resources lists (Laki AI, remote access, shares, tunnels, extensions’ runs)',
  flowTest: "test a workflow's block (a model call or a webhook, as the user)", noteList: "read the user's notes", noteGet: "read the user's notes",
  noteFile: "read the user's notes", noteNew: "change the user's notes", noteSave: "change the user's notes", noteRestore: "change the user's notes",
  noteUpload: "change the user's notes", todoListGet: "read or change the user's To-dos", todoListSave: "read or change the user's To-dos",
  diagnostics: 'read the diagnostics (they hold the logs)', agentContext: "read what an agent sees (the user's rule files and MCP servers)",
  agentContextOpen: 'open a rule file in the editor', linkRm: "take a kept link off (the user's, in the gallery)", scheduleRun: 'run a scheduled task now',
  scheduleRelease: "start a fork's held run (the user does: Run it)", flowFirst: 'move a workflow run ahead of the queue',
  flowAnswer: "answer a workflow's question", prViewed: "mark a PR's files viewed as you", aiImage: "read a picture from the user's Laki AI chats",
  sideState: "read the user's side chat", studioChats: "open, delete or change the user's Laki AI chats",
  skillSet: "turn Laki's agent skills on or off (the user does, in Settings › Agents & profiles)", accountAdd: "add or sign in to one of the user's accounts",
  accountLogin: "add or sign in to one of the user's accounts", accountSet: "rename one of the user's accounts",
  tabSleep: 'put a tab to sleep (the user does, from the tab)', scriptLogs: "read every workspace's setup and teardown runs (development mode's)", passkeyOptions: "use remote access's passkeys (a paired device's)",
  passkeyRegister: "use remote access's passkeys (a paired device's)", passkeyChallenge: "use remote access's passkeys (a paired device's)",
  passkeyUnlock: "use remote access's passkeys (a paired device's)", passkeyPin: "use remote access's passkeys (a paired device's)",
  ...Object.fromEntries(TICKS.map(k => [k, TICK])) }
// AGENT_OWN: agentNo's and boxNo's own branches decide (its own tab, its own workspace, some params only)
export const AGENT_OWN = new Set(['wsFork', 'prFix', 'sourceGuess', 'wsPeek', 'wsStat', 'overlapCheck', 'prLog', 'fileWeb', 'logs', 'shareStop', 'tunnelStop', 'widgetGrantRm', 'canvasShot', 'canvasExport', 'canvasKeep', 'canvasMove', 'canvasRm', 'canvasPut', 'canvasRead', 'flowDraft', 'artifactList', 'wsSpend', 'files', 'fileRead', 'dbRead', 'diff', 'commitDiff', 'commits', 'blame', 'turnDiff', 'turnList', 'prFile', 'prDiff', 'prFiles', 'input', 'send', 'settingsSet', 'scheduleSet', 'updateIdle', 'projectSet', 'wsSet', 'projectTrust', 'memoryAdd', 'queueNow', 'tabMode', 'tabDraft', 'prAct', 'prDraft', 'prAttach', 'prDetach', 'prLabel', 'portKill', 'tabReopen', 'prThreads', 'fileSearch', 'wsNew', 'tabNew', 'aiAsk', 'tunnelStart', 'tabSet', 'fileWrite', 'fileNew', 'fileUndo', 'hunkUndo', 'hunkRedo', 'wsUpdate', 'tabClose', 'openIn', 'quickNew', 'run', 'projectAdd', 'wsRm', 'projectRm', 'scheduleRm', 'wsFan'])
// AGENT_OK: an agent may call it as it is (reads, its own work; a handler's own checks still hold: an ask in the app, a
// cross-workspace ask, by: 'agent')
export const AGENT_OK = new Set('load suggest events keptList agentVersions ping state clientWho agentModels memoryRm projectFile branches csMachines wsArchive doctor hooksSeen unread seen show showDone browse timer browseDone wsRestore layoutSet layoutMove tabFocus uiDo todoAdd todoRm memoryCompactLog cliState reminderAdd reminderSet reminderRm failDismiss hookList \
storageInfo presetSave apps termShells reorder imageSave bgGet fileSave progress alertShow noticeShow secretAsk prList prRefresh meme aiState aiQuestion aiShot aiOpenApp aiHelp aiPermission aiNew aiStop voiceModels queueClear queueSet queueResume hook worktreeList baseBranches skills agentCommands issueList \
usageDays prLabels ghCard device sim cloudflared usage limits accounts resources tabWake tunnelCheck ship screen resize view detach remoteCheck widgetRender widgetSet widgetLogs widgetLog widgetLogClear widgetFull widgetWhat widgetRun widgetRm widgetRestore widgetTrash widgetUndo widgetRemix widgetSlug widgetAction \
widgetStore widgetReload widgetFiles widgetWrite widgetPush widgetEmit widgetEvents widgetTools widgetToolCall widgetRuns widgetAnnotations widgetMock widgetDev widgetNew widgetCheck noteRm planList planNew planGet planSave planFile planUpload planWrite planEdit planUndo planFileRm planRm flowList flowSave flowTrust flowPause flowRm flowRestore flowTrash flowHistory flowRevert flowStart flowEvent flowStop \
flowHold flowGet flowForget'.split(' '))

// READ_METHODS: methods that change nothing of the user's (a screenshot's picture and a read's seen marks are Laki's own
// bookkeeping). An MCP tool marked does: 'read' (shared/tools.ts: MCP's readOnlyHint, which lets a client run it without
// asking) calls only these: test/read-tools.test.ts holds every read tool's run to them
export const READ_METHODS = new Set('state limits screen diff prList planList planGet planFile flowList widgetFiles widgetCheck widgetLogs widgetTools aiHelp aiShot'.split(' '))

// Telegram (telegram.ts tgHooks: main.ts' gate): what a message from the paired chat may make Laki do, and the level each
// needs. Anything else is refused, so a new method is never Telegram's by default. At Control: a new workspace, one
// tab's Stop (stopAll with its tab: never every turn) and a green PR's merge (prAct's merge only, asked twice in the
// chat). Never: Ship, archive or delete, settings, secrets, terminals and commands, remote access, anything behind Touch
// ID (test/telegram.test.ts). aiQuestion: Laki AI's laki_ask, a plain question only (never one Laki acts on, on Yes)
export const TELEGRAM_OK: Record<string, 'answer' | 'control'> = { answer: 'answer', send: 'answer', state: 'answer', screen: 'answer', diff: 'answer', chatRead: 'answer', chatSearch: 'answer', voiceText: 'answer', dndSet: 'answer', aiQuestion: 'answer', wsNew: 'control', stopAll: 'control', prAct: 'control' } // chatRead: a workspace card's last reply (and /find's Show more); chatSearch: /find; voiceText: a voice note heard

// remote access at Full (a phone's page): REMOTE_NO is what outlives its session or opens Laki wider: its own set-up and
// devices, secrets and keys, accounts, webhooks, extensions' files, what runs outside a workspace (a clone, the CLI's
// install, apps' windows: device's and Laki AI's aiShot, an app opened: aiOpenApp), the clock. hookAdd: a new webhook and its secret; presetSave: a profile's args and env, as
// REMOTE_KEYS' presets; hook: agents' own (hookWho); tunnelStart, scheduleSet: S11
export const REMOTE_NO = new Set(['speakSum', 'tabPath', 'canvasShot', 'wsTrashRm', 'load', 'voiceWords', 'voiceSuggest', 'browserGateLog', 'branchCard', 'safeOff', 'kcWrapper', 'kcWrapped', 'mcpImport', 'mcpShareLogs', 'suggest', 'scheduleCopy', 'secretForget', 'gitTidy', 'goalSet', 'flowImportSave', 'dataBackup', 'dataRestore', 'keptOpen', 'keptRm', 'uninstall',
  'skillOpen', 'wsRepair', 'folderMove', 'events', 'clientLog', 'tabUnbox', 'projectNetAllow', 'ticketMint', 'clientAdd', 'clientRotate', 'clientRm', 'clientList',
  'clientAnswer', 'clientWho', 'diskTidy', 'proofShot', 'termAnswer', 'termList', 'termRevoke', 'screenLock', 'presence', 'remoteLog', 'diagnostics', 'agentContext',
  'agentContextOpen', 'remotePair', 'remoteDeviceRm', 'remoteDeviceSet', 'stateOwn', 'hookAdd', 'hookRm', 'hookSecret', 'hookExpose', 'imageRead', 'remoteStart',
  'cliInstall', 'cliRemove', 'shutdown', 'quotaSourceSet', 'quotaSourceRm', 'aiKey', 'aiEndpointKey', 'aiEndpointTest', 'skillSet', 'accountAdd', 'accountLogin', 'agentUpdate', 'presetSave',
  'hook', 'tunnelStart', 'scheduleSet', 'accountSet', 'accountRm', 'tabAccount', 'webhookTest', 'telegramSet', 'telegramPair', 'telegramTest', 'telegramLog', 'uiReset', 'projectClone', 'projectNew', 'device', 'aiShot', 'aiOpenApp',
  'widgetFileSave', 'widgetWrite', 'widgetNew', 'widgetFromTerm', 'widgetTerm', 'widgetRm', 'widgetRestore', 'widgetUndo', 'widgetRemix', 'widgetDev',
  'widgetMock', 'widgetCheck', ...TICKS])
// REMOTE_OK: the page may call it; main.ts' remoteNo still refuses some by what they say (widgetSet's on, a settingsSet of
// REMOTE_KEYS, a share with no end, a project's scripts and auto-answer rules)
export const REMOTE_OK = new Set(['unanswered', 'prCosts', 'canvasExport', 'canvasKeep', 'canvasMove', 'canvasRm', 'canvasPut', 'canvasRead', 'issueComment', 'issueView', 'baseSync', 'flowDraft', 'wsRestack', 'stackMove', 'wsTrashList', 'wsTrashRestore', 'suggestAnswer', 'tabSnooze', 'artifactHosts', 'artifactAllow', 'flowTrustDiff', 'askExplain', 'promptBlame', 'reviewSteps', 'aiCredits', 'promptQuestions', 'promptImprove', 'goalClear',
  'flowExport', 'flowImport', 'flowWaitEnd', 'signIn', 'mcpSignIn', 'keptList', 'agentVersions', 'secretKeep', 'wsSpend', 'tabBell', 'remoteKeep', 'agentCalls', 'agentLog', 'diskUsage',
  'mergeQueueStart', 'mergeQueueStop', 'archivedKeep', 'reviewMark', 'reviewNotesGet', 'reviewNotesSet',
  ...'ping state projectAdd projectRm projectArchive updateIdle agentModels projectSet memoryAdd memoryRm projectFile projectTrust branches csMachines wsNew quickNew wsRm wsPeek overlapCheck wsStat wsArchive doctor hooksSeen wsFan answer unread seen show showDone browse timer browseDone wsRestore wsFork tabNew layoutSet layoutMove tabFocus uiDo todoAdd todoRm memoryCompact \
memoryCompactLog cliState reminderAdd reminderSet reminderRm tabClose tabReopen tabDraft failDismiss gateRestart tabMode hookList tabSet settingsSet storageInfo openIn apps termShells wsSet reorder imageSave bgSet bgGet fileSave prFix wsUpdate prLog logs scriptLogs progress tabHandover turnDiff turnUndo turnList turnRewind turnFork contextExcise sideAsk sideState sideNew alertShow noticeShow alertAnswer \
secretAsk secretGive elicitAnswer wsTools prAttach prDetach prList prRefresh portKill meme aiAsk aiUnqueue aiState aiQuestion aiHelp aiPermission aiAnswer aiNew aiChats aiOpen aiChatRm aiImage aiStop aiContinue voiceText voiceModels send prompts chatList chatImport queueClear queueSet stopAll queueResume dndSet queueNow worktreeList worktreeImport diff baseBranches wsBase files fileNew fileRead fileSearch fileSearchAll dbRead sourceGuess \
artifactList linkRm fileWrite hunkUndo fileUndo hunkRedo skills agentCommands prComment prReview issueList prAct usageDays commits commitDiff prDraft prLabels ghCard prLabel prThreads prTalk prSay prThreadReply prThreadResolve blame fileWeb prDiff prFile prFiles prViewed run sim cloudflared usage limits accounts resources shareStart shareStop resourceStop longStop tabSleep tabWake tunnelStop tunnelCheck ship shipDraft screen \
input resize view detach scheduleRm scheduleRun scheduleRelease remoteStop remoteCheck passkeyOptions passkeyRegister passkeyChallenge passkeyUnlock passkeyPin widgetRender widgetSet widgetLogs widgetLog widgetLogClear widgetFull widgetWhat widgetRun widgetTrash widgetSlug studioChats studioChatRm widgetAction widgetStore widgetReload widgetFiles widgetPush widgetEmit widgetEvents widgetTools \
widgetToolCall widgetToolAnswer widgetGrantRm widgetRuns widgetAnnotations noteList noteGet noteNew noteSave noteRestore noteRm noteUpload noteFile todoListGet todoListSave planList planNew planGet planSave planFile planUpload planWrite planEdit planUndo planFileRm planRm chatRead chatSearch mcpAppCall bgOutput checkAgain checkStop flowList flowSave flowTrust flowPause flowRm flowRestore flowTrash flowHistory flowRevert \
flowStart flowEvent flowStop flowHold flowFirst flowAnswer flowTest flowGet flowForget'.split(' ')])

// T1: a trusted client's (clients.ts: an app outside Laki with a token of its own): the reads it always has, and the
// methods each scope adds. Anything else is refused (main.ts' clientNo), so a new method is never a client's by default;
// clientNo also checks what a call says (an agent, not a command; a mode that asks). Never a client's, whatever its
// scopes: settings, profiles, secrets, schedules, extensions, answers to asks, remote access, other clients
export const CLIENT_READ = new Set(['ping', 'state', 'clientWho', 'screen', 'diff', 'wsStat', 'wsPeek'])
export const CLIENT_SCOPE: Record<string, string[]> = { create: ['wsNew', 'wsFan', 'tabNew'], send: ['send'], cmd: ['run'], yolo: [], remove: ['wsArchive', 'wsRm'], ship: ['ship', 'prAct'] } // never AGENT_NO's (test/client-gates.test.ts): shipDraft quotes the tab's chat
// T1: the parameter each client method names its workspace by: the one its handler reads, so --projects and Recording
// mode check the workspace that is acted on (a ws beside an id is no decoy). null: it names none. main.ts throws as it
// loads when a CLIENT_READ or CLIENT_SCOPE method isn't here
export const CLIENT_WS: Record<string, 'id' | 'ws' | 'target' | 'project' | null> = { ping: null, state: null, clientWho: null, wsPeek: 'id', wsArchive: 'id', wsRm: 'id', diff: 'ws', wsStat: 'ws', tabNew: 'ws', run: 'ws', ship: 'ws', prAct: 'ws', send: 'target', screen: 'target', wsNew: 'project', wsFan: 'project' }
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
export const AGENT_SETTINGS_OK = new Set('theme themeAuto updateDot projectBadges rowSwipe termPictures termCursorGlide themeLight themeDark fontSize fontFamily uiFont uiSize accent radius density pageZoom pointerHand highContrast motion backdrop vertText diffLook iconPack iconWidth iconSize glass glassWindow glassSide glassTerm glassGlow glassGrain glassLevel hdrGlow refraction sideClear translucent design sideStyle sideLook projectLook dimPanes wsTint projTint termPad paneInset menus layouts tabsAt splitNew statusBar loadPill toolbar toolbarSeen keyOverlay prIcon prMarks groupCount hideEmpty hideWorkers sideView simpleRow rowMarks finishedRows timers contextMeter costs progressAt progressLook reader readerScroll readerTimes railLabels railShells railBrowsers railOrder railHide railColors railPlans deskTiles deskTabs aiGlow floaterStyle dockIcon fun videoButton timerButton'.split(' '))
// the user's (each a reason: what runs, as whom and where; what's kept or deleted; what reaches a model, the network or
// the user's attention; keys and answers; secrets): Global memory, workflows' variables, the storage and worktree
// folders, notifications among them
export const AGENT_SETTINGS_NO = new Set('wsTrashDays chatKeepDays browserGate browserAllow shareSkills systemBar pushAtMac pushAfter pushIdle backupEvery backupDir backupOffered artifactHosts diskLow foldAfter gitTidy touchId termShell editor editors customCss editorCmd agent branchPrefix copyOnSelect editKeys fileClick notify needsList staleAfter ownAvatar avatars notifyOn edgeGlow dockBounce usageAt scheduleMaxMinutes scheduleAtOnce notifySound needsSound quietMinutes timerAlert timerSound presets hideSecrets hideSecretsAsked voiceNote secretHint sandboxNew \
accounts accountUse mcpApps limitFallback templates actions env tunnelMails tunnel usage usageAll prices quotaSources usageNote seenVersion labs newWindow specs workflows birdView calendar desk notes todoList cloud simulator emuWindow history planTemplates remoteMail remoteIdleOff remoteWhen remoteAwake remoteAuth remoteHost remoteTries remoteTsPin remoteFunnel remotePasskey remotePinFallback remoteIdle remoteHandoff remotePush \
remoteLevel remoteWrong remoteDeviceDays diffStat doneCheck readerTools sendKey nextStep livePlan radar fullReview aiEndpoint menuBarClick hoverFocus closeNoAsk storageDir keepStorage storageDays tmExclude spotlightExclude worktrees syncBase prPrompts prScan prQuiet prStuckReview prStuckChecks bgRefresh keepAwake turnsKept turnChanges nextPrompt whenDone copyIgnored copyUntracked cloneDeps ptyHost ptyHostAsked spareWorktree \
archivedDays prTries prBots browserBudget sleepAfter webhook inHooks continueOnError bgHold outProxy allowHeadless longTurn costWarn mcp archiveMerged archiveIdle archiveIdleKeepPR menuBar trayState floater floaterRecent floaterRecentHours floaterVoiceTo floaterMax floaterCards hideFloats floaterDone floaterAt islandOn floaterNew floaterMenu widgetDirs widgetDev widgetDevAgent imageDays artifactsIn memory memoryCompact workHours flowVars progress \
keys cmdKeys pickerKey hotkeyOn hotkey shotAsk shotKey quickOn quickKey allowOn allowKey denyOn denyKey tellOn tellKey talkOn talkTo talkKey talkCards talkConvo talkHold tgAi updateCheck recording background modelEfforts favModels favFolded simSleep simBudget updateDelay devMode widgetAgent widgetLogs widgetHours ai voice achievements statusBridge loginAsked termClip'.split(' '))
// remote access's page (a phone): what it needs from there, not what outlives its session or opens Laki wider (M4):
// outProxy: where Laki's own requests go (a proxy there reads them); allowHeadless: secrets kept plain in the Keychain
export const REMOTE_KEYS = /^(backup.*|touchId|mcp|remote.*|webhook|inHooks|widgetDirs|widgetDev|presets|env|tunnel|customCss|editorCmd|editors|aiEndpoint|allowOn|allowKey|denyOn|denyKey|talkOn|talkKey|talkCards|talkConvo|talkHold|tgAi|sandboxNew|hideSecrets|hideSecretsAsked|ptyHostAsked|termShell|outProxy|allowHeadless)$/ // settings it may send back unchanged (Settings saves them all), not change; customCss: every window's look (it could hide or fake a button); editorCmd, editors: what Open in editor (⌘E) runs; allowOn, allowKey, denyOn, denyKey, talkOn, talkKey: the global keys that answer the newest ask from any app (one bound to a key you press for something else approves for you); talkCards: the talk key answering the cards on screen; talkHold: holding Right Option opens the mic from any app; tgAi: Laki AI's backend from Telegram (mac: full access); sandboxNew: the default profiles' sandbox; hideSecrets: what agents get of Laki's environment
