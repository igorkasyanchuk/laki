// A workspace's sidebar row dragged onto a prompt box: the box under the pointer ([data-ref-drop]: PromptInput's with an @
// list, the Reader's) lights up (.ref-over) while the row is held over it, and as it's let go gets a laki-ref event with
// the workspace's id; the box puts in its @ list's mention of it, as picking it there would. useRowDrag (ui.tsx) carries
// the row: the sidebar's own reorder is unchanged. A PR's chip drags its URL (what # puts in), an artifact's card its
// file (Artifacts.tsx): the browser's own drop puts them in
import { type RefObject, useEffect, useRef } from 'react'

let over: HTMLElement | null = null
// the box under (x, y), lit; none: the last one unlit. Returns it
export function refOver(x: number, y: number): HTMLElement | null {
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-ref-drop]') ?? null
  if (el !== over) over?.classList.remove('ref-over'), el?.classList.add('ref-over'), (over = el)
  return el
}
export function refDrop(x: number, y: number, id: string) {
  const el = refOver(x, y)
  refOver(-1, -1)
  if (!el) return false
  el.dispatchEvent(new CustomEvent('laki-ref', { detail: { kind: 'ws', id } }))
  return true
}
// a box's side: its element, or one in it (the marked one it's in takes the event), and what a workspace's id puts in it
export function useRefDrop(el: RefObject<HTMLElement | null>, on: ((id: string) => void) | undefined) {
  const cb = useRef(on)
  cb.current = on
  useEffect(() => {
    const e = el.current?.closest<HTMLElement>('[data-ref-drop]') ?? el.current
    if (!e) return
    const got = (ev: Event) => cb.current?.((ev as CustomEvent<{ id: string }>).detail.id)
    e.addEventListener('laki-ref', got)
    return () => e.removeEventListener('laki-ref', got)
  }, [el])
}
// the @ list's token for a workspace's id (a bot's box: its handle), the text that goes in: "@token "
export const mentionText = (id: string, mentions: { token: string; id?: string }[]) => (m => (m ? `@${m.token} ` : undefined))(mentions.find(m => (m.id ?? m.token) === id))
