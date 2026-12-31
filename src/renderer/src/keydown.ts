// App's keys, in the capture phase before xterm.js sees them: App's keydown listener calls onKey with what appCtx.ts
// says it reads (only once there's a view; before it, nothing). force: an action of Settings › Keys by its id (a menu
// bar item's, a Browsers page's ⌘T/⌘W), whatever its keys; fixed: a menu bar item's fixed key (⌘O, ⌘E…), never one of
// Settings › Keys' that was given the same keys
import type { AppCtx } from './appCtx'
import { isPlace } from './AppParts'
import { keyRec, keyLabel, ownUndo } from './ui'
import { cmdFor, cmdLive, keyFor, type KeyId } from '../../shared/keys'
import { paletteItems } from './Palette'
import { pressOf } from '../../shared/widgetWords'
import { promptJump } from './Reader'
import { stashBox } from './Stash'
import { api } from './api'
import { cmdsIn } from './termCmds'
import { lastUndo, recent } from './recent'
import { closeWhat, digitTab, pageFindAt, paneTo, stepTab } from './roving'
import { groupTabs, keyTabs } from './toolbar'
import { paneBeside, tabsOf } from '../../shared/layout'

const pageFind = (app: AppCtx) => {
  if (!isPlace(app.dialog) || document.querySelector('dialog[open], .ask-overlay, .overlay')) return false
  const [box, text] = ['[data-page-find]', '[data-find=page]'].map(q => [...document.querySelectorAll<HTMLElement>(q)].find(x => x.offsetParent))
  const at = pageFindAt({ last: app.findIn('has'), filter: !!box && !(text && document.activeElement === box) /* pressed again there: the text, if there's one */, text: !!text })
  return !!at && (() => (at === 'last' ? app.findIn('page') : at === 'filter' ? (box!.focus(), (box as HTMLInputElement).select()) : text!.dispatchEvent(new Event('laki-find'))))
}
export function onKey(app: AppCtx, e: KeyboardEvent, force?: KeyId, fixed?: boolean) {
  const { byId, canLater, closePage, reopenPage, closePreview, closeTabs, reopenTab, stopAllAsk, dialog, doStep, editor, extOn, extRun, findIn, git, group, groups, hereCtx, hist, historyOn, kb, layoutMenu, moveWs, newTab, newWs, nextNeed, flipWs, openIn, openMenu, openProject, openReview, pickKey, previewed, quickNew, reviewOn, reviewTab, selectGroup, sendLater, setDialog, setFind, setFinds, setPicking, setSideOpen, settings, showInfo, stepOf, stepsOn, tab, toggleArtifacts, toggleFull, togglePanel, toSettings, travel, view, ws, zoom } = app
  if (keyRec.on) return // a hotkey being recorded in Settings
  // U181: Esc in a page's filter with nothing in it: the page has the keys again (with words in it, the field empties itself first)
  const pf = e.key === 'Escape' && e.target instanceof HTMLInputElement && 'pageFind' in e.target.dataset ? e.target : undefined
  if (pf && !pf.value) return void (e.preventDefault(), e.stopPropagation(), pf.blur())
  // development mode's element picker, over anything (a dialog, a page): its hotkey (Settings › General › Development)
  if (!force && settings.devMode === true && pickKey && !e.repeat && keyLabel(e) === pickKey) return void (e.preventDefault(), e.stopPropagation(), setPicking(p => !p))
  const field = (t => !!t && (t.isContentEditable || t.tagName === 'TEXTAREA' || t.tagName === 'INPUT') && !t.classList.contains('xterm-helper-textarea'))(e.target as HTMLElement | null)
  // a page's or a chat's message box (.composer) keeps what you typed as a draft: ⌘[ and ⌘] go on from it, as from no field
  const stay = field && !(isPlace(dialog) && (e.target as HTMLElement).closest('.composer'))
  // Settings › Keys' (kb): false where one doesn't apply now, so its keys go on (⌘[ in another text field: an indent)
  const beside = (dir: 'left' | 'right' | 'up' | 'down') => (to => !!to && (() => paneTo(app, to)))(!dialog && !app.narrow && group && tab ? paneBeside(group, tab.id, dir) : undefined) // U177: no pane there, a page over them, a phone: the keys go on
  // U305: in ⌘1…⌘9's order, the Review tab first (-1), the folded helpers out; a page over them (My Desk is one), one tab: the keys go on
  const step = (dir: 1 | -1) => {
    if (dialog || !ws || ws.browser !== undefined) return false
    const at = stepTab([...(reviewTab ? [-1] : []), ...keyTabs(groupTabs(groups, tabsOf, byId), groups.indexOf(group!))], reviewOn ? -1 : groups.indexOf(group!), dir)
    return at !== undefined && (() => (at < 0 ? openReview() : selectGroup(groups[at])))
  }
  const bound: Record<KeyId, false | (() => unknown)> = {
    tabNext: step(1),
    tabPrev: step(-1),
    paneLeft: beside('left'),
    paneRight: beside('right'),
    paneUp: beside('up'),
    paneDown: beside('down'),
    newWs: () => newWs(ws?.project),
    newTab: () => (ws?.browser !== undefined ? quickNew('browsers') : newTab('shell')), // a browser's: another browser
    // never what's hidden under a page: that page closes (U154); one with no × (Bots) too, Back is there again
    closeTab: () => ({ page: () => setDialog(null), browser: () => closePage(ws!), preview: closePreview, tab: () => closeTabs([tab!]), none: () => {} })[closeWhat({ dialog: dialog !== null, place: isPlace(dialog), browser: ws?.browser !== undefined, preview: !!previewed, tab: !!tab }) ?? 'none'](),
    stopAll: () => stopAllAsk(),
    // U8: only with the focus in Needs you (⇧A types an A anywhere else); its head's Allow all, which asks first
    allowAll: !field && !!(e.target as HTMLElement | null)?.closest?.('.needs-list') && (b => !!b && (() => b.click()))(document.querySelector<HTMLElement>('.needs-allow-all')),
    reopenTab: !!ws && (ws.browser === undefined ? () => reopenTab() : () => void reopenPage()), // a Browsers page's: the newest closed page again (App.tsx closedPages)
    sidebar: () => setSideOpen(o => !o),
    panel: () => ws && togglePanel(),
    info: () => showInfo(),
    palette: () => setDialog(d => (d === 'palette' ? null : 'palette')),
    files: () => ws && setDialog(d => (d === 'files' ? null : 'files')),
    searchText: () => ws && setDialog(d => (d === 'search' ? null : 'search')),
    // U181: a page's own filter (data-page-find), its words selected; a page with none, or Settings' and Help's own ⌘F: the key goes on
    find: dialog ? pageFind(app) : () => findIn() || (tab && setFinds(m => ({ ...m, [tab.id]: (m[tab.id] ?? 0) + 1 }))), // not over a dialog; a diff's own (findIn) first
    // the sidebar's filter: open, its box focused; pressed again in the box: closed
    filter: () => (document.activeElement?.closest('.side-find') ? setFind(null) : (setSideOpen(true), setFind(f => f ?? { q: '' }), requestAnimationFrame(() => document.querySelector<HTMLInputElement>('.side-find input')?.focus()))),
    chatSearch: () => setDialog(d => (d === 'chats' ? null : 'chats')),
    prevPrompt: !dialog && !!document.querySelector('.reader-scroll') && (() => (j => j && j())(promptJump(-1))), // a Reader open, else the keys go on (which one: only as pressed)
    nextPrompt: !dialog && !!document.querySelector('.reader-scroll') && (() => (j => j && j())(promptJump(1))),
    next: () => nextNeed(),
    flipWs: !dialog && (() => flipWs()), // ⌃Tab: the workspace before; Tab again with ⌃ down, one further
    // Send and next: the Reader's box sends (laki-send-next; canceled: nothing went), an agent's terminal gets its ⏎;
    // then ⌘J's jump, past the tab just answered
    sendNext: (el => {
      const box = el?.closest<HTMLElement>('textarea[data-send-next]')
      const term = !box && view.tabs.find(t => t.kind === 'agent' && t.status !== 'exited' && t.id === el?.closest<HTMLElement>('.term[data-tab]')?.dataset.tab)
      if (box) return () => box.dispatchEvent(new CustomEvent('laki-send-next', { cancelable: true })) && nextNeed(box.dataset.sendNext)
      return !!term && (() => (api.send('input', { tab: term.id, data: '\r' }), nextNeed(term.id)))
    })(document.activeElement),
    step: stepsOn && !!ws && !dialog && (() => (st => st && doStep(ws, st))(stepOf(ws))),
    later: canLater && !dialog && (() => sendLater(tab?.kind === 'agent' ? tab.id : undefined)),
    history: (box => !!box && (() => box.dispatchEvent(new CustomEvent('laki-history'))))(document.activeElement?.closest('textarea[data-history]')), // a prompt box's search of your prompts (usePromptHistory)
    stash: (box => !!box && (() => stashBox(box)))(document.activeElement?.closest('textarea[data-history]')), // C59
    artifacts: () => dialog || toggleArtifacts(), // not under a page: out of sight
    full: () => toggleFull(), // full screen, or back
    back: historyOn && !stay && (() => travel(hist.current.i - 1)),
    forward: historyOn && !stay && (() => travel(hist.current.i + 1)),
    settings: () => toSettings(),
    help: () => setDialog(d => (d === 'help' ? null : 'help')),
    // F5: the Preview's Pick, with the focus in it (its page's own press comes from main: force)
    previewPick: (force === 'previewPick' || !!document.activeElement?.closest('.web-tools, .web-body')) && (() => window.dispatchEvent(new CustomEvent('laki-preview-pick'))),
    diffSplit: !!document.querySelector('.sp-diff') && (() => window.dispatchEvent(new CustomEvent('laki-diff-split'))), // T18: a diff on screen
    reviewNext: !field && !dialog && !!document.querySelector('.fr-next[data-go]') && (() => window.dispatchEvent(new CustomEvent('laki-review-next'))), // FullReview's Next bar, no comments waiting (⌘⏎ sends those)
    askFirst: !!document.querySelector('.new-ws') && (() => window.dispatchEvent(new CustomEvent('laki-ask-first'))), // the New workspace page's Ask me first
    layout: !dialog && (() => (r => r && openMenu(r, layoutMenu(), 'right'))(document.querySelector('.ws-more')?.getBoundingClientRect())), // its menu at ⋯, where it's a submenu
  }
  const id = force ?? (fixed ? undefined : keyFor(e, kb))
  const run = id && bound[id]
  if (run) return void (e.preventDefault(), e.stopPropagation(), run())
  if (force) return
  // a ⌘K command given a key (Settings › Keys): the palette's own item, so it does what it does there; one that doesn't
  // apply now lets the key go on. Not under a yes/no
  const cmd = !fixed && !e.repeat && (e.metaKey || e.altKey || e.ctrlKey) && settings.cmdKeys && !document.querySelector('.ask-overlay') ? cmdFor(e, cmdLive(settings.cmdKeys)) : undefined
  const it = cmd ? paletteItems(app).find(x => x.id === cmd) : undefined
  if (it) return void (e.preventDefault(), e.stopPropagation(), it.run())
  // an extension action's key (with Alt or Ctrl: ⌘ and ⌘⇧ alone are Laki's), with the workspace and tab you're in;
  // not under a yes/no (its run's own question would replace it: a Deny, a Cancel)
  const hit = (e.altKey || e.ctrlKey) && !e.repeat && !document.querySelector('.ask-overlay') ? (p => extOn(ws).flatMap(w => (w.menus ?? []).filter(m => m.key === p).map(m => ({ w, m }))))(pressOf(e))[0] : undefined
  if (hit) return void (e.preventDefault(), e.stopPropagation(), void extRun(hit.w, hit.m, hereCtx()))
  if (!e.metaKey || e.altKey || e.ctrlKey) return
  const k = e.key.toLowerCase()
  // U179: ⌘Z takes back the last thing Laki did for you (an archive, a delete, a card put away), where nothing has an undo of its
  // own: not a field, a terminal, an editor of blocks open (data-own-undo: Workflows'; a diagram's), nor under a question or a dialog
  if (k === 'z' && !e.shiftKey && !e.repeat && !field && (dialog === null || isPlace(dialog)) && !document.querySelector('dialog[open], .ask-overlay, .overlay') && !(e.target as HTMLElement | null)?.closest?.('.xterm, .bn-editor') && !ownUndo()) {
    const last = lastUndo(recent.get())
    if (!last) return // the key goes on
    e.preventDefault(), e.stopPropagation()
    return void recent.undo(last.id).then(why => (why ? app.toast(why, undefined, undefined, false, true) : app.toast(`Undone: ${last.text}`)))
  }
  // ⌘⇧N: the tab bar's +, its menu (shell, each agent, command) to pick from with the keys
  if (e.shiftKey && k === 'n') return void (e.preventDefault(), e.stopPropagation(), dialog || document.querySelector<HTMLElement>('.newtab-btn')?.click())
  const cmds = e.shiftKey || dialog ? undefined : cmdsIn.get((e.target as HTMLElement | null)?.closest?.<HTMLElement>('.term[data-tab]')?.dataset.tab ?? '')
  // the fixed ones (shared/keys.ts FIXED)
  const act: Record<string, () => void> = {
    e: () => ws && openIn(editor),
    '=': () => zoom(1),
    '+': () => zoom(1),
    '-': () => zoom(-1),
    '0': () => zoom(0),
    o: openProject,
    d: () => git && togglePanel('changes'), // a profile row's own ⌘D (Duplicate) skips it: below
    // U43: in a shell's terminal with its commands marked, from one to the next; ⇧⌘↑ ⇧⌘↓, the workspace all the same
    arrowup: () => cmds?.jump(-1) || moveWs(-1),
    arrowdown: () => cmds?.jump(1) || (e.repeat && cmds?.any()) || moveWs(1), // held down past the last command: no further
  }
  const deskTabs = [...document.querySelectorAll<HTMLElement>('.desk-tabs > [role=tab]')].filter(x => x.offsetParent) // V60: My Desk shown: ⌘1…⌘9 its tabs
  if (/^[1-9]$/.test(k)) act[k] = deskTabs.length ? () => (i => i !== undefined && deskTabs[i].click())(digitTab(k, deskTabs.length)) : () => (at => (n => (n < 0 || groups[at[n]]) && (isPlace(dialog) && setDialog(null), n < 0 ? openReview() : selectGroup(groups[at[n]])))(Number(k) - 1 - (reviewTab ? 1 : 0)))(keyTabs(groupTabs(groups, tabsOf, byId), groups.indexOf(group!))) // the review's tab first: ⌘1; the folded helpers have none (U156)
  if (!act[k] || (e.shiftKey && k !== 'arrowup' && k !== 'arrowdown' && k !== '+')) return
  if (k === 'd' && (e.target as HTMLElement | null)?.closest?.('.profile-row, .wf-editor .wf-scroll')) return // U27: Settings' profile row duplicates it; U306: a workflow's canvas its picked blocks
  const t = e.target as HTMLElement | null // ⌘↑/⌘↓ in a text field move its cursor (xterm's own textarea isn't one)
  if (k.startsWith('arrow') && t && (t.isContentEditable || t.tagName === 'TEXTAREA' || (t instanceof HTMLInputElement && !/^(checkbox|radio|button|submit)$/.test(t.type))) && !t.classList.contains('xterm-helper-textarea')) return
  e.preventDefault()
  e.stopPropagation()
  act[k]()
}
