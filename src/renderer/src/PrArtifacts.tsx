// Changes › Artifacts: the reports GitHub keeps on the PR's head commit (daemon/prArtifacts.ts): each folded, its name,
// kind, who and when; open: Markdown drawn, HTML as its source with Preview, the page in a frame sandboxed to its own
// scripts (allow-scripts alone: an opaque origin; text.ts sealed's CSP: nothing from the network). The agent reads the
// same through laki pr --artifacts
import { useState } from 'react'
import type { PrArtifact } from '../../shared/types'
import { api } from './api'
import { useLoad } from './Diff'
import { Markdown } from './MarkdownView'
import { sealed, wholePage } from './text'
import { IconButton } from './ui'
import './prArtifacts.css'

type Got = { list: PrArtifact[]; head?: string; url: string }

export function PrArtifacts({ ws, onBack, onOpen }: { ws: string; onBack: () => void; onOpen: (url: string) => void }) {
  const [d, err, reload] = useLoad(() => api.call<Got>('prArtifacts', { ws }), `${ws}:arts`, 3_600_000) // as it opens and on Refresh: never polled
  return (
    <>
      <div className="sp-tools">
        <button type="button" className="small" onClick={onBack}>
          ← Changes
        </button>
        <span className="sp-sum muted small grow">{d ? `${d.list.length} artifact${d.list.length === 1 ? '' : 's'}${d.head ? ` on ${d.head.slice(0, 7)}` : ''}` : err ? '' : 'Loading…'}</span>
        {d && <IconButton icon="github" title="The PR on GitHub" onClick={() => onOpen(d.url)} />}
        <IconButton icon="refresh" title="Refresh" onClick={reload} />
      </div>
      <div className="sp-body">
        {err && <div className="warn small pad">{err}</div>}
        {d && !d.list.length && <div className="muted small pad">No artifacts on its head commit. A workflow attaches them (an audit, a test summary); they show here as it does.</div>}
        {d?.list.map(a => <Art key={a.n} a={a} />)}
      </div>
    </>
  )
}

function Art({ a }: { a: PrArtifact }) {
  const [preview, setPreview] = useState(false)
  return (
    <details className="pr-art">
      <summary>
        <b>{a.name}</b>{' '}
        <span className="muted small">{[a.kind === 'html' ? 'HTML' : 'Markdown', a.by, a.at && new Date(a.at).toLocaleString(), a.cut && 'cut at 2 MiB'].filter(Boolean).join(' · ')}</span>
      </summary>
      {a.kind === 'markdown' ? (
        <div className="pr-art-md">
          <Markdown src={a.body} />
        </div>
      ) : (
        <>
          <button type="button" className="small" onClick={() => setPreview(x => !x)} data-tip="The page with its own scripts, in a sandbox: nothing from the network">
            {preview ? 'Source' : 'Preview'}
          </button>
          {preview ? <iframe className="pr-art-frame" title={a.name} sandbox="allow-scripts" srcDoc={sealed(wholePage(a.body) ? a.body : `<!doctype html>${a.body}`, true)} /> : <pre className="pr-art-src">{a.body}</pre>}
        </>
      )}
    </details>
  )
}
