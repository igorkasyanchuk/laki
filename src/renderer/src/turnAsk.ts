// A turn's Undo and a kept turn's Rewind (App.tsx' readerApi and turnApi): the question, the call, what came of it. Loaded
// on the click, out of the window's first load. left: R194's, the files too big for a snapshot, left as they are
import type { TabView, TurnKept } from '../../shared/types'
import { ask } from './ui'

type Call = <T>(method: 'turnUndo' | 'turnRewind', params: object) => Promise<T>
type Back = { files: number; left?: string }
const files = (n: number) => `${n} file${n === 1 ? '' : 's'}`

export async function undoTurn(call: Call, done: (s: string) => void, t: TabView) {
  const c = t.changes!
  if (!(await ask(`Undo ${t.name}'s last turn?`, { text: `${files(c.n)} back as they were before it: ${c.files.slice(0, 4).map(f => f.path).join(', ')}${c.n > 4 ? '…' : ''}. Files it made are removed. Nothing is committed.`, ok: 'Undo', danger: true }))) return
  await call<Back>('turnUndo', { tab: t.id }).then(r => done(`${files(r.files)} back as before the turn${r.left ?? ''}`), () => {}) // call's toast said why
}

export async function rewindTurn(call: Call, done: (s: string) => void, ws: string, t: TurnKept) {
  const text = `${t.rewind ? 'The files go back to what they were before you rewound.' : `Every file goes back to what it was before "${t.prompt ?? `turn ${t.n}`}": this turn's changes, later turns' and your own edits since.`} What's there now is kept as a turn of its own, so this can be undone. Files only: not installs, migrations, pushes or what git ignores. Nothing is committed.`
  if (!(await ask(t.rewind ? `Undo the rewind to before turn ${t.rewind}?` : `Rewind files to before turn ${t.n}?`, { text, ok: t.rewind ? 'Undo the rewind' : 'Rewind', danger: true }))) return
  const r = await call<Back>('turnRewind', { ws, n: t.n })
  done(r.files ? `${files(r.files)} back as ${t.rewind ? 'before the rewind' : `before turn ${t.n}`}${r.left ?? ''}` : 'The files are that way already')
}
