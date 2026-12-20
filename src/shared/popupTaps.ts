// M22: a waiting window (laki_show) as the phone and the menu bar answer it: its types (talk.ts' popupPick parses a spoken
// pick into one), and its buttons where a tap may answer it (Needs you, the Inbox; phone.ts' pushes): its choices, else its
// one-field form's options, POPUP_TAPS at most and none with a secret's shape; else none: answered on the Mac. Small: the
// window's first load has it (tray.ts, Needs.tsx), never talk.ts
import { secretsIn } from './secrets.ts'

export type PopupTalk = { id: string; title: string; choices?: string[]; compare?: boolean; pick?: { name: string; options: { value: string; label: string }[] } }
export type PopupPick = { id: string; label: string } & ({ choice: string } | { values: Record<string, string> })
export const POPUP_TAPS = 6
export const popupTaps = (p: PopupTalk): PopupPick[] => {
  const all: PopupPick[] = p.choices?.length ? p.choices.map(c => ({ id: p.id, label: c, choice: c })) : (p.pick?.options ?? []).map(x => ({ id: p.id, label: x.label, values: { [p.pick!.name]: x.value } }))
  return all.length <= POPUP_TAPS && all.every(x => !secretsIn(x.label).length) ? all : []
}
