// Workflows' inspector (E3, out of Workflows.tsx): the picked block's form on the canvas page, and the fields its kinds
// share (a wait's, a Show you's, a decision's questions, a block's id, its Test)
import { useState } from 'react'
import { type Agent, effortsFor, FAST, SUBAGENTS, SUBAGENTS_MAX, subagentsOk, findAction, neverAsks, PERMS, WIDGET_EVENTS, type Preset, type RunAction } from '../../shared/types'
import { zoneOf } from '../../shared/when'
import { ago } from '../../shared/widget'
import { SCHEMA_STARTERS, schemaFields, schemaOf, schemaProblems } from '../../shared/jsonSchema'
import { formProblem, EACH_BODY, EACH_CAP, EACH_KINDS, EACH_MAX, ACTIONS, AGENT_TIMEOUT, askMinutes, askWait, DONES, apiQuestions, flowVars, permOf, permWords, VAR_NAME, QTYPE_INFO, renameBlock, routesOf, BLOCK_NAMES, DECIDE_MODELS, type DecideQ, fromApi, NUM_TESTS, QTYPES, SURE, blockName, branchLabel, branchOf, type Block, type BlockKind, PAR_KINDS, PAR_MAX, PAR_MIN, exitsOf, optioned, RESULTS, TESTS, METHODS, OUT_KINDS, SCHEMA_KINDS, RETRY_KINDS, RETRY_MAX, inputsOf, inputText, type Workflow, type WorkflowItem, whenProblem, pauseKeys, type WorkHours, WORK_HOURS, type Pause } from '../../shared/workflow'
import { Icon, IconButton, Switch } from './ui'
import { EffortPick, ModelPicker, useAgentModels } from './ModelPicker'
import { BudgetField, type CallLink, dropBlock, dur, type Ext, freeId, KIND_COLOR, NEW_BLOCK, outHint, PastLine, ref, StatChips, Typed, varsHint, type WorkflowsApi } from './Workflows'

// W9: a wait block's form: For a length, Until a time, Hours (working or off), or its PR's checks; the working hours
// themselves edited here too (Settings' workHours, every workflow's)
const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
function WaitFor({ b, set, field, api }: { b: Block; set: (f: (x: Block) => void) => void; field: (label: string, el: React.ReactNode, hint?: string) => React.ReactNode; api: WorkflowsApi }) {
  const mode = b.pause ? (pauseKeys(b.pause)[0] ?? 'for') : 'checks'
  const first: Record<string, Pause> = { for: { for: '2h' }, until: { until: '18:00' }, hours: { hours: 'work' } }
  const to = (m: string) => set(x => void (m === 'checks' ? ((x.pause = undefined), (x.for = 'checks')) : ((x.for = undefined), (x.pause = first[m]))))
  const wh = api.workHours ?? WORK_HOURS
  const hours = (o: Partial<WorkHours>) => void api.setWorkHours?.({ ...wh, ...o })
  return (
    <>
      {field(
        'Waits',
        <div className="seg">
          {[['for', 'For'], ['until', 'Until'], ['hours', 'Hours'], ['checks', 'PR checks']].map(([k, l]) => (
            <button key={k} type="button" className={mode === k ? 'on' : ''} aria-pressed={mode === k} onClick={() => mode !== k && to(k)}>
              {l}
            </button>
          ))}
        </div>,
        mode === 'checks' ? undefined : 'Meanwhile the run holds no agent, tab or budget; its run’s row has Continue now',
      )}
      {mode === 'for' && field('How long', <Typed value={b.pause?.for ?? ''} placeholder="2h" onText={v => set(x => void (x.pause = { for: v.trim() }))} />, '30m, 2h, 3d: 30 days at most')}
      {mode === 'until' && field('Until', <Typed value={b.pause?.until ?? ''} placeholder="18:00" onText={v => set(x => void (x.pause = { until: v.trim() }))} />, '18:00 (the next one), tomorrow 9am, 2026-11-20 14:30, in this Mac’s time')}
      {mode === 'hours' && (
        <>
          {field(
            'Until',
            <select value={b.pause?.hours ?? 'work'} onChange={e => set(x => void (x.pause = { hours: e.target.value as 'work' | 'off' }))}>
              <option value="work">Working hours start (at once inside them)</option>
              <option value="off">Working hours end (at once outside them)</option>
            </select>,
          )}
          {field(
            'Working hours',
            <div className="row-buttons">
              {DAY_LETTERS.map((d, i) => (
                <button key={i} type="button" className={`btn small ${wh.days.includes(i) ? 'primary' : ''}`} aria-pressed={wh.days.includes(i)} aria-label={['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][i]} disabled={!api.setWorkHours} onClick={() => hours({ days: wh.days.includes(i) ? wh.days.filter(x => x !== i) : [...wh.days, i].sort() })}>
                  {d}
                </button>
              ))}
              <input type="time" value={wh.from} aria-label="From" disabled={!api.setWorkHours} onChange={e => e.target.value && hours({ from: e.target.value })} />
              <input type="time" value={wh.to} aria-label="To" disabled={!api.setWorkHours} onChange={e => e.target.value && hours({ to: e.target.value })} />
            </div>,
            'Yours, for every workflow',
          )}
        </>
      )}
    </>
  )
}

// U17: an agent block's model (its agent's list: ModelPicker) and effort (the model's own, else its agent's)
function ModelEffort({ ag, preset, model, effort, field, onModel, onEffort }: { ag: string; preset?: string; model?: string; effort?: string; field: (label: string, el: React.ReactNode) => React.ReactNode; onModel: (m?: string) => void; onEffort: (e?: string) => void }) {
  const got = useAgentModels(ag, preset)
  const efforts = effortsFor(got.items, ag, model)
  return (
    <>
      {field('Model', <ModelPicker agent={ag} preset={preset} value={model} onChange={onModel} placeholder="its default" />)}
      {field('Effort', efforts?.length || effort ? <EffortPick efforts={efforts} value={effort} onChange={onEffort} none="its default" /> : <span className="muted small">{efforts ? 'The model takes none' : 'its default'}</span>)}
    </>
  )
}

export function Inspector({ wf, flows = [], onCall, id, presets, actions, exts, edit, onPick, api, project, onDoom, stats, onTurnOn, events, onOpenRun }: { flows?: WorkflowItem[]; onCall?: CallLink; wf: Workflow; id: string | null; presets: Preset[]; actions: RunAction[]; exts: Ext[]; edit: (f: (w: Workflow) => void) => void; onPick: (id: string | null) => void; api: WorkflowsApi; project?: string; onDoom?: (id: string | null) => void; stats?: WorkflowItem['stats']; onTurnOn?: () => void; events?: WorkflowItem['events']; onOpenRun?: (id: string) => void }) {
  const b = wf.blocks.find(x => x.id === id)
  const used = b?.use ? findAction(actions, [], b.use) : undefined
  if (!b)
    return (
      <div className="wf-insp">
        {stats?.paused && (
          <div className="wf-paused">
            <b>Paused</b>: {stats.paused.why}. Events and its schedules don’t start it; Run still does.{' '}
            <button className="link" onClick={onTurnOn}>Turn on again</button>
          </div>
        )}
        {stats && (
          <div className="wf-stats">
            <StatChips s={stats} />
          </div>
        )}
        {stats?.past && <PastLine past={stats.past} budget={wf.budget} onFix={b => edit(w => void (w.budget = b))} />}
        <p className="wf-hint">Pick a block to change it. Drag blocks to move them; ⇧-click or a box dragged on the canvas picks several; Delete or ⌫ deletes what's picked (⌘Z brings it back). The sidebar's blocks go after the picked one (a click) or where you drop them.</p>
        <div className="wf-field">
          <label>Name</label>
          <Typed value={wf.name} onText={v => edit(w => void (w.name = v))} />
        </div>
        <div className="wf-field">
          <label>What it does</label>
          <Typed value={wf.desc ?? ''} onText={v => edit(w => void (w.desc = v || undefined))} />
        </div>
        <div className="wf-row2">
          <div className="wf-field">
            <label>Runs at once</label>
            <Typed type="number" min={1} max={99} value={wf.runs ?? 3} onText={v => edit(w => void (w.runs = Number(v) || undefined))} />
          </div>
          <div className="wf-field">
            <label>Agent turns per run</label>
            <Typed type="number" min={1} max={99} value={wf.turns ?? 30} onText={v => edit(w => void (w.turns = Number(v) || undefined))} />
          </div>
        </div>
        <div className="wf-field">
          <label>Starts on</label>
          <Typed list="wf-events" placeholder="only when you start it (or an event: pr.merged, custom.deploy…)" value={wf.on ?? ''} onText={v => edit(w => void (w.on = v.trim() || undefined))} />
          <datalist id="wf-events">{[...WIDGET_EVENTS, 'custom.*'].map(e => <option key={e} value={e} />)}</datalist>
        </div>
        {(!!wf.on || !!wf.when?.length) && ( // tests left without on: still show, to remove (check says so)
          <div className="wf-field">
            <label>Only when</label>
            {(wf.when ?? []).map((t, i) => (
              <div key={i} className="wf-when">
                <div className="wf-when-row">
                  <Typed value={t} aria-label={`Test ${i + 1}`} placeholder='event.pr.draft equals "false"' className={whenProblem(t) ? 'bad' : ''} onText={v => edit(w => void (w.when![i] = v))} />
                  <IconButton icon="x" title="Remove this test" onClick={() => edit(w => void (w.when = (l => (l.length ? l : undefined))(w.when!.filter((_, j) => j !== i))))} />
                </div>
                {whenProblem(t) && <span className="wf-hint wf-bad">{whenProblem(t)}</span>}
              </div>
            ))}
            <button className="link wf-when-add" onClick={() => edit(w => void (w.when = [...(w.when ?? []), '']))}>Add a test</button>
            <span className="wf-hint">The Case block’s tests on the event’s fields, e.g. <code>event.pr.draft equals "false"</code>. Every one must hold.</span>
          </div>
        )}
        {(!!wf.on || !!wf.busy) && (
          <div className="wf-field">
            <label>While running</label>
            <select value={wf.busy ?? ''} onChange={e => edit(w => void (w.busy = (e.target.value || undefined) as typeof w.busy))}>
              <option value="">Skip a new event</option>
              <option value="wait">Start the newest one after it</option>
              <option value="restart">Stop it and start again</option>
            </select>
            <span className="wf-hint">{wf.busy === 'restart' ? 'A run that did something others see (a ship, a merge, a webhook, a bot) isn’t stopped: the event waits for it.' : 'An event from a workspace whose run is still going.'}</span>
          </div>
        )}
        {wf.on && (
          <div className="wf-field">
            <label>Last {events?.length || ''} events</label>
            {events?.length ? (
              <ul className="wf-heard">
                {events.map(e => (
                  <li key={`${e.at}-${e.event}`} className={e.run ? 'ok' : e.why ? 'no' : ''}>
                    <span className="muted small">{ago(e.at)}</span> <code>{e.event}</code>{' '}
                    {e.run ? (
                      <button className="link" onClick={() => onOpenRun?.(e.run!)}>started</button>
                    ) : e.why ? (
                      <span className="wf-bad">not started: {e.why}</span>
                    ) : (
                      'starting…'
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <span className="wf-hint">None since Laki started. Run › <i>As if on an event</i> tries it with the last one or a sample.</span>
            )}
          </div>
        )}
        <div className="wf-field">
          <label>How freely its agents act</label>
          <select value={wf.perm ?? ''} onChange={e => edit(w => void (w.perm = e.target.value || undefined))}>
            <option value="">Their own: they ask first</option>
            {PERMS.claude!.map(([id, label, sub]) => (
              <option key={id} value={id}>{label}: {sub}</option>
            ))}
            {wf.perm && !PERMS.claude!.some(p => p[0] === wf.perm) && <option value={wf.perm}>{wf.perm}?</option>}
          </select>
          <span className="wf-hint">{wf.perm === 'bypassPermissions' ? 'Never asks: only you can start it, not an agent' : 'Every agent block’s (claude, codex) unless it says its own. Unattended, one that asks waits for you.'}</span>
        </div>
        <div className="wf-field">
          <label>Budget</label>
          <BudgetField budget={wf.budget} onBudget={b => edit(w => void (w.budget = b))} />
          <span className="wf-hint">A run’s working time (not while it waits for you) and its cost at API prices (AI calls, Claude’s and Codex’s turns); past either it asks: more, or stop.</span>
        </div>
        {(wf.tz !== undefined || wf.blocks.some(b => b.pause?.until !== undefined || b.pause?.hours)) && (
          <div className="wf-field">
            <label>Time zone of its waits</label>
            <Typed list="wf-zones" placeholder="this Mac's, or its schedule's" aria-label="Time zone of its waits" className={wf.tz && !zoneOf(wf.tz) ? 'bad' : ''} value={wf.tz ?? ''} onText={v => edit(w => void (w.tz = v.trim() ? (zoneOf(v) ?? v.trim()) : undefined))} />
            <datalist id="wf-zones">{Intl.supportedValuesOf('timeZone').map(z => <option key={z} value={z} />)}</datalist>
            <span className="wf-hint">Whose clock “until 18:00” and the working hours go by. A scheduled task’s own zone comes first.</span>
          </div>
        )}
        <div className="wf-field">
          <label>When a run is done</label>
          <select value={wf.done ?? ''} onChange={e => edit(w => void (w.done = e.target.value || undefined))}>
            <option value="">{wf.where === 'worktree' ? 'As usual: archive its worktree' : 'As usual: keep the workspace'}</option>
            {Object.entries(DONES).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
            {wf.done && !(wf.done in DONES) && <option value={wf.done}>{wf.done}?</option>}
          </select>
          <span className="wf-hint">Only a worktree the run made, once nothing is left uncommitted (Restore brings it back). A failed or stopped run’s stays.</span>
        </div>
      </div>
    )
  const set = (f: (x: Block) => void) => edit(w => f(w.blocks.find(x => x.id === b.id)!))
  const others = wf.blocks.filter(x => x.id !== b.id && x.kind !== 'start')
  const target = (value: string | undefined, onChange: (v: string | undefined) => void) => (
    <select value={value ?? ''} onChange={e => onChange(e.target.value || undefined)}>
      <option value="">nowhere</option>
      {others.map(o => (
        <option key={o.id} value={o.id}>{blockName(o)}</option>
      ))}
    </select>
  )
  const field = (label: string, el: React.ReactNode, hint?: string) => (
    <div className="wf-field">
      <label>{label}</label>
      {el}
      {hint && <span className="wf-hint">{hint}</span>}
    </div>
  )
  const text = (v: string | undefined, f: (x: Block, v: string) => void, area = false, ph = '') =>
    <Typed area={area} rows={area ? 5 : undefined} value={v ?? ''} placeholder={ph} onText={t => set(x => f(x, t))} />
  const agents = wf.blocks.filter(x => x.kind === 'agent' && x.id !== b.id)
  // what an agent, an AI call or a bot inside a parallel or a for-each block is asked. Read only, so two of a parallel's
  // never edit the run's worktree at once: an agent in plan mode, in a tab of its own, or a consult, with no tab
  const kidAsk = (c: Block, i: number) =>
    (c.kind === 'agent' || c.kind === 'llm' || c.kind === 'bot') && (
      <>
        {c.kind === 'bot' && <Typed value={c.bot ?? ''} placeholder="Reviewer" aria-label="Which bot" onText={v => set(x => void (x.children![i].bot = v.trim() || undefined))} />}
        <Typed area rows={2} value={c.text ?? ''} placeholder="Its prompt" aria-label="Its prompt" onText={v => set(x => void (x.children![i].text = v || undefined))} />
        {c.kind === 'agent' && !c.consult && (
          <Switch className="switch-row" on={c.perm === 'plan'} onChange={v => set(x => void (x.children![i].perm = v ? 'plan' : undefined))}>
            Read only (plan mode)
          </Switch>
        )}
        {c.kind === 'agent' && (
          <Switch className="switch-row" on={!!c.consult} onChange={v => set(x => void Object.assign(x.children![i], v ? { consult: true, perm: undefined, fast: undefined, subagents: undefined, session: undefined, use: undefined } : { consult: undefined }))}>
            A consult: one answer, no tab, it only reads
          </Switch>
        )}
      </>
    )
  // an agent block's: its preset's agent, its permission modes, the workflow's as it applies to it
  const prof = presets.find(p => p.name === (b.agent ?? 'claude'))
  const ag = (prof?.agent ?? b.agent ?? 'claude') as Agent
  const perms = PERMS[ag] ?? []
  const wfPerm = perms.length ? permWords(wf.perm, false, ag) : ''
  const profPerm = perms.length ? permWords(prof?.perm, false, ag) : '' // the profile's, when the block and the workflow say none
  return (
    <div className="wf-insp">
      <div className="wf-insp-head" style={{ ['--kc' as string]: `var(--tc-${KIND_COLOR[b.kind]})` }}>
        <span className="k">{BLOCK_NAMES[b.kind]}</span>
        <code>{b.id}</code>
        <span className="grow" />
        {b.kind !== 'start' && (
          <span className="wf-doom" onPointerEnter={() => onDoom?.(b.id)} onPointerLeave={() => onDoom?.(null)}>
            <IconButton icon="trash" title="Remove this block" className="danger" onClick={() => (onDoom?.(null), edit(w => dropBlock(w, b.id)), onPick(null))} />
          </span>
        )}
      </div>
      {b.kind === 'start' &&
        field(
          'Task',
          <select value={b.input ?? 'task?'} onChange={e => set(x => void (x.input = e.target.value as Block['input']))}>
            <option value="task">Required</option>
            <option value="task?">Optional</option>
            <option value="none">None: Run asks for no task</option>
          </select>,
          'What Run’s Task box is: {{task}} is what was typed (empty without one)',
        )}
      {b.kind === 'start' && field('Inputs', text(b.inputs?.map(inputText).join(', '), (x, v) => (x.inputs = v.trim() ? inputsOf(v) : undefined), false, 'issue:number, base:branch=main, size:choice(s|m|l)=m'), 'Besides the task, what Run asks for: name, ? when optional, :number, :branch or :choice(a|b), =its default. Each is {{inputs.<name>}}; a scheduled run takes the defaults.')}
      {b.kind !== 'start' && field('Name', text(b.name, (x, v) => (x.name = v || undefined), false, b.id))}
      {b.kind !== 'start' && <IdField key={b.id} id={b.id} rename={to => (edit(w => void renameBlock(w, b.id, to)), onPick(to))} check={to => renameBlock(JSON.parse(JSON.stringify(wf)), b.id, to)} />}
      {b.kind === 'agent' && (
        <>
          <div className="wf-row2">
            {field(
              'Agent',
              <select value={b.agent ?? 'claude'} onChange={e => set(x => void (x.agent = e.target.value))}>
                {[...new Set([...presets.filter(p => p.agent !== 'command').map(p => p.name), b.agent ?? 'claude'])].map(n => (
                  <option key={n}>{n}</option>
                ))}
              </select>,
            )}
            {field(
              'Session',
              <select value={b.consult ? '@consult' : (b.session ?? 'run')} onChange={e => set(x => (v => void (v === '@consult' ? Object.assign(x, { consult: true, session: undefined, perm: undefined, fast: undefined, subagents: undefined, use: undefined }) : Object.assign(x, { consult: undefined, session: v === 'run' ? undefined : v })))(e.target.value))}>
                <option value="run">The run’s tab</option>
                <option value="new">A tab of its own</option>
                <option value="@consult">No tab: a consult, it only reads</option>
                {agents.map(a => (
                  <option key={a.id} value={a.id}>{blockName(a)}’s tab</option>
                ))}
              </select>,
            )}
          </div>
          <div className="wf-row2">
            <ModelEffort ag={prof?.agent === 'command' ? (prof.acp ? 'acp' : 'command') : ag} preset={prof?.name} model={b.model} effort={b.effort} field={field} onModel={m => set(x => void (x.model = m))} onEffort={e => set(x => void (x.effort = e))} />
          </div>
          {!b.consult && (perms.length > 0 || b.perm) &&
            field(
              'How freely it acts',
              <select value={b.perm ?? ''} onChange={e => set(x => void (x.perm = e.target.value || undefined))}>
                <option value="">{wfPerm ? `The workflow’s: ${wfPerm}` : profPerm ? `Its profile’s: ${profPerm}` : 'The agent’s own: it asks first'}</option>
                {perms.map(([id, label, sub]) => (
                  <option key={id} value={id}>{label}: {sub}</option>
                ))}
                {b.perm && !perms.some(p => p[0] === b.perm) && <option value={b.perm}>{b.perm}? ({ag} hasn’t it)</option>}
              </select>,
              neverAsks(prof?.agent ?? ag, permOf(wf, b, ag) ?? prof?.perm, prof?.args) ? 'Never asks: an agent can’t start this workflow, only you' : 'Unattended, an agent that asks waits for you. Blocks sharing its tab need the same.',
            )}
          {!b.consult && (FAST[ag] || b.fast) && (
            <Switch className="switch-row" on={!!b.fast} onChange={v => set(x => void (x.fast = v || undefined))}>
              Fast mode: more speed, more usage{!b.fast && prof?.fast ? ' (on in its profile)' : ''}
            </Switch>
          )}
          {!b.consult && (SUBAGENTS[ag] || b.subagents) && field('Max subagents at once', <Typed type="number" min={1} max={SUBAGENTS_MAX} value={b.subagents ?? ''} placeholder={prof?.subagents ? `its profile’s: ${prof.subagents}` : 'the agent’s'} onText={v => set(x => void (x.subagents = subagentsOk(Number(v)) ? Number(v) : undefined))} />)}
          {field('Timeout (minutes)', <Typed type="number" min={1} value={b.timeout ?? AGENT_TIMEOUT} onText={v => set(x => void (x.timeout = Number(v) && Number(v) !== AGENT_TIMEOUT ? Number(v) : undefined))} />, 'No answer by then: Esc, and its error way. Time it waits for you doesn’t count; silent 10 min, Laki checks in once, then asks you')}
          {!b.consult && field(
            'Agent action',
            <select
              value={used ? ref(used) : (b.use ?? '')}
              onChange={e => {
                const a = actions.find(x => ref(x) === e.target.value)
                set(x => {
                  x.use = a && ref(a)
                  if (a && a.target !== 'any' && presets.some(p => p.name === a.target)) x.agent = a.target
                })
              }}
            >
              <option value="">None: the prompt below</option>
              {actions.map(a => (
                <option key={ref(a)} value={ref(a)}>{a.slug && a.slug !== a.name ? `${a.name} · ${a.slug}` : a.name}</option>
              ))}
              {b.use && !used && <option value={b.use}>{b.use} (not found)</option>}
            </select>,
            b.use ? (used?.text.split('\n')[0].slice(0, 140) ?? 'No such action here: Settings › Actions, or the project’s') : actions.length ? 'One of Run ▾’s, by its slug: its prompt goes first' : 'Run ▾’s agent actions show here: Settings › Actions',
          )}
          {field(b.use ? 'More for it (after the action’s prompt)' : 'Prompt', text(b.text, (x, v) => (x.text = v || undefined), true), '{{task}}, {{answer}}, {{steps.<id>.answer}}, {{steps.<id>.output}}, {{pr.url}}')}
          <Switch className="switch-row" on={!!b.json || !!b.schema} disabled={!!b.schema} onChange={v => set(x => void (x.json = v || undefined))}>
            JSON mode
          </Switch>
          <span className="wf-hint">{b.schema ? 'Its answer is JSON that matches its output schema, below.' : b.json ? `It’s told to end with one JSON object or list (a \`\`\`json block); {{steps.${b.id}.answer}} is that JSON: bare in an AI decision’s state, json('steps.${b.id}.answer') in a Case’s JS. No JSON in it: its words, said in the log.` : 'Its answer is its last message. On: one JSON object or list, for the blocks after it to read.'}</span>
        </>
      )}
      {b.kind === 'run' && (
        <>
          {field('Command', text(b.cmd, (x, v) => (x.cmd = v), false, 'npm test'), 'In the run’s folder; its exit code picks ok or fail. Variables are quoted.')}
          {field('Timeout (minutes)', <Typed type="number" min={1} value={b.timeout ?? 10} onText={v => set(x => void (x.timeout = Number(v) || undefined))} />)}
        </>
      )}
      {b.kind === 'each' && (
        <>
          {field('Items', text(b.items, (x, v) => (x.items = v), true, '{{steps.list.answer}}'), 'A JSON list, or a line each: an earlier block’s answer or output')}
          {field('Each one as', <Typed value={b.as ?? ''} placeholder="item" onText={v => set(x => void (x.as = v.trim() || undefined))} />, `Its blocks read it as {{${b.as || 'item'}}} (an object’s fields as {{${b.as || 'item'}.name}}): outside text, fenced for agents`)}
          {field(`At most (1 to ${EACH_CAP})`, <Typed type="number" min={1} max={EACH_CAP} value={b.limit ?? EACH_MAX} onText={v => set(x => void (x.limit = Number(v) && Number(v) !== EACH_MAX ? Number(v) : undefined))} />, 'A longer list is cut there, and the log says so')}
          <Switch className="switch-row" on={!!b.goOn} onChange={v => set(x => void (x.goOn = v || undefined))}>
            Go on past a failing item (off: it stops there, its fail way goes on)
          </Switch>
          <div className="wf-field">
            <label>For each item, in order (1 to {EACH_BODY})</label>
            {(b.children ?? []).map((c, i) => (
              <div key={i} className="wf-kid-edit">
                <IdField key={c.id} id={c.id} rename={to => edit(w => void renameBlock(w, c.id, to))} check={to => renameBlock(JSON.parse(JSON.stringify(wf)), c.id, to)} />
                <div className="wf-kid-row">
                  <select value={c.kind} aria-label="What it is" onChange={e => set(x => void (x.children![i] = (({ name: _, ...d }) => ({ id: c.id, kind: e.target.value as BlockKind, ...JSON.parse(JSON.stringify(d)), ...(e.target.value === 'call' && { with: { task: `{{${b.as || 'item'}}}` } }) }))(NEW_BLOCK[e.target.value as BlockKind])))}>
                    {EACH_KINDS.map(k => (
                      <option key={k} value={k}>{BLOCK_NAMES[k]}</option>
                    ))}
                  </select>
                  <IconButton icon="x" title="Remove it" disabled={(b.children?.length ?? 0) <= 1} onClick={() => set(x => void x.children!.splice(i, 1))} />
                </div>
                {kidAsk(c, i)}
                {c.kind === 'run' && <Typed value={c.cmd ?? ''} placeholder="npm test" aria-label="Its command" onText={v => set(x => void (x.children![i].cmd = v))} />}
                {c.kind === 'webhook' && <Typed value={c.url ?? ''} placeholder="https://example.com/hook" aria-label="Its URL" onText={v => set(x => void (x.children![i].url = v.trim()))} />}
                {c.kind === 'call' && (
                  <>
                    <Typed list="wf-each-calls" value={c.workflow ?? ''} placeholder="its id or name" aria-label="Which workflow" onText={v => set(x => void (x.children![i].workflow = v.trim() || undefined))} />
                    <Typed value={c.with?.task ?? ''} placeholder={`Its task: {{${b.as || 'item'}}}`} aria-label="Its task" onText={v => set(x => (k => void ((k.with = { ...k.with, task: v }), v || delete k.with.task, Object.keys(k.with).length || delete k.with))(x.children![i]))} />
                    <Switch className="switch-row" on={!!c.confirmEach} onChange={v => set(x => void (x.children![i].confirmEach = v || undefined))}>
                      Its ships, merges and approvals ask for every item
                    </Switch>
                  </>
                )}
              </div>
            ))}
            <datalist id="wf-each-calls">{flows.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</datalist>
            {(b.children?.length ?? 0) < EACH_BODY && (
              <button type="button" className="ghost" onClick={() => edit(w => void (w.blocks.find(x => x.id === b.id)!.children ??= []).push({ id: freeId(w, 'step'), kind: 'run', cmd: `echo "{{${b.as || 'item'}}}"` }))}>
                Add one
              </button>
            )}
            <span className="wf-hint">More of a kind (a model, out: names, confirm: each for an outward action) in the file</span>
          </div>
        </>
      )}
      {b.kind === 'parallel' && (
        <>
          {field(
            'Goes on',
            <select value={b.join ?? 'all'} onChange={e => set(x => void (x.join = e.target.value === 'any' ? 'any' : undefined))}>
              <option value="all">When every one is ok (all)</option>
              <option value="any">With the first that’s ok (any)</option>
            </select>,
            'They start together; the rest are stopped as it goes on. Each one’s output is its own: {{steps.<its id>.output}}',
          )}
          <div className="wf-field">
            <label>At once ({PAR_MIN} to {PAR_MAX})</label>
            {(b.children ?? []).map((c, i) => (
              <div key={i} className="wf-kid-edit">
                <IdField key={c.id} id={c.id} rename={to => edit(w => void renameBlock(w, c.id, to))} check={to => renameBlock(JSON.parse(JSON.stringify(wf)), c.id, to)} />
                <div className="wf-kid-row">
                  <select value={c.kind} aria-label="What it is" onChange={e => set(x => void (x.children![i] = (({ name: _, ...d }) => ({ id: c.id, kind: e.target.value as BlockKind, ...JSON.parse(JSON.stringify(d)) }))(NEW_BLOCK[e.target.value as BlockKind])))}>
                    {PAR_KINDS.map(k => (
                      <option key={k} value={k}>{BLOCK_NAMES[k]}</option>
                    ))}
                  </select>
                  <IconButton icon="x" title="Remove it" disabled={(b.children?.length ?? 0) <= PAR_MIN} onClick={() => set(x => void x.children!.splice(i, 1))} />
                </div>
                {c.kind === 'run' && <Typed value={c.cmd ?? ''} placeholder="npm test" aria-label="Its command" onText={v => set(x => void (x.children![i].cmd = v))} />}
                {kidAsk(c, i)}
                {c.kind === 'webhook' && <Typed value={c.url ?? ''} placeholder="https://example.com/hook" aria-label="Its URL" onText={v => set(x => void (x.children![i].url = v.trim()))} />}
              </div>
            ))}
            {(b.children?.length ?? 0) < PAR_MAX && (
              <button type="button" className="ghost" onClick={() => edit(w => void (w.blocks.find(x => x.id === b.id)!.children ??= []).push({ id: freeId(w, 'step'), kind: 'run', cmd: 'echo ok' }))}>
                Add one
              </button>
            )}
            <span className="wf-hint">More of a kind (a model, headers, a timeout) in the file</span>
          </div>
        </>
      )}
      {b.kind === 'call' && (
        <>
          {field(
            'Workflow',
            <>
              <Typed list="wf-calls" value={b.workflow ?? ''} placeholder="its id or name" onText={v => set(x => void (x.workflow = v.trim() || undefined))} />
              <datalist id="wf-calls">{flows.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</datalist>
            </>,
            `${flows.length ? '' : 'None to run yet: '}another of yours (a project’s: of its project’s), run inside this run: its workspace, budget and log`,
          )}
          {b.workflow && (l => l && <button type="button" className="link" onClick={l.open}>Open {l.name}</button>)(onCall?.(b.workflow))}
          {field('Its task', text(b.with?.task, (x, v) => void (v ? (x.with = { ...x.with, task: v }) : x.with && (delete x.with.task, Object.keys(x.with).length || delete x.with)), false, '{{task}}'), varsHint(wf, b))}
          {field(
            'Its values',
            <Typed
              area
              rows={2}
              value={Object.entries(b.with ?? {}).filter(([k]) => k !== 'task').map(([k, v]) => `${k}: ${v}`).join('\n')}
              placeholder="who: {{steps.plan.answer}}"
              onText={v =>
                set(x => {
                  const lines = Object.fromEntries(v.split('\n').flatMap(l => (m => (m ? [[m[1], m[2].trim()]] : []))(/^\s*([A-Za-z_][\w-]{0,40})\s*:\s?(.*)$/.exec(l))))
                  const w = { ...(x.with?.task !== undefined && { task: x.with.task }), ...lines }
                  x.with = Object.keys(w).length ? w : undefined
                })
              }
            />,
            'A line each, NAME: value: its variables ({{vars.NAME}}) and inputs. What its blocks name with out: comes back as {{steps.' + b.id + '.<name>}}, its end’s words as {{steps.' + b.id + '.output}}',
          )}
        </>
      )}
      {b.kind === 'bot' && (
        <>
          {field('Bot', text(b.bot, (x, v) => (x.bot = v.trim() || undefined), false, 'its name'), 'One of your bots: the run asks it in its chat as this workflow’s request (never your word); it counts in its spend a day and the run’s budget')}
          {field('Ask', text(b.text, (x, v) => (x.text = v || undefined), true), `Values go to it as data. Its answer: {{steps.${b.id}.answer}}. ${varsHint(wf, b)}`)}
          {field('Timeout (minutes)', <Typed type="number" min={1} value={b.timeout ?? ''} placeholder="none" onText={v => set(x => void (x.timeout = Number(v) || undefined))} />)}
        </>
      )}
      {b.kind === 'llm' && (
        <>
          {field('Model', text(b.model, (x, v) => (x.model = v.trim() || undefined), false, 'Settings › AI’s'), 'An OpenRouter model, e.g. anthropic/claude-sonnet-4.5. Its key: Settings › AI')}
          {field('Prompt', text(b.text, (x, v) => (x.text = v || undefined), true), `One call, no tools: ${varsHint(wf, b)}`)}
          {field('System prompt', <Typed area rows={2} value={b.system ?? ''} placeholder="Optional: who it is, how it answers" onText={v => set(x => void (x.system = v.trim() ? v.replace(/\s*\n\s*/g, ' ') : undefined))} />)}
          <Switch className="switch-row" on={!!b.schema || (b.json ?? !!b.out?.length)} disabled={!!b.schema} onChange={v => set(x => void (x.json = v === !!x.out?.length ? undefined : v))}>
            JSON mode
          </Switch>
          <span className="wf-hint">{b.schema ? 'Its answer is JSON that matches its output schema, below.' : (b.json ?? !!b.out?.length) ? `Its answer is one JSON object (OpenRouter’s response_format). Outputs below take its keys; a Case’s JS reads it with json('steps.${b.id}.answer').` : 'Its answer is text. On: one JSON object (on by itself with Outputs).'}</span>
          <div className="wf-row2">
            {field('Temperature', <Typed type="number" min={0} max={2} value={b.temperature ?? ''} placeholder="its default" onText={v => set(x => void (x.temperature = v === '' || Number.isNaN(Number(v)) ? undefined : Math.min(2, Math.max(0, Number(v)))))} />)}
            {field('Timeout (minutes)', <Typed type="number" min={1} value={b.timeout ?? 2} onText={v => set(x => void (x.timeout = Number(v) || undefined))} />)}
          </div>
        </>
      )}
      {b.kind === 'decide' && <DecideFields key={`q:${b.id}`} wf={wf} b={b} set={set} />}
      {b.kind === 'popup' && (
        <>
          {field('Title', text(b.title, (x, v) => (x.title = v.trim() || undefined), false, 'Done: {{task}}'))}
          {field('Shows', text(b.text, (x, v) => (x.text = v || undefined), true), `HTML when it starts with <, else Markdown; scrollable, with Close. ${varsHint(wf, b)}`)}
          {field('Files', text(b.files, (x, v) => (x.files = v.trim() || undefined), false, 'report.html, before.png'), 'Shown in it: paths in the workspace or its storage folder, comma-separated. {{vars}} too')}
          {(b.files || b.compare) && (
            <Switch className="switch-row" on={!!b.compare} onChange={v => set(x => void (x.compare = v || undefined))}>
              Two pictures side by side: before, after
            </Switch>
          )}
          <SchemaFields key={`f:${b.id}`} b={b} set={set} toast={api.toast} form />
          <NotifyFields b={b} set={set} api={api} what="as it shows the window" />
        </>
      )}
      {b.kind === 'webhook' && (
        <>
          <div className="wf-row2">
            {field(
              'Method',
              <select value={b.method ?? 'POST'} onChange={e => set(x => void (x.method = e.target.value === 'POST' ? undefined : (e.target.value as Block['method'])))}>
                {METHODS.map(m => (
                  <option key={m}>{m}</option>
                ))}
              </select>,
            )}
            {field('Timeout (minutes)', <Typed type="number" min={1} value={b.timeout ?? 2} onText={v => set(x => void (x.timeout = Number(v) || undefined))} />)}
          </div>
          {field('URL', text(b.url, (x, v) => (x.url = v.trim()), false, 'https://example.com/hook'), '{{vars}} too; ok on a 2xx answer')}
          {field('Headers', <Typed area rows={2} value={(b.headers ?? []).join('\n')} placeholder="Authorization: Bearer {{env.API_TOKEN}}" onText={v => set(x => void (x.headers = (l => (l.length ? l : undefined))(v.split('\n').map(h => h.trim()).filter(Boolean))))} />, 'One per line. {{env.NAME}}: Settings’ or the project’s env, for a secret (never in the log)')}
          {(b.method ?? 'POST') !== 'GET' && (
            <>
              {field(
                'Body',
                <select value={b.from !== undefined ? 'file' : b.text !== undefined ? 'text' : 'vars'} onChange={e => set(x => void ((x.from = e.target.value === 'file' ? x.from || 'report.html' : undefined), (x.text = e.target.value === 'text' ? x.text || '{"text": "{{steps.work.answer}}"}' : undefined)))}>
                  <option value="vars">The run’s variables, as JSON</option>
                  <option value="text">Text or JSON</option>
                  <option value="file">A file of the workspace</option>
                </select>,
              )}
              {b.text !== undefined && field('Text', text(b.text, (x, v) => (x.text = v), true), `JSON when it starts with { or [: values go in escaped. ${varsHint(wf, b)}`)}
              {b.from !== undefined && field('File', text(b.from, (x, v) => (x.from = v), false, 'report.pdf'), 'A path in the workspace ({{steps.<id>.<name>}} too), sent as it is')}
            </>
          )}
        </>
      )}
      {(b.kind === 'llm' || b.kind === 'decide' || b.kind === 'webhook') && <TestBlock key={`t:${b.id}`} b={b} api={api} project={project} own={wf.vars} />}
      {RETRY_KINDS.includes(b.kind) && (
        <div className="wf-row2">
          {field(
            'Tries again',
            <Typed type="number" min={0} max={RETRY_MAX} value={b.retry ?? 0} onText={v => set(x => {
              const n = Math.round(Number(v))
              x.retry = n > 0 ? Math.min(RETRY_MAX, n) : undefined
              if (!x.retry) x.retryOn = undefined
            })} />,
            b.retry ? `On ${b.kind === 'run' ? 'fail' : 'error'}: again after 10 s, then 60 s; then that way` : `0: ${b.kind === 'run' ? 'fail' : 'error'} goes its way at once`,
          )}
          {b.kind === 'run' && !!b.retry && field('Only on exit codes', <Typed value={(b.retryOn ?? []).join(', ')} placeholder="any but 0" onText={v => set(x => void (x.retryOn = (c => (c.length ? c : undefined))(v.split(/[\s,]+/).filter(Boolean).map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 255))))} />, 'e.g. 1, 75')}
        </div>
      )}
      {OUT_KINDS.includes(b.kind) && field('Outputs', <Typed value={(b.out ?? []).join(', ')} placeholder="title, summary, files" onText={v => set(x => void (x.out = (n => (n.length ? n : undefined))(v.split(/[\s,]+/).filter(Boolean))))} />, outHint(b))}
      {b.kind === 'run' && !b.retry &&
        field(
          'Cut off by a restart of Laki',
          <select value={b.restart ?? 'ask'} onChange={e => set(x => void (x.restart = e.target.value === 'again' ? 'again' : undefined))}>
            <option value="ask">the run asks you</option>
            <option value="again">runs again by itself</option>
          </select>,
          b.restart ? 'For tests or a build: nothing breaks if it runs twice' : 'A deploy or a migration never runs twice unasked',
        )}
      {b.kind === 'run' && !!b.out?.length &&
        field(
          'Outputs from',
          <select value={b.outFrom ?? 'both'} onChange={e => set(x => void (x.outFrom = e.target.value === 'stdout' ? 'stdout' : undefined))}>
            <option value="both">stdout and stderr</option>
            <option value="stdout">stdout only</option>
          </select>,
        )}
      {SCHEMA_KINDS.includes(b.kind) && <SchemaFields key={`s:${b.id}`} b={b} set={set} toast={api.toast} />}
      {b.kind === 'ask' && (
        <>
          {field('Question', text(b.question, (x, v) => (x.question = v)))}
          {field('Show with it', text(b.show, (x, v) => (x.show = v || undefined), false, '{{steps.plan.answer}}'), 'What you typed with your pick is {{answer}}.')}
          <div className="wf-row2">
            {field('No answer within', <Typed value={b.deadline ? askWait(b.deadline) : ''} placeholder="never: 2h, 90" onText={v => set(x => void (x.deadline = (n => (typeof n === 'number' ? n : undefined))(v.trim() ? askMinutes(v) : '')))} />, 'Then it takes the option below; time it waits doesn’t count toward its budget')}
            {field(
              'Then take',
              <select value={b.fallback ?? ''} onChange={e => set(x => void (x.fallback = e.target.value || undefined))}>
                <option value="">none</option>
                {(b.options ?? []).map(o => (
                  <option key={o.label}>{o.label}</option>
                ))}
              </select>,
              'The safe way: never one that ships, merges or archives',
            )}
          </div>
          {b.deadline !== undefined && field('Remind me before (minutes)', <Typed value={b.remind ? askWait(b.remind) : ''} placeholder="none: 30" onText={v => set(x => void (x.remind = (n => (typeof n === 'number' ? n : undefined))(v.trim() ? askMinutes(v) : '')))} />, 'A notification then, and a push with its choices, as its first ask (phone pushes or Telegram)')}
        </>
      )}
      {b.kind === 'choice' && (
        <>
          {field('Of', text(b.of, (x, v) => (x.of = v.trim())), 'A variable (steps.review.answer) or a block’s id')}
          <div className="wf-row2">
            {field(
              'Test',
              <select value={b.test ?? 'contains'} onChange={e => set(x => void (x.test = e.target.value as Block['test']))}>
                {TESTS.filter(t => t !== 'js').map(t => (
                  <option key={t}>{t}</option>
                ))}
              </select>,
            )}
            {field('Value', text(b.value, (x, v) => (x.value = v)))}
          </div>
        </>
      )}
      {b.kind === 'case' && field('Of', text(b.of, (x, v) => (x.of = v.trim() || undefined), false, 'steps.classify.answer'), 'What its branches test (a branch may name its own); the first that holds wins, else the last. Numbers: >= 0.8 (a decision’s .p); JS: anything')}
      {b.kind === 'action' && (
        <>
          {field(
            'Action',
            <select value={b.action ?? 'ship'} onChange={e => set(x => void (x.action = e.target.value))}>
              {Object.entries(ACTIONS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>,
          )}
          {b.action === 'ship' && field('Commit message', text(b.text, (x, v) => (x.text = v), false, '{{task}}'))}
          {['ship', 'approve', 'merge', 'archive'].includes(b.action ?? 'ship') && (
            <Switch className="switch-row" on={b.confirm !== false} onChange={v => set(x => void (x.confirm = v ? undefined : false))}>
              Ask me first
            </Switch>
          )}
        </>
      )}
      {b.kind === 'wait' && <WaitFor b={b} set={set} field={field} api={api} />}
      {b.kind === 'wait' && !b.pause && field('Timeout (minutes)', <Typed type="number" min={1} value={b.timeout ?? 60} onText={v => set(x => void (x.timeout = Number(v) || undefined))} />, `Until its PR’s checks pass or fail. On fail, {{steps.${b.id}.output}} names the failed checks and {{steps.${b.id}.log}} is the end of their GitHub Actions logs, for an agent block after it`)}
      {b.kind === 'save' && (
        <>
          {field(
            'Saves',
            <select
              value={b.link !== undefined ? 'link' : b.from !== undefined ? 'from' : 'text'}
              onChange={e =>
                set(x => {
                  const m = e.target.value
                  x.from = m === 'from' ? x.from || 'report.html' : undefined
                  x.link = m === 'link' ? x.link || '{{pr.url}}' : undefined
                  if (m !== 'text') x.text = undefined
                  if (x.from) x.file = x.from.split('/').filter(Boolean).pop() // named as it is: its extension kept
                  else if (x.link) x.file = 'Pull request'
                })
              }
            >
              <option value="text">Text</option>
              <option value="from">A file or folder of the workspace</option>
              <option value="link">A link</option>
            </select>,
          )}
          {field(b.link !== undefined ? 'Its name' : 'As', text(b.file, (x, v) => (x.file = v), false, b.link !== undefined ? 'Pull request' : 'notes.md'), b.link !== undefined ? 'Kept as <name>.url: the Artifacts list links first' : 'In the workspace’s storage folder (its Artifacts)')}
          {b.from !== undefined && field('From', text(b.from, (x, v) => (x.from = v), false, 'report.html'), 'A path in the workspace, {{vars}} too')}
          {b.link !== undefined && field('Link', text(b.link, (x, v) => (x.link = v), false, '{{pr.url}}'), 'An http(s) URL, {{vars}} too')}
          {b.from === undefined && b.link === undefined && field('Text', text(b.text, (x, v) => (x.text = v), true), '{{steps.<id>.answer}}: an agent’s answer')}
        </>
      )}
      {b.kind === 'extension' &&
        field(
          'Extension',
          <select value={b.extension ?? ''} onChange={e => set(x => void (x.extension = e.target.value))}>
            <option value="">Pick one…</option>
            {[...exts.filter(x => x.every !== undefined || x.id === b.extension), ...(b.extension && !exts.some(x => x.id === b.extension) ? [{ id: b.extension, name: `${b.extension} (not here)`, on: false }] : [])].map(x => (
              <option key={x.id} value={x.id}>
                {x.name}
                {x.on ? '' : ' (off: turn it on to run)'}
              </option>
            ))}
          </select>,
          `Fetched now, then {{steps.${b.id}.data}} and each field of it, {{steps.${b.id}.<field>}}. Only one that's turned on runs`,
        )}
      {b.kind === 'end' && (
        <>
          {field(
            'Result',
            <select value={b.result ?? 'success'} onChange={e => set(x => void (x.result = e.target.value as Block['result']))}>
              {RESULTS.map(r => (
                <option key={r}>{r}</option>
              ))}
            </select>,
          )}
          <NotifyFields b={b} set={set} api={api} what="as the run ends here" />
          {(b.notify || b.popover || b.modal) && field('What it says', text(b.text, (x, v) => (x.text = v || undefined), false, blockName(b)), `{{vars}} too, e.g. {{pr.url}}; empty: “${blockName(b)}”. ${varsHint(wf, b)}`)}
        </>
      )}
      {b.kind !== 'end' && <div className="wf-sub">Where it goes</div>}
      {b.kind === 'decide' &&
        field(
          'Ways out',
          <select value={b.route ?? ''} onChange={e => set(x => void ((x.route = e.target.value || undefined), x.route || (x.options = undefined)))}>
            <option value="">One: ok (then a Case routes)</option>
            {(b.qs ?? []).map(q => (
              <option key={q.name} value={q.name}>{`A line per answer of ${q.name}`}</option>
            ))}
          </select>,
          b.route ? `Its answer to ${b.route} picks the line; not sure, it asks you first, then goes your way.` : 'Or a line for each answer of one question.',
        )}
      {b.kind === 'case' ? (
        <>
          {(b.options ?? []).map((o, i) => {
            const go = target(o.to, v => set(x => void (x.options![i].to = v)))
            const br = branchOf(o.label)
            if (br === 'else')
              return (
                <div key={i} className="wf-exit">
                  <span className="wf-exit-name">else</span>
                  <span>→</span>
                  {go}
                </div>
              )
            const cur = br ?? { test: 'contains' as const, value: '' }
            const put = (c: Partial<typeof cur>) => set(x => void (x.options![i].label = branchLabel({ ...cur, ...c })))
            return (
              <div key={i} className="wf-branch">
                <div className="wf-exit">
                  <span className="wf-exit-name">{i ? 'elsif' : 'if'}</span>
                  {cur.test === 'js' ? <span className="wf-hint grow">a JS expression: vars, num(name), json(name)</span> : <Typed value={cur.of ?? ''} placeholder={b.of || 'a variable'} aria-label="Its variable" onText={v => put({ of: v.trim() || undefined })} />}
                  {(b.options?.length ?? 0) > 2 && <IconButton icon="x" title="Remove this branch" onClick={() => set(x => void x.options!.splice(i, 1))} />}
                </div>
                <div className="wf-exit">
                  <select className="wf-test" value={cur.test} aria-label="Its test" onChange={e => put({ test: e.target.value as typeof cur.test, ...(e.target.value === 'js' && { of: undefined, value: cur.test === 'js' ? cur.value : `vars['${cur.of || b.of || 'answer'}'] === 'yes'` }), ...(NUM_TESTS.includes(e.target.value) && !NUM_TESTS.includes(cur.test) && { value: '0.5' }) })}>
                    {TESTS.map(t => (
                      <option key={t} value={t}>{t === 'js' ? 'JS' : t}</option>
                    ))}
                  </select>
                  <Typed value={cur.value} placeholder={cur.test === 'js' ? "num('steps.triage.urgent.p') > 0.8" : NUM_TESTS.includes(cur.test) ? '0.8' : 'text'} aria-label="Its text" className={cur.test === 'js' ? 'wf-mono' : undefined} onText={v => put({ value: v })} />
                </div>
                <div className="wf-exit">
                  <span>→</span>
                  {go}
                </div>
              </div>
            )
          })}
          <div className="wf-exit">
            <button
              className="btn small"
              onClick={() =>
                set(x => {
                  const l = (x.options ??= [])
                  const at = l.length && branchOf(l.at(-1)!.label) === 'else' ? l.length - 1 : l.length
                  l.splice(at, 0, { label: branchLabel({ test: 'contains', value: `branch ${at + 1}` }) })
                })
              }
            >
              <Icon name="plus" size={11} /> Branch
            </button>
            {!(b.options ?? []).some(o => branchOf(o.label) === 'else') && (
              <button className="btn small" onClick={() => set(x => void (x.options ??= []).push({ label: 'else' }))}>
                <Icon name="plus" size={11} /> Else
              </button>
            )}
          </div>
        </>
      ) : optioned(b.kind) ? (
        <>
          {(b.options ?? []).map((o, i) => (
            <div key={i} className="wf-exit">
              <Typed value={o.label} disabled={b.kind === 'choice'} onText={v => set(x => void (x.options![i].label = v))} />
              <span>→</span>
              {target(o.to, v => set(x => void (x.options![i].to = v)))}
              {b.kind === 'ask' && (b.options?.length ?? 0) > 2 && <IconButton icon="x" title="Remove this option" onClick={() => set(x => void x.options!.splice(i, 1))} />}
            </div>
          ))}
          {b.kind === 'ask' && (
            <button className="btn small" onClick={() => set(x => void (x.options ??= []).push({ label: `Option ${(x.options?.length ?? 0) + 1}` }))}>
              <Icon name="plus" size={11} /> Option
            </button>
          )}
          {b.kind === 'choice' && <span className="wf-hint">The first when it holds, the second when not.</span>}
        </>
      ) : (
        exitsOf(b)
          .filter(e => !e.max)
          .map(e => {
            const routed = !!routesOf(b) && e.name !== 'error' // a routed decision's answer: kept as an option
            return (
              <div key={e.name} className={`wf-exit ${e.bad ? 'bad' : ''}`}>
                <span className="wf-exit-name" data-tip={e.label !== e.name ? e.label : undefined}>{e.label ?? e.name}</span>
                <span>→</span>
                {target(e.to, v =>
                  set(x => {
                    if (!routed) return void (v ? (x.to = { ...x.to, [e.name]: v }) : delete x.to?.[e.name])
                    const l = (x.options ??= []).filter(o => o.label !== e.name)
                    x.options = v ? [...l, { label: e.name, to: v }] : l
                  }),
                )}
              </div>
            )
          })
      )}
      {b.kind !== 'start' && b.kind !== 'end' && (
        <div className="wf-exit">
          <span className="wf-exit-name">at most</span>
          <Typed type="number" min={0} className="wf-num" value={b.max?.n ?? ''} placeholder="∞" onText={v => set(x => void (x.max = Number(v) > 0 ? { n: Number(v), to: x.max?.to } : undefined))} />
          <span>times</span>
          {b.max ? (
            <>
              <span>, then</span>
              {target(b.max.to, v => set(x => void (x.max = { n: x.max!.n, to: v })))}
            </>
          ) : (
            <span className="wf-hint">(∞: no limit)</span>
          )}
        </div>
      )}
    </div>
  )
}

// every variable a workflow has (flowVars): the run's, then each block's; a click copies it as {{name}}
// what {{…}} fills in prompts, commands, URLs, bodies and titles (a Case or If tests them), the run's then each block's.
// A webhook also has {{env.NAME}}: Settings' or the project's env, never logged
// your own variables, {{vars.NAME}}: a workflow's (var lines in its file) or every workflow's (Settings' flowVars); a
// name copies it, its value is saved as it's typed
export function VarList({ title, hint, vars, onSet, toast }: { title: string; hint: string; vars: Record<string, string>; onSet: (v: Record<string, string>) => void; toast: (t: string) => void }) {
  const [name, setName] = useState('')
  const [value, setValue] = useState('')
  const bad = !!name && !VAR_NAME.test(name)
  const add = () => name && !bad && (onSet({ ...vars, [name]: value }), setName(''), setValue(''))
  const copy = (n: string) => void navigator.clipboard.writeText(`{{vars.${n}}}`).then(() => toast(`Copied {{vars.${n}}}`), () => {})
  return (
    <section className="wf-own">
      <h4 data-tip={hint}>{title}</h4>
      {Object.entries(vars).map(([k, v]) => (
        <div key={k} className="wf-own-row">
          <button className="wf-own-name" draggable onDragStart={e => e.dataTransfer.setData('text/plain', `{{vars.${k}}}`)} onClick={() => copy(k)} data-tip={`{{vars.${k}}}: a click copies it, or drag it into a field`}>
            {k}
          </button>
          <Typed value={v} aria-label={`${k}'s value`} onText={t => onSet({ ...vars, [k]: t })} />
          <IconButton icon="x" title={`Remove ${k}`} onClick={() => onSet(Object.fromEntries(Object.entries(vars).filter(([x]) => x !== k)))} />
        </div>
      ))}
      <form className="wf-own-row add" onSubmit={e => (e.preventDefault(), add())}>
        <input value={name} placeholder="NAME" aria-label="A new variable's name" className={bad ? 'bad' : ''} data-tip={bad ? 'Letters, digits, _ and -, a letter or _ first' : undefined} onChange={e => setName(e.target.value.trim())} />
        <input value={value} placeholder="value" aria-label="Its value" onChange={e => setValue(e.target.value)} />
        <button type="submit" className="ib" aria-label="Add it" data-tip="Add it" disabled={!name || bad}>
          <Icon name="plus" />
        </button>
      </form>
    </section>
  )
}

export function VarsBody({ wf, toast }: { wf: Workflow; toast: (t: string) => void }) {
  const all = flowVars(wf)
  const groups = [{ id: '', title: 'The run’s', vars: all.filter(v => !v.from) }, ...wf.blocks.flatMap(b => (x => (x.length ? [{ id: b.id, title: blockName(b), vars: x }] : []))(all.filter(v => v.from === b.id)))]
  const copy = (n: string) => void navigator.clipboard.writeText(`{{${n}}}`).then(() => toast(`Copied {{${n}}}`), () => {})
  return (
    <div className="wf-vars">
      {groups.map(g => (
        <section key={g.id || 'run'}>
          <h4>{g.title}{g.id && <code className="wf-id">{g.id}</code>}</h4>
          {g.vars.map(v => (
            <button key={v.name} className="wf-var" draggable onDragStart={e => e.dataTransfer.setData('text/plain', `{{${v.name}}}`)} onClick={() => copy(v.name)} data-tip={v.what}>
              <code className="var">{`{{${v.name}}}`}</code>
              <span>{v.what}</span>
            </button>
          ))}
        </section>
      ))}
    </div>
  )
}

// X22: an agent's, an AI call's or a bot's output schema: a starter or your own JSON Schema, and the variables it gives
// the blocks after it ({{steps.<id>.json.<field>}}; a click copies one). What doesn't read stays in the field, said
// under it: the block keeps the last one that did
function SchemaFields({ b, set, toast, form }: { b: Block; set: (f: (x: Block) => void) => void; toast: (t: string) => void; form?: boolean /* W36: a Show you block's form: flat, waited for */ }) {
  const now = b.schema ? JSON.stringify(b.schema, null, 2) : ''
  const [bad, setBad] = useState<{ says: string; at: string } | null>(null) // at: the schema it was typed over: an undo, or the file changed, and it's gone with the text (Typed)
  const err = bad?.at === now ? bad.says : ''
  const setErr = (says: string) => setBad(says ? { says, at: now } : null)
  const starter = SCHEMA_STARTERS.findIndex(s => JSON.stringify(s.schema) === JSON.stringify(b.schema))
  const put = (schema: Block['schema']) => (setErr(''), set(x => void (x.schema = schema, schema && (x.json = undefined))))
  const type = (v: string) => {
    if (!v.trim()) return put(undefined)
    try {
      const s = schemaOf(v)
      const wrong = form ? formProblem(s) : schemaProblems(s)[0]
      if (wrong) return setErr(wrong)
      put(s)
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  return (
    <div className="wf-field">
      <label>{form ? 'Form (JSON Schema)' : 'Output schema (JSON)'}</label>
      <select value={b.schema ? (starter < 0 ? 'own' : starter) : ''} aria-label="Start from" onChange={e => e.target.value !== 'own' && put(e.target.value ? structuredClone(SCHEMA_STARTERS[Number(e.target.value)].schema) : undefined)}>
        <option value="">None</option>
        {SCHEMA_STARTERS.map((s, i) => form && formProblem(s.schema) ? null : (
          <option key={s.name} value={i}>{s.name}</option>
        ))}
        {b.schema && starter < 0 && <option value="own">Your own</option>}
      </select>
      <Typed area rows={b.schema || err ? 10 : 2} className="wf-mono" aria-label="JSON Schema" placeholder={'{"type": "object", "properties": {"risk": {"enum": ["low", "high"]}}}'} value={now} onText={type} />
      {err && <span className="wf-err">{err}{b.schema ? ': the last one that reads is used' : ''}</span>}
      {b.schema ? (
        <>
          <span className="wf-hint">{form ? 'The run waits till you fill it in. The blocks after it get:' : 'Its answer must be JSON that matches. One that doesn’t is asked for once more, then it’s the error way. The blocks after it get:'}</span>
          <div className="wf-vars">
            {schemaFields(b.schema).map(f => ({ ...f, name: `{{steps.${b.id}.${f.name}}}` })).map(f => (
              <button key={f.name} type="button" className="wf-var" data-tip={f.what} onClick={() => void navigator.clipboard.writeText(f.name).then(() => toast(`Copied ${f.name}`), () => toast('Not copied: the clipboard refused it'))}>
                <code className="var">{f.name}</code>
                <span>{f.what}</span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <span className="wf-hint">{form ? 'Fields you fill in before the run goes on: text, numbers, yes or no, a pick from a list' : 'Its answer as fields an If or a Case can test, checked: pick one to start from, or paste a JSON Schema'}</span>
      )}
    </div>
  )
}

// a block's id: what {{steps.<id>.…}} names; a new one renames every way to it (exits, sessions, variables in text)
function IdField({ id, rename, check }: { id: string; rename: (to: string) => void; check: (to: string) => void }) {
  const [v, setV] = useState(id)
  const [err, setErr] = useState('')
  const go = () => {
    const to = v.trim()
    if (to === id) return setErr('')
    try {
      check(to)
      setErr('')
      rename(to)
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  return (
    <div className="wf-field">
      <label>ID</label>
      <input className="wf-mono" value={v} spellCheck={false} aria-label="Its ID" onChange={e => setV(e.target.value)} onBlur={go} onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), go())} />
      {err ? <span className="wf-err">{err}</span> : <span className="wf-hint">{`Its variables: {{steps.${id}.…}}. A new ID changes every arrow and {{steps.${id}.…}} to it (⏎).`}</span>}
    </div>
  )
}

// where a Show you or an end shows itself, in a block's line: window, card, notify (+ phone)
export const shows = (b: Block, win: boolean) => [win && b.kind === 'end' && 'window', b.popover && 'card', b.notify && `notify${b.phone ? ' + phone' : ''}`].filter(Boolean).map(x => ` · ${x}`).join('')

// a Show you's or an end's notification: what it is, where it goes (the Mac; the phone with phone pushes set up)
function NotifyFields({ b, set, api, what }: { b: Block; set: (f: (x: Block) => void) => void; api: WorkflowsApi; what: string }) {
  const via = api.phoneVia ?? [] // M23: where its push really goes
  const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}` : xs[0])
  return (
    <>
      <Switch className="switch-row" on={b.kind === 'popup' ? b.modal !== false : !!b.modal} onChange={v => set(x => void (x.modal = b.kind === 'popup' ? (v ? undefined : false) : v || undefined))}>
        A window
      </Switch>
      <span className="wf-hint">{b.kind === 'popup' ? 'Over the app, read and closed (Esc).' : 'Over the app, with how the run ended and what it says (below).'}</span>
      <Switch className="switch-row" on={!!b.popover} onChange={v => set(x => void (x.popover = v || undefined))}>
        A popover in the corner
      </Switch>
      <span className="wf-hint">A card at the window’s bottom right, until you close it: Show, Open the run.</span>
      <Switch className="switch-row" on={!!b.notify} onChange={v => set(x => void ((x.notify = v || undefined), v || (x.phone = undefined)))}>
        A macOS notification {what}
      </Switch>
      <span className="wf-hint">
        {b.kind === 'end' ? 'A notification on this Mac with the workflow’s name, how the run ended and what it says (below); a click opens the run. A failed run always notifies. ' : 'A notification on this Mac with its title; a click opens the run. '}
        Settings › Notifications › macOS notifications turns them all off.
      </span>
      {b.notify && (
        <>
          <Switch className="switch-row" on={!!b.phone} disabled={!via.length && !b.phone} onChange={v => set(x => void (x.phone = v || undefined))}>
            And on my phone
          </Switch>
          <span className="wf-hint">
            {via.length ? (b.kind === 'end' ? `Also to ${list(via)}, as an agent’s push goes. A failed run is pushed anyway, once until one ends done.` : `Also to ${list(via)}, with what it shows.`) : 'Needs Phone pushes (ntfy, a webhook), Telegram or Slack: '}
            {!via.length && api.settings && (
              <button className="link" onClick={() => api.settings!('webhook')}>
                Settings › Phone pushes
              </button>
            )}
          </span>
        </>
      )}
    </>
  )
}

// an AI decision's inspector: its model (the list's, or any id), how sure, the state it judges, and its questions as
// cards or as the Decisions API's JSON (the same questions: either edits them)
const QTYPE_NAMES = Object.fromEntries(QTYPES.map(t => [t, `${QTYPE_INFO[t].name} (${QTYPE_INFO[t].api})`])) as Record<DecideQ['type'], string>
// a new question's start: yes/no's meanings, a choice's two options, a score's three levels
const newQ = (type: DecideQ['type'], n: number): DecideQ => ({ name: `q${n}`, type, ask: '', opts: type === 'yes/no' ? [] : type === 'choice' ? [{ label: 'a', text: '' }, { label: 'b', text: '' }] : ['low', 'medium', 'high'].map((t, k) => ({ label: String(k), text: t })) })
function DecideFields({ wf, b, set }: { wf: Workflow; b: Block; set: (f: (x: Block) => void) => void }) {
  const [tab, setTab] = useState<'form' | 'json'>('form')
  const [json, setJson] = useState<string | null>(null) // the JSON as typed, until it reads
  const [err, setErr] = useState('')
  const [picked, setOther] = useState(false) // Another model… picked, its id still to type
  const [adding, setAdding] = useState(false) // + Question's kinds, as cards
  const other = picked || (!!b.model && !DECIDE_MODELS.some(m => m.id === b.model))
  const qs = b.qs ?? []
  const q = (i: number, f: (q: DecideQ) => void) => set(x => f(x.qs![i]))
  // the routed question's answers moved (renamed, removed, renumbered): its ways out follow; undefined drops one
  const reroute = (y: Block, i: number, f: (label: string) => string | undefined) =>
    void (y.route === y.qs![i].name && y.options && (y.options = y.options.flatMap(o => (l => (l === undefined ? [] : [{ ...o, label: l }]))(f(o.label)))))
  const field = (label: string, el: React.ReactNode, hint?: string) => (
    <div className="wf-field">
      <label>{label}</label>
      {el}
      {hint && <span className="wf-hint">{hint}</span>}
    </div>
  )
  return (
    <>
      {field(
        'Decision model',
        <select value={other ? '' : b.model || DECIDE_MODELS[0].id} onChange={e => (setOther(!e.target.value), set(x => void (x.model = e.target.value && e.target.value !== DECIDE_MODELS[0].id ? e.target.value : undefined)))}>
          {DECIDE_MODELS.map(m => (
            <option key={m.id} value={m.id}>{m.name}</option>
          ))}
          <option value="">Another model…</option>
        </select>,
        'OpenRouter’s Decisions API: probabilities, not text. Its key: Settings › AI',
      )}
      {other && field('Model id', <Typed value={b.model ?? ''} placeholder="nace-ai/drex-v2.0" onText={v => set(x => void (x.model = v.trim() || undefined))} />, 'Any model of openrouter.ai/models?output_modalities=decisions')}
      {field('State', <Typed area rows={4} value={b.text ?? ''} placeholder={'{"messages": {{steps.<step>.answer}}}'} onText={v => set(x => void (x.text = v || undefined))} />, `What it judges: JSON ({{var}} bare: as JSON when it is; in quotes: escaped) or words. Empty: the block before’s answer or output. ${varsHint(wf, b)}`)}
      {field(
        'Sure from',
        <Typed type="number" min={0.5} max={0.99} value={b.sure ?? SURE} onText={v => set(x => void (x.sure = Number(v) >= 0.5 && Number(v) < 1 && Number(v) !== SURE ? Number(v) : undefined))} />,
        `Yes at ${Math.round((b.sure ?? SURE) * 100)}% or more, no at ${Math.round((1 - (b.sure ?? SURE)) * 100)}% or less; a choice or a score that sure. In between it asks you.`,
      )}
      <div className="wf-sub wf-qhead">
        Questions
        <span className="grow" />
        <div className="seg small">
          <button className={tab === 'form' ? 'on' : ''} aria-pressed={tab === 'form'} onClick={() => (setTab('form'), setJson(null), setErr(''))}>Cards</button>
          <button className={tab === 'json' ? 'on' : ''} aria-pressed={tab === 'json'} onClick={() => setTab('json')}>JSON</button>
        </div>
      </div>
      {tab === 'json' ? (
        <>
          <Typed
            area
            rows={14}
            className="wf-mono"
            value={json ?? JSON.stringify(apiQuestions(qs), null, 2)}
            onText={v => {
              setJson(v)
              try {
                const got = fromApi(JSON.parse(v))
                setErr('')
                set(x => void (x.qs = got))
              } catch (e) {
                setErr((e as Error).message)
              }
            }}
          />
          {err ? <span className="wf-err">{err}</span> : <span className="wf-hint">The Decisions API’s questions: noul (yes/no), choice and score, each with instructions and criteria.</span>}
        </>
      ) : (
        <>
          {qs.map((x, i) => (
            <div key={i} className="wf-branch">
              <div className="wf-exit">
                <Typed value={x.name} aria-label="Its name" placeholder="urgent" onText={v => set(y => void ((y.route === y.qs![i].name && (y.route = v.trim())), (y.qs![i].name = v.trim())))} />
                <select className="wf-test" value={x.type} aria-label="Its kind" data-tip={QTYPE_INFO[x.type].says} onChange={e => set(y => void (reroute(y, i, () => undefined), (y.qs![i].type = e.target.value as DecideQ['type']), (y.qs![i].opts = newQ(y.qs![i].type, 0).opts)))}>
                  {QTYPES.map(t => (
                    <option key={t} value={t}>{QTYPE_NAMES[t]}</option>
                  ))}
                </select>
                <IconButton icon="x" title="Remove this question" onClick={() => set(y => void ((y.route === y.qs![i].name && ((y.route = undefined), (y.options = undefined))), y.qs!.splice(i, 1)))} />
              </div>
              <Typed area rows={2} value={x.ask} placeholder="What it asks" aria-label="What it asks" onText={v => q(i, y => void (y.ask = v.replace(/\s*\n\s*/g, ' ')))} />
              {x.type === 'yes/no'
                ? (['yes', 'no'] as const).map(l => (
                    <div key={l} className="wf-exit">
                      <span className="wf-exit-name">{l}</span>
                      <Typed value={x.opts.find(o => o.label === l)?.text ?? ''} placeholder={`what ${l} means (optional)`} onText={v => q(i, y => void (y.opts = (['yes', 'no'] as const).map(k => ({ label: k, text: k === l ? v : (y.opts.find(o => o.label === k)?.text ?? '') })).filter(o => o.text.trim())))} />
                    </div>
                  ))
                : x.opts.map((o, n) => (
                    <div key={n} className="wf-exit">
                      {x.type === 'choice' ? <Typed className="wf-num wf-opt" value={o.label} aria-label="Option" onText={v => set(y => void ((w => (reroute(y, i, l => (l === y.qs![i].opts[n].label ? w : l)), (y.qs![i].opts[n].label = w)))(v.replace(/:/g, '').trim())))} /> : <span className="wf-exit-name">{n}</span>}
                      <Typed value={o.text} placeholder={x.type === 'choice' ? 'what it means' : 'this level'} onText={v => q(i, y => void (y.opts[n].text = v))} />
                      {x.opts.length > 2 && <IconButton icon="x" title="Remove" onClick={() => set(y => void (reroute(y, i, l => (y.qs![i].type === 'score' ? (Number(l) === n ? undefined : Number(l) > n ? String(Number(l) - 1) : l) : l === y.qs![i].opts[n].label ? undefined : l)), y.qs![i].opts.splice(n, 1), y.qs![i].type === 'score' && y.qs![i].opts.forEach((z, k) => (z.label = String(k)))))} />}
                    </div>
                  ))}
              {x.type !== 'yes/no' && (
                <button className="btn small" onClick={() => q(i, y => void y.opts.push({ label: y.type === 'score' ? String(y.opts.length) : `option${y.opts.length + 1}`, text: '' }))}>
                  <Icon name="plus" size={11} /> {x.type === 'score' ? 'Level' : 'Option'}
                </button>
              )}
              <span className="wf-hint">
                {`{{steps.${b.id}.${x.name || '<name>'}}}`}: {x.type === 'yes/no' ? 'yes or no' : x.type === 'choice' ? 'the option' : 'the level’s number'}; .p, .confidence{x.type === 'score' ? ', .score, .level' : ''}
              </span>
            </div>
          ))}
          {adding ? (
            <div className="wf-qkinds" role="group" aria-label="What kind of question">
              <span className="wf-hint">What kind of question?</span>
              {QTYPES.map(t => (
                <button
                  key={t}
                  className="wf-qkind"
                  onClick={() => {
                    setAdding(false)
                    set(y => {
                      const taken = new Set((y.qs ?? []).map(z => z.name))
                      let n = (y.qs?.length ?? 0) + 1
                      while (taken.has(`q${n}`)) n++
                      ;(y.qs ??= []).push(newQ(t, n))
                    })
                  }}
                >
                  <code>{QTYPE_INFO[t].api}</code>
                  <b>{QTYPE_INFO[t].says}</b>
                  <i>{QTYPE_INFO[t].e}</i>
                </button>
              ))}
              <button className="btn small" onClick={() => setAdding(false)}>Cancel</button>
            </div>
          ) : (
            <button className="btn small" onClick={() => setAdding(true)}>
              <Icon name="plus" size={11} /> Question
            </button>
          )}
          <span className="wf-hint">Its ways out: Where it goes below can give each answer of a question its own line; or one line (ok) and a Case after it (equals "yes", a number’s {'>='} 0.8, JS).</span>
        </>
      )}
    </>
  )
}

// the variables a block uses ({{…}}: env.* aside), for its Test's fields
function varsIn(b: Block) {
  const t = [b.text, b.url, b.system, b.from, ...(b.headers ?? [])].join('\n')
  return [...new Set([...t.matchAll(/\{\{\s*([\w.?[\]-]+)\s*\}\}/g)].map(m => m[1]).filter(n => !n.startsWith('env.') && !n.startsWith('vars.')))] // those two filled by Laki
}
type Tested = { exit: string; why: string; vars: Record<string, string>; missing: string[]; unsure: string[]; log: string[]; ms: number }
// an AI call, a decision or a webhook sent once with values you type: what it says and gives (a webhook's really sent)
function TestBlock({ b, api, project, own }: { b: Block; api: WorkflowsApi; project?: string; own?: Record<string, string> }) {
  const names = varsIn(b)
  const [vals, setVals] = useState<Record<string, string>>({})
  const [res, setRes] = useState<Tested | null>(null)
  const [busy, setBusy] = useState(false)
  const send = () => {
    setBusy(true)
    setRes(null)
    api
      .call<Tested>('flowTest', { block: b, vars: vals, project, own })
      .then(setRes, e => setRes({ exit: 'error', why: (e as Error).message, vars: {}, missing: [], unsure: [], log: [], ms: 0 }))
      .finally(() => setBusy(false))
  }
  return (
    <details className="wf-testbox">
      <summary>Test it</summary>
      {names.map(n => (
        <div key={n} className="wf-field">
          <label>{`{{${n}}}`}</label>
          <Typed area={n.endsWith('answer') || n.endsWith('output')} rows={2} value={vals[n] ?? ''} placeholder={n === 'task' ? 'a test task' : 'a sample value'} onText={v => setVals(x => ({ ...x, [n]: v }))} />
        </div>
      ))}
      <div className="wf-exit">
        <button className="btn small primary" disabled={busy} onClick={send}>
          {busy ? 'Sending…' : b.kind === 'webhook' ? 'Send it' : 'Ask it once'}
        </button>
        <span className="wf-hint">{b.kind === 'webhook' ? 'Really sends it, with the project’s env' : 'One call on your OpenRouter key'}</span>
      </div>
      {res && (
        <div className={`wf-dec ${res.exit === 'ok' ? '' : 'bad'}`}>
          <div className="wf-dec-head">
            <span className="wf-exit-name">{res.exit}</span>
            <span className="grow" />
            {res.ms > 0 && <span className="wf-hint">{dur(res.ms)}</span>}
          </div>
          <div className="wf-dec-why">{res.why}</div>
          {Object.entries(res.vars)
            .filter(([k]) => !k.endsWith('.answers'))
            .map(([k, v]) => (
              <div key={k} className="wf-kv">
                <span>{k.replace(`steps.${b.id}.`, '')}</span>
                <b>{v.length > 80 ? `${v.slice(0, 79)}…` : v || '(empty)'}</b>
              </div>
            ))}
          {res.unsure.length > 0 && <span className="wf-hint">Not sure of {res.unsure.join(', ')}: a run would ask you.</span>}
          {res.missing.length > 0 && <span className="wf-hint">No {res.missing.join(', ')} in what it gave.</span>}
          {res.log.length > 0 && (
            <details>
              <summary className="wf-hint">What it sent and got</summary>
              <pre className="wf-testlog">{res.log.join('\n\n')}</pre>
            </details>
          )}
        </div>
      )}
    </details>
  )
}
