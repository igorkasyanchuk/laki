// R74: one round's tool calls in order, each run of reads at once (Promise.all), a write alone in its place: a read after
// a write sees what it did. The results in the calls' order
export async function inBatches<C, R>(calls: readonly C[], read: (c: C) => boolean, run: (c: C) => Promise<R>): Promise<R[]> {
  const out: R[] = []
  for (let i = 0; i < calls.length; ) {
    let j = i
    while (j < calls.length && read(calls[j])) j++
    if (j === i) j = i + 1 // a write: alone
    out.push(...(await Promise.all(calls.slice(i, j).map(run))))
    i = j
  }
  return out
}
