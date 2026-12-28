// laki_guide ui: its examples are what the kit draws, with no error or warning, each in the guide as a laki-ui block
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { specOf } from '../src/shared/uiSpec.ts'
import { UI_GUIDE, UI_GUIDE_EXAMPLES, UI_LINES } from '../src/shared/uiBlock.ts'
import { uiCheck, uiHtml } from '../src/shared/widgetUi.ts'
import { guideOf } from '../src/shared/tools.ts'

test('laki_guide ui: every example drawn by the kit, checked clean, and in the guide', () => {
  assert.equal(guideOf('ui'), UI_GUIDE)
  assert.ok(UI_LINES.includes('laki_guide ui'), 'the chat says where the guide is')
  for (const [what, j] of UI_GUIDE_EXAMPLES) {
    const json = JSON.stringify(j)
    const spec = specOf(json)
    assert.ok(spec, `${what}: a block the chat draws`)
    assert.deepEqual(uiCheck(spec.ui, spec.data), [], what)
    assert.match(uiHtml(spec.ui, { data: spec.data, config: {} }, { full: true }), /<div class="k" data-kit="full"><[a-z]+[^>]*class="k-[a-z]/, `${what}: drawn`)
    assert.ok(UI_GUIDE.includes(`\`\`\`laki-ui\n${json}\n\`\`\``), `${what}: in the guide`)
  }
  assert.ok(UI_GUIDE.length < 12_000, `short enough to read in a turn: ${UI_GUIDE.length}`)
})
