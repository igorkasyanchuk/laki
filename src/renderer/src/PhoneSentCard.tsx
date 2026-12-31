// C62: a file a bot sent to your phone, in its chat where it sent it: a picture or a video as it is (ChatMedia.tsx), any
// other its name with Open (one too big to draw too: botWork.ts aiMedia); its words, and where it went and when. Gone
// since: its name, said so
import { useState } from 'react'
import type { BotSent } from '../../shared/types'
import { bridge } from './api'
import { MediaRow } from './ChatMedia'
import { clock } from './text'
import { Icon } from './ui'

const sizeOf = (n: number) => (n < 1 << 20 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / (1 << 20)).toFixed(1)} MB`)
const DRAWN = (s: BotSent) => s.size <= (/\.(mp4|mov|webm)$/i.test(s.name) ? 25 << 20 : /\.(png|jpe?g|webp|gif|svg)$/i.test(s.name) ? 10 << 20 : -1)
export default function PhoneSentCard({ s, chat }: { s: BotSent; chat: string }) {
  const [gone, setGone] = useState(false)
  const file = (gone: boolean) => (
    <span className="phone-sent-file">
      <Icon name="file" size={13} /> <b>{s.name}</b> <span className="muted">{gone ? 'not there any more' : sizeOf(s.size)}</span>
      {!gone && bridge?.openPath && (
        <button type="button" className="link" onClick={() => void bridge!.openPath!(s.path).then(r => setGone(r === 'missing'))}>
          Open
        </button>
      )}
    </span>
  )
  return (
    <div className="phone-sent small">
      {DRAWN(s) ? <MediaRow chat={chat} refs={[s.path]} fallback={file(true)} /> : file(gone)}
      {s.caption && <span>{s.caption}</span>}
      <span className="muted">
        <Icon name="phone" size={11} /> Sent to {s.to.join(' and ')} · {clock(s.at)}
      </span>
    </div>
  )
}
