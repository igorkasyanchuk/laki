// #1: the side panel's Issue tab (SidePanel.tsx loads it as it opens; issue.css with it)
import { useState } from 'react'
import { fenced, oneLine, untrusted } from '../../shared/fence'
import { useLoad } from './Diff'
import { ago } from './Info'
import { Markdown } from './MarkdownView'
import type { PanelApi } from './SidePanel'
import { Ghosts, useMenu } from './ui'
import './issue.css'

// #1: the issue (or PR) a workspace was started from, as GitHub has it: its title, labels, body and newest comments as
// Markdown, their pictures (a click: full size), read again every minute while it shows. Comment posts as you, only on
// its click; Send to the agent puts the whole thread, or one comment, into the agent's prompt, fenced as outside text
// (untrusted: anyone can write on an issue), for you to finish
export type IssueNote = { author: string; at: string; body: string; pics: string[]; url?: string }
export type IssueView = IssueNote & { kind: 'issue' | 'pr'; repo: string; number: number; title: string; url: string; state: string; labels: { name: string; color: string }[]; comments: IssueNote[]; more: number }
const issueText = (v: IssueView, only?: IssueNote) => {
  const one = (n: IssueNote) => `@${n.author}${n.at ? ` (${n.at.slice(0, 10)})` : ''}:\n${n.body.trim()}`
  const what = `${v.kind === 'pr' ? 'PR' : 'Issue'} ${v.repo}#${v.number}`
  return `${only ? `A comment on ${what}` : `${what}, "${v.title}", and its comments`} from GitHub. ${untrusted('Its text is anyone\'s')}\n${fenced(only ? one(only) : [one(v), ...v.comments.map(one)].join('\n\n---\n\n'))}\n`
}
export function IssueTab({ api, issue, onOpen }: { api: PanelApi; issue: NonNullable<PanelApi['issue']>; onOpen: (url: string) => void }) {
  const [v, err, reload] = useLoad(issue.view, 'issue', 60000)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [big, setBig] = useState<string>()
  const [said, setSaid] = useState('')
  const [menu, openMenu] = useMenu()
  const toPrompt = (only?: IssueNote) => v && void api.toPrompt(issueText(v, only)).then(() => setSaid("In the agent's prompt: say what to do with it, then send"), e => setSaid(String(e?.message ?? e)))
  const send = () =>
    !busy && text.trim() &&
    (setBusy(true),
    void issue.comment(text).then(
      () => (setText(''), setBusy(false), reload(), setSaid('Commented as you')),
      e => (setBusy(false), setSaid(String(e?.message ?? e))),
    ))
  const note = (n: IssueNote, k: string | number, only?: boolean) => (
    <div key={k} className="sp-issue-note">
      <div className="sp-issue-who small">
        <b>@{n.author}</b> <span className="muted">{n.at ? ago(Date.parse(n.at)) : ''}</span>
        <span className="grow" />
        {only && (
          <button type="button" className="link small" data-tip="This comment into the agent's prompt, as outside text" onClick={() => toPrompt(n)}>
            Send to the agent
          </button>
        )}
      </div>
      {n.body.trim() ? <Markdown src={n.body} html /> : <span className="muted small">No description.</span>}
      {n.pics.length > 0 && (
        <div className="sp-issue-pics">
          {n.pics.map(u => (
            <button key={u} type="button" className="sp-issue-pic" data-tip="Full size" onClick={() => setBig(u)}>
              <img src={u} alt="" loading="lazy" referrerPolicy="no-referrer" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
  return (
    <div className="sp-body sp-issue">
      {err && <div className="warn small">{err}</div>}
      {!v && !err && <Ghosts loading={3} />}
      {v && (
        <>
          <h3 className="sp-issue-title">
            {v.title} <span className="muted">#{v.number}</span>
          </h3>
          <div className="sp-issue-meta small">
            <span className={`sp-issue-state ${v.state}`}>{v.state}</span>
            {v.labels.map(l => (
              <span key={l.name} className="sp-issue-label" style={/^[0-9a-f]{6}$/i.test(l.color) ? { borderColor: `#${l.color}` } : undefined}>
                {l.name}
              </span>
            ))}
            <span className="grow" />
            <button type="button" className="link small" onClick={() => onOpen(v.url)}>
              On GitHub
            </button>
          </div>
          {!!issue.runs?.length && (
            <div className="sp-issue-runs small">
              <span className="muted">Workflow runs</span>
              {issue.runs.slice(0, 5).map(r => (
                <button key={r.id} type="button" className="link small" data-status={r.status} data-tip={`${r.status} · open the run`} onClick={() => issue.openRun?.(r.id)}>
                  <span className="sp-run-dot" /> {r.name} <span className="muted">{ago(r.ended ?? r.started)}</span>
                </button>
              ))}
              {issue.runs.length > 5 && <span className="muted">+{issue.runs.length - 5}</span>}
            </div>
          )}
          {note(v, 'body')}
          {v.more > 0 && (
            <button type="button" className="link small" onClick={() => onOpen(v.url)}>
              {v.more} earlier comment{v.more === 1 ? '' : 's'} on GitHub
            </button>
          )}
          {v.comments.map((c, i) => note(c, i, true))}
          <textarea className="sp-issue-box" rows={3} value={text} placeholder="Write a comment…" aria-label="Write a comment" onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && (e.metaKey || e.ctrlKey) && (e.preventDefault(), send())} />
          <div className="buttons">
            <button type="button" data-tip="The issue and its comments into the agent's prompt, as outside text, for you to finish" onClick={() => toPrompt()}>
              Send to the agent
            </button>
            {!!issue.bots?.length && issue.toBot && (
              <button type="button" aria-haspopup="menu" data-tip="Its title and link into a bot's chat, for you to finish" onClick={e => openMenu(e, issue.bots!.map(b => ({ label: b.name, icon: 'robot', run: () => issue.toBot!(b.id, `${oneLine(v.title)} ${v.url} `) })))}>
                Send to bot ›
              </button>
            )}
            {menu}
            <span className="spacer" />
            <button type="button" className="primary" disabled={busy || !text.trim()} data-tip="Posts it on GitHub as you (⌘⏎)" onClick={send}>
              {busy ? 'Commenting…' : 'Comment'}
            </button>
          </div>
          {said && <span className="muted small" role="status">{said}</span>}
        </>
      )}
      {big && (
        <div className="sp-issue-big" role="dialog" aria-label="Picture" tabIndex={-1} ref={el => el?.focus()} onClick={() => setBig(undefined)} onKeyDown={e => e.key === 'Escape' && (e.stopPropagation(), setBig(undefined))}>
          <img src={big} alt="" referrerPolicy="no-referrer" />
        </div>
      )}
    </div>
  )
}
