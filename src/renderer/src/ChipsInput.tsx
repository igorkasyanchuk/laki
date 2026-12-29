// its own file: the Ship sheet's Reviewers and Settings' lists share it, neither loading the other's page
import { useEffect, useState } from 'react'
import { type Suggest, suggestLeft } from './shipPick'
import { Icon } from './ui'

// a list setting (logins, labels): each item a chip; Enter, a comma or leaving the box adds what's typed, ⌫ in an
// empty box takes the last one back
// suggest: names to add with a click, under it (Ship's Reviewers: U188), those already in left out
export function ChipsInput({ value, onChange: save, placeholder, suggest = [] }: { value: string; onChange: (v: string) => void; placeholder?: string; suggest?: Suggest[] }) {
  // what was sent, until the daemon's view brings it back: a second chip added meanwhile keeps the first
  const [mine, setMine] = useState(value)
  useEffect(() => setMine(value), [value])
  const items = mine ? mine.split(',') : []
  const onChange = (v: string) => (setMine(v), save(v))
  const [draft, setDraft] = useState('')
  const add = (t: string) => {
    const more = [...new Set(t.split(/[,\n]/).map(x => x.trim()))].filter(x => x && !items.includes(x))
    setDraft('')
    if (more.length) onChange([...items, ...more].join(','))
  }
  const more = suggestLeft(suggest, mine)
  const box = (
    <div role="presentation" className="chips-input" onClick={e => (e.currentTarget.querySelector('input') as HTMLInputElement | null)?.focus()}>
      {items.map(x => (
        <span key={x} className="chip" data-tip={x.length > 40 ? x : undefined}>
          <span>{x}</span>
          <button type="button" aria-label={`Remove ${x}`} onClick={() => onChange(items.filter(y => y !== x).join(','))}>
            <Icon name="x" size={10} />
          </button>
        </span>
      ))}
      <input
        value={draft}
        spellCheck={false}
        placeholder={items.length ? '' : placeholder}
        onChange={e => (/[,\n]/.test(e.target.value) ? add(e.target.value) : setDraft(e.target.value))}
        onKeyDown={e => {
          if (e.key === 'Enter') e.preventDefault(), add(draft)
          else if (e.key === 'Backspace' && !draft && items.length) onChange(items.slice(0, -1).join(','))
        }}
        onBlur={() => draft.trim() && add(draft)}
        onPaste={e => {
          const t = e.clipboardData.getData('text') // a one-line box would drop the line breaks between them
          if (/[,\n]/.test(t)) e.preventDefault(), add(draft + t)
        }}
      />
    </div>
  )
  if (!more.length) return box
  return (
    <>
      {box}
      <span className="chips-more">
        {more.map(x => (
          <button key={x.who} type="button" className="link small" data-tip={x.why} onClick={() => onChange([...items, x.who].join(','))}>
            + {x.who} <span className="muted">· {x.why}</span>
          </button>
        ))}
      </span>
    </>
  )
}
