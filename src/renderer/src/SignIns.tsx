// #2: Import sign-ins: another browser's cookies (Chrome, Arc, Brave, Edge, Safari, Firefox) into Laki's Browsers and
// the Preview (main's cookie-import); from Settings › Browsers and a Browser page's ⋯. The counts back, never a cookie
import { useEffect, useRef, useState } from 'react'
import { bridge } from './api'
import { Backdrop, Icon, IconButton } from './ui'

type Found = { id: string; name: string; profiles: { dir: string; name: string }[] }
type To = 'browser' | 'preview' | 'both'
const TO: [To, string][] = [['both', 'Both'], ['browser', 'Browsers'], ['preview', 'The Preview']]
// the summary line: 312 cookies from 41 sites · Google sign-ins skipped · 3 failed
export const importSaid = (r: { cookies: number; sites: number; google: number; failed: number }) =>
  [`${r.cookies} ${r.cookies === 1 ? 'cookie' : 'cookies'} from ${r.sites} ${r.sites === 1 ? 'site' : 'sites'}`, r.google && 'Google sign-ins skipped', r.failed && `${r.failed} failed`].filter(Boolean).join(' · ')

export function SignIns({ onClose }: { onClose: () => void }) {
  const [found, setFound] = useState<Found[] | null>(null)
  const [pick, setPick] = useState('') // its id, a tab, its profile's folder
  const [sites, setSites] = useState('')
  const [to, setTo] = useState<To>('both')
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<{ text: string; err?: boolean; again?: boolean } | null>(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    bridge?.cookieBrowsers?.().then(
      f => (setFound(f), setPick(p => p || (f[0] ? `${f[0].id}\t${f[0].profiles[0].dir}` : ''))),
      e => (setFound([]), setSaid({ text: (e as Error).message, err: true })),
    )
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && (e.preventDefault(), e.stopPropagation(), close.current())
    window.addEventListener('keydown', esc, true) // before the page under it
    return () => window.removeEventListener('keydown', esc, true)
  }, []) // once: its parents pass a new onClose each render
  const go = async () => {
    const [from, profile] = pick.split('\t')
    setBusy(true)
    setSaid(null)
    try {
      const r = await bridge!.cookieImport!({ from, profile: profile || undefined, sites: sites.split(/[\s,]+/).filter(Boolean), to })
      if (r) setSaid({ text: importSaid(r), again: r.failed > 0 })
    } catch (e) {
      setSaid({ text: String((e as Error).message).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), err: true, again: true })
    } finally {
      setBusy(false)
    }
  }
  return (
    <Backdrop onClose={onClose}>
      <form className="tunnel-pop" role="dialog" aria-label="Import sign-ins" style={{ left: 'calc(50% - 250px)', top: '14%' }} onSubmit={e => (e.preventDefault(), void go())}>
        <div className="tunnel-head">
          <Icon name="download" />
          <b>Import sign-ins from your browser</b>
          <span className="grow" />
          <IconButton icon="x" title="Close (Esc)" onClick={onClose} />
        </div>
        {!bridge?.cookieImport ? (
          <p className="muted small">Importing sign-ins is in the app on a Mac.</p>
        ) : found && !found.length ? (
          <p className="muted small">No Chrome, Arc, Brave, Edge, Safari or Firefox found on this Mac.</p>
        ) : (
          <>
            <label className="switch-row">
              <select value={pick} disabled={!found} onChange={e => setPick(e.target.value)} aria-label="From">
                {(found ?? []).flatMap(b => b.profiles.map(p => <option key={`${b.id}\t${p.dir}`} value={`${b.id}\t${p.dir}`}>{b.profiles.length > 1 ? `${b.name} · ${p.name}` : b.name}</option>))}
              </select>
              <span>From</span>
            </label>
            <input value={sites} placeholder="Every site, or a few: stripe.com, staging.example.com" spellCheck={false} onChange={e => setSites(e.target.value)} aria-label="Sites" />
            <div className="tunnel-radios" role="radiogroup" aria-label="Into">
              <span className="muted">Into</span>
              {TO.map(([v, label]) => (
                <label key={v} className="check">
                  <input type="radio" name="to" checked={to === v} onChange={() => setTo(v)} /> {label}
                </label>
              ))}
            </div>
            <p className="muted small">
              Its cookies, so the sites you're signed in to there are signed in here too. A Chromium browser's key is in your Keychain: macOS asks first. Google's sign-ins stay
              where they are; the agent browser keeps none.
            </p>
          </>
        )}
        {said && <div className={said.err ? 'tunnel-err' : 'small'} role="status">{said.text}</div>}
        <div className="buttons">
          <span className="grow" />
          <button type="button" onClick={onClose}>{said && !said.err ? 'Done' : 'Cancel'}</button>
          {bridge?.cookieImport && !!found?.length && (
            <button type="submit" className="primary" disabled={busy || !pick}>
              {busy ? 'Importing…' : said?.again ? 'Retry' : 'Import'}
            </button>
          )}
        </div>
      </form>
    </Backdrop>
  )
}
