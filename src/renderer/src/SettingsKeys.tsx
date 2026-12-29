// Settings › Keys: the shortcut fields (KeyField, KeysSection) and the global hotkeys' (HotkeyField), out of Settings.tsx
// (test/docs.test.ts SETTINGS_MAX)
import { COMMANDS, KEYS, cmdClash, cmdMap, cmdOthers, keyClash, keyMap, keyShow } from '../../shared/keys'
import type { KeyId } from '../../shared/keys'
import type { WidgetView } from '../../shared/types'
import { type ExtKey, extKeyTaken, keyText } from '../../shared/extKeys'
import { Group, Says } from './SettingsKit'
import { Icon, IconButton, Switch, keyLabel, keyRec } from './ui'
import { useEffect, useState } from 'react'
// a hotkey: Record, then the keys (⌘, ⌃ or ⌥ with a key); Esc cancels, ⌫ alone leaves none
export function KeyField({ value, def, onSet }: { value: string; def: string; onSet: (v: string) => void }) {
  const [rec, setRec] = useState(false)
  useEffect(() => {
    if (!rec) return
    const f = (e: KeyboardEvent) => {
      if (['Meta', 'Control', 'Alt', 'Shift'].includes(e.key)) return
      e.preventDefault()
      e.stopImmediatePropagation()
      const bare = !e.metaKey && !e.ctrlKey && !e.altKey
      if (bare && e.key === 'Escape') return setRec(false)
      if (bare && e.key === 'Backspace') return (onSet(''), setRec(false))
      if (bare) return // a key alone would be typed everywhere
      onSet(keyLabel(e))
      setRec(false)
    }
    keyRec.on = true
    window.addEventListener('keydown', f, true)
    return () => ((keyRec.on = false), window.removeEventListener('keydown', f, true))
  }, [rec])
  return (
    <span className="key-field">
      <button type="button" className={rec ? 'on' : ''} onClick={() => setRec(r => !r)} data-tip={rec ? 'Press the keys: ⌘, ⌃ or ⌥ with a key. Esc cancels, ⌫ leaves none' : 'Click, then press the keys'}>
        {rec ? 'Press the keys…' : value ? <kbd>{keyShow(value)}</kbd> : 'None'}
      </button>
      {value !== def && !rec && <IconButton icon="restore" title={`Back to ${keyShow(def)}`} onClick={() => onSet(def)} />}
    </span>
  )
}

// U341: the shortcuts of the extensions that are on, in the order a press looks
export const extKeysOf = (list: WidgetView[] = []): ExtKey[] => list.filter(w => w.on).flatMap(w => (w.menus ?? []).flatMap(m => (m.key ? [{ ext: w.id, name: w.name, action: m.action, title: m.title, key: m.key, ...(w.project && { project: w.project }) }] : [])))
// Settings › Keys: App's own actions (shared/keys.ts KEYS), each recorded over its default (settings.keys: only the
// ones changed); others: [keys, name] the clash check counts too (the global hotkeys, the picker)
export function KeysSection({ exts = [], onExt, cmds, onCmds, over, others, onChange, guest, onGuest, overlay, onOverlay }: { exts?: ExtKey[] /* U341: the extensions' that are on */; onExt?: (id: string) => void; cmds?: Record<string, string>; onCmds: (c: Record<string, string>) => void;  over?: Record<string, string>; others: [string, string][]; onChange: (keys: Record<string, string>) => void; guest: boolean; onGuest: (on: boolean) => void; overlay: boolean; onOverlay: (on: boolean) => void }) {
  const m = keyMap(over)
  const c = cmdMap(cmds)
  const [q, setQ] = useState('')
  const [pressed, setPressed] = useState('') // a press in the search box: the rows with these keys
  const [only, setOnly] = useState(false) // Assigned
  useEffect(() => () => void (keyRec.on = false), [])
  const shown = (label: string, k: string) => (!only || !!k) && (pressed ? k === pressed : !q.trim() || label.toLowerCase().includes(q.trim().toLowerCase()))
  const extOthers = exts.map((x): [string, string] => [keyText(x.key), `${x.name}: ${x.title} (an extension's)`])
  const extRows = exts.filter(x => shown(`${x.name}: ${x.title}`, keyText(x.key)))
  const mine = KEYS.filter(x => shown(x.label, m[x.id]))
  const theirs = COMMANDS.filter(x => shown(x.label, c[x.id] ?? ''))
  const setCmd = (id: string, k: string) => onCmds(Object.fromEntries(Object.entries({ ...c, [id]: k }).filter(([, v]) => v)))
  const set = (id: KeyId, k: string) => onChange(Object.fromEntries(KEYS.map(x => [x.id, x.id === id ? k : m[x.id]] as const).filter(([i, v]) => v !== KEYS.find(x => x.id === i)!.key)))
  return (
    <>
      <h2>Keys</h2>
      <p className="muted small">The keys of Laki's own actions: Record, then press new ones (⌘, ⌥ or ⌃ with a key, so typing in a terminal is never taken; ⌫ leaves none). The others (⌘1…⌘9, ⌘↑ ⌘↓, ⌘O, ⌘E, ⌘D, ⌘⇧N, text size) stay; Help lists them all, and the menu bar shows these as you set them.</p>
      <div className="row keys-find">
        <input className="grow" placeholder="Search by name, or press the keys" aria-label="Search keys" value={pressed ? keyShow(pressed) : q} onFocus={() => (keyRec.on = true)} onBlur={() => (keyRec.on = false)} onChange={e => (setPressed(''), setQ(e.target.value))} onKeyDown={e => {
          if (['Meta', 'Control', 'Alt', 'Shift'].includes(e.key)) return
          if (e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey && 'acvxz'.includes(e.key.toLowerCase())) return // the box's own
          if (e.metaKey || e.ctrlKey || e.altKey) e.preventDefault(), setPressed(keyLabel(e.nativeEvent)), setQ('')
          else if (pressed) setPressed('')
        }} />
        <span className="seg">
          <button type="button" className={only ? '' : 'on'} onClick={() => setOnly(false)}>All</button>
          <button type="button" className={only ? 'on' : ''} onClick={() => setOnly(true)}>Assigned</button>
        </span>
      </div>
      {!!mine.length && <Group
        title="Laki's keys"
        act={
          <button type="button" disabled={KEYS.every(x => m[x.id] === x.key)} onClick={() => onChange({})}>
            <Icon name="restore" /> Reset all
          </button>
        }
      >
        <div className="setting-box">
          {mine.map(x => {
            const clash = keyClash(x.id, m, [...others, ...cmdOthers(c), ...extOthers])
            return (
              <div className="switch-row" key={x.id}>
                <KeyField value={m[x.id]} def={x.key} onSet={k => set(x.id, k)} />
                <Says title={x.label} hint={clash && <span className="warn-soft">{keyShow(m[x.id])} is also {clash}: one of them won't get it</span>} />
              </div>
            )
          })}
        </div>
      </Group>}
      {!!theirs.length && <Group title="⌘K commands" hint="None has a key until you give it one. A command that doesn't apply where you are lets the key go on">
        <div className="setting-box">
          {theirs.map(x => {
            const clash = cmdClash(x.id, c, m, [...others, ...extOthers])
            return (
              <div className="switch-row" key={x.id}>
                <KeyField value={c[x.id] ?? ''} def="" onSet={k => setCmd(x.id, k)} />
                <Says title={x.label} hint={clash && <span className="warn-soft">{keyShow(c[x.id])} is also {clash}: one of them won't get it</span>} />
              </div>
            )
          })}
        </div>
      </Group>}
      {!!extRows.length && <Group title="Extensions" hint="Their actions' shortcuts, set in each one's widget.json. Laki's own keys and ⌘K commands' go first, then the first extension with the key">
        <div className="setting-box">
          {extRows.map(x => {
            const t = extKeyTaken(x, { keys: over, cmdKeys: cmds, all: exts }) ?? (g => g && { by: g[1], never: true })(others.find(([k]) => k === keyText(x.key)))
            return (
              <div className="switch-row" key={`${x.ext} ${x.action}`}>
                <kbd>{keyShow(keyText(x.key))}</kbd>
                <Says title={onExt ? <button type="button" className="link" onClick={() => onExt(x.ext)}>{x.name}: {x.title}</button> : `${x.name}: ${x.title}`} hint={t && <span className="warn-soft">{t.never ? 'taken by' : 'shared with'} {t.by}</span>} />
              </div>
            )
          })}
        </div>
      </Group>}
      {!mine.length && !theirs.length && !extRows.length && <p className="muted small">No key matches.</p>}
      <Group title="In a page">
        <div className="setting-box">
          <Switch className="switch-row" on={guest} onChange={onGuest}>
            <Says title="Laki's keys work inside a page" hint="While a page in the Preview or on a Browsers page has the focus: the next that needs you, ⌘1…⌘9, the workspace before, the sidebar and the side panel; in the Preview ⌘K, Back and Forward too. What you type is always the page's" />
          </Switch>
        </div>
      </Group>
      <Group title="Show the keys">
        <div className="setting-box">
          <Switch className="switch-row" on={overlay} onChange={onOverlay}>
            <Says title="Show the keys while ⌘ is held" hint="Hold ⌘ alone a moment: a badge beside each tab, button and row that has a key, and the rest of these keys in a strip at the bottom. Any other key, or letting go, hides it" />
          </Switch>
        </div>
      </Group>
    </>
  )
}

// a global hotkey (main's globalShortcut, registered by App as the settings come): on, and its keys; main says when
// another app (or Laki's other one) has them. bind: main's (false: off); off: why it can't be on now
export function HotkeyField(p: { clash?: string; on: boolean; keys: string; def: string; title: string; hint: string; off?: string; bind: (keys: string | false) => Promise<boolean>; onOn: (on: boolean) => void; onKeys: (keys: string) => void }) {
  const [taken, setTaken] = useState(false)
  const live = p.on && !p.off
  useEffect(() => void p.bind(live ? p.keys : false).then(ok => setTaken(live && !ok)), [live, p.keys])
  return (
    <div className="setting-box">
      <Switch className="switch-row" on={p.on} onChange={p.onOn}>
        <Says title={p.title} hint={p.on && p.off ? p.off : p.hint} />
      </Switch>
      {live && (
        <div className="switch-row">
          <KeyField value={p.keys} def={p.def} onSet={p.onKeys} />
          <Says title="Hotkey" hint={taken ? "These keys can't be Laki's: record others" : 'Two of ⌃ ⌥ ⌘ with a key, or one of them with Space'} />
        </div>
      )}
      {live && taken && <p className="field-err">{p.keys}: another app (or macOS, or Laki's other hotkey) has these keys, or they need two of ⌃ ⌥ ⌘ (one is enough with Space or an F key)</p>}
      {live && !taken && p.clash && <p className="field-err">{p.keys} is {p.clash}'s too: record others</p>}
    </div>
  )
}
