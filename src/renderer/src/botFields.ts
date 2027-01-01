// U130: a bot's Settings (General, Runs with, Limits) as cards of fields: each field once, under the name it shows.
// Pure (test/bot-settings.test.ts); Bots.tsx BotSettings draws each field's control
export const BOT_CARDS = {
  general: [
    { title: 'Identity', fields: { name: 'Name and icon', color: 'Color', group: 'Group' } },
    { title: 'What it does', fields: { about: 'About', goal: 'Goal', instructions: 'Instructions', prompts: 'Quick prompts', tasks: 'Scheduled tasks' } },
    { title: 'Asking and alerts', fields: { never: 'Never ask me', alerts: 'Alerts & popups', notify: 'Notifications', quiet: 'Quiet hours', answerAgents: "Its agents' questions", muteWs: 'Its workspaces' } },
    { title: 'Messages', fields: { router: 'Entry point', inbox: 'Inbox', talk: 'Other bots' } },
    { title: 'Chat', fields: { rotate: 'Fresh chat' } },
  ],
  runs: [
    { title: 'Model', fields: { model: 'Runs with', wakeModel: 'Wake-up model', wakeShort: 'Short context for wake-ups' } },
    { title: 'Sign-in', fields: { claudeToken: "claude's token" } },
    { title: 'At its limit', fields: { fallbacks: 'Fallbacks' } },
  ],
  limits: [
    { title: 'Where it works', fields: { projects: 'Projects' } },
    { title: 'Spend', fields: { cap: 'Spend a day', capMonth: 'Spend a month', burnCap: 'Spend in 10 minutes', cost: 'What it cost' } },
    { title: 'Work at once', fields: { idleMax: 'Idle wake-ups', wip: 'Workspaces at once' } },
    { title: 'Storage', fields: { storage: 'Its files' } },
  ],
} as const
export type BotCardPart = keyof typeof BOT_CARDS
type Keys<T> = T extends unknown ? keyof T : never
export type BotFieldId = Keys<(typeof BOT_CARDS)[BotCardPart][number]['fields']>
// A143: its Spend a month as it stands: what's spent, and how far the rest goes at the month's pace so far
export function monthLeft(usd: number, cap: number, now: Date): string {
  const said = `$${usd.toFixed(2)} of $${cap} this month`
  const days = (now.getTime() - new Date(now.getFullYear(), now.getMonth(), 1).getTime()) / 864e5
  if (usd <= 0 || usd >= cap || days < 1) return said // the 1st: no pace to go by yet
  const end = new Date(now.getTime() + ((cap - usd) / usd) * days * 864e5)
  return `${said} · at this pace ${end >= new Date(now.getFullYear(), now.getMonth() + 1, 1) ? 'it lasts the month' : `until ${end.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`}`
}
