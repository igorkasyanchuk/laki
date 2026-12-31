// U169: a bot's steps in its chat (shared/botSteps.ts): at work, each in order with the active one last; over, one line
// (Worked 4 min · 12 steps · 1 failed) that opens. A step opens to its facts; the work it gave to others stands under it,
// live from the view, and a bot's opens to that bot's own steps. Nothing of a call's arguments or results is drawn
import { lazy, type ReactNode, Suspense, useEffect, useState } from 'react'
import { delegateLine, failedWords, groupWork, MARKS, STEP_DEPTH, stepMark, stepRows, stepSays, type StepTo, stepWords, WHY_SAYS } from '../../shared/botSteps'
import type { AiMsg, View } from '../../shared/types'
import { Made } from './Ai'
import { api, openExternal } from './api'
import { wsLink } from './links'
import { workWords } from './readerTurns'
import { clock } from './text'
import { Elapsed, Icon } from './ui'

const SHOWN = 200 // rows drawn at once: Show earlier has the rest
const took = (ms: number, s = Math.round(ms / 1000)) => (s < 1 ? '' : s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m` : `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`)
export const stepActive = (list: AiMsg[]) => list.some(m => stepMark(m) === 'active')

const Mark = ({ is }: { is: keyof typeof MARKS }) => (
  <span className="step-mark" data-is={is}>
    {is === 'active' ? <i className="btn-spin" aria-hidden /> : <span aria-hidden>{MARKS[is][0]}</span>}
    {MARKS[is][1] && <span className="num-sr">{MARKS[is][1]}: </span>}
  </span>
)

const PhoneSentCard = lazy(() => import('./PhoneSentCard'))
export function BotSteps({ list, live, view, path, chat = '' }: { list: AiMsg[]; live?: boolean; view: View; path: string[] /* the bots whose steps these are under, this one last */; chat?: string }) {
  const [open, setOpen] = useState(!!live)
  const [all, setAll] = useState(false)
  useEffect(() => setOpen(!!live), [live]) // over: folded to its line; at work again (a turn that goes on): shown
  // U304: ⌘F's words in a step folded away (none is drawn): shown
  useEffect(() => {
    const f = (e: Event) => (w => list.some(m => [stepWords(m, view), stepSays(m.step) ?? '', ...stepRows(m, view)].some(x => String(x).toLowerCase().includes(w))) && (setOpen(true), setAll(true)))((e as CustomEvent<string>).detail)
    window.addEventListener('laki-unfold', f)
    return () => window.removeEventListener('laki-unfold', f)
  }, [list, view])
  const work = groupWork(list)
  const more = all ? 0 : Math.max(0, list.length - SHOWN)
  const on = list.flatMap(m => m.step?.to ?? []).filter(d => delegateLine(d, view).state === 'work').length
  return (
    <>
      <details className={`bot-steps ${live ? 'live' : ''}`} open={open} onToggle={e => e.target === e.currentTarget && setOpen(e.currentTarget.open)}>
        <summary>
          <span>
            {live ? `At work · ${work.steps} ${work.steps === 1 ? 'step' : 'steps'}` : workWords(work)}
            {work.failed > 0 && <b className="step-failed">{failedWords(work.failed)}</b>}
            {on > 0 && !open && ` · ${on} still at work`}
          </span>
          <Icon name="chevronRight" size={10} />
        </summary>
        {open && (
          <>
            {more > 0 && (
              <button type="button" className="link small" onClick={() => setAll(true)}>
                Show {more} earlier
              </button>
            )}
            <ul role="list" className="step-list">
              {list.slice(more).map((m, i) => (
                <Step key={`${m.at}:${m.step?.call ?? i}`} m={m} view={view} path={path} />
              ))}
            </ul>
          </>
        )}
      </details>
      {!live && <Made list={list} />}
      {list.some(m => m.sent) && (
        <Suspense fallback={null}>
          {list.flatMap(m => m.sent ?? []).map((s, i) => (
            <PhoneSentCard key={i} s={s} chat={chat} />
          ))}
        </Suspense>
      )}
    </>
  )
}

function Step({ m, view, path }: { m: AiMsg; view: View; path: string[] }) {
  const is = stepMark(m)
  const rows = is === 'active' ? [] : stepRows(m, view)
  const says = stepSays(m.step)
  const ms = m.step?.end ? m.step.end - m.at : 0
  const row: ReactNode = (
    <>
      <Mark is={is} />
      <span className="step-words">
        {stepWords(m, view)}
        {is === 'failed' && <b className="step-failed"> · {says}{m.step!.why && `: ${WHY_SAYS[m.step!.why]}`}</b>}
        {is !== 'failed' && says && <span className="muted"> · {says}</span>}
        {is === 'active' && <span className="muted"> · since {clock(m.at)}</span>}
      </span>
      <span className="step-took muted small">{is === 'active' ? <span aria-hidden><Elapsed since={m.at} /></span> : took(ms)}</span>
    </>
  )
  return (
    <li data-step={is}>
      {rows.length ? (
        <details className="step">
          <summary>{row}</summary>
          <ul role="list" className="step-facts small muted">{rows.map(r => <li key={r}>{r}</li>)}</ul>
        </details>
      ) : (
        <div className="step">{row}</div>
      )}
      {!!m.step?.to?.length && (
        <ul role="list" className="step-to">
          {m.step.to.map((d, i) => <Delegate key={i} d={d} view={view} path={path} />)}
        </ul>
      )}
    </li>
  )
}

// who it gave the work to: how it stands, its numbers, and a click to it; a bot's opens to its own steps of that message
function Delegate({ d, view, path }: { d: StepTo; view: View; path: string[] }) {
  const l = delegateLine(d, view, path.at(-1))
  const [open, setOpen] = useState(false)
  const nest = d.bot && !path.includes(d.bot) && path.length < STEP_DEPTH && view.bots?.some(b => b.id === d.bot) ? d.bot : undefined
  const row = (
    <>
      <span className="step-words">
        <b>{l.name}</b>
        <span className={l.state === 'failed' ? 'step-failed' : l.state === 'asks' ? 'step-asks' : 'muted'}> · {l.says}</span>
        {l.more.length > 0 && <span className="muted"> · {l.more.join(' · ')}</span>}
      </span>
      <span className="step-took muted small">{l.live ? <span aria-hidden><Elapsed since={l.live} /></span> : l.took ? took(l.took) : ''}</span>
    </>
  )
  return (
    <li data-to={l.state}>
      {nest ? (
        <details className="step" onToggle={e => e.target === e.currentTarget && setOpen(e.currentTarget.open)}>
          <summary>{row}</summary>
          {open && <Nested bot={nest} d={d} view={view} path={[...path, nest]} />}
        </details>
      ) : (
        <div className="step">{row}</div>
      )}
      {l.ws && (
        <button type="button" className="link small" aria-label={`Open ${l.name}`} onClick={() => openExternal(wsLink(l.ws!, l.tab))}>
          Open
        </button>
      )}
    </li>
  )
}

// another bot's steps from the message on till its end. ponytail: its main chat read as it opens and as its state changes,
// not followed line by line
function Nested({ bot, d, view, path }: { bot: string; d: StepTo; view: View; path: string[] }) {
  const [chat, setChat] = useState<AiMsg[]>()
  const [err, setErr] = useState('')
  const b = view.bots?.find(x => x.id === bot)
  const key = `${b?.state} ${b?.doing?.last?.[0]?.end ?? ''}`
  useEffect(() => {
    let on = true
    api.call<{ chat: AiMsg[] }>('aiState', { chat: `bot:${bot}` }).then(r => on && (setChat(r.chat), setErr('')), (e: Error) => on && setErr(e.message))
    return () => void (on = false)
  }, [bot, key])
  const its = (chat ?? []).filter(m => m.role === 'tool' && m.at >= d.at - 2000 && m.at <= (d.out?.at ?? Infinity)).slice(-SHOWN)
  if (err) return <p className="small muted" role="alert">Its steps can’t be read: {err}</p>
  if (!chat) return <p className="small muted">Loading…</p>
  if (!its.length) return <p className="small muted">No steps of its own</p>
  return (
    <ul role="list" className="step-list">
      {its.map((m, i) => <Step key={`${m.at}:${m.step?.call ?? i}`} m={m} view={view} path={path} />)}
    </ul>
  )
}
