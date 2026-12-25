// Side chat (the right panel's tab): a quick question about what an agent is doing, answered beside it while it works,
// its own chat left clean (the daemon's sideAsk: Claude Code's chat forked, else Laki AI given its chat). An answer's
// Send to main chat is a send that waits for its turn's end (by: side, so not one of your prompts).
import { useEffect, useRef, useState } from 'react'
import type { TabView } from '../../shared/types'
import { type Sent, sentWords } from '../../shared/queueText'
import { api, bridge } from './api'
import { Markdown } from './MarkdownView'
import type { Complete } from './PromptInput'
import { Composer, PromptInput, useDraft, withImages } from './PromptInput'
import { Icon, IconButton } from './ui'
import { UserMsgActions } from './UserMsg'

type Said = { who: 'you' | 'agent'; text: string; at: number }
// V20: its box the compact composer: pictures and files pasted or dropped, the mic, @ files, ↑ your prompts, a draft
// per tab (kept as Laki AI's are)
export function SideChat({ tab, project, onSent, complete }: { tab: TabView; project?: string; onSent: (text: string) => void; complete?: Complete }) {
  const [s, setS] = useState<{ said: Said[]; busy: boolean; forks: boolean } | null>(null)
  const [text, setText, images, setImages] = useDraft(`side:${tab.id}`)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const load = () => api.call<{ said: Said[]; busy: boolean; forks: boolean }>('sideState', { tab: tab.id }).then(setS, () => {})
  useEffect(() => void load(), [tab.id])
  useEffect(() => {
    if (!s?.busy) return // another window's ask: looked at until it's answered
    const t = setInterval(load, 2000)
    return () => clearInterval(t)
  }, [s?.busy])
  useEffect(() => void end.current?.scrollIntoView({ block: 'end' }), [s?.said.length, s?.busy]) // void: scrollIntoView answers with a promise now
  const ask = () => {
    const [t, imgs] = [text, images]
    const q = withImages(t.trim(), imgs)
    if (!q || s?.busy || saving) return
    setErr('')
    setText('')
    setImages([])
    setS(x => x && { ...x, busy: true, said: [...x.said, { who: 'you', text: q, at: Date.now() }] })
    api.call('sideAsk', { tab: tab.id, text: q }).then(load, (e: Error) => (setErr(e.message), setText(t), setImages(imgs), load()))
  }
  const resend = (q: string) => {
    setS(x => x && { ...x, busy: true, said: [...x.said, { who: 'you', text: q, at: Date.now() }] })
    return api.call('sideAsk', { tab: tab.id, text: q }).then(load, (e: Error) => (setErr(e.message), load()))
  }
  const toMain = (i: number) => {
    const a = s!.said[i]
    const q = s!.said[i - 1]?.who === 'you' ? s!.said[i - 1].text : ''
    const msg = `${q ? `From a side question ("${q.length > 200 ? `${q.slice(0, 199)}…` : q}"):` : 'From a side question:'}\n\n${a.text}`
    api.call('send', { target: tab.id, text: msg, whenIdle: true, steer: true, by: 'side' }).then(r => onSent(sentWords(r as Sent, tab.name)), (e: Error) => setErr(e.message))
  }
  return (
    <div className="side-chat">
      <div className="sc-head">
        <span className="muted small">
          About <b>{tab.name}</b>
          {s?.forks ? ': a copy of its chat answers, the main one stays as it is' : ": Laki AI answers from its chat so far"}
        </span>
        <span className="grow" />
        <IconButton icon="plus" title="New side chat" onClick={() => void api.call('sideNew', { tab: tab.id }).then(load, (e: Error) => setErr(e.message))} />
      </div>
      <div className="sc-thread">
        {!s?.said.length && <div className="muted small sc-empty">Ask about what it's doing (why a new hook? what's left?) while it keeps working. Nothing here goes into its chat unless you send it.</div>}
        {s?.said.map((m, i) =>
          m.who === 'you' ? (
            <div key={i} className="sc-you">
              <UserMsgActions text={m.text} onEdit={() => setText(m.text)} onResend={s?.busy ? undefined : () => resend(m.text)} />
              {m.text}
            </div>
          ) : (
            <div key={i} className="sc-agent">
              <Markdown src={m.text} chat />
              <button type="button" className="ghost small" onClick={() => toMain(i)}>
                Send to main chat
              </button>
            </div>
          ),
        )}
        {s?.busy && <div className="muted small">Thinking…</div>}
        <div ref={end} />
      </div>
      {err && <p className="field-err">{err}</p>}
      <div className="sc-dock">
        <Composer size="compact" running={!!s?.busy}>
          <PromptInput
            history={{ chat: `side:${tab.id}`, ws: tab.workspace, project, here: 'This side chat', recent: () => (s?.said ?? []).filter(m => m.who === 'you') }}
            value={text}
            onChange={setText}
            images={images}
            onImages={setImages}
            save={(data, ext) => api.call<string>('imageSave', { data, ext, ws: tab.workspace })}
            saveFile={(data, name) => api.call<string>('fileSave', { data, name, ws: tab.workspace })}
            dictate={bridge?.dictate}
            dictationSettings={bridge?.dictationSettings}
            onSubmit={ask}
            enter
            onBusy={setSaving}
            focus={false}
            rows={2}
            ws={tab.workspace}
            complete={complete}
            placeholder={`Ask about ${tab.name}…`}
            send={
              <button type="button" className="primary ai-send" aria-label="Ask" disabled={(!text.trim() && !images.length) || !!s?.busy || saving} onClick={ask}>
                <Icon name="arrowRight" size={14} />
              </button>
            }
          />
        </Composer>
      </div>
    </div>
  )
}
