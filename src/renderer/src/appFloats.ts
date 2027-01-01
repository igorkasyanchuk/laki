// The floating bubbles and the island's cards (E3, out of App.tsx): what main shows while Laki isn't in front
import { type MutableRefObject, useEffect, useMemo, useRef, useState } from 'react'
import { aiOn, botsOn, earconsOn, liveEngineOf, liveOn, type Project, type TabView, type View, voiceRecords, type WorkspaceView } from '../../shared/types'
import { hasCap } from '../../shared/caps'
import { emojiOf } from '../../shared/icons'
import { atWorkOf, capFloats, extraName, floatChip, flowChip } from '../../shared/island'
import { botWaits, flowWaits, popupWaits } from '../../shared/nextStep'
import { agentShown, peekOf, plainCards, type TurnThought, turnThought } from '../../shared/tray'
import { planPair } from '../../shared/todos'
import { api } from './api'
import { bridge } from './api'
import { wsName } from './appCtx'
import { hc } from './clock'
import { ciText, prState, REVIEW } from './Info'
import { isStale, prNo, STALE_AFTER } from './text'
import { css } from './themes'
import { TAB_COLORS } from './ui'

// B39: the bots a name said first may name: the ones on
export const talkBots = (v: View | null) => (v && botsOn(v.settings) ? v.bots?.filter(b => !b.off).map(b => ({ id: b.id, name: b.name })) : undefined)

export function useFloats(o: { view: View | null; live: WorkspaceView[]; tabsByWs: Map<string, TabView[]>; tabById: Map<string, TabView>; projOf: (w?: { project: string } | null) => Project | undefined; peekHidden: (project: string) => boolean; active: MutableRefObject<Record<string, number>>; waits: MutableRefObject<Map<string, string>>; turnAt: MutableRefObject<Record<string, number>>; tint: (w: WorkspaceView) => string | undefined; theme: string }) {
  const { view, live, tabsByWs, tabById, projOf, peekHidden, active, waits, turnAt, tint, theme } = o
  // the floating bubbles (Settings › Appearance; main shows them while Laki isn't in front): each workspace whose agent
  // works or waits, the waiting ones first, with what it asked or last said, then the recent ones, in the theme's colors
  const fs = view?.settings
  // a bubble's card says what the sidebar's hover card does: the branch, the agents, the PR, the diff, the ports
  const projWords = (w: WorkspaceView) => (p => (p ? `${emojiOf(p.icon) ? `${emojiOf(p.icon)} ` : ''}${p.name}` : ''))(projOf(w)) // a card's project: its emoji too (ponytail: an icon by name isn't drawn there)
  const floatMore = (w: WorkspaceView) => {
    const pr = w.pr
    return {
      ...((c => c && { chip: c })(floatChip(w.stat, (tabsByWs.get(w.id) ?? []).reduce((n, t) => n + (t.kind === 'agent' ? (t.usage?.cost ?? 0) : 0), 0)))), // Recording mode: a private one's out of the view (veiled), its chip too
      branch: `${w.branch || w.path.split('/').pop()} · $PORT ${w.port}`,
      agents: (tabsByWs.get(w.id) ?? []).filter(t => t.kind === 'agent').map(t => `${t.name}${t.progress ? ` ${t.progress.pct}%` : ''}`).join(' · '),
      pr: pr && { state: prState(pr), text: `${prNo(pr)} ${pr.title}`, meta: [pr.author && !pr.mine && `by ${pr.author}`, (pr.list?.length || pr.checks) && ciText(pr), pr.review && REVIEW[pr.review], pr.conflict && pr.state === 'OPEN' && 'conflicts'].filter(Boolean).join(' · ') },
      lines: [
        w.stat && (w.stat.add > 0 || w.stat.del > 0 || w.stat.dirty > 0) && `+${w.stat.add} −${w.stat.del} in ${w.stat.files} ${w.stat.files === 1 ? 'file' : 'files'}${w.stat.dirty ? `, ${w.stat.dirty} not committed` : ''}`,
        w.ports.length > 0 && `listening on ${w.ports.map(p => `:${p}`).join(' ')}`,
      ].filter((x): x is string => !!x),
    }
  }
  // the island's cards (floaterAt notch) and the reply window: the agent, since when it needs you, its menu, its last
  // answer and how long its turn took (runs: each tab's last turn start, as the view gave it while it ran)
  for (const t of view?.tabs ?? []) if (t.runAt) turnAt.current[t.id] = t.runAt
  // B18: a claude turn's thinking, read once its turn ends, on this Mac's window alone (its bubbles), while Settings ›
  // Show thinking is on: never the view, a push or the menu bar
  const thinkOn = !!bridge && fs?.thinking !== false
  const [thoughts, setThoughts] = useState<Record<string, TurnThought & { at: number }>>({})
  const asked = useRef(new Map<string, string>())
  useEffect(() => {
    if (!thinkOn) return
    for (const t of view?.tabs ?? []) {
      if (t.kind !== 'agent' || t.preset !== 'claude' || t.status !== 'idle' || !t.last || !t.runAt || asked.current.get(t.id) === `${t.runAt}:${t.last.length}`) continue // its last answer grown: read again
      const at = t.runAt
      asked.current.set(t.id, `${at}:${t.last.length}`)
      void api.call<{ said?: { who: string; text: string; took?: number }[] }>('chatRead', { tab: t.id, think: true, n: 60 }).then(
        r => (x => x && setThoughts(o => ({ ...o, [t.id]: { ...x, at } })))(turnThought(r.said ?? [])),
        (e: Error) => console.debug(`the bubble's thinking for ${t.id}: ${e.message}`), // a bubble without its chip: nothing to tell
      )
    }
  }, [view?.tabs, thinkOn])
  // B15, X41: a working one's phase, and its workflow's next ask, answerable now
  const phaseNext = (t: TabView) => (t.status !== 'running' ? {} : { ...(t.phase && { phase: t.phase }), ...((f => f?.next && { next: { run: f.id, ...f.next } })(view?.flows?.find(f => f.wait?.kind === 'agent' && f.wait.tab === t.id))) })
  const thoughtOf = (t: TabView) => (x => (thinkOn && x && x.at === t.runAt && t.status === 'idle' ? { thought: { s: x.s, text: x.text } } : {}))(thoughts[t.id])
  const islandOf = (t: TabView) => ({ ...(t.done && (p => p && { peek: p })(peekOf(t.last, t.changes, peekHidden(view?.workspaces.find(w => w.id === t.workspace)?.project ?? ''), plainCards(view?.settings)))), agent: t.preset ?? t.name, at: t.needAt, ...(t.status === 'waiting' && t.ask && { ask: t.ask }), ...(t.last && { answer: t.last.slice(0, 2000) }), ...(t.done && t.needAt && turnAt.current[t.id] && { took: t.needAt - turnAt.current[t.id] }), ...thoughtOf(t) })
  const talkOn = fs?.talkOn === true && fs?.voice?.on !== false && (voiceRecords(fs?.voice) || fs?.voice?.talkEngine === 'mac') // Q2: the talk key: its pill needs the cloud engine, or this Mac's (Laki Speech)
  // Settings' Recent sessions too: the workspaces whose agent worked last, one bubble each, after the ones at work
  // (finished ones you haven't seen first, then by when; one idle longer than floaterRecentHours drops out)
  const recentN = Math.min(5, Math.max(0, Math.floor(fs?.floaterRecent ?? 3)))
  const recentFor = (fs?.floaterRecentHours ?? 4) * 3600e3
  const staleMin = fs?.staleAfter ?? STALE_AFTER // a finish this many minutes old is stale (isStale): Needs you's Earlier, ⌘J and the bubbles last
  const [minTick, minute] = useState(0)
  useEffect(() => {
    if ((!recentN || !recentFor) && !(staleMin > 0)) return
    const t = setInterval(() => minute(n => n + 1), 60e3) // recent ones age out, and finishes go stale, without a state change (hidden too: the bubbles are their own windows)
    return () => clearInterval(t)
  }, [recentN, recentFor, staleMin])
  const doneAlert = fs?.floaterDone !== false
  const floatColors = useMemo(() => Object.fromEntries(([['bg', '--panel'], ['fg', '--fg'], ['muted', '--muted'], ['line', '--line'], ['running', '--running'], ['waiting', '--waiting'], ['done', '--done'], ['error', '--error'], ['accent', '--accent'], ['font', '--ui-font'], ...TAB_COLORS.map(c => [`tc${c}`, `--tc-${c}`])] as const).map(([k, v]) => [k, css(v)])), [theme]) // as painted just above
  const { floats, floatOpts, floatKey } = useMemo(() => {
    const asks = view ? popupWaits(view) : []
    const atWork = fs?.floater === false && !talkOn ? [] : live.flatMap(w => {
      const ag = (tabsByWs.get(w.id) ?? []).filter(t => agentShown(w, t)) // B28: a muted one: none
      return atWorkOf(ag).map(({ t, extra }) => {
        const last = (t.status === 'waiting' ? waits.current.get(t.id) || t.ask?.options.map(o => o.label).join(' / ') : t.last && `Its last turn: ${t.last}`) // working: what it said the turn before
        const p = !extra && asks.find(x => x.tab && ag.some(y => y.id === x.tab)) // B16: a window of its agent's that waits: a chip under its circle
        return { tab: t.id, ws: w.id, who: t.name, ...(p && { popup: { id: p.id, title: p.title, ...(p.choices && { choices: p.choices }), ...(p.compare && { compare: true }), ...(p.pick && { pick: p.pick }) } }), name: extra ? extraName(wsName(w), t.name) : wsName(w), ...(extra && { extra }), project: projWords(w), pid: w.project, ...(t.alias && { alias: t.alias }), status: t.status as 'running' | 'waiting' | 'idle' | 'done', ...phaseNext(t), color: tint(w), last: last?.replace(/\s+/g, ' ').trim().slice(0, 300), ...(t.status === 'waiting' && (t.secret || t.planAsk) && { held: true }), ...(t.status === 'waiting' && t.ask?.tool && { perm: { tool: t.ask.tool, what: t.ask.what ?? '' } }), ...(t.status === 'running' && t.runAt && t.usual && { started: t.runAt, usual: t.usual * 1000 }) /* its bubble's ring (floater.ts) */, ...(planPair(t.plan) && { plan: planPair(t.plan) }) /* its plan's ring, over that one */, ...islandOf(t), ...floatMore(w) }
      })
    }).sort((a, b) => Number(b.status === 'waiting') - Number(a.status === 'waiting'))
    const workingWs = new Set(atWork.map(f => tabById.get(f.tab)?.workspace).filter(Boolean))
    const freshDone = (t: TabView) => t.done && !isStale(t, staleMin)
    const recent = (!recentN && !doneAlert) || (fs?.floater === false && !talkOn) ? [] : live
      .filter(w => !workingWs.has(w.id))
      .flatMap(w => {
        const t = (tabsByWs.get(w.id) ?? []).filter(t => agentShown(w, t) && t.status !== 'exited' && active.current[t.id]).sort((a, b) => active.current[b.id] - active.current[a.id])[0]
        return t && (!recentFor || (doneAlert && freshDone(t)) || Date.now() - active.current[t.id] < recentFor) ? [{ t, w, at: active.current[t.id] }] : []
      })
      .sort((a, b) => Number(freshDone(b.t)) - Number(freshDone(a.t)) || b.at - a.at)
      .filter((x, i) => i < recentN || (doneAlert && freshDone(x.t)))
      .map(({ t, w }) => ({ tab: t.id, name: wsName(w), project: projWords(w), pid: w.project, ...(t.alias && { alias: t.alias }), status: (freshDone(t) ? 'done' : 'idle') as 'idle' | 'done', color: tint(w), last: t.last && `Its last answer: ${t.last.replace(/\s+/g, ' ').trim().slice(0, 300)}`, ...(t.done && { unseen: true }), ...islandOf(t), ...floatMore(w) }))
    const max = Math.max(1, fs?.floaterMax ?? 12)
    const pool = capFloats([...atWork, ...recent], max)
    // B38: a bot that asks: a circle after the agents that do (edge only: the island's cards answer agents). ponytail: its icon, not its face
    const bots = !view || fs?.floater === false || fs?.floaterAt === 'notch' ? [] : botWaits(view).map(b => ({ tab: b.tab, name: b.name, project: 'Bot', status: 'waiting' as const, at: b.at, last: b.text || 'asks you', ...((i => i && { face: i })(emojiOf(b.icon))) }))
    const nAsk = atWork.filter(f => f.status === 'waiting').length
    const floats = fs?.floater === false ? [] : bots.length ? capFloats([...atWork.slice(0, nAsk), ...bots, ...atWork.slice(nAsk), ...recent], max) : pool // the talk pill's are the same, with the bubbles off too
    const quietNow = (view?.dnd?.until ?? 0) > Date.now()
    const optsBase = { style: fs?.floaterStyle ?? 'gradient', cards: fs?.floaterCards !== false, add: fs?.floater !== false && fs?.floaterNew !== false,
      menu: fs?.floaterMenu === 'card' ? 'card' : 'stack', voiceTo: fs?.floaterVoiceTo === 'new' ? 'new' : 'pick', doneAlert, ai: aiOn(fs), ...(fs?.motion === 'none' && { still: true }), ...(voiceRecords(fs?.voice) && { cloudVoice: true }), ...(talkOn && liveOn(fs?.voice, false) && liveEngineOf(fs?.voice) === 'cloud' && { talkLive: { ...(fs?.voice?.maxUtteranceUsd !== undefined && { cap: fs.voice.maxUtteranceUsd }) } }),
      ...(aiOn(fs) && fs?.ai?.show !== false && { aiShow: true }), ...(aiOn(fs) && hasCap(view, 'ask.explain') && { explain: true }), ...((c => c && { flow: c })(flowChip(view?.flows, view ? flowWaits(view) : []))), at: fs?.floaterAt === 'notch' ? 'notch' : 'edge', ...(fs?.floaterFollow === true && { follow: true }), ...(fs?.islandOn && { islandOn: fs.islandOn }), ...(typeof fs?.notchWidth === 'number' && { notchWidth: fs.notchWidth }), ...(fs?.hideFloats === true && { hide: true }), ...(fs?.autoRecording === true && { autoRec: true }), ...(fs?.broadcast === true && { bc: true }), ...((c => c && { cycle: c })(hc().hourCycle)) /* the cards' times (ask.ts) */,
      ...(talkOn && fs?.talkTo === 'ai' && aiOn(fs) && { talkAi: true }),
      ...(talkOn && fs?.voice?.selection === true && { selection: true }), ...(talkOn && fs?.voice?.talkEngine === 'mac' && { speech: fs.voice.locale || 'en-US' }),
      ...(talkOn && fs?.voice?.answers === false && { noAnswers: true }), ...(talkOn && fs?.talkConvo === true && !fs?.recording && !quietNow && { talkConvo: true }) /* Q14: never in Quiet or Recording mode */, ...(talkOn && fs?.talkCards === true && { talkCards: true }), ...(talkOn && earconsOn(fs, quietNow) && { earcons: true }),
      ...(talkOn && fs?.talkHold === 'rightOption' && !fs?.recording && !quietNow && { hold: true }) /* Q15: never in Quiet or Recording mode */,
      ...(talkOn && aiOn(fs) && fs?.voice?.speak === 'short' && !fs?.recording && !quietNow && { speak: true }) /* never in Quiet or Recording mode */,
      ...(fs?.voice?.route !== false && { route: { projects: (view?.projects ?? []).filter(p => !p.kind).map(p => ({ id: p.id, name: p.name })), bots: talkBots(view),
      note: fs?.voice?.routeNote !== false, todo: fs?.voice?.routeTodo !== false, aiWord: fs?.voice?.aiWord, fixes: fs?.voice?.fixes } }) } // Q5: Route by first words' names
    // B23: every window that waits for the pill's spoken pick, bubble or not (Needs you's list), newest first
    const popups = asks.filter(p => p.choices?.length || p.pick).sort((a, b) => b.at - a.at).slice(0, 12).map(p => ({ id: p.id, title: p.title, ...(p.choices && { choices: p.choices }), ...(p.compare && { compare: true }), ...(p.pick && { pick: p.pick }) }))
    const floatOpts = talkOn ? { ...optsBase, talk: pool, ...(popups.length && { popups }) } : optsBase
    return { floats, floatOpts, floatKey: JSON.stringify([pool, bots, fs?.floater === false, floatColors, optsBase, talkOn, talkOn && popups]) } // B23: a window's coming or going is sent too
  }, [view, live, tabsByWs, tabById, floatColors, minTick])
  const asking = view?.tabs.filter(t => t.status === 'waiting').map(t => t.id).join(' ') // none: not connected, nothing known
  useEffect(() => void (asking !== undefined && bridge?.asking?.(asking ? asking.split(' ') : [])), [asking]) // asks on screen: an answered one's card goes
  // U176: a finish you've looked at: its notification goes too
  const fresh = view?.tabs.filter(t => t.done).map(t => t.id).join(' ')
  const freshWas = useRef('')
  useEffect(() => {
    if (fresh === undefined) return
    const seen = freshWas.current.split(' ').filter(t => t && !fresh.split(' ').includes(t))
    freshWas.current = fresh
    if (seen.length) bridge?.asking?.(undefined, seen)
  }, [fresh])
  useEffect(() => {
    bridge?.floats?.(floats, floatColors, floatOpts)
    const keep = new Set(view?.tabs.map(t => t.id))
    for (const id of Object.keys(active.current)) if (view && !keep.has(id)) delete active.current[id] // closed tabs go
    try {
      localStorage.setItem('laki.active', JSON.stringify(active.current))
    } catch {}
  }, [floatKey])
  return { projWords, talkOn, staleMin }
}
