// M52: once a day, at your time, what your bots did goes to Telegram or Slack as one message (Settings › Notifications ›
// Daily summary of bots; off until you set it, in Laki's window alone). Its day is on disk before it goes, so a restart or a
// second tick sends no other; a time set after it passed today starts tomorrow (botsDailyFrom, core.ts settingsSet). Do not disturb and a sleeping Mac hold it, LATE_MS at most: then that day has none
import { dailyDue, dailyText } from '../shared/botsDaily.ts'
import { botsOn } from '../shared/types.ts'
import { botsDigest } from './botDigest.ts'
import { botsAsking, mayHide } from './botLines.ts'
import { botsView } from './bots.ts'
import { log, saveNow, state } from './core.ts'
import { send } from './phone.ts'
import { dndOn } from './queue.ts'
import { dayOf, redact } from './share.ts'
import { slackOn } from './slack.ts'
import { tgOn } from './telegram.ts'

const LATE_MS = 3 * 3600e3
const DAY = 24 * 3600e3
// what they did since then, in words; a bot that may work in a project Recording mode hides is left out whole
function words(since: number, spend?: true) {
  const hid = new Set((state.bots ?? []).filter(mayHide).map(b => b.id))
  const d = botsDigest({ since })
  const rows = d.rows.filter(r => !hid.has(r.id))
  return dailyText({ rows, spend: rows.reduce((s, r) => s + r.spend, 0) }, botsAsking(botsView()?.filter(b => !hid.has(b.id)), false), { spend, redact })
}
function out(to: 'telegram' | 'slack', text: string) {
  if (to === 'telegram' ? !tgOn() : !slackOn()) throw new Error(`${to === 'telegram' ? 'Telegram' : 'Slack'} isn't connected`)
  send({ tg: to === 'telegram', sl: to === 'slack' }, { event: 'done', workspace: '', tab: '', agent: 'Bots', title: 'Your bots, the last 24 hours', question: text }, undefined, { slTaps: false, what: 'bots daily' })
}
export function botsDailyTick(now: number) {
  const d = state.settings?.botsDaily
  if (!d || !botsOn(state.settings)) return
  const due = dailyDue(d.at, now)
  if (due < (state.botsDailyFrom ?? 0) || state.botsDailyDay === dayOf(due) || now - due > LATE_MS || dndOn()) return
  state.botsDailyDay = dayOf(due)
  saveNow()
  try {
    const text = words(due - DAY, d.spend) // from the day before's time: nothing falls between two, however late one goes
    if (text) out(d.to, text)
    else log('bots daily: nothing happened, nothing sent')
  } catch (e) {
    log(`bots daily: not sent: ${(e as Error).message}`)
  }
}
// Settings' Send now: what the day's message would be, whatever the hour
export function botsDailyNow(): { sent: boolean } {
  const d = state.settings?.botsDaily
  if (!d) throw new Error('set its time first')
  const text = words(Date.now() - DAY, d.spend)
  if (text) out(d.to, text)
  return { sent: !!text }
}
