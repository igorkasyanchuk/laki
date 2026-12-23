// readSheets (and #8's readSlides, C24's readDoc, M35's officeSecret: workerData.kind 'slides', 'doc', 'secret') off the daemon's main thread (files.ts' sheetsOf): a crafted
// workbook or deck stalls this worker, never the daemon; files.ts ends it at 3 s and caps its heap. Its own build entry (out/main/sheetWorker.js); imported outside a
// worker (test/load-order.test.ts) it does nothing
import { readFileSync } from 'node:fs'
import { parentPort, workerData } from 'node:worker_threads'
import { readDoc } from './doc.ts'
import { officeSecret, readSheets } from './sheet.ts'
import { readSlides } from './slides.ts'

if (parentPort)
  try {
    const buf = readFileSync(String(workerData.path))
    parentPort.postMessage(workerData.kind === 'slides' ? { slides: readSlides(buf) } : workerData.kind === 'doc' ? { doc: readDoc(buf) } : workerData.kind === 'secret' ? { secret: officeSecret(buf) } : { sheets: readSheets(buf) })
  } catch (e) {
    parentPort.postMessage({ err: (e as Error).message })
  }
