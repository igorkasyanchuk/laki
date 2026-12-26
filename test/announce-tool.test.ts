// C41: screen readers hear the tool an agent runs, with the setting on
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sayLine, toolsHeard } from '../src/renderer/src/announce.ts'

test('C41: a tool is said once as it begins, with the setting on; not in Quiet, nor of a muted one; a stop keeps its reason', () => {
  const v = (tool?: string, o: object = {}, settings: object = { sayTools: 'on' }) => ({ settings, tabs: [{ id: 't', workspace: 'w', ...(tool && { tool }) }], workspaces: [{ id: 'w', name: 'web', ...o }] }) as any
  const was = new Map<string, string>()
  const line = (x: any) => sayLine(toolsHeard(was, x))
  assert.equal(line(v('Bash')), 'web runs Bash')
  assert.equal(line(v('Bash')), '', 'the same view again')
  assert.equal(line(v()), '')
  assert.equal(line(v('Bash')), 'web runs Bash', 'another call of it')
  assert.equal(line(v('mcp__laki__laki_state')), 'web runs laki laki state')
  assert.equal(line(v('Edit', { muted: true })), '')
  assert.equal(line({ ...v('Read'), dnd: { until: 1 } }), '', 'Quiet')
  assert.equal(line(v('Grep', {}, {})), '', 'off')
  assert.equal(sayLine([{ kind: 'tool', ws: 'web', tool: 'Bash' }, { kind: 'stopped', ws: 'api', why: 'an error' }, { kind: 'tool', ws: 'web', tool: 'Edit' }, { kind: 'tool', ws: 'web', tool: 'Bash' }]), 'api stopped: an error. web runs Bash, Edit')
})
