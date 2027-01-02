# AGENTS.md: src/shared/

What this folder's files are. Read the root [AGENTS.md](../../AGENTS.md) first: the commands, the architecture, the invariants, the conventions.

## Files

| file | what |
|---|---|
| `src/shared/actMay.ts` | A189: `actGate`: what a bot merges, ships and archives by itself, asks or never does; `actsSay`: its prompt's words |
| `src/shared/botsDaily.ts` | M52: its text and its due time, pure (`dailyText`, `dailyDue`, `botsDailyOk`) |
| `src/shared/configSchema.ts` | C66: .laki.json's keys, one table: docs/laki.schema.json, what's misspelled, of the wrong kind or not JSON (`configRead`, `configCheck`) |
| `src/shared/firstTasks.ts` | U343, pure: New workspace's three first tasks and when they show |
| `src/shared/flowSubject.ts` | W120: the PR or issue a workflow run is about, from its address; the runs' search by it |
| `src/shared/flowWords.ts` | a workflow's block kinds, exits, whole-line keys and run statuses: what the window needs before the Workflows page (highlight.ts, the status bar); workflow.ts gives them too |
| `src/shared/ciLog.ts` | R305: `ciExcerpt`, `ciTexts`: what an agent reads of failed CI jobs' logs: the failed tests, the first error, the end; alike ones as one |
| `src/shared/botWhy.ts` | A194: why a bot's turns ran, in words |
| `src/shared/widgetHistory.ts` | F131: an extension's history: widget.json's `history` read and checked, a point added, made-up ones for a preview |
| `src/shared/flowFollow.ts` | C39: Follow up on an ended workflow run: which of its tabs, the line it puts in that box |
| `src/shared/mcpNow.ts` | C36: an MCP call's progress as its server says it, in words, for the Reader's quiet line |
| `src/shared/ciWhy.ts` | F173: why a CI job failed: its runner, the network while installing, known flaky tests, or the code |
| `src/shared/race.ts` | V110: `raceFacts`: what Compare says of each racer, the better one per row where it's fair, the files only it changed |
| `src/shared/sgr.ts` | V109: a log line's own colors: `keepSgr` (every other escape out), `noEsc`, `sgrParts` (pieces with a class) |
| `src/shared/cursorHook.ts` | cursor-agent as an agent: `cursorHook` (its hooks' JSON as Laki's states: its chat's id, a turn's start, its end and last answer from its transcript, Esc's two stops as one interrupted), `cursorAnswer`, `cursorModels` (`cursor-agent models`) (`test/cursor.test.ts`) |
| `src/shared/canvasEdge.ts` | F53: where an arrow between two canvas frames starts and ends (`edgeLine`): the Canvas tab's and the exported page's |
| `src/shared/hookMap.ts` | X50: `hookMap`, a workspace's hook settings file into rows (event, command, can hold Stop, installs or fetches), never run; `hookFiles`, the files hookWhy and scheduleHooks read (`test/schedule.test.ts`) |
| `src/shared/hold.ts` | Q15's push to talk, pure: `flagsOf` (a flagsChanged mask as 1 Fn, 2 Right Option alone; floater.ts' JXA watch is built from its masks), `holdStep` (arm, open, send, close or nothing), `HOLD_MS` (`test/hold.test.ts`) |
| `src/shared/stopsWhat.ts` | R186: what stopping the daemon cuts off, off its view: `stopsWhat` (agents, commands by their program's name, scripts, bots, workflows; private ones unnamed in Recording mode), `stopLines`, and Quit Completely's question (`quitAsk`) |
| `src/shared/stamp.ts` | `stamp`: `{{DD-MM-YY}}` dates in names, prompts, templates and actions (apart from when.ts, which the window loads later) |
| `src/shared/stronger.ts` | A231, pure: the next model up, or more effort, for what three tries didn't fix |
| `src/shared/voiceModels.ts` | Settings › Voice's speech-to-text models with OpenRouter's pricing as of `PRICED`: the page's till the live list loads, the daemon's for a recording's cost; `audioMs`, a recording's length |
| `src/shared/vocab.ts` | #V1: speech-to-text's project words: `vocabOf` (the terms, the focused workspace's first, none Recording mode hides), `spokenOf`, `vocabFix` (whole spoken runs into the term, its `swaps`) |
| `src/shared/elicit.ts` | #1: an MCP server's form or link as a card: `elicitOf` (the hook's payload to fields), `elicitContent` (the values checked and typed), `elicitOut` (claude's JSON) |
| `src/shared/batchPrompt.ts` | U6: `parseBatchTasks` (a prompt that is only a checklist, bullets or a numbered list, 2 to 10 items: New workspace's *Create N workspaces*; anything else, a code block or a lead line, none) and `quickNew` (⌘K's `new <project> <prompt>`); pure (`test/batch-prompt.test.ts`) |
| `src/shared/botFocus.ts` | A107: a bot's working target, pure: `cleanLink`, `followUp`, `namesFocus`, `quotedIn`, `focusFact`, `focusBrief`, `focusSays` (its prompt's part) |
| `src/shared/botWindow.ts` | B40, pure: when a detached bot's window hides (`botHides`) and where it opens (`botPlace`) |
| `src/shared/botDone.ts` | R10: a bot's Done: line that says what changed and where (`doneOk`, a rule: 6 words past filler, not refs alone, not the task again); `DONE_ASK`, Laki's one follow-up (bots.ts botsWake) |
| `src/shared/botSlash.ts` | F75: a bot's chat's slash commands, pure: `SLASH`, `parseSlash`, `slashNo`, `snoozeOf` (the Bots page and botWork.ts `botSlash`) |
| `src/shared/botDoing.ts` | U167: what a bot does now, in words: `doingKey` (a tool call's key, from a closed list), `botLine` (the one place that picks what its row says), `waitingLine`, `doingTip` |
| `src/shared/botRows.ts` | A182: `botRows`: a bot's open questions, a row and a notification each |
| `src/shared/botWhen.ts` | A188: what a bot's check-in waits for (`parseWhen`: *pr <url> merged*, *release 1.2.0 out*…), in words (`whenSays`) |
| `src/shared/botSteps.ts` | U169: a bot's step, pure: what may be in one (`stepOf`, `stepEnd`, `whyOf`, `fit`: 2 KB), its words and lines (`stepWords`, `stepRows`), a finished run (`groupWork`), who it gave work to (`delegateLine`) |
| `src/shared/botHold.ts` | A131: why and till when a bot's task waits (`holdOf`), local midnight (`midnight`), a link or an id as a word of its own (`names`) |
| `src/shared/askWay.ts` | A130: whether a tool's question is a card in the chat or one kept for the Inbox (`askWay`), what makes two the same request (`askKey`), a typed answer as a pick (`typedPick`) |
| `src/shared/shellAsk.ts` | U378: what a terminal's last line asks (`shellAsk`: [y/N], (yes/no), a password) and what a choice types (`shellKeys`) |
| `src/shared/cloudFolder.ts` | R381: who syncs a folder, by its real path (`syncedBy`: iCloud Drive, CloudStorage's providers, ~/Dropbox) |
| `src/shared/runStart.ts` | R173: a scheduled run's start, pure: `startOf` (delivered, queued, working, finished, skipped, lost, from facts), `skipOn` and `skipTime` (what a skip waits on), `leftNothing` (the steps after which it may start again), `startSays` (its row's words) |
| `src/shared/repoEnv.ts` | `repoEnvNo`: the env names a repo's .laki.json never sets, and why |
| `src/shared/leftover.ts` | U168: `tabLife` (live, ended, archived, leftover) and `leftoversOf`, pure |
| `src/shared/botLive.ts` | what works while you look elsewhere, from the view alone, pure: `botLiveWork` (U37: a bot's agents, commands and waiting tasks, BotLiveStrip over its box), `workspacePulse` (U38: a workspace's other tabs) |
| `src/shared/browserOps.ts` | A71: the agent browser's wait, mock and measure, their pure parts: `waitFor` (`WAIT_CAP`), `mockOk` (the workspace's own address only), `MEASURE` (run in the page: overflow, off screen, tap targets under 24 px) |
| `src/shared/browserSnap.ts` | A6: `SNAP` (run in the page: the interactive elements, each marked with its ref), `snapText` (a line each: role, name, state, never a value), `refSel`, `isRef`, `refGone` |
| `src/shared/browserRecord.ts` | A7: Record in the agent browser's Take over: `REC` (run in the page: your clicks, fields, selects, checkboxes and Enter, each by `selCands`' steadiest selector; a secret field's kind by `secretKind`, S20: a password a Show password toggle made text, an id, aria-label, placeholder or label alone; never its value), `stepOf`/`flowOf` (events to `laki browser batch` steps, what the secret check flags as a `{{secret:<kind>}}` slot), `flowSteps` (a flow file's steps checked, its slots filled or refused) |
| `src/shared/cert.ts` | a certificate Chromium refuses that you may trust (an IP address or this Mac only): `certAsk` (its reason in words, its pin: host, port, fingerprint), `loadSays` (a failed page in words), `CERT` (the agent browser's, to browserGate.ts) |
| `src/shared/browserRisk.ts` | #8: `FACTS` (run in the page: the element's words and its form's), `riskOf` (payment, send, delete, account, form) |
| `src/shared/pageLog.ts` | #4: the agent browser's page log as the agent reads it: `redactHeaders`, `redactBody`, `redactUrl` (main redacts as it records), `netFailed`, `logSays` (`laki browser console`, `network`, `network --id`; batch's too) |
| `src/shared/update.ts` | updates' pure parts: `newer`, `releaseOf`, `feedOf`, `RELEASES`; Go back's `keepWhy`, `backRefused`, `backOf`, `STATE_V` |
| `src/shared/copyMissed.ts` | R364: why no copy of the data was made before an update (`BeforeMissed`), in words (`missedSays`) |
| `src/shared/pins.ts` | #P1: the remote page pinned: `Pins`, `pinDecide` (swap only when every fetched file matches; its source goes into the service worker) |
| `src/shared/helper.ts` | `helperBin`: the binary what runs as node runs on (Laki Node.app, Linux's `laki-node`, when the build has it, else the binary given), `appOf`, `appBinOk` (S1's window binary), `NODE_APP` (docs/dev/helper.md) |
| `src/shared/agentCaps.ts` | what each known agent can do (`AGENT_CAPS`: start, resume, cost, context, hooks, loop, skills, usageScan, limits, permissionModes; true or why not), exhaustive over `Agent`; adding an agent starts here (`test/agent-caps.test.ts`, docs/dev/agents.md) |
| `src/shared/whatsOpen.ts` | Settings › Security › What's open (`whatsOpen`): remote access, paired devices, Telegram, trusted clients, shared tabs, tunnels and profiles that never ask, as rows (risk, since, last used, unused, not bound) with the existing method that closes each; nothing secret (`test/whats-open.test.ts`) |
| `src/shared/tgmd.ts` | an agent's Markdown as Telegram's HTML (`mdToTg`): telegram.ts' pushes and a workspace card's last reply; a terminal's screen narrowed for a phone (`tgScreen`: /screen, a card's 📺) |
| `src/shared/envFile.ts` | F119: an .env-like file's keys (`envPairs`), those its example asks for and nobody set (`envMissing`), a value as its line (`envLine`) |
| `src/shared/fixture.ts` | S92: what Ship's secret check passes over: `placeholder` (a template, a mask, a call, a type), `testFile`, `reservedHost` (test/fixture.test.ts) |
| `src/shared/landWhy.ts` | R302: `landWhy`: why merge when green doesn't merge yet, a key and words |
| `src/shared/reviewParts.ts` | R301: `reviewParts`: a diff in parts for a reviewer, and what it leaves out; `askedMerge` |
| `src/shared/env.ts` | `envSplit`: the secret-looking names hideSecrets keeps from agent tabs, `AGENT_KEY_ENV` (each agent's own sign-in key), `envAllowOf`; `STARTER_ENV`, `leaveTab` (a Laki tab's variables taken out of a process that starts a Laki of its own) |
| `src/shared/plans.ts` | specs' and brainstorms' words for agents: the prompts, what a brainstorm writes, the diagram format |
| `src/shared/workflow.ts` | workflows' model and Markdown file, `check`, the format in words (MCP's and Laki AI's) |
| `src/shared/flowCopy.ts` | U306: a workflow's blocks copied and put into it or another: `copyBlocks`, `pasteBlocks`, `freeIn` |
| `src/shared/jsonSchema.ts` | `--schema` (laki ask, laki consult, laki_consult) and a workflow block's schema (X22): `schemaErrors` (a small part of JSON Schema), `schemaProblems` (of a schema itself; `schemaGiven`: `--schema`'s, refused before anyone's asked), `jsonIn` (the JSON in an answer), `askJson` (ask, check, one follow-up naming what was wrong), `jsonFields` and `schemaFields` (its fields as variables), the inspector's starters |
| `src/shared/island.ts` | the bubbles' island (floaterAt notch): where the pill and its card go, which card shows next, when one folds; a reply's words |
| `src/shared/widget.ts` | widgets' template language, views, base CSS (the UI kit's too), `uiBehave`, a JS widget's page |
| `src/shared/kvFile.ts` | R370: an extension's store file, one writer at a time: the daemon's and its script's helper's (`RUN_JS` embeds it) |
| `src/shared/gitLocked.ts` | F280: git's words for a lock in its way (`lockIn`), and what is known of it |
| `src/shared/widgetNet.ts` | S114: what an extension's page may reach: off, exact https origins or all: checked (`netOf`), as a policy (`netCsp`) |
| `src/shared/widgetUi.ts` | the UI kit: its elements, `uiHtml`, `uiCheck`, `UI_SAMPLES` |
| `src/shared/widgetCss.ts` | F268: the UI kit's styles (`UI_CSS`) and every extension's (`WIDGET_CSS`) |
| `src/shared/widgetDo.ts` | F268: a button's `do` commands (`DO`, `UiDo`), all the window needs of the kit before it draws one |
| `src/shared/widgetPage.ts` | `pageOf`: a JS extension's whole page (`window.laki`), the daemon's to serve |
| `src/shared/widgetState.ts` | U346: what you did in an extension's view (`viewState`: filters, ticks, tabs, folds, forms, scroll, caret), put back once it's drawn again (`viewRestore`) |
| `src/shared/widgetWords.ts` | F268: a key press, a glob and `when`, asked at each render: out of widgetSchema.ts |
| `src/shared/widgetChanges.ts` | S113: what changed in a repo's extension since your last yes, in words (`factsOf` two widget.json, `sinceSays`) |
| `src/shared/uiSpec.ts` | F268: `specOf`: a laki-ui block's JSON checked against the kit |
| `src/shared/widgetSchema.ts` | widget.json's keys: the JSON Schema (`docs/widget.schema.json`, by `scripts/widget-schema.ts`), `laki.d.ts`, `manifestCheck`, an action's tool (`toolOf`, `toolSchema`, `toolArgs`) |
| `src/shared/widgetStarters.ts` | `laki widget new`'s starters: each kind's files |
| `src/shared/icons.ts` | the line icons' paths: the app's `Icon` and the UI kit's `iconSvg`; the icons' look (Settings › Appearance › Icons: `iconPack`, Tabler unset, `iconWidth` as at a 24 grid, `iconSize`; `lookOf`, `setIconLook`: themes.ts' `applyTheme` in each window, core's `settingsSet`/`uiReset`/`load` for the daemon's kit HTML, `iconTurns` as a widget's `icons`; `iconPx`, and `--icon-k` for the CSS-sized marks), a name a pack lacks drawn by Laki's own |
| `src/shared/iconLucide.ts` | generated as iconPacks.ts is: Lucide's shapes, loaded once asked for (icons.ts `lucideLoad`), out of the first load |
| `src/shared/settingsSections.ts` | Settings' `SECTIONS` alone, so the window's links know one without Find a setting's map (settingsMap.ts re-exports it) |
| `src/shared/iconPacks.ts` | generated by `scripts/icon-packs.ts` (npm pack, no dependency): each Laki icon name as Tabler's shapes (Lucide's: iconLucide.ts), checked to be shapes only; their licenses `icon-licenses.txt`, in the notices |
| `src/shared/widgetGuide.ts` | how to make a widget, in words: the laki-widget skill's body (`widgetFormat`) and Settings' AI prompt (`widgetPrompt`); `WIDGET_EVERY` |
| `src/shared/memoryFit.ts` | What of a memory list fits an agent's start and what doesn't (C28), pure: `memoryFit(list, 'global' / 'mine' / 'learned')`: its lines, the ones `left` out |
| `src/shared/memoryTidy.ts` | W5's Tidy memory, pure: `validateTidyPlan` (a bot's plan checked whole: its learned lines only), `applyTidyPlan`, `TIDY_ACTION` |
| `src/shared/roomRoute.ts` | X11: `routeRoom(text, members, fallback)`, a Room's router: @everyone, @Name, one topic's words, the fallback, else `needMention`; pure, no AI (the daemon's and the Room's preview) |
| `src/shared/browserBudget.ts` | the memory budget's step: which hidden Browsers page goes (`unloadStep`, main measures and guards) |
| `src/shared/conn.ts` | data dir, `daemon.json`, `ensureDaemon` (autostart), `rpc`; the daemon's `readJson` (R7: a broken store of its own set aside as `.broken-<ms>`), `writeAtomic` (a temp file of its own, fsynced, then a rename and the folder fsynced), `move` (across volumes too) and `priorOf` (a Write ask's file as it is, for its diff) |
| `src/shared/pinch.ts` | a pinch zooms a web page: `pinchPage` runs in the page and says how the view stands; `PINCH`, its script for an HTML artifact (`?pinch=1`) |
| `src/shared/artPick.ts` | #3, Comment on an HTML artifact: `ART_PICK`, the picker main.ts' `artifactPage` adds on `?pick=1` (a hover outline; a click numbers a part and posts its selector, markup and words to the viewer), `pickOf` (the viewer's check of that message), `artNotes` (the message for the agent) |
| `src/shared/botTeams.ts` | New bot's starters and teams (`BOT_STARTERS`, `BOT_TEAMS`); out of the first load (F272) |
| `src/shared/caps.ts` | namespaced method names (`RPC_NAMES`: `note.list` → `noteList`, resolved first in main.ts' `call()`; `oldName`), the daemon's `CAPS` (the view's `caps`, `ping { caps: true }`) and `hasCap` (an older daemon by `CAP_SINCE`'s API numbers): `docs/rpc-namespaces.md` |
| `src/shared/conflict.ts` | a conflicted file's markers read into places (merge and diff3, CRLF) and written back with each one's pick; markers that can't be read for sure: none; picks not saved yet (`conflictDrafts`, R51) |
| `src/shared/lcov.ts` | F24: an LCOV report against a diff (`parseLcov`, `covered`, `askTests`): files.ts `coverage` reads it, Covered.tsx draws it; A38: `untestedText`, the added lines no test ran (`laki diff --untested`, `laki_diff`) |
| `src/shared/lockDiff.ts` | a lock file's change as packages (npm's 1 to 3, pnpm's, yarn's, Cargo's, Bundler's, uv's, Poetry's, Bun's): direct or not, a major, an install script, another source, the same version with another hash or another package's tarball (S43); can't be read or too big: none |
| `src/shared/types.ts` | view types shared by daemon, CLI and renderer |
| `src/shared/tray.ts` | Q8: the menu bar icon's state (`stateOf`: idle, working, waiting, blocked), its tooltip and title, its four template pictures (`trayBitmap`); the Inbox's items (`inboxOf`, `inboxCards`) and a finished one's Peek (`peekOf`, `peekOk`) |
| `src/shared/logSummary.ts` | R9: daemon.log's last 24 hours by shape (`summarizeLog`: numbers, addresses, ports, ids and paths as placeholders, "N more in the last minute" folded in, the top 5, 100 or more flagged), for `laki doctor` and Copy diagnostics (core.ts `doctor`'s `logs`) |
| `src/shared/loop.ts` | an agent failing the same command: `loopFeed` counts a turn's Bash calls (3 in a row or 5 in a turn, same first 200 characters of error), `loopCmd` normalizes the command |
| `src/shared/portBusy.ts` | F87: who holds a port, its type and in words (`busySays`) |
| `src/shared/omniSays.ts` | F116: what a chat search left out, in a line (`skipSays`: Search's window, `laki search`) |
| `src/shared/osc133.ts` | U43: a shell's marks (OSC 133, shell integration): `osc133` reads one, `CmdMarks` keeps the commands run (the prompt, the output's start and end, the exit code) for the daemon's mirror and the window's terminal, `cmdText` what one printed |
| `src/shared/osc52.ts` | OSC 52, a program's copy: `osc52` parses `<targets>;<base64>` into the text for the clipboard, or none (a read, too big, bad base64) |
| `src/shared/readOnlyCmd.ts` | A355: `readOnlyCmd`: a command that only reads, by an explicit list of programs and flags and a full parse that fails closed; its paths for the caller to check |
| `src/shared/netFail.ts` | R373: what a program says when the network failed: `offlineSaid` (nothing reachable), `netFail` (that, or a connection that broke) |
| `src/shared/nextStep.ts` | One next step: what a workspace needs from you now, from its tabs, check and PR |
| `src/shared/todos.ts` | the agent's plan, live: a tab's to-do list from its tools' calls, `planCount`, `planNow`; the nudge's words and what isn't nudged (`nudgeText`, `planWaits`, `asksYou`, `nudgeSaid`) |
| `src/shared/shipTests.ts` | U3: tests a branch weakened, from a -U0 diff (`findWeakenedTests`: a deleted test file, a skip or only added, assertions gone not moved): Ship's sheet warns, the Proof card counts them |
| `src/shared/split.ts` | X9: a plan to split one diff into a stack (`laki split --dry`, the daemon's `splitPlan`): `splitKind`, `importsIn`, `importPath`, `splitPlan` (layers by imports, docs and config first, tests last, `SPLIT_MAX`, `SPLIT_MIN`), `splitText`; pure |
| `src/shared/migrations.ts` | F121: migrations that clash by their paths: one number in one folder (`clash`), before what landed on the base (`late`) |
| `src/shared/overlap.ts` | Collision radar: a -U0 diff's base lines per file, where two diffs meet |
| `src/shared/paths.ts` | F6: a project's folders in a monorepo: `pathsOf` (tidied, safe ones only), `inPaths` (Changes' and Review's filter), `inCone` (what git checks out for them) |
| `src/shared/pageTheme.ts` | V26: a bot's HTML page in the app's colors, pure: `pageQuery` (its frame's address), `themedPage` (each color checked, a `<style>` before the page's own) |
| `src/shared/mdDiff.ts` | #3: a Markdown diff as it reads, pure: `oldOf` (the file before: the new one with the diff undone), `mdBlocks`, `mdDiff` (blocks matched, changed ones paired), `wordOps` |
| `src/shared/preShip.ts` | X31: Ship's Quick check: the brief a small model reads (`preShipBrief`, 6,000 characters, masked) and its answer (`preShipNotes`) |
| `src/shared/moved.ts` | V28: a diff's lines that only moved (`movedBlocks`) |
| `src/shared/walk.ts` | the Review tab's Walk through (R13): a diff's hunks (`hunksOf`, `hunkKey`), what the model reads (`walkInput`, 200 KB), its answer's strict check (`walkCheck`), the fold that puts every hunk in one step (`walkFold`, Everything else), `riskOf`, a finished card's one line (`topRiskLine`, masked); the daemon's `reviewSteps` (ai.ts) |
| `src/shared/accountMove.ts` | C29, pure: `accountStays`: the open chats still on the account that was the default (not a host's, nor one picked for its tab or profile) |
| `src/shared/achievements.ts` | the achievements (54): their groups, words, where each is done, and what earns each (a call, a page, the view) |
| `src/shared/settingsShape.ts` | S82, pure: `shapeNo`: a look setting (a list, names and values) of another shape, in words: refused as it's set, left out as state.json loads or a synced repo comes in |
| `src/shared/settingsMap.ts` | Settings' sections and each setting's title and words (`FIND`): the page's *Find a setting* and Laki AI's `laki_settings_find` (`skillTools`: where it is, a `laki://settings/<section>?spot=` link, matching plain values, never `SAID_NOT`'s) |
| `src/shared/shipSteps.ts` | V106: a ship's steps (`ShipRun`), the sheet's rows (`shipRows`) and how far it is (`shipPart`); pure |
| `src/shared/promptBlame.ts` | Prompt blame's input (the user's messages and a hunk, capped and fenced as data) and its answer checked (a quote word for word in a message): ai.ts `promptBlame` |
| `src/shared/promptHistory.ts` | U18: your prompts' history, pure: `PromptRec` (where it went: ws, project, chat, bot, label; an older file's `{ text, at, ws? }` as it is), `promptNorm`, `promptNoise` (a bare ack or two letters, never kept), `promptAdd` (the same words once, the newest text, the metadata merged), `promptsIn`/`promptModes` (a box's scope: here, project, all), `withRecent`, `chatCtx`; `withReply`/`splitReply`: a Reader draft that answers one message: core.ts promptKeep, PromptInput.tsx usePromptHistory |
| `src/shared/codeowners.ts` | CODEOWNERS (GitHub's patterns, the last match winning) to the owners of a list of paths: ship.ts' reviewers to suggest |
| `src/shared/ctxWindow.ts` | R17: a model's context window by its name (`ctxWindow`: [1m], a size its name says, a newer version as its family's newest known (A92), gpt-5's 400k, gemini's 1M, else 200k): a bot's Fresh chat at its % (botWork.ts botRotate) |
| `src/shared/confirm.ts` | Touch ID's actions (`CONFIRM`, each with its prompt's words) and `confirmOf`: which one a call is; main prompts and mints a ticket (`ticketMint`), the daemon's `ticketNo` holds the call without one |
| `src/shared/keys.ts` | Settings › Keys: `KEYS` (the rebindable actions, their defaults), `keyLabel`, `keyMap`, `keyFor`, `keyClash` (another action, `others`, `FIXED`, ⌃ alone), `keyShow`; App's, main's menu's, Help's |
| `src/shared/extSince.ts` | F137: which Laki brought each extension event, place and key; the needs.laki an extension should say |
| `src/shared/extFix.ts` | U352: an extension's failed run or its check's problems as an ask to its Laki AI chat |
| `src/shared/extKeys.ts` | U341: an extension's shortcut against Laki's keys and the other extensions' (`extKeyTaken`, `sameKey`, `keyText`) |
| `src/shared/when.ts` | scheduled tasks' times: English to a rule, the next run, the rule in words, in the Mac's zone or the rule's own (`tz`: `zoneOf`, `bothClocks`); `wsTitle` (a run's dated names) |
| `src/shared/tools.ts` | the tools for agents (`tools`, `skillTools`, `state`): MCP's and Laki AI's, through `rpc` |
| `src/shared/sent.ts` | `sentLine`: what a send did, in words (`laki send`, `laki_send`), apart from tools.ts so the CLI's start stays small (F270) |
| `src/shared/help.ts` | Laki AI's `laki_help`: the guide (docs/guide.md, features.md) cut into parts under its headings (`helpParts`), the ones a question is about (`helpFind`), pure |
| `src/shared/speak.ts` | spoken answers (Settings › Voice › Speak Laki AI's answers): `speakable`, what the talk pill reads out of Laki AI's answer (its first two sentences of plain prose: no code, paths, URLs or secrets, 240 characters at most); `langOf`, the answer's language for a voice |
| `src/shared/sheetPages.ts` | npm run test:sheet's pages (`SHEET_PAGES`, `SHEET_PHONE`) and each one's `sheetSel`: what must show and what must not before its picture |
| `src/shared/small.ts` | E150: `sizeText` (a file's size as text, the same everywhere), `reEsc` (a RegExp's escape), `isObj` (a plain object, no array): use these, no copy of your own |
| `src/shared/aiPartial.ts` | A7: a streaming Laki AI answer rebuilt from the daemon's `ai` events, pure: `partNext` (`{ seq, partial }` whole, `{ seq, add }` a delta, a gap: ask aiState once, hold what comes meanwhile; an older daemon's no-seq whole), `partClear` (the chat changed), `PART0`; R154: a chat's messages: `chatOut` (what changed since the last event, or the whole), `chatNext` (a window's side; undefined: ask aiState) (`test/ai.test.ts`) |
| `src/shared/api.ts` | T14: the daemon's methods as types only (main.ts' api table, its namespaced names: caps.ts RPC_NAMES). rpc (conn.ts) and the window's call (api.ts) take a Method, so a misspelled name fails the typecheck |
| `src/shared/artHosts.ts` | S18: the artifacts viewer's network (the daemon's GET /artifact and /worktree, main.ts artCsp): scripts, styles and fonts from these CDNs, pictures and media only from the page's own folder, any other host once the user allows it (for one report |
| `src/shared/ask.ts` | a waiting agent's numbered menu at the bottom of its screen (claude's, codex's, agy's permission prompts and questions): the last run of "1. …", "2. …" lines, one of them highlighted (❯ › > ● before its number; a menu always has one |
| `src/shared/askHold.ts` | R174: an agent's ask kept by the window till the daemon's state shows it waiting (`dueAsks`); pure |
| `src/shared/clientRecipes.ts` | Ready-made setups for trusted clients (laki client add <name> --for <recipe>, laki client show <name> --for <recipe>, Settings › Security › Trusted clients' Copy config for…): each with the narrowest scopes that make it useful (reads only for a status script |
| `src/shared/clock.ts` | The time Laki's day-bound code goes by (schedule.ts' runs a day and next runs, the meters' day sums, a usage limit's reset): Date.now(), or in the test rig's daemon with LAKI_NOW (an ISO time) that time as of LAKI_NOW_AT (the real ms it was taken at |
| `src/shared/queueText.ts` | what a typed message becomes: `noKeys` (no escapes or controls), `sendsAlone` (a /command or ! line: never in Send all) |
| `src/shared/fence.ts` | text from outside (a page in the Preview, a CI log, a GitHub issue, a webhook's JSON) for an agent's prompt: in a Markdown fence longer than any run of backticks in it, so nothing inside can close it |
| `src/shared/queueMap.ts` | R63: a tab's queue changed by hand: where each message went (`queueMap`: edited, moved, taken out; two alike by their order), for a bot's wait on one (botFollow.ts) |
| `src/shared/showQueue.ts` | U56: what agents put over the window, one window at a time, the rest in turn or as corner cards (`showAdd`: a card while you type or a dialog is open), none that asks ever dropped; and what a popup shows (`ShowWhat`) |
| `src/shared/showBridge.ts` | F35: `laki.answer(value)` for an agent's live page: the script the daemon adds with `?show=1`, the value's checks (`showValue`: JSON, 8 KB, no hidden character) and whose message counts (`showAnswer`) |
| `src/shared/askForm.ts` | A45: laki_show's form: a flat JSON Schema to elicit.ts' fields, options as cards; a field that asks for a secret is refused |
| `src/shared/resume.ts` | `resumeCmd`: a tab's chat resumed in a plain terminal (Copy resume command, `laki tab <tab> --session`), an added account's folder in front |
| `src/shared/ruleLimit.ts` | A361, pure: a project's rules past what Codex reads (`codexDocMax`, `ruleCut`, `headingPast`), its words and the prompt to shorten them (sees.ts `codexCut`, health.ts) |
| `src/shared/flowDraft.ts` | Save as a workflow (a finished workspace's menu): its facts as a workflow file, shaped as the Feature to PR template (workflows/feature-to-pr.md): an input for the task, its agent with its profile and mode |
| `src/shared/day.ts` | U90: this Mac's day (local time, YYYY-MM-DD): `dayKey`, `daysBefore` (by the calendar: a DST day is one), `toMidnight` (the Usage page's Today moves on then); the page's and `laki usage`'s (`test/usage.test.ts`) |
| `src/shared/forecast.ts` | R380: a plan limit's forecast: minutes until a window is at 100%, only when that comes before its reset, by the part of it that passed (5 hours or less: its recent pace when faster, daemon/usage.ts keeps FORECAST_KEEP readings); `paceText`: in reserve, in deficit, on pace |
| `src/shared/improve.ts` | Improve my prompt (✨ in a prompt box, the daemon's promptImprove): what the model is told, and its answer kept honest. Pure: test/improve.test.ts |
| `src/shared/install.ts` | R12: an agent that isn't installed: its own install command and where its docs are (data only), and how a tab says so. An agent starts through your login shell (core.ts spawnTab: $SHELL -lic), so a missing one is the shell's "command not found", exit 127 |
| `src/shared/starters.ts` | U28: Quick add's ready-made profiles per agent (`STARTERS`, held to types.ts' tables by `test/starters.test.ts`), `fromModels` (chips from the agent's own list), `starterPreset` (the profile saved: a free name, the mode and account for all, sandbox and wrapper), `hasStarter`, `placed`, `WRAPPED` |
| `src/shared/profileSays.ts` | U27: `profileBadges`, a profile in a few words (Settings' rows, ai.ts profilesAsk): model, effort, mode (bypass marked, by its flags too), account, fast, sandbox, wrapper, ACP, a command's program; never env, flags or a command's arguments (`test/profile-says.test.ts`) |
| `src/shared/isolation.ts` | F7 (step 1): workspaces kept apart without containers. Each live workspace has a block of BLOCK ports from PORT_BASE (core.ts allocPort: the first block no other live one has), so its slot is the block's number. What's derived from it goes into every tab's |
| `src/shared/layout.ts` | A workspace's tabs, tmux style: each tab is a tree of splits whose leaves are terminals (the daemon's tabs, called sessions here). Pure functions, no React. |
| `src/shared/markdown.ts` | Markdown to a tree the file preview renders as React nodes (never HTML): headings (# and underlined), paragraphs, lists (nested, tasks), fenced code, quotes, tables, rules; inline code, bold, italic, strike, links, images, breaks |
| `src/shared/mcp.ts` | MCP servers for every project (#6: Settings › Agents & profiles › MCP servers, settings.mcp) and a project's own (Settings › the project › MCP servers), the project's adding to them (the same name: the project's) |
| `src/shared/storage.ts` | F14: the storage folder's convention: `KINDS` (screenshots, recordings, reports, data: folders and extensions), Laki's own folders, `scratch/` (`SCRATCH_DAYS`), `kindOf`, `counted`, `storageNote` (STORAGE_NOTE) |
| `src/shared/uiBlock.ts` | F15: a laki-ui block in an answer: `specOf` (what may be drawn), `uiCap`, `sendOrFill`, `uiWords` (a line of words where text leaves the app), `UI_LINES` (the model's side) |
| `src/shared/modelLabel.ts` | C30, pure: `runsLabel`: what a model or effort button says: the pick, else the tab's, else its profile's, else the agent's own |
| `src/shared/modelParse.ts` | A16: the models an agent's own CLI lists, text to AgentModel[]: `modelLines` (`agy models`, `grok models`: an id a line, its default, its sub), `opencodeLines`, `piModels` (`pi --list-models`' table); `printed`: a program's output as read (colors, titles and overwritten lines out) (`test/model-parse.test.ts`) |
| `src/shared/modelRoute.ts` | A19: `recommendModel`, a bot's batch step's profile, model and effort (botBatch.ts `route`): its size and kind (`taskOf`), the models each agent said it has, the plan windows (one at `HOT` % to the back), the project's first-try share; pure, its reason in a line |
| `src/shared/scores.ts` | The Usage page's Models: Done check and merge outcomes (meters.ts outcomeAdd) summed by day (`scoreDays`, usageDays' models), then by the page's range (`scoresOf`: first try, retries, merged, the median cost); `median`. Pure |
| `src/shared/skillAudit.ts` | The skills' audit (daemon/skill.ts skillAudit, Settings › Agent skill): `frontMatter` reads a SKILL.md's flat YAML keys with no library (quoted, `>` and `\|` blocks, indented go-ons), `auditSkills` each one's tokens (characters / 4), start cost, loads and flags (a name two folders share, no front matter or description, a long one, a name not its folder's). Pure |
| `src/shared/whisper.ts` | Local Whisper's (daemon/voiceLocal.ts, Settings › Voice): `whisperLang` (a 2–3 letter code, else auto), `whisperUrl` (a whisper-server on this Mac only: http(s) to 127.0.0.1, localhost or ::1, no credentials), `whisperArgs` (whisper-cli's `-l`, mlx_whisper's `--language` when set). Pure |
| `src/shared/opinion.ts` | Second opinion's findings (daemon/verify.ts runSecondOpinion): `findingsOf` reads a reviewer's answer, a line per problem (`<high\|medium\|low> <file>:<line> <what>`, read loosely: a bullet, bold, no severity or place), `findingsText` what Send gives the workspace's agent. Pure |
| `src/shared/pixelDiff.ts` | npm run test:sheet's comparison (scripts/ui-sheet.ts' fileDiff): the share of pixels that changed between two pictures of one size, 0 to 1: a pixel whose red, green, blue or alpha moved by more than tol. Another size: all of it. Pure (raw 4-byte pixels in |
| `src/shared/brief.ts` | Brief (Labs): `BRIEF`, the one word shown, `briefsOn`, `briefMessage` (the two lines an agent gets), `BRIEF_DONE` (its command), `BriefItem` (`done`, `total`) |
| `src/shared/desktops.ts` | Desktops (Labs), pure: `desktopsOf` (none: Main), `desktopOf`, `onDesktop` (Terminals and Browsers on every one), `desktopName`, `desktopStatus` (each one's asks, done, working by the Dock's rules) and `deskSaid` |
| `src/shared/screens.ts` | the words Laki reads off an agent's screen: `BUSY`, `ASKS`, `CHAT_GONE`, `ESC_ENDED`, `escEnded`; `SCREEN_STATES` (test/screens.test.ts runs them on test/fixtures/screens) |
| `src/shared/agentTested.ts` | `TESTED` (each agent CLI's version Laki was last checked with: `npm run agent:tested`), `older`, `newerThanTested` (Versions' chip, laki doctor's line) |
| `src/shared/diffPath.ts` | the new side's path of a `diff --git` line (`diffPath`): one with ` b/` in it, or one git quotes |
| `src/shared/diffText.ts` | A35: a diff as `laki diff --stat` (`statText`) and `laki_diff` (`diffText`: whole up to 60 KB, else its files, then its start) say it |
| `src/shared/docList.ts` | V83: a Word document's list items: `itemMark` (*3.*, *c.*, *III.*, a bullet) and `listsOf` (nested lists, a new one where the numbers jump) |
| `src/shared/prTemplate.ts` | Ship's PR body from the repo's own template (core.ts prTemplate finds it), pure: where each forge keeps it (the first that's there wins), the template without its HTML comments and with the summary under its first heading; Closes #n for a workspace's issue (`withCloses`, never twice: `closesSaid`; the sheet's untick: `withoutCloses`); commit trailers (`TRAILER`, five at most: `trailersOk`, projectSet's; `withTrailers` puts the ones a message lacks at its end) |
| `src/shared/batchCard.ts` | S85: what each option of a bot's batch card needs (`batchNeeds`: Cancel an answer, a run Full, *Allow the changes* the Mac) and whether this window may pick it (`batchMay`) |
| `src/shared/batch.ts` | R74: `inBatches`, one round's tool calls in order, a run of reads at once, a write alone |
| `src/shared/models.json` | C3: models.dev's context windows, reasoning and tool calls by model id (`npm run prices`; dated): ctxWindow.ts reads it before its name rules |
| `src/shared/prices.ts` | what tokens cost: `priceOf`, `costOf`, `partsOf`, `guardPrice`, `PRICE_OWN`, `codexCost`, `coldCache`; out of the first load (F272) |
| `src/shared/prices.json` | the model price table (`npm run prices`, scripts/prices.ts; dated): meters.ts' cost, prices.ts `PRICE_OWN` wins over a row |
| `src/shared/proof.ts` | Proof facts in a PR's body (core.ts ship, the Ship sheet's "Add what Laki checked"): what the last Done check ran and saw, as Markdown under "## Checked by Laki": a line per script (its name, pass or fail, how long) |
| `src/shared/mergeText.ts` | F115: a PR as the commit its merge leaves: subject, body without the reviewers' parts, trailers |
| `src/shared/pwa.ts` | the remote page as an app (M4, docs/dev/remote.md): its manifest (main.ts serves it at a stable address), with three shortcuts on its icon's long press (Android; iOS has none), and the page's router for them: the plain fragment they open with |
| `src/shared/qr.ts` | QR codes (ISO/IEC 18004) for a URL to open on a phone: byte mode, error correction level M, versions 1–40, the mask with the lowest penalty. One mode and one level. |
| `src/shared/reviewNotes.ts` | The Review tab's comments (R10, FullReview.tsx; kept by the daemon: core.ts reviewNotesSet) and what happens to them once sent to an agent: stamped sent (its tab, when), then, as that tab's next turn ends (turns.ts) |
| `src/shared/secrets.ts` | Secrets by their shape: the patterns the daemon masks (share.ts' redact: a share, a phone push; findSecrets: Ship's check) and secretsIn, the prompt boxes' warning (PromptInput, the Reader's box, the quick bar, the phone) |
| `src/shared/shells.ts` | Settings › Terminal › Shell (settings.termShell): the shell Laki's shell tabs start, by its full path. Only shells whose quoting Laki knows (a {{variable}} typed into one: core.ts varsIn), each of which takes -l: the POSIX family, fish and nushell. Pure |
| `src/shared/speech.ts` | Laki Speech's lines (native/laki-speech.swift, the talk key's on-device engine and Live transcription's): one JSON object a line on its stdout, read by main (src/main/speech.ts) and sent on to the talk pill or the window that asked. Pure: what isn't one of these is nothing |
| `src/shared/spend.ts` | Where a task's tokens went (wsSpend, laki spend, Info's and the Proof card's "Where it went"): an agent's transcript as entries (spendEntries: claude's and codex's JSONL), then spendBreakdown |
| `src/shared/symbols.ts` | F27: a name looked up by text (Review's ⌘-click): `symbolAt` (the identifier at a click), `declares` (a line that reads as its declaration), `rankSymbolMatches` (declarations, then uses by file, the ones the branch didn't change marked), capped |
| `src/shared/talk.ts` | Q2: the talk key's pill (main's talkWin, floater.ts talkPage): who a recording goes to, pure (test/talk.test.ts); Cloud live's pieces (`pieceEnd`, `speechSpan`, `liveJoin`) |
| `src/shared/remindSaid.ts` | W38: "Remind me to … at 5pm", "Нагадай…" said to the talk key's pill or the phone's button: `remindCall` (its time through when.ts `whenOf`), `remindWhen` (the time asked for once). test/talk.test.ts |
| `src/shared/popupTaps.ts` | M22: a waiting window (laki_show) as a tap answers it: `PopupTalk`, `PopupPick`, `POPUP_TAPS` and `popupTaps` (its choices or a one-field form's options, none with a secret's shape); small, as the window's first load has it (tray.ts, Needs.tsx), talk.ts re-exports it |
| `src/shared/testOne.ts` | F122: the command that runs one failed test alone (`testCmd`), by its runner or the project's `testOne` |
| `src/shared/testFails.ts` | A test script's failed tests, read from its output by patterns only (the Done check's card and what goes back to the agent: daemon/verify.ts): node:test (TAP's not ok and its # counts, the spec reporter's failing tests), jest and vitest (FAIL |
| `src/shared/title.ts` | A window's title (Mission Control, the Window menu, Stage Manager, a screen share's picker, Linux's title bar): what the page says it shows (App: "<workspace> — <project>" or the page; a floated tab "<tab> — <workspace>" |
| `src/shared/usage.ts` | the CLI's usage (`USAGE`, `HELP`, `helpFor`; the agent skill, daemon/skill.ts, quotes it) and A4's options per command, read off its lines (`--json` and `--help` everywhere) |
| `src/shared/version.ts` | A9: Laki's version (E43: `BUILD`, the commit it is of, and `BUILT_FROM`): the build's (electron.vite.config.ts' define, from package.json), else package.json's beside the source (run from src/: tests, bin/laki.js before a build). Never the app binary's: run bare, it opens the window |
| `src/shared/viewPatch.ts` | P2: a view's change as a patch: only the top-level keys whose JSON changed (gone: the ones that left), and for workspaces and tabs only the items whose JSON changed, by id |
| `src/shared/wrap.ts` | The macOS wrapper sandbox (a profile's wrap: 'macos'; S13, Linux: `bwrapArgv`, bubblewrap's arguments for the same rules): an agent whose own sandbox is off or that has none runs under /usr/bin/sandbox-exec with a profile made here (each agent's own sandbox, as its documentation says, beside it) |
| `src/shared/branches.ts` | F279: `BranchRow`, `bulkDo` (what an update of many does with one), `bulkUpdate` (a `wsUpdate` each, so its gates hold), the lines of `laki branches`, `laki update --behind` and `laki_branches` |
| `src/shared/askAuto.ts` | A184: that question's words: on the option (`autoOn`), under it (`autoSays`) |
