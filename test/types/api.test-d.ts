// T14: type-level only, checked by npm run typecheck (tsconfig's include has test/), never run: a misspelled method and
// a wrong param fail; a right call types its result from the daemon's handler
import { rpc } from '../../src/shared/conn.ts'
import type { Note } from '../../src/daemon/notes.ts'

export async function typed() {
  // @ts-expect-error: no such method
  await rpc('noteGett', { id: 'x' })
  // @ts-expect-error: noteGet takes an id, not an idd
  await rpc('noteGet', { idd: 'x' })
  // @ts-expect-error: and a string id
  await rpc('note.get', { id: 1 })
  const n: Note = await rpc('noteGet', { id: 'x' }) // its result: the handler's
  const view: { tabs: unknown[] } = await rpc<{ tabs: unknown[] }>('state') // a result type given: the name only
  const bots: { id: string }[] | undefined = (await rpc('state', { pick: ['bots'] })).bots // F276: those keys alone
  // @ts-expect-error: tabs isn't one it picked
  void (await rpc('state', { pick: ['bots'] })).tabs
  // @ts-expect-error: no such key of the view
  await rpc('state', { pick: ['botz'] })
  // the schedule*, flow*, plan*, client* and pr* handlers typed too
  // @ts-expect-error: prFix takes a workspace, not a number
  await rpc('prFix', { ws: 1, what: 'ci' })
  // @ts-expect-error: flowStop needs its run's id
  await rpc('flowStop', {})
  // @ts-expect-error: prThreads' all is a boolean
  await rpc('prThreads', { ws: 'x', all: 'yes' })
  // @ts-expect-error: scheduleRun needs a task's id, a string
  await rpc('scheduleRun', { id: 7 })
  // @ts-expect-error: prDraft's draft is a boolean
  await rpc('prDraft', { ws: 'x', draft: 'yes' })
  // @ts-expect-error: flowRevert needs the version's at
  await rpc('flowRevert', { id: 'w' })
  // @ts-expect-error: clientLog's refused is a boolean
  await rpc('clientLog', { id: 'c', refused: 'yes' })
  // @ts-expect-error: planRm needs its kind and slug
  await rpc('planRm', { project: 'p' })
  await rpc('flowStart', { again: 'run-1' }) // a run again: no workflow needed
  // the files, turns, tabs and sign-in handlers typed too
  // @ts-expect-error: commitDiff needs its commit's sha
  await rpc('commitDiff', { ws: 'x' })
  // @ts-expect-error: hunkUndo's lines are numbers
  await rpc('hunkUndo', { ws: 'x', path: 'a', hunk: '@@', lines: ['1'] })
  // @ts-expect-error: signIn's act is open, send or dismiss
  await rpc('signIn', { tab: 't', act: 'go' })
  // @ts-expect-error: tabSleep needs a tab's id, a string
  await rpc('tabSleep', { tab: 1 })
  // @ts-expect-error: imageSave's data is base64, a string
  await rpc('imageSave', { data: new Uint8Array(1) })
  await rpc('progress', { tab: 't', pct: '50' }) // laki progress's word as typed
  // the diff, files, screen, run, turns, tabs, queue, tunnel and goal handlers typed too
  // @ts-expect-error: diff's uncommitted is a boolean
  await rpc('diff', { ws: 'x', uncommitted: 'yes' })
  // @ts-expect-error: files needs its workspace
  await rpc('files', { ignored: true })
  // @ts-expect-error: screen's lines are a number
  await rpc('screen', { target: 't', lines: '30' })
  // @ts-expect-error: run needs its workspace
  await rpc('run', { script: 'dev' })
  // @ts-expect-error: turnDiff's n is a number
  await rpc('turnDiff', { ws: 'x', n: '1' })
  // @ts-expect-error: tabSet needs the tab's id
  await rpc('tabSet', { name: 'x' })
  // @ts-expect-error: queueSet needs its tab
  await rpc('queueSet', { queue: [], was: [] })
  // @ts-expect-error: tunnelStart's port is a number
  await rpc('tunnelStart', { ws: 'x', port: '5173' })
  // @ts-expect-error: goalClear needs its tab
  await rpc('goalClear', {})
  // @ts-expect-error: projectArchive's on is a boolean
  await rpc('projectArchive', { project: 'p', on: 'yes' })
  // @ts-expect-error: hook needs its state
  await rpc('hook', { tab: 't' })
  // @ts-expect-error: no such method (remoteQuickAnswer is)
  await rpc('remoteQuickAnswerr', { req: 'r', allow: true })
  await rpc('presetSave', { name: 'p', set: { system: 'x' } })
  const peek = await rpc('wsPeek', { id: 'w' }) // its result: what Delete would take
  const ahead: number | undefined = peek.ahead
  const plans = await rpc('planList', { project: 'p' }) // its result: Plan[]
  return [n, view, plans.length, ahead, bots]
}
