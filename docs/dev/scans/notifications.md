### Notifications

Out loud (Settings › Voice › *Speak asks*, *Speak when done*: `voice.speakAsks`, `voice.speakDone`, the user's alone:
`voice` is in gates.ts' AGENT_SETTINGS_NO): a waiting turn's or a finished one's notification (useDaemon's `spoken`)
carries `shared/speak.ts` `spokenNote`'s sentence, "<workspace> asks: <first sentence>" through `speakable` (no code,
links, paths, secrets.ts' shapes), cut at `SPOKEN_WORDS` (20); none in Quiet (api.ts' `quiet` drops it too), Recording
mode, for a private workspace (its own or its project's), or for a tab in view in the focused window. Main's `notify`
sends it back to the app window (`speak`) unless the talk pill is open; renderer `say.ts` reads it (`utter`: the
talk pill's voice pick), two at most waiting (the older dropped), Esc or the talk key (main's `talk`: `speak` '') stops it.
Unit test: test/speak.test.ts.

Turned off for Laki in System Settings › Notifications (macOS): main's `notify` (cards.ts) hears its notification's
`failed` (Electron 45 on macOS, UNUserNotificationCenter refusing it) and keeps `notifyBlocked` until one shows (`show`);
each change goes to the app window (`notify-blocked`), which asks for it as it loads too (preload `notifyBlocked`). The
window says it once a run (App.tsx `blockedTold`: a toast with *Open System Settings*, main's `notify-settings`), and
Settings › Notifications under its macOS switch while it holds. Linux: libnotify says nothing, never set.

Delivered ones are removed as they stop mattering (U176): main keeps each agent's notification by its tab and kind (`noteStep`, guards.ts:
ask, done, other), and closes a tab's last as its next comes, an ask as its tab waits no more (`asking`, answered anywhere), a finish once
you've looked at it (`asking`'s second list, `seen`: the tab's `done` gone), and the asks as Laki quits. An alert's, a reminder's and a timer's
have no kind: they stay. `noteOf` gives macOS the workspace as the group (`groupId`, `groupTitle`); in Recording mode a private one's is
never sent (`noteWhat`, useDaemon.ts).

The renderer posts them (`turn` events, App.tsx): off when `settings.notify === false`, per kind
`settings.notifyOn[waiting|done|limit] === false`, or a muted workspace or tab (`muted`, ⋯ and right-click menus).
Mute project (`project.muted`, projectSet's, the user's: AGENT_NO): core's `wsView` gives each of its workspaces
`muted` and `mutedBy: 'project'`, so every check of a workspace's `muted` (the notify, the counts, the tray, cards) holds
for ones made later too; phone.ts' `mutedWs` reads the project for pushes. Its workspaces' menu offers *Unmute its project*.
T16's one-time bell (`tab.bell`, `tabBell`: the user's or a phone's, AGENT_NO; a workspace's sets its running agents',
none running: its first agent's) rings once at its next ask (`told`), turn end, failure or limit (the `idle` case), or,
when a Done check follows, at the check's end (verify.ts `say`; a failed check leaves it set): core's `ring` clears it
and the event carries `bell`, which the app tells as an important workspace's (a card, its answers) whatever `notify`,
`notifyOn` and a mute say, and `phone(…, bell)` pushes whatever the webhook's `waiting` and `done` say. Do not disturb
holds it (`ring` returns false, the bell stays); Recording mode's hidden workspaces stay quiet (QUIET, `hidden`).
`settings.notifySound` (a macOS sound's name, `none`, unset: the default) goes to main's `Notification`, a waiting
turn's `needsSound` instead when set (Settings' *Needs you sound*, unset: *Same as finished*). A waiting
turn is posted 800 ms later (its menu is often drawn after the hook), or as soon after as a state shows it waiting (R174:
shared/askHold.ts `dueAsks`, looked at with each view for a minute; the pill, the phone's buzz and the screen reader's line with
it, once; a later turn event of the tab, or answered before it was told: dropped). One made while no window of the app's was connected is kept 10 minutes
(daemon/lateAsks.ts) for the first that connects. Phone pushes don't wait for a window. It has an action
per choice of the tab's `ask` (`NotifyAction`: `n` and `label`, main calls `answer` with both), else, when its text
says "permission", *Allow* / *Deny* (`pick` first / last); none when its body (a permission ask's command) is past
`NOTE_MAX`, 200 characters (text.ts `noteCut`: cut with …, as every notification's body is), or holds a bidi or
character you'd not see (`noteWhole`: types.ts' `HIDDEN`, cmdAsk's rule: macOS draws U+202E and the like, so what you
read isn't what runs; a no-break space, a line separator, a zero-width one): a Yes
would approve a command you can't see as it is; an extension agent's tool ask, the same: no *Allow* then.

U15, macOS's own touches: a waiting turn with neither a menu nor "permission" (a free-text question) gets
`{ reply: true }` instead: main's `Notification` has `hasReply` (no button), its `reply` event sends the text through
the daemon's `send` (as typed in the window: its rules, the policy; empty: nothing), then drops that tab's card on
screen. The Dock's progress bar: App's `dockProgress` (shared/tray.ts: a running `ship` tab, its `progress.pct` else
unknown; a running workflow, `FlowView.steps` and the blocks in `visits`; their mean, `2` unknown, `-1` none) rides the
`badge` IPC, main's `setProgressBar` only when it changes (`barWas`). *Bounce the Dock icon* (`settings.dockBounce`, on
unless false; Settings › Notifications): `bounceOf` (a workspace waiting the view before didn't: muted, archived and Do
not disturb's non-important ones aside; the first view never), then main's `dock-bounce` (`from(e)`, Laki not focused:
`app.dock.bounce('informational')`, never critical). *Share…* (a PR's ⋯, a shared tab's *Shared live view*): main's
`share-menu` (`from(e)`, a website's link) pops `ShareMenu` at the pointer; off macOS there's no item, Copy link stays.

Cards on screen: what's marked important notifies as a card instead, its `notify` carrying `card`: a workspace's
(`important`, wsSet; ⋯ › Workspace) turns (`ask` and the ask's `diff` while waiting; `tone` ok for a finish, bad for a
limit or a check that's over to you), a timer's end (`Timer.important`, in place of the dialog), a reminder
(`Reminder.important`, on its `reminder` event; it rings even with notifications off). Main's `addCard` shows it
instead of a `Notification` (its sound through `afplay`, Glass by default): `cardWin`, a panel (`floatOpts`) at the
`screen-saver` level on every Space and over full-screen apps, at the bottom right of the work area of the screen the
pointer was on as the first came (`cardAt`, kept while it shows), sized by its page (ask.html, ask.ts: `ask-size`). A
card per `key` (a tab's: its newer ask or finish replaces it; else its own), the newest on top, 20 at most; `ask-act`
answers its menu as the notification would (`answer`, its n and label: refused once the menu changed, then said on the
card), `ask-open` shows its tab (or Laki) and drops the card (a waiting alert's `alertAnswer` with `opened`; one with
choices and no tab stays), `ask-close` and `ask-close-all` drop them; App sends the tabs that wait
(`asking`, once there's a view), and an ask whose tab no longer waits goes. An extension's tool ask stays a
notification.

A plan limit nearly used (`notifyOn.usage`, on unless false; Settings › General's *Plan limit at*, `settings.usageAt`:
75, 90, 95, unset `USAGE_AT` 90): App's `limits`, the ring's `load` (Usage.tsx asks each minute), runs `text.ts`
`limitsCrossed`: a window (agent, account, label; a `note` one isn't a limit, one past its reset is at 0) at it now and
below it at the last reading (`limitsSeen`; none, as the app opens: past it counts), not told for this reset
(`laki.limitsTold`: each window's `resets` as said, within an hour the same); `limitText` says it, the account named when
the agent has several; a toast, and a notification unless the window has the focus or `notify` is false. ponytail: only
while the app is open with the ring on screen (not a Browsers page); the daemon doesn't watch usage itself.

Phone pushes are the daemon's (`push.ts`, `phone.ts` `phone`), so they go with the app closed: `settings.webhook` (`url`,
`format` ntfy/slack/json/webpush, `waiting` unset on, `done` unset off) and Telegram (below), each by its own When
(`phone.ts` `to`; `send` makes one nonce for both, buttons only where taps come back) on a `turn` that waits or is done, and on
`overToYou`; once per state change of a tab (`pushed`, cleared when `view()` sees it running), never muted. At the Mac
(#1: `presenceSet`, main's `presence` every 15 s and on lock/unlock: the system's idle seconds and the lock; `atMac`:
unlocked, input in the last `settings.pushIdle` s (120), heard from in the last minute) and `pushAtMac` not `push`, a done
turn isn't pushed and a wait goes only after `pushAfter` s (90) if it still waits and is still the tab's latest (`waits`,
numbered from one count; the latest's timer takes its entry out); a bell goes anyway. A wait goes 800 ms
later with `askOf`'s choices as lines (JSON: `options`; `webhook.detail` `titles`: `pushRequest` drops the question,
choices and nonce, Settings' *What it sends*, L8); with `webhook.answer` (Settings' *Answer from the phone*,
off by default) a `nonce` per push: Telegram's `inline_keyboard` (`callback_data` `nonce:n`) and ntfy's JSON publish
to the server's root with `http` actions (3 at most) posting `nonce:n:sig` (`push.ts` `tapSig`: an HMAC of the
nonce and choice with `<data>/tap-key`, 0600; `replies` drops a tap without it) to `ntfyReplies` (`<topic URL>-<replyTopic>`,
the random part Settings makes). `types.ts` `answerOk`: ntfy answers need the server not to be ntfy.sh or the URL to
carry `auth` (a public topic: anyone reads the nonces); `settingsSet` refuses another (`ANSWER_WHY`), `load` turned an old
one off once (`webhook.answerOff`, Settings' note). `awaiting` keeps each nonce with the tab and its choices; while any is there,
`phoneTick` (every 5 s while a webhook's ask waits, `awaiting`'s `hook`; the API's for tests) runs `push.ts` `replies`
(ntfy's `/json?poll=1&since=`) and answers a tap whose
nonce is waiting and whose tab still shows the same choices (`answer` with `label`); a nonce goes as it's used, when
its tab stops waiting, or after a day (`prune`, also run by core's `changed()` as the view changes); none left: the timer stops. ntfy gets a
`Title` header (RFC 2047 past ASCII) and the question as the body; Slack its text escaped; JSON `{event, workspace, tab,
agent, message, ts}`. `https://` only (plain `http://` to localhost: tests' server; Settings flags another). 5 s timeout, a failure logged. `webhookTest` is Settings' *Send test* (answered, not logged).
A workflow's waits (workflow.ts' `ask` and `unsure`: Ask you, confirm, stuck, a decision; not an agent's ask, its tab
pushed; a window that waits: `phonePopup`, docs/dev/api; F72: an extension's ask before a tool: `phoneToolAsk`, the
permission row's, `{ tool: req }` in `awaiting`, *Allow once* and *Deny* alone (one too long to show whole: *Deny* only), `phoneToolDone` as it's over) are `flowAsk(run, question, options, show)`: a `waiting` push titled *Workflow <name> in <ws> asks you*
(`webhook.waiting`; a workspace you muted: none, one muted for its bot: pushed, as a bot can't answer it; Telegram's *Only when I ask*: in the workspace you talk to there; `flowBreakPush`'s the same, M33), the question and `show` in 500 characters, `{ n: i + 1, label }`, and a
nonce (phone.ts `send`, the tab's rule) kept in `awaiting` as `flow` (the run) with its options' JSON; `phoneTick` (`stillAsks`)
drops it once `flowHooks.waitKey(id)` (the run's wait's options, none past it) isn't that, and a tap is
`flowHooks.answer({ id, n: n - 1 })` (`flowAnswer`). Past 3 choices ntfy's actions are the first 2 taps and a `view`
*More (n)…* to `phone.ts` `remotePage` (main.ts: remote access's origin while it runs and isn't open to anyone with the
link; never its token, key or PIN), else the first 3; every choice is in the text either way. Tested in `test/push.test.ts`.
Telegram has buttons for such a wait only when it's harmless (M6, `run.quick`: shared/workflow.ts `quickWait`): an Ask
you's or a breakpoint's, no word that ships, sends, merges, deletes… in its question or choices (`safeFlowButtons`), and
no answer that goes straight to an `OUTWARD` action; a confirm's never. `takeTap` takes Telegram's then (`a.flow && a.tg`).

M38: how each way's pushes went (`pushWent`, phone.ts: each by whose it is, `wentKey`: the webhook's address, Telegram's bot and person, Slack's team and people; in memory): 3 failed in a
row are the view's `pushFails` (`{ to, n, why, ok }`, no address or token in it), until one gets there, Send test does (M40: phone.ts `telegramTest`, `slackTest`, `webhookTest`; a row of Needs attention meanwhile, health.ts, gone with the view's), its
address or pairing changes or it's turned off: a line in Settings › Phone pushes (Telegram's and Slack's on their own page too, `PushFails`) and one toast (App.tsx). A Slack push counts as failed when no paired person got it.

X9: Slack (`slack.ts`, `state.slack`, the view's `slack` by `slackView`: no token, no code) rides `phone.ts`' `send`
as Telegram does: `to()`'s `sl` (an agent's waits; a turn's end only with `progress`), the nonce kept with `sl` and its
cards (`slMsg`, `slackDone` edits them), `takeTap(tap, false, true)` for a paired user's `block_actions` (an agent's ask,
or a run's harmless one, M11: `slTaps: run.quick`, as Telegram's; any other wait of a run is a card with no buttons); an always-allow choice (`ALWAYS`) or a risky Bash command (`risky`, `slTaps`) gets no button. Socket Mode:
`apps.connections.open` (the app token), a `ws` client to its URL (wss:, or 127.0.0.1 for tests' `LAKI_SLACK_API`), each
envelope acknowledged before it's handled (a slash command's text in its ack), a drop again in 1 s doubling to 60 s
(1 s after a `hello`), only while someone's paired or a code waits. Its calls through main.ts' `slackHooks.call`:
Telegram's gate at Answer (`TELEGRAM_OK`'s `answer` methods, `TG_SAYS`, ANSWER's checks); M37: `status`, `diff`, `screen`,
`quiet` in the DM alone (`command`, on telegram.ts' `statusGroups`, `quietFor`, `tabNamed`: nothing Recording mode hides); "Name: task" to that bot's
chat (`aiAsk`, queued); C15: with `progress`, its *is on it* line is edited (`chat.update`) with the newest tool its
turn called (`slackHooks.tool`, main.ts: the chat's last tool line since then, `aiState`'s, not a Laki line), `LIVE_MS`
(30 s; `LAKI_SLACK_LIVE_MS`, tests') apart at most and only when it changed; its answer stops it, the line left as it
last was. Tokens: keychain.ts `slack-app`, `slack-bot`, scrubbed from every error (`slackScrub`).

M43 (`test/slack.test.ts`): a bot at work takes a Slack message into its chat's line (`aiAsk`'s `{ queued: n }`): the thread hears its place, and `Queued.done` (in memory only, `aiAsk`'s `done`) is called once as the turn that took
it ends (`drain`: its answer or its error), or as it's taken out (`aiUnqueue`) or its chat goes (`aiForget`): `answerIn` says it in that message's own thread. A restart drops both, as it drops the message.

M56: those questions' messages are kept over a restart in `<data>/slack-asks.json` (0600, the newest 200: ids, channel, message, the bot's name; no words, no options), read as the socket starts; the head is read from the chat again. A tap on one nobody knows edits its message: *That question moved on. Answer in Laki on your Mac.*

M44 (`test/slack.test.ts`): a turn asked from Slack that ends in a question (`aiAsk`'s `asks`) posts it in that thread (`askSay`): plain (`slackHooks.asked`: no act, no perm, not the Inbox's), a button per option, six at most
(`laki_ask_<id>_<picks>`), several one after another (`done`, as Telegram's `askOut`) and sent as one (`picks`); any other says *Answer in Laki on your Mac*. `askTap` takes a paired person's first tap, or a reply in the thread
that names an option (`typedPick`; any other words go to the bot), through `slackHooks.aiPick`: `aiAnswer` with Slack's `origin`, which refuses an act's or a permission's. `asksOut` (memory, 200) is looked at every 2 s: one
answered anywhere else loses its buttons (`asksGone`). Words that name no option close a plain question (`aiAsk`: *Answered in words*), as the user's own do: its bot may ask another. ponytail: after a restart its buttons do nothing.

M45 (`botPhone.ts`, `test/telegram.test.ts`): a bot's question as its turn ends (`botTurnEnd`), a permission its turn waits on (ai.ts) and an Inbox card (`ownerAsk.ts`) go through `send` once, as each is born, so a restart sends none again: by
the bot's `notify` (off: none), Quiet, Recording mode for the workspaces it's about (one that names none may name a private one), a muted workspace, `holding` (after `pushAfter`, if `askOpen` still). Plain with 4 options at most (`cardOpts`): buttons, an
`Awaits` with `bot`; a tap is `aiAnswer` with an `origin`, so its turn isn't the user's own and an act's is refused; not taken while its bot works: the buttons stay. Any other: its words and *Open Laki on your Mac to answer.* A Done: nothing speaks
against (`doneUp` with its `chat`) goes where an agent's done does (`to('done')`), only with `notify` unset, never a helper's, nor when every workspace it's about is muted (`ownMute`). `Shown`: the messenger that asked, or that `botOut` told, has it already.

Telegram (Settings › Telegram, `telegram.ts`; `state.telegram`, the view's `telegram` by `tgView`: no token, no code, no
ids; `keyed`: a token is kept, so a view or a push never reads the key store) is your own bot, paired with one user in its private chat. The token: `telegramSet { token }` checks it with
`getMe` (BotFullInfo: `username`, `has_topics_enabled`), keeps it by `keychain.ts` `keyWrite('telegram', <data>/telegram-token)`
(the Keychain, else that 0600 file), never in state.json, the view, a log or an error (`scrub`: a URL holds it, `TOKEN`'s
shape is masked anywhere); another bot's token unpairs. Pairing: `telegramPair` makes a code (16 random bytes, base64url:
22 characters of a start parameter's 64) for `LAKI_TG_PAIR_MS` (10 minutes), answers `{ link: t.me/<bot>?start=<code>,
until }` (the window's QR; the view says only `pairing: until`); the first `/start <code>` from a private chat
(`chat.id === from.id`), compared in constant time, pairs that user at `answer` and uses the code; anything else from
anyone else is ignored without a word (`ignore`: a log line a minute). The long poll (`loop`): one `getUpdates`
(`timeout` 50, `allowed_updates` message and callback_query) at a time with its own `AbortController`, run while a code
waits or it's paired, on and at answer or control (`wanted`, `sync` as any of that changes; never at notify); network
errors back off 1 s to 60 s (one log line until it works), a 429 waits `retry_after`, a 409 (another reader, or a
webhook on the bot) stops with a notice to use a bot only for Laki and touches nothing of the other's, a 401 turns it
off with a notice; `telegramSet { off: false }` tries again. A message older than 2 minutes (`date`) isn't acted
on ([messenger-more.md](messenger-more.md)); a callback has no date, so after a gap of 2 minutes (`lastOk`) what waited is read at once
(`timeout: 0`, `behind`, until a batch isn't 100 full) and its taps dropped (*too old*); a long poll's then are fresh.
Unpair, another person or another bot: `phone.ts` `tgDrop` forgets the asks' Telegram message ids. A tap on an ask that
moved on edits its message too. A new workspace's prompt with a `!` line is refused from Telegram and remote access's
answer level (`newOk`, as `sendOk`). Out: `out`, one call at a time, `LAKI_TG_GAP_MS` (1 s) apart, a 429 waited out once. A push (`tgPush`) is HTML
(`tgHtml`: the title bold, every value escaped by `esc`, secrets' shapes by `redact`, over 300 characters folded in a
`blockquote expandable`), `disable_notification` when done, `link_preview_options` off, a button per choice
(`callback_data` `nonce:n`, unsigned: only the paired user's private chat counts) at answer and up unless titles only; its
M19: a permission ask's push looks first for the same safe ask in tabs whose own push is still to go (`waits`;
phone.ts `groupOf`, `groupAsks`' key: the project, the command's kind, the very command, its choices; never a risky,
chained, secret, ruled (S60) or after-untrusted-text (S56) one): one push for them all (`Push.group`, the workspaces'
names, `N agents ask the same`), their own pushes dropped; its tap (`Awaits.group`) answers each tab whose ask is still
the one pushed. Telegram, Slack and the webhook alike.
`message_id` stays with the nonce (`awaiting`'s `msg`), and as it goes (`gone`) `tgDone` edits it
(`editMessageText` with an empty `inline_keyboard`) to say *Picked: …* or *Answered on the Mac, or it moved on* (M23: a workflow's `flowPhone` reaches a paired Slack too, no buttons; M21: a bot's own answer, botAnswer.ts' `pickedFor`: *<bot> picked <label>. Change it in the tab on your Mac*). A tap
from the paired user (level answer and up, and on) is `takeTap(tap, true)`: an agent's ask only (a workflow's ask goes
to Telegram as text, no buttons: its confirm may merge; remote access's Keep never), counted in the minute's limit and
logged, its callback answered with what it did; with no buttons a push lists its choices as lines; a batch
stops as its loop is aborted (the next loop reads the rest from the offset, never twice). Pairing another person
starts at answer and forgets the old chat's messages (`forget`, as Unpair and a new bot do). Remote access's link
(`phoneRemote`: its token and key) never goes to Telegram. P2: each push's
`message_id` → its tab (`remember`, the newest 500 in `<data>/telegram-msgs.json`, 0600, so it outlives a restart); a
message that replies to one (`reply_to_message`; not a workspace Recording mode hides) goes there (`deliver`; a slash
in a reply or a topic is a command only when it's a known one: a path is words): a waiting ask's choice when the text is its
number or its words, only in a reply to that ask's own push (`askOfMsg`: a "yes" to an older one is words, never an
Allow; `answer` with `label`, its push then *Picked*), else `send` with `whenIdle` (and *Queued* when an ask waits), a 👍
(`setMessageReaction`, refused quietly) its receipt, a failure said back (*Not sent: …*); a photo (its biggest size) or a
document: `getFile`, then `/file/bot<token>/<path>` read up to 20 MB (`readCapped`) into core's `imageSave` or `fileSave`,
its path after the caption. 🤖 Laki AI (`focus` `@ai`: `/ai [question]`, the projects view's button, `nav:a`; *Where
should this go?*'s `nav:ta`): `askAi`/`aiGo` hand the words (a photo as `images`) to main.ts' `tgHooks.ai`, aiAsk in the
AI page's chat with `AI_WHERE` as its context and `act` as its rpc, so each tool call is the chat's (TELEGRAM_OK at its
level, the limits, What Telegram did); `sendChatAction` typing every 4.5 s, the answer as `mdToTg` (3,500 characters,
redacted); one ask at a time; its `laki_ask` (`aiQuestion`, TELEGRAM_OK at answer, never one with an `act`: main.ts'
`TG_SAYS`) as a button per answer (`tgHooks.aiAsked`: the chat's open plain question once its turn ends), a tap
(`nav:q:<id>:<n>`) its pick through `tgHooks.aiPick` (`aiAnswer`, with `AI_WHERE`), the question edited to say it.
Several questions on one card (U11) go one after another (`askOut`), each button carrying the answers before it
(`nav:q:<id>:<digits>`, `s`: skipped; nothing kept here), the last sending them all as one (`picks`). Its backend: types.ts `tgBackend` (settings `tgAi`, Settings › AI › From Telegram; the
user's: AGENT_SETTINGS_NO, REMOTE_KEYS): main.ts marks Telegram's rpc (`tgRpcs`, ai.ts), and aiAsk (its queue and
aiPick's too) takes it over the Mac's, `Opts.backend` to `target`; none (the Mac's claude or codex, tgAi unset) refused
(`aiNo`: their Read and laki mcp act as you), `mac` (a typed FULL ACCESS) runs them anyway; refused with Titles only. A message that replies to nothing and isn't in a topic: a pending ➕ New task's (`newIn`, 10
minutes: `started`, `wsNew` then talked to), else the workspace you talk to (`state.telegram.focus`: a card's 💬 Talk
here, `/talk <workspace>`; `/talk off`; gone with the workspace, Unpair or another bot), else *Where should this go?*
(`whereTo`: the words kept 10 minutes under a key, `pend`; a button per agent's workspace, the newest six, and at
Control ➕ New in each project: `nav:to` sends and talks there, `nav:mk` starts one; refused after a gap). Buttons
(`/menu`, `/help`'s 📂 Projects; `nav:` callbacks, never an ask's `nonce:n`; a workspace named by `wsWords`, shared:
its name, else its id's words, which `/screen`, `/diff` and `/talk` take too, before an id, `wsIs`; its pushes too,
`/find <words> [page]`'s hits (`sayFind`: `chatSearch` through TELEGRAM_OK, 5 a page, Titles only names and dates
alone; *Show more*, `nav:f:<key>`, `findMore`: about 15 lines of its tab's `chatRead` around the hit's words),
`tgHtml`, while a webhook's JSON keeps the id): `projectsView` › `projectView` (a page of
`PAGE` 8, ◀ ▶) › `wsView` (its agents' state, a waiting one's ask, the last thing its agent said by `chatRead` as
Markdown, unless titles only; 💬 Talk here, 📺 Screen, 📝 Diff (`screenOf`, `diffOf`, /screen's and /diff's too; a
screen through `tgmd.ts` `tgScreen`: no rule lines, trailing spaces or runs of blank lines, as a bot sets no font size), ⬆ ⬇
the workspace before or after, ⬅ its project; at Control ⏹ Stop while an agent's turn runs (`nav:x`, `stopIn`:
`stopAll` with its tab, each one under way) and 🔀 Merge #n on a green PR (`greenPr`: open, no draft, checks passed,
GitHub's `ready`, no conflict, not GitLab's nor a fork's): `nav:m1` edits the card into what it merges with ✅ Merge #n
(`nav:m2:<key>:<n>`, refused once the PR isn't that one or isn't green) and Cancel, then `prAct` merge), each edited in place (`editMessageText`; *not modified* ignored); a
button names a project or workspace by a short key (`kOf`, `nav:<kind>:<key>`, under Telegram's 64 bytes), one from
before a restart says to open /menu again. A voice note or audio (`heard`): `getFile`, through `ffmpeg` to 16 kHz WAV
when this Mac has it (`LAKI_FFMPEG`: tests' none), else as it came (`format` ogg), then `voiceText` (Settings › Voice's
cloud, OpenRouter's key), its words shown back (🎙) and routed as typed. An agent's words (a push's body, a card's last
reply) go as Markdown (`shared/tgmd.ts` `mdToTg`: code, bold, italic, struck, links, headings, lists, quotes; the rest
escaped; a body with code or a quote isn't folded, as a blockquote can't hold them); Telegram refusing the tags (*can't
parse entities*) gets the same words plain (`out`'s `plainOf`). Every action goes through `tgHooks.call`
(main.ts): only `gates.ts` `TELEGRAM_OK`'s methods at their level, with `TG_SAYS`' checks (`stopAll` with a tab, never
every turn; `prAct`'s merge only, no force; `aiQuestion` without an act), else `ANSWER`'s of what they say (`sendOk`: an
agent tab's, the whole message, never a `!` line; `answer` without `say`), then as the user's call. A done push to
Telegram carries the turn's last line and the workspace's diff (`files.ts` `stats`: `+add −del · n files`). M7: every done
push, the webhook's too, ends on the turn's riskiest changed line when there is one (`turnRisk`: turns.ts' `riskOfTurn`,
the one its card has, waited for 2 s at most; `redact`ed). U44: on the island (floater.ts) and an Inbox card (ask.ts)
that line is a button: main's `show(tab, 'changes', file)` (`changedPath`: a relative path, no `..`) sends it as
`focus-tab`'s third word, and Changes opens and scrolls to it (reviewFile.ts `changesFileGo`; the panel's own window by
its channel), in This turn when the scope in view hasn't it. P3: the
commands (`COMMANDS`, `setMyCommands` with a `chat` scope as it pairs and as the level changes: the level's only):
`/status` (`state`: Needs you, the workflow runs that ask, Working, Done, each with its agent tabs; a waiting one's ask, `redact`ed, unless titles
only), `/screen` and `/diff` (the tab a reply's push was about, else the named workspace's first agent tab, `tabFor`;
none with titles only; `<pre>`, the last 3,500 characters, `redact`ed), `/quiet` (`dndSet`), `/new <project> <task>`
(`wsNew`, control only; M36: `--branch <name>` right after the project, or the menu's 🌿 On branch, `branchesView`, starts
it on a local branch no worktree has: one that's taken is refused, naming its workspace, before `wsNew` is spent); `/start` and `/help` list them. Recording mode (`phone.ts` `hidden`) keeps a private workspace
and project out of each. `act` spends trusted clients' limits (`clients.ts` `LIMITS`, `LAKI_TG_LIMITS` for tests): `send`
and `answer` a sliding minute, `wsNew` a sliding hour; and logs each action or refusal (`remoteLog.ts`' `activity`,
`<data>/telegram-log.jsonl`; reads not; `telegramLog`, Settings › Telegram › *What Telegram did*), with pairing, Unpair,
a level and a stop. P4: topics (`state.telegram.topics`, off by default; `telegramSet { topics: true }` asks `getMe` again
and refuses until the bot's `has_topics_enabled`, BotFather's switch): a workspace's first push makes its topic in the
private chat (`threadOf`: `createForumTopic`, its name, the nearest of the six icon colors to its color, its own else its project's (`topicColor`), by its id with none; one at a time per
workspace, `making`), kept in `threads` (ws → `message_thread_id`); its pushes go there (`message_thread_id`), answers
to a message in a topic go in it (`sayIn`); words in a topic that reply to nothing go to that workspace's first agent tab
(`wsOfThread`), and `/screen` or `/diff` there with no name are that workspace's; `dropWs` (core) deletes it
(`tgWsGone`: `deleteForumTopic`). Telegram refusing to make one (a 400 or 403) turns topics off with a notice; offline
or busy, only that push goes to the chat. A topic deleted in Telegram (`sendMessage`'s "thread not found") is forgotten
and made again for that push. A reply picks a choice only when it answers that ask's own push (`askOfMsg`: its
`awaiting` entry, `tg` where Telegram's push had buttons) with the same menu still on screen (its `key`), and not with
titles only; a tap neither. A token gone from the key store (a backup from another Mac) stops the poll with a notice
and Try again. Unpair, or another person pairing, deletes the old chat's menu (`deleteMyCommands`). Remote access's Keep
never goes there (`tgTaps: false`). Migration (`tgMigrate`, core's `load`): a `settings.webhook` of the old `telegram`
format: its token to the key store, the webhook gone from state.json; a positive `chat_id` (a private chat: its user's)
paired at answer with its When, a group's (or a URL with no token of a bot's shape) only a notice; saved at once (the
token off the disk's state.json); `tgStart` names the bot (`getMe`; offline: again as the poll first works) and sets
the menu; `settingsSet` refuses the format. `telegramSet`,
`telegramPair`, `telegramTest` are the user's: AGENT_NO, REMOTE_NO, ANSWER_NO, no client's scope. `LAKI_TELEGRAM_API`:
tests' fake Bot API (localhost only). Tested in `test/telegram.test.ts`.
M53: `Telegram.seen` (the newest update taken, and when) is on disk before the update is acted on (`saveNow` for yours), and a poll asks
from after it (`pollFrom`): one being handled as Laki dies is lost, never done twice. For a day only: Telegram keeps an update no longer,
and after a week with none its numbers may start lower. Dropped with the bot, or another one's token; not in the view.

Archive on merge (`archiveMerged`, after `autoPR` in `scanPR`; `settings.archiveMerged`, off by default): a worktree
whose PR is MERGED, with no tracked tab other than idle, `rev-list <head>..HEAD` 0 and `wsArchive` `ifClean` (status,
uncommitted or unpushed work in a submodule, ignored files of its own: `unsaved`, `docs/dev/api.md`; the log names which); once per
PR (`autoArchived`: an Undo stays). It broadcasts `archived`, which App toasts with Undo (`wsRestore`); a merged PR's
row says *merged* while the setting is on.

A script or a long command over (F117, `scriptEnd.ts`): core's `onExit` for a script or dev tab, `Session.onCmd` for a shell that marks its
commands (OSC 133: C to D, its code; none that took the whole screen), `shellsBusy` for one that doesn't (`busyShells`, past a minute, no
code). Told when it failed or ran past 30 s (`LAKI_SCRIPT_LONG_MS`), a dev server's end always; never one ended by hand (129, 130, 137, 143)
or whose tab a focused window shows. `TabView.ended` is its dot (`seen` or a look clears it, not in Needs you), the `script` event the
notification (`notifyOn.script`), `phoneLong` the phone's (`webhook.script`, off unless on), `script.done` the extensions'.

A turn running long (`turns.ts` `longTurnTick`, 60 s, `settings.longTurn` minutes): only ticks where the tab is `running` and not at a limit add up, each at most `LONG_GAP` (a Mac asleep); once per turn the `long` event (Open, Stop: main's `stop` action, `longStop`: its Esc through `input`, only while that turn runs and asks nothing), `phoneLong` (no Stop on a phone; Do not disturb holds it, as it does a workflow's pushes: `phone.ts` `quiet`, only an important workspace's ask goes) and `turn.long`.

How long a turn usually takes (`core.ts` `turnTook`, `shared/nextStep.ts` `usual`): `turn` times each turn by its hooks'
`at` (else the daemon's clock): `turnFrom` at its prompt (or its first hook), an ask's wait (`waitFrom` to the next
`running`) added to `waited`; a clean end (not failed, not a limit, not `interrupted`) keeps `now − turnFrom − waited`
in `state.turnTimes[project\tprofile]` when 20 s or more, the newest 20. A `running` tracked tab's view gets `usual`:
their median once 5 are kept. The tab's tooltip and the sidebar's peek card say *4 min · usually 6*; past twice it and
5 minutes (`overUsual`) its timer turns the waiting color, nothing more (`longTurn` stays the only notice). Shells and
agents without turn hooks have none.

Three kinds of wait (`shared/ask.ts waitKind`): a tab's ask is `perm` (a tool's PermissionRequest but claude's
AskUserQuestion and ExitPlanMode, or a yes … no menu), `ask` (any other menu, a plan, a secret, an MCP form) or `wait`
(no ask; a hook's text with *permission* is `perm`). `settings.waitRows[kind]` `{ mac, sound }` (Settings ›
Notifications' three rows) over `notifyOn.waiting` and `needsSound` in useDaemon.ts; the webhook's `waits[kind]` over
its `waiting` in phone.ts (`rowOf`; a workflow's ask goes by `ask`; the phone's kind reads the tab's secret and
elicit too, as the Mac's). Unset, each row is as the old one. *CI keeps failing* (pr.ts `overToYou`, a `wait`) is
the `wait` row's macOS switch.

**A held turn on the phone** (M12): turns.ts `hold` calls phone.ts `phoneHeld` (the webhook, Telegram, Slack): an `Awaits` with `held`
(its `riskHeld.at`), one choice, *Keep* (`riskGate.keep`: turns.ts `riskKeep`), and a `note` that Undo is the Mac's (`UNDO_SAYS`;
`turnUndo` is Full's: a second choice is refused and the push stays). Where no tap comes back it goes with no choice to read.
In a bot's workspace a held turn, as a loop, is yours: `botQuiet` mutes nothing while a tab there has `riskHeld` or `loop`
(M31); a turn that only runs long stays muted there. The done push comes as it's kept (`riskTold`). A Telegram reply, or one in the Slack card's thread, that says keep or undo is the same tap.

**No, and why** (M14): words go with a no from an *Answer only* page, Telegram, Slack and a Web Push notification's reply field
(`Push.deny`; `/tap`'s lines after the first). rpcGates.ts `saysNo` is the one check, at each of those gates: the choice is the one
`denyOf` gives for the menu on screen now, named by its label too (core's `answer` refuses another by then), 500 characters at most
(`SAY_MAX`), no line its shell would run. On Telegram and in a Slack card's thread any words in reply to the ask are that (phone.ts
`noOf`; a short yes is not). ntfy's buttons take none.

## Files to the phone

`laki phone send` (`phoneSend`, phoneFile.ts): the caller's workspace's file, found and checked by showFile.ts, read once
(50 MB at most) from the path that was checked. Nothing goes while `dndOn`, from a muted or hidden workspace, to a Telegram
with a `detail` or `pushOff` (unless you talk to that workspace there), or a text file `secretsIn` finds something in; 10 in
10 minutes a workspace, counted only once it went somewhere (A52: a try that failed doesn't count; `going` holds calls at
once to it). Telegram only at Answer or Control (M16; at Notify, words in the chat get one line a minute saying it's pushes
only). Telegram (`tgFile`): `sendPhoto` for a JPEG (M18: a PNG or WebP goes as `sendDocument`, sharp; `as` picks), up to 10 MB, a refused photo again as `sendDocument`, in its topic
(one deleted there: made again), not in `out`'s line, so an upload never holds an ask back; its message id is remembered, so a
reply is the agent's. Slack (`slackFile`): files.getUploadURLExternal, the bytes to the address it gives (Slack's own hosts
only), files.completeUploadExternal in the thread of a line of its own (M15: never an ask's card's, where words are its no); a reply there goes
to the agent (`threads`, in `<data>/slack-threads.json`, R68). It needs the app's `files:write`. A bot's (A49) goes into a topic
of its own (`topicOf`, `state.telegram.threads['bot:<id>']`, gone with the bot) and the thread its first file began (M25: kept in
`slack-threads.json` too, `bot:<ws>:<channel>` → its ts, so a restart goes on in it); both maps
keep `bot:<id>` where an agent's keep its tab, and a reply there (a photo too) is asked of that bot (`askAi`, `slackHooks.ai`).
M17: the checked bytes are also kept in the workspace's storage folder's `phone/` (`sentKeep`: 0600, the newest 10, their
names in `Workspace.phone`, so in the view), dropped when it went nowhere; with Web Push on (a paired phone), a push says
its name and `art` (its place: the service worker opens `#ws=…&art=…`, App opens it in Artifacts), never its bytes, under
its own tag. Phone.tsx' *Sent from Mac* lists them on the remote page. M13: a Slack voice clip (audio by type, else by
name) is heard as Telegram's voice notes are (voiceNote.ts `heardWords`: ffmpeg to WAV, piped; none: said in the thread),
shown back, then taken as typed words.
M35: an Office file's every part (`secretInOffice`: sheet.ts `officeSecret`, in the sheet worker, on a copy of the bytes that go: what the readers leave out too, comments, notes, headers, link addresses) is looked into; not read whole (locked, broken, too big, an object or macros in it): the archive's warning.

A83: agentWaits.ts `waitCardsWire` (turnWaits): a bot's, a helper's (parentTab, helper) or a bot-started workspace's agent
that waits on what its bot may not answer (waitKind perm, a plan, a secret, a form) puts one alertShow card on screen at
once (Laki's own: no rate), any other wait after `settings.waitCardAfter` minutes (unset: 2); its text names the tab,
the workspace and the ask; Open tab (the `focus` event; main brings Laki forward, shared/ask.ts `OPEN_TAB`), Allow and Deny for a permission ask read whole (`answer` first
or last); none under Do not disturb, a muted or a hidden workspace; once per wait; `alertClose` closes it as the tab
stops waiting (checked each second).

R152: a Done check over to you and a goal that stopped push by `phoneOver` (phone.ts): the tab is idle with no menu, so
`phone`'s waiting push, which looks at both, would drop it. The plain wait's row, no buttons, once; yours alone mutes it
(`ownMute`: a bot's mute doesn't); at the Mac it goes after `pushAfter` if it still stands.

R94: a bot's "not done yet" push (bots.ts, phone.ts `botPhone`) goes once a fact: the last one pushed is kept per bot (`phoneSaid`) and an equal one at a later wake-up isn't pushed again; a changed fact is, and a Done with nothing against it clears it.

**An extension's ask from the phone** (S88): `phoneToolAsk` offers Deny alone, on every channel, when what it shows was cut,
had a secret masked or is `risky`, and says why; `takeTap` takes only a choice its push offered (Telegram's data isn't
signed: a yes to a Deny alone does nothing and the ask still waits). At the Mac it's held `TOOL_HOLD_S` at most, not
`pushAfter`: the ask ends by itself after 2 minutes.

M51: a Slack event sent again (a new envelope, the same `event_id`; none: its channel and `ts`) is acknowledged and not run (`seenAgain`,
ten minutes, 500 at most, `<data>/slack-seen.json`, 0600, written before `message()` acts).
