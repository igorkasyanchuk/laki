### The quick bar (Q1)

Main's `quickWin` (its global hotkey `quick`: `bindKey`, Settings' `quickOn` and `quickKey`, off until turned on,
`QUICK_KEY` ⌥Space suggested, `quick-hotkey` IPC; the menu bar's *New Task…*; the bubbles' New task; `laki://quick`,
which main opens itself): `panelWin({ window: 'quick' }, …, down 0.16)` (it, the new-workspace window, a tab's own window and a floated simulator get macOS's
`popover` vibrancy (a tab's: its head tinted, its terminal solid on it, `.tab-win-body`; a simulator's: `.sim-win-body` tinted too, the device on the glass), `visualEffectState: 'active'` and rounded corners unless Reduce transparency; NewWindow.tsx sets
`html.panel-glass`: the page a 62% tint of `--panel` with a lit top edge; the talk pill's window too, floater.ts' `talk`,
its page `body[data-os='mac'] #talk` a 62% tint of `--bg` with the window's 12px corners under
`prefers-reduced-transparency: no-preference`), a `type: 'panel'` near the top of the screen
with the mouse, one at a time. `NewWindow.tsx` `QuickWindow`: `targetsOf(view)`: a new workspace in `LAST_NEW`'s project
(else the first), each agent tab that waits or is idle (`send` with `whenIdle`, `agent`), Laki AI when `aiOn`; Tab or ⇧Tab
in the box, or `@word ` at the start, turns the chip; `PromptInput` (⏎ sends: `wsNew` with the last picks when it's
the same project, `send`, `aiAsk`), then `window.close()`, so the app you were in keeps the keyboard; a failure leaves
the text and says why. Its mic (⌘⇧M: cloud voice, else macOS dictation) and screenshot (⌘⇧S: `quick-shot`, main's
`screenshot` with the bar hidden; its PNG into the box as `PromptInput`'s `shot`); *More…*: `quick-more`, the bar closed
and `newWsWin(text)`. Its height follows the page (`quick-height`). Every IPC checks its sender (the quick window's
webContents, `from(e, 'quick')`). ui-smoke's `quick-bar` step: the link, a line typed, Send, one more workspace.

Show and tell (Q7): main's `tellShot` (its global hotkey `tell`: Settings' `tellOn` and `tellKey`, off until turned on,
`TELL_KEY` ⌃⌥⌘T suggested, `tell-hotkey`; the menu bar's *Show and Tell…*; the bubbles' + › *Show and tell*,
`floater-act` `tell`): `screenshot(true)` (the bubbles out of it), its PNG kept (`tellPng`) and `quickWin()`; the page's
`bridge.onTell` says `quick-tell-ready` as it's up (`quickReady`, false again on a new window or a reload) and main sends
`quick-tell` `{ png, mic, dictation }`: Laki's Microphone access (`getMediaAccessStatus`) and macOS dictation on
(`defaults read com.apple.HIToolbox AppleDictationAutoEnable`). `QuickWindow`: the picture replaces any before it, into
`PromptInput` as its `shot` (cloud voice starts with it); macOS dictation once the bar has the keyboard; neither: the box
to type in (its placeholder says which). ⏎ sends both (`tell.ts` `handOff`, the quick bar's own send: the path in the
words as a pasted image's for `send` and `wsNew`, an image for `aiAsk`); E in an empty box, or ⌘E, is `quick-annotate`:
the bar hidden, `annotate(png, 'quick')`, whose Done sends `quick-tell` back (`edited`, its note added to the words) and
whose close shows the bar again; Esc drops both. Screen Recording refused (`screenOff`: denied or restricted before the
shot; not granted after one that brought no picture): `privacySay`, a notification naming it, a click opening its pane
(`x-apple.systempreferences:…Privacy_ScreenCapture`); a cloud-voice Microphone refused: the bar says so with a link
(`privacy-pane`). Never tried again by itself. Tests: `test/tell.test.ts` (`handOff`, and a path and words reaching an
agent tab and a new workspace through the daemon); ui-smoke's `show-and-tell` step skips screencapture (the app's icon as
the picture) and checks the bar has it.
