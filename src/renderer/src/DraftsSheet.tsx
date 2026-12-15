// ⌘K's Drafts (laki drafts): the text left unsent in every tab's box (the daemon's draftList), this workspace's or all;
// each one's workspace, tab, agent state and first line. Edit opens its tab (the box holds it); Send (queued behind a
// running turn) and Delete one, or the ticked ones after a confirm that names each. Under All, what's left in the bots'
// and Laki AI's boxes too (U35: this window's own, drafts.ts chatDraftRows), to edit there or delete
import { useEffect, useState } from 'react'
import type { AppCtx } from './appCtx'
import { aiOn, botsOn } from '../../shared/types'
import { chatDraftRows, dropDraft, draftsDue, flushDraft } from './drafts'
import { Modal } from './panels'
import { chatDraftDrop, chatDrafts } from './PromptInput'
import { ask, Icon, IconButton, keep } from './ui'
import './drafts.css'

type Draft = { tab: string; name: string; ws: string; wsName: string; preset?: string; status?: string; text: string }
type Done = { tab: string; error?: string; queued?: boolean }
const firstLine = (t: string) => t.trim().split('\n')[0].slice(0, 160)

export function DraftsSheet({ app, onClose }: { app: AppCtx; onClose: () => void }) {
  const { call, ws, selectTab, setDialog, settings, toast, view } = app
  const [all, setAll] = useState(!ws)
  const [list, setList] = useState<Draft[] | null>(null)
  const [on, setOn] = useState<Set<string>>(new Set())
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [mine, setMine] = useState(chatDrafts)
  const chats = all || !ws ? chatDraftRows(mine, botsOn(settings) ? (view.bots ?? []) : [], aiOn(settings)) : []
  // its own chat: a bot's (its thread), not the Bots page's Board; or Laki AI's
  const editChat = (c: (typeof chats)[number]) => (c.bot ? (keep('laki.botsBoard', false), setDialog({ bots: c.bot, ...(c.thread && { thread: c.thread }) })) : setDialog('ai'))
  const dropChat = (c: (typeof chats)[number]) => (chatDraftDrop(c.key), setMine(chatDrafts()), toast('Deleted 1', undefined, undefined, true))
  const load = () =>
    void Promise.all([...draftsDue.keys()].map(flushDraft)) // what was typed a moment ago first
      .then(() => call<Draft[]>('draftList', all || !ws ? {} : { ws: ws.id }))
      .then(l => (setList(l), setOn(s => new Set([...s].filter(id => l.some(d => d.tab === id))))), (e: Error) => toast(e.message))
  useEffect(load, [all])
  const named = (ids: string[]) => ids.map(id => list?.find(d => d.tab === id)).filter(Boolean).map(d => `${d!.wsName} · ${d!.name}${d!.status === 'running' ? ' (queues)' : ''}`)
  const act = async (how: 'send' | 'delete', ids: string[]) => {
    if (ids.length > 1 && !(await ask(`${how === 'send' ? 'Send' : 'Delete'} ${ids.length} drafts?`, { text: named(ids).join('\n'), ok: how === 'send' ? 'Send' : 'Delete', danger: how === 'delete' }))) return
    const r = await call<Done[]>(how === 'send' ? 'draftSend' : 'draftRm', { tabs: ids }).catch((e: Error) => (toast(e.message), [] as Done[]))
    for (const d of r) if (!d.error) dropDraft(d.tab)
    setErrs(Object.fromEntries(r.filter(d => d.error).map(d => [d.tab, d.error!])))
    const ok = r.filter(d => !d.error).length
    if (ok) toast(how === 'send' ? `Sent ${ok}${r.some(d => d.queued) ? ', queued behind a running turn' : ''}` : `Deleted ${ok}`, undefined, undefined, true)
    load()
  }
  const ids = [...on]
  return (
    <Modal title={`Drafts${list ? ` (${list.length + chats.length})` : ''}`} onClose={onClose}>
      <div className="drafts">
        {ws && (
          <div className="seg" role="tablist">
            <button type="button" role="tab" aria-selected={!all} className={!all ? 'on' : ''} onClick={() => setAll(false)}>
              This workspace
            </button>
            <button type="button" role="tab" aria-selected={all} className={all ? 'on' : ''} onClick={() => setAll(true)}>
              All
            </button>
          </div>
        )}
        {list && !list.length && !chats.length && <p className="muted">No drafts: nothing typed and left unsent{all ? '' : ' here'}.</p>}
        {list?.map(d => (
          <div key={d.tab} className="draft-row">
            <input type="checkbox" aria-label={`Pick ${d.wsName} · ${d.name}`} checked={on.has(d.tab)} onChange={e => setOn(s => (e.target.checked ? new Set(s).add(d.tab) : new Set([...s].filter(x => x !== d.tab))))} />
            <div className="grow">
              <div className="small">
                <b>{d.wsName}</b> · {d.name} <span className={`muted${d.status === 'running' ? ' warn' : ''}`}>{d.status === 'running' ? 'working: queues' : d.status ?? ''}</span>
              </div>
              <div className="muted small draft-text" data-tip={d.text.length > 160 ? d.text.slice(0, 600) : undefined}>
                “{firstLine(d.text)}”
              </div>
              {errs[d.tab] && <div className="err small">{errs[d.tab]}</div>}
            </div>
            <IconButton icon="pencil" title="Edit: open its tab, the draft in its box" onClick={() => (onClose(), selectTab({ id: d.tab, workspace: d.ws }))} />
            <IconButton icon="send" title={d.status === 'running' ? 'Send: queued behind its turn' : 'Send'} onClick={() => void act('send', [d.tab])} />
            <IconButton icon="trash" title="Delete" onClick={() => void act('delete', [d.tab])} />
          </div>
        ))}
        {chats.map(c => (
          <div key={c.key} className="draft-row">
            <Icon name={c.bot ? 'robot' : 'ai'} size={14} />
            <div className="grow">
              <div className="small">
                <b>{c.label}</b>
              </div>
              <div className="muted small draft-text" data-tip={c.text.length > 160 ? c.text.slice(0, 600) : undefined}>
                {c.text.trim() && `“${firstLine(c.text)}”`} {c.images > 0 && `${c.images} picture${c.images > 1 ? 's' : ''}`}
              </div>
            </div>
            <IconButton icon="pencil" title="Edit: open its chat, the draft in its box" onClick={() => editChat(c)} />
            <IconButton icon="trash" title="Delete" onClick={() => dropChat(c)} />
          </div>
        ))}
        {!!list?.length && (
          <div className="row">
            <button type="button" className="primary" disabled={!ids.length} onClick={() => void act('send', ids)}>
              Send {ids.length || ''}
            </button>
            <button type="button" disabled={!ids.length} onClick={() => void act('delete', ids)}>
              Delete {ids.length || ''}
            </button>
            <button type="button" className="link" onClick={() => setOn(new Set(on.size === list.length ? [] : list.map(d => d.tab)))}>
              {on.size === list.length ? 'None' : 'All'}
            </button>
          </div>
        )}
      </div>
    </Modal>
  )
}
