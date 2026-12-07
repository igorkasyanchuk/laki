// Settings › Voice › Talk key's options and Out loud (from Settings.tsx, for its room): where the talk key's words go,
// push to talk, answers, Conversation and what it reads out, spoken answers, the selection; asks and finishes out loud
import { useEffect, useState } from 'react'
import { personalOutput, READ_DEFAULT, READ_LEVELS, type ReadKind, type ReadLevel, readLevel, speakable } from '../../shared/speak'
import { aiOn, VOICE_MODEL } from '../../shared/types'
import { onOutput, outputLabel } from './say'
import { Switch } from './ui'
import { Group, Says } from './SettingsKit'
import { useVoicePrice } from './SettingsAgents'
import type { AppSettings } from './Settings'

type Props = { s: AppSettings; set: (p: Partial<AppSettings>) => void }
export function TalkOptions({ s, set }: Props) {
  return (
    <div className="setting-box">
      <label className="switch-row">
        <select value={s.talkTo === 'ai' ? 'ai' : 'agent'} onChange={e => set({ talkTo: e.target.value === 'ai' ? 'ai' : undefined })}>
          <option value="agent">An agent</option>
          <option value="ai">Laki AI</option>
        </select>
        <Says
          title="It goes to"
          hint={
            s.talkTo === 'ai'
              ? aiOn(s)
                ? 'Laki AI does what you say (start a task, check a PR, answer a question); its answer is on the AI page. Say "screenshot" or "my screen" and the screen under the pill goes with it. Tab still picks an agent'
                : 'Laki AI is off (Settings › AI): it goes to an agent until it is on'
              : 'An agent gets what you say as its prompt: the one that asked last, else the one you last sent to, else a new task. Tab picks another, or Laki AI'
          }
        />
      </label>
      {/Mac/.test(navigator.userAgent) && (
        <label className="switch-row">
          <select value={s.talkHold === 'rightOption' ? 'rightOption' : 'off'} onChange={e => set({ talkHold: e.target.value === 'rightOption' ? 'rightOption' : undefined })}>
            <option value="off">Off</option>
            <option value="rightOption">Hold Right Option</option>
          </select>
          <Says title="Push to talk" hint="Hold Right Option in any app: the pill opens and records; let go and it sends. A quick tap does nothing. A key with it (⌥← to jump a word, an accent) cancels it in Laki, and in other apps once Accessibility allows Laki's key watch; otherwise, if you hold Right Option for those, leave it off. Never in Quiet or Recording mode" />
        </label>
      )}
      <Switch className="switch-row" on={s.voice?.answers !== false} onChange={on => set({ voice: { ...s.voice, answers: on ? undefined : false } })}>
        <Says title="Answer asks" hint="Say just yes or no (allow, deny, так, ні…) while an agent waits on a permission: the pill shows the ask, and ⏎ answers it. A plain command it answers by itself in 1.5 s; a question, a plan, a secret or a risky command stays for Laki's window. Tab sends your words as a message instead" />
      </Switch>
      <ConvoSwitch s={s} set={set} />
      {s.talkConvo === true && <ReadOutTable s={s} set={set} />}
      <Switch className="switch-row" on={s.talkCards === true} onChange={on => set({ talkCards: on || undefined })}>
        <Says title="Answer cards" hint="While an ask's card is on screen, the key answers the newest one: say its number or its words, yes, or no and why. The card shows what it heard and answers in 2 s; any key stops it. A choice that holds from now on, a risky command, a secret or a plan: click those" />
      </Switch>
      {/* spoken answers: Laki AI's answer to a talk-key question, read out by the pill (shared/speak.ts) */}
      <div className="row">
        <Switch className="switch-row grow" on={s.voice?.speak === 'short'} disabled={!aiOn(s)} onChange={on => set({ voice: { ...s.voice, speak: on ? 'short' : undefined } })}>
          <Says title="Speak Laki AI's answers" hint={aiOn(s) ? "When you ask it with the talk key, the pill reads out the first two sentences of its answer (no code, links or paths). Esc or the key again stops it; never in Quiet or Recording mode" : 'Laki AI answers it: turn Laki AI on in Settings › AI'} />
        </Switch>
        <button type="button" onClick={() => (speechSynthesis.cancel(), speechSynthesis.speak(new SpeechSynthesisUtterance(speakable("Here's how an answer sounds. The rest stays on the AI page."))))}>
          Try
        </button>
      </div>
      <Switch className="switch-row" on={s.voice?.selection === true} onChange={on => set({ voice: { ...s.voice, selection: on || undefined } })}>
        <Says title="Include the selected text" hint="What's selected in the app you're in goes with your words, quoted (to Laki AI as data): copied with ⌘C and the clipboard put back; needs Accessibility for Laki. Never from a password manager. In Laki, the selection or the focused terminal's. 4,000 characters at most, secrets masked; × on the pill leaves it out" />
      </Switch>
    </div>
  )
}
export function OutLoud({ s, set }: Props) {
  return (
    <Group title="Out loud" hint="Laki says it as it tells you: the workspace and the first sentence, 20 words at most, no code, links, paths or secrets. Never in Quiet or Recording mode, for a private workspace, while you hold the talk key, or for the tab you're looking at. Esc or the talk key stops it">
      <Switch className="switch-row" on={s.voice?.speakAsks === true} onChange={on => set({ voice: { ...s.voice, speakAsks: on || undefined } })}>
        <Says title="Speak asks" hint='"web asks: May I run the tests?"' />
      </Switch>
      <Switch className="switch-row" on={s.voice?.speakDone === true} onChange={on => set({ voice: { ...s.voice, speakDone: on || undefined } })}>
        <Says title="Speak when done" hint='"web finished: Added the CSV export."' />
      </Switch>
      <Switch className="switch-row" on={s.voice?.speakOn === 'headphones'} onChange={on => set({ voice: { ...s.voice, speakOn: on ? 'headphones' : undefined } })}>
        <Says title="Only on headphones" hint="Headphones, AirPods, earbuds or a headset: not out of the Mac's speakers or a display's" />
      </Switch>
      <OutputLine only={s.voice?.speakOn === 'headphones'} />
    </Group>
  )
}
function OutputLine({ only }: { only: boolean }) {
  const [label, setLabel] = useState(outputLabel())
  useEffect(() => onOutput(() => setLabel(outputLabel())), [])
  const name = label.replace(/^default\s*-\s*/i, '')
  return <p className="muted small">{!name ? "Can't tell which output is in use" + (only ? ': Laki stays silent' : '') : `Now: ${name} · ${!only || personalOutput(label) ? 'Laki speaks' : 'Laki stays silent'}`}</p>
}
// Q15: Settings › Voice › What Conversation reads: a level per kind (shared/speak.ts READ_LEVELS), shown while
// Conversation is on; Long answers' Summary needs Laki AI
const READ_ROWS: [ReadKind, string, string][] = [
  ['ask', 'Questions and options', "Whole reads an ask's options, so you can answer by voice"],
  ['diff', 'Changes', 'A change an agent asks to make, and what its turn changed: as a line (it changed 3 files in src/cart)'],
  ['command', 'Commands', 'A command an agent asks to run: as its program and what it does (npm install)'],
  ['code', 'Code and paths', 'Code in an answer said as "a code block", a path as its file\'s name'],
  ['long', 'Long answers', 'Past two sentences: the first two, or one sentence by Laki AI'],
]
const READ_WORDS: Record<ReadLevel, string> = { whole: 'Whole', two: 'Two sentences', summary: 'Summary', skip: 'Skip' }
function ReadOutTable({ s, set }: { s: AppSettings; set: (p: Partial<AppSettings>) => void }) {
  const r = s.voice?.readOut ?? {}
  return (
    <>
      <div className="muted small">What Conversation reads out (secrets never):</div>
      {READ_ROWS.map(([k, title, hint]) => (
        <label key={k} className="switch-row">
          <select aria-label={title} value={readLevel(r, k)} onChange={e => set({ voice: { ...s.voice, readOut: { ...r, [k]: e.target.value as ReadLevel } } })}>
            {READ_LEVELS[k].map(l => (
              <option key={l} value={l} disabled={k === 'long' && l === 'summary' && !aiOn(s)}>
                {READ_WORDS[l]}{k === 'long' && l === 'summary' ? ' (Laki AI)' : ''}{l === READ_DEFAULT[k] ? ' (default)' : ''}
              </option>
            ))}
          </select>
          <Says title={title} hint={hint} />
        </label>
      ))}
    </>
  )
}
// Q14: Settings › Voice › Talk key › Conversation; Cloud's line: each utterance billed, at the Model line's price
function ConvoSwitch({ s, set }: { s: AppSettings; set: (p: Partial<AppSettings>) => void }) {
  const cloud = s.voice?.talkEngine !== 'mac'
  const price = useVoicePrice(s.voice?.model || VOICE_MODEL, cloud && s.talkConvo === true)
  return (
    <Switch className="switch-row" on={s.talkConvo === true} onChange={on => set({ talkConvo: on || undefined })}>
      <Says
        title="Conversation"
        hint={`The key opens a conversation instead of one message: talk, and when you stop for a moment it's sent. The answer is read out (Laki AI's when it's on, else the agent's when it finishes) and it listens again; a yes or no answers an ask. The key, Esc, "stop" or "bye" ends it, or a minute of nothing. On headphones you can talk over it. Never in Quiet or Recording mode, and a private workspace's answers aren't read out${cloud ? `. Cloud bills each thing you say as its own recording${price ? ` (${price})` : ''}` : ''}`}
      />
    </Switch>
  )
}
