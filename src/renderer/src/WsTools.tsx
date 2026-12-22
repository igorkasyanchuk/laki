// #6: a workspace's Tools… (its ⋯ › Workspace): the MCP servers and skills its agents get, from their next start
// (daemon/wsTools.ts). Servers: every project's and the project's own, ticked as they'd go by default; skills: the ones
// Claude Code and Codex load here (agentContext's audit)
import { useEffect, useState } from 'react'
import type { AgentContext, Project, WorkspaceView } from '../../shared/types'
import { mcpAll, mcpFor } from '../../shared/mcp'
import { api, bridge } from './api'
import { Modal } from './panels'

// profile: its agent's (its first agent tab's), whose servers are on by default
export function ToolsDialog({ ws, project, all, profile = 'claude', onClose }: { ws: WorkspaceView; project?: Project; all?: { name: string; presets?: string[] }[]; profile?: string; onClose: () => void }) {
  const servers = mcpAll(all as never, project?.config?.mcp).map(s => s.name)
  const byDefault = new Set(mcpFor(mcpAll(all as never, project?.config?.mcp), profile).map(s => s.name))
  const [mcp, setMcp] = useState<Record<string, boolean>>(ws.mcp ?? {})
  const [off, setOff] = useState<Set<string>>(new Set(ws.skillsOff ?? []))
  const [skills, setSkills] = useState<string[]>()
  const [err, setErr] = useState('')
  useEffect(() => {
    if (!bridge) return // the skills on the Mac: read there only
    const ctx = (agent: string) => api.call<AgentContext>('agentContext', { agent, project: ws.project }).then(c => (c.skills ?? []).map(s => s.name), () => [] as string[])
    void Promise.all([ctx('claude'), ctx('codex')]).then(l => setSkills([...new Set(l.flat())].sort()))
  }, [ws.project])
  const on = (n: string) => mcp[n] ?? byDefault.has(n)
  const save = () => void api.call('wsTools', { id: ws.id, mcp, skillsOff: [...off] }).then(onClose, e => setErr((e as Error).message))
  return (
    <Modal title="Tools" onClose={onClose} sheet>
      <p className="muted small">What {ws.name ?? ws.id}'s agents get, from each one's next start. Workers its agents start take the same.</p>
      <h4>MCP servers</h4>
      {servers.length ? (
        servers.map(n => (
          <label key={n} className="check-row">
            <input type="checkbox" checked={on(n)} onChange={e => setMcp(m => ({ ...m, [n]: e.target.checked }))} /> {n}
            {mcp[n] !== undefined && mcp[n] !== byDefault.has(n) && <span className="muted small"> (here only)</span>}
          </label>
        ))
      ) : (
        <p className="muted small">None: Settings › Agents & profiles › MCP servers, or the project's settings</p>
      )}
      <h4>Skills</h4>
      {!skills ? (
        <p className="muted small">{bridge ? 'Loading…' : 'Switched on and off in Laki on your Mac'}</p>
      ) : skills.length ? (
        skills.map(n => (
          <label key={n} className="check-row">
            <input type="checkbox" checked={!off.has(n)} onChange={e => setOff(s => (x => (e.target.checked ? x.delete(n) : x.add(n), x))(new Set(s)))} /> {n}
          </label>
        ))
      ) : (
        <p className="muted small">None found for Claude Code or Codex</p>
      )}
      <p className="muted small">Skills switched off reach Claude Code and Codex; the other agents load all of theirs.</p>
      {err && <div className="need-err small">{err}</div>}
      <div className="row-buttons">
        <button type="button" onClick={() => void api.call('wsTools', { id: ws.id, mcp: null, skillsOff: null }).then(onClose, e => setErr((e as Error).message))}>
          Back to the defaults
        </button>
        <span className="grow" />
        <button type="button" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="primary" onClick={save}>
          Save
        </button>
      </div>
    </Modal>
  )
}
