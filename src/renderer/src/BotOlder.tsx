// A192: a bot's older tasks: closed threads past its newest 30, kept among its previous chats (the daemon's botOlder.ts),
// read only. of: 'older', the list (the Threads menu's Older tasks); else that thread's chat (a row, a chip whose thread
// is gone, a link)
import { useEffect, useState } from 'react'
import type { AiMsg, BotView } from '../../shared/types'
import { api } from './api'
import { ReadChat } from './EarlierChat'
import { Modal } from './panels'
import { dayClock } from './text'
import { Icon } from './ui'

type Row = { at: number; turns: number; title?: string; thread?: string }
export default function BotOlder({ b, of, open }: { b: BotView; of: string; open: (thread?: string) => void }) {
  const [rows, setRows] = useState<Row[]>()
  const [chat, setChat] = useState<{ title?: string; chat: AiMsg[] }>()
  const [err, setErr] = useState('')
  useEffect(() => {
    let live = true // a thread just made comes with the next view: gone by then, nothing said
    const no = (e: Error) => setTimeout(() => live && setErr(e.message), 1000)
    setChat(undefined)
    if (of === 'older') void api.call<{ chats: Row[] }>('botChats', { id: b.id }).then(r => live && setRows(r.chats.filter(c => c.thread)), no)
    else void api.call<{ title?: string; chat: AiMsg[] }>('botChats', { id: b.id, thread: of }).then(r => live && setChat(r), no)
    return () => void (live = false)
  }, [b.id, of])
  const close = () => open(undefined)
  if (err) return <Modal title="Older tasks" onClose={close}><p className="err small">{err}</p></Modal>
  if (of !== 'older') return chat ? <ReadChat title={chat.title ?? 'An older task'} chat={chat.chat} who={b.name} onClose={close} /> : null
  if (!rows) return null
  return (
    <Modal title={`${b.name}'s older tasks`} onClose={close}>
      <div className="bot-prev">
        {rows.map(r => (
          <button key={r.thread} type="button" className="bot-work-open" onClick={() => open(r.thread)}>
            <Icon name="messages" size={12} />
            <b>{r.title}</b>
            <span className="muted small">
              {dayClock(r.at)} · {r.turns} turn{r.turns === 1 ? '' : 's'}
            </span>
          </button>
        ))}
        {!rows.length && <p className="muted small">None any more.</p>}
      </div>
    </Modal>
  )
}
