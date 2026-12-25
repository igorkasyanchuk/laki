// W38: a reminder said to the talk key's pill or the phone's button: "Remind me to check the build at 5pm", "Нагадай
// завтра о 9 подзвонити Ані". Its time words, found at its start or its end, go to when.ts whenOf (the Calendar's own
// parser) in English; the rest is its text. No time in it: ask, once (remindWhen reads what's said then). "Remind" and
// no "me" only with a time ("Remind Ann of…" may be a message). ponytail: English and Ukrainian, spoken dates (the
// 5th of May) not read: it asks when
import { stamp } from './stamp.ts'
import { whenOf } from './when.ts'

const START = /^\s*(?:(?:hey|please|ok(?:ay)?),?\s+)?(remind(?:\s+me)?|(?:set\s+)?(?:a\s+)?reminder|нагадай(?:те)?(?:\s+мені)?|нагадати(?:\s+мені)?|(?:постав|зроби)\s+нагадування)(?![\p{L}'’-])[\s,:–—-]*/iu
// numbers as speech-to-text writes small ones, and Ukrainian's hours (о дев'ятій)
const NUM: Record<string, number> = {
  an: 1, a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40,
  одну: 1, один: 1, дві: 2, два: 2, три: 3, чотири: 4, "п'ять": 5, шість: 6, сім: 7, вісім: 8, "дев'ять": 9, десять: 10, "п'ятнадцять": 15, двадцять: 20, тридцять: 30, сорок: 40,
  першій: 1, другій: 2, третій: 3, четвертій: 4, "п'ятій": 5, шостій: 6, сьомій: 7, восьмій: 8, "дев'ятій": 9, десятій: 10, одинадцятій: 11, дванадцятій: 12,
}
const N = `(?:\\d+|${Object.keys(NUM).sort((a, b) => b.length - a.length).join('|')})`
const HOUR = `(?:\\d{1,2}(?:[:.]\\d{2})?|${Object.keys(NUM).filter(k => k.length > 2).sort((a, b) => b.length - a.length).join('|')})`
// "Remind me how the login works": asked of who hears it, never a reminder without a time (що: "that" too, so it asks)
const QUESTION = /^(?:again,?\s+)?(?:what|how|why|which|who|whose|where|when|if|whether|як|чому|навіщо|як(?:ий|а|е|і|у)|хто|де|коли|скільки)(?![\p{L}'-])/iu
const DAYS: [string, string][] = [['понеділ(?:ок|ка)', 'monday'], ['вівтор(?:ок|ка)', 'tuesday'], ['серед[ауи]', 'wednesday'], ['четвер(?:га)?', 'thursday'], ["п'ятниц[яюі]", 'friday'], ['субот[ауи]', 'saturday'], ['неділ[яюі]', 'sunday']]
const EN_DAY = '(?:mon|tues|wednes|thurs|fri|satur|sun)days?'
// one piece of a time; several in a row are one phrase
const PIECE = [
  `(?:every|each)\\s+(?:${N}\\s+(?:minutes?|hours?)|day|week ?day|hour|morning|afternoon|evening|night|${EN_DAY})`, 'daily|hourly|on weekdays|weekdays',
  `in\\s+(?:half an hour|${N}\\s+(?:minutes?|mins?|hours?|days?|weeks?))`,
  `(?:on |next |this )?${EN_DAY}`, '(?:the )?day after tomorrow|tomorrow|today|tonight', '(?<=^|(?:days?|tomorrow|today)[\\s,]+)\\d{1,2}\\s+in the (?:morning|afternoon|evening)' /* 8 in the evening, never PR 8 in the evening */, '(?:in the |this |at )?(?:morning|afternoon|evening|night)',
  `(?:at|by)\\s+(?:noon|midnight|${HOUR})(?:\\s*(?:[ap]\\.?m\\b\\.?|o['’]?clock))?`, '\\d{1,2}(?:[:.]\\d{2})?\\s*[ap]\\.?m\\b\\.?', '\\d{1,2}:\\d{2}',
  `щоранку|щовечора|що(?:${DAYS.map(d => d[0]).join('|')})`, '(?<!(?<!\\p{L})(?:до|на|з|із|від|перед|після)\\s+)(?:о\\s+)?(?:опівдні|опівночі|півдні|півночі)' /* never до півночі, на півдні */, `щодня|кожн(?:ого|ий|ої) (?:дня|день|${DAYS.map(d => d[0]).join('|')})`, `через\\s+(?:пів\\s?години|годину|хвилину|день|тиждень|${N}\\s+(?:хвилин[уи]?|хв|годин[уи]?|год|дн[іяв]+|тижн[іяв]+))`,
  `(?:(?:в|у|на)\\s+)?(?:${DAYS.map(d => d[0]).join('|')})`, 'післязавтра|завтра|сьогодні', 'ранку|зранку|вранці|дня|вдень|в?вечор[аі]|[уі]?ввечері|увечері',
  `(?:о|об|в|у|на)\\s+${HOUR}(?:\\s+(?:годині|год))?`,
].join('|')
// an hour said that when.ts doesn't read, or that isn't beside the part of the day: asked, never guessed over (B37)
const HOUR_SAID = new RegExp(`(?<![\\p{L}\\d])(?:half past|quarter (?:to|past)|пів на|чверть|(?:at|around|by|before|after|о|об|близько|до|після)\\s+${HOUR}(?:\\s*[ap]\\.?m)?|(?:1[0-2]|[1-9])\\s+in the (?:morning|afternoon|evening))(?![\\p{L}\\d])`, 'iu')
// words before a tail that make it what the text is about (a table for Friday night, last Friday night), not when
const ITS = /(?<!\p{L})(?:for|last|by|before|until|till|since|from|about|and|or|до|на|з|із|від|після|про|і|й|та|або)\s+$/iu
// after a head: a second time, or a day left out (every morning and evening, every morning except weekends): one reminder isn't it
const MORE = /^[\s,]*(?:and|or|but|not|except|і|й|та|або|крім|окрім)(?!\p{L})/iu
const PHRASE = `(?<![\\p{L}\\d])(?:${PIECE})(?:[\\s,]+(?:${PIECE}))*(?![\\p{L}\\d'’:])`

// a phrase as when.ts reads it: English, digits, am and pm. now: for the day after tomorrow, a day by its name there. guess
// (B37): a part of the day with no hour gets one (PART); its word alone (plan the evening) doesn't: it's no time yet
const PART: [RegExp, string][] = [[/tonight|(?<!mid)night(?!ly)/, '8pm'], [/evening|[уі]?ввечері|увечері|щовечора/, '6pm'], [/afternoon|вдень/, '2pm'], [/morning|зранку|вранці|щоранку/, '9am']]
function english(phrase: string, now: number, guess = false) {
  let s = phrase.toLowerCase().replace(/[’ʼ]/g, "'").replace(/,/g, ' ').replace(/([ap])\.m\b\.?/g, '$1m').replace(/\s*o'?clock/g, '')
  s = s.replace(/через\s+пів\s?години|in half an hour/g, 'in 30 minutes').replace(/через\s+(?=годину|хвилину|день|тиждень)/g, 'in 1 ').replace(/через/g, 'in')
  // two of them (about last night … tomorrow morning): the one said last
  const part = guess && !/^(?:morning|afternoon|evening|night)$/.test(s.trim()) ? PART.map(([re, at]) => ({ at, i: [...s.matchAll(new RegExp(re, 'g'))].at(-1)?.index ?? -1 })).filter(x => x.i >= 0).sort((a, b) => b.i - a.i)[0]?.at : undefined
  s = s.replace(/\b(every|each) (?=morning|afternoon|evening|night)/g, 'every day ').replace(/щоранку/g, 'every day вранці').replace(/щовечора/g, 'every day ввечері').replace(new RegExp(`що(?=${DAYS.map(d => d[0]).join('|')})`, 'gu'), 'every ')
  s = s.replace(/(?:о\s+)?(?:опівдні|півдні)/g, 'at noon').replace(/(?:о\s+)?(?:опівночі|півночі)/g, 'at midnight')
  const after = /післязавтра|(?:the )?day after tomorrow/g
  if (after.test(s)) s = s.trim().replace(after, '') ? s.replace(after, new Date(new Date(now).setDate(new Date(now).getDate() + 2)).toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase()) : 'in 2 days'
  s = s.replace(/щодня|кожн(?:ого|ий) (?:дня|день)/g, 'every day').replace(/кожн(?:ого|ий|ої)/g, 'every')
  for (const [re, en] of DAYS) s = s.replace(new RegExp(`(?:(?<!\\p{L})(?:в|у|на)\\s+)?${re}`, 'gu'), en)
  s = s.replace(/завтра/g, 'tomorrow').replace(/сьогодні/g, 'today').replace(/годині/g, '').replace(/(?<=\d\s*|\p{L}\s)(?:хвилин[уи]?|хв)(?!\p{L})/gu, 'minutes').replace(/(?<=\d\s*|\p{L}\s)(?:годин[уи]?|год)(?!\p{L})/gu, 'hours')
  s = s.replace(/(?<!\p{L})(?:дн[ів]+|день)(?!\p{L})/gu, 'days').replace(/тиждень|тижн[іяв]+/g, 'weeks').replace(new RegExp(`(?<!\\p{L})(?:о|об|в|у|на)\\s+(?=${HOUR})`, 'gu'), 'at ')
  s = s.replace(/(?<=in \d+|in [\p{L}']+) дня/gu, ' days')
  s = s.replace(/[\p{L}']+/gu, w => (w in NUM ? String(NUM[w]) : w)).replace(/\bby\b/g, 'at').replace(/(\d)\.(\d\d)/g, '$1:$2')
  s = s.replace(/(?<!at |\d|:)(\d{1,2}) (?=in the (?:morning|afternoon|evening))/, 'at $1 ')
  const pm = /tonight|afternoon|evening|(?<!mid)night(?!ly)|дня|вдень|вечор|ввечері|увечері/.test(s)
  const am = /morning|ранку|вранці/.test(s)
  const midnight = /tonight|(?<!mid)night(?!ly)/.test(s) && !/tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day/.test(s) // 12 tonight, every night at 12: never noon
  s = s.replace(/tonight/g, 'today').replace(/(?:in the |this |at )?(?:morning|afternoon|evening|(?<!mid)night)\b|зранку|ранку|вранці|дня|вдень|в?вечор[аі]|[уі]?ввечері|увечері/g, ' ')
  if (am || pm) s = s.replace(/(at \d{1,2}(?::\d\d)?|(?<!\d)\d{1,2}:\d\d)(?!\d|:|\s*[ap]m)/, (t, h: string) => (+/\d+/.exec(h)![0] > 12 ? t : `${h}${pm && !(midnight && /\b12\b/.test(h.split(':')[0])) ? 'pm' : 'am'}`))
  if (part && !/\d|noon|midnight|hourly/.test(s)) s += ` ${part}`
  return s.replace(/\s+/g, ' ').trim()
}
type When = { at: number; every?: string }
// guessed for today and past already (tonight, said at 22:00): not known, so it asks, never tomorrow's
const TODAY = /\b(?:tonight|today|this (?:morning|afternoon|evening|night))\b|сьогодні/i
const read = (phrase: string, now: number, guess = false): When | undefined =>
  (r => ('error' in r || (guess && TODAY.test(phrase) && new Date(r.at).toDateString() !== new Date(now).toDateString()) ? undefined : r))(whenOf(english(phrase, now, guess), now))

export type RemindCall = { method: 'reminderAdd'; params: { text: string; at: number; every?: string }; to: string }
export type RemindAsk = { ask: string; text: string; when: string } // when: what was said of it (tomorrow), before the time
const callOf = (text: string, w: When): RemindCall => ({ method: 'reminderAdd', params: { text, at: w.at, ...(w.every && { every: w.every }) }, to: `a reminder ${w.every ?? stamp('{{ddd D MMM}}, {{HH:mm}}', w.at)}` })
export function remindCall(words: string, now = Date.now()): RemindCall | RemindAsk | undefined {
  const said = words.replace(/[’ʼ]/g, "'")
  const m = START.exec(said)
  if (!m) return
  const rest = said.slice(m[0].length).trim().replace(/[.!?…]+$/, '').replace(/[\s,]+(?:please|thanks|будь ласка)$/iu, '')
  const all = [...rest.matchAll(new RegExp(PHRASE, 'giu'))].map(x => ({ i: x.index, end: x.index + x[0].length, s: x[0] }))
  const head = all[0]?.i === 0 ? all[0] : undefined
  const last = all.at(-1)
  const tail = last !== head && last?.end === rest.length ? last : undefined // one inside is a word of it: the 5pm meeting
  const without = (...cut: (typeof all)[number][]) =>
    cut.toSorted((a, b) => b.i - a.i).reduce((t, c) => `${t.slice(0, c.i)} ${t.slice(c.end)}`, rest).replace(/\s+/g, ' ').replace(/^[\s,:–—-]*(?:(?:to|that|about|про|що|щоб)\s+)?/i, '').replace(/[\s,:–—-]+$/, '')
  // an hour said wins (tomorrow morning … at 10), then a part of the day's own; "remind Ann this evening" is a message, and
  // so is "remind me what we did this morning"
  for (const guess of /^remind$/i.test(m[1]) || QUESTION.test(rest) || HOUR_SAID.test(rest) ? [false] : [false, true])
    for (const c of [head && [head], head && tail && [head, tail], tail && [tail]]) {
      if (guess && ((tail && c?.includes(tail) && ITS.test(rest.slice(0, tail.i))) || (head && c?.includes(head) && MORE.test(rest.slice(head.end))))) continue
      const w = c && read(c.map(x => x.s).join(' '), now, guess)
      const text = w && without(...c)
      if (w && text) return callOf(text, w)
    }
  if (/^(?:remind|reminder)$/i.test(m[1]) || QUESTION.test(rest)) return
  const day = head ?? tail // a day and no time (tomorrow): kept for the answer
  const text = day ? without(day) : without()
  return text ? { ask: `When? “${text.slice(0, 60)}”`, text, when: day?.s ?? '' } : undefined
}
// what's said to When?: a time, or an hour alone, with the day said before it
export function remindWhen(a: RemindAsk, said: string, now = Date.now()): RemindCall | undefined {
  const t = said.trim().replace(/[.!?…]+$/, '').replace(/[’ʼ]/g, "'")
  // a part of the day at its start or its end, as remindCall's: one inside (fix the night mode toggle) is no answer
  const part = [...t.matchAll(new RegExp(PHRASE, 'giu'))].some(x => x.index === 0 || x.index + x[0].length === t.length)
  for (const guess of part && !HOUR_SAID.test(t) ? [false, true] : [false])
    for (const s of [a.when && `${a.when} ${t}`, a.when && `${a.when} at ${t}`, t, `at ${t}`]) {
      const w = s ? read(s, now, guess) : undefined
      if (w) return callOf(a.text, w)
    }
}
