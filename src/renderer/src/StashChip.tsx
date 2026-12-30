// C59: Stash.tsx' chip: the newest draft put aside, a click takes it back (over words in the box: they trade places), ×
// drops it with Undo, several in a menu. The box is emptied before the daemon is asked, and has its words back if it says no
import { useEffect, useRef, useState } from 'react'
import type { StashPic } from '../../shared/types'
import { api } from './api'
import { type Img, filePics } from './PromptInput'
import type { StashAt } from './Stash'
import { Icon, IconButton, useMenu } from './ui'
import './stash.css'

type Taken = { text: string; images?: StashPic[] }
const SAID_MS = 8000
const picsOf = async (l: StashPic[] = []): Promise<Img[]> => [...l.flatMap(i => (i.secret ? [{ path: i.path, secret: i.secret }] : [])), ...(await filePics(l.filter(i => !i.secret).map(i => ({ path: i.path, size: 0, image: /\.(png|jpe?g|gif|webp)$/i.test(i.path) }))))]

export default function StashChip({ k, rows = [], text, images, put, asked }: StashAt & { asked: number }) {
  const [menu, openMenu] = useMenu()
  const [said, setSaid] = useState<{ text: string; undo?: () => void }>()
  useEffect(() => {
    if (!said) return
    const t = setTimeout(() => setSaid(undefined), SAID_MS)
    return () => clearTimeout(t)
  }, [said])
  const now = useRef({ text, images })
  now.current = { text, images }
  const what = (x: { text: string; images: Img[] }) => ({ text: x.text, images: x.images.map(i => ({ path: i.path, ...(i.secret && { secret: i.secret }) })) })
  const held = () => !!now.current.text.trim() || now.current.images.length > 0
  const back = (t: string, l: Img[]) => put(held() ? `${t}\n\n${now.current.text}` : t, [...l, ...now.current.images]) // typed meanwhile: kept, after it
  const out = () => (was => (put('', []), was))(now.current)
  const no = (e: Error) => setSaid({ text: e.message })
  const stash = () => {
    const was = out()
    void api.call<{ dropped?: string }>('stashPut', { key: k, ...what(was) }).then(r => setSaid(r.dropped ? { text: `Ten are kept: the oldest went (${r.dropped})` } : undefined), (e: Error) => (back(was.text, was.images), no(e)))
  }
  const take = (id?: string) => {
    const was = held() ? out() : undefined
    void api.call<Taken>('stashTake', { key: k, id, ...(was && { put: what(was) }) }).then(async r => back(r.text, await picsOf(r.images)), (e: Error) => (was && back(was.text, was.images), no(e)))
  }
  const rm = (id: string) =>
    void api.call<Taken>('stashRm', { key: k, id }).then(r => setSaid({ text: 'Taken off the shelf', undo: () => (setSaid(undefined), void api.call('stashPut', { key: k, ...r }).catch(no)) }), no)
  // its key: the box's words onto the shelf; an empty box: the newest back
  const done = useRef(0)
  useEffect(() => {
    if (asked === done.current) return
    done.current = asked
    if (held()) stash()
    else if (rows.length) take()
  }, [asked]) // eslint-disable-line
  const top = rows[0]
  return (
    <>
      {top && (
        <div className="stash small">
          <button type="button" className="stash-take" data-tip={text.trim() ? 'Take it back: what you typed goes on the shelf in its place' : 'Take it back'} onMouseDown={e => e.preventDefault()} onClick={() => take(top.id)}>
            <Icon name="download" size={12} />
            <span className="stash-line">Stashed: {top.line}</span>
          </button>
          {rows.length > 1 && (
            <button type="button" className="link" aria-haspopup="menu" onMouseDown={e => e.preventDefault()} onClick={e => openMenu(e, [{ head: 'Stashed drafts' }, ...rows.map(r => ({ label: r.line, run: () => take(r.id) }))])}>
              {rows.length} ▾
            </button>
          )}
          <IconButton icon="x" title="Take it off the shelf" onClick={() => rm(top.id)} />
        </div>
      )}
      {said && (
        <div className="stash small muted" role="status">
          {said.text}
          {said.undo && (
            <button type="button" className="link" onClick={said.undo}>
              Undo
            </button>
          )}
        </div>
      )}
      {menu}
    </>
  )
}
