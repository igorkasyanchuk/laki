// Terminal › Shell: the login shell, or one of this Mac's (the daemon's termShells: /etc/shells and the usual install
// folders), or another path; each checked by the daemon before it's set (Settings saves every setting at once: a bad one
// would hold the rest back); '' is the login shell again (undefined never reaches it). One set and gone since says so: shell
// tabs start the login shell meanwhile. Its group: none until the daemon lists them (an older one doesn't)
import type { Call } from '../../shared/api'
import { useEffect, useState } from 'react'
import { Group, Says } from './SettingsKit'
import { Switch } from './ui'

export function ShellField({ value, call, onChange, marks, onMarks }: { value?: string; call?: Call; onChange: (v: string) => void; marks: boolean; onMarks: (on: boolean) => void }) {
  const [list, setList] = useState<{ login: string; shells: string[] }>()
  const [other, setOther] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => void call?.('termShells', {}).then(setList, () => {}), [])
  useEffect(() => void (value && call?.('termShells', { check: value }).then(() => setErr(''), e => setErr(`${(e as Error).message}: shell tabs start your login shell meanwhile`))), [value])
  const pick = (v: string) => (v ? call?.('termShells', { check: v }).then(() => (setErr(''), setOther(false), onChange(v)), e => setErr((e as Error).message)) : (setErr(''), onChange('')))
  if (!list) return null
  const shells = value && !list.shells.includes(value) ? [...list.shells, value] : list.shells
  return (
    <Group title="Shell">
      <div className="setting-box">
        <label className="switch-row">
          <select value={other ? '…' : (value ?? '')} onChange={e => (e.target.value === '…' ? setOther(true) : (setOther(false), void pick(e.target.value)))}>
            <option value="">Your login shell ({list.login.split('/').pop()})</option>
            {shells.map(x => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
            <option value="…">Another path…</option>
          </select>
          <Says title="New shell tabs start" hint="Terminals too. Agents and a project's scripts (setup, run, teardown) keep your login shell" />
        </label>
        {other && (
          <label className="switch-row sub">
            <input className="mono" autoFocus aria-label="The shell's full path" placeholder="/opt/homebrew/bin/fish" spellCheck={false} onKeyDown={e => e.key === 'Enter' && void pick(e.currentTarget.value.trim())} onBlur={e => e.currentTarget.value.trim() && void pick(e.currentTarget.value.trim())} />
            <Says title="Its full path" hint="Checked as you press ⏎: sh, bash, zsh, dash, ksh, mksh, yash, fish or nu" />
          </label>
        )}
        {err && <p className="warn small">{err}</p>}
        <Switch className="switch-row" on={marks} onChange={onMarks}>
          <Says title="Mark commands in the shell" hint="New zsh, bash and fish tabs get a bar beside each command, red when it failed, and ⌘↑ ⌘↓ between them. None of your files change" />
        </Switch>
      </div>
    </Group>
  )
}
