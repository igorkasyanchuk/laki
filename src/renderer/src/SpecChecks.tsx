// A37: what proves a Spec's checklist items (daemon/briefs.ts briefCheckSet): under its page, each item with the project's
// script that runs as its agent says it's done (laki spec done), and its args; and how a ticked one came to be ticked:
// verified (Laki ran it) or on the agent's word. The same words sit by the item in the page (badgeCss)
import { useEffect, useState } from 'react'
import { type SpecCheck, specCheckLabel } from '../../shared/types'
import { clock } from './text'

export type Marks = Record<string, SpecCheck>
type Blk = { id?: string; type?: string; props?: { checked?: boolean }; content?: unknown; children?: unknown[] }
const textOf = (c: unknown): string => (typeof c === 'string' ? c : Array.isArray(c) ? c.map(i => (i?.type === 'link' ? textOf(i.content) : (i?.text ?? ''))).join('') : '')
const itemsOf = (blocks: unknown[], out: Blk[] = []): Blk[] => {
  for (const b of blocks as Blk[]) {
    if (b.type === 'checkListItem' && b.id) out.push(b)
    itemsOf(b.children ?? [], out)
  }
  return out
}
const badge = (c?: SpecCheck) => (!c?.run ? undefined : c.run.by === 'agent' ? 'agent says done' : c.run.ok ? `verified ${clock(c.run.at)}` : `failed ${clock(c.run.at)}`)
// its badges in the page: after each item's text, by its block's id (the editor draws the blocks, not React)
export const badgeCss = (marks: Marks) =>
  Object.entries(marks)
    .flatMap(([id, c]) => {
      const says = badge(c)
      return says && /^[\w-]+$/.test(id) ? [`.brief [data-id="${id}"] > .bn-block > .bn-block-content::after { content: "${says}"; color: var(${c.run!.by === 'agent' ? '--muted' : c.run!.ok ? '--done' : '--error'}); }`] : []
    })
    .join('\n')

const words = (t: string) => Array.from(t.matchAll(/"([^"]*)"|(\S+)/g), m => m[1] ?? m[2]).filter(Boolean)
export function SpecChecks({ blocks, marks, scripts, onSet }: { blocks: unknown[]; marks: Marks; scripts: string[]; onSet: (block: string, script: string | null, args: string[]) => Promise<unknown> }) {
  const items = itemsOf(blocks).filter(b => textOf(b.content).trim())
  if (!items.length || !scripts.length) return null
  const on = items.filter(b => marks[b.id!]?.script).length
  return (
    <details className="spec-checks">
      <summary>
        Checks{' '}
        <span className="muted small">{on ? `${on} of ${items.length} item${items.length === 1 ? '' : 's'} run a script before they count as done` : 'run a script before an item counts as done'}</span>
      </summary>
      <ul>
        {items.map(b => <Item key={b.id} b={b} c={marks[b.id!]} scripts={scripts} onSet={(s, a) => onSet(b.id!, s, a)} />)}
      </ul>
      <p className="muted small">As its agent marks an item done, Laki runs the project's script in the workspace with these words after it, each as one argument. It passes: ticked. It fails: not ticked, and the agent gets the output. Only you change these.</p>
    </details>
  )
}
function Item({ b, c, scripts, onSet }: { b: Blk; c?: SpecCheck; scripts: string[]; onSet: (script: string | null, args: string[]) => Promise<unknown> }) {
  const was = specCheckLabel({ args: c?.args }).trim()
  const [args, setArgs] = useState(was)
  useEffect(() => setArgs(was), [was])
  const text = textOf(b.content).trim()
  const keep = () => void (c?.script && args.trim() !== was && onSet(c.script, words(args)).catch(() => setArgs(was)))
  const says = badge(c)
  return (
    <li>
      <span className="spec-check-item" title={text}>{text}</span>
      <select aria-label={`What proves “${text}”`} value={c?.script ?? ''} onChange={e => void onSet(e.target.value || null, e.target.value ? words(args) : []).catch(() => setArgs(was))} /* a failure is toasted by the page's call */>
        <option value="">No check</option>
        {scripts.map(s => <option key={s} value={s}>{s}</option>)}
      </select>
      {c?.script && <input className="mono" value={args} aria-label={`Arguments for “${text}”`} placeholder="cart.spec" spellCheck={false} onChange={e => setArgs(e.target.value)} onBlur={keep} onKeyDown={e => e.key === 'Enter' && keep()} />}
      {says && <span className={`small ${c!.run!.by === 'agent' ? 'muted' : c!.run!.ok ? 'spec-ok' : 'warn'}`} data-tip={c!.run!.by === 'agent' ? 'Ticked on its agent’s word: nothing ran' : `Laki ran ${c!.run!.label}`}>{says}</span>}
    </li>
  )
}
