### Preview

The side panel's Preview: a `<webview>` (`webviewTag`) made by hand in `SidePanel.tsx` `PreviewTab`. Its address bar
is `text.ts` `previewUrl` (a path on the port, `:5173`, `localhost:…`, a site, a URL) and `previewAddr`; a size
(`SIZES`, `parseSize`, the devices bar) gives `.web-host` that width and height and `transform: scale()` down to
`.web-body`. V32: *Compare sizes* (`cmp`, never kept; text.ts `fitSizes` over `COMPARE`, one scale): the tab's own webview is
one of them (absolute, so it never changes parent), the others are `CompareFrames.tsx`' (lazy), muted, at the same URL and
Reload; a click on one swaps sizes with the main one. Gone with the toggle, a size picked, or no room (hidden). Main's
`will-attach-webview` drops any preload, forces no node, sandbox and context isolation, and refuses a `src` that
isn't `http://localhost` or `127.0.0.1` (the first page; after it, the address bar and links go to any website: `go`'s
`SITE`, a bare `example.com`, is https), or a partition other than `persist:preview`, whose session grants only
`PREVIEW_OK` permissions (Electron grants all by default). No `allowpopups`: its popups are blocked. `capture` (IPC) takes a webview of the
asking window by its `webContentsId` and returns a PNG (base64); `ShotBox` saves it (`imageSave`) and sends its path to
the agent. The crosshair (F5's design mode: `pick`, the app only, a local page only: `LOCAL`, the button shown and the pick
refused elsewhere; ⌥⌘P, `KEYS`' `previewPick`: keydown.ts with the focus in `.web-tools` or `.web-body`, or main's
`before-input-event` on a `persist:preview` guest, sent as `browser-key`; both fire `laki-preview-pick`) runs
`pickElement`'s source in the page (the webview's `executeJavaScript`, the guest's webContents': no preload, no bridge):
it outlines what's under the mouse and resolves the clicked element (a short unique CSS selector, its opening tag, id,
classes, text up to 200 characters, size, its outerHTML up to 1,500 characters, the computed CSS of `CSS_KEYS` that
isn't a default, its rect and the page's width, the URL), or null on Esc (`window.__lakiPick(null)` cancels it from
outside); the app then captures the webview and `crop`s it to the element (a canvas, scaled by the image's width over
the page's) and opens `PickBox` over `.web-body` by the element (`pickAt`: under it, above when there's no room): the
selector, size, text, the screenshot, `sourceGuess`'s files (daemon files.ts: `git grep -l -F` of `pickWords`, its id,
hand-written classes and text's start, the first in one or two files, 3 s a word), your words; *Send to* the first of
`PanelApi.agents` (`toAgent`, as its turn ends). text.ts `pickPrompt`: your words, then the element in a fence
(shared/fence.ts `fenced`, `untrusted`: the page's own text, data), the saved screenshot's path, `Likely source:`. In a browser on the Mac it's an iframe (the CSP's `frame-src`); elsewhere, a note.

A new, empty Browsers page (nothing loaded: `blank`, till a page or an address) lists *Running dev servers* (`DevServers`;
text.ts `devServers`: each workspace's `ports` but a Browsers one's, `portNames`' name, `procs`' process, by project),
the webview under it at no height (`.web-body.gone`); a click loads `http://localhost:<port>` there.

A Browsers page's camera (`BrowserPane` `shot`, preload's `pageShot`, main's `page-shot`: the app window's own webview
only; what's in sight by `capturePage`, the whole page by `wholePage`, DevTools' protocol `Page.captureScreenshot`
`captureBeyondViewport`, 16384 CSS pixels tall at most, refused with its DevTools open), copied (`ClipboardItem`) or
saved as `~/Downloads/<host>-<date>-<time>.png` (`-2`… when taken), its path back for the toast (Body.tsx
`shotSaved`): *Attach to <workspace>* (text.ts `attachTo`: the newest of `laki.visits` with a live agent, `dropAgent`; *Attach to…*, a
menu of them, when there are more; read by `imageRead`, kept by
`imageSave`, then its Reader's box by `giveDraftPic` or its terminal's prompt by `toPrompt`; over 10 MB: its own path),
*Open* and *Reveal in Finder* (a toast's `more`: buttons after its first).
A pinch zooms a page (`shared/pinch.ts`): `pinchPage` runs in the page (`preload/page.ts` for every `<webview>`: Browsers,
the Preview, Compare sizes, the Canvas's live frames; an HTML artifact's sandboxed frame by the daemon's `?pinch=1`, `PINCH`)
and only says how the view stands (`laki-pinch` to its host, `artPinch` by postMessage); `renderer/src/pinch.ts` scales the
frame's element in its box, 1 to 3 times, the numbers held to it, and past 1 puts a capsule over the box's corner (V82,
`.pinch-cap`, pinch.css: *2.1× ✕*): a click puts it back and tells the page (`laki-pinch-reset`, `artPinchReset`), whose
own zoom would come back with the next pinch. A wheel with ctrlKey is the pinch, one the page takes
itself (a map) is left to it; two fingers move the view, at its edge the page scrolls; under 1.05 it settles at 1. The page's
layout, its ⌘± zoom and its screenshots stay as they are. Not Electron's `setVisualZoomLevelLimits`: Chromium gives a pinch
over a page inside a window to the window.
A Browsers workspace's page (`Browser.tsx` `BrowserPane`, over `.term-wrap` in place of the terminals; App's `browsed`:
ones opened since start stay mounted, `visibility: hidden`) is a `<webview>` in `persist:browser`: main's
`will-attach-webview` lets it start on any http(s) page, `did-attach-webview` turns a link to a new tab into a load in
place and gives a `window.open` popup (`disposition` new-window: a sign-in's) a small sandboxed window in the same
session, its opener kept (`allowpopups` plus `setWindowOpenHandler`), a link to a new tab (`disposition` background-tab: a middle click or ⌘-click, or the menu's *Open Link in New Tab*;
foreground-tab: target=_blank, selected only when that page is the one you see, U126) goes to the app as `browser-tab` (preload's `onBrowserTab`, with the page's webContents id), App's `quickNew`
with its `url`: a Browsers workspace of its own (a page that plays sound: main's `audio-state-changed` as `browser-audio`,
App's `sound` by workspace, a speaker on its sidebar row, `.ws-sound`, that mutes it through `browser-mute`; muted, it
keeps the speaker till unmuted), named by its host until its title (⌘T or the tab bar's + there: an
empty one; ⌘W: App's `closePage`, `wsRm` at once, the next one of the project selected; Undo or ⇧⌘T on a Browsers page (`reopenPage`, `closedPages.ts`: the last 10, kept in `laki.closedPages` across restarts, F77: the sidebar's + › Browser › *Kept*, `keptPages`; its row's *Delete browser, keep session* is `closePage` too) a `quickNew` of its URL, then its name (one you gave it), color and pin (`wsSet`) and its group (`reorder`);
from inside the page, main's `before-input-event` takes ⌘W and ⌘T from it and sends `browser-key`, preload's
`onBrowserKey`, App's keys as if typed there); a right click is main's `pageMenu` (link, image, selection or field, back, forward, reload, Inspect Element: `inspectElement`; the toolbar's `</>`: the webview's `openDevTools`), its session gets `PREVIEW_OK` permissions only and Chrome's user
agent without Laki's and Electron's names; on accounts.google.com (main's `googleSignIn`, every webContents of the session: the page and a sign-in popup) Firefox's (`FIREFOX`, the request's header too, no `sec-ch-ua*`), which Google lets sign in; its rejected page opens the sign-in in your browser (`shell.openExternal`, its `continue`), a popup closed, and `BrowserPane` says so. `text.ts` `browserUrl` reads the address bar (a URL, a site, else a
DuckDuckGo search).

A certificate Chromium refuses (shared/cert.ts, pure: `test/cert.test.ts`): main's `certificate-error`, for the
Browsers', the Preview's and the agent browser's sessions only, asks `certAsk` (an https or wss address that is this Mac's
or a private network's, `isLocalOrPrivateHost` (S47: never an IP on the internet), and a certificate that's self-signed or a private authority's, out of its dates or another name's:
anything else, a site by its name too, is refused as ever). Its `key` is host, port and fingerprint together; `trusted`
(main, in memory: gone as Laki quits) lets it through, its scripts and web sockets too. Not trusted: only a page's own
load asks (`isMain`; a request inside another page is refused quietly) through `pageAsk` (`kind: 'cert'`, AppParts'
`CertCard`: why, issued to and by, its dates, its SHA-256 as openssl writes it; *Trust this time* after half a second,
*Go back* focused, Esc too). Refused, the pane says why (`loadSays`). The agent browser's (`certRefused`): its open fails
with `CERT ` and the ask as JSON, and the daemon's browserGate.ts `certGate` puts a card on the Mac's screen (*Deny*,
*Trust until Laki quits*, picked on the Mac only); a yes opens it again with `trust`, the key, which a caller can't give
itself (`gatedBrowse` drops it). Gone on to another refused certificate, it asks again, `CERTS_MAX` (3) cards a step.

Leave or Stay: a Browsers page's or the Preview's page whose `beforeunload` asks to stay (only one you clicked or typed
in: Chromium's rule) fires main's `will-prevent-unload`; Electron keeps the page, and main asks through `pageAsk`
(`kind: 'leave'`, one open ask a page). AppParts' `PageAskCard`: *Leave this page? Changes you made may not be saved.*,
*Stay* (focused; Esc too) and *Leave*: its `page-answer` 'leave' sets main's `leaving` (5 s), so the next
`will-prevent-unload` of that page is let through (`preventDefault`), then the card does again what Laki's control
tried (`pageNav.ts`: `navTry` wraps the toolbars' Back, Forward, Reload and address; `navTried`, the last 3 s). With
none (a link in the page itself), the ask is answered with nothing and no card shows: the page stays, as before. The
agent browser's ops run inside `guarded` (agentBrowser.ts): such a page fails the op with why (*the page asked to
stay…; --leave leaves it anyway*) instead of waiting out its load, and stops that load (R20: `c.stop()`, so its
loadURL settles; the raced op's late end caught); `--leave` (the op's `leave`) lets it go. Tested in
ui-smoke (page-leave, page-stay, page-left) and `test/browse-leave.test.ts`.

The agent browser (`browse` above) is main's: hidden `BrowserWindow`s per workspace, its tabs (`AgentWin.tabs`, ops on
`at`'s; `AGENT_TABS` 5 at most; `tabs close` of the last leaves a blank one) (1280×800, a partition of
its own, `AGENT_BROWSER`, in memory: S12, never the Preview's cookies; `PREVIEW_OK` permissions; sandboxed, no popups, navigation and redirects kept to local URLs), destroyed after 10 idle minutes; #4: each tab's page log (`PageLog`,
a `WeakMap` by its webContents): every `console-message` and, through its `debugger` (attached as the tab opens, `watch`;
`Network.enable`), each request (`netEvent`: requestWillBeSent, a redirect ending the one before, responseReceived,
loadingFinished, loadingFailed), `LOG_MAX` (500) of each, each with its page (a main-frame `did-start-navigation`
starts the next); headers, a URL's query and a body (`maxPostDataSize` `BODY_MAX`) redacted as they come
(`shared/pageLog.ts`: Cookie, Set-Cookie, Authorization, API keys; JSON's and a form's password, token, secret and key
fields). The `console` and `network` ops read it (`pageLog`: this page's unless `keep`; `failed`, 4xx, 5xx and failed
loads; `n`, one request whole, its response body asked for then, `Network.getResponseBody`, binary as its size); the CLI
and batch print `logSays`;
A6's `snapshot` runs `SNAP` in the page (shared/browserSnap.ts): up to `SNAP_MAX` (300) visible interactive elements
(links, buttons, fields, a control's `[role]` (not a landmark's, a list's or a heading's), `[tabindex]`, contenteditable), each marked `data-laki-ref="eN"` after the page's
old marks are taken off, read as its tag, role, words (aria-label or labelledby, its label, text, placeholder, title,
an image's alt, a submit's value) and state (checked, expanded, disabled, filled: never a field's value), then said a
line each (`snapText`: `[e13] button "Sign in" disabled`, and how many more). A `ref` is that mark's selector
(`refSel`), checked first (none: `refGone`, *run snapshot again*: the page moved on or drew it again), so every op
and the gate's `FACTS` find the element as by a selector. Tested in `test/browse-snapshot.test.ts`.
click and fill run in the page (`pageJs`: the first match, scrolled into view; fill sets the value through the
native setter and fires input and change), then wait 300 ms (`settle`: and a load it started, 5 s at most). Open,
click and fill answer with what they caused (shared/types.ts `BrowseDid`): `nav` (moved), `errors` (`console-message`
errors), `blocked` (popups, and navigations off localhost, refused), 20 of each, this op's only; click and fill also
`changed`, `pageChanges` over the page's innerText lines before and after (+ added, - gone, `CHANGED_MAX` 20, then
how many more); an op (not fill) that changed nothing on the same page looks once more a second later (a fetch's answer). The CLI prints `browseSays`; MCP's `laki_browser` gives it as JSON.
select, check and scroll run in the page too (select: the option by its text, else value, else a text that has it,
through the native setter; check: a checkbox, a radio, a label's control or a `role` checkbox/switch/radio, clicked
only when it isn't so already; scroll: the element or the page by `px`, a screen, or to an `edge`, answered with
`scrolled`). Hover, press and drag are trusted input through the window's `debugger` (`cdp`: attached once, focus
emulated, as a hidden window has none): `Input.dispatchMouseEvent` to the element's middle; press's `keyEvent`
(shared/types.ts) as `Input.dispatchKeyEvent`; drag presses, moves in 10 steps and releases, with
`Input.setInterceptDrags` on, so an HTML drag (draggable) is caught as it starts and dropped on the target
(`dispatchDragEvent` enter, over, drop) while a pointer-events list just follows the mouse. back, forward:
`navigationHistory`. ponytail: main's code, no test drives it (Electron); `pageChanges`, `browseSays` and `keyEvent`
are tested in `test/units-more.test.ts`.
upload (#2): files.ts `uploadFiles` first (no SSH host or codespace, no home-folder project; 1 to 20 paths, each resolved
against the worktree, then `realpath`: inside the worktree's or its storage's real path, a file, `FILE_MAX` at most, so
a symlink out is refused), then a copy of each (opened `O_NOFOLLOW | O_NONBLOCK`, copied from that fd 64 KB at a time
into a `0600` file made with `wx`, never whole in memory; past `FILE_MAX` meanwhile: refused, no half copy) in
`<data>/uploads`, kept a day, to main: Chromium reads a picked file only when the page does, outside any sandbox, so the
path itself, swapped later for a link to a file the agent's sandbox won't read, would hand that over. Main checks each
path again (guards.ts `uploadsOk`: a regular file whose real path is inside its own `dataDir()/uploads`, tested in
`test/main-guards.test.ts`), then the selector is an `input[type=file]`, enabled,
`multiple` for more than one, then `DOM.setFileInputFiles` on it (by `objectId`, through `cdp`), and answers the names
the input then holds (`BrowseDid.uploaded`). The page sees real `input` and `change` events.


#1 Live view: the renderer sends `live` with each op it forwards (`settings.agentLive`, on unless false); after an op
(not tabs, console or network) main's `frame` blurs password and card fields with a style of its own (`MASK`, removed
after), captures the page, and sends a 640px JPEG on `agent-frame` with the op's line (a fill's text left out), its
URL, and whether it failed. The frame runs in the window's op queue, so the next op never sees the mask, held to 3 s
(a page stuck on an alert doesn't hold up the next op). AgentLive.tsx keeps the last 40 per workspace in memory (a run after 10 quiet minutes
starts afresh) and draws the card in `.term-wrap`'s corner. `agent-hold` (Take over) sets `AgentWin.held`, shows the
window and refuses ops (*the user has the page*) until Give back, or the window's close, which hides it instead and
says `held: false`; while held the 10-minute idle never closes the window under you. A7: `agent-record` (Record,
only while held) puts shared/browserRecord.ts `REC` in the tab, in an isolated world of its own (`laki-rec`: the
binding `__lakiRec` with `executionContextName`, `Page.addScriptToEvaluateOnNewDocument` with `worldName`, and
`Page.createIsolatedWorld` for the page there now; `Runtime.enable` so it's in each new document): the page's scripts
never see the binding, so none adds a step; each `Runtime.bindingCalled` is a `RecEv`, kept
(REC_MAX) and counted to the card (`agent-frame` `rec`); off, Give back or the close takes it out and answers
`flowOf`'s steps (the close's `agent-frame` carries `flow`), which AgentLive.tsx saves through the daemon's
`browserFlowSave` (browse.ts: `flowSteps` with REC_OPS, `secretsIn` masked again, `<storage>/flows/<name>.json` 0600,
never over another; the workspace's last agent tab told once, `whenIdle`). A password's, a card's, a one-time code's
or a token field's value never leaves the page (REC sends its kind). `laki browser batch` takes such a JSON file as well
as lines: its `{{secret:<kind>}}` slots from `$LAKI_SECRET_<KIND>` or refused, naming the step. Its first step opens where it started:
a local page by its path (`open /x`: the workspace's `$PORT` on replay), any other site whole (`redactUrl`). Record's
`Runtime` and `Page` domains go off as it stops.
U310: `liveCard.ts` `liveNext` is the card's state: a step opens it `auto` (10 s quiet: folded), you open it `you` (it stays).
`AgentLiveCard.tsx` (lazy) draws it and its picture big: `agent-shot`, main's, the page now at full width through the same
`MASK`. A workspace it's hidden in (localStorage) keeps no frames, unless you hold its page.
U301 (`test/keys.test.ts`): one `before-input-event` handler a guest (main/index.ts) takes `previewPick` (the Preview's), ⌘T and ⌘W (a Browsers page's) and what `guestKey`
(shared/keys.ts) names: getting around, as Settings › Keys has it, sent as `browser-key` to an app window; off with `guestKeys: false` (the `keys` IPC's second word). ⌃ let go after ⌃Tab
is sent as `ctrl-up`, so its walk back ends as in the window.
