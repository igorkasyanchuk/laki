// U19: a message you sent, its own bar over it (hover, keyboard focus, a touch screen): Copy, Edit (its words into the
// box), Edit from here (the chat cut from it on: aiRewind, its words into the box), Send again, Delete (aiRewind: it and
// what came after, asked first when answers follow it), and a page's own (a bot's Start a thread). The chats' (Laki AI,
// a bot's, a spec's, the studio's) come through chatActs; the Reader's and the side chat's take Copy, Edit and Send
// again only: an agent's turn is never undone. The Reader's has Reply too, on an answer as well (whose)
import { type MouseEvent, type ReactNode, useState } from 'react'
import type { AiMsg } from '../../shared/types'
import { typedOf } from '../../shared/promptHistory'
import { api } from './api'
import { repliesAfter, said } from './text'
import { ask, IconButton } from './ui'

const toast = (e: Error) => void said(Promise.reject(e)) // the window's toast

// the box beside it: the nearest one up its page, the caret at its end once the words are in
const toBox = (from: Element) =>
  setTimeout(() => {
    for (let n = from.parentElement; n; n = n.parentElement) {
      const box = n.querySelector<HTMLTextAreaElement>('textarea')
      if (box) return void (box.focus(), box.setSelectionRange(box.value.length, box.value.length))
    }
  })
type Go = () => unknown // false (asked, and Cancel): the box isn't focused
export function UserMsgActions({ text, onReply, onForward, onEdit, onRewind, onResend, onDelete, busy, extra, whose = 'Your message', fail = toast }: { text: string; onReply?: Go; onForward?: (at: DOMRect) => void; onEdit?: Go; onRewind?: Go; onResend?: Go; onDelete?: Go; busy?: boolean; extra?: ReactNode; whose?: string; fail?: (e: Error) => void }) {
  const [copied, setCopied] = useState(false)
  const copy = () => void navigator.clipboard.writeText(text).then(() => (setCopied(true), setTimeout(() => setCopied(false), 1200)), fail)
  const run = (go: Go, box: boolean) => (e: MouseEvent<HTMLButtonElement>) => {
    const el = e.currentTarget
    void Promise.resolve()
      .then(go)
      .then(r => box && r !== false && toBox(el), fail)
  }
  return (
    <span className="msg-acts" role="toolbar" aria-label={whose}>
      {extra}
      <IconButton icon={copied ? 'check' : 'copy'} title={copied ? 'Copied' : 'Copy'} onClick={copy} />
      {onReply && <IconButton icon="reply" title="Reply: your next message answers this one" onClick={run(onReply, true)} />}
      {onForward && <IconButton icon="send" title="Forward to another agent or a bot" onClick={e => onForward(e.currentTarget.getBoundingClientRect())} />}
      {onEdit && <IconButton icon="pencil" title="Edit: its words into the box" onClick={run(onEdit, true)} />}
      {onRewind && !busy && <IconButton icon="rewind" title="Edit from here: the chat goes back to before it, its words into the box" onClick={run(onRewind, true)} />}
      {onResend && <IconButton icon="repeat" title={busy ? 'Send again: it goes once this answer ends' : 'Send again'} onClick={run(onResend, false)} />}
      {onDelete && !busy && <IconButton icon="trash" title="Delete" onClick={run(onDelete, false)} />}
    </span>
  )
}

// a chat's (Laki AI's, a bot's, a spec's, the studio's) message: its bar, or extra alone for one that isn't yours
export function chatActs(o: { m: AiMsg; chat: string; all: AiMsg[]; busy: boolean; edit: (text: string, images?: string[]) => void; send: (text: string, images?: string[]) => Promise<unknown>; fail?: (e: Error) => void; extra?: ReactNode }) {
  const { m } = o
  if (m.role !== 'user' || m.laki || !m.at) return o.extra
  const after = repliesAfter(o.all).get(`${m.at}\n${m.text}`) ?? 0 // tools and errors: nothing to ask about
  const cut = async (word: string) => {
    if (after && !(await ask(`${word}?`, { text: `This message and the ${after} after it leave the chat${word === 'Delete' ? '' : '; its words go into the box'}. What its answers did stays done.`, ok: word, danger: true }))) return false
    await api.call('aiRewind', { chat: o.chat, at: m.at, text: m.text })
  }
  return (
    <UserMsgActions
      text={m.text}
      busy={o.busy}
      extra={o.extra}
      fail={o.fail}
      onEdit={() => o.edit(typedOf(m.text), m.images)}
      onRewind={() => cut('Edit from here').then(r => (r === false ? r : o.edit(typedOf(m.text), m.images)))}
      onResend={() => o.send(m.text, m.images)}
      onDelete={() => cut('Delete')}
    />
  )
}
