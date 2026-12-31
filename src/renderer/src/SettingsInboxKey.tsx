// U192: Settings › General › Global hotkey › Inbox from any app (macOS: the Inbox is its menu bar's)
import type { Settings } from '../../shared/types'
import { ANSWER_KEYS, hotkeyClash, keyMap } from '../../shared/keys'
import { bridge } from './api'
import { HotkeyField } from './SettingsKeys'
import { INBOX_KEY } from './ui'

// what else holds each global key, for the clash a row says before main tries it
export const inboxKeyIn = (s: Pick<Settings, 'inboxOn' | 'inboxKey'>): [string, string][] => (s.inboxOn === true && s.inboxKey !== '' ? [[s.inboxKey ?? INBOX_KEY, 'the Inbox']] : [])
export function InboxKeyField({ s, set }: { s: Pick<Settings, 'inboxOn' | 'inboxKey' | 'allowOn' | 'allowKey' | 'denyOn' | 'denyKey'> & { keys?: Parameters<typeof keyMap>[0] }; set: (k: Pick<Settings, 'inboxOn' | 'inboxKey'>) => void }) {
  if (!bridge?.inboxKey || !navigator.platform.startsWith('Mac')) return null
  const keys = s.inboxKey ?? INBOX_KEY
  const others = (['allow', 'deny'] as const).flatMap((w): [string, string][] => ((w === 'allow' ? s.allowOn : s.denyOn) === true ? [[(w === 'allow' ? s.allowKey : s.denyKey) ?? ANSWER_KEYS[w].key, ANSWER_KEYS[w].label]] : []))
  return (
    <HotkeyField
      on={s.inboxOn === true}
      keys={keys}
      def={INBOX_KEY}
      title="Inbox from any app"
      hint="Whatever app you're in, these keys open the menu bar's Inbox with the keyboard in it: 1 to 9 answer its first card, Esc or the same keys close it, and you're back where you were. Laki's window stays where it is."
      clash={hotkeyClash(keys, keyMap(s.keys), others)}
      bind={k => bridge!.inboxKey!(k || '')}
      onOn={inboxOn => set({ inboxOn })}
      onKeys={inboxKey => set({ inboxKey })}
    />
  )
}
