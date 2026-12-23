// A Browsers page's and the Preview's own preload (main's will-attach-webview): window.prompt() asks in Laki's card over
// the page (main's page-prompt), as Chromium in Electron has no dialog of its own for it and returns null. Nothing else
// reaches the page: one function, its words and default text in, the typed text (or null) out
import { contextBridge, ipcRenderer } from 'electron'
import { PINCH_MAX, pinchPage } from '../shared/pinch'

contextBridge.executeInMainWorld({
  func: (ask: (message: string, value: string) => string | null) => {
    window.prompt = (message?: string, value?: string) => ask(String(message ?? ''), String(value ?? ''))
  },
  args: [(message: string, value: string) => ipcRenderer.sendSync('page-prompt', String(message).slice(0, 2000), String(value).slice(0, 2000)) as string | null],
})

// a pinch zooms the page (shared/pinch.ts): how it stands, to the window that shows it; the page itself gets nothing
const unzoom = pinchPage(v => ipcRenderer.sendToHost('laki-pinch', v), PINCH_MAX)
ipcRenderer.on('laki-pinch-reset', unzoom) // V82: the capsule's Reset
