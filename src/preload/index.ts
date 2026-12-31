// The renderer's only door to native code.
import { contextBridge, ipcRenderer, webUtils } from 'electron'

contextBridge.exposeInMainWorld('laki', {
  conn: (): Promise<{ port: number; token: string; refused?: string }> => ipcRenderer.invoke('conn'), // refused: another Laki's daemon won't take this window (why)
  title: (text: string, hide?: string[], doc?: { path?: string; dirty?: boolean }) => ipcRenderer.send('win-title', text, hide, doc), // this window's title (shared/title.ts): Mission Control, the Window menu, a screen share's picker; doc: its workspace's folder (macOS: ⌘-click the title) and uncommitted changes (the close button's dot)
  talkNote: (tab: string, kind: 'done' | 'ask', text: string, alert?: string) => ipcRenderer.send('talk-note', tab, kind, text, alert), // Q14: to the talk pill's conversation (main's: only while one is open)
  talkOpen: (): Promise<boolean> => ipcRenderer.invoke('talk-open'), // Q15: a conversation is open (a long answer's Laki AI sum only then)
  notify: (title: string, body: string, tab: string, sound?: string, actions?: { text: string; n?: number; label?: string; pick?: string }[], card?: { diff?: string; ask?: boolean; alert?: string; tone?: string; origin?: string; image?: string; progress?: object; note?: boolean }, speak?: string, what?: { kind?: string; ws?: string; name?: string }) => ipcRenderer.send('notify', title, body, tab, sound, actions, card, speak, what), // speak: read out (shared/speak.ts spokenNote)
  onSpeak: (cb: (text: string) => void) => ipcRenderer.on('speak', (_e, t) => typeof t === 'string' && cb(t)), // notify's speak, back unless the talk key is down; '': stop
  cardGone: (key: string) => ipcRenderer.send('card-gone', key), // a laki alert over: its card goes
  asking: (tabs?: string[], seen?: string[]) => ipcRenderer.send('asking', tabs, seen), // the tabs that wait: cards on screen and notifications of the others' asks go; seen (U176): finishes you've looked at
  sound: (name: string) => ipcRenderer.send('sound', name), // a timer's end: a macOS sound
  browse: (r: object): Promise<unknown> => ipcRenderer.invoke('browse', r), // the agent browser's op (main's hidden window)
  onFocusTab: (cb: (tab: string, panel?: string, file?: string) => void) => ipcRenderer.on('focus-tab', (_e, tab: string, panel?: string, file?: string) => cb(tab, panel, file)), // panel: changes (the island's Review)
  onEarn: (cb: (id: string) => void) => void ipcRenderer.on('earn', (_e, id: string) => cb(id)), // an achievement main saw: the global hotkey, a bubble's click
  onScreenReader: (cb: (on: boolean) => void) => (ipcRenderer.on('screen-reader', (_e, on) => cb(on === true)), void ipcRenderer.invoke('screen-reader').then(on => cb(on === true))), // U147: VoiceOver or another is on: now, and as it changes
  onFront: (cb: (on: boolean) => void) => ipcRenderer.on('front', (_e, on: boolean) => cb(on)), // Laki in front of other apps, or not
  onBrowserTab: (cb: (url: string, front: boolean, from?: number) => void) => ipcRenderer.on('browser-tab', (_e, url: string, front: boolean, from?: number) => cb(url, front, from)), // a Browsers page's link to a new tab
  onPageAsk: (cb: (ask: object) => void, end: (id: number) => void) => (ipcRenderer.on('page-ask', (_e, a: object) => cb(a)), ipcRenderer.on('page-ask-end', (_e, id: number) => end(id))), // #3: a page's sign-in or prompt(), and its end
  pageAnswer: (id: number, v: unknown): Promise<boolean> => ipcRenderer.invoke('page-answer', id, v),
  onSwipe: (cb: (dir: 'left' | 'right') => void) => ipcRenderer.on('swipe', (_e, dir: unknown) => (dir === 'left' || dir === 'right') && cb(dir)), // macOS: a trackpad's swipe between pages (main's swipe)
  onBrowserKey: (cb: (key: string) => void) => ipcRenderer.on('browser-key', (_e, key: string) => cb(key)), // a Browsers page's ⌘T or ⌘W (Settings › Keys': a shared/keys.ts id), or a menu bar item's id or key
  pickFolder: (): Promise<string | null> => ipcRenderer.invoke('pick-folder'),
  menuPopup: (model: unknown, x: number, y: number): Promise<string | undefined> => ipcRenderer.invoke('menu-popup', model, x, y), // Menus: macOS
  pathOf: (f: File): string => webUtils.getPathForFile(f), // a dropped file or folder
  openExternal: (url: string) => ipcRenderer.send('open-external', url),
  openPath: (path: string, root?: string): Promise<{ rel: string } | 'opened' | 'missing'> => ipcRenderer.invoke('open-path', path, root),
  reveal: (path: string): Promise<boolean> => ipcRenderer.invoke('reveal', path), // a file in Finder (a terminal's recent picture)
  dragOut: (path: string, root: string) => ipcRenderer.send('drag-out', path, root), // C10: a file's row dragged to Finder or any app
  appDir: () => ipcRenderer.invoke('app-dir'), // S91: the app's own folder, for Uninstall's row
  uninstalled: (cask: boolean, app?: boolean) => ipcRenderer.send('uninstalled', cask, app), // B3: the daemon's uninstalled: the app quits (to the Trash on a yes)
  ...(process.platform === 'darwin' && { kcWrapOk: (): Promise<boolean> => ipcRenderer.invoke('kc-wrap-ok'), kcWrap: (op: 'wrap' | 'unwrap', value: string): Promise<string | null> => ipcRenderer.invoke('kc-wrap', op, value) }), // keychain.ts' values wrapped with safeStorage (main's: a Developer ID build); null: it couldn't
  ...(process.platform === 'darwin' && { touchId: (): Promise<boolean> => ipcRenderer.invoke('touch-id'), confirm: (what: string): Promise<string | null> => ipcRenderer.invoke('confirm', what) }), // Touch ID (shared/confirm.ts): can this Mac ask; ask for one action, its ticket
  ...(process.platform === 'darwin' && { quickLook: (path: string) => ipcRenderer.send('quick-look', path), share: (url: string) => ipcRenderer.send('share-menu', url), bounce: () => ipcRenderer.send('dock-bounce') }), // U14: Space on a file row; U15: Share…, the Dock's bounce
  copyFile: (path: string): Promise<'image' | 'file' | 'missing'> => ipcRenderer.invoke('copy-file', path), // an artifact to the clipboard
  copyText: (text: string): Promise<boolean> => ipcRenderer.invoke('copy-text', text), // OSC 52: a program's copy (Body's clipCopy), focused or not
  openFile: (path: string, root: string): Promise<'opened' | 'missing' | 'viewer'> => ipcRenderer.invoke('open-file', path, root), // an HTML artifact as a file:// page in the browser
  dictate: () => ipcRenderer.send('dictate'), // macOS dictation into the focused field
  dictationSettings: () => ipcRenderer.send('dictation-settings'), // its language and microphone
  notifyBlocked: () => ipcRenderer.invoke('notify-blocked') as Promise<boolean>, // macOS shows none of Laki's notifications (cards.ts)
  onNotifyBlocked: (cb: (on: boolean) => void) => void ipcRenderer.on('notify-blocked', (_e, on: unknown) => cb(on === true)),
  notifySettings: () => ipcRenderer.send('notify-settings'), // System Settings › Notifications
  restartDaemon: (hung?: boolean): Promise<boolean> => ipcRenderer.invoke('daemon-restart', hung === true), // the stale bar's Restart when the daemon refuses this app (another Laki's); hung: the hung bar's (SIGKILL when it doesn't stop)
  onDaemonHung: (cb: (hung: boolean) => void) => ipcRenderer.on('daemon-hung', (_e, hung: boolean) => cb(hung === true)), // main's pings: 3 missed in a row, or answered again
  scrollbars: (): Promise<'overlay' | 'always'> => ipcRenderer.invoke('scrollbars'), // macOS's Show scroll bars: overlay unless Always
  onScrollbars: (cb: (s: 'overlay' | 'always') => void) => void ipcRenderer.on('scrollbars', (_e, s: 'overlay' | 'always') => cb(s)),
  clock: (): Promise<{ cycle?: string; week?: number }> => ipcRenderer.invoke('clock'), // the Mac's 24-hour time and first weekday (text.ts clockPrefs)
  onClock: (cb: (c: { cycle?: string; week?: number }) => void) => void ipcRenderer.on('clock', (_e, c: { cycle?: string; week?: number }) => cb(c)), // as the app becomes active
  accent: (): Promise<string | null> => ipcRenderer.invoke('accent'), // V9: macOS's accent color, #rrggbb (null off a Mac)
  onAccent: (cb: (c: string | null) => void) => void ipcRenderer.on('accent', (_e, c: string | null) => cb(c)), // as it changes
  glass: (on: boolean, light?: boolean, float?: boolean, side?: boolean, level?: string) => ipcRenderer.send('glass', on, light, float, side, level), // the window's blur behind see-through backgrounds (level: Glass › Strength, V1's Liquid Glass)
  onGlassR: (f: (r: number | null) => void) => void ipcRenderer.on('glass-r', (_e, r: unknown) => f(typeof r === 'number' && r >= 0 && r < 64 ? r : null)), // V1: the window's corner radius under Liquid Glass (themes.ts: --f-win-r); V15: 0 in full screen, null: the look's own
  ...(process.platform === 'darwin' && { haptic: (kind: string) => ipcRenderer.send('haptic', kind) }), // the trackpad's tap (main's laki-haptic): renderer haptic.ts
  nativeGlass: process.argv.includes('--laki-native-glass'), // macOS 26's Liquid Glass under the window (main's glassNative): themes.ts' html.mac26-glass
  // Linux: the window's own head (main's ownHead: no system frame), its three buttons; systemBar: Settings' switch for the next start
  ...(process.platform !== 'darwin' && process.argv.includes('--laki-own-head') && { winBtn: (act: 'min' | 'max' | 'close') => ipcRenderer.send('win-btn', act), winMaxed: (): Promise<boolean> => ipcRenderer.invoke('win-maxed'), onWinMaxed: (cb: (on: boolean) => void) => void ipcRenderer.on('win-maxed', (_e, on: boolean) => cb(on === true)) }),
  ...(process.platform === 'linux' && { systemBar: (on: boolean) => ipcRenderer.send('system-bar', on) }),
  titlebarDblClick: () => ipcRenderer.send('titlebar-dblclick'), // the title bar's empty room double clicked: macOS's own action (zoom, minimize, none)
  fullScreen: (on: boolean) => ipcRenderer.send('full-screen', on), // ⌘⇧⏎: the window full screen with the tab alone, or back
  dockIcon: (png: string) => ipcRenderer.send('dock-icon', png), // Settings' Dock icon
  hotkey: (label: string): Promise<boolean> => ipcRenderer.invoke('hotkey', label), // the global hotkey ('' none): false when another app has it
  keys: (over: Record<string, string>, guest?: boolean) => ipcRenderer.send('keys', over, guest), // Settings › Keys' over shared/keys.ts' defaults: the menu shows them
  // Screenshot to Laki AI's ('' none; false: it's off); macOS only: main's screenshot is screencapture
  ...(process.platform === 'darwin' && { shotKey: (label: string | false): Promise<boolean> => ipcRenderer.invoke('shot-hotkey', label) }),
  quickKey: (label: string): Promise<boolean> => ipcRenderer.invoke('quick-hotkey', label), // Q1: the quick bar's global keys ('' none)
  answerKey: (which: 'allow' | 'deny', label: string): Promise<boolean> => ipcRenderer.invoke('answer-hotkey', which, label), // Allow / Deny the newest ask's global keys ('' none)
  quickMore: (text: string) => ipcRenderer.send('quick-more', text), // the quick bar's More: the whole new-workspace page with its text
  quickShot: (): Promise<string> => ipcRenderer.invoke('quick-shot'), // its screenshot: a part of the screen, a PNG in base64 ('' cancelled)
  inboxKey: (label: string): Promise<boolean> => ipcRenderer.invoke('inbox-hotkey', label), // U192: the Inbox's global keys ('' none)
  tellKey: (label: string): Promise<boolean> => ipcRenderer.invoke('tell-hotkey', label), // Q7: show and tell's global keys ('' none)
  talkKey: (label: string): Promise<boolean> => ipcRenderer.invoke('talk-hotkey', label), // Q2: the talk key ('' none)
  speechLocales: (): Promise<{ locales?: string[]; none?: true; error?: string }> => ipcRenderer.invoke('speech-locales'), // the talk key's on-device engine's languages (none: not in this build)
  // Live transcription (voice.ts): Laki Speech for this window's mic, its lines as it listens (shared/speech.ts)
  voiceLiveCan: (): Promise<boolean> => ipcRenderer.invoke('voice-live-can'),
  voiceLiveStart: (locale: string, wav: boolean, id: number): Promise<{ none?: true; error?: string }> => ipcRenderer.invoke('voice-live-start', locale, wav, id),
  voiceLiveStop: (keep: boolean, id: number): Promise<{ text: string; audio?: string; error?: string }> => ipcRenderer.invoke('voice-live-stop', keep, id),
  onVoiceLive: (cb: (x: object) => void) => ipcRenderer.on('voice-live-ev', (_e, x) => cb(x)),
  // hold Fn (voice.ts): main watches Fn while this page asks (Chromium never gives a page Fn's own key events on macOS)
  fnWatch: (on: boolean) => ipcRenderer.send('fn-watch', on),
  menuState: (s: object) => ipcRenderer.send('menu-state', s), // U182: the Workspace menu's state
  sidebarState: (shown: boolean) => ipcRenderer.send('sidebar-state', shown), // View's Hide Sidebar or Show Sidebar
  selected: (tab: string, ws: string) => ipcRenderer.send('win-sel', tab, ws), // this window's tab and workspace ('' none): main routes a notification's tab or a link to the window showing it
  newWindowOn: (on: boolean) => ipcRenderer.send('new-window-on', on), // Labs' New Window: File › New Window shown
  onFn: (cb: (down: boolean | 'cut') => void) => ipcRenderer.on('fn', (_e, down: unknown) => cb(down === 'cut' ? 'cut' : down === true)),
  // the quick bar's: show and tell's picture (Laki's Microphone access, macOS dictation on), or the editor's drawing on it
  onTell: (cb: (t: object) => void) => {
    ipcRenderer.on('quick-tell', (_e, t: object) => cb(t))
    ipcRenderer.send('quick-tell-ready') // then main sends one taken before the page was up
  },
  quickAnnotate: (png: string) => ipcRenderer.send('quick-annotate', png),
  privacyPane: (which: string) => ipcRenderer.send('privacy-pane', which),
  quickHeight: (h: number) => ipcRenderer.send('quick-height', h), // as tall as its page
  // updates (main's update.ts): its state, or check, download, install; Settings' auto checks; the state as it changes
  update: (op: 'state' | 'check' | 'download' | 'install' | 'skip' | 'pass' | 'unpass'): Promise<object | null> => ipcRenderer.invoke('update', op),
  updateAuto: (on: boolean, days?: number, proxy?: string) => ipcRenderer.send('update-auto', on, days, proxy),
  agentHold: (ws: string, on: boolean): Promise<boolean> => ipcRenderer.invoke('agent-hold', ws, on), // #1: Take over, Give back
  agentShot: (ws: string): Promise<{ url: string; jpeg: string } | undefined> => ipcRenderer.invoke('agent-shot', ws), // U310: its page now, full width
  browserLend: (ws: string, id: number | null, browser: string, until?: 'turn' | 'time' | 'none'): Promise<boolean> => ipcRenderer.invoke('browser-lend', ws, id, browser, until), // Lend to agent (null: Take back; S61: until its turn ends, 30 minutes, or Take back)
  agentRecord: (ws: string, on: boolean): Promise<{ n?: number; steps?: object[] } | undefined> => ipcRenderer.invoke('agent-record', ws, on), // A7: Record in Take over
  onAgentFrame: (cb: (f: object) => void) => {
    const f = (_e: unknown, x: object) => cb(x)
    ipcRenderer.on('agent-frame', f)
    return () => void ipcRenderer.removeListener('agent-frame', f)
  },
  ...(process.platform === 'darwin' && { cookieBrowsers: (): Promise<object[]> => ipcRenderer.invoke('cookie-browsers') }), // #2: the browsers on this Mac and their profiles
  ...(process.platform === 'darwin' && { cookieImport: (o: object): Promise<object | null> => ipcRenderer.invoke('cookie-import', o) }), // #2: their sign-ins into Laki's
  updateBack: (): Promise<string> => ipcRenderer.invoke('update-back'), // #G1: Go back: '' as it relaunches, else why not
  onUpdate: (cb: (s: object) => void) => {
    const f = (_e: unknown, s: object) => cb(s)
    ipcRenderer.on('update', f)
    return () => void ipcRenderer.removeListener('update', f)
  },
  // the AI window's: Screenshot to Laki AI's picture (a PNG, base64), for its box
  onAiShot: (cb: (png: string) => void) => {
    ipcRenderer.on('ai-shot', (_e, png: string) => cb(png))
    ipcRenderer.send('ai-shot-ready') // then main sends one taken before
  },
  floatTab: (tab: string, on = true) => ipcRenderer.send('tab-float', tab, on), // a tab in a window of its own over every app, or back
  floatBot: (bot: string, on = true, at?: { x: number; y: number }) => ipcRenderer.send('bot-float', bot, on, at), // B40: a bot's chat in a window of its own over every app, or back
  botsOut: (): Promise<string[]> => ipcRenderer.invoke('bot-floating'),
  onBotsOut: (cb: (bots: string[]) => void) => {
    const on = (_e: unknown, bots: string[]) => cb(bots)
    ipcRenderer.on('bot-floating', on)
    return () => void ipcRenderer.removeListener('bot-floating', on)
  },
  botSeen: (bot: string | null) => ipcRenderer.send('bot-seen', bot), // the bot whose chat this window shows: its own window hides meanwhile
  botBack: (tab?: string) => ipcRenderer.send('bot-back', tab), // a bot window's own: the app, at that bot
  floating: (): Promise<string[]> => ipcRenderer.invoke('floating'), // the tabs in windows of their own
  floatSim: (device: string, ws?: string, on = true) => ipcRenderer.send('sim-float', device, ws ?? '', on), // a simulator in a window of its own, or back
  simFloating: (): Promise<string[]> => ipcRenderer.invoke('sim-floating'),
  onSimFloating: (cb: (devices: string[]) => void) => ipcRenderer.on('sim-floating', (_e, d: string[]) => cb(d)),
  onFloating: (cb: (tabs: string[]) => void) => ipcRenderer.on('floating', (_e, tabs: string[]) => cb(tabs)),
  floatPanel: (on = true) => ipcRenderer.send('panel-float', on), // the side panel in a window of its own, or back
  panelFloating: (): Promise<boolean> => ipcRenderer.invoke('panel-floating'), // whether it is (opened again if it was at quit)
  onPanelFloating: (cb: (on: boolean) => void) => ipcRenderer.on('panel-floating', (_e, on: boolean) => cb(on)),
  // the Dock's count (agents that need a look) and the menu bar's item: the same count, those tabs, whether it's shown
  badge: (n: number, items?: { tab: string; label: string }[], tray?: boolean, recording?: boolean, state?: object, progress?: number, inbox?: object[], sum?: { today?: string; quiet?: object }) => ipcRenderer.send('badge', n, items, tray, recording, state, progress, inbox, sum), // inbox: the menu bar's Inbox (tray.ts inboxOf), with Menu bar click: Inbox; sum: its Today line // state: Q8's (shared/tray.ts stateOf)
  handoff: (r: { url?: string; via?: string; host?: string } | null) => ipcRenderer.send('handoff', r), // Handoff's address (main's handoffUrl checks it)
  onDeepLink: (cb: (url: string) => void) => {
    ipcRenderer.on('deep-link', (_e, url: string) => cb(url))
    ipcRenderer.send('deep-link-ready') // then main sends one that came first
  },
  dockMenu: (list: { ws: string; tab: string; name: string }[]) => ipcRenderer.send('dock-menu', list), // the Dock's menu: agents waiting (main's dockAgents checks them)
  recent: (path: string) => ipcRenderer.send('recent', path), // a project's folder for the Dock's recent items
  loginItem: () => ipcRenderer.invoke('login-item') as Promise<boolean | null>, // Start Laki at login (macOS; null: not here)
  setLoginItem: (on: boolean) => ipcRenderer.invoke('login-item-set', on) as Promise<boolean | null>,
  onFolders: (cb: (paths: string[]) => void) => {
    const f = (_e: unknown, paths: string[]) => cb(paths) // dropped on the Dock icon
    ipcRenderer.on('open-folders', f)
    ipcRenderer.send('folders-ready') // then main sends the ones that came first
    return () => void ipcRenderer.removeListener('open-folders', f)
  },
  onNewPrompt: (cb: (prompt: string, project?: string, add?: boolean) => void) => ipcRenderer.on('new-prompt', (_e, p: string, project?: string, add?: boolean) => cb(p, project, add === true)), // the new-workspace window's (project: Q5's new task in it)
  fitNew: (height: number) => ipcRenderer.send('new-fit', height), // its height: what the page needs
  capture: (webContentsId: number): Promise<string> => ipcRenderer.invoke('capture', webContentsId), // the preview's PNG, base64
  pageShot: (webContentsId: number, whole: boolean, save: boolean): Promise<string> => ipcRenderer.invoke('page-shot', webContentsId, whole, save), // a Browsers page's: copied, or saved (its path)
  drawOn: (png: string): Promise<string | null> => ipcRenderer.invoke('annotate-edit', png), // a prompt box's picture in the screenshot editor: the drawn PNG, null if closed
  shoot: (): Promise<string | null> => ipcRenderer.invoke('shoot'), // a part of the screen, a PNG in base64 (null: cancelled)
  captureRect: (r: { x: number; y: number; width: number; height: number }): Promise<string> => ipcRenderer.invoke('capture-rect', r), // the app window's own, a PNG in base64: the element picker's
  onAlertPic: (cb: (id: string) => void) => void ipcRenderer.on('alert-pic', (_e, id: string) => cb(id)), // U57: an alert's thumbnail clicked
  // the menu bar's screenshot (a PNG, base64, drawn on) and its note: to a new workspace's prompt
  onShot: (cb: (png: string, note?: string) => void) => {
    ipcRenderer.on('shot', (_e, png: string, note?: string) => cb(png, note))
    ipcRenderer.send('shot-ready') // then main sends one taken before
  },
  // the floating bubbles: the workspaces whose agent works or waits, and recent ones (none, no buttons: no bar), in the
  // theme's colors; opts: the working circles' style, cards on hover, the + and how its actions show
  floats: (items: object[], colors: Record<string, string>, opts?: object) => ipcRenderer.send('floats', items, colors, opts),
  procs: (): Promise<{ pid: number; name: string; stop?: string }[]> => ipcRenderer.invoke('procs'), // Settings › Resources: what each process holds
  browserMem: (ids: number[]): Promise<{ kb: number } | null> => ipcRenderer.invoke('browser-mem', ids), // the memory budget: what these pages hold
  browserGuard: (id: number): Promise<string | undefined> => ipcRenderer.invoke('browser-guard', id), // why this page can't be unloaded, if so
  browserMute: (id: number, muted: boolean): Promise<{ muted: boolean; on: boolean } | null> => ipcRenderer.invoke('browser-mute', id, muted),
  onBrowserAudio: (cb: (id: number, on: boolean) => void) => ipcRenderer.on('browser-audio', (_e, id: number, on: boolean) => cb(id, on)), // a page's sound starts or stops being heard
  procStop: (what: string) => ipcRenderer.send('proc-stop', what), // the bubbles, an agent browser
  // the bubbles' own windows (floater.html): the bar (the list in; its height, a hover and a click out) and the card
  floater: {
    onFloats: (cb: (f: { items: object[]; colors: Record<string, string>; style: string; add: boolean; menu: string }) => void) => ipcRenderer.on('floats', (_e, f) => cb(f)),
    onSide: (cb: (side: 'left' | 'right' | 'top' | 'bottom') => void) => ipcRenderer.on('floater-side', (_e, side) => cb(side)),
    drag: (phase: 'start' | 'move' | 'end', dx = 0, dy = 0) => ipcRenderer.send('floater-drag', phase, dx, dy),
    size: (len: number, up?: boolean) => ipcRenderer.send('floater-size', len, up), // its length along the edge; up: the stack opened or closed, the + stays put
    hover: (tab: string, top: number) => ipcRenderer.send('floater-hover', tab, top),
    open: (tab: string, panel?: 'changes', file?: string) => ipcRenderer.send('floater-open', tab, panel, file),
    seen: (tab: string) => ipcRenderer.send('floater-seen', tab), // a right click: its ● cleared without opening it
    act: (what: 'new' | 'mic' | 'area' | 'screen' | 'ai') => ipcRenderer.send('floater-act', what), // the +'s actions (the bar's stack or the menu)
    tip: (name: string, hint: string, top: number) => ipcRenderer.send('floater-tip', name, hint, top), // a stacked action's name beside it
    menuAt: (top: number) => ipcRenderer.send('floater-menu-at', top), // the +'s top, then the page opens #menu
    menuClose: () => ipcRenderer.send('floater-menu-close'),
    onMenu: (cb: (open: boolean) => void) => ipcRenderer.on('floater-menu', (_e, open: boolean) => cb(open)),
    onVoiceOpen: (cb: () => void) => ipcRenderer.on('floater-voice', () => cb()), // the menu's Say it: the bar opens the window
    onCard: (cb: (f: object, colors: Record<string, string>, pinned?: boolean, drop?: object) => void) => ipcRenderer.on('card', (_e, f, colors, pinned, drop) => cb(f, colors, pinned, drop)), // Q4: pinned, to answer from; Q9: with what was dropped on it
    drop: (to: string, d: { text?: string; paths: string[] }) => ipcRenderer.send('floater-drop', to, d), // Q9: a drop on a circle (its tab) or the + ('+')
    dropImage: (data: string, ext: string): Promise<{ path?: string; error?: string }> => ipcRenderer.invoke('floater-image', data, ext),
    dropSend: (tab: string, text: string): Promise<{ error?: string }> => ipcRenderer.invoke('floater-drop-send', tab, text),
    click: (tab: string) => ipcRenderer.send('floater-click', tab), // Q4: an edge circle's click: main pins a waiting one's card, else opens it
    pin: (ev: string) => ipcRenderer.send('floater-pin', ev), // esc, or another of its workspace's agents that wait (B35)
    replySend: (tab: string, text: string): Promise<{ error?: string }> => ipcRenderer.invoke('floater-reply-send', tab, text), // the pinned card's one-line answer
    cardSize: (tab: string, w: number, h: number) => ipcRenderer.send('floater-card', tab, w, h),
    // the voice prompt's window: the agents it can go to, then the text out (no tab: a new session's page)
    onVoice: (cb: (items: object[], colors: Record<string, string>, to: string, reply?: object, route?: object, cloud?: boolean) => void) => ipcRenderer.on('voice', (_e, items, colors, to, reply, route, cloud) => cb(items, colors, to, reply, route, cloud === true)), // route: Q5's names // reply: the one agent it answers (a circle's Reply…)
    voiceSend: (tab: string, text: string, project?: string): Promise<{ error?: string; queued?: boolean; ai?: boolean }> => ipcRenderer.invoke('voice-send', tab, text, project),
    voiceClose: () => ipcRenderer.send('voice-close'),
    // a circle's right click (Reply…, Open tab, Seen) and ⌥-click (Reply…): main's menu and the reply window
    menuTab: (tab: string) => ipcRenderer.send('floater-menu-tab', tab),
    reply: (tab: string) => ipcRenderer.send('floater-reply', tab),
    answer: (tab: string, n: number, label: string, say?: string): Promise<{ error?: string }> => ipcRenderer.invoke('floater-answer', tab, n, label, say),
    // the island (floaterAt notch): a card or the session list in, its height out; the pointer and keys (enter, leave,
    // esc, next, prev; focus: its keys; pill: a hover on the pill)
    onIsland: (cb: (c: object, colors: Record<string, string>, top: number, fresh: boolean) => void) => ipcRenderer.on('island', (_e, c, colors, top, fresh) => cb(c, colors, Number(top) || 0, fresh === true)),
    islandSize: (h: number, solid?: number) => ipcRenderer.send('island-size', h, solid), // solid: while it grows, how far down it takes clicks
    islandEv: (ev: string) => ipcRenderer.send('island-ev', ev),
    flowPick: (id: string, n: number, q: string): Promise<{ error?: string }> => ipcRenderer.invoke('flow-pick', id, n, q), // B8: a workflow run's choice, from its card or said
    flowOpen: (id: string) => ipcRenderer.send('flow-open', id), // its run's page
    islandExplain: (tab: string): Promise<object> => ipcRenderer.invoke('island-explain', tab), // a command ask's ? (E): Laki AI's words for it
    onWing: (cb: (w: { level: number; to: string } | null) => void) => ipcRenderer.on('island-wing', (_e, w) => cb(w)), // the talk pill's level and target on the pill's wings (none: it closed)
    // Q2: the talk pill (#talk): who it may go to and the mic's state in, the key's second press, the recording written
    // down, sent (no tab: a new task), taken back from a queue, closed
    onTalk: (cb: (c: object) => void) => ipcRenderer.on('talk', (_e, c) => cb(c)),
    onTalkKey: (cb: () => void) => ipcRenderer.on('talk-key', () => cb()),
    onTalkSpeak: (cb: (text: string) => void) => ipcRenderer.on('talk-speak', (_e, t) => typeof t === 'string' && cb(t)), // Laki AI's answer, to read out ('': none)
    onTalkNote: (cb: (n: { tab: string; kind: 'done' | 'ask' | 'end'; text: string; list: object[]; alert?: string }) => void) => ipcRenderer.on('talk-note', (_e, n) => cb(n)), // Q14: an agent's finish or ask in a conversation; end: Quiet, Recording mode or the switch off
    talkText: (audio: string, tab?: string /* B33: who gets it */): Promise<{ text?: string; error?: string }> => ipcRenderer.invoke('talk-text', audio, tab),
    talkLiveChunk: (p: { id: string; audio?: string; end?: true; tab?: string }): Promise<{ text?: string; cost?: number }> => ipcRenderer.invoke('talk-live-chunk', p), // B13: Cloud live's pieces
    talkLiveText: (said: object, tab?: string): Promise<{ text?: string; error?: string }> => ipcRenderer.invoke('talk-live-text', said, tab),
    talkPopup: (id: string, a: object): Promise<{ error?: string }> => ipcRenderer.invoke('talk-popup', id, a), // B17
    talkGuard: (text: string): Promise<{ pattern?: string; until?: number; error?: string }> => ipcRenderer.invoke('talk-guard', text), // X32
    talkRemind: (r: { text: string; at: number; every?: string }): Promise<{ error?: string }> => ipcRenderer.invoke('talk-remind', r), // W38
    talkSend: (tab: string, text: string, project?: string, selection?: boolean): Promise<{ kept?: boolean; error?: string; queued?: boolean; new?: boolean; bot?: boolean; ai?: boolean; speak?: boolean; shot?: boolean; noShot?: string }> => ipcRenderer.invoke('talk-send', tab, text, project, selection), // Q10: shot: the screen went with it to Laki AI; Q11: selection: with the selection main has (the pill's × leaves it out)
    talkUndo: (): Promise<{ error?: string }> => ipcRenderer.invoke('talk-undo'),
    // the on-device engine (Laki Speech, main's): start, its lines, stop (keep: its final text), Cloud's cleanup of that text
    talkListen: (tab?: string): Promise<{ error?: string }> => ipcRenderer.invoke('talk-listen', tab),
    onTalkHeard: (cb: (x: object) => void) => ipcRenderer.on('talk-heard', (_e, x) => cb(x)),
    talkListenStop: (keep: boolean) => ipcRenderer.send('talk-listen-stop', keep),
    talkFix: (text: string, tab?: string): Promise<{ text?: string; error?: string }> => ipcRenderer.invoke('talk-fix', text, tab),
    talkAnswer: (tab: string, n: number, label: string, say?: string): Promise<{ error?: string }> => ipcRenderer.invoke('talk-answer', tab, n, label, say), // a spoken yes or no (B12: and why) to a waiting ask; tab 'alert:<id>', label keep or undo: a held turn's (B11)
    talkList: (): Promise<object[]> => ipcRenderer.invoke('talk-list'), // B14: the agents now, before a kept ask is read
    onTalkBc: (cb: (on: boolean) => void) => ipcRenderer.on('talk-bc', (_e, on) => cb(on === true)), // B36: Broadcast mode turned on or off while the pill is open
    onTalkHeld: (cb: (id: string) => void) => ipcRenderer.on('talk-held', (_e, id) => cb(id)), // B11: the held turn asked about now; '' none
    talkCard: (text: string): Promise<{ card?: string; pick?: string; refuse?: string; none?: boolean }> => ipcRenderer.invoke('talk-card', text), // Answer cards: its words to the newest ask card (cards.ts)
    talkCardStop: () => ipcRenderer.send('talk-card-stop'), // any key in the pill: that card's answer doesn't go
    talkClose: () => ipcRenderer.send('talk-close'),
    talkFollow: (on: boolean) => ipcRenderer.send('talk-follow', on), // B34: it records the answer to its own question (When?)
    talkWing: (level: number, to: string) => ipcRenderer.send('talk-wing', level, to), // its level and target, for the island's wings
    talkFlows: (): Promise<object[]> => ipcRenderer.invoke('talk-flows'), // Q5: the workflows "Run <name>." may start
    talkFlow: (key: string, how: 'start' | 'open', task?: string): Promise<{ id?: string; opened?: boolean; error?: string }> => ipcRenderer.invoke('talk-flow', key, how, task),
  },
  // cards on screen (ask.html): the cards in, the page's height, a choice, ×, Close all and Open out (by each card's key)
  ask: {
    onCards: (cb: (cards: object[], colors: Record<string, string>, sum?: { today?: string; quiet?: { until: number; open?: boolean }; voice?: boolean; bc?: boolean /* Broadcast mode */ }, cycle?: string) => void) => ipcRenderer.on('ask-cards', (_e, cards, colors, sum, cycle) => cb(cards, colors, sum, cycle)), // cycle: the app's hour cycle (ask.ts' times)
    size: (h: number) => ipcRenderer.send('ask-size', h),
    act: (key: string, i: number, say?: string): Promise<void> => ipcRenderer.invoke('ask-act', key, i, say),
    explain: (key: string): Promise<void> => ipcRenderer.invoke('ask-explain', key), // a command ask's ? (Laki AI's words, on the card)
    close: (key: string) => ipcRenderer.send('ask-close', key),
    closeAll: () => ipcRenderer.send('ask-close-all'),
    open: (key: string, risk?: boolean) => ipcRenderer.send('ask-open', key, risk),
    pic: (key: string) => ipcRenderer.send('ask-pic', key), // U57: an alert's thumbnail: its picture in Laki's window
    newTask: (text: string) => ipcRenderer.send('inbox-new', text), // the menu bar's Inbox: New task…, the quick bar with it
    usage: () => ipcRenderer.send('inbox-usage'), // its Today line: the Usage page
    sharePause: () => ipcRenderer.send('inbox-share'), // its Pause once, while the screen is shared
    quiet: (minutes: number) => ipcRenderer.send('inbox-quiet', minutes), // its Quiet: 30, 60 minutes, End (0)
    reply: (key: string, text: string): Promise<{ error?: string; queued?: number }> => ipcRenderer.invoke('inbox-reply', key, text), // a finished one's quick reply, Laki's window left as it is
    voiceText: (audio: string, key: string): Promise<{ text?: string; error?: string }> => ipcRenderer.invoke('inbox-voice', audio, key), // its mic (Settings › Voice: Cloud)
    allowSafe: (): Promise<{ allowed: number; left: number }> => ipcRenderer.invoke('inbox-allow-safe'), // its Allow N safe (main checks each again)
  },
  // the screenshot's editor window (annotate.html): the picture in, the drawn one and a note out
  annotate: {
    onImage: (cb: (png: string, edit?: boolean) => void) => ipcRenderer.on('annotate-image', (_e, png: string, edit?: boolean) => cb(png, edit)), // edit: a prompt box's picture (Done, no note)
    done: (png: string, note: string) => ipcRenderer.send('annotate-done', png, note),
    cancel: () => ipcRenderer.send('annotate-cancel'),
  },
})
