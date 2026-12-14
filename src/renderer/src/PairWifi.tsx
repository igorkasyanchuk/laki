// #9: an Android phone paired over Wi-Fi (the Simulator's Pair a phone over Wi-Fi…): Laki's QR for the phone's Wireless
// debugging › Pair device with QR code, then its state every second and a half (sim pair, paired); closed before it
// connects, the pairing stops (unpair). Connected, it's in the Simulator's devices like a phone on USB
import { useEffect, useState } from 'react'
import type { SimTabApi } from './SidePanel'
import { Modal } from './panels'
import { QR } from './Tunnel'

type Paired = { state: 'none' | 'waiting' | 'pairing' | 'connecting' | 'connected' | 'failed' | 'expired'; qr?: string; why?: string; hint?: string; serial?: string }
const SAYS: Record<Paired['state'], string> = { none: '', waiting: 'Waiting for the phone…', pairing: 'Pairing…', connecting: 'Connecting…', connected: 'Connected', failed: "Didn't pair", expired: 'The code expired (10 minutes): pair again' }
const going = (p: Paired | null) => !!p && (p.state === 'waiting' || p.state === 'pairing' || p.state === 'connecting')

export default function PairWifi({ sim, onClose, onPaired }: { sim: SimTabApi['sim']; onClose: () => void; onPaired: () => void }) {
  const [p, setP] = useState<Paired | null>(null)
  const [err, setErr] = useState('')
  const start = () => (setErr(''), void sim<Paired>({ op: 'pair' }).then(setP, (e: Error) => setErr(e.message)))
  useEffect(() => (start(), () => void sim({ op: 'paired' }).then(r => going(r as Paired) && sim({ op: 'unpair' })).catch((e: Error) => console.warn('unpair', e.message))), [])
  useEffect(() => {
    if (p?.state === 'connected') return onPaired()
    if (!going(p)) return
    const t = setTimeout(() => void sim<Paired>({ op: 'paired' }).then(setP, (e: Error) => setErr(e.message)), 1500)
    return () => clearTimeout(t)
  }, [p])
  return (
    <Modal title="Pair a phone over Wi-Fi" onClose={onClose}>
      <div className="pair-wifi">
        {p?.qr && p.state !== 'connected' && p.state !== 'expired' && <QR text={p.qr} label="Pair this phone with Laki" />}
        <ol className="small">
          <li>On the phone: Settings › Developer options › Wireless debugging, on (the phone and this Mac on one Wi-Fi).</li>
          <li>
            <b>Pair device with QR code</b>, then scan this.
          </li>
        </ol>
        <b className={p?.state === 'failed' ? 'err' : ''} role="status">
          {p ? SAYS[p.state] : 'Starting…'}
          {p?.state === 'connected' && ` · ${p.serial}: in the Simulator now`}
        </b>
        {p?.why && <p className="warn small">{p.why}</p>}
        {p?.hint && <p className="muted small">{p.hint}</p>}
        {err && <p className="warn small">{err}</p>}
        <div className="row-buttons">
          {(p?.state === 'failed' || p?.state === 'expired' || err) && (
            <button type="button" className="primary" onClick={start}>
              Pair again
            </button>
          )}
          <button type="button" onClick={onClose}>
            {p?.state === 'connected' ? 'Done' : 'Cancel'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
