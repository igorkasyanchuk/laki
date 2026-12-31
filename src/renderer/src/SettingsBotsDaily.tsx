// M52: Settings › Notifications › Daily summary of bots: its time, where it goes (what's connected alone), its costs, Send now
import { useEffect, useState } from 'react'
import type { Settings, View } from '../../shared/types'
import { api } from './api'
import { Says } from './SettingsKit'
import { Switch } from './ui'

type Daily = NonNullable<Settings['botsDaily']>
const NAMES = { telegram: 'Telegram', slack: 'Slack' } as const
export function BotsDailyField({ value, onChange }: { value?: Daily | null; onChange: (v: Daily | null) => void /* null: off (undefined is left out of the call, and the daemon keeps what it had) */ }) {
  const [ways, setWays] = useState<Daily['to'][]>()
  const [said, setSaid] = useState('')
  useEffect(() => void api.call<Pick<View, 'telegram' | 'slack'>>('state').then(v => setWays([...(v.telegram?.user && !v.telegram.off ? ['telegram' as const] : []), ...(v.slack?.users?.length && !v.slack.off ? ['slack' as const] : [])]), () => setWays([])), [])
  const none = ways?.length === 0
  return (
    <>
      <Switch className="switch-row" disabled={!value && none !== false} on={!!value} onChange={on => onChange(on && ways?.[0] ? { at: '18:00', to: ways[0] } : null)}>
        <Says title="Daily summary of bots" hint={`Once a day, one message: what each bot did, what failed and who waits for you. A day with nothing has none.${none ? ' Connect Telegram or Slack first: Settings › Telegram, Slack.' : ''}`} />
      </Switch>
      {value && (
        <div className="row">
          <input type="time" aria-label="When" value={value.at} onChange={e => e.target.value && onChange({ ...value, at: e.target.value })} />
          <select aria-label="Where to" value={value.to} onChange={e => onChange({ ...value, to: e.target.value as Daily['to'] })}>
            {[...new Set([value.to, ...(ways ?? [])])].map(w => (
              <option key={w} value={w}>
                {NAMES[w]}
              </option>
            ))}
          </select>
          <Switch on={!!value.spend} onChange={v => onChange({ at: value.at, to: value.to, ...(v && { spend: true as const }) })}>
            With what it cost
          </Switch>
          <button type="button" className="link small" onClick={() => void api.call<{ sent: boolean }>('botsDailyNow').then(r => setSaid(r.sent ? 'Sent' : 'Nothing happened in the last 24 hours: nothing sent'), (e: Error) => setSaid(e.message))}>
            Send now
          </button>
          {said && <span className="muted small" role="status">{said}</span>}
        </div>
      )}
    </>
  )
}
