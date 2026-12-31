// U120: a setting that isn't as Laki has it: a dot and a Reset by its title (SettingsKit's Says), and Settings' Changed (n).
// Each: its title as the page writes it, its key, its value from the start; by section. test/settings-map.test.ts holds
// them to the pages
import { PARENTS } from '../../shared/settingsMap.ts'
import { CHAT_KEEP_DAYS, FONT_SIZE, PR_QUIET, PR_SCAN, PR_STUCK_CHECKS, PR_STUCK_REVIEW, PR_TRIES, SCROLL, SCROLLBACK, STORAGE_DAYS, WS_TRASH_DAYS } from '../../shared/types.ts'

type Value = string | number | boolean
// ponytail: switches, picks and numbers only. Not here: secrets, lists, fonts and themes (their own Reset or picker), and
// what a new install starts with otherwise than one from before (core.ts NEW_DEFAULTS, LABS, ptyHost…): no one start to go back to
export const DEFAULTS: Record<string, [title: string, key: string, def: Value][]> = {
  general: [
    ['Menu bar icon', 'menuBar', true], ['Show state', 'trayState', true], ['Continue after an API error by itself', 'continueOnError', false],
    ["Keep a deleted workspace's artifacts", 'keepStorage', true], ['Development mode', 'devMode', false], ['My Desk', 'desk', true], ['Bird view', 'birdView', true],
    ['Notes', 'notes', true], ['New Window', 'newWindow', false], ['Bots', 'bots', false], ['Desktops', 'desktops', false], ['Glance', 'glance', false],
    ['Cloud workspaces (GitHub Codespaces)', 'cloud', true], ['HDR glow (Labs)', 'hdrGlow', false], ['Delete files after', 'storageDays', STORAGE_DAYS],
    ['Keep deleted workspaces', 'wsTrashDays', WS_TRASH_DAYS], ['Keep Claude Code chats', 'chatKeepDays', CHAT_KEEP_DAYS],
    ['Open HTML and Markdown artifacts', 'artifactsIn', 'app'], ['Menu bar click', 'menuBarClick', 'menu'], ['Keep the Mac awake while agents work', 'keepAwake', false],
    ['Keep the screen on', 'keepScreenOn', false], ['When everything is done', 'whenDone', 'off'],
  ],
  presets: [['Send at once if the agent supports it', 'steer', true]],
  notifications: [
    ['While sharing the screen', 'autoRecording', false], ['macOS notifications', 'notify', true], ['Cache went cold', 'coldHint', true],
    ['Compact before the cache goes cold', 'warmCompact', false], ['Wait for background work', 'bgHold', false], ['Bounce the Dock icon', 'dockBounce', true],
  ],
  git: [
    ['Copy ignored files to new worktrees', 'copyIgnored', false], ['Copy untracked files to new worktrees', 'copyUntracked', false],
    ['Clone dependency folders into new worktrees', 'cloneDeps', false], ['Keep a spare worktree', 'spareWorktree', false],
    ['Refresh PR status in the background', 'bgRefresh', true], ['Done check', 'doneCheck', true], ['Collision radar', 'radar', false],
    ["Each turn's changes", 'turnChanges', true], ['Archive workspace when its PR merges', 'archiveMerged', false],
    ['Keep ones with an open PR', 'archiveIdleKeepPR', true], ['Archive workspaces untouched for', 'archiveIdle', 0],
  ],
  pr: [
    ['Review tab', 'fullReview', true], ['Check pull requests every', 'prScan', PR_SCAN], ['Check a quiet PR every', 'prQuiet', PR_QUIET],
    ['Tries in a row', 'prTries', PR_TRIES], ['Stuck: a review waits', 'prStuckReview', PR_STUCK_REVIEW], ['Stuck: a check runs', 'prStuckChecks', PR_STUCK_CHECKS],
  ],
  appearance: [
    ['Tabs', 'tabsAt', 'top'], ['Side panel', 'panelAt', 'right'],
  ],
  layout: [
    ["Use the system's title bar", 'systemBar', false], ["Tint with the project's color", 'projTint', true], ['Terminals', 'railShells', true],
    ['Browsers', 'railBrowsers', true], ['Back and forward', 'history', true], ['Sidebar on the right', 'sideRight', false], ['Hide the rail', 'railAutoHide', false],
    ['Labels', 'railLabels', false], ['Group counts', 'groupCount', true], ['Simple row', 'simpleRow', false], ['Your picture on your PRs', 'ownAvatar', true],
    ['Status bar', 'statusBar', true], ['Memory warning', 'loadPill', false], ['GitHub pictures', 'avatars', true], ['One next step', 'nextStep', true],
    ['Reader view', 'reader', true], ['MCP Apps in the Reader', 'mcpApps', true], ['Times in the Reader', 'readerTimes', true],
    ['Scroll to latest when sending', 'readerScroll', true], ["The agent's plan, live", 'livePlan', true], ['Turn timers', 'timers', false],
    ['Tool calls in the Reader', 'readerTools', 'fold'], ['Menus', 'menus', 'laki'],
  ],
  extras: [
    ['Show them', 'floater', true], ['Follow active display', 'floaterFollow', false], ['Finished ones stand out', 'floaterDone', true],
    ['Card on hover', 'floaterCards', true], ['+ button', 'floaterNew', true], ['Recent sessions too', 'floaterRecent', 3], ['Drop a recent one', 'floaterRecentHours', 4],
    ['Bubbles at most', 'floaterMax', 12], ['Its actions', 'floaterMenu', 'stack'], ['Say it goes to', 'floaterVoiceTo', 'pick'],
  ],
  needs: [
    ['Needs you list', 'needsList', true],
  ],
  terminal: [
    ['Blink', 'cursorBlink', true], ['Inset panes', 'paneInset', false], ['Dim other panes', 'dimPanes', true], ['Focus the pane under the mouse', 'hoverFocus', true],
    ['New tabs open as a split', 'splitNew', false], ['Close tabs without asking', 'closeNoAsk', false], ['Workspace addresses', 'wsUrls', true],
    ['Progress on tabs', 'progress', false], ['Smooth scrolling', 'termSmooth', true], ['Smooth cursor', 'termCursorGlide', false],
    ['Copy selected text', 'copyOnSelect', true], ['Recent pictures on a terminal', 'termPictures', true], ['Keep the command in view', 'termSticky', true], ['Mac editing keys', 'editKeys', true],
    ['Show progress', 'progressAt', 'tab'], ['Progress in the sidebar', 'progressLook', 'pct'], ['Font size', 'fontSize', FONT_SIZE], ['History', 'scrollback', SCROLLBACK],
    ['Weight', 'fontWeight', '400'], ['Line height', 'lineHeight', 1.15], ['Letter spacing', 'letterSpacing', 0], ['Minimum contrast', 'minContrast', 1],
    ['Style', 'cursorStyle', 'block'], ['Padding', 'termPad', 'normal'], ['Scroll speed', 'scrollSpeed', SCROLL], ['Predict typing on SSH tabs', 'predictTyping', 'off'],
    ['Programs may copy to the clipboard', 'termClip', 'ask'], ['A file path clicked', 'fileClick', 'preview'], ['A localhost link clicked', 'termLocal', 'out'], ['Screen reader', 'screenReader', 'auto'],
  ],
  usage: [
    ['Count every agent chat on this Mac', 'usageAll', true], ['Tokens and cost', 'costs', true], ["Read Claude's status line", 'statusBridge', true],
  ],
  skill: [
    ['Share my skills between agents', 'shareSkills', false],
  ],
  remote: [
    ['Offer on my nearby devices', 'remoteHandoff', false],
  ],
}
export type Changed = { sec: string; title: string; key: string; def: Value }
// what differs from the start now, by section, in Settings' order; locked: a managed policy's keys, never yours to reset. An unset or
// empty value is the start
export const changedRows = (s: object, locked: readonly string[] = []): Changed[] =>
  Object.entries(DEFAULTS).flatMap(([sec, rows]) => rows.filter(([, key, def]) => !locked.includes(key) && String((s as Record<string, Value | null | undefined>)[key] ?? def) !== String(def)).map(([title, key, def]) => ({ sec, title, key, def })))
// a value in words, for the Reset's tip
export const defaultSays = (def: Value) => (def === true ? 'on' : def === false ? 'off' : String(def))
// F61: what ⌘K turns on or off in place: the plain switches above. Not remote access's, nor one that only shows while
// another is on (PARENTS): those open in Settings
export const TOGGLES = Object.entries(DEFAULTS).flatMap(([sec, rows]) => rows.flatMap(([title, key, def]) => (typeof def === 'boolean' && sec !== 'remote' && !PARENTS[title] ? [{ sec, title, key, def }] : [])))
