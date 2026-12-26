// Brief's editor (Labs; App's dialog { brief }: briefs.tsx' BriefAt), loaded as it opens, BlockNote with it (SpecEditor,
// shared with Specs' chunk; a spec's look: plans.css). Its title and the page, saved 600 ms after a change and as it
// closes (briefSave: brief.json, README.md from its Markdown; a new one's folder made at its first save). Send to
// <agent>: saved first, then briefMessage's two lines through send (queued while the agent works, as a typed message),
// then briefSent, the page closed and the agent's tab shown; one sent before and changed since says Brief updated. ⋯: Copy path, Show in Artifacts, Delete. Esc
// closes and keeps it
import type { Call } from '../../shared/api'
import type { BriefItem } from '../../shared/brief'
import { BRIEF, briefMessage } from '../../shared/brief'
import { useEffect, useRef, useState } from 'react'
import { api } from './api'
import { briefsLoad } from './briefs'
import { badgeCss, type Marks, SpecChecks } from './SpecChecks'
import { SpecEditor } from './SpecEditor'
import { shortPath } from './text'
import { ask, Icon, IconButton, Page, useMenu } from './ui'
import './plans.css'

type Proves = { marks?: Marks; scripts?: string[] } // A37
type Got = BriefItem & { blocks: unknown[]; path: string; rev?: number } & Proves
export type BriefApi = { call: Call; copy: (text: string) => Promise<void>; toast: (text: string) => void; artifacts: () => void; sent: (tab: string) => void /* closes it, the agent's tab shown */ }

const fileData = (f: File) =>
  new Promise<string>((done, fail) => {
    const r = new FileReader()
    r.onload = () => done(String(r.result).replace(/^data:[^,]*,/, ''))
    r.onerror = () => fail(r.error)
    r.readAsDataURL(f)
  })
const shown = () => {} // a failure already toasted (App's call): the page stays as it is

export default function BriefPage({ ws, id, agent, api: b, onClose }: { ws: string; id?: string; agent?: { id: string; name: string }; api: BriefApi; onClose: () => void }) {
  const [got, setGot] = useState<Got | null>(null) // null: loading one, or a new one not saved yet
  const [title, setTitle] = useState('')
  const [sending, setSending] = useState(false)
  const [menu, openMenu] = useMenu()
  const at = useRef<{ id?: string; path?: string }>({ id })
  const doc = useRef<{ blocks: unknown[]; markdown: string }>({ blocks: [], markdown: '' })
  const titleRef = useRef('')
  const dirty = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const saving = useRef<Promise<unknown>>(Promise.resolve())
  const sent = useRef<{ at: number; changed: boolean } | undefined>(undefined) // when it was sent, and whether it changed since
  const rev = useRef(0) // the agent's ticks heard of (briefCheck's rev): a save keeps the ones it hadn't
  const [tick, setTick] = useState<{ block: string; checked: boolean }>()
  const [proves, setProves] = useState<Proves>({})
  const [blocks, setBlocks] = useState<unknown[]>([]) // as they are now: its items' checks under the page
  const heard = (r: Proves) => setProves(p => ({ marks: r.marks ?? p.marks, scripts: r.scripts ?? p.scripts }))
  useEffect(() => api.on(m => {
    if (m.ev !== 'brief' || m.ws !== ws || m.id !== at.current.id) return
    heard(m as Proves)
    if (typeof m.block !== 'string') return
    rev.current = Math.max(rev.current, Number(m.rev) || 0)
    setTick({ block: m.block, checked: m.checked === true })
  }), [])
  useEffect(() => {
    if (id)
      void b.call<Got>('briefRead', { ws, id }).then(g => {
        at.current = { id: g.id, path: g.path }
        titleRef.current = g.title
        rev.current = Math.max(rev.current, g.rev ?? 0) // a tick heard while it was read: kept
        setTitle(g.title)
        heard(g)
        sent.current = g.sent && { at: g.sent.at, changed: g.modified > g.sent.at }
        setGot(g)
      }, onClose)
  }, [])
  // saved now if anything changed (rejects on a failure, which call toasted)
  const save = () => {
    clearTimeout(timer.current)
    if (!dirty.current) return saving.current
    dirty.current = false
    const d = doc.current
    saving.current = saving.current.catch(shown).then(() =>
      b.call<{ id: string; path: string } & Proves>('briefSave', { ws, ...(at.current.id && { id: at.current.id }), title: titleRef.current, blocks: d.blocks, markdown: d.markdown, rev: rev.current }).then(
        r => {
          at.current = r
          heard(r)
          if (sent.current) sent.current.changed = true
          void briefsLoad(ws).catch(shown)
        },
        e => {
          dirty.current = true // not saved: the next save, Send or the close tries again
          throw e
        },
      ),
    )
    return saving.current
  }
  const made = () => ((dirty.current ||= !at.current.id), save()) // its folder there (Send, a file, Copy path): a new one saved even empty
  const later = () => ((dirty.current = true), clearTimeout(timer.current), (timer.current = setTimeout(() => void save().catch(shown), 600)))
  useEffect(() => () => void (dirty.current && save().catch(shown)), []) // closed (Esc, ✕, another page): kept
  const send = async () => {
    if (!agent || sending) return
    setSending(true)
    try {
      await made()
      const again = !!sent.current?.changed
      const r = await b.call<{ queued?: number }>('send', { target: agent.id, text: briefMessage(titleRef.current, at.current.path!, again), whenIdle: true, soon: true })
      const s = await b.call<BriefItem>('briefSent', { ws, id: at.current.id, tab: agent.id })
      sent.current = s.sent && { at: s.sent.at, changed: false }
      void briefsLoad(ws).catch(shown) // the tab bar's count (sent last) at once
      b.toast(r.queued ? `Sent to ${agent.name}: queued until it's free` : `Sent to ${agent.name}`)
      b.sent(agent.id)
    } catch {
      // toasted by call
    } finally {
      setSending(false)
    }
  }
  const remove = async () => {
    if (!(await ask(`Delete "${titleRef.current || BRIEF}"?`, { ok: 'Delete', danger: true, text: 'Its folder and its files go for good.' }))) return
    clearTimeout(timer.current)
    dirty.current = false
    await saving.current.catch(shown)
    if (at.current.id) await b.call('briefRm', { ws, id: at.current.id }).then(() => void briefsLoad(ws).catch(shown), shown)
    onClose()
  }
  const more = (e: React.MouseEvent) =>
    openMenu(e, [
      { label: 'Copy path', icon: 'copy', run: () => void made().then(() => b.copy(`${at.current.path}/README.md`), shown) },
      { label: 'Show in Artifacts', icon: 'image', run: () => void made().then(() => (b.artifacts(), onClose()), shown) },
      { label: 'Delete…', icon: 'trash', danger: true, run: () => void remove() },
    ], 'right')
  const ready = !id || got
  return (
    <Page title={BRIEF} onClose={onClose} wide>
      {menu}
      <div className="plan w-normal brief">
        <div className="plan-main">
          <div className="plan-head">
            <input
              className="plan-title"
              value={title}
              aria-label="Title"
              placeholder="Untitled"
              disabled={!ready}
              autoFocus={!id}
              onChange={e => ((titleRef.current = e.target.value), setTitle(e.target.value), later())}
              onBlur={() => void save().catch(shown)}
            />
            <div className="row plan-actions">
              <button className="primary" disabled={!agent || sending || !ready} data-tip={agent ? `Saved, then its path sent to ${agent.name} as a message: it reads the page and the files beside it` : 'No agent in this workspace to send it to'} onClick={() => void send()}>
                <Icon name="send" /> {agent ? `Send to ${agent.name.length > 24 ? `${agent.name.slice(0, 23)}…` : agent.name}` : 'Send'}
              </button>
              <IconButton icon="more" title="More" onClick={more} />
            </div>
          </div>
          <div className="muted small plan-meta">
            {BRIEF} · {at.current.path ? <span className="mono">{shortPath(at.current.path)}</span> : 'saved as you type'}
          </div>
          {ready && (
            <SpecEditor
              initial={{ blocks: got?.blocks }}
              files={{
                upload: f => made().then(() => fileData(f)).then(data => b.call<{ path: string }>('briefUpload', { ws, id: at.current.id, name: f.name, data })).then(r => r.path),
                resolve: path => b.call<{ image?: string }>('briefFile', { ws, id: at.current.id, path }).then(r => r.image ?? path),
              }}
              onChange={(blocks, markdown) => ((doc.current = { blocks, markdown }), setBlocks([...blocks]), later())}
              onReady={d => ((doc.current = d), setBlocks([...d.blocks]))}
              tick={tick}
              badges={badgeCss(proves.marks ?? {})}
            />
          )}
          {ready && <SpecChecks blocks={blocks} marks={proves.marks ?? {}} scripts={proves.scripts ?? []} onSet={(block, script, args) => made().then(() => b.call<Proves>('briefCheckSet', { ws, id: at.current.id, block, script, args })).then(heard)} />}
        </div>
      </div>
    </Page>
  )
}
