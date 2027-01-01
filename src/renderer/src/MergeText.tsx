// F115: in the merge box, the commit that stays in the base: its subject and body as Laki made them from the PR
// (shared/mergeText.ts), yours to change; or GitHub's own words, kept for the project. at: read as you merge
import { useState } from 'react'

export type MergeBox = { subject: string; body: string; github: boolean }
export default function MergeText({ at, forge }: { at: MergeBox; forge: string }) {
  const [off, setOff] = useState(at.github)
  return (
    <>
      {!off && (
        <div className="ask-field ask-late">
          <label>
            <span className="small muted">Its commit</span>
            <input defaultValue={at.subject} spellCheck={false} aria-label="Commit subject" onChange={e => (at.subject = e.target.value)} />
          </label>
          <textarea rows={Math.min(8, Math.max(3, at.body.split('\n').length + 1))} defaultValue={at.body} placeholder="No description" aria-label="Commit body" onChange={e => (at.body = e.target.value)} />
        </div>
      )}
      <label className="ask-check">
        <input type="checkbox" checked={off} onChange={e => setOff((at.github = e.target.checked))} /> Use {forge}’s text, in this project
      </label>
    </>
  )
}
