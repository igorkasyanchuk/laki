import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { LUCIDE } from '../src/shared/iconLucide.ts'
import { TABLER } from '../src/shared/iconPacks.ts'
import { ICONS, iconLook, iconOf, iconPx, iconSvg, iconTurns, lookOf, lucideLoad, setIconLook } from '../src/shared/icons.ts'

const PACKS = { tabler: TABLER, lucide: LUCIDE }

test("icon packs: Lucide's shapes load once asked for (out of the window's first load): Tabler's till then", async () => {
  const l = lookOf({ iconPack: 'lucide' })
  assert.equal(iconOf('x', l).inner, TABLER.x)
  const n = iconTurns()
  await lucideLoad()
  assert.equal(iconOf('x', l).inner, LUCIDE.x)
  assert.equal(iconTurns(), n + 1, 'drawn again')
  await lucideLoad()
  assert.equal(iconTurns(), n + 1)
})

test('icon packs: a look from settings, Tabler by default, a bad value its default', () => {
  assert.deepEqual(lookOf(), { pack: 'tabler', width: 2, size: 14 })
  assert.deepEqual(lookOf({ iconPack: 'lucide', iconWidth: 1.5, iconSize: 18 }), { pack: 'lucide', width: 1.5, size: 18 })
  assert.deepEqual(lookOf({ iconPack: 'feather', iconWidth: 7, iconSize: 3 }), { pack: 'tabler', width: 2, size: 14 })
})

test('icon packs: only Laki names, only shapes; a name a pack lacks is drawn by Laki own', () => {
  for (const [pack, icons] of Object.entries(PACKS))
    for (const [name, inner] of Object.entries(icons)) {
      assert.ok(name in ICONS, `${pack}: ${name} isn't a Laki icon`)
      // what goes into the page as markup: shapes with geometry only (scripts/icon-packs.ts checks it as it writes)
      assert.match(inner, /^(<(path|circle|rect|line|polyline|polygon|ellipse)( (d|cx|cy|r|rx|ry|x|y|x1|y1|x2|y2|points|width|height|fill|stroke)="[^"<>'&]*")*\/>)+$/, `${pack}: ${name}`)
    }
  assert.equal(Object.keys(PACKS.tabler).length, Object.keys(ICONS).length) // Tabler has every one
  const t = iconOf('github', lookOf({ iconPack: 'tabler' }))
  assert.equal(t.box, 24)
  assert.equal(t.inner, PACKS.tabler.github)
  const l = iconOf('github', lookOf({ iconPack: 'lucide' })) // Lucide has no brands
  assert.deepEqual([l.box, l.fill, l.inner], [16, true, `<path d="${ICONS.github}"/>`])
  // the width as at a 24 grid: Laki's 1.4 at 16 is its 2
  assert.equal(iconOf('plus', lookOf({ iconPack: 'laki', iconWidth: 1 })).sw, 0.7)
  assert.equal(iconOf('more', lookOf({ iconPack: 'laki' })).sw, 2.4)
  assert.equal(iconOf('plus', lookOf({ iconPack: 'lucide', iconWidth: 1.5 })).sw, 1.5)
  // a name from an extension is any string: never a pack's prototype
  assert.equal(iconOf('constructor' as never, lookOf()).box, 16)
  assert.deepEqual([iconPx(14, lookOf()), iconPx(18, lookOf({ iconSize: 18 })), iconPx(11, lookOf({ iconSize: 12 }))], [14, 23, 9])
})

test('icon packs: iconSvg draws the look set; a change counts once', async () => {
  const was = iconLook()
  const n = iconTurns()
  setIconLook(lookOf({ iconPack: 'lucide', iconWidth: 1.25 }))
  setIconLook(lookOf({ iconPack: 'lucide', iconWidth: 1.25 })) // the same: no change
  assert.equal(iconTurns(), n + 1)
  const svg = iconSvg('x', 12)
  assert.match(svg, /viewBox="0 0 24 24"/)
  assert.match(svg, /stroke-width="1.25"/)
  assert.ok(svg.includes(PACKS.lucide.x))
  assert.match(iconSvg('x', 12, lookOf({ iconPack: 'laki' })), /viewBox="0 0 16 16"/)
  setIconLook(was)
})

test('icon packs: the daemon draws an extension kit in the pack Settings picked, and says so in its view', async t => {
  const { fresh } = await import('./helpers.ts')
  const rig = await fresh(t)
  const d = join(rig.data, 'widgets', 'ok')
  mkdirSync(d, { recursive: true })
  writeFileSync(join(d, 'widget.json'), JSON.stringify({ name: 'OK', ui: { type: 'icon', name: 'check' } }))
  await rig.rpc('widgetReload')
  const ok = async () => ((await rig.rpc('state')).widgets ?? []).find((w: { id: string }) => w.id === 'ok')
  const drawn = () => rig.rpc('widgetRender', { id: 'ok' }) as Promise<string>
  assert.equal((await ok()).icons, undefined) // Tabler unset: nothing changed yet
  assert.ok((await drawn()).includes(`viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PACKS.tabler.check}`))
  await rig.rpc('settingsSet', { iconPack: 'laki', iconWidth: 1 })
  assert.equal((await ok()).icons, 1)
  assert.ok((await drawn()).includes(`viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="0.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS.check}"/>`))
  await rig.rpc('settingsSet', { iconPack: 'laki', iconWidth: 1, theme: 'kraft' }) // the same look: not drawn again
  assert.equal((await ok()).icons, 1)
})
