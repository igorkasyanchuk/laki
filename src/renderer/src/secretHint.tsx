// A secret pasted into a prompt box (shared/secrets.ts secretsIn, in the window: nothing leaves it to look): a line under
// the box names its kind, the value masked, with Send as it is (this exact text, in memory only) and Pass as a secret
// (the daemon's secretKeep: a 0600 file, its path in the prompt instead). Never blocks a send: ⏎ with it showing arms it,
// ⏎ again sends. Settings › Privacy's Secret warning (settings.secretHint) turns it off. PromptInput's and the Reader's box
import { lazy, Suspense, useMemo, useRef, useState } from 'react'
import { maskSecret, passSecrets, pickSecrets, secretLine, secretsIn } from '../../shared/secrets'
import { api } from './api'
import { Icon } from './ui'

const SecretChips = lazy(() => import('./SecretChips')) // C58: two or more
let on = true
export const setSecretHint = (v: boolean | undefined) => void (on = v !== false) // App's and the other windows', from the view
export const secretHintOn = () => on
// each value into its 0600 file (the daemon's secretKeep), and the line that says where instead of it
export const keepSecret = (value: string, kind: string, ws?: string): Promise<[string, string]> => api.call<{ path: string }>('secretKeep', { value, label: kind, ws }).then(r => [value, secretLine(r.path, kind)])
const okayed = new Set<string>() // Send as it is: these exact texts, in memory only

// vault: a bot's box (Bots.tsx): a secret never goes to it, Save to vault… takes it out of the box into the bot's vault form
export function useSecretHint(text: string, setText: (t: string) => void, o: { ws?: string; send?: () => void; vault?: (value: string) => void } = {}) {
  const spans = useMemo(() => ((on || o.vault) && text.length < 200_000 ? secretsIn(text) : []), [text, on, !o.vault]) // ponytail: past 200 KB unchecked; on: Settings' switch, set as the view comes
  const [armed, setArmed] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  // C58: the values you said are no secret: in memory, while they're in the box
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set())
  const picks = useMemo(() => pickSecrets(text, spans, o.vault ? new Set() : left), [text, spans, left, !o.vault])
  const some = [...left].filter(v => text.includes(v))
  if (some.length !== left.size) setLeft(new Set(some))
  const go = picks.filter(x => !x.left)
  const shown = go.length > 0 && (!okayed.has(text) || !!o.vault)
  // a send by ⏎: the first with a secret in shows the line as armed, the second sends as it is (a bot's: never)
  const guard = (send: () => void) => (!shown || (armed === text && !o.vault) ? send() : setArmed(text))
  const now = useRef(text)
  now.current = text
  // each value into its file, then replaced in the box as it is by then (words typed meanwhile kept); one that failed
  // stays, the ones before it are replaced
  const pass = async () => {
    setBusy(true)
    setErr('')
    const got: [string, string][] = []
    try {
      for (const x of go) got.push(await keepSecret(x.value, x.kind, o.ws))
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
      if (got.length) setText(passSecrets(now.current, got))
    }
  }
  const s = spans[0]
  const kind = s?.kind ?? ''
  const line = shown && (
    <div className={`secret-hint small${armed === text ? ' armed' : ''}`} role="status">
      <Icon name="key" size={13} />
      <span className="secret-hint-what">
        {picks.length > 1 && !o.vault ? (
          <Suspense fallback={`${go.length} secrets`}>
            <SecretChips picks={picks} onFlip={v => setLeft(l => new Set(l.has(v) ? [...l].filter(x => x !== v) : [...l, v]))} />
          </Suspense>
        ) : (
          <>
            {spans.length > 1 ? `${spans.length} secrets, ` : ''}
            {/^[AEIOU]/i.test(kind) ? 'an' : 'a'} {kind}: <code>{maskSecret(text.slice(s.start, s.end))}</code>
          </>
        )}
        {armed === text && <span className="muted">{o.vault ? ' · it never goes to a bot' : ' · ⏎ again sends it as it is'}</span>}
      </span>
      {o.vault ? (
        <button type="button" className="link" onMouseDown={e => e.preventDefault()} onClick={() => (o.vault!(text.slice(s.start, s.end)), setText(text.slice(0, s.start) + text.slice(s.end)))}>
          Save to vault…
        </button>
      ) : (
        <>
      <button type="button" className="link" onMouseDown={e => e.preventDefault()} onClick={() => (okayed.add(text), setArmed(''), o.send?.())}>
        Send as it is
      </button>
      <button type="button" className="link" disabled={busy} data-tip="Into a file only you and the agent can read; its path goes in the prompt" onMouseDown={e => e.preventDefault()} onClick={() => void pass()}>
        {go.length > 1 ? `Pass ${go.length} as secrets` : 'Pass as a secret'}
      </button>
        </>
      )}
      {err && <span className="warn">{err}</span>}
    </div>
  )
  return { line: line || null, guard }
}
