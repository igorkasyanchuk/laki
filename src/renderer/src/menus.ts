// The ⋯ and right-click menus of a workspace, a tab, a file and a project: App builds them each render (menusOf)
// from what appCtx.ts says it reads.
import { type AppBase, colorOf, WEB, wsName } from './appCtx'
import { profileOn, type TabView, type WorkspaceView, againOnEnter, capSpent, capText, FOLD_AFTER, HOME_ACCOUNT, type Project } from '../../shared/types'
import { AcctBadge, ask, type MenuItem, markOf, ON, iconItems, TAB_COLORS, askText, type IconName, lettersOf } from './ui'
import { autoColor, botsFor, lentTo, isPage, pendingWords, shortPath } from './text'
import { isIconName } from '../../shared/icons'
import { tabsOf, move } from '../../shared/layout'
import { modeItems, readable } from './Reader'
import { api, bridge } from './api'
import { xterms } from './Term'
import { cmdsIn } from './termCmds'
import { hasCap } from '../../shared/caps'
import { resumeCmd } from '../../shared/resume'
import type { Collision } from '../../shared/overlap'
import { ROW_MARKS, rowMarkUsed, rowMarkSet } from './settingsBase'
import { desktopsOn, moveItems } from './desktops'
const CMD_SENT = 8000 // a command's output sent to an agent: its end, the errors are there
export function menusOf(app: AppBase) {
  const { accountsOf, apps, archive, artPage, attachable, byId, call, closeTabs, copy, copyTab, done, extItems, fail, floated, floatTab, flowMenu, fold, folded, forkWs, groupMoves, groups, inReader, isTerm, kh, laterCancel, laterChange, laterNow, mark, markUnread, neverPr, newIn, newWord, openIn, openInItems, prMenu, projOf, rail, rawKind, readerOn, refreshPR, restore, rmItem, runMenu, selectTab, setArtView, setDialog, setGroups, setOverlapsAt, setRead, setSharing, settings, goWs, showInfo, showPanel, sortItems, split, stepItem, tabByWs, termIn, termsOk, termWhere, toast, view } = app
  // a workspace's first agent tab; ● again on a tab, as if its turn ended unseen (until it's looked at again)
  const agentTab = (id: string) => view?.tabs.find(t => t.workspace === id && t.kind === 'agent')

  // Restart on another account: the same chat there (a turn at work stops: asked first)
  const restartOn = async (t: TabView, account: string, name: string) => {
    if (t.status === 'running' && !(await ask(`Restart ${t.name} on ${name}?`, { text: 'Its turn at work stops; the chat resumes there.', ok: 'Restart' }))) return
    call('tabAccount', { tab: t.id, account }).then(() => toast(`${t.name}: on ${name} now`, undefined, undefined, true), () => {})
  }

  // right click in Files: a file in its default app, a browser (for what they show), or any app (Finder reveals it,
  // a terminal opens its folder)
  const fileMenu = (w: WorkspaceView, file: string, dir: boolean, page = true): MenuItem[] => [
    ...(page && !dir && isPage(file) && artPage(w, file, true) ? [{ label: 'View as page', icon: 'globe', sub: 'as it is in the worktree now', run: () => setArtView({ ws: w.id, path: file, wt: true }) } as MenuItem] : []),
    { head: 'Open in' },
    ...(dir ? [] : [{ label: 'Default app', icon: 'file', key: 'o', run: () => openIn('default', { ws: w.id, file }) } as MenuItem]),
    ...(dir || w.host || !bridge?.quickLook ? [] : [{ label: 'Quick Look', icon: 'eye', hint: 'Space', run: () => bridge!.quickLook!(`${w.path}/${file}`) } as MenuItem]),
    ...(!dir && WEB.test(file) ? apps.filter(a => a.browser).map(a => ({ label: a.name, icon: 'globe', run: () => openIn(a.id, { ws: w.id, file }) }) as MenuItem) : []),
    ...openInItems({ ws: w.id, file }),
    null,
    { label: 'Copy path', icon: 'copy', key: 'c', run: () => copy(`${w.path}/${file}`) },
    ...(dir ? [] : extItems('file', w, { ws: w.id, file }, file)),
  ]

  const laterItems = (w: WorkspaceView): MenuItem[] => (w.pending ? [{ head: pendingWords(w.pending, true) }, { label: 'Start now', icon: 'run', tip: 'Starts its agent now instead of at the time set', run: () => laterNow(w) }, { label: 'Change time…', icon: 'clock', run: () => void laterChange(w) }, { label: 'Cancel delayed start', icon: 'x', danger: true, tip: 'Its agent never starts; the workspace stays', run: () => void laterCancel(w) }, null] : [])
  // Rename with AI: the workspace's agent (the tab you're on there, else its first live one) asked, when its turn ends,
  // to name it from its PR's title and description, else its task and its pictures (#7), through laki rename
  const liveAgent = (w: WorkspaceView) => (ts => ts.find(t => t.id === tabByWs[w.id]) ?? ts[0])((view?.tabs ?? []).filter(t => t.workspace === w.id && t.kind === 'agent' && t.status !== 'exited'))
  const aiRename = (w: WorkspaceView, t: TabView) =>
    void call<{ sent?: boolean }>('send', { target: t.id, whenIdle: true, soon: true, text: `Rename this workspace after its task, in 2 to 5 words a person would say: from its pull request's title and description if it has one${w.pr ? ` (#${w.pr.number})` : ' (gh pr view)'}, else from what you're working on here and any pictures you were given (what they show, not their file names). Run \`laki rename . "<the name>"\`, say the new name in one line, and change nothing else.` })
      .then(r => done(r?.sent ? `Asked ${t.name} to name it` : `${t.name} names it when its turn ends`), fail)
  // its spend cap (the daemon's cap.ts): $5, 2M tokens; empty: none
  const capAsk = async (w: WorkspaceView) => {
    const now = w.spend ? capText(w.spend.cap) : ''
    const v = await askText(`Spend cap · ${w.name || w.id}`, { text: `Past it, what its agents get next waits, and Laki asks; at 80% it tells you.${w.spend ? ` Spent: ${capSpent(w.spend)}.` : ''} Dollars ($5) or tokens (2M tokens); empty: none.${w.spend?.cap.usd && w.spend.cap.tokens ? ` It holds both now (${now}): what you set here takes their place.` : ''}`, value: now === 'none' ? '' : now.split(' or ')[0], placeholder: '$5', ok: 'Set' })
    if (v === null) return
    call('wsSet', { id: w.id, cap: v.trim() || null }).then(() => done(v.trim() ? `Spend cap: ${v.trim()}` : 'No spend cap'), fail)
  }

  // Workspace ›: its own settings and copies, a submenu, so the menu's top level is what you do with it
  const wsOwn = (w: WorkspaceView): MenuItem[] => [
    { label: 'Rename…', icon: 'pencil', key: 'r', tip: 'Its name in Laki; the branch and folder stay', run: () => setDialog({ renameWs: w.id }) },
    ...((t => (t ? [{ label: 'Rename with AI', icon: 'agent', sub: `${t.name} names it from its PR, else its task`, run: () => aiRename(w, t) } as MenuItem] : []))(liveAgent(w))),
    { label: 'Info', icon: 'info', key: 'i', tip: 'Its path, branch, port, PR and links, in the side panel', run: () => (goWs(w.id), showInfo(true)) },
    ...(w.browser === undefined && !isTerm(w) ? [{ label: 'Tools…', icon: 'plug', tip: 'The MCP servers and skills its agents get, from their next start', run: () => setDialog({ wsTools: w.id }) } as MenuItem] : []),
    ...(w.branch && !isTerm(w) ? [{ label: 'Copy branch name', icon: 'copy', key: 'b', tip: w.branch, run: () => copy(w.branch) } as MenuItem] : []),
    ...(w.browser === undefined ? [{ label: 'Copy path', icon: 'copy', key: 'c', hint: (w.host ? `${w.host}:` : '') + shortPath(w.path), tip: (w.host ? `${w.host}:` : '') + w.path, run: () => copy((w.host ? `${w.host}:` : '') + w.path) } as MenuItem] : []),
    ...(canOverlap(w) ? [{ label: 'Check overlaps…', icon: 'gitCompare', key: 'o', tip: "Where its changes meet another worktree's of the project, or what its base gained since it branched", run: () => checkOverlaps(w) } as MenuItem] : []),
    null,
    w.waitingOn ? { label: 'Not waiting any more', icon: 'clock', tip: `Waiting on ${w.waitingOn.text}: back in Needs you and the counts`, run: () => call('wsSet', { id: w.id, waitingOn: null }) } : { label: 'Waiting on…', icon: 'clock', tip: 'One line (a deploy, a reply): out of Needs you and the counts till its agent asks or starts again', run: () => void askText('Waiting on what?', { text: 'Out of Needs you and the counts till its agent asks something or starts again', placeholder: 'staging deploy', ok: 'Set' }).then(async t => t?.trim() && call('wsSet', { id: w.id, waitingOn: t.trim() })) },
    w.mutedBy === 'project' ? { label: 'Unmute its project', icon: 'bell', key: 'm', tip: 'Muted with its project: every workspace there notifies you again', run: () => call('projectSet', { id: w.project, muted: false }) } : { label: w.muted ? 'Unmute notifications' : 'Mute notifications', icon: 'bell', key: 'm', tip: w.mutedBy === 'bot' ? "Muted: its bot hears its agents, you only what it can't answer. A click: you hear it all" : w.muted ? 'Its agents notify you again' : 'No notifications or Dock count from its agents', run: () => call('wsSet', { id: w.id, muted: !w.muted }) },
    ...(agentTab(w.id) ? [(on => ({ label: on ? 'Bell off' : 'Tell me when it finishes', icon: on ? 'bellOff' : 'bell', tip: on ? 'No one-time notification from it' : 'One notification and phone push when its running agents next finish or ask, even with finish notifications off', run: () => call('tabBell', { ws: w.id, on: !on }) }) as MenuItem)(!!view?.tabs.some(t => t.workspace === w.id && t.bell))] : []),
    { label: 'Important: cards on screen', icon: 'alertCircle', key: 'n', hint: w.important ? ON : undefined, tip: w.important ? 'On: a click turns it off (macOS notifications again)' : "Its agents' asks and finishes as cards at the bottom right, over every app, until you answer or close them", run: () => call('wsSet', { id: w.id, important: !w.important }) },
    { label: 'Remind me…', icon: 'timer', key: 'e', tip: 'A notification about it later; a click opens it', run: () => setDialog({ remind: w.id }) },
    // C8: out of the sidebar and its counts for a while, or until it asks (daemon wsHide); never archived
    ...(!hasCap(view, 'ws.hide') ? [] : w.hidden ? [{ label: 'Show in the sidebar', icon: 'eye', tip: 'Back in its project, and in the counts', run: () => void call('wsShow', { ws: w.id }).catch(fail) } as MenuItem] : [{ label: 'Hide', icon: 'eye', tip: 'Out of the sidebar and its counts, under Hidden; its agents go on', items: [
      ...[[1, 'For an hour'], [4, 'For 4 hours'], [12, 'For 12 hours']].map(([h, label]) => ({ label: label as string, run: () => void call('wsHide', { ws: w.id, hours: h }).catch(fail) }) as MenuItem),
      { label: 'Until it asks', tip: 'Back as soon as one of its agents asks you something', run: () => void call('wsHide', { ws: w.id, untilAsk: true }).catch(fail) },
    ] } as MenuItem]),
    ...(w.browser === undefined && !isTerm(w) ? [{ label: 'Spend cap…', icon: 'alertCircle', hint: w.spend ? `${capSpent(w.spend)} of ${capText(w.spend.cap)}` : undefined, sub: w.capOver ? 'Over it: what you send waits' : undefined, tip: 'Past it, what its agents get next waits, and Laki asks (80%: a notice). Dollars ($5) or tokens (2M tokens)', run: () => capAsk(w) } as MenuItem] : []),
    { label: 'Private', icon: 'lock', hint: w.private ? ON : undefined, tip: w.private ? 'Recording mode shows it again' : "Recording mode (⌘K, the menu bar) hides it: from the sidebar, the Board, bubbles, counts, notifications and phone pushes; it keeps running", run: () => call('wsSet', { id: w.id, private: !w.private }) },
    ...(agentTab(w.id) ? [{ label: 'Mark as unread', icon: 'unread', key: 'u', tip: 'Its ● again, so it stays in Needs you until you look', run: () => markUnread(agentTab(w.id)!.id) } as MenuItem] : []),
    { label: w.pinned ? 'Unpin' : 'Pin to top', icon: 'pin', key: 'p', tip: w.pinned ? 'Back under its project' : 'In the sidebar\'s Pinned, above every project', run: () => call('wsSet', { id: w.id, pinned: !w.pinned }) },
    ...(rail ? [{ label: w.railPin ? 'Unpin from the rail' : 'Pin to the rail', icon: 'pin', key: 'k', tip: 'A button on the left rail that opens it from anywhere', run: () => call('wsSet', { id: w.id, railPin: !w.railPin }).catch(fail) } as MenuItem] : []), // full (pinned specs count too): says so
    ...(rail && w.railPin ? [{ label: 'Rail icon', icon: isIconName(w.icon) ? w.icon : 'star', items: iconItems(w.icon, i => void call('wsSet', { id: w.id, icon: i ?? '' }).catch(fail)) } as MenuItem] : []), // its pin's, a terminal's too
    ...(settings.devMode ? [{ label: 'Logs', icon: 'file', key: 'l', tip: 'What Laki did for it: PR scans, deliveries, setup runs', run: () => setDialog({ logs: `ws:${w.id}`, title: `Logs · ${wsName(w)}` }) } as MenuItem] : []),
    null,
    ...showItems(),
  ]
  // W54: a workspace of yours for a bot to look after, with a note if you like; Take back. Not one a bot started and follows
  const botItems = (w: WorkspaceView): MenuItem[] => {
    if (!settings.bots || !hasCap(view, 'bot.keep') || w.browser !== undefined || isTerm(w)) return []
    if (w.keptBy) return [{ label: `Take back from ${w.keptBy.name}`, icon: 'robot', run: () => void call('botKeepOff', { ws: w.id }).then(() => done(`${wsName(w)}: yours alone again`), fail) }]
    const its = w.fromBot && !w.fromBot.stopped && !w.fromBot.unfollowed && view?.bots?.some(b => b.id === w.fromBot!.id && !b.off) // off or deleted: it follows nothing
    const bots = its ? [] : botsFor(view, w.project)
    const give = async (id: string, name: string) => {
      const note = await askText(`Give ${wsName(w)} to ${name}?`, { text: 'It hears its turns, its Done check and its PR, and asks you before it merges, ships or archives.', placeholder: 'What to do with it, if you like', ok: 'Give', multi: true })
      if (note !== null) call('botKeepWs', { id, ws: w.id, note }).then(() => done(`${name} looks after ${wsName(w)}`), fail)
    }
    return bots.length ? [{ label: 'Give to bot…', icon: 'robot', items: bots.map(b => ({ label: b.name, run: () => void give(b.id, b.name) })) }] : []
  }
  const wsMenu = (w: WorkspaceView): MenuItem[] => [
    ...stepItem(w),
    ...laterItems(w),
    { colors: TAB_COLORS, value: w.color, pick: c => call('wsSet', { id: w.id, color: c }) },
    { label: 'Workspace', icon: 'settings', key: 's', items: wsOwn(w) }, // no tip: it would cover the submenu; W is Run workflow's
    { label: 'Open in', icon: 'code', key: 'o', tip: 'Its folder in an editor, a terminal or Finder', items: openInItems({ ws: w.id }) },
    ...(w.race ? [{ label: 'Compare the race', icon: 'race', key: 'c', tip: 'The agents that raced on this task side by side, to keep one', run: () => setDialog({ compare: w.race! }) } as MenuItem] : []),
    ...prSub(w),
    ...(w.pinned ? [] : groupItems(w)),
    ...runItems(w),
    ...flowMenu(w),
    ...botItems(w),
    null,
    // No project's (a plain folder of its own): it made a project of its own, in place; archived as a worktree is
    ...(view?.projects.find(p => p.id === w.project)?.kind === 'scratch'
      ? [
          { label: 'Make it a project…', icon: 'folder', key: 'p', tip: 'Its folder becomes a project of its own (a git one if it has git by now); the workspace stays, in it', run: () => void ask(`Make ${wsName(w)} a project?`, { text: `${shortPath(w.path)} becomes a project, this workspace its own. Its folder stays where it is.`, ok: 'Make it a project' }).then(y => void (y && call('wsToProject', { ws: w.id }).then(() => done(`${wsName(w)} is a project now`), fail))) } as MenuItem,
          { label: 'Archive workspace', icon: 'archive', key: 'a', tip: 'Stops its tabs, keeps its folder; restore it from the No project menu', run: () => archive(w) } as MenuItem,
        ]
      : []),
    ...(w.kind === 'worktree'
      ? [
          { label: 'Fork workspace', icon: 'fork', key: 'f', tip: 'A new worktree with its files as they are now, uncommitted ones too, and its agent\'s chat forked', run: () => forkWs(w) } as MenuItem,
          { label: 'Archive workspace', icon: 'archive', key: 'a', tip: 'Removes its worktree, keeps the branch; restore it from the project\'s menu', run: () => archive(w) } as MenuItem,
        ]
      : []),
    ...(l => (l && bridge?.browserLend ? [{ label: `Take back from ${l.name}`, icon: 'pointer', run: () => void bridge!.browserLend!(l.ws, null, w.id).catch(fail) } as MenuItem] : []))(w.browser !== undefined ? lentTo(view, w.id) : undefined), // C63
    rmItem(w),
    ...extItems('workspace', w, { ws: w.id }),
  ]

  // PR #n › (or Pull request ›): the status bar PR's menu, a submenu; no PR: look for one, attach one
  const prSub = (w: WorkspaceView): MenuItem[] =>
    (items => (items.length ? [{ label: w.pr ? `PR #${w.pr.number}` : 'Pull request', icon: 'pr', key: 'h', items }] : []))(
      w.pr
        ? prMenu(w)
        : [
            ...(w.kind === 'worktree' && !w.prNever ? [{ label: 'Look for a PR', icon: 'refresh', tip: 'Asks GitHub now for a PR on its branch', run: refreshPR } as MenuItem] : []),
            ...(attachable(w) ? [{ label: 'Attach a PR…', icon: 'link', tip: 'Makes a PR by its link or number this workspace\'s', run: () => setDialog({ attachPr: w.id }) } as MenuItem] : []),
            ...neverPr(w),
          ],
    )

  const groupItems = (w: WorkspaceView): MenuItem[] => (items => (items.length ? [{ label: 'Move to group', icon: 'sep', key: 'g', items }] : []))(groupMoves([w]))

  // Run ›: the toolbar's Run ▾ for this workspace (its script, localhost, the agent and terminal actions), a submenu;
  // a terminal or a browser has none
  const runItems = (w: WorkspaceView): MenuItem[] => (rawKind(w) === 'projects' ? [{ label: 'Run', icon: 'run', key: 'n', items: runMenu(w) }] : [])

  // U43: a shell's command (a right click on it; its tab's menu: the one ⌘↑ went to, else the last): what it printed
  const cmdItems = (id: string, run = cmdsIn.get(id)?.text()): MenuItem[] => {
    const to = view?.tabs.find(t => t.workspace === byId(id)?.workspace && t.kind === 'agent' && t.status !== 'exited')
    if (!run?.out.trim()) return []
    const sub = run.cmd.split('\n')[0].slice(0, 80) || undefined
    return [
      { label: "Copy this command's output", icon: 'copy', sub, run: () => void navigator.clipboard.writeText(run.out).then(() => done('Copied its output'), fail) },
      ...(to ? [{ label: 'Send to the agent…', icon: 'reply', sub: `The command and what it printed, to ${to.name}, with your words`, run: () => app.cur.current.setReply({ tab: to.id, text: `$ ${run.cmd}\n${run.out.length > CMD_SENT ? '…' : ''}${run.out.slice(-CMD_SENT)}`, x: innerWidth / 2, y: innerHeight / 3 }) } as MenuItem] : []),
    ]
  }

  const tabMenu = (ids: string[]): MenuItem[] => {
    const ts = ids.map(byId).filter((t): t is TabView => !!t)
    const g = groups.find(g => tabsOf(g).includes(ids[0]))
    const ended = ts.filter(t => t.status === 'exited' && againOnEnter(t))
    const others = groups.filter(x => x !== g).flatMap(x => tabsOf(x).map(byId)).filter((t): t is TabView => !!t)
    return [
      { label: 'Rename…', icon: 'pencil', key: 'r', tip: 'The tab\'s name', run: () => setDialog({ rename: ts[0].id }) },
      { colors: TAB_COLORS, value: colorOf(ts[0]), pick: c => ts.forEach(t => call('tabSet', { id: t.id, color: c })) },
      { label: ts[0].muted ? 'Unmute notifications' : 'Mute notifications', icon: 'bell', key: 'm', tip: ts[0].muted ? 'It notifies you again' : 'No notifications or Dock count from this tab', run: () => ts.forEach(t => call('tabSet', { id: t.id, muted: !ts[0].muted })) },
      ...(ts.every(t => t.kind === 'agent' || (t.kind !== 'setup' && hasCap(view, 'script.end'))) ? [{ label: ts[0].bell ? 'Bell off' : 'Tell me when it finishes', icon: ts[0].bell ? 'bellOff' : 'bell', tip: ts[0].bell ? 'No one-time notification from it' : 'One notification and phone push when it next finishes or asks, even with finish notifications off', run: () => ts.forEach(t => call('tabBell', { id: t.id, on: !ts[0].bell })) } as MenuItem] : []),
      { label: 'Mark as unread', icon: 'unread', key: 'u', tip: 'Its ● again, so it stays in Needs you until you look', run: () => ts.forEach(t => markUnread(t.id)) },
      ...(readerOn && ts.length === 1 && readable(ts[0]) ? [(r => ({ label: r ? 'Show the terminal' : 'Show as a chat (Reader)', icon: r ? 'terminal' : 'file', tip: r ? 'Its terminal, as the agent draws it' : 'Its chat as a conversation: your messages, its answers, its steps folded', run: () => setRead(ts[0].id, r ? 'term' : 'reader') }) as MenuItem)(inReader(ts[0].id))] : []),
      ...(bridge?.floatTab && ts.length === 1 ? [floated.includes(ts[0].id) ? ({ label: 'Back from its own window', icon: 'popIn', run: () => floatTab(ts[0].id, false) } as MenuItem) : ({ label: 'Float in its own window', icon: 'popOut', sub: 'Over every app, so you can watch it from anywhere', run: () => floatTab(ts[0].id) } as MenuItem)] : []),
      ...(ts.length === 1 && ts[0].mode ? [{ label: 'Permission mode', icon: 'lock', items: modeItems(ts[0], m => call('tabMode', { tab: ts[0].id, mode: m }).catch(() => {})) } as MenuItem] : []),
      ...(ts[0].kind === 'agent' && ts[0].status !== 'exited' ? [{ label: 'Send a message later…', icon: 'timer', tip: 'Types a message into it at a time you pick, or once its turn ends', run: () => setDialog({ sendLater: ts[0].workspace, to: ts[0].id }) } as MenuItem] : []),
      // A1b: a goal Laki runs, for an agent with no /goal of its own (claude's and codex's: /goal in their box)
      ...(ts.length === 1 && ts[0].kind === 'agent' && ts[0].status !== 'exited' && ts[0].preset !== 'claude' && ts[0].preset !== 'codex' && hasCap(view, 'goals.own')
        ? [{ label: 'Set goal', icon: 'target', items: (['test', 'lint', 'format'] as const).map(k => ({ label: `Until ${k} passes…`, icon: 'target', run: () => void askText('Set a goal', { text: `Laki sends it, then runs the project's ${k} script after each of its turns and sends back what fails: 12 turns at most, or the same failure 3 times. A message of yours pauses it.`, placeholder: 'Make the failing tests pass', ok: 'Start' }).then(x => void (x?.trim() && call('goalSet', { tab: ts[0].id, text: x.trim(), check: k }).catch(fail))) }) as MenuItem) } as MenuItem]
        : []),
      ...(ts.length === 1 && ts[0].kind === 'agent' ? [{ label: 'Recently shown', icon: 'eye', tip: 'What it opened in Laki, to look at again', run: () => setDialog({ shown: ts[0].id }) } as MenuItem] : []),
      ...(ts.length === 1 ? [{ label: 'Copy contents', icon: 'copy', sub: 'Its whole terminal as text, the scrollback too', run: () => copyTab(ts[0]) } as MenuItem] : []),
      // its chat's ID and the command that goes on with it elsewhere; none yet: neither
      ...(ts.length === 1 && ts[0].kind === 'agent' && ts[0].resumeId ? [{ label: 'Copy session ID', icon: 'copy', tip: ts[0].resumeId, run: () => copy(ts[0].resumeId!) } as MenuItem] : []),
      ...((cmd, w) => (cmd ? [{ label: 'Copy resume command', icon: 'copy', tip: `${cmd}\nIn a terminal in ${w ? `${w.host ? `${w.host}:` : ''}${shortPath(w.path)}` : 'its folder'}: the same chat, outside Laki`, run: () => copy(cmd) } as MenuItem] : []))(ts.length === 1 && ts[0].kind === 'agent' ? resumeCmd(ts[0], view?.settings.accounts?.find(a => a.id === ts[0].account)?.dir) : undefined, view?.workspaces.find(x => x.id === ts[0].workspace)),
      ...(ts.length === 1 && ts[0].kind === 'shell' ? cmdItems(ts[0].id) : []),
      // F117: how a script or dev server ended, to the agent: its last lines, with your words
      ...(ts.length === 1 && (ts[0].kind === 'script' || ts[0].kind === 'dev') && view?.tabs.some(t => t.workspace === ts[0].workspace && t.kind === 'agent' && t.status !== 'exited')
        ? [{ label: 'Send its end to the agent…', icon: 'reply', sub: 'Its last 60 lines, with your words', run: () => void api.call<string>('screen', { target: ts[0].id, all: true }).then(text => (to => to && app.cur.current.setReply({ tab: to.id, text: text.trimEnd().split('\n').slice(-60).join('\n'), x: innerWidth / 2, y: innerHeight / 3 }))(view?.tabs.find(t => t.workspace === ts[0].workspace && t.kind === 'agent' && t.status !== 'exited')), fail) } as MenuItem]
        : []),
      // C1: an extension from the selection (its first line the command), else the last command its shell marked
      ...(ts.length === 1 && ts[0].kind === 'shell' && hasCap(view, 'widget.term') ? [{ label: 'Make a tile from this command', icon: 'panel', sub: 'An extension that runs it: the selection (the command, then what it printed), else its last command', run: () => void call<{ id: string }>('widgetFromTerm', { tab: ts[0].id, text: xterms.get(ts[0].id)?.getSelection() || undefined }).then(r => setDialog({ extension: r.id }), () => {}) } as MenuItem] : []),
      ts[0].share
        ? {
            label: 'Shared live view',
            icon: 'globe',
            items: [
              { label: 'Link and QR code…', icon: 'globe', run: () => setSharing(ts[0].id) },
              { label: 'Copy share link', icon: 'link', run: () => copy(ts[0].share!.url) },
              ...(bridge?.share ? [{ label: 'Share…', icon: 'share', tip: "macOS's Share menu with its link: Messages, Mail, AirDrop", run: () => bridge!.share!(ts[0].share!.url) } as MenuItem] : []), // U15; off macOS: Copy share link
              { label: 'Stop sharing', icon: 'x', danger: true, run: () => void call('shareStop', { tab: ts[0].id }).then(() => done(`${ts[0].name} isn't shared any more: its link is dead`)) },
            ],
          }
        : { label: 'Share live view…', icon: 'globe', sub: 'A view-only page of it, live, at a link', run: () => setSharing(ts[0].id) },
      null,
      { label: 'Split right', icon: 'splitRight', tip: 'A new pane beside it, in the same tab', run: () => (selectTab(ts[0].id), split('right', ts[0].id)) },
      { label: 'Split down', icon: 'splitDown', tip: 'A new pane under it, in the same tab', run: () => (selectTab(ts[0].id), split('bottom', ts[0].id)) },
      ...(g && tabsOf(g).length > 1
        ? ids.length > 1
          ? [{ label: 'Separate panes', icon: 'unsplit', tip: 'Each pane back in a tab of its own', run: () => setGroups(groups.flatMap(x => (x === g ? tabsOf(x).map(tab => ({ tab })) : [x]))) } as MenuItem]
          : [{ label: 'Move to its own tab', icon: 'unsplit', tip: 'Out of this split, into a tab of its own', run: () => setGroups(move(groups, ids[0], false, 'bar')) } as MenuItem]
        : []),
      ...((t => {
        const other = t?.kind === 'agent' && (t.preset === 'claude' ? 'codex' : t.preset === 'codex' ? 'claude' : undefined)
        return other && view?.presets.some(p => p.agent === other && profileOn(view.settings, p))
          ? [{ label: `Continue in ${other === 'codex' ? 'Codex' : 'Claude Code'}`, icon: 'agent', tip: `A ${other === 'codex' ? 'Codex' : 'Claude Code'} tab beside it that reads this chat and the changes so far, then carries on: for a usage limit or a stuck agent. This one stays`, run: () => void call<{ tab: string; name: string }>('tabHandover', { tab: t!.id, to: other }).then(r => (selectTab({ id: r.tab, workspace: t!.workspace }), done(`${r.name} takes over from ${t!.name}`)), () => {}) } as MenuItem]
          : []
      })(ts.length === 1 ? ts[0] : undefined)),
      ...(ts.length === 1 && ts[0].kind === 'agent' ? [{ label: 'Side chat', icon: 'messages', tip: 'Ask about what it does in the side panel while it works: its own chat stays as it is', run: () => (selectTab(ts[0].id), showPanel('side')) } as MenuItem] : []),
      ...(ended.length ? [{ label: 'Restart', icon: 'restore', tip: 'Starts it again (an agent resumes its chat)', run: () => ended.forEach(t => api.send('input', { tab: t.id, data: '\r' })) } as MenuItem] : []),
      ...(ts.length === 1 && accountsOf(ts[0].preset).length > 1 && !view?.workspaces.find(w => w.id === ts[0].workspace)?.host
        ? [{ label: 'Restart on another account', icon: 'restore', tip: 'The same chat, resumed on another sign-in (Settings › Agents & profiles)', items: accountsOf(ts[0].preset).map(a => ({ label: a.name, mark: AcctBadge({ mark: markOf(view?.settings.accounts, a.id), name: a.name }), hint: (ts[0].account ?? HOME_ACCOUNT) === a.id ? ON : undefined, run: () => (ts[0].account ?? HOME_ACCOUNT) !== a.id && restartOn(ts[0], a.id, a.name) }) as MenuItem) } as MenuItem]
        : []),
      null,
      { label: ids.length > 1 ? 'Close tab' : 'Close', icon: 'x', hint: kh('closeTab'), tip: 'Ends what runs in it', run: () => closeTabs(ts) },
      ...(ids.length > 1 || !g || tabsOf(g).length === 1 ? (others.length ? [{ label: 'Close other tabs', icon: 'x', danger: true, tip: 'Every tab of this workspace but this one', run: () => closeTabs(others) } as MenuItem] : []) : []),
      ...(ts.length === 1 ? extItems('tab', view?.workspaces.find(x => x.id === ts[0].workspace), { ws: ts[0].workspace, tab: ts[0].id }) : []),
    ]
  }

  const tasksOf = (project: string) => (n => (n ? `${n} ${n === 1 ? 'task' : 'tasks'}` : undefined))(view?.schedules?.filter(s => s.project === project && !s.archived).length ?? 0)

  // a project's name in Laki, any you like; empty: its folder's again (the daemon's projectSet)
  const renameProject = async (p: Project) => {
    const name = await askText(`Rename ${p.name}`, { text: `Its folder ${shortPath(p.path)} stays as it is. Empty: the folder's name.`, value: p.name, placeholder: p.path.split('/').filter(Boolean).pop(), ok: 'Rename' })
    if (name === null || name.trim() === p.name) return
    call('projectSet', { id: p.id, name: name.trim() }).then(() => done(name.trim() ? `Renamed to ${name.trim()}` : "Named after its folder again"), () => {})
  }
  // #5: its badge's own menu (a click on it in the sidebar): what it shows, the one shown checked (an icon or emoji,
  // else its repo's picture, else its letters: ui.tsx ProjectMark's order), each pick making that one shown; then the
  // color of its letters or icon (letters with none picked: the auto one, shown picked). A picture keeps its own colors
  const badgeItems = (p: Project): MenuItem[] => {
    const set = (o: { icon?: string; picture?: boolean; letters?: string; color?: string }) => call('projectSet', { id: p.id, ...o })
    const pic = typeof p.picture === 'string' && !!p.picture
    const shows = p.icon ? (isIconName(p.icon) ? 'icon' : 'emoji') : pic ? 'picture' : 'letters'
    const own = lettersOf(p)
    type Item = Extract<MenuItem, { label: string }>
    const [icon, emoji] = iconItems(p.icon, i => set({ icon: i ?? '' })) as Item[] // its No icon left out: a pick here is the other
    return [
      { head: 'Its badge shows' },
      ...(p.picture !== undefined ? [{ label: "Its repo's picture", icon: 'image', hint: shows === 'picture' ? ON : undefined, tip: 'Its logo or favicon, as found in the repo', run: () => set({ icon: '', picture: true }) } as MenuItem] : []),
      { label: `Letters: ${own}…`, icon: 'pencil', hint: shows === 'letters' ? ON : undefined, tip: 'One or two letters or digits on its color', run: () => void askText(`${p.name}'s badge`, { text: `One or two letters or digits. Empty: its own${p.letters ? '' : ` (${own})`}.`, value: p.letters ?? '', placeholder: own, ok: 'Set' }).then(async x => x !== null && set({ letters: x, icon: '', ...(pic && { picture: false }) })) },
      { ...icon, hint: shows === 'icon' ? ON : undefined },
      { ...emoji, hint: shows === 'emoji' ? ON : undefined },
      ...(shows === 'picture' ? [] : [{ head: shows === 'letters' && !p.color ? 'Color: auto' : 'Color' } as MenuItem, { colors: TAB_COLORS, value: p.color || (shows === 'letters' ? autoColor(p.id, TAB_COLORS) : undefined), pick: (c: string) => set({ color: c }) } as MenuItem]),
    ]
  }
  const projectActions = (p: Project, badge?: boolean): MenuItem[] => {
    if (badge) return badgeItems(p)
    const archived = view?.workspaces.filter(w => w.archived && w.project === p.id) ?? []
    return [
      { colors: TAB_COLORS, value: p.color, pick: c => call('projectSet', { id: p.id, color: c }) },
      { label: newWord(p), icon: 'plus', hint: p.kind ? undefined : kh('newWs'), run: () => newIn(p) },
      ...(!p.kind && termsOk ? [{ label: 'New terminal', icon: 'terminal', key: 't', hint: termWhere(p), tip: 'A shell in the project\'s own folder, listed with its workspaces', run: () => termIn(p) } as MenuItem] : []),
      ...(p.kind ? [] : [{ label: 'Open project page', icon: 'info', key: 'o', tip: 'Its notes, scheduled tasks, memory and settings', run: () => setDialog({ project: p.id }) } as MenuItem]),
      { label: 'Open in', icon: 'code', key: 'i', items: openInItems({ project: p.id }) },
      { label: 'Add a group', icon: 'sep', tip: 'A named head in its list: drop workspaces under it', run: () => setDialog({ sep: p.id }) },
      ...(!p.kind && view && desktopsOn(view) ? [{ label: 'Move to desktop', icon: 'layers', items: moveItems(view, p, call as (m: string, o: object) => Promise<unknown>) } as MenuItem] : []), // Desktops (Labs)
      ...(p.kind || p.git === false || p.host ? [] : [{ label: 'Import worktrees…', icon: 'fork', tip: 'Worktrees of this repo made outside Laki, as workspaces', run: () => setDialog({ importWt: p.id }) } as MenuItem]),
      ...(p.kind || p.host ? [] : [{ label: 'Import chats…', icon: 'agent', tip: 'Claude Code and Codex chats in this project that no tab has open (a plain terminal\'s, a closed tab\'s), as tabs that pick them up', run: () => setDialog({ importChats: p.id }) } as MenuItem]),
      { label: folded.includes(p.id) ? 'Expand' : 'Collapse', icon: folded.includes(p.id) ? 'chevron' : 'chevronRight', run: () => fold(p.id) },
      { label: 'Notes', icon: 'file', key: 'n', hint: p.notes?.trim() ? undefined : 'none yet', tip: 'Your Markdown notes for this project; agents don\'t see them', run: () => setDialog({ notes: p.id }) },
      { label: p.muted ? 'Unmute project' : 'Mute project', icon: p.muted ? 'bellOff' : 'bell', tip: p.muted ? 'Its workspaces notify you again' : 'No notifications, sounds, cards, phone pushes or Needs you count from any of its workspaces, new ones too', run: () => call('projectSet', { id: p.id, muted: !p.muted }) },
      { label: 'Private', icon: 'lock', hint: p.private ? ON : undefined, tip: p.private ? 'Recording mode shows it again' : 'Recording mode (⌘K, the menu bar) hides it and all its workspaces; they keep running', run: () => call('projectSet', { id: p.id, private: !p.private }) },
      ...(p.kind ? [] : [{ label: 'Rename…', icon: 'pencil', key: 'r', tip: 'Its name in Laki; empty: its folder\'s. The folder stays as it is', run: () => renameProject(p) } as MenuItem]),
      ...iconItems(p.icon, icon => call('projectSet', { id: p.id, icon: icon ?? '' })),
      ...(p.kind ? [] : sortItems(p.sort ?? 'manual', sort => call('projectSet', { id: p.id, sort: sort ?? 'manual' }))),
      ...(p.kind ? [] : showItems()),
      null,
      ...(p.kind ? [] : [{ label: 'Settings', icon: 'settings', key: 's', run: () => setDialog({ project: p.id, tab: 'settings' }) } as MenuItem]), // its page's Settings tab; Terminals and Browsers have none
      { label: 'Scheduled tasks…', icon: 'clock', hint: tasksOf(p.id), tip: 'Prompts that run in it on a schedule', run: () => setDialog({ schedules: p.id }) },
      ...(p.kind ? [] : [{ label: 'Archive project…', icon: 'archive', key: 'a', tip: 'Out of the sidebar, pickers and ⌘K, its history kept; Settings › Archived projects brings it back', run: () => void ask(`Archive project ${p.name}?`, { text: "It leaves the sidebar, the pickers and ⌘K. Its agents sleep and resume their chats when it's back; terminals close; worktrees and history stay. Settings › Archived projects brings it back.", ok: 'Archive' }).then(y => void (y && call('projectArchive', { project: p.id }).then(() => done(`Archived project ${p.name}`, () => void call('projectArchive', { project: p.id, on: false })), () => {}))) } as MenuItem]),
      { label: 'Remove project', icon: 'trash', key: 'd', danger: true, tip: 'Takes it out of Laki; its files stay', run: () => void ask(`Remove project ${p.name}?`, { text: 'Its workspaces leave Laki; its files stay.', ok: 'Remove', danger: true }).then(y => void (y && call('projectRm', { id: p.id }).then(() => done(`Removed project ${p.name}`), () => {}))) },
      ...(archived.length ? [null, { head: 'Archived' }, ...archived.map(w => ({ label: wsName(w), icon: 'restore' as IconName, hint: 'restore', run: () => restore(w.id) }))] : []),
    ]
  }

  // Check overlaps (a worktree's Workspace ›, its row's mark): the daemon's overlapCheck now, in a dialog (the radar's own
  // scan, every 15 s, only with Settings' Collision radar on)
  const checkOverlaps = (w: WorkspaceView) => {
    setOverlapsAt({ w: w.id })
    api.call<Collision[]>('overlapCheck', { ws: w.id }).then(
      list => setOverlapsAt(o => (o?.w === w.id ? { w: w.id, list } : o)),
      e => setOverlapsAt(o => (o?.w === w.id ? { w: w.id, err: (e as Error).message } : o)),
    )
  }
  const canOverlap = (w: WorkspaceView) => w.kind === 'worktree' && !w.host && !w.archived && projOf(w)?.git !== false

  const showItems = (): MenuItem[] => [{ label: 'Show', icon: 'eye', tip: 'What the sidebar rows show after their names', items: [...ROW_MARKS.filter(([m]) => rowMarkUsed(settings, m)).map(([m, label, tip]) => ({ label, tip, hint: mark(m) ? ON : undefined, run: () => void call('settingsSet', rowMarkSet(settings, m, !mark(m))).catch(() => {}) })),
    null,
    { label: 'Group counts', tip: 'How many workspaces a group has, after its name', hint: settings.groupCount === false ? undefined : ON, run: () => void call('settingsSet', { groupCount: settings.groupCount === false }).catch(() => {}) },
    { label: 'Workers', tip: "Workspaces an orchestrating agent started, each on a row of its own; off: they're reached through their lead's workers dock, and its row counts them", hint: settings.hideWorkers === true ? undefined : ON, run: () => void call('settingsSet', { hideWorkers: settings.hideWorkers !== true }).catch(() => {}) },
    { label: 'Empty projects', tip: 'Projects with no workspace to show (none, all archived, or all pinned); off: only ones with rows', hint: settings.hideEmpty === true ? undefined : ON, run: () => void call('settingsSet', { hideEmpty: settings.hideEmpty !== true }).catch(() => {}) },
    { label: 'Fold long projects', tip: `A project's first ${FOLD_AFTER} rows, plus any working, waiting on you or open, and Show N more for the rest`, hint: settings.foldAfter === 0 ? undefined : ON, run: () => void call('settingsSet', { foldAfter: settings.foldAfter === 0 ? FOLD_AFTER : 0 }).catch(() => {}) }] }]
  // D7: a phone at answer only (its view's remote.level): only what that level may do (main.ts' ANSWER), so nothing
  // fails on a click: a workspace's name, color, pins and reminders, Info, copies, a new agent. ponytail: by label
  const answerOnly = view?.remote?.level === 'answer'
  const ANSWER_ITEMS = /^(Rename…|Info|Copy .+|Remind me…|Pin to top|Unpin|Pin to the rail|Unpin from the rail|Mark as unread|Workspace|New (?!terminal).+)$/
  const only = (items: MenuItem[], colors = false): MenuItem[] => {
    if (!answerOnly) return items
    const kept = items.flatMap((i): MenuItem[] => (i === null || 'head' in i ? [i] : 'colors' in i ? (colors ? [i] : []) : !('label' in i) ? [] : i.items ? (sub => (sub.length ? [{ ...i, items: sub }] : []))(only(i.items)) : ANSWER_ITEMS.test(i.label) ? [i] : []))
    // a head or a line with nothing of its own left under it goes too
    return kept.filter((i, n) => (i === null ? n > 0 && kept[n - 1] !== null && n < kept.length - 1 : 'head' in i ? !!kept[n + 1] && !('head' in kept[n + 1]!) : true))
  }
  return { capAsk, botItems: (w: WorkspaceView) => only(botItems(w)), wsMenu: (w: WorkspaceView) => only(wsMenu(w), true), tabMenu: (ids: string[]) => only(tabMenu(ids)), fileMenu: (w: WorkspaceView, file: string, dir: boolean, page?: boolean) => only(fileMenu(w, file, dir, page)), projectActions: (p: Project, badge?: boolean) => only(projectActions(p, badge)), showItems: () => only(showItems()), cmdMenu: (id: string, run: { cmd: string; out: string }) => only(cmdItems(id, run)), canOverlap, checkOverlaps }
}
