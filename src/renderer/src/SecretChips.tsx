// C58: several secrets in one box, a chip each (its kind, its value masked): a click, Delete or ⌫ on one says it's no
// secret (an example from a doc), it stays in the prompt, and a click takes it back. Loaded as the first one shows
import { maskSecret, type SecretPick } from '../../shared/secrets'
import { Icon } from './ui'
import './secretChips.css'

export default function SecretChips({ picks, onFlip }: { picks: SecretPick[]; onFlip: (value: string) => void }) {
  return (
    <span className="secret-chips">
      {picks.map((x, i) => (
        <button
          type="button"
          key={i}
          className={`secret-chip${x.left ? ' left' : ''}`}
          aria-label={`${x.left ? 'A secret after all' : 'Leave it in the prompt'}: ${x.kind} ${maskSecret(x.value)}`}
          data-tip={x.left ? 'It stays in the prompt as it is. Click: a secret after all' : 'Not a secret? Leave it in the prompt'}
          onMouseDown={e => e.preventDefault()}
          onClick={() => onFlip(x.value)}
          onKeyDown={e => !x.left && (e.key === 'Delete' || e.key === 'Backspace') && (e.preventDefault(), onFlip(x.value))}
        >
          {!x.left && <Icon name="key" size={11} />}
          <span className="secret-chip-what">
            {x.kind} · <code>{maskSecret(x.value)}</code>
          </span>
          {!x.left && <Icon name="x" size={10} />}
        </button>
      ))}
    </span>
  )
}
