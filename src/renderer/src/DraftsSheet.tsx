// ⌘K's Drafts (laki drafts): the text left unsent in every tab's box (the daemon's draftList), this workspace's or all;
// each one's workspace, tab, agent state and first line. Edit opens its tab (the box holds it); Send (queued behind a
// running turn) and Delete one, or the ticked ones after a confirm that names each; Undo puts the deleted back (U40).
// Under All, what's left in the bots' and Laki AI's boxes too (U35: this window's own, drafts.ts chatDraftRows)
import { useEffect, useRef, useState } from 'react'
import type { AppCtx } from './appCtx'
import { aiOn, botsOn } from '../../shared/types'
import { type ChatDraft, chatDraftRows, drafts, dropDraft, draftsDue, flushDraft, type Kept, putBack, REFUSED, setDraft } from './drafts'
import { Modal } from './panels'
import { botMentionsOf, withBotMentions } from './text'
import { chatDrafts, chatDraftSet } from './PromptInput'
import { ask, Icon, IconButton, keep } from './ui'
import './drafts.css'

type Draft = { tab: string; name: string; ws: string; wsName: string; preset?: string; status?: string; text: string }
type Done = { tab: string; error?: string; queued?: boolean }
const firstLine = (t: string) => t.trim().split('\n')[0].slice(0, 160)

export function DraftsSheet({ app, onClose }: { app: AppCtx; onClose: () => void }) {
  const { call, ws, selectTab, setDialog, settings, toast, view } = app
  const [all, setAll] = useState(!ws)
  const [every, setEvery] = useState<Draft[] | null>(null)
  const [on, setOn] = useState<Set<string>>(new Set()) // a tab's id or a chat's key
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [mine, setMine] = useState(chatDrafts)
  const everyChat = chatDraftRows(mine, botsOn(settings) ? (view.bots ?? []) : [], aiOn(settings))
  const here = every?.filter(d => d.ws === ws?.id)
  const list = all || !ws ? every : here
  const chats = all || !ws ? everyChat : []
  // its own chat: a bot's (its thread), not the Bots page's Board; or Laki AI's
  const editChat = (c: (typeof chats)[number]) => (c.bot ? (keep('laki.botsBoard', false), setDialog({ bots: c.bot, ...(c.thread && { thread: c.thread }) })) : setDialog('ai'))
  const load = () =>
    void Promise.all([...draftsDue.keys()].map(flushDraft)) // what was typed a moment ago first
      .then(() => call<Draft[]>('draftList', {}))
      .then(l => (setEvery(l), setMine(chatDrafts()), setOn(s => new Set([...s].filter(id => l.some(d => d.tab === id) || chatDrafts()[id])))), (e: Error) => toast(e.message))
  useEffect(load, [])
  const open = useRef(true)
  useEffect(() => ((open.current = true), () => void (open.current = false)), [])
  const ids = [...(list ?? []).map(d => d.tab), ...chats.map(c => c.key)] // what's shown
  const picked = ids.filter(id => on.has(id))
  const named = (ids: string[]) => ids.map(id => (d => (d ? `${d.wsName} · ${d.name}${d.status === 'running' ? ' (queues)' : ''}` : everyChat.find(c => c.key === id)?.label))(every?.find(d => d.tab === id))).filter(Boolean)
  // U40: Undo puts each back in its box, but one with new words in it since
  const undo = (was: Kept[]) =>
    void putBack(was, {
      taken: async d => !!(d.chat ? (x => x?.text.trim() || x?.images?.length)(chatDrafts()[d.key]) : (drafts.get(d.key) ?? (await call<{ text?: string }>('tabDraft', { tab: d.key })).text)?.trim()),
      put: async d => (d.chat ? chatDraftSet(d.key, { text: d.text, ...(d.images && { images: d.images }) }) : (await call('tabDraft', { tab: d.key, text: d.text }), setDraft(d.key, d.text))),
    }).then(left => (left && toast(left === was.length ? `Not put back: ${left === 1 ? 'its box has new text, or its tab closed' : 'their boxes have new text, or their tabs closed'}` : `${was.length - left} put back; ${left} not: new text in the box, or the tab closed`), open.current && load()))
  // a chat's: gone from its box as it's sent (its ask answers once the whole turn is done), back if it's refused
  const sendChat = (c: (typeof chats)[number]) => {
    const was = chatDrafts()[c.key]
    const oops: Record<string, string> = {}
    if (!was) return Promise.resolve(oops) // sent or emptied elsewhere meanwhile
    const images = was.images ?? []
    const bot = view.bots?.find(b => b.id === c.bot)
    chatDraftSet(c.key)
    const asked = c.bot ? call('botAsk', { id: c.bot, ...(c.thread && { thread: c.thread }), text: bot ? withBotMentions(was.text, botMentionsOf(view, bot)) : was.text, images, queue: true }) : call('aiAsk', { text: was.text, images, queue: true })
    return Promise.race([asked.then(() => undefined), new Promise(r => setTimeout(r, 1500))]).then(
      () => (void asked.catch((e: Error) => refused(e, c.key, was)), oops), // refused later than that: back, said
      (e: Error) => (refused(e, c.key, was) && (oops[c.key] = e.message), oops),
    )
  }
  const refused = (e: Error, key: string, was: ChatDraft) => {
    if (!REFUSED.test(e.message)) return false // it asked, and failed: its chat says so
    if (!chatDrafts()[key]) chatDraftSet(key, was)
    if (open.current) setMine(chatDrafts()), setErrs(x => ({ ...x, [key]: e.message }))
    else toast(`Not sent: ${e.message}`)
    return true
  }
  const act = async (how: 'send' | 'delete', ids: string[]) => {
    if (ids.length > 1 && !(await ask(`${how === 'send' ? 'Send' : 'Delete'} ${ids.length} drafts?`, { text: named(ids).join('\n'), ok: how === 'send' ? 'Send' : 'Delete', danger: how === 'delete' }))) return
    const tabs = ids.filter(id => every?.some(d => d.tab === id))
    const boxes = everyChat.filter(c => ids.includes(c.key))
    const was: Kept[] = [...(every ?? []).filter(d => tabs.includes(d.tab)).map(d => ({ key: d.tab, text: d.text })), ...boxes.map(c => ({ key: c.key, chat: true as const, ...mine[c.key] }))]
    const r = tabs.length ? await call<Done[]>(how === 'send' ? 'draftSend' : 'draftRm', { tabs }).catch((e: Error) => (toast(e.message), [] as Done[])) : []
    for (const d of r) if (!d.error) dropDraft(d.tab)
    const bad: Record<string, string> = Object.fromEntries(r.filter(d => d.error).map(d => [d.tab, d.error!]))
    if (how === 'send') for (const x of await Promise.all(boxes.map(sendChat))) Object.assign(bad, x)
    else boxes.forEach(c => chatDraftSet(c.key))
    setErrs(bad)
    const ok = r.filter(d => !d.error).length + boxes.filter(c => !bad[c.key]).length
    if (ok) toast(how === 'send' ? `Sent ${ok}${r.some(d => d.queued) ? ', queued behind a running turn' : ''}` : `Deleted ${ok}`, how === 'delete' ? () => undo(was.filter(d => !bad[d.key])) : undefined, undefined, true)
    load()
  }
  const pick = (id: string, what: string) => <input type="checkbox" aria-label={`Pick ${what}`} checked={on.has(id)} onChange={e => setOn(s => (e.target.checked ? new Set(s).add(id) : new Set([...s].filter(x => x !== id))))} />
  return (
    <Modal title={`Drafts${list ? ` (${list.length + chats.length})` : ''}`} onClose={onClose}>
      <div className="drafts">
        {ws && (
          <div className="seg" role="tablist">
            <button type="button" role="tab" aria-selected={!all} className={!all ? 'on' : ''} onClick={() => setAll(false)}>
              This workspace{here && ` (${here.length})`}
            </button>
            <button type="button" role="tab" aria-selected={all} className={all ? 'on' : ''} onClick={() => setAll(true)}>
              All{every && ` (${every.length + everyChat.length})`}
            </button>
          </div>
        )}
        {list && !list.length && !chats.length && <p className="muted">No drafts: nothing typed and left unsent{all ? '' : ' here'}.</p>}
        {list?.map(d => (
          <div key={d.tab} className="draft-row">
            {pick(d.tab, `${d.wsName} · ${d.name}`)}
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
            {pick(c.key, c.label)}
            <Icon name={c.bot ? 'robot' : 'ai'} size={14} />
            <div className="grow">
              <div className="small">
                <b>{c.label}</b>
              </div>
              <div className="muted small draft-text" data-tip={c.text.length > 160 ? c.text.slice(0, 600) : undefined}>
                {c.text.trim() && `“${firstLine(c.text)}”`} {c.images > 0 && `${c.images} picture${c.images > 1 ? 's' : ''}`}
              </div>
              {errs[c.key] && <div className="err small">{errs[c.key]}</div>}
            </div>
            <IconButton icon="pencil" title="Edit: open its chat, the draft in its box" onClick={() => editChat(c)} />
            <IconButton icon="send" title="Send" onClick={() => void act('send', [c.key])} />
            <IconButton icon="trash" title="Delete" onClick={() => void act('delete', [c.key])} />
          </div>
        ))}
        {ids.length > 0 && (
          <div className="row">
            <button type="button" className="primary" disabled={!picked.length} onClick={() => void act('send', picked)}>
              Send {picked.length || ''}
            </button>
            <button type="button" disabled={!picked.length} onClick={() => void act('delete', picked)}>
              Delete {picked.length || ''}
            </button>
            <button type="button" className="link" onClick={() => setOn(new Set(picked.length === ids.length ? [] : ids))}>
              {picked.length === ids.length ? 'None' : 'All'}
            </button>
          </div>
        )}
      </div>
    </Modal>
  )
}
