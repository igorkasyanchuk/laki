// Who may call what, as data (no imports: tests read these tables; main.ts checks them against api as the daemon loads).
// An agent's gate (M5, S5) and remote access's Full level (M4): each method of api is in exactly one set of its gate, so
// a new one is placed on purpose, never allowed because nobody listed it.

// what moves Laki's clock (tests do): a far-off now would run every tidy and timer at once
const TICKS = 'gitTidyTick hookTick memoryTick reminderTick storageTidy secretsTidy phoneTick aiTick sleepTick spareTick archiveIdleTick longTurnTick watchLimits scheduleTick eventTick pendingTick remoteTick archivedTidy shareTick tunnelTick widgetTick factsTick widgetTrashTidy flowTrashTidy wsTrashTidy saveBurst flowTick'.split(' ')
const TICK = "move Laki's clock (its timers and tidies run on their own)"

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
  shipDraft: "read the Ship sheet's draft (it quotes the tab's chat)", sampleNew: 'make the sample project', sampleRm: 'remove the sample project',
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
  ...'ping state projectAdd sampleNew sampleRm projectRm projectArchive updateIdle agentModels projectSet memoryAdd memoryRm projectFile projectTrust branches csMachines wsNew quickNew wsRm wsPeek overlapCheck wsStat wsArchive doctor hooksSeen wsFan answer unread seen show showDone browse timer browseDone wsRestore wsFork tabNew layoutSet layoutMove tabFocus uiDo todoAdd todoRm memoryCompact \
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
