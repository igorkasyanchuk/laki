// Brief (Labs, settings.briefs; shown as Spec: BRIEF is the one word the app shows, the code's name stays brief): a page
// the user writes in the app and sends to an agent as a message. Pure: the name, the setting, the message an agent gets
// (the same words the skill has, so an agent without it, or started before, still knows what to do)
export const BRIEF = 'Spec'
export const BRIEFS = 'Specs'
export const briefsOn = (s?: { briefs?: boolean }) => s?.briefs === true
// how an agent ticks an item (laki spec done; laki_spec_done over MCP): its message's and the skill's words
export const BRIEF_DONE = 'laki spec done <n|text>'
// its message: the title, then where it is; again: sent before and changed since
export const briefMessage = (title: string, folder: string, again = false) =>
  `${title.replace(/\s+/g, ' ').trim() || BRIEF}\n${again ? `${BRIEF} updated` : BRIEF}: ${folder}/README.md (read it and the files beside it first, then do what it says; mark an item done with ${BRIEF_DONE}; don't edit the files)`
// done, total: its checklist's items ticked and all of them (none: no checklist)
export type BriefItem = { id: string; title: string; modified: number; sent?: { at: number; tab: string }; done?: number; total?: number }
