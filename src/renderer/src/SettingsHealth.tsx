// F63: Settings' Needs attention: what the daemon's health check found (health.ts), each with where it's put right and a
// dismissal, kept on this Mac until that trouble changes; the nav has a dot by each one's section
import { useEffect, useState } from 'react'
import type { HealthRow, PushFail } from '../../shared/types'
import { bridge, openExternal } from './api'
import { Group } from './SettingsKit'
import { Icon, IconButton, keep, load } from './ui'

const OFF = 'laki.healthOff'
// fails: the ways pushes fail now (the view's): a push line goes as its Send test gets there, not at the next opening
export function useHealth(read?: () => Promise<HealthRow[]>, fails?: PushFail[]) {
  const [rows, setRows] = useState<HealthRow[]>([])
  const [off, setOff] = useState(() => load<string[]>(OFF, []))
  useEffect(() => void read?.().then(setRows, e => console.warn('health', e)), []) // as Settings opens
  const dismiss = (id: string) => {
    const now = [...off.filter(x => rows.some(r => r.id === x)), id] // those gone by now with it
    keep(OFF, now)
    setOff(now)
  }
  return { rows: rows.filter(r => !off.includes(r.id) && (!r.id.startsWith('push:') || !!fails?.some(f => r.id.startsWith(`push:${f.to}:`)))), dismiss }
}
export function NeedsAttention({ rows, dismiss, onFix }: ReturnType<typeof useHealth> & { onFix: (r: HealthRow) => void }) {
  if (!rows.length) return null
  return (
    <Group title="Needs attention">
      <div className="setting-box health">
        {rows.map(r => (
          <div key={r.id} className="row">
            <Icon name="alertCircle" />
            <span className="grow">{r.what}</span>
            {r.link ? <button type="button" onClick={() => openExternal(r.link!)}>Replace</button> : r.path && bridge?.reveal ? <button type="button" onClick={() => void bridge!.reveal!(r.path!)}>Show in Finder</button> : <button type="button" onClick={() => onFix(r)}>Fix</button>}
            <IconButton icon="x" title="Dismiss until it changes" onClick={() => dismiss(r.id)} />
          </div>
        ))}
      </div>
    </Group>
  )
}
