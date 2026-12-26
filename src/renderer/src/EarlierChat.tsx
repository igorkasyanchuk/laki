// A138, U80: a chat read only, in a dialog: what a chat dropped past its newest 600 lines (its "n earlier messages", on Laki
// AI's page and a bot's chat: the daemon's aiEarlier), and a bot's previous chat its Search found (hit: marked, scrolled to)
import { useEffect, useRef, useState } from 'react'
import type { AiMsg } from '../../shared/types'
import { api } from './api'
import { Modal } from './panels'
import './earlierChat.css'

export function ReadChat({ title, chat, who, hit, onClose }: { title: string; chat: AiMsg[]; who: string; hit?: number; onClose: () => void }) {
  const mark = useRef<HTMLParagraphElement>(null)
  useEffect(() => void mark.current?.scrollIntoView({ block: 'center' }), [hit])
  return (
    <Modal title={title} onClose={onClose}>
      <div className="read-chat" aria-label="Read only">
        {chat.filter(m => m.role === 'user' || m.role === 'ai').map((m, i) => (
          <p key={i} ref={i === hit ? mark : undefined} className={i === hit ? 'hit' : undefined}>
            <b>{m.role === 'ai' ? who : m.laki ? 'Laki' : m.from ? m.from.name : 'You'}:</b> {m.text}
          </p>
        ))}
      </div>
    </Modal>
  )
}
// over a chat's first message, once some went (n: how many)
export function EarlierLine({ n, of, who, onErr }: { n?: number; of?: string; who: string; onErr: (e: Error) => void }) {
  const [chat, setChat] = useState<AiMsg[]>()
  if (!n) return null
  return (
    <div className="earlier-line">
      <button type="button" className="link small" onClick={() => void api.call<{ chat: AiMsg[] }>('aiEarlier', of ? { chat: of } : {}).then(r => setChat(r.chat), onErr)}>
        {n.toLocaleString('en-US')} earlier messages
      </button>
      {chat && <ReadChat title="Earlier in this chat" chat={chat} who={who} onClose={() => setChat(undefined)} />}
    </div>
  )
}
