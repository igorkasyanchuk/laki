// npm run test:sheet's pages (src/main/smoke.ts): each with what must show (`want`: some match visible) and what must
// not (`not`: no match visible), checked before its picture is taken. `not` is what the page before it in the walk can
// leave over it (the Review tab on Projects and the Reader once did); test/sheet-pages.test.ts holds every page to both
export const SHEET_PAGES = ['projects', 'needs-you', 'reader', 'review', 'new-workspace', 'settings-health', 'settings', 'board', 'schedule', 'schedule-scrolled', 'sched-retry', 'calendar', 'usage', 'ai', 'bot-settings', 'workflows', 'palette', 'show-image', 'show-compare', 'show-ui', 'show-form', 'pdf-mark', 'art-doc', 'followup-strip', 'secret-dialog'] as const
// ponytail: PHONE by hand, the pages a phone gets to from the remote page's rail
export const SHEET_PHONE = ['projects', 'needs-you', 'reader', 'new-workspace', 'settings', 'board', 'bot-settings'] as const
// again with macOS's Increase contrast emulated (prefers-contrast: more): <page>-contrast, first in the sheet
export const SHEET_CONTRAST = ['projects', 'reader', 'settings'] as const

export type SheetSel = { want: string; not: string }
const SEL: Record<string, SheetSel> = {
  projects: { want: '.sidebar .ws', not: '.full-review, .palette-input' },
  'needs-you': { want: '.needs-cards > .need', not: '.full-review, .settings-page[role=dialog]' }, // the sidebar's, an agent waiting on you
  reader: { want: '.reader', not: '.full-review' },
  review: { want: '.full-review', not: '.reader' }, // under the review the panes (and their Reader) are hidden
  'new-workspace': { want: '.nw-composer', not: '.full-review' },
  'settings-health': { want: '.setting-box.health .row', not: '.nw-composer' }, // E34
  settings: { want: '.settings-page .settings-nav > button.on', not: '.nw-composer' },
  board: { want: '.board', not: '.palette-input, .ask-box' }, // a Page: .settings-page itself
  schedule: { want: '.sched-empty, .sched-row, .ghosts', not: '.board' },
  'schedule-scrolled': { want: '.settings-page[data-scrolled] > .settings-head > .page-title-s', not: '.board' }, // its title small in the head
  'sched-retry': { want: '.sched-retry button', not: '.board, .cal-main' }, // E29: a failed run's row
  calendar: { want: '.cal-main', not: '.sched-row, .ghosts, .palette-input' }, // a reminder in it
  usage: { want: '.usage-table', not: '.cal-main' }, // By model: the demo's chat's rows
  ai: { want: '.ai-page', not: '.sched-row, .ghosts' },
  'bot-settings': { want: '.bot-set .set-group', not: '.palette-input, .ask-box' }, // U130
  workflows: { want: '.wf-page, .sched-empty', not: '.ai-page' },
  palette: { want: '.palette-input', not: '.ask-box' },
  // E15: agents' windows over the page
  'show-image': { want: '.shown-modal .art-big img', not: '.palette-input' },
  'show-compare': { want: '.shown-modal .img-cmp-stack img', not: '.shown-modal .art-big' },
  'show-ui': { want: '.shown-modal .shown-ui', not: '.shown-modal .img-cmp' },
  'show-form': { want: '.shown-modal .shown-form .shown-card img', not: '.shown-modal .shown-ui' },
  // E26
  'pdf-mark': { want: '.pdf-page .pdf-mark', not: '.shown-modal' },
  'art-doc': { want: '.modal .doc-text table td', not: '.pdf' }, // E29: a Word document's text
  'followup-strip': { want: '.followup-strip', not: '.pdf, .doc-text' },
  'secret-dialog': { want: '.ask-box', not: '.followup-strip, .pdf' },
}
// a phone's row click hides the sidebar: its workspace's tab bar instead, no rail page (Bots, its last; the Board) over it
const PHONE: Record<string, Partial<SheetSel>> = {
  projects: { want: '.app.narrow .tab-list', not: '.full-review, .board, .bots-page' },
  'needs-you': { want: '.app.narrow .sidebar .needs-cards > .need' }, // in the drawer
}

export const sheetSel = (page: string, phone = false): SheetSel | undefined => SEL[page] && { ...SEL[page], ...(phone ? PHONE[page] : {}) }
// E144: test:ui's art-page: Reload showed the page's new version: there is a frame, another one than before, with its text
export const frameNew = (now: { same: boolean; text: string } | undefined, want: string) => !!now && !now.same && now.text.includes(want)
