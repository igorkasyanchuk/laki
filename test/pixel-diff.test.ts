// test:sheet's picture comparison (src/shared/pixelDiff.ts) on tiny buffers. No daemon: test:fast
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { crc32, deflateSync } from 'node:zlib'
import { fileDiff, pixelDiff } from '../src/shared/pixelDiff.ts'

const img = (w: number, h: number, px: number[] = [10, 20, 30, 255]) => Uint8Array.from({ length: w * h * 4 }, (_, i) => px[i % 4])

test('pixelDiff: the share of pixels with a channel moved by more than 8; another size is all of it', () => {
  const a = img(2, 2)
  assert.equal(pixelDiff(a, 2, 2, img(2, 2), 2, 2), 0, 'the same')
  const b = img(2, 2)
  b[0] += 8 // within the tolerance
  b[5] += 9 // the second pixel's green: past it
  assert.equal(pixelDiff(a, 2, 2, b, 2, 2), 0.25)
  b[15] = 0 // the fourth's alpha
  assert.equal(pixelDiff(a, 2, 2, b, 2, 2), 0.5)
  assert.equal(pixelDiff(a, 2, 2, img(4, 1), 4, 1), 1, 'another shape')
  assert.equal(pixelDiff(a, 2, 2, img(2, 3), 2, 3), 1, 'another size')
  assert.equal(pixelDiff(a, 2, 2, a.subarray(0, 8), 2, 2), 1, 'a short buffer')
  assert.equal(pixelDiff(new Uint8Array(), 0, 0, new Uint8Array(), 0, 0), 0)
  assert.equal(pixelDiff(a, 2, 2, b, 2, 2, 255), 0, 'tol: nothing moves past 255')
})

// a w×h RGBA PNG, a pixel each (row by row), every row filter 0, as a capture would write it (pngPixels reads that)
const png = (w: number, h: number, px: number[][]) => {
  const chunk = (t: string, d: Buffer) => Buffer.concat([Buffer.from([0, 0, 0, 0].map((_, i) => (d.length >>> (24 - 8 * i)) & 255)), Buffer.from(t, 'latin1'), d, (c => Buffer.from([24, 16, 8, 0].map(s => (c >>> s) & 255)))(crc32(Buffer.concat([Buffer.from(t, 'latin1'), d])))])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr.set([8, 6, 0, 0, 0], 8)
  const rows = Buffer.concat(Array.from({ length: h }, (_, y) => Buffer.from([0, ...px.slice(y * w, y * w + w).flat()])))
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))])
}

test("test:sheet's baseline (LAKI_SHEET_BASE, fileDiff): two tiny pictures against a folder's, the same bytes 0, a moved pixel its share, none there new", () => {
  const [base, run] = [mkdtempSync(join(tmpdir(), 'laki-base-')), mkdtempSync(join(tmpdir(), 'laki-run-'))]
  const [ink, paper] = [[10, 20, 30, 255], [200, 200, 200, 255]]
  writeFileSync(join(base, 'classic-laki-projects.png'), png(2, 2, [ink, ink, ink, ink]))
  writeFileSync(join(base, 'frosted-laki-light-reader.png'), png(2, 2, [paper, paper, paper, paper]))
  writeFileSync(join(run, 'classic-laki-projects.png'), png(2, 2, [ink, ink, ink, ink]))
  writeFileSync(join(run, 'frosted-laki-light-reader.png'), png(2, 2, [paper, ink, paper, paper]))
  const of = (n: string) => fileDiff(join(run, `${n}.png`), join(base, `${n}.png`))
  assert.deepEqual(of('classic-laki-projects'), { diff: 0 }, 'the same picture')
  assert.deepEqual(of('frosted-laki-light-reader'), { diff: 0.25 }, 'one pixel of four moved')
  writeFileSync(join(run, 'classic-laki-board.png'), png(1, 1, [ink]))
  assert.deepEqual(of('classic-laki-board'), { new: true }, 'none in the baseline: new')
  writeFileSync(join(run, 'classic-laki-projects.png'), png(4, 1, [ink, ink, ink, ink]))
  assert.deepEqual(of('classic-laki-projects'), { diff: 1 }, 'another size: all of it')
  writeFileSync(join(run, 'classic-laki-projects.png'), 'not a png')
  assert.deepEqual(of('classic-laki-projects'), { diff: 1 }, "one it can't read: all of it")
})
