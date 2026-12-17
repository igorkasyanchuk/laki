// B12: "No, with a note" on the small windows with no React (floater.ts' pinned card, island and reply window; ask.ts'
// cards and the menu bar's Inbox), as Diff.tsx useSayWhy's: a ✎ beside the choice that says no (shared/ask.ts denyOf),
// ⌥-click on it or N: a line under the choices; ⏎ says no with its words, with none the plain no, Esc puts it away. The
// windows are panels: typing there takes the keyboard, never Laki's window or its focus. Kept by key (the ask) while
// the card is drawn again
let open: { key: string; text: string } | undefined

// no: the choice's button, in opts already; send: answers with it (say: its words); fit: the window's size again
export function sayWhy(no: HTMLButtonElement, opts: HTMLElement, key: string, send: (say?: string) => void, fit: () => void) {
  const row = document.createElement('div')
  row.className = 'why-row'
  no.replaceWith(row)
  const note = Object.assign(document.createElement('button'), { type: 'button', className: 'why-btn', textContent: '✎', title: 'No, with a note: it gets your words with the no (N, ⌥-click)' })
  note.setAttribute('aria-label', 'No, with a note')
  row.append(no, note)
  let line: HTMLElement | undefined
  const draw = () => {
    note.setAttribute('aria-expanded', String(!!line))
    fit()
  }
  const shut = () => (line?.remove(), (line = undefined), (open = undefined), draw())
  const show = () => {
    if (line) return
    if (open?.key !== key) open = { key, text: '' }
    const input = Object.assign(document.createElement('input'), { placeholder: 'Why not, or what to do instead (optional)', value: open.text, spellcheck: false })
    input.setAttribute('aria-label', `${no.textContent?.trim()}: say why`)
    input.oninput = () => open && (open.text = input.value)
    const go = () => ((open = undefined), send(input.value.trim() || undefined))
    input.onkeydown = e => {
      e.stopPropagation() // 1-9, N and Esc are the card's
      if (e.key === 'Escape') e.preventDefault(), shut()
      else if (e.key === 'Enter' && !e.isComposing) e.preventDefault(), go()
    }
    const deny = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Deny', onclick: go })
    line = Object.assign(document.createElement('div'), { className: 'why-line' })
    line.append(input, deny)
    opts.append(line)
    draw()
    setTimeout(() => input.isConnected && input.focus(), 30)
  }
  note.onclick = e => (e.stopPropagation(), line ? shut() : show())
  const plain = no.onclick
  no.onclick = e => (e.altKey && e.detail ? show() : plain?.call(no, e))
  if (open?.key === key) show()
}
// N on a card: its note, when it has one
export const whyKey = (box: ParentNode | null | undefined, e: KeyboardEvent) => (b => !!b && (e.preventDefault(), b.click(), true))(e.key === 'n' || e.key === 'N' ? box?.querySelector<HTMLButtonElement>('.why-btn') : undefined)
