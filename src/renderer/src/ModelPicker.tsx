// U17: one model picker for every place a model is picked (Settings › Agents & profiles and › AI, a bot's and its
// fallbacks', a group's, a workflow's agent step, the Done check's second opinion; the new-workspace page's chip its
// menu): Laki's menu with a filter, Favorites (settings.favModels, favFolded: a row's star), the agent's default, the
// models it says it has (agentModels: each id, its name and line, a pill: MODEL_SAYS's for claude's own, else default),
// Loading… or why none, Another model by name… (any id: a gateway's) and Refresh models. An agent with no list
// (OpenRouter, an endpoint): a box to type its id, as before.
// useAgentModels: one list per agent and profile for the window's life, every picker's; a failure or an empty one is
// asked again the next time one opens (U16: never kept as none), Refresh asks the agent now
import { type MouseEvent, useEffect, useRef, useState } from 'react'
import { ctxSize } from '../../shared/modelLabel'
import type { AgentModel } from '../../shared/types'
import { modelOf, modelRows, PERM_WORDS, withinCeiling } from '../../shared/types'
import { api } from './api'
import { said } from './text'
import { askText, Icon, type MenuItem, ON, useMenu } from './ui'

// the model menu's lines (claude's own words for them) and how much each costs next to the others
export const MODEL_SAYS: Record<string, [string, string, 'good' | 'warn' | undefined]> = {
  fable: ['For the hardest problems', '$$$$', 'warn'],
  opus: ['For complex work', '$$$', 'warn'],
  sonnet: ['For most tasks', '$$', undefined],
  haiku: ['For quick questions: the fastest', '$', 'good'],
}

export type Models = { status: 'idle' | 'loading' | 'ok' | 'err'; items: AgentModel[]; error?: string }
const kept = new Map<string, Models>() // by agent:profile
const told = new Set<() => void>()
const NO_LIST = new Set(['', 'openrouter', 'endpoint', 'shell', 'custom', 'none', 'command']) // a command profile: none (an ACP one asks as 'acp')
export const hasList = (agent?: string) => !!agent && !NO_LIST.has(agent)
const keyOf = (agent: string, preset?: string) => `${agent}:${preset ?? ''}`
const IDLE: Models = { status: 'idle', items: [] }
export const modelsNow = (agent?: string, preset?: string): Models => (hasList(agent) && kept.get(keyOf(agent!, preset))) || IDLE
// asked once per agent and profile; again when it failed or said none, or refresh (agentModels' refresh: the agent asked now)
export function modelsFetch(agent: string, preset?: string, refresh = false) {
  const k = keyOf(agent, preset)
  const had = kept.get(k)
  if (!hasList(agent) || (had && !refresh && (had.status === 'loading' || had.items.length))) return
  const ping = () => told.forEach(f => f())
  kept.set(k, { status: 'loading', items: had?.items ?? [] })
  ping()
  void api.call<AgentModel[]>('agentModels', { agent, preset, ...(refresh && { refresh: true }) }).then(
    items => (kept.set(k, { status: 'ok', items: Array.isArray(items) ? items : [] }), ping()),
    (e: Error) => (kept.set(k, { status: 'err', items: had?.items ?? [], error: e.message }), ping()),
  )
}
export function useAgentModels(agent?: string, preset?: string): Models & { refresh: () => void } {
  const [, tick] = useState(0)
  useEffect(() => {
    const f = () => tick(n => n + 1)
    told.add(f)
    return () => void told.delete(f)
  }, [])
  useEffect(() => void (agent && modelsFetch(agent, preset)), [agent, preset])
  return { ...modelsNow(agent, preset), refresh: () => void (agent && modelsFetch(agent, preset, true)) }
}

export type ModelMenu = { value?: string; defaultLabel: string; pick: (model?: string) => void; custom?: () => void }
// the menu's items (the new-workspace page's chip and ModelPicker's): Favorites, default, the rest, Loading… or why none
export function modelItems(o: ModelMenu & { agent?: string; got: Models; refresh?: () => void }): MenuItem[] {
  const s = api.settingsNow()
  const favs = s.favModels ?? []
  const folded = !!s.favFolded
  const typed = o.value?.trim() || undefined
  const { starred, rest } = modelRows(o.got.items, o.agent, typed, favs)
  const key = (m: string) => `${o.agent}:${m}`
  let now = favs // what the stars set while it's open: each from the last one's list, not the menu's first
  const setFav = (m: string, on: boolean) => ((now = on ? [...now.filter(k => k !== key(m)), key(m)] : now.filter(k => k !== key(m))), void said(api.call('settingsSet', { favModels: now }), 'Favorites'))
  const row = (m: string): MenuItem => (x => ({ label: m, mono: true, sub: x ? [x.name, x.sub, x.ctx && ctxSize(x.ctx), x.price && `$${x.price.in} / $${x.price.out} per M`].filter(Boolean).join(' · ') : MODEL_SAYS[m]?.[0], pill: MODEL_SAYS[m]?.[1] ?? (x?.def ? 'default' : undefined), tone: MODEL_SAYS[m]?.[2], hint: typed === m ? ON : undefined, ...(o.agent && { star: { on: favs.includes(key(m)), set: (on: boolean) => setFav(m, on) } }), run: () => o.pick(m) }))(o.got.items.find(y => y.id === m))
  const head: MenuItem[] = starred.length ? [{ label: `Favorites · ${starred.length}`, icon: folded ? 'chevronRight' : 'chevron', tip: folded ? 'Show your starred models' : 'Fold them away', run: () => void said(api.call('settingsSet', { favFolded: !folded }), 'Favorites') }, ...(folded ? [] : starred.map(row)), null] : []
  const none = o.got.status === 'loading' ? (o.got.items.length ? undefined : 'Loading models…') : (o.got.status === 'ok' || o.got.status === 'err') && !o.got.items.length ? (o.got.error ? `Couldn't list them: ${o.got.error}` : 'No models came back: check its sign-in, or Refresh') : undefined
  return [
    { filter: 'Type to filter…' },
    ...head,
    { head: 'Model' },
    { label: 'default', mono: true, sub: o.defaultLabel, hint: !typed ? ON : undefined, run: () => o.pick(undefined) },
    ...rest.map(row),
    ...(none ? [{ label: none, icon: o.got.status === 'loading' ? 'refresh' : 'info', off: true, tip: o.got.error, run: () => {} } as MenuItem] : []),
    ...(o.custom ? [{ label: 'Another model by name…', icon: 'pencil', foot: true, run: o.custom } as MenuItem] : []),
    ...(o.refresh ? [{ label: 'Refresh models', icon: 'refresh', foot: true, tip: 'Asks the agent for its list now', run: o.refresh } as MenuItem] : []),
  ]
}
// a model menu that's drawn again as its list comes, while it's open (opened at its button; Refresh opens it again)
export function useModelMenu(agent?: string, preset?: string) {
  const got = useAgentModels(agent, preset)
  const [menu, openMenu, redraw] = useMenu()
  const last = useRef<ModelMenu>(undefined)
  const items = (o: ModelMenu) => modelItems({ ...o, agent, got: modelsNow(agent, preset), ...(hasList(agent) && { refresh: () => (got.refresh(), void open(undefined, o)) }) })
  // Refresh (a menu item: the menu closes as it runs) opens it again where it was
  const at = useRef<DOMRect>(undefined)
  const open = (e: MouseEvent | undefined, o: ModelMenu) => {
    last.current = o
    if (e) at.current = e.currentTarget.getBoundingClientRect()
    if (e) openMenu(e, items(o))
    else if (at.current) openMenu(at.current, items(o))
  }
  useEffect(() => void (last.current && redraw(items(last.current))), [got.status, got.items])
  return { got, menu, open }
}

// an effort picker for a model: its own efforts (effortsFor), one picked before that it doesn't list kept, none: nothing
export function EffortPick({ efforts, value, onChange, none = 'effort: its own', label = 'Effort' }: { efforts?: string[]; value?: string; onChange: (effort: string | undefined) => void; none?: string; label?: string }) {
  const list = [...(efforts ?? []), ...(value && !efforts?.includes(value) ? [value] : [])]
  if (!list.length) return null
  return (
    <select value={value ?? ''} aria-label={label} onChange={e => onChange(e.target.value || undefined)}>
      <option value="">{none}</option>
      {list.map(x => (
        <option key={x} value={x}>
          {x}
        </option>
      ))}
    </select>
  )
}

// A85: the mode of what a bot, a scheduled task or an action starts: its profile's, or Plan, Accept edits, Auto; one
// above the user's ceiling (max) greyed, the ceiling said
export function PermPick({ value, onChange, max, label = 'Permission level' }: { value?: string; onChange: (perm: string | undefined) => void; max?: string; label?: string }) {
  return (
    <span className="perm-pick">
      <select value={value ?? ''} aria-label={label} onChange={e => onChange(e.target.value || undefined)}>
        <option value="">mode: its profile's</option>
        {(['plan', 'acceptEdits', 'auto'] as const).map(m => (
          <option key={m} value={m} disabled={!withinCeiling(m, max)}>
            {PERM_WORDS[m]}
          </option>
        ))}
      </select>
      {max && <span className="muted small">highest: {PERM_WORDS[max as keyof typeof PERM_WORDS] ?? max}</span>}
    </span>
  )
}

// the picker: a button with the model (its name when the list has it), its menu; no list: a box for its id
export function ModelPicker({ agent, preset, value, onChange, placeholder = 'default', defaultLabel, label = 'Model' }: { agent?: string; preset?: string; value?: string; onChange: (model: string | undefined) => void; placeholder?: string; defaultLabel?: string; label?: string }) {
  const m = useModelMenu(agent, preset)
  const typed = value?.trim() || undefined
  const x = modelOf(m.got.items, typed ?? '')
  const [box, setBox] = useState(value ?? '')
  useEffect(() => setBox(value ?? ''), [value])
  if (!hasList(agent))
    return <input className="mono" value={box} placeholder={placeholder} aria-label={label} spellCheck={false} onChange={e => setBox(e.target.value)} onBlur={() => box.trim() !== (value ?? '') && onChange(box.trim() || undefined)} />
  const other = () => void askText('Another model', { text: 'Its id, as the agent or its provider names it', value: typed, placeholder: 'provider/model or an id' }).then(v => v !== null && onChange(v.trim() || undefined))
  return (
    <>
      <button type="button" className="model-pick" aria-label={label} aria-haspopup="menu" data-tip={x && x.name !== x.id ? `${x.name} (${x.id})` : undefined} onClick={e => m.open(e, { value, defaultLabel: defaultLabel ?? placeholder, pick: onChange, custom: other })}>
        <span className={typed ? 'mono' : 'muted'}>{typed ? (x?.name ?? typed) : placeholder}</span>
        <Icon name="chevron" size={11} />
      </button>
      {m.menu}
    </>
  )
}
