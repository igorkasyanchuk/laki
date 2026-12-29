// A Backlog to-do on the Board (Board.tsx): its text and files, a click (or ⏎ on the card) edits it in place (U186), a
// right click or its ⋯ is its menu; dragged onto a column it starts there. Changed elsewhere while you edit (Laki AI, the
// CLI, another window): both are shown, and yours is saved only once you've seen the newer one
import { type DragEvent, type KeyboardEvent, useEffect, useRef, useState } from 'react'
import { hasCap } from '../../shared/caps'
import type { Todo, View } from '../../shared/types'
import { Thumbs } from './Ai'
import type { BoardApi } from './Board'
import { profileOn } from '../../shared/types'
import { completeOf, FileChip, type Img, PromptInput } from './PromptInput'
import { escapes, IconButton, type MenuItem } from './ui'

export const isImage = (p: string) => /\/images\/(?:[^/]+\/)?[^/]+$/.test(p) // imageSave's (<data>/images/<ws>/…), else fileSave's (<data>/files/<ws>/<id>/<name>)

export function TodoCard({ t, view, api, projects, busy, onTrash, onStart, drag }: { t: Todo; view: View; api: BoardApi; projects: { id: string; name: string }[]; busy: boolean; onTrash: () => void; onStart: (preset?: string) => void; drag: { onDragStart: (e: DragEvent<HTMLElement>) => void; onDragEnd: (e: DragEvent<HTMLElement>) => void } }) {
  const [edit, setEdit] = useState(false)
  const card = useRef<HTMLDivElement>(null)
  const can = hasCap(view, 'todo.set') && !busy
  const menu = (e: React.MouseEvent) => {
    const others = projects.filter(p => p.id !== t.project)
    const items: MenuItem[] = [
      ...(can ? [{ label: 'Edit', icon: 'pencil', key: 'e', run: () => setEdit(true) } as MenuItem] : []),
      { label: 'Start with', icon: 'run', items: view.presets.filter(p => profileOn(view.settings, p) && (p.agent !== 'command' || p.acp) /* a command takes no prompt: the to-do's words would go with it */).map(p => ({ label: p.name, run: () => onStart(p.name) })) },
      ...(can && others.length ? [{ label: 'Move to project', icon: 'folder', items: others.map(p => ({ label: p.name, run: () => void api.set(t.id, { project: p.id }).catch(() => {/* the app's toast says why */}) })) } as MenuItem] : []),
      null,
      { label: 'Delete', icon: 'trash', key: 'd', danger: true, run: onTrash },
    ]
    api.pop(e, items)
  }
  const keys = (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget || busy || e.metaKey || e.ctrlKey || e.altKey) return
    if (e.key === 'Enter' && can) e.preventDefault(), setEdit(true)
    else if (e.key === 'Delete' || e.key === 'Backspace') e.preventDefault(), onTrash()
  }
  // the keys back on the card, unless a click on another field took them
  const done = () => (setEdit(false), requestAnimationFrame(() => (a => (!a || a === document.body) && card.current?.focus({ preventScroll: true }))(document.activeElement)))
  if (edit)
    return (
      <div className="board-card todo editing">
        <Edit t={t} view={view} api={api} projects={projects} onDone={done} />
      </div>
    )
  return (
    <div ref={card} className={`board-card todo ${busy ? 'busy' : ''}`} tabIndex={0} role="group" aria-label={`To-do: ${t.text.slice(0, 80) || 'files only'}`} draggable onKeyDown={keys} onContextMenu={e => !busy && menu(e)} {...drag}>
      {t.text && <div role="presentation" /* ⏎ on the card edits too */ className={`board-text${can ? ' edits' : ''}`} data-tip={can ? 'Edit (⏎)' : undefined} onClick={() => can && !getSelection()?.toString() && setEdit(true)}>{t.text}</div>}
      {!!t.images?.some(isImage) && <Thumbs paths={t.images.filter(isImage)} />}
      {t.images?.filter(p => !isImage(p)).map(p => <FileChip key={p} path={p} />)}
      <div className="board-foot">
        <span className="muted small">{view.projects.find(p => p.id === t.project)?.name ?? t.project}</span>
        <span className="spacer" />
        {busy ? (
          <span className="muted small">Starting…</span>
        ) : (
          <>
            <IconButton icon="more" title="Edit, start with, move, delete" onClick={menu} />
            <IconButton icon="trash" title="Delete" onClick={onTrash} />
            <IconButton icon="run" title={`Start: a new workspace with ${view.settings.agent || 'claude'} on it`} onClick={() => onStart()} />
          </>
        )}
      </div>
    </div>
  )
}

function Edit({ t, view, api, projects, onDone }: { t: Todo; view: View; api: BoardApi; projects: { id: string; name: string }[]; onDone: () => void }) {
  const [was, setWas] = useState(t.text) // the text these words began from
  const [text, setText] = useState(t.text)
  const [images, setImages] = useState<Img[]>(() => (t.images ?? []).map(path => ({ path })))
  const [project, setProject] = useState(t.project)
  const [began] = useState({ project: t.project, images: (t.images ?? []).join('\0') }) // yours only once they differ: a move or a file from elsewhere meanwhile stays
  const [saving, setSaving] = useState(false) // a pasted image on its way, or the save itself
  const box = useRef<HTMLDivElement>(null)
  const newer = t.text !== was ? t.text : undefined
  const paths = images.map(i => i.path)
  const moved = project !== began.project
  const files = paths.join('\0') !== began.images
  const changed = text !== was || moved || files
  const ok = (!!text.trim() || !!paths.length) && !saving
  const over = useRef(false) // saved or cancelled: its unmount saves nothing
  const send = (seen = was) => api.set(t.id, { text, ...(files && { images: paths }), ...(moved && { project }), was: seen })
  const save = (seen?: string) => {
    if (!ok) return
    if (!changed && seen === undefined) return (over.current = true), onDone()
    setSaving(true)
    // refused (changed meanwhile): the app's toast says so, the view brings the newer text here
    send(seen).then(() => ((over.current = true), onDone()), () => setSaving(false))
  }
  // left with changes: saved, as long as nothing newer waits for your word
  const leave = useRef(() => {})
  leave.current = () => {
    if (over.current || newer !== undefined || !ok) return
    if (changed) save()
    else (over.current = true), onDone()
  }
  useEffect(() => () => leave.current(), []) // the page closed on it
  return (
    <div
      ref={box}
      // a press on what takes no focus (＋, a chip, the room around them) isn't one outside: the box keeps the keys
      onMouseDown={e => box.current?.contains(e.target as Node) && !(e.target as HTMLElement).closest('textarea, input, select, .board-newer') && e.preventDefault()}
      // its own Esc, not one of a picture open over it (React sends that one here too)
      onKeyDown={e => box.current?.contains(e.target as Node) && escapes(e.nativeEvent) && (e.preventDefault(), e.stopPropagation(), (over.current = true), onDone())}
      onBlur={() => setTimeout(() => document.hasFocus() && box.current && !box.current.contains(document.activeElement) && !document.querySelector('.menu-backdrop, .overlay') /* its menu, its picture, a pasted text's dialog */ && leave.current())}
    >
      {newer !== undefined && (
        <div className="board-newer small" role="alert">
          <b>It changed meanwhile:</b> <span className="board-text">{newer}</span>
          <div className="board-foot">
            <button type="button" className="small" onClick={() => (setText(newer), setWas(newer))}>Take it</button>
            <button type="button" className="small" disabled={!ok} onClick={() => save(newer)}>Save mine over it</button>
          </div>
        </div>
      )}
      <PromptInput
        value={text}
        onChange={setText}
        images={images}
        onImages={setImages}
        save={api.saveImage}
        saveFile={api.saveFile}
        onSubmit={() => newer === undefined && save()}
        onBusy={setSaving}
        rows={3}
        placeholder="What should an agent do?"
        complete={completeOf(view, { project, files: true })}
        tools={
          projects.length > 1 && (
            <select value={project} onChange={e => setProject(e.target.value)} title="Project">
              {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          )
        }
        send={
          <>
            <button type="button" onClick={() => ((over.current = true), onDone())}>Cancel</button>
            <button type="button" className="primary" disabled={!ok || newer !== undefined} data-tip="⌘⏎" onClick={() => save()}>Save</button>
          </>
        }
      />
    </div>
  )
}
