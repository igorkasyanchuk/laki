- **The talk pill** (Q2, `settings.talkOn` with the cloud engine, `talkKey`, unset `TALK_KEY` ⌃⌥⌘M; App's `talkKey` to
  main's `talk-hotkey`, `bindKey('talk')`; Allow / Deny the newest ask: `answer-hotkey`, `bindKey('allow' | 'deny')`, main's
  `hotAnswer`: the newest waiting tab by `needAt`, shared/ask.ts `hotkeyAnswer` (refused: a card *Open Laki to answer this
  one*, a private workspace's in Recording mode named by nothing; `veiled`), else an ask card (`HOT`) for `HOT_MS` 600 ms
  with a global Esc registered meanwhile, then `answer` (first option or last) unless Esc or its × came first;
  Settings' fields with keys.ts `hotkeyClash`): main's `talk()` opens `floater.html#talk` as a focusable panel window of its
  own at the pointer (`TALK` 320 by 78), or, open already, sends `talk-key` (the second press). The page (floater.ts
  `talkPage`) records at once (`getUserMedia`, stopped with the recording: the mic is open only while `#talk.rec`'s dot
  is red), an `AnalyserNode` on the same stream for the level, `talkTime`; who gets it: shared/talk.ts `talkDefault`
  (the newest waiting one, else `talkLast`, else a new task) over `talkList` (the floats' `talk`: App sends the bubbles'
  list there while the talk key is on, the bubbles off too), Tab `talkNext`. The key again or ⏎: `talk-text` (main's
  `rpc('voiceText')`), then `talk-send` (`send` `whenIdle` `agent: true`, only to a tab the pill offered, `talkTo`; '': `newWsWin`);
  queued: `talkUndo`, *Undo* (`talk-undo`: `queueSet` without it, refused once it went). Esc drops it;
  On this Mac (Settings › Voice › Talk key's *Writes it down*, `voice.talkEngine: 'mac'`, `voice.locale`; SettingsAgents.tsx
  `TalkEngine`, its languages from main's `speech-locales`): App's floats `speech` (the locale), main's `talk` payload
  passes it on only while `speechBin()` (Contents/MacOS/laki-speech: native/laki-speech.swift, built by after-pack.cjs
  `speechHelper` with swiftc; none on Linux, in a dev run or without swiftc). The pill's `listen` asks main
  (`talk-listen`): main spawns it with the locale (so the microphone and speech grants are Laki's, Info.plist's
  NSSpeechRecognitionUsageDescription), its stdout's JSON lines read by shared/speech.ts `speechLine` and sent as
  `talk-heard` (level, partial words in the note, final, error; `end` as it exits). Stopped: `talk-listen-stop` (keep: a
  line on its stdin, its final text; else killed), then `talk-fix` (the daemon's `voiceText { text }`: Cloud's cleanup,
  fillers and word fixes, nothing to OpenRouter) and `heard` (routing, sending) as Cloud's. A locale the Mac doesn't
  recognize on device: its `no-on-device` error, and Settings says so with *Use Cloud*.
  Live transcription (B4, `voice.live`, on only if true; types.ts `liveOn`: where main's `voice-live-can` says the build
  has it): the same helper for a window's mic. Main's speech.ts `speechRun` runs it, one at a time, the pill's or a
  window's (a new one stops the one before, which keeps what it heard); `voice-live-start` (locale, `wav`, its id: the page's
  count, so a dropped one's late end or stop never reaches the next: speech.ts `liveStart`, `liveStop`),
  `voice-live-ev` (its lines, to the window that asked), `voice-live-stop` (keep: the final text and, with `--wav`, the
  recording in base64; else dropped); its window closed, reloaded or crashed: stopped. `--wav`: 16 kHz mono 16-bit, a
  0600 file in a 0700 folder of main's (`laki-voice-<pid>-…`), read once as it ends and deleted in `finally`; one a crash
  left goes as Laki starts (`speechSweep`: its pid gone, or over 18 minutes old). A run stops by itself, kept, at 9 minutes
  (`RUN_MS`; the windows' own cap is 5), and the helper stops at 18 MB of sound (`WAV_MAX`, what the daemon takes). Apple
  ends a recognition task after a minute or so: the helper's `listen` starts the next on the same microphone and file, the
  words so far (`confirmed`) before its own; four that end within 2 s in a row: it ends with what it has. voice.ts `liveStart` takes the
  recorder's place in `voiceStart` (same Esc, Fn, cap, silence, Send): `VoicePhase.partial` shows in PromptInput.tsx
  `VoiceBar` (`.voice-partial`), never in the box; as it stops `liveFinal` gives `voiceText` the recording (Cloud, Local)
  or the text, so fillers, word fixes and Laki AI's fix apply as ever. `cloudVoice()` is true with it on, so every mic
  (PromptInput, the Reader's, Review's) records. Linux, a dev run: `{ none: true }`, no switch, no menu item.
  `test/talk.test.ts` runs `speechRun` on a fake helper.
  Q11, the selection (`voice.selection`, on only if true; App's floats `selection`): main's `grabSelection` runs as the
  key is pressed, before the pill takes the focus; the pill shows once it's back. Laki's main window focused: its
  `window.lakiSelection` (App: `getSelection()`, else the shown tab's xterm selection); another of Laki's windows:
  none; another app: `SEL_JXA` through osascript: the front app's bundle id (talk.ts `selSkip`: `SEL_SKIP`'s password
  managers, Keychain Access, Passwords), its pasteboard's items kept (every type's data), ⌘C posted (CGEvent, keycode
  8 with Command: Accessibility for Laki, else nothing lands), up to 150 ms for `changeCount` to move, the string read,
  the items written back. `selectionOf` masks it (secrets.ts `SECRETS`, Ship's) and cuts the middle past `SEL_MAX`
  (4,000); `talk` gets `selection: { label, head }` (`selLabel`: *+ selection · n lines*), and its × sends without it
  (`talk-send`'s fourth argument). Main keeps the text (`talkSel`, until the pill closes) and adds it with
  `withSelection`: quoted for an agent, a new task and the Voice note, fenced as data for Laki AI, none for a to-do.
  tell.ts `handOff`'s `selection` does the same for the quick bar's targets.
  A spoken yes or no (shared/talk.ts `spokenAnswer`: the whole transcript one of a few words a language, fillers and
  punctuation aside; Settings › Voice › Talk key's *Answer asks*, `voice.answers`, unset on; App's floats `noAnswers`)
  with an ask waiting (the pill's target's, else the newest: `talkList` carries a waiting one's `ask` and `held`, its
  secret or plan) is that ask's answer: `answerAsk` shows *Answer Yes to: <tool: first line>*; shared/ask.ts
  `spokenMode`: `auto` (what an auto-answer rule could take: a plain yes … no permission) answers in 1.5 s, `enter` (a
  chained command, a path outside, another tool) on ⏎, `laki` (a question, plan, secret, several questions, a cut one,
  a risky command) never from the pill. ⏎ or the key again: main's `talk-answer` (only a tab the pill offered), the
  cards' `answer` with the first option (yes) or the last (no); Tab sends the words as a message; Esc drops it.
  Answer cards first (Settings › Voice › Talk key's *Answer cards*, `settings.talkCards`, on only if true; the user's
  alone: AGENT_SETTINGS_NO and REMOTE_KEYS; App's floats `talkCards`, the pill's `cards`): with an ask card on screen
  (cards.ts' `cards`, the newest with a tab), main's `talk-card` maps the words to one of its tab's choices (talk.ts
  `cardPick` on floats' `ask` and `held`: a number, said or as a word (SPOKEN's `n`, after `lead`'s option / number),
  the label's exact words, a yes word to the first allow that isn't `standing`, a no word to `denyOf` with the words
  after it as `say`, else nothing; refused: a secret, a plan, a cut or `risky` command, a standing choice), and the
  card says *Heard "…": 1. Yes* (a 2 s bar, HEARD_MS) then answers as its click does (`answer` by n and label, with
  `say`), or *click to answer (why)*, or that it's no choice. The pill shows the same; any key there or the talk key
  sends `talk-card-stop`, and the card's own click or × stop it too. Unit test: test/ask.test.ts.
  `VOICE_MAX_MS`/`VOICE_SHORT_MS` as voice.ts'. Q10: Settings › Voice › Talk key's *It goes to* (`settings.talkTo`:
  `ai`; App's floats `talkAi` while Laki AI is on) makes Laki AI (`AI_TO`) the pill's first target, and Tab goes on to
  it either way while it's on (`talkNext`'s `ai`); sent to it, main's `aiTalk`: words that ask for the screen
  (`talkShot`: screen, скрін, екран, Bildschirm…) take the screen under the pill (`screenshot` `-R`, the pill hidden
  meanwhile, `imageSave`) as the ask's image; no Screen Recording: asked without it, said on the pill. macOS's own microphone prompt the first time (`mic`
  `not-determined`: the pill says why first). ponytail: press to start and to stop: globalShortcut has no key-up, a
  hold mode needs a native helper. `npm run test:ui`'s `talk-pill` opens it (`smoke`: no microphone). Tested in
  `test/talk.test.ts`.
  Q14, a conversation (Settings › Voice › Talk key's *Conversation*, `settings.talkConvo`, on only if true; the user's
  alone: AGENT_SETTINGS_NO and REMOTE_KEYS; App's floats `talkConvo`, never in Quiet or Recording mode; Settings'
  `ConvoSwitch` with Cloud's price, SettingsAgents `useVoicePrice`): main's `talk` payload carries `convo` and its first
  target is Laki AI (`AI_TO`) while it's on (`talkDefault` else); `aiAsked` sends `talk-speak` and keeps Laki AI's window
  shut. The loop is `talkPage`'s: `listenNow` (Cloud's `record` or this Mac's `listen`, `mic` so only one at a time),
  each level through talk.ts `endpoint` (`convoEp`: speech of `VOICE_SHORT_MS` at least, then `UTTER_END_MS` under
  `FLAT` ends it: `stopRec(true)`, `VOICE_MAX_MS` still caps it), `convoTick` (nothing heard: `CONVO_IDLE_MS` ends it, a
  queued note stops the listen to be read). `heard` shows the words in `.t-heard`, `convoEnd` (en, uk, ru) ends it, else
  `turns` goes up and it's sent as before (routes, `spokenAnswer`, cards); then `after(ms)`: `next()` (a queued note,
  else listen) instead of `close`. Laki AI's answer: `speakOut` (say.ts `utter`); an agent's: phase `agent` until its
  finish, the app window's useDaemon `convoTell` on a turn's `done` (or `check`) and a `waiting` (800 ms on, still
  waiting) → preload `talkNote` → main's `talk-note` (only while a conversation's pill is open, with `talkList` as it is
  now) → the pill's `onTalkNote`: the talked-to tab's finish (`convo.agent`), any tab's ask (its target then, so a yes
  answers it), the newest three queued while busy. The words: shared/speak.ts `convoNote` (`spokenNote` read whatever
  Speak asks / Speak when done say: '' in Quiet, Recording mode, a private workspace's, Only on headphones on speakers,
  and the pill says *finished (not read out)*). `spokenMode`'s `laki` asks are said and left; its `enter` ones listen on
  (`asking.word`) and the same word said again answers (anything else drops it). A turn a usage limit or a sign-out
  ended is the agent's finish too. On headphones
  (`personalOutput(outputLabel())`, say.ts `watchOutput` once the mic's allowed) it listens while it speaks, and
  `talkingOver` cancels the speech; else the mic opens after. Esc or the key (but in an `answer`): `endConvo`. Nothing
  kept: each utterance goes through `talk-text` as the single message's. `test:ui`'s `talk-convo`: one turn (the smoke's
  utterance ends by itself), counted, sent, listening again. Tested in `test/talk.test.ts` and `test/speak.test.ts`.
  B8, a workflow's question instead: renderer-phones.md, the island.
- **Route by first words** (Q5, `settings.voice.route`, unset on; `aiWord`): shared/talk.ts `routeOf` (pure, tested
  in `test/talk.test.ts`). Q5b first, the talk pill's only (`note`, `todo`: `voice.routeNote`, `routeTodo`, unset on;
  the Say it window passes them off): `NOTE_WORD` (note, нотатка, замітка) and `TODO_IN` / `TODO_AT` (to-do, todo,
  справа, зробити; `in|for|on|в|у|для <project>` then a colon or comma) at the very start → `@note` / `@todo` (its
  project, else `last`); main's `voiceNote` (the note `settings.voiceNote`, else `noteNew` Voice; a paragraph block
  `voice-<ms>` and its Markdown line, `noteSave`) and `voiceTodo` (`todoAdd`), each leaving `talkTakeBack` for the
  pill's Undo. Then the words before the first comma, colon, spaced dash or pause (…, a sentence's end), 4 at
  most (a new task's project 4 more), after the word fixes (`voiceFix`: the Say it window's macOS dictation; the
  cloud's voiceText has them in): Laki AI's word (`aiWord`, else Laki; while it's on) → `@ai` (main's `aiAsked`:
  `aiAsk` in the background); `new task [in <project>]` → a new workspace there (`newWsWin(prompt, project)`: the
  new window's `?project=` and `new-prompt`'s); a workspace's name or a tab's `alias`, `norm`ed (marks off, Cyrillic
  in Latin letters, `- _ . / @` as spaces) and compared without spaces, exact first, else `dist` 1 (2 past 5
  letters); two candidates: none. App's floats carry `pid` and `alias`, `floatOpts.route` the projects, `aiWord`
  and `fixes`; main's `routeFor` adds `aiOn`, `last` (`talkProject`) and `lastTab`. The talk pill shows the match
  (`.t-to.moved`) `ROUTE_MS` 1.5 s, `ROUTE_FAR_MS` 3 s into another project than the last; Tab another, ⏎ or the key
  now, Esc not at all. Say it (voicePage): ⏎ routes once (`decided`): the text without its address, the select on
  its target, *sends in a moment* unless Esc, a keystroke or another pick stops it; no match with nothing picked:
  `talkDefault`'s. Only the floats' agent tabs, never a shell; nothing it routes runs a command.
- **A floated tab** (main's `tabWins`, `tab-float` IPC through App's `floatTab`: the tab's menu › *Float in its own window* (`popOut`), ⌘K, and the
  pane's *Show it* / *Bring it back*): `panelWin` `?window=tab&tab=<id>`, `NewWindow.tsx` `TabWindow` (its head the
  title bar; a `Term` of its own at the tab's ⌘± size: one more client of the session, the PTY sizes to whoever typed last;
  its ⌘-clicked files through main's `open-path`, which takes these windows too), closed when the
  tab goes. Main sends `floating` (the ids) as one opens or closes; App's `floated` shows `.floated` in that pane
  instead of a `Term`.
- **The side panel in its own window** (L5; main's `panelOpen`, `panel-float` / `panel-floating` IPC from the app window
  only, `onPanelFloating`): SidePanel's `float` (its head's `popOut`, ⌘K's *Move the side panel to its own window*) asks
  main for a plain window (not a panel: it can go to another screen) loading `?window=panel`, `NewWindow.tsx`
  `PanelWindow`. Its bounds, and `open` (true at quit: reopened as the app window asks `panel-floating` on load), in
  userData's `panel.json`. `panelWin.ts`: the app window's `usePanelHost` posts `{ say: { ws, info (infoOf), git, sim,
  turn, active } }` (active: its agent tab on screen) on a BroadcastChannel (`laki.panel`) after each render it changed, answers the window's `hello`, and runs its
  `do`s (`act` prAct, `fix`, `log`, `auto` setAuto, `rename`, `attach`, `go`, `sees`; an extension's `ext` full view or
  page, `extDo` Laki command, `link` laki:// link, through its `widgetApi`) with `window.focus()` first;
  `showPanel` while out switches that window's tab (`tab`). App's `panelShown` is false while out; main's `closed` sends
  `panel-floating` false and App opens its panel again. The window's own panelApi (`PanelWindow` `papi`: the daemon's
  calls, its own toasts, asks and a small file menu, a file's preview in place of the panel), its tab
  `laki.panelWinTab`. Main lets it `open-external`, `quick-look`, `drag-out`, `reveal`, `open-path`, `menu-popup`,
  `accent` and `scrollbars` (`from(e, …, 'panel')`), and `capture` (shots.ts: its own Preview's webview, `from(e,
  'panel')` and the webview's host checked). Its extensions' panel tabs as the app window's (`ext`, `extApi`: the
  daemon's calls, the rest `do`s; a dialog an extension says shows only its toast there), and the Preview's Pick and
  screenshot go to `active` first (`agentTabs` sorted). test:ui's `panel-window` and `panel-back` steps.
- **The global hotkey** (`settings.hotkeyOn`, unset on; `hotkey`, unset `HOTKEY` ⌃⌥⌘L, keyLabel's text): App sends it
  to main's `hotkey` IPC once settings come (main's `accelOf`: two of ⌃⌥⌘, or one with Space or an F key, else refused; → `globalShortcut`
  through `bindKey`, `keys.open`; it shows the app's window), Settings' `HotkeyField` too, which says when another app (or
  the other hotkey: `grab` never puts both on the same keys, and gives one the keys it asked for once the other lets go,
  `wants`) has it (`register` false); the Keys page shows the same group (`globalKeys`), and Help the keys in use
  (`GlobalKeys`: App's `hotkey` and `shotKey` once main took them, `held`). Screenshot to Laki AI (`settings.shotAsk`, on unless false, only while `aiOn`, a Mac only: preload's `shotKey`;
  `shotKey`, unset `SHOT_KEY` ⌃⌥⌘S): App's `shotKey` to main's `shot-hotkey` (false: off, `shotOn`; `keys.shot`), and the
  menu bar's *Screenshot to Laki AI…* while on: `shotAsk`, `screenshot` `-i` (one at a time: `shooting`), then `aiWin`
  with the PNG (`ai-shot`, or `aiShots` until the page's `ai-shot-ready`, `did-navigate` its reset: preload's `onAiShot`); `AiWindow` hands it through `AiPage` to PromptInput's
  `shot`: added as a pasted image (`add`), then the mic on (cloud's `voiceStart`, else macOS dictation) as the window gets
  the focus (5 s at most).
- **`Find.tsx`**: the ⌘F bar (`@xterm/addon-search`). Matches are `--find` (yellow); while it's open the
  terminal's `minimumContrastRatio` keeps their text readable. In a diff (Changes' `sp-body`, the full review's
  `.full-review`, each `data-find`), Diff.tsx' `DiffFind` instead: App's `findIn` sends `laki-find` to the `[data-find]`
  the pointer went down in last (`lastDown`), or the full review while it's shown; the lines' text found by a
  TreeWalker (not `.dl-n` or `.dl-blame`), marked by the CSS Custom Highlight API (`laki-find`, `laki-find-on`),
  found again as the diff changes (a MutationObserver); a folded file's lines aren't drawn, so aren't found. The
  Reader's `.reader-scroll` is a `data-find` too. ⌘F seeds the box with the selection (`text.ts` `seedOf`: one line, up
  to 1,000 characters): the terminal's (`getSelection`, not the match the bar itself selected, `hit`), else the page's
  inside the `[data-find]`.
- **HDR glow** (Labs, settings.hdrGlow, on only if true; Settings › Appearance under Motion, with its probe: the
  accent beside `color(srgb-linear 4 4 4)` under `dynamic-range-limit: no-limit`, white where there's no HDR):
  App's `.app[data-hdr]` (text.ts `hdrOn`: the setting, `(dynamic-range: high)`, neither Reduce motion nor Reduce
  transparency); styles.css draws the edge glow's line and the newest Needs you card's ring in `--hdr-wait`, the
  waiting color ×2.5 in linear light (relative color syntax), under `dynamic-range-limit: no-limit`, inside the same
  media guards. Electron 45 (Chromium 156) supports both; tried here on a Liquid Retina display only (it reports
  `dynamic-range: high` with little headroom), so whether it's visibly brighter is for an XDR display's eye. The
  floating bubbles keep their look.
- **The edge glow** (settings.edgeGlow, on only if true: a new install's, core.ts `NEW_DEFAULTS`; Settings › General ›
  Notifications): App's root `.app` gets `data-glow` while nextStep.ts `waitsElsewhere(view, tab, front)`: an ask or a
  secret request waits in a tab that isn't the focused one, the window in use (`front`, as `html.away` goes), no Do not
  disturb, Recording mode's hidden workspaces (`veiled`), muted and archived ones aside; never `narrow`. styles.css'
  `.app[data-glow]::after`: one fixed, `pointer-events: none` layer at `--r-window`, an inset ring and glow of
  `--waiting` (color-mix), its opacity alone moving (`edge-glow`, 2.6 s, `--ease`), under dialogs
  (`calc(var(--z-dialog) - 1)`); reduced motion or Motion's none: a still 1px line; none in a flat look (`:root.opaque`)
  or with a coarse pointer. The small windows (NewWindow.tsx) have no App root, so none there.
- **The change map** (Diff.tsx `ChangeMap`, Changes' `sp-body` and the full review's `.fr-diff`): a `--cmap-w` strip at
  the scroller's right edge (a sibling, absolutely placed by the scroller's offsets; the scroller gets `cmap-on`, its
  padding for it). Each hunk (`hunkSpans`: a `.dl-hunk` head to its last row before the next, adding, taking out or
  both), `.fr-inline` (a comment not sent yet: `--waiting`) and `.fr-thread` (a review thread: `--hunk`) measured as the scroller resizes or its DOM changes (a ResizeObserver, a MutationObserver,
  one frame each; never on a scroll), then text.ts `marksOf`: scaled to the strip, at least 2px, a lane's marks closer
  than 2px one (a hunk with both: `cmap-both`, two halves); past `MAP_MAX` (400) each lane's marks merge two by two
  until it fits. A frame shows what's in view; a click or a drag scrolls there (pointer capture, when the pointer is
  still there). None while it all fits, in a window under 600px or with a coarse pointer (a phone); `aria-hidden` (the
  keys and ⌘F do the same). test:ui's `review-map`: the demo's diff drawn 4× tall in a 460px window, a press near the
  strip's bottom scrolls.
- **Errors** (ui.tsx `Boundary`): main.tsx wraps every window's root and App's `Lazy` each lazy page (`Waiting` its
  Suspense fallback): a throw while drawing, or a page's code gone (remote access after an update), says so with
  *Reload* (and *Close* for a page) instead of a blank window. Main's `render-process-gone` reloads the window, at most
  once a minute.
- **`themes.ts`**: `THEMES`, `applyTheme` (sets the CSS variables on `<html>`, some also under the names Laki
  Go used; `default` leaves the stylesheet's; then `gateRules`: a rule whose every selector starts with another look's
  or motion's `[data-look="x"]` gets the selector `#laki-off` until that one's picked, its own text kept: Chrome tried
  all 500 on every element, `[data-look] :is(…)` can't be filed under a class), `paintTheme` (a theme that really
  changes, by `themeKey`: its id and look, cross-fades in a view transition of 200 ms while `html.theme-fade` gives the
  root its snapshot; Settings' `paint`, App's paint and the system's light/dark turn; `morphOk` as ui.tsx' morph (it
  lives here now); not the first paint, a hover's preview (`applyTheme`) or the same theme again; a call while one
  waits joins it), `termTheme` (xterm colors from `--ansi-0…15`). Gradient themes set `--app-bg` and a
  transparent `--term-bg` (xterm runs with `allowTransparency`). A theme after a game or film has an evocative name
  and its `aka` (the game's or film's words), which Settings' theme finder also matches. `--accent-ink` is the accent as text (every `color:`
  of it; fills and borders keep `--accent`): `readable` darkens it (lightens, on a dark theme) to 4.5:1 on the theme's
  background and panels, so a light theme's bright accent stays bright where it fills; the selection is the accent at `--sel-a` (`::selection`;
  `selAlpha`: `SEL_A`, 30%, a light theme's `SEL_A_LIGHT`, 24%, less where its text wouldn't read 4.5:1, 7:1 in High contrast, on those same backgrounds;
  `test/contrast.test.ts`), grey while the window isn't in use (`html.away`), and every field's caret is the accent
  (`:where(input, textarea, [contenteditable])`, a rule's own winning: a PIN's boxes); `--on-waiting`/`--on-error` are
  labels on those fills (`onAccent`). `test/contrast.test.ts` holds every theme to WCAG ratios (text 4.5; hints, status
  marks and terminal colors 3, a mark on the selection 2.5 (its shape tells it too), the dim grey 2.5; on the main area,
  the sidebar, the rail, panels and the selection; a gradient theme's on both ends): a new theme or color must pass it. A look that fills a selected tab or row gives its marks the text's
  color (looks-base.css' last rules).
- **E9: a look's file** (`themes.ts` `lookCss`, `lookStart`): `looks/<look>.css` holds every rule for that look, in
  looks.css' old order: its own, each rule several looks share (an `:is()` of them, a list), and looks-base.css' rules
  that came after its first one, again in their places, so whatever applies under a look keeps its order. looks-base.css
  (first load) has the rest: rules no look's alone (the interface font's, ones under `:not()`), `@keyframes`. A file
  loads by `import.meta.glob` as `applyTheme` sets `data-look` (Settings' theme cards preview on hover, so they load
  it then), one at a time, each file's new `document.styleSheets` kept as its own; every look file loaded but the
  current look's is `disabled`, so one left from a preview, later in the page, never reorders the cascade.
  `laki.look` (localStorage, every window's and the phone page's own) is the look set last: main.tsx loads its file
  (`lookStart`) with the fonts, before the first render. ask.html and floater.html draw no look.
- **`fonts.css`, `components.css`, `looks-base.css`, `looks/<look>.css`** (V2: in that order after `styles.css`, main.tsx; E9: each look's own rules a file of its own, loaded as it's set: below): the bundled fonts (Inter, JetBrains Mono, the other terminal fonts and the interface ones, `themes.ts` `UI_FONTS`; `fonts/NOTICE.md`), syntax colors (`.hl-*`), a look's tab bar
  line as `--tab-line` (a gradient across it as `--tab-line-bg` and `--tab-line-w`, one down it as `--tab-line-img`):
  styles.css' real tab draws it beside the selected tab (the bar's `::before`/`::after`, CSS anchor positioning on the
  tab's `--laki-tab`) and as the tab's border, never under it; not on a phone or the pill looks), glass
  (`html.glass`; Design's Frosted: `paintOf` forces glass, `applyTheme` sets `data-look` to it over the theme's, main's `glass` IPC moves the traffic lights 8px in, to the title row over its panels (the rail, the list and a left strip cards under it, as Cards' top row, a gap apart, the list's head row up in that row past the buttons; a page beside the rail a card from the top past them, `--f-clear`, its head row level with them), and `window.json` keeps that for the next start, looks/frosted.css) and the creative themes' looks (`[data-look=…]`, from a theme's `look`; their own fonts only with `uiFont` `theme`, `html.theme-font`:
  else looks-base.css' last rules give them `--ui-default`, SF Pro, Inter off a Mac), some selectors also name
  Laki Go's classes. `applyTheme` takes a `Paint` (theme, `uiFont`, glass and its sliders `glassWindow`/`glassSide`/
  `glassTerm` and `glassGlow`, and `sideClear`, and `motion`: `html[data-motion]`, Appearance's Motion, styles.css'
  last block: none ends every animation and transition at once, high adds entrances, a stagger and presses; `vertText`:
  Appearance's Vertical text, `--vt` on <html> (`sideways-lr` up, `vertical-rl` down), which every sideways label's
  `writing-mode: var(--vt, <its own>)` takes (`.fr-vert`, the Board's empty columns, plans.css' `.sd-lane .sd-label`);
  `diffLook`: Appearance's Diff style, `html[data-diff]` (`quiet`, else `filled`): styles.css' Quiet rules over `.sp-diff`
  (Changes, Review) and `.ask-diff` (an ask's card), the line's text `--fg` on 9% of `--add`/`--del`, `inset 3px 0` of
  it, its sign `.dl-mk` (Diff.tsx `sign`) in full color, word marks as Filled's; test/contrast.test.ts checks both; `paintOf` picks them from the settings, `paintKey` is what terminals watch). An empty page's background (`settings.backdrop`, Appearance's Empty page background: `BACKDROP`, stars, unless set; its tiles are live `Backdrop`s, counts by area): `Backdrop.tsx`, a 2D canvas under `.empty` (App's `.empty-wrap`; none behind a Browsers page) and under the New workspace page's body (ui.tsx `Page`'s `backdrop`: a `.page-frame` around `.page-body`, the canvas at z-index -1 over the frame's fill; a chrome design's card is the frame, so the stars are in the card, never under the head), the pointer on its parent stirring it; what the parent holds see-through (a fill, a blur, a border; not one covering it) is cut out, looked at again once a frame at most on a resize, a scroll anywhere in it or a DOM change; Motion high animates it at 30 fps at most, low only while the pointer moves or it settles, none draws it once; `--fg` and `--accent` read through a pixel (any CSS color), again on any change to <html>'s attributes (a theme, `html.away`). Glass sets
  see-through `--app-bg` (with the glow's radial gradients), `--side` and `--rail-bg` (`glassSide`) and `--term-bg` (`#rrggbbaa`: xterm reads only
  that), each surface text sits on (the floating surface, the sidebar and rail, the window's tint the tab bar is on) at
  least as strong as `glassOf` needs for it to read over any desktop: themes.ts `glassInk` takes the worst one (pure
  white under a dark theme, pure black under a light one) and finds the least strength from the slider's at which `--fg`
  reads 4.5:1 with `--muted` mixed toward it by at most `GLASS_MIX` (60%, so hints stay a step below the text), and
  `--muted` is that mix on glass (High contrast and More contrast set their own after); `test/contrast.test.ts` checks
  every theme's text, hints and inactive tabs 4.5:1 and the faintest hint (`--muted` at 80%) 3:1 there. The README's
  stills (smoke.ts `readme`) are taken over a bright wallpaper (`WALL`, `html[data-wall]`), a capture having no desktop,
  Glass › Strength (`settings.glassLevel`: clear, regular, tinted; themes.ts `GLASS_LEVELS` 56, 72, 88, `glassLevelOf`:
  anything else regular; Reduce transparency: regular) is where `--surface-a` starts (`surfaceAlpha`'s and `glassInk`'s
  `from`) and `html[data-glass-level]`'s `--glass-blur` (Clear 30px, Regular 24, Tinted 20; `--surface-blur` and
  `--cap-blur` from it); glass's capsules and Frosted's menus and tips follow `--surface-a` (+18%, +22%, +24%: Regular's
  90, 94, 96) rather than an alpha of their own; Frosted's menus, dialogs and toasts in a glass window share it more
  (+8%: Regular 80, Clear 64, Tinted 96; no blur of their own; Reduce transparency or no glass: the +22%). An agent may set it (gates.ts `AGENT_SETTINGS_OK`); Reset the
  interface drops it. and `glassGrain` (on unless false) `html.grain`: styles.css' `::after` of `--glass-grain` (a 120px SVG noise tile; not `--grain`, which the Noir, Workshop and E-Ink looks set as their own texture)
  at `--grain-a` (0.04, `html.light` 0.03), `overlay` (`soft-light` on a light theme), under the text of the floating
  surfaces (`.menu`, `.modal`, `.finder`, `.toast`: isolated, `z-index: -1`) and the splash, over the sidebar's and the
  rail's (their pop-ups must stay over the main area); none with `.opaque`, `.narrow`, Reduce transparency or a coarse
  pointer, nor on topo's menu or darkroom's sidebar (their `::after` is their own); `sideClear` (Settings' *Sidebar see-through*, without glass) only `--side` and `--rail-bg`, with `html.side-clear`
  (a clear body, `.main` alone on `--app-bg`; glass in the app too: the sidebar's slider is over the desktop, not the Window one's background) and the window's blur (`blurred`; the new-workspace window never: `NewWindow`'s paint); what floats is nearly opaque, never `backdrop-filter` (over the see-through window Electron repaints it badly:
  flicker, stale tooltips, rectangles around menus); the window's own blur is native
  (V5) *Translucent sidebar* (`translucent`, on unless false; `themes.ts` `material`: macOS's app, the Classic design, no
  glass, not Reduce transparency): `sideClear` there is its tint (unset or 0: `MATERIAL`, 85% of the sidebar's color, its
  own alpha dropped), main's vibrancy the `sidebar` material (`glass`'s 4th argument, `side`; glass keeps `under-window`),
  `html.material`: the tint once on `.app`, the rail, sidebar and status bar clear over it, `.main` a card (inset, `--r-panel`,
  a hairline, `--lift-2`); `--side-fg`/`--side-muted` (`materialInk`: `readable` over the tint on white and on black, the
  worst a wallpaper can be; `test/contrast.test.ts` checks every theme) for the words there. A Mac with it off: solid.
  (`setVibrancy` over IPC, App's `glassed`; `themes.ts` `LESS_CLEAR`: macOS's Reduce transparency turns glass and `sideClear` off in `applyTheme` and `blurred`, Settings notes it under Glass; `MORE_CONTRAST`, Increase contrast: `--muted` and `--line` halfway to `--fg`; the Paint's `highContrast`, Appearance's *High contrast mode*, off unless true: most of the way, and `--accent-ink` `readable` at 7:1; App repaints as either changes). `main.tsx` loads the fonts
  before the first render: a terminal measures its cells once.
- **`highlight.ts`**: the file preview's syntax colors, a regex per language family, up to `HL_MAX` (50 KB), and a
  workflow file's (`highlightWorkflow`, a line at a time: the Workflows editor's File view);
  tokens become React text, never HTML.
- **Sidebar styles** (`settings.sideStyle`, `SIDE_STYLES` in Settings.tsx): `.sidebar[data-style]`; status: `wsRow`'s
  `data-state` (its rollup) colors the row's bar, `.ws-line` fills to `--p` (its agents' highest `progress`); Sidebar.tsx' `wsRow` adds
  `.ws-sub` (branch, `STATE_WORDS`, progress, PR, diff) for extended and cards, `.ws-last` (the agent's last answer)
  for cards; compact is CSS only. Extended and cards keep the ⋯'s place (`visibility`) and the marks on hover: rows as tall
  as their first line's marks would jump. `sideLook.icons` is `--ws-icon`, every row mark's size (avatar and GitHub's alike).
- **CSV** (`SidePanel.tsx` `CsvTable`, `text.ts` `csvSep`/`parseCsv`/`toCsv`): a `.csv`/`.tsv` preview's Table (or
  Raw, `laki.csv`); editing a cell rewrites the file through `toCsv` (`parseCsv`'s `quoted`, cell by cell: a quoted cell stays quoted, a
  new row's like the row above, a new column's like the cell before; LF only: FilePreview's save puts CRLF back), saved like the
  text edit. An Excel workbook (`.xlsx`, `.xlsm`): fileRead's `sheets` (the daemon's `sheet.ts` `readSheets`: the zip
  through node's zlib, each sheet's values; dates by their cell's number format, the 1904 system too; `SHEET_ROWS`,
  `SHEET_COLS`, `SHEET_CELLS`, 20 MB, a part inflated past 64 MB refused, 96 MB inflated in all; each part inflated and
  read once per call (20 sheets that point at one part: one read), shared strings no more than `SHEET_CELLS`; one pass
  over each part's tags (`walk`), no pattern that can run to the end per start; no table on a host: a file card). It
  runs in a worker (`files.ts` `sheetsOf`, the entry `sheetWorker.ts`, `out/main/sheetWorker.js`): 256 MB of heap, 3 s,
  past either or a limit a file card with *Too big to show as a table* (`why`), so a crafted workbook never stalls the
  daemon, shown read only by
  `CsvTable`'s `grid`, a `.seg` tab per sheet (`.pv-sheets`). A PowerPoint deck (`.pptx`, `SLIDES_MAX` 50 MB): fileRead's
  `slides` (`daemon/slides.ts` `readSlides`, in the same worker with `kind: 'slides'`, on `sheet.ts`' `unzip`/`walk`): each
  slide's elements in EMU (groups flattened through their transforms; placeholders placed from the layout, then the master;
  theme colors through the master's theme), text runs, pictures as data URLs (`PICS_MAX` 24 MB in all; a linked one, a
  part outside the deck (`partOf`) or an unknown type: a label), tables, a label for a chart, SmartArt or object; `SLIDES`
  100, `ELS` 400 a slide, `NODES` 200k (`cut`). A `.ppt` or an OLE file (an encrypted `.pptx`): `why`. `SlidesView.tsx`
  (lazy, `slides.css`) draws them in `cqw` units; a click picks an element and its note goes out as a file comment
  (`FileNote.where`: *slide n, its label*). The Artifacts gallery's big view draws them too. A SQLite database (#1: `.sqlite`, `.sqlite3`, `.db`,
  `.db3` with SQLite's header, 2 GB at most; `daemon/db.ts`) comes with its tables (`fileRead`'s `db`; each count stops
  past `DB_COUNT_MAX`, 10,000: `more`, *10,000+ rows*), and `DbView`
  asks `dbRead` (FilePreview's `db`, the `file.db` cap) for a table's rows (`DB_ROWS`, sorted by a column's head,
  filtered by words in any column: `LIKE` with `%` and `_` escaped), its schema (its CREATE, indexes and triggers) or a
  query (SELECT or WITH only, one statement, `DB_QUERY_ROWS`), opened read-only, in a worker (`files.ts` `dbOf`,
  `dbWorker.ts`: 256 MB, 5 s); Copy as CSV. ponytail: no editing yet, nor a host's database. Math: `shared/markdown.ts`
  reads Pandoc's dollar rules (`inline`'s `math`, `display` for `$$…$$` in a sentence; `parse`'s `math` block for `$$`
  on lines of its own, no blank line inside: `mathBlock`; `texOf` as written, what `markdownHtml` and `cellText` give);
  `MarkdownView.tsx` `MathTex` draws it with KaTeX (`katex`, the copy mermaid takes, named in package.json's devDependencies at the same version; its CSS and its fonts, bundled files, and
  `katex/contrib/copy-tex` imported on the first formula: out of the first load), `trust: false`, `throwOnError` (an error:
  the TeX as written, the error its tip); `MathBlock` is the card (`.md-math`, Copy LaTeX). ```` ```mermaid ```` blocks: `MarkdownView.tsx` `Mermaid`, the `mermaid` package imported on first use
  (`securityLevel: strict`), each chart an `<img>` of its SVG (inline, a brainstorm's 50 were 18k nodes that every
  next chart laid out again), in `FONT` (an image has no web fonts), drawn once ui.tsx' `useNear` says it nears the
  screen, one at a time with a yield between (`turn`), kept by theme and text (`pics`, 200). Drawn, it's ui.tsx' `ZoomPic`: ⌘-scroll
  or a pinch (a wheel with ctrlKey, a non-passive listener; a touch screen's two pointers) zooms 1× to 8× about the pointer (a `transform` on the
  `<img>`), a drag pans once zoomed, a double click zooms 2× there or fits it and drops its height, its corner's + − Fit (`.zoom-ctl`); CSS `resize: vertical` is its grip.
  A picture shown big (`BigPic`, `.zoom-pic`: the artifacts' big view, the Reader's, Laki AI's, a terminal link's card) is the same, a plain scroll panning it, + − Fit always shown. `useNear` also holds back
  diagram.tsx' `DiagramView` (a React Flow each) until scrolled to; a prototype's frame is `loading="lazy"`.
- **`shared/markdown.ts`**: `markdown` (blocks) and `inline` (shared: a shared tab's page renders it too): a Markdown file as a tree (GitHub's common subset; `html`: GitHub's text and a repo's files, `fromHtml` reads its tags into the same tree, `<details>` a `details` block, unknown tags and code left as text; never for what people and agents say), which
  `MarkdownView.tsx`'s `Markdown` (and `Folded`: a few lines, Show more) renders as React nodes (a table as `MdTable`: its hover
  button's menu copies shared/markdown.ts `tableAs` as Markdown, CSV or HTML, the HTML with the Markdown as its plain text;
  code blocks through `highlight`; links open in the browser,
  images show as links: the preview fetches nothing). `FilePreview` switches Rendered / Raw (`laki.md`; a jump to a
  line opens Raw); its *Outline* (⌘⇧O on `.preview`) is `outlineItems`: the rendered page's `h1`…`h6` as a `useMenu` menu under its filter box, a pick `scrollIntoView`s it (the artifacts' big view's and `ArtifactView`'s too). Tested in `test/markdown.test.ts`.
- **Quick Look** (U14): Space on a focused file row (Changes, the full review's list, Files, Artifacts: ui.tsx `act`'s
  `space`) or a file menu's *Quick Look* (menus.ts `fileMenu`) calls `PanelApi.look`, App's: the workspace's `path` (an
  artifact: `storage`) joined with the row's path, never typed text, then `bridge.quickLook`, main's `quick-look` (`from(e,
  'tab')`; a regular file after `realpath`; macOS only: `BrowserWindow.previewFile`). None for a deleted file (`D`) or a
  workspace with a `host` (SSH, a codespace).
- **Drag a file out** (C10): the same rows (Changes, the full review's list, Files, the Artifacts bar's tiles, the Reader's
  turn files) are `draggable` while `PanelApi.drag` (`ArtifactsApi.drag`, `ReaderApi.drag`) is set: App's, only with
  `bridge.dragOut` (the app, not a phone's page) and no `host`. `dragstart` is cancelled and `bridge.dragOut(<root>/<path>,
  root)` sends main's `drag-out` (`from(e, 'tab')`), which runs at once, while the mouse is down: `realpathSync` both,
  guards.ts `dragOk` (inside root, never `/` or home as one; test/main-guards), a regular file, none of the data folder's
  own (only its `storage/`), then `webContents.startDrag` with the kind's icon (`app.getFileIcon`, cached by extension
  after its first drag; a generic document's meanwhile). A deleted file (`D`) and a kept link aren't draggable.
- **Sounds** (`settings.voice.earcons`; shared/types.ts `earconsOn`: unset, on unless `notifySound` is `none`; never
  in Quiet): earcon.ts' Web Audio sines, a rising 520→680 Hz chime as a recording starts, a 620 Hz tick as it's sent,
  a falling low one when the mic fails. voice.ts' Fn and mic (from the view: its settings, `dnd.until`); the talk pill
  by App's floats `earcons` (main's FloatOpts, the pill's `Talk.earcons`; none in a smoke run or each conversation turn).
