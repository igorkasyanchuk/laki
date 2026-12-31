// Calendar (settings.calendar, on unless false; the rail's Calendar, ⌘K): a week or a month of what's coming and what was:
// scheduled tasks at their times (shared/when.ts' rules), their runs, and reminders (the daemon's, state.reminders: from
// here, Laki AI, an agent's laki_reminder or `laki remind`). A click on a day adds a reminder then; each one ticks done,
// opens its workspace or goes. App.tsx passes a CalendarApi.
import { type FormEvent, type HTMLAttributes, useEffect, useMemo, useRef, useState } from 'react'
import type { Reminder, Schedule, ScheduleRun } from '../../shared/types'
import { describe, minutesOn, movedTo, parseWhen, type Rule, stamp, whenOf } from '../../shared/when'
import { Modal } from './panels'
import { Icon, IconButton, type IconName, load, keep, Page, act, useLift, Seg } from './ui'
import { runIcon, runLine } from './runs'
import './calendar.css'
import { dayClock, clock, weekStart } from './text'

export type CalendarApi = {
  add(r: { at: number; every?: string; text: string; ws?: string; important?: boolean }): Promise<unknown>
  set(r: { id: string; done?: boolean; at?: number; every?: string; text?: string; ws?: string; important?: boolean }): Promise<unknown>
  say(text: string, undo?: () => void): void
  rm(id: string): Promise<unknown>
  openWs(ws: string): void
  openSchedules(): void
}
type Item = { key: string; at: number; kind: 'task' | 'run' | 'reminder'; text: string; tip?: string; ok?: boolean; icon?: IconName; r?: Reminder; ws?: string; untimed?: boolean; skipped?: boolean } // skipped: a task's run it won't do (Skip next run); icon: a run's end (T1); untimed (T9): a task after another, on that one's day

const DAY = 86400000
const MANY = 4 // a task with more times a day than this is one line for the day (every 30 minutes…)
const dayOf = (t: number) => new Date(new Date(t).getFullYear(), new Date(t).getMonth(), new Date(t).getDate()).getTime()
const addDays = (t: number, n: number) => new Date(new Date(t).getFullYear(), new Date(t).getMonth(), new Date(t).getDate() + n).getTime()
const weekOf = (t: number) => addDays(dayOf(t), -((new Date(t).getDay() - weekStart() + 7) % 7)) // weeks start on the Mac's first weekday (clock.ts; unknown: Monday)
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const count = (l: Item[], k: Item['kind'], word: string) => (n => (n ? `${n} ${word}${n > 1 ? 's' : ''}` : ''))(l.filter(i => i.kind === k).length)
const full = (t: number) => dayClock(t)
// <input type="datetime-local">'s value, in the Mac's time zone; with a space, the words parseAt reads (2026-10-20 14:30)
const local = (t: number, sep = 'T') => {
  const d = new Date(t)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}${sep}${p(d.getHours())}:${p(d.getMinutes())}`
}
const WHEN_EXAMPLES = ['in 30m', 'tomorrow at 9am', 'fri at 5pm', 'every weekday at 9:30', 'mondays at 10am']

// a task's times between from and to (ms): each of its rule's, or one line a day for a busy one; once: its next run only
export function occurrences(s: Schedule, from: number, to: number): Item[] {
  if (!s.on) return []
  const name = s.name ? stamp(s.name, s.next ?? from) : s.prompt.trim().split(/\s+/).slice(0, 6).join(' ')
  const tip = `${name} · ${describe(s.rule)}`
  if (s.rule.once) return s.next && s.next >= from && s.next < to ? [{ key: `t:${s.id}`, at: s.next, kind: 'task', text: name, tip }] : []
  const out: Item[] = []
  for (const ats of timesOf(s.rule, from, to)) {
    if (ats.length > MANY) out.push({ key: `t:${s.id}:${dayOf(ats[0])}`, at: ats[0], kind: 'task', text: `${name} ×${ats.length}`, tip })
    else for (const at of ats) out.push({ key: `t:${s.id}:${at}`, at, kind: 'task', text: name, ...(s.skip !== undefined && Math.abs(at - s.skip) <= 60e3 ? { tip: `${tip} · skipped`, skipped: true } : { tip }) })
  }
  return out
}
// T9: a task after another: on each day its chain's first task (one at times) runs, after it, with no time of its own
export function afterOccurrences(s: Schedule, all: Schedule[], from: number, to: number): Item[] {
  if (!s.on || !s.after) return []
  let root: Schedule | undefined = s
  for (let n = 0; root?.after && n < 6; n++) root = all.find(x => x.id === root!.after!.task && x.on && !x.archived)
  if (!root || root.after || root.trigger) return [] // off, gone, or on an event: no day to show
  const name = s.name || s.prompt.trim().split(/\s+/).slice(0, 6).join(' ')
  const p = all.find(x => x.id === s.after!.task)
  const tip = `${name} · after ${p?.name || p?.prompt.trim().split(/\s+/).slice(0, 6).join(' ')} (${s.after.when === 'any' ? 'however it ends' : 'done'})`
  const days = new Set<number>()
  return occurrences(root, from, to).filter(x => !days.has(dayOf(x.at)) && days.add(dayOf(x.at))).map(x => ({ key: `a:${s.id}:${dayOf(x.at)}`, at: x.at + 1, kind: 'task' as const, text: name, tip, untimed: true }))
}
// a rule's times between from and to, a list per day that has any
const timesOf = (rule: Rule, from: number, to: number) => {
  const out: number[][] = []
  for (let d = dayOf(from); d < to; d = addDays(d, 1)) {
    const mins = minutesOn(rule, d) // a time two parts share: once; a cron rule's days as cron has them
    const ats = mins.map(m => new Date(new Date(d).getFullYear(), new Date(d).getMonth(), new Date(d).getDate(), Math.floor(m / 60), m % 60).getTime()).filter(t => t >= from && t < to) // as nextRun: a DST day's clock
    if (ats.length) out.push(ats)
  }
  return out
}
// a reminder's times in sight: its next one, and a repeating one's after it (a line each, or one a day for a busy one:
// times, how many; a tick stops them all)
const remindersAt = (r: Reminder, from: number, to: number): { at: number; n: number }[] => {
  const rule = r.every && !r.done ? parseWhen(r.every) : undefined
  if (!rule || 'error' in rule) return r.at >= from && r.at < to ? [{ at: r.at, n: 1 }] : []
  return timesOf(rule, Math.max(from, r.at), to).flatMap(ats => (ats.length > MANY ? [{ at: ats[0], n: ats.length }] : ats.map(at => ({ at, n: 1 }))))
}

export function CalendarPage({ schedules, runs, reminders, waits = [], workspaces, api, onClose }: { schedules: Schedule[]; runs: ScheduleRun[]; reminders: Reminder[]; waits?: { id: string; name: string; until: number; ws?: string }[]; workspaces: { id: string; name: string }[]; api: CalendarApi; onClose: () => void }) {
  const [mode, setMode] = useState<'week' | 'month'>(() => load('laki.calendar', 'week'))
  const [anchor, setAnchor] = useState(() => Date.now())
  const [form, setForm] = useState<{ at: string; text: string; ws: string; important?: boolean; id?: string; was?: string } | null>(null) // id: one edited (U191), was: its time as the form opened
  const [err, setErr] = useState('')
  const [sel, setSel] = useState<number | null>(null) // a day shown whole on the right (its start, ms)
  const pick = (m: 'week' | 'month') => (setMode(m), keep('laki.calendar', m))
  // the days shown: a week from its first day, or the month's weeks whole (6 rows at most)
  const first = mode === 'week' ? weekOf(anchor) : weekOf(new Date(new Date(anchor).getFullYear(), new Date(anchor).getMonth(), 1).getTime())
  const days = mode === 'week' ? 7 : (() => {
    const last = new Date(new Date(anchor).getFullYear(), new Date(anchor).getMonth() + 1, 0).getTime()
    return Math.round((dayOf(last) - first) / DAY) + 1 + 6 - ((new Date(last).getDay() - weekStart() + 7) % 7) // to its last week's last day (round: a DST day is 23 or 25 hours)
  })()
  const end = addDays(first, days)
  const items = useMemo(() => {
    const all: Item[] = [
      ...schedules.flatMap(s => (s.after ? afterOccurrences(s, schedules, Math.max(first, Date.now()), end) : occurrences(s, Math.max(first, Date.now()), end))), // what's coming; what was is the runs
      ...runs.filter(r => r.at >= first && r.at < end).map(r => ({ key: `r:${r.id}`, at: r.at, kind: 'run' as const, text: r.name, tip: runLine(r), ok: r.ok && r.state !== 'failed', icon: runIcon(r), ws: r.ws })),
      ...waits.filter(w => w.until >= first && w.until < end).map(w => ({ key: `w:${w.id}`, at: w.until, kind: 'task' as const, text: `${w.name} goes on`, tip: 'A workflow run waiting for this time (W9)', ws: w.ws })), // a run waiting more than a day
      ...reminders.flatMap(r => remindersAt(r, first, end).map(x => ({ r, ...x }))).map(({ r, at, n }) => ({ key: `m:${r.id}:${at}`, at, kind: 'reminder' as const, text: n > 1 ? `${r.text} ×${n}` : r.text, tip: [r.every && `repeats: ${r.every} (a tick stops it)`, r.by && `from ${r.by}`, r.ws && workspaces.find(w => w.id === r.ws)?.name].filter(Boolean).join(' · ') || undefined, r, ws: r.ws })),
    ]
    const by = new Map<number, Item[]>()
    for (const i of all.sort((a, b) => a.at - b.at)) by.set(dayOf(i.at), [...(by.get(dayOf(i.at)) ?? []), i])
    return by
  }, [schedules, runs, reminders, waits, workspaces, first, end])
  const move = (n: number) => setAnchor(a => (mode === 'week' ? addDays(a, 7 * n) : new Date(new Date(a).getFullYear(), new Date(a).getMonth() + n, 1).getTime()))
  const today = dayOf(Date.now())
  const title = mode === 'week'
    ? `${new Date(first).toLocaleDateString([], { month: 'short', day: 'numeric' })} – ${new Date(addDays(end, -1)).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}`
    : new Date(anchor).toLocaleDateString([], { month: 'long', year: 'numeric' })
  const newAt = (d: number) => (d === today ? Math.ceil((Date.now() + 1) / 3600000) * 3600000 : new Date(d).setHours(9)) // today: the next hour; another day: 9am (setHours: a DST day's too)
  const when = form ? whenOf(form.at) : undefined // the words read back as they're typed
  const kept = !!form?.id && form.at === form.was // its time left alone, one that has rung too
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!form || !when) return
    if (!form.text.trim()) return setErr('Remind you of what?')
    if (form.id && (kept || !('error' in when))) return void api.set({ id: form.id, text: form.text, ...(form.ws !== (reminders.find(r => r.id === form.id)?.ws ?? '') && { ws: form.ws }) /* as it was: not sent, its workspace may be gone */, important: !!form.important, ...(!kept && !('error' in when) && { at: when.at, ...(when.every && { every: when.every }), done: false /* a new time: it rings then */ }) }).then(() => (setForm(null), setErr('')), e => setErr((e as Error).message))
    if ('error' in when) return setErr(when.error)
    api.add({ at: when.at, ...(when.every && { every: when.every }), text: form.text, ...(form.ws && { ws: form.ws }), ...(form.important && { important: true }) }).then(() => (setForm(null), setErr('')), e => setErr((e as Error).message))
  }
  // U191: a reminder to another day, dragged there or by ⌥← ⌥→: its clock time stays; never done, repeating or to the past
  const lift = useLift()
  const [drag, setDrag] = useState<Reminder | null>(null)
  const moves = (i: Item) => (i.r && !i.r.done && !i.r.every ? i.r : null)
  const focusOn = useRef<string>(undefined) // moved by the keys: its row, drawn anew on its day, has the focus again
  useEffect(() => {
    const el = focusOn.current && document.querySelector<HTMLElement>(`[data-reminder="${focusOn.current}"] .cal-text`)
    if (el && el !== document.activeElement) el.focus()
    focusOn.current = undefined
  }, [reminders])
  const toDay = (r: Reminder, d: number, keys?: boolean) => {
    const at = movedTo(r.at, d)
    if (at === r.at) return
    if (at <= Date.now()) return api.say(`${full(at)} has passed: pick a later day, or click it to change its time`)
    if (keys) focusOn.current = r.id
    api.set({ id: r.id, at }).then(() => api.say(`Moved to ${full(at)}`, () => void api.set({ id: r.id, at: r.at }).catch(e => api.say((e as Error).message))), e => api.say((e as Error).message))
  }
  const edit = (r: Reminder) => (at => (setErr(''), setForm({ id: r.id, was: at, at, text: r.text, ws: r.ws ?? '', ...(r.important && { important: true }) })))(r.every ?? local(r.at, ' '))
  const line = (i: Item) => (
    <div key={i.key} data-reminder={i.r?.id} className={`cal-item ${i.kind} ${i.r?.done ? 'done' : ''} ${i.skipped ? 'skipped' : ''} ${i.kind === 'run' && !i.ok ? 'bad' : ''}`} data-tip={i.r?.every ? `${i.tip}\nIt repeats: click it to change its rule` : i.tip}
      {...(moves(i) && {
        draggable: true,
        onDragStart: e => (lift.onDragStart(e), (e.dataTransfer.effectAllowed = 'move'), e.dataTransfer.setData('text/plain', i.r!.text), setDrag(i.r!)),
        onDragEnd: e => (lift.onDragEnd(e), setDrag(null)),
        onKeyDown: e => e.altKey && !e.metaKey && !e.ctrlKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && (e.preventDefault(), toDay(i.r!, addDays(dayOf(i.r!.at), e.key === 'ArrowLeft' ? -1 : 1), true)),
      } satisfies HTMLAttributes<HTMLDivElement>)}
    >
      {i.kind === 'reminder' ? (
        <button type="button" className="cal-tick" aria-pressed={!!i.r!.done} aria-label={i.r!.done ? 'Not done' : 'Done'} onClick={() => api.set({ id: i.r!.id, done: !i.r!.done }).catch(() => {})}>
          {i.r!.done && <Icon name="check" size={9} />}
        </button>
      ) : (
        <Icon name={i.kind === 'task' ? 'clock' : (i.icon ?? (i.ok ? 'check' : 'x'))} size={11} />
      )}
      <span className="cal-time">{i.untimed ? 'after' : clock(i.at)}</span>
      {i.r?.every && <Icon name="repeat" size={10} />}
      <span className="cal-text" {...act(() => (i.r ? edit(i.r) : i.ws && workspaces.some(w => w.id === i.ws) ? api.openWs(i.ws) : api.openSchedules()))}>{i.text}</span>
      {i.r?.ws && workspaces.some(w => w.id === i.r!.ws) && <IconButton icon="arrowUpRight" title={`Open ${workspaces.find(w => w.id === i.r!.ws)!.name}`} className="cal-rm" onClick={() => api.openWs(i.r!.ws!)} />}
      {i.kind === 'reminder' && <IconButton icon="alertCircle" title={i.r!.important ? 'Important: rings as a card on screen (a click: a notification again)' : 'Make it important: it rings as a card on screen, until you close it'} className={`cal-imp ${i.r!.important ? 'on' : ''}`} onClick={() => api.set({ id: i.r!.id, important: !i.r!.important }).catch(() => {})} />}
      {i.kind === 'reminder' && <IconButton icon="copy" title="Duplicate: a new reminder with its words, its time to change" className="cal-rm" onClick={() => (r => (setErr(''), setForm({ at: r.every ?? local(r.at, ' '), text: r.text, ws: r.ws ?? '', ...(r.important && { important: true }) })))(i.r!)} />}
      {i.kind === 'reminder' && <IconButton icon="x" title="Remove the reminder" className="cal-rm" onClick={() => api.rm(i.r!.id).catch(() => {})} />}
    </div>
  )
  const coming = reminders.filter(r => !r.done && r.at >= Date.now()).length
  const openForm = (d: number) => (setErr(''), setForm({ at: d === today ? 'in 1h' : local(newAt(d), ' '), text: '', ws: '' }))
  const dayList = sel !== null ? (items.get(sel) ?? []) : []
  return (
    <Page title="Calendar" wide esc={false} /* a page to stay on, as the rail's others: Esc never closes it */ onClose={onClose}>
      <div className={`cal ${sel !== null ? 'with-day' : ''}`}>
        <div className="cal-bar">
          <span className="cal-nav">
            <IconButton icon="chevronLeft" title={`The ${mode} before`} onClick={() => move(-1)} />
            <button type="button" className="cal-today" onClick={() => (setAnchor(Date.now()), setSel(today))}>Today</button>
            <IconButton icon="chevronRight" title={`The next ${mode}`} onClick={() => move(1)} />
          </span>
          <h2 className="cal-title">{title}</h2>
          <span className="grow" />
          <Seg className="cal-mode" label="Shown" at={mode} onPick={pick} items={[{ id: 'week', label: 'Week' }, { id: 'month', label: 'Month' }]} />
          <button type="button" className="primary" onClick={() => openForm(sel ?? today)}>
            <Icon name="plus" size={12} /> Reminder
          </button>
        </div>
        <p className="muted small cal-say">
          Scheduled tasks at their times, their runs, and your reminders ({coming} coming). Laki AI and agents add them too
          (<code>laki remind "tomorrow at 9am" …</code>). Click a day to see it whole.
        </p>
        {form && (
          <Modal title={form.id ? 'Edit reminder' : 'New reminder'} onClose={() => (setForm(null), setErr(''))}>
            <form className="cal-form" onSubmit={submit}>
              <label>
                <span>Remind me to</span>
                <input autoFocus placeholder="Check the deploy" value={form.text} onChange={e => setForm({ ...form, text: e.target.value })} />
              </label>
              <label>
                <span>When</span>
                <span className="cal-when">
                  <input placeholder="tomorrow at 9am, every weekday at 9:30" value={form.at} onChange={e => (setErr(''), setForm({ ...form, at: e.target.value }))} />
                  <input type="datetime-local" aria-label="Pick a date" data-tip="Pick a date" value={(t => (t && !('error' in t) && !t.every ? local(t.at) : ''))(when)} onChange={e => e.target.value && setForm({ ...form, at: e.target.value.replace('T', ' ') })} />
                </span>
              </label>
              <span className={`small cal-read ${when && 'error' in when && !kept ? 'bad' : ''}`}>
                {!when || !form.at.trim() || kept ? '' : 'error' in when ? when.error : when.every ? `Repeats: ${when.every} · next ${full(when.at)}` : full(when.at)}
              </span>
              <span className="cal-examples">
                {WHEN_EXAMPLES.map(x => (
                  <button key={x} type="button" className="chip" onClick={() => (setErr(''), setForm({ ...form, at: x }))}>
                    {x}
                  </button>
                ))}
              </span>
              <label>
                <span>About</span>
                <select value={form.ws} onChange={e => setForm({ ...form, ws: e.target.value })} aria-label="About a workspace">
                  <option value="">No workspace</option>
                  {workspaces.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
                </select>
              </label>
              <label className="cal-check" data-tip="As it rings, a card at the bottom right over every app, until you close it">
                <input type="checkbox" checked={!!form.important} onChange={e => setForm({ ...form, important: e.target.checked })} />
                <span>Important: a card on screen</span>
              </label>
              {err && <span className="cal-err">{err}</span>}
              <div className="row">
                <button type="button" onClick={() => (setForm(null), setErr(''))}>Cancel</button>
                <button type="submit" className="primary" disabled={!form.text.trim() || !when || ('error' in when && !kept)}>{form.id ? 'Save' : 'Add reminder'}</button>
              </div>
            </form>
          </Modal>
        )}
        <div className="cal-main">
          <div className={`cal-grid ${mode}`}>
            {Array.from({ length: 7 }, (_, i) => DOW[(weekStart() + i) % 7]).map(d => <div key={d} className="cal-dow">{d}</div>)}
            {Array.from({ length: days }, (_, i) => addDays(first, i)).map(d => {
              const list = items.get(d) ?? []
              const shown = mode === 'month' ? list.slice(0, 3) : list
              const out = mode === 'month' && new Date(d).getMonth() !== new Date(anchor).getMonth()
              return (
                <div key={d} className={`cal-day ${d === today ? 'today' : ''} ${d < today ? 'past' : ''} ${out ? 'out' : ''} ${d === sel ? 'sel' : ''}${drag && d >= today ? ' takes' : ''}`} onDragOver={e => drag && d >= today && (e.preventDefault(), (e.dataTransfer.dropEffect = 'move'))} onDrop={e => drag && (e.preventDefault(), toDay(drag, d), setDrag(null))} {...act(e => !(e.target as Element).closest('button, .cal-text') && setSel(d))}>
                  <button type="button" className="cal-date" data-tip="This day, whole" onClick={() => setSel(d)}>
                    {mode === 'week' && new Date(d).toLocaleDateString([], { weekday: 'short' })} {new Date(d).getDate()}
                  </button>
                  {shown.map(line)}
                  {list.length > shown.length && (
                    <button type="button" className="cal-more" onClick={() => setSel(d)}>
                      +{list.length - shown.length} more
                    </button>
                  )}
                </div>
              )
            })}
          </div>
          {sel !== null && (
            <aside className="cal-side" aria-label="The day">
              <div className="cal-side-head">
                <div>
                  <b>{new Date(sel).toLocaleDateString([], { weekday: 'long' })}</b>
                  <span className="muted small">{new Date(sel).toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' })}</span>
                </div>
                <IconButton icon="x" title="Close the day" onClick={() => setSel(null)} />
              </div>
              <div className="cal-side-sum muted small">
                {dayList.length ? [count(dayList, 'reminder', 'reminder'), count(dayList, 'task', 'scheduled run'), count(dayList, 'run', 'run')].filter(Boolean).join(' · ') : 'Nothing on this day'}
              </div>
              <div className="cal-side-list">{dayList.map(line)}</div>
              <button type="button" onClick={() => openForm(sel)}>
                <Icon name="plus" size={12} /> Remind me this day
              </button>
            </aside>
          )}
        </div>
      </div>
    </Page>
  )
}
